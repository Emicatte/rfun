"""Phone copy of a Unity Web build's data file, with ASTC textures.

Why: these builds store their textures uncompressed (RGBA32: Pizza Panic has 391 MB of them) or in
desktop compression (DXT), which phones cannot use and Unity expands to RGBA32 on the device. On an
iPhone that alone is more memory than Safari lets a page use, and Safari reloads the page ("A problem
repeatedly occurred"). Unity's own answer for mobile browsers is a second data file with ASTC
textures, picked at load time; the engine code (framework and wasm) is the same. This script makes
that file from the exported one, since we do not have the Unity projects: every RGBA32, RGB24,
ARGB32, DXT1 and DXT5 texture is re-encoded as ASTC 4x4 (8 bits per pixel, the format iPhones and
most Android phones decode in hardware), same size, same mip levels, same channels. Nothing else in
the data file changes.

Usage (needs UnityPy, which brings astc-encoder-py):
  python games-host/tools/phone-textures.py <in.data[.br]> <out.data[.br]>
"""

import io
import struct
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import brotli  # pip install brotli
import astc_encoder
import UnityPy
from PIL import Image

# TextureFormat values: RGB24, RGBA32, ARGB32, DXT1, DXT5.
CONVERT = {3, 4, 5, 10, 12}
ASTC_4x4 = 48  # TextureFormat.ASTC_4x4 (RGB or RGBA)
QUALITY = 60  # astcenc "medium"


def read_container(raw):
    if not raw.startswith(b"UnityWebData1.0\0"):
        raise ValueError("not a Unity Web data file")
    header_size = struct.unpack_from("<I", raw, 16)[0]
    entries, pos = [], 20
    while pos < header_size:
        offset, size, name_len = struct.unpack_from("<III", raw, pos)
        name = raw[pos + 12 : pos + 12 + name_len].decode()
        pos += 12 + name_len
        entries.append((name, raw[offset : offset + size]))
    return entries


def write_container(entries):
    header_size = 20 + sum(12 + len(name.encode()) for name, _ in entries)
    head, body, offset = [b"UnityWebData1.0\0", struct.pack("<I", header_size)], [], header_size
    for name, data in entries:
        encoded = name.encode()
        head.append(struct.pack("<III", offset, len(data), len(encoded)) + encoded)
        body.append(data)
        offset += len(data)
    return b"".join(head + body)


def encode_levels(job):
    """RGBA rows bottom-up (Unity's order) -> ASTC 4x4 for every mip level."""
    width, height, mips, rgba = job
    context = astc_encoder.ASTCContext(
        astc_encoder.ASTCConfig(astc_encoder.ASTCProfile.LDR, 4, 4, block_z=1, quality=QUALITY)
    )
    base = Image.frombytes("RGBA", (width, height), rgba)
    out = []
    for level in range(mips):
        w, h = max(1, width >> level), max(1, height >> level)
        img = base if level == 0 else base.resize((w, h), Image.Resampling.BOX)
        out.append(context.compress(astc_encoder.ASTCImage(astc_encoder.ASTCType.U8, w, h, 1, img.tobytes()), astc_encoder.ASTCSwizzle.from_str("RGBA")))
    return b"".join(out)


def main(src, dst):
    started = time.time()
    raw = open(src, "rb").read()
    if src.endswith(".br"):
        raw = brotli.decompress(raw)
    entries = read_container(raw)
    files = dict(entries)

    env = UnityPy.load(io.BytesIO(files["data.unity3d"]))
    targets, jobs = [], []
    before = after = 0
    for obj in env.objects:
        if obj.type.name != "Texture2D":
            continue
        tex = obj.read()
        if int(tex.m_TextureFormat) not in CONVERT or not tex.m_Width or not tex.m_Height:
            continue
        mips = max(1, tex.m_MipCount or 1)
        img = tex.image.convert("RGBA").transpose(Image.Transpose.FLIP_TOP_BOTTOM)  # back to Unity's row order
        before += len(tex.get_image_data())
        targets.append((obj, tex, mips))
        jobs.append((tex.m_Width, tex.m_Height, mips, img.tobytes()))

    with ProcessPoolExecutor() as pool:
        encoded = list(pool.map(encode_levels, jobs, chunksize=4))

    for (obj, tex, mips), data in zip(targets, encoded):
        tex.m_TextureFormat = ASTC_4x4
        tex.image_data = data
        tex.m_CompleteImageSize = len(data)
        tex.m_MipCount = mips
        tex.save()
        after += len(data)

    bundle = env.file.save(packer="lz4")
    out_entries = [(name, bundle if name == "data.unity3d" else data) for name, data in entries]
    out = write_container(out_entries)
    if dst.endswith(".br"):
        out = brotli.compress(out, quality=11, lgwin=24)
    open(dst, "wb").write(out)
    print(
        f"{len(targets)} textures to ASTC 4x4: {before / 1048576:.0f} MB -> {after / 1048576:.0f} MB; "
        f"wrote {dst} ({len(out) / 1048576:.1f} MB) in {time.time() - started:.0f} s"
    )


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
