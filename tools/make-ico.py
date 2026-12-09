"""把一张 256px PNG 打成 Explorer 一定认得的 .ico（全 DIB 帧，不用 PNG 压缩帧）。"""
import struct, sys
from PIL import Image

src = Image.open(sys.argv[1]).convert("RGBA")
out = sys.argv[2]
sizes = [16, 24, 32, 48, 64, 128, 256]

frames = []
for s in sizes:
    im = src.resize((s, s), Image.LANCZOS)
    px = im.load()
    rows = []
    for y in range(s - 1, -1, -1):          # DIB 是自下而上
        row = bytearray()
        for x in range(s):
            r, g, b, a = px[x, y]
            row += bytes((b, g, r, a))
        rows.append(bytes(row))
    xor = b"".join(rows)
    # AND 掩码：1bit/px，行按 4 字节对齐；透明处置 1
    mask_row_bytes = ((s + 31) // 32) * 4
    mask = bytearray()
    for y in range(s - 1, -1, -1):
        bits = bytearray(mask_row_bytes)
        for x in range(s):
            if px[x, y][3] < 128:
                bits[x >> 3] |= 1 << (7 - (x & 7))
        mask += bits
    hdr = struct.pack("<IiiHHIIiiII", 40, s, s * 2, 1, 32, 0, len(xor) + len(mask), 0, 0, 0, 0)
    frames.append((s, hdr + xor + bytes(mask)))

off = 6 + 16 * len(frames)
dirs, blobs = b"", b""
for s, data in frames:
    dirs += struct.pack("<BBBBHHII", 0 if s == 256 else s, 0 if s == 256 else s, 0, 0, 1, 32, len(data), off)
    off += len(data)
    blobs += data

with open(out, "wb") as f:
    f.write(struct.pack("<HHH", 0, 1, len(frames)) + dirs + blobs)

im = Image.open(out)
print("wrote", out, len(frames), "frames", sorted(im.info["sizes"]))