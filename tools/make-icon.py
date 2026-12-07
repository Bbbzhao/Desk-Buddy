from PIL import Image, ImageDraw
import os

S = 640          # 先画大图再缩，边缘更干净
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

GREEN = (88, 204, 2, 255)
GREEN_DEEP = (70, 163, 2, 255)
W = (255, 255, 255, 255)
MINT = (214, 255, 186, 255)


def rr(box, radius, fill):
    d.rounded_rectangle(box, radius=radius, fill=fill)


def bar(p0, p1, w, color=W):
    d.line([p0, p1], fill=color, width=w)
    r = w / 2
    for p in (p0, p1):
        d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=color)


# 底板（下沿多 12px 做厚度）
rr([26, 38, S - 26, S - 10], 132, GREEN_DEEP)
rr([26, 26, S - 26, S - 34], 132, GREEN)

# 椅子：靠背 + 坐面 + 两条腿（放大到能占满 70%，小尺寸才认得出）
bar((196, 156), (196, 384), 46)          # 靠背
bar((182, 396), (440, 396), 46)          # 坐面
bar((244, 420), (244, 520), 34)          # 前腿
bar((392, 420), (392, 520), 34)          # 后腿

# 弹力带：从椅背上挂下来，绕一圈
d.arc([300, 150, 560, 400], start=196, end=356, fill=MINT, width=34)

# 缩到各种尺寸
out = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "assets", "icon.ico"))
img.resize((256, 256), Image.LANCZOS).save(
    out, sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (24, 24), (16, 16)]
)
print("ico ->", out, os.path.getsize(out), "bytes")

# 顺手存一张 PNG 预览
prev = Image.new("RGBA", (760, 300), (255, 255, 255, 255))
x = 24
for s in (256, 128, 64, 48, 32, 16):
    prev.alpha_composite(img.resize((s, s), Image.LANCZOS), (x, 20 + (256 - s) // 2))
    x += s + 20
prev.save(os.path.join(os.path.dirname(__file__), "..", "tmp", "icon-preview.png"))