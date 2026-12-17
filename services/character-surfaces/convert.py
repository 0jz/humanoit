"""Prepare the iris picker and rendering palette in private staging."""
from runpy import run_path
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys
import zlib

import numpy as np
from PIL import Image


# Isolated Python omits the script directory from its import path.
blocks = run_path(str(Path(__file__).resolve().with_name("blocks.py")))
require = blocks["require"]


def palette(item, decode):
    with Path(item["path"]).open("rb") as source:
        data = source.read(item["bytes"] + 1)
    require(len(data) == item["bytes"] and sha256(data).hexdigest() == item["sha256"])
    require(b"TSCF_UEDELTA" in data and b"TSF_BGRA8" in data)
    encoded = blocks["pixels_from_blocks"](data, decode)
    # The palette has four independent 64-row bands of vertical BGRA deltas.
    values = np.frombuffer(encoded, "u1").reshape(4, 64, 512, 4)
    np.cumsum(values, axis=1, dtype=values.dtype, out=values)
    values[..., [0, 2]] = values[..., [2, 0]]
    return values.reshape(256, 512, 4)


def binary(data):
    # Fix metadata across Python versions. Preserve the macOS OS marker of
    # the existing Humanoit gzip archives even on Windows.
    stream = zlib.compressobj(4, zlib.DEFLATED, -15)
    payload = stream.compress(data) + stream.flush()
    return b"\x1f\x8b\x08\0\0\0\0\0\0\x13" + payload + struct.pack("<II", zlib.crc32(data), len(data))


def generate(job, decode):
    values = palette(job["inputs"]["T_iris_color_picker.uasset"], decode)
    # Only numbered filenames are allowed in the private working directory.
    outputs = job["outputs"]
    with Path(str(outputs.index("Runtime/epic/eyes/picker.png"))).open("xb") as output:
        Image.fromarray(values).save(output, format="PNG")
    with Path(str(outputs.index("Runtime/epic/eyes/picker.bin"))).open("xb") as output:
        output.write(binary(values.tobytes()))


if __name__ == "__main__":
    unpack = blocks["decoder"]()
    if sys.argv[1:] != ["--check"]:
        generate(json.load(sys.stdin), unpack)
