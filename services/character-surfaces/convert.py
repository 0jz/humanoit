"""Generate Humanoit surface files in a private, disposable working directory.

Inputs are the exact licensed textures listed by the surface recipe. This is a
reader for those layouts, not a general-purpose UAsset importer. No engine
installation, original extraction scripts or network connection is used.
"""
from runpy import run_path
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import struct
import sys
import zlib

import numpy as np
from PIL import Image, features


# Isolated Python omits the script directory from its import path.
blocks = run_path(str(Path(__file__).resolve().with_name("blocks.py")))
require = blocks["require"]


# (format, byte count) -> (height, width, rows per vertical delta reset).
# All columns reset on the same rows in this fixed set of texture layouts.
LAYOUTS = {
    ("gray", 4096**2): (4096, 4096, 8),
    ("gray", 2048**2): (2048, 2048, 16),
    ("bgra", 4 * 2048**2): (2048, 2048, 32),
    ("bgra", 4 * 1024**2): (1024, 1024, 32),
    ("bgra", 4 * 500**2): (500, 500, 72),
    ("bgra", 4 * 256**2): (256, 256, 128),
    ("bgra", 4 * 512 * 256): (256, 512, 64),
    ("wide", 8 * 1024**2): (1024, 1024, 64),
}


def image_plane(texture, decode):
    require(b"TSCF_UEDELTA" in texture)
    fmt, = [name for tag, name in [(b"TSF_G8", "gray"), (b"TSF_BGRA8", "bgra"),
                                   (b"TSF_RGBA16", "wide")] if tag in texture]
    encoded = blocks["pixels_from_blocks"](texture, decode)
    height, width, reset = LAYOUTS[fmt, len(encoded)]
    values = np.frombuffer(encoded, "<u2" if fmt == "wide" else "u1").reshape(height, width, -1)
    for top in range(0, height, reset):
        band = values[top:top + reset]
        if fmt == "wide":
            np.subtract(band[1:], 0x8080, out=band[1:])
        np.cumsum(band, axis=0, dtype=values.dtype, out=band)
    if fmt == "bgra":
        values[:, :, [0, 2]] = values[:, :, [2, 0]]
    return values


def binary(data, level):
    # Fix metadata across Python versions. Preserve the macOS OS marker of
    # the existing Humanoit gzip archives even on Windows.
    stream = zlib.compressobj(level, zlib.DEFLATED, -15)
    payload = stream.compress(data) + stream.flush()
    return b"\x1f\x8b\x08\0\0\0\0\0\0\x13" + payload + struct.pack("<II", zlib.crc32(data), len(data))


def encoded(image, fmt, **options):
    result = BytesIO()
    image.save(result, format=fmt, **options)
    return result.getvalue()


class Surfaces:
    def __init__(self, inputs, decode):
        self.inputs = inputs
        self.decode = decode

    def read(self, name):
        item = self.inputs[name]
        with Path(item["path"]).open("rb") as source:
            data = source.read(item["bytes"] + 1)
        require(len(data) == item["bytes"] and sha256(data).hexdigest() == item["sha256"])
        return data

    def texture(self, name):
        return image_plane(self.read(name + ".uasset"), self.decode)

    def makeup(self):
        for name in self.inputs:
            stem = Path(name).stem
            if not name.endswith(".uasset") or not ("Makeup_" in stem or stem.startswith("T_Foundation")):
                continue
            foundation = stem.startswith("T_Foundation")
            style = "Foundation" if foundation else stem.rsplit("_", 1)[1]
            # Scalar blush/lip masks and the red-green lanes of color masks
            # are stored as row differences modulo 256.
            mask = self.texture(stem)[:, :, :2]
            deltas = np.empty_like(mask)
            deltas[0] = mask[0]
            np.subtract(mask[1:], mask[:-1], out=deltas[1:])
            yield style + ".bin", binary(deltas.tobytes(), 6)

    def eyes(self):
        palette = self.texture("T_iris_color_picker")
        yield "picker.png", encoded(Image.fromarray(palette), "PNG")
        yield "picker.bin", binary(palette.tobytes(), 4)
        yield "tear-normal.png", encoded(Image.fromarray(self.texture("T_lacrimal_N")[..., :3]), "PNG")
        def reduce_rgb(name):
            image = Image.fromarray(self.texture(name))
            return image.resize((1024, 1024), Image.Resampling.LANCZOS).convert("RGB").tobytes()
        yield "sclera.bin", binary(reduce_rgb("T_EyeSclera_D") + reduce_rgb("T_Veins_D"), 4)
        for n in range(1, 13):
            image = Image.fromarray(self.texture(f"T_EyePreset_{n:03}"))
            preview = image.resize((196, 196), Image.Resampling.LANCZOS)
            yield f"preset-{n:02}.webp", encoded(preview, "WEBP", quality=94)
        for n, code in enumerate("ABCDEFGHI", 1):
            color = self.texture(f"T_Iris_{code}_M")
            normal = self.texture(f"T_{'Iris' if n == 1 else 'iris'}_{code}_N")
            # Round 16-bit values to 8-bit, omitting the redundant Z component.
            packed = ((normal[..., [0, 1, 3]].astype(np.uint32) + 128) // 257).astype(np.uint8)
            yield f"iris-{n}.bin", binary(color.tobytes() + packed.tobytes(), 4)
            value = (color[..., 0].astype(np.float32) - 35) * 1.5 + color[..., 1] * .17
            display = np.clip(value, 0, 255) * (color[..., 3] / 255)
            icon = Image.fromarray(display.astype(np.uint8)).resize((142, 142), Image.Resampling.LANCZOS)
            yield f"pattern-{n}.webp", encoded(icon, "WEBP", quality=95)

    def materials(self):
        yield "hair", self.texture("T_HairColorImage")[..., :3]
        for title, variant in (
            ("LongCurl", "L_Curl"),
            ("LongSlightCurl", "L_SlightCurl"),
            ("LongThickCurl", "L_ThickCurl"),
            ("ShortFine", "S_Fine"),
            ("ShortSparse", "S_Sparse"),
            ("ShortThin", "S_Thin"),
        ):
            yield title, self.texture(f"T_Eyelashes_{variant}_Coverage")[..., 0]


def generate(job, decode):
    surfaces = Surfaces(job["inputs"], decode)
    def emit(key, data):
        # Only numbered filenames are allowed in the private working directory.
        with Path(str(job["outputs"].index(key))).open("xb") as output:
            output.write(data)

    for folder, products in [("makeup", surfaces.makeup()), ("eyes", surfaces.eyes())]:
        for filename, payload in products:
            emit(f"Runtime/epic/{folder}/{filename}", payload)
    inventory = {}
    for key, array in surfaces.materials():
        payload = encoded(Image.fromarray(array), "PNG", compress_level=5)
        emit(f"Runtime/epic/head-material/{key}.png", payload)
        inventory[key] = dict(bytes=len(payload), pixels=sha256(array.tobytes()).hexdigest(),
                              shape=array.shape, sha256=sha256(payload).hexdigest())
    emit("Tables/portrait/head-textures.json", (json.dumps(inventory, indent=2) + "\n").encode())


if __name__ == "__main__":
    require(features.check("webp"))
    unpack = blocks["decoder"]()
    if sys.argv[1:] != ["--check"]:
        generate(json.load(sys.stdin), unpack)
