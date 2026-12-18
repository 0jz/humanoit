"""Measure an upright front portrait using caller-provided local MediaPipe models."""
import argparse
import json
import os
from pathlib import Path

import mediapipe as mp
import numpy as np
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
from PIL import Image, ImageOps

from hair_contours import compare_contours, suggest_cheek


def measure(photo, face_model, segment_model, view=None):
    with Image.open(photo) as source:
        if source.width * source.height > 32_000_000:
            raise ValueError("Crop to a portrait under 32 MP.")
        source = ImageOps.exif_transpose(source).convert("RGB")
        if view in ("approved", "fitted"):
            # Hair fit-preview front panels, see src/wizard/comparison.js.
            if source.size != (2400, 2400):
                raise ValueError("Use the original 2400 x 2400 Hair fit-preview sheet.")
            left = 40 if view == "approved" else 1208
            source = source.crop((left, 100, left+1152, 1100))
        elif view == "triptych":
            if source.width != 3*source.height:
                raise ValueError("Expected three square preview tiles in one row.")
            source = source.crop((0, 0, source.height, source.height))
        source.thumbnail((800, 800))
        rgb = np.array(source)
    image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
    options = vision.FaceLandmarkerOptions(
        base_options=python.BaseOptions(model_asset_path=str(face_model)), num_faces=2)
    with vision.FaceLandmarker.create_from_options(options) as detector:
        faces = detector.detect(image).face_landmarks
    if len(faces) != 1:
        raise ValueError("Use one front face. Split a contact sheet into separate views.")
    h, w = rgb.shape[:2]
    face = np.array([(v.x*w, v.y*h) for v in faces[0]])
    eyes = face[[33, 263]]
    center = eyes.mean(0)
    span = np.linalg.norm(eyes[1]-eyes[0])
    if span < 42 or abs(eyes[1, 1]-eyes[0, 1]) > .12*span or abs(face[1, 0]-center[0]) > .18*span:
        raise ValueError("Use a larger, upright frontal crop or measure the rows by hand.")
    # Outer canthi span about 92 mm. The eye line is just below the pivot.
    scale = span/92
    yy, xx = np.indices((h, w))
    x, y = (xx-center[0])/scale, (center[1]-yy)/scale-9
    config = vision.ImageSegmenterOptions(
        base_options=python.BaseOptions(model_asset_path=str(segment_model)), output_confidence_masks=True)
    with vision.ImageSegmenter.create_from_options(config) as parser:
        result = parser.segment(image)
        scores = result.confidence_masks[parser.labels.index("hair")].numpy_view().copy().squeeze()
    mask = (scores > .55) & (abs(x) < 240) & (y < 185)
    if mask.sum() < 500:
        raise ValueError("Too little visible hair for a reliable outline.")
    front = []
    for level in range(110, -501, -20):
        stripe = x[mask & (abs(y-level) < 4)]
        if len(stripe) > 10:
            a, b = np.percentile(stripe, [2, 98]).round().astype(int)
            if a < -20 and b > 20:
                front.append([level, int(a), int(b)])
    # Keep dense face-level measurements separate from the sparse design.
    # One side can be occluded even when the other has a continuous edge.
    contours = {}
    for name, sign in (("left", -1), ("right", 1)):
        inner, outer = {}, {}
        for level in range(50, -101, -10):
            stripe = sign*x[mask & (abs(y-level) < 4) & (sign*x > 0)]
            if len(stripe) > 10:
                a, b = np.percentile(stripe, [2, 98])
                if b > 20:
                    outer[level] = float(b)
                if a > 20:
                    inner[level] = float(a)
        contours[name+"Inner"] = inner
        contours[name+"Outer"] = outer
    tips = []
    for side in [-1, 1]:
        visible = y[mask & (x*side > 23)]
        if len(visible) < 80:
            raise ValueError("One side is missing. Set the two ends manually.")
        tips.append(int(np.clip(np.percentile(visible, .8), -680, 5)))
    peak = np.percentile(y[mask], 99)
    pixels = rgb[mask].astype(float)
    luma = pixels @ [.2126, .7152, .0722]

    def swatch(p):
        near = abs(luma-np.percentile(luma, p)) < 6
        return "#%02x%02x%02x" % tuple(np.median(pixels[near], 0).astype(int))

    length = min(tips)
    family = "crop" if length > -82 else "bob" if length > -175 else "layers"
    spec = dict(family=family, front=front, color=swatch(64), accent=swatch(86),
                rootColor=swatch(18), lift=int(np.clip(peak-111, 2, 30)))
    if family != "crop":
        spec["ends"] = tips
    if mask[0].any() or mask[-1].any() or mask[:, 0].any() or mask[:, -1].any():
        print("Warning: cropped hair. Correct ends and outline manually.")
    # Inspect segmentation on the source before trusting the lower contours.
    rgb[mask] = .6*rgb[mask]+.4*np.array([0, 240, 195])
    return spec, Image.fromarray(rgb), contours


def review(target, observed, design):
    # Measure both sides at every shared level. Never fill a missing row
    # with a zero error, and never shift the reference for the next score.
    reference = {y: (a, b) for y, a, b in target["front"]}
    actual = {y: (a, b) for y, a, b in observed["front"]}
    shared = sorted(reference.keys() & actual.keys(), reverse=True)
    errors = {y: [a-b for a, b in zip(actual[y], reference[y])] for y in shared}
    values = [abs(v) for row in errors.values() for v in row]
    report = dict(rows=errors, missing=sorted(reference.keys()-actual.keys()),
                  extra=sorted(actual.keys()-reference.keys()), sharedRows=len(shared),
                  meanEdgeMm=round(sum(values)/len(values), 2) if values else None,
                  note="Estimated front edges at 92 mm outer eye spacing. Check masks, internal flow and both views.")
    candidate = dict(design)
    if len(shared) >= 4 and "front" in design:
        rows = []
        for y, a, b in design["front"]:
            l, r = errors.get(y, (0, 0))
            # A small damped correction. Large discrepancies often mean
            # bad masks or the wrong structure, so leave those to the agent.
            if max(abs(l), abs(r)) < 24:
                a, b = round(a-.6*l), round(b-.6*r)
            rows.append([y, a, b])
        candidate["front"] = rows
    if "ends" in observed and "ends" in target:
        diff = [a-b for a, b in zip(observed["ends"], target["ends"])]
        report["tipDeltaMm"] = diff
        if "ends" in design and max(map(abs, diff)) < 30:
            candidate["ends"] = [round(v-.65*e) for v, e in zip(design["ends"], diff)]
    return report, candidate


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    for arg in ("photo", "face_model", "hair_model", "output"):
        cli.add_argument(arg, type=Path)
    modes = cli.add_mutually_exclusive_group()
    modes.add_argument("--wizard", type=Path, metavar="DESIGN",
                       help="Use the Hair fit-preview sheet in place of the photo. Compare its front pair.")
    modes.add_argument("--review", type=Path, nargs=2, metavar=("DESIGN", "TRIPTYCH"),
                       help="Measure a settled preview, then suggest a new design without applying it.")
    args = cli.parse_args()
    if any((p/".git").exists() for p in args.output.resolve().parents):
        cli.error("Keep studies outside Git.")
    spec, overlay, target = measure(args.photo, args.face_model, args.hair_model,
                                    "approved" if args.wizard else None)
    os.umask(0o077)
    args.output.mkdir(mode=0o700)
    if args.review or args.wizard:
        design, views = args.review or (args.wizard, args.photo)
        observed, result, actual = measure(views, args.face_model, args.hair_model,
                                           "fitted" if args.wizard else "triptych")
        report, spec = review(spec, observed, json.loads(design.read_text()))
        report.update(compare_contours(target, actual))
        cheek = suggest_cheek(spec, report["contours"])
        if cheek is not None:
            spec["cheek"] = cheek
        if report["missing"] or report["extra"]:
            report["warnings"].append("Outline coverage differs. Check the crown and ends.")
        for warning in report["warnings"]:
            print("Check:", warning)
        (args.output/"review.json").write_text(json.dumps(report, indent=2)+"\n")
        result.save(args.output/"settled-mask.png")
        print("Shared rows:", report["sharedRows"], "mean edge error (estimated mm):", report["meanEdgeMm"])
    (args.output/"design.json").write_text(json.dumps(spec, indent=2)+"\n")
    overlay.save(args.output/"mask.png")
    print("Check mask.png. Confirm family, part, fringe, routing and pigment in design.json.")
