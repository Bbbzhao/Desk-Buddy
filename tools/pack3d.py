"""把 tmp/frames 里的 3D 帧拼成动图 WebP：assets/fig3d/<id>-<view>.webp"""
import os
import sys
from PIL import Image

SRC = 'tmp/frames'
DST = 'assets/fig3d'
os.makedirs(DST, exist_ok=True)
PAD = 3
WIDTH = 200


def content_bbox(frames):
    box = None
    for im in frames:
        a = im.getchannel('A')
        bb = a.point(lambda v: 255 if v > 10 else 0).getbbox()
        if bb is None:
            continue
        box = bb if box is None else (
            min(box[0], bb[0]), min(box[1], bb[1]),
            max(box[2], bb[2]), max(box[3], bb[3]),
        )
    return box


def pack(ex_id, view):
    frames = []
    n = len([f for f in os.listdir(SRC) if f.startswith(f"{ex_id}-{view}-")])
    for i in range(n):
        p = os.path.join(SRC, f'{ex_id}-{view}-{i}.png')
        if not os.path.exists(p):
            return None
        frames.append(Image.open(p).convert('RGBA'))
    box = content_bbox(frames)
    if box is None:
        return None
    box = (
        max(0, box[0] - PAD), max(0, box[1] - PAD),
        min(frames[0].width, box[2] + PAD), min(frames[0].height, box[3] + PAD),
    )
    cropped = [f.crop(box) for f in frames]
    w, h = cropped[0].size
    # 补成正方形，保证不同动作（坐/站）在卡片里高度观感一致
    side = max(w, h)
    sq = []
    for f in cropped:
        c = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        c.paste(f, ((side - w) // 2, (side - h) // 2), f)
        sq.append(c)
    cropped = sq
    w = h = side
    nh = round(h * WIDTH / w)
    small = [f.resize((WIDTH, nh), Image.LANCZOS) for f in cropped]
    out = os.path.join(DST, f'{ex_id}-{view}.webp')
    small[0].save(out, save_all=True, append_images=small[1:], duration=200,
                  loop=0, quality=82, method=4, lossless=False)
    return out, w, h, os.path.getsize(out)


if __name__ == '__main__':
    ids = sys.argv[1:]
    views = ['front', 'quarter', 'side', 'back']
    for ex in ids:
        for v in views:
            if not os.path.exists(f'{SRC}/{ex}-{v}-0.png'):
                print('skip ' + ex + '-' + v); continue
            r = pack(ex, v)
            print(('ok  ' if r else 'miss') + f' {ex}-{v}' + (f' {r[2]}px {r[3] // 1024}KB' if r else ''))