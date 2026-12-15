"""Offline SAFE-Hair worker. The caller provides a private scratch directory."""
import argparse
import contextlib
import gc
import hashlib
import json
import os
import platform
import re
import struct
import sys
from pathlib import Path
from types import SimpleNamespace


def report(stage, message, **fields):
    print(json.dumps(dict(stage=stage, message=message, **fields)), flush=True, file=sys.__stdout__)


def reject(message):
    report('error', message)
    raise SystemExit(2)


def configure(home, work):
    # Restrict model discovery to the installed, local runtime.
    sys.path[:0] = [str(home / folder) for folder in (
        'model/source/SAFE-Hair', 'features')]
    # A missing local asset should fail the job, never trigger a Hub download.
    def offline(event, _args):
        if event in ('socket.connect', 'socket.getaddrinfo'):
            raise OSError('SAFE-Hair inference is offline')
    sys.addaudithook(offline)
    # MediaPipe imports Matplotlib. Avoid a full scan of the user's fonts.
    os.environ.update(MPL_IGNORE_SYSTEM_FONTS='1', MPLBACKEND='Agg',
                      HF_HUB_OFFLINE='1', HF_HUB_DISABLE_TELEMETRY='1',
                      TRANSFORMERS_OFFLINE='1', XFORMERS_DISABLED='1',
                      PYTORCH_ENABLE_MPS_FALLBACK='1', OPENBLAS_NUM_THREADS='1',
                      OMP_NUM_THREADS='4', VECLIB_MAXIMUM_THREADS='1')
    for key in ('TMPDIR', 'HOME', 'XDG_CACHE_HOME', 'XDG_CONFIG_HOME',
                'MPLCONFIGDIR', 'HF_HOME', 'TORCH_HOME'):
        folder = work / key
        folder.mkdir()
        os.environ[key] = str(folder)
    if os.name == 'nt':
        os.environ.update(TEMP=os.environ['TMPDIR'], TMP=os.environ['TMPDIR'],
                          USERPROFILE=os.environ['HOME'])


def digest(path):
    with path.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def previous_solve(home, sha):
    # The optional local study used truncated upload hashes for directory names.
    # Verify the full identity and the unedited asset before using it read-only.
    previous = home / 'studio/jobs' / sha[:32]
    try:
        recipe = json.loads((previous / 'recipe.json').read_text())
        asset = previous / 'groom.npz'
        if (recipe['photo'] == sha and recipe['engine'] == 'SAFE-Hair'
                and recipe['operations'] == [] and recipe['base'] == digest(asset)
                and recipe['template'] == digest(home / 'assets/usc_template.npz')
                and recipe['checkpoint'] == digest(home / 'assets/safehair_hair20k.pt')):
            return asset
    except (OSError, KeyError, TypeError, ValueError):
        pass
    return None


def prepare_image(work):
    from PIL import Image, ImageOps
    source = work / 'source.png'
    try:
        with Image.open(work / 'portrait', formats=['JPEG', 'PNG']) as image:
            if (min(image.size) < 128 or max(image.size) > 6000
                    or image.width * image.height > 20_000_000
                    or getattr(image, 'n_frames', 1) != 1):
                raise ValueError('Invalid dimensions or animated portrait')
            rgb = ImageOps.exif_transpose(image).convert('RGB')
            rgb.info.clear()
            rgb.save(source)
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        reject('Choose a still JPEG or PNG, 128–6000 px per side and up to 20 megapixels.')
    return source


def device_for(torch, cpu):
    if not cpu:
        if torch.cuda.is_available():
            return 'cuda'
        # Intel Mac PyTorch can advertise Metal under Rosetta but its
        # autocast context rejects MPS even when mixed precision is off.
        if torch.backends.mps.is_available() and platform.machine() == 'arm64':
            return 'mps'
    return 'cpu'


def local_backbone(name):
    # The Hair20K checkpoint includes the fine-tuned DINOv2 parameters. Build
    # only its architecture here, bypassing SAFE-Hair's torch.hub downloader.
    from dinov2.models.vision_transformer import vit_base
    if name != 'dinov2_vitb14':
        reject('The installed SAFE-Hair checkpoint needs a different image encoder.')
    backbone = vit_base(img_size=518, patch_size=14, init_values=1.0, block_chunks=0,
                        ffn_layer='mlp', num_register_tokens=0,
                        interpolate_antialias=False, interpolate_offset=0.1)
    return backbone, backbone.embed_dim


def load_model(assets, device):
    import torch
    from omegaconf import OmegaConf
    from safe_hair import system
    from safe_hair.curl import CurlBank
    from safe_hair.models import conditioning

    checkpoint = assets / 'safehair_hair20k.pt'
    curls = assets / 'curl_bank.npz'
    if (digest(checkpoint) != 'bbb1edfd0abfb1bf16ecd806aabd5d37f368c1b49d3cb958bd9a568b9813974e'
            or digest(curls) != 'f4555061c4d0ccd217073a0adb7af947af17a2b359655a63819e002e9f882b82'):
        reject('The SAFE-Hair model files are damaged. Run hair setup again.')
    # Intel Mac PyTorch 2.2 requires a string filename for a mapped checkpoint.
    weights = torch.load(str(checkpoint), map_location='cpu', weights_only=True, mmap=True)
    cfg = OmegaConf.create(weights['cfg'])
    cfg.template.cache = (assets / 'usc_template.npz').as_posix()
    conditioning.load_dino = local_backbone
    model = system.build_system(cfg, with_flow=True, device='cpu')
    model.load_state_dict(weights.get('ema') or weights['model'], strict=True)
    if device == 'mps':
        # Older Metal backends lack the 3D grid sampler used for visibility.
        check = model.template.visibility

        def visibility(points, camera):
            return check(points.cpu(), camera.cpu()).to(points.device)

        model.template.visibility = visibility
    model.eval().requires_grad_(False).to(device)
    return model, cfg, CurlBank.load(str(curls))


def nearest_distance(target, projected):
    """The pinned refiner consumes only cdist(...).min(1).values.

    Avoid a 3,000 by 60,000 matrix and its backward pass. Select nearest
    neighbors without gradients, then differentiate their distances normally.
    """
    import torch
    if projected.is_cuda:
        with torch.no_grad():
            indices = torch.cat([torch.cdist(chunk, projected).argmin(1)
                                 for chunk in target.split(256)])
    else:
        from scipy.spatial import cKDTree
        tree = cKDTree(projected.detach().numpy(), compact_nodes=False, balanced_tree=False)
        indices = torch.from_numpy(tree.query(target.detach().numpy())[1])
    return torch.linalg.vector_norm(target - projected[indices], dim=1, keepdim=True)


def landmarks_for(assets):
    import numpy as np
    from safe_hair import wild
    with np.load(assets / 'usc_template_landmarks.npz', allow_pickle=False) as template:
        xyz, valid = template['lm3d'], template['ok']
    if (xyz.shape != (478, 3) or valid.shape != (478,) or not valid[wild.CHIN]
            or valid.sum() <= 200 or not np.isfinite(xyz[valid]).all()):
        reject('The SAFE-Hair template landmarks are incomplete.')
    return xyz, valid


def detect(assets, image):
    from safe_hair import wild
    detector = wild.Landmarker(str(assets / 'face_landmarker.task'))
    try:
        return detector(image)
    finally:
        detector.close()


def segment(assets, image, device):
    from safe_hair import wild
    parser = wild.FaceParser(device='cuda' if device == 'cuda' else 'cpu',
                             model=str(assets / 'face-parsing'))
    return wild.parse_masks(parser(image))


def probe(assets, device):
    """Check the real installed models on a neutral frame without a user photo."""
    import numpy as np
    import torch
    from safe_hair.infer import reconstruct
    from safe_hair.render.camera import canonical_camera
    blank = np.full((512, 512, 3), 128, dtype=np.uint8)
    detect(assets, blank)
    segment(assets, blank, device)
    landmarks_for(assets)
    model, cfg, _ = load_model(assets, device)
    camera = canonical_camera(cfg.render).to(device)
    result = reconstruct(model, torch.full((3, 512, 512), 0.5), camera, 1, 1., 0., 0)
    if not result['pts'].numel() or not result['pts'].isfinite().all():
        reject('The SAFE-Hair test produced invalid strands.')
    label = {'cuda': 'NVIDIA CUDA', 'mps': 'Apple Metal', 'cpu': 'CPU'}[device]
    report('ready', 'SAFE-Hair is ready on ' + label + '.',
           backend='metal' if device == 'mps' else device)


def solve(source, assets, device):
    import numpy as np
    import torch
    import trimesh
    from safe_hair import refine, wild
    from safe_hair.appearance import estimate_hair_colors, linear_to_srgb
    from safe_hair.curl import add_curls
    from safe_hair.infer import reconstruct
    from safe_hair.infer_wild import to_tensor
    from torch.optim.optimizer import register_optimizer_step_post_hook

    image = wild.load_square(str(source), 512)
    report('face', 'Locating the face')
    landmarks = detect(assets, image)
    if landmarks is None or landmarks.shape != (478, 3) or not np.isfinite(landmarks).all():
        reject('No face detected. Use a portrait with visible eyes, nose and chin.')
    xyz, valid = landmarks_for(assets)
    fit = wild.fit_camera(landmarks, xyz, valid, 512)

    report('segment', 'Separating the hair from the face and body')
    hair, face, body = segment(assets, image, device)
    gc.collect()
    if not hair.any():
        reject('No hair detected. Include the full hairstyle against a clear background.')

    report('infer', 'Generating strands')
    model, cfg, curls = load_model(assets, device)
    head = model.template
    frame, view, (mask,) = wild.reframe(image, fit, [hair], head_height=float(cfg.render.head_height))
    photo, camera = to_tensor(frame, 512), wild.camera(view)
    params = cfg.infer
    prediction = reconstruct(model, photo, camera.to(device), int(params.steps),
                             float(params.cfg_scale), float(params.tau_occ), 0)
    if not prediction['pts'].numel() or not prediction['pts'].isfinite().all():
        reject('No usable strands found. Try a portrait with the full hairstyle visible.')
    ids = prediction['fol_idx'].cpu().numpy()
    strands = add_curls(prediction['pts'].cpu(), prediction['desc'][:, 1].cpu(),
                        curls, gain=1.3, head=head, generator=torch.Generator().manual_seed(0))
    del model, prediction, curls
    gc.collect()
    if device != 'cpu':
        getattr(torch, device).empty_cache()

    report('fit', 'Fitting the strands to the portrait', iteration=0)
    torso = refine.Torso()
    bust = trimesh.util.concatenate([head.mesh, torso.mesh()])
    cues = refine.Cues(hair, face, body, *wild.gabor_orientation(image, hair))
    # The fitting model needs gradients through 3D grid sampling. Use CUDA
    # where supported, CPU for Metal and non-accelerated installations.
    target = refine.Target(cues, wild.camera(fit), fit['head_scale'], bust,
                           device='cuda' if device == 'cuda' else 'cpu')

    # Override just this module's distance kernel in the private job process.
    refine.torch = SimpleNamespace(**vars(torch))
    refine.torch.cdist = nearest_distance

    # Count actual fitting steps, independent of the upstream log format.
    steps = 0

    def progress(_optimizer, _args, _kwargs):
        nonlocal steps
        steps += 1
        if steps % 10 == 0:
            report('fit', 'Fitting the strands to the portrait', iteration=steps)

    with register_optimizer_step_post_hook(progress):
        points, info = refine.refine(strands.numpy(), target, head, torso, float(xyz[wild.CHIN, 1]),
                                     iters=500, seed=0)
    if np.abs(points[:, 0] - strands[:, 0].numpy()).max() > .0001:
        reject('SAFE-Hair lost the original strand roots during fitting.')
    color = estimate_hair_colors(torch.from_numpy(points), photo, camera, head.surface_samples(),
                                 hair_mask=torch.from_numpy(mask))['color']
    rgb = (linear_to_srgb(color) * 255).round().int().tolist()
    return points, ids, ''.join(f'{value:02x}' for value in rgb), info.get('grow_to')


def cached_strands(asset, sha):
    import numpy as np
    meta = json.loads(asset.with_suffix('.json').read_text())
    if (meta.get('upload_sha256', meta.get('source_sha256')) != sha or meta['units'] != 'mm'
            or meta['refine']['iterations'] != 500):
        reject('The SAFE-Hair result does not match this portrait.')
    with np.load(asset, allow_pickle=False) as groom:
        return groom['points'], groom['follicle_id'], meta['hair_color_srgb'], meta['refine'].get('grow_to')


def export(work, points, ids, color, edge):
    import numpy as np
    n, t, dims = points.shape
    if (not 0 < n <= 32768 or t not in (48, 64) or dims != 3
            or not np.isfinite(points).all() or np.abs(points).max() > 5000
            or ids.shape != (n,) or ids.dtype.kind not in 'iu'
            or ids.min() < 0 or ids.max() >= 32768 or len(np.unique(ids)) != n
            or not re.fullmatch('[0-9a-fA-F]{6}', color)):
        reject('The local model returned invalid strands.')
    report('export', 'Preparing the strands', edge=edge)
    with (work / 'strands.bin').open('wb') as out:
        out.write(struct.pack('<IIII', n, t, int(color, 16), 0x31464853))
        ids.astype('<u4', copy=False).tofile(out)
        points.astype('<f4', copy=False).tofile(out)


def main():
    os.umask(0o077)
    args = argparse.ArgumentParser()
    args.add_argument('--probe', action='store_true')
    args.add_argument('--cpu', action='store_true')
    args.add_argument('home', type=Path)
    options = args.parse_args()
    home, work = options.home.resolve(), Path.cwd()
    configure(home, work)
    if not options.probe:
        sha = digest(work / 'portrait')
        asset = None if options.cpu else previous_solve(home, sha)
        if asset is not None:
            return export(work, *cached_strands(asset, sha))
        source = prepare_image(work)
        report('loading', 'Loading the local model')

    import cv2
    import numpy as np
    import torch
    import trimesh

    if not trimesh.ray.has_embree:
        reject('The SAFE-Hair ray tracer could not load. Run hair setup again.')
    torch.set_num_threads(3)
    cv2.setNumThreads(1)
    torch.manual_seed(0)
    np.random.seed(0)
    device = device_for(torch, options.cpu)
    assets = home / 'assets'
    if options.probe:
        return probe(assets, device)
    export(work, *solve(source, assets, device))


if __name__ == '__main__':
    try:
        with contextlib.redirect_stdout(sys.stderr):
            main()
    except Exception:
        if '--probe' in sys.argv:
            import traceback
            traceback.print_exc(file=sys.stderr)
            reject('SAFE-Hair could not load its local models. Check the installation and run setup again.')
        raise
