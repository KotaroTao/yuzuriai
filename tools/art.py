#!/usr/bin/env python3
"""ゆずりあいEX 画像加工ツール（Codex / Claude Code 共通）

画像生成AIで作った画像を、ゲームで使える形にそろえる。
必要なもの: Python 3.9 以上と Pillow（pip install Pillow）

使い方（詳しくは docs/ART_GUIDE.md）:

  # キャラ：背景を透明にし、コマごとに切り出して大きさと足元をそろえる
  python3 tools/art.py sprite assets/raw/normal.png assets/chars/normal.png --frames 2

  # 背景のタイル（車道・歩道）：上下につなげてもつなぎ目が出ないようにする
  python3 tools/art.py tile assets/raw/hokkaido_walk.png assets/bg/hokkaido/walk.png --width 180

  # 建物の正面：縦横比 3:5 に切りそろえる
  python3 tools/art.py facade assets/raw/hokkaido_ramen.png assets/bg/hokkaido/ramen.png

  # 小物（街灯・雪だるまなど）：背景を透明にして余白を切る
  python3 tools/art.py prop assets/raw/snowman.png assets/bg/hokkaido/snowman.png --height 120

共通オプション:
  --pixel N   一度 N ドットの高さまで縮めてから拡大し直し、ドット絵らしくする
  --colors N  色数を N 色に減らす（ドット絵向け。例 32）
"""
import argparse
import os
import sys
from collections import deque

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    sys.exit('Pillow が必要です: pip install Pillow')


# ---------------------------------------------------------------- 共通の処理

def load_rgba(path):
    return Image.open(path).convert('RGBA')


def has_transparency(im):
    a = im.getchannel('A')
    lo, _ = a.getextrema()
    return lo < 250


def remove_background(im, tol=40):
    """四隅とつながっている「背景色に近い色」を透明にする（すでに透明な画像はそのまま）。"""
    if has_transparency(im):
        return im
    w, h = im.size
    px = im.load()
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]

    def near(c, ref):
        return abs(c[0] - ref[0]) + abs(c[1] - ref[1]) + abs(c[2] - ref[2]) <= tol

    seen = bytearray(w * h)
    q = deque()
    for (x, y) in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        q.append((x, y))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        c = px[x, y]
        if not any(near(c, ref) for ref in corners):
            continue
        px[x, y] = (c[0], c[1], c[2], 0)
        if x > 0: q.append((x - 1, y))
        if x < w - 1: q.append((x + 1, y))
        if y > 0: q.append((x, y - 1))
        if y < h - 1: q.append((x, y + 1))
    return im


def clean_alpha(im, cut=40):
    """半透明のふちを、完全な透明か不透明に分ける（ドット絵のふちをくっきりさせる）。"""
    r, g, b, a = im.split()
    a = a.point(lambda v: 0 if v < cut else 255)
    return Image.merge('RGBA', (r, g, b, a))


def bbox(im):
    return im.getchannel('A').getbbox()


def pixelate(im, dots_h):
    """高さ dots_h ドットまで縮めてから元の大きさに戻す（くっきりしたドット絵にする）。"""
    w, h = im.size
    if dots_h <= 0 or dots_h >= h:
        return im
    sw = max(1, round(w * dots_h / h))
    small = im.resize((sw, dots_h), Image.Resampling.BOX)
    small = clean_alpha(small)
    return small.resize((w, h), Image.Resampling.NEAREST)


def reduce_colors(im, n):
    if not n:
        return im
    alpha = im.getchannel('A')
    rgb = im.convert('RGB').quantize(colors=n, method=Image.Quantize.MEDIANCUT).convert('RGB')
    out = rgb.convert('RGBA')
    out.putalpha(alpha)
    return out


def split_frames(im, n):
    """横に並んだ n コマを切り出す。透明な縦の列で区切れていればそれを使い、だめなら等分する。"""
    if n <= 1:
        return [im]
    w, h = im.size
    a = im.getchannel('A').load()
    empty = [all(a[x, y] == 0 for y in range(0, h, 2)) for x in range(w)]
    runs, start = [], None
    for x in range(w + 1):
        filled = x < w and not empty[x]
        if filled and start is None:
            start = x
        elif not filled and start is not None:
            runs.append((start, x))
            start = None
    runs = [r for r in runs if r[1] - r[0] > w * 0.03]
    if len(runs) == n:
        return [im.crop((x0, 0, x1, h)) for (x0, x1) in runs]
    fw = w // n
    return [im.crop((i * fw, 0, (i + 1) * fw, h)) for i in range(n)]


def save(im, out):
    os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
    im.save(out, optimize=True)
    print(f'書き出し: {out}  {im.size[0]}x{im.size[1]}')


# ---------------------------------------------------------------- サブコマンド

def cmd_sprite(args):
    im = remove_background(load_rgba(args.input), args.tol)
    im = clean_alpha(im)
    frames = split_frames(im, args.frames)
    crops = []
    for f in frames:
        bb = bbox(f)
        if not bb:
            sys.exit('コマの中に絵が見つかりません（背景の透明化に失敗した可能性があります。--tol を変えてみてください）')
        crops.append(f.crop(bb))
    # いちばん背の高いコマを基準に、全コマを同じ倍率で縮める
    scale = args.height / max(c.size[1] for c in crops)
    crops = [c.resize((max(1, round(c.size[0] * scale)), max(1, round(c.size[1] * scale))), Image.Resampling.LANCZOS) for c in crops]
    fw = max(c.size[0] for c in crops) + args.pad * 2
    fh = args.height + args.pad
    sheet = Image.new('RGBA', (fw * len(crops), fh), (0, 0, 0, 0))
    for i, c in enumerate(crops):
        # 横は真ん中、縦は足元（下の端）をそろえる
        sheet.alpha_composite(c, (i * fw + (fw - c.size[0]) // 2, fh - c.size[1]))
    sheet = clean_alpha(sheet)
    if args.pixel:
        sheet = pixelate(sheet, round(args.pixel * fh / args.height))
    sheet = reduce_colors(sheet, args.colors)
    save(sheet, args.output)
    print(f'manifest には "frames": {len(crops)} と書いてください')


def make_seamless_v(im, blend):
    """上下をなめらかにつなぐ：下の端の帯を上の端に重ねて溶かし、その帯を切り落とす。"""
    w, h = im.size
    blend = max(2, min(blend, h // 3))
    top = im.crop((0, 0, w, blend))
    bottom = im.crop((0, h - blend, w, h))
    mask = Image.linear_gradient('L').resize((w, blend))  # 上が黒（下の帯を使う）→ 下が白（元の上の帯）
    mixed = Image.composite(top, bottom, mask)
    out = im.crop((0, 0, w, h - blend))
    out.paste(mixed, (0, 0))
    return out


def cmd_tile(args):
    im = load_rgba(args.input)
    if args.width:
        im = im.resize((args.width, max(1, round(im.size[1] * args.width / im.size[0]))), Image.Resampling.LANCZOS)
    im = make_seamless_v(im, round(im.size[1] * args.blend))
    if args.pixel:
        im = pixelate(im, args.pixel)
    im = reduce_colors(im, args.colors)
    save(im.convert('RGB').convert('RGBA'), args.output)


def cmd_facade(args):
    im = load_rgba(args.input)
    w, h = im.size
    # 縦横比 3:5（画面では 90×150px）に、中央を切り抜く
    target = 3 / 5
    if w / h > target:
        nw = round(h * target)
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = round(w / target)
        im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    im = im.resize((args.width, round(args.width / target)), Image.Resampling.LANCZOS)
    if args.pixel:
        im = pixelate(im, args.pixel)
    im = reduce_colors(im, args.colors)
    save(im, args.output)


def cmd_prop(args):
    im = clean_alpha(remove_background(load_rgba(args.input), args.tol))
    bb = bbox(im)
    if not bb:
        sys.exit('絵が見つかりません')
    im = im.crop(bb)
    im = im.resize((max(1, round(im.size[0] * args.height / im.size[1])), args.height), Image.Resampling.LANCZOS)
    im = clean_alpha(im)
    if args.pixel:
        im = pixelate(im, args.pixel)
    im = reduce_colors(im, args.colors)
    save(im, args.output)


def main():
    p = argparse.ArgumentParser(description='ゆずりあいEX 画像加工ツール')
    sub = p.add_subparsers(dest='cmd', required=True)

    def common(sp):
        sp.add_argument('input')
        sp.add_argument('output')
        sp.add_argument('--pixel', type=int, default=0, help='ドット絵にする（縦のドット数）')
        sp.add_argument('--colors', type=int, default=0, help='色数を減らす')

    sp = sub.add_parser('sprite', help='キャラ画像（横に並んだコマ）')
    common(sp)
    sp.add_argument('--frames', type=int, default=1, help='横に並んだコマ数（1〜4）')
    sp.add_argument('--height', type=int, default=192, help='1コマの絵の高さ(px)。画面では manifest の h に縮小される')
    sp.add_argument('--pad', type=int, default=4)
    sp.add_argument('--tol', type=int, default=40, help='背景を透明にするときの色の許容範囲')
    sp.set_defaults(fn=cmd_sprite)

    sp = sub.add_parser('tile', help='縦につなげる背景タイル（車道・歩道）')
    common(sp)
    sp.add_argument('--width', type=int, default=0, help='横幅(px)にそろえる')
    sp.add_argument('--blend', type=float, default=0.12, help='上下をなじませる帯の割合')
    sp.set_defaults(fn=cmd_tile)

    sp = sub.add_parser('facade', help='建物の正面（3:5 に切りそろえる）')
    common(sp)
    sp.add_argument('--width', type=int, default=180)
    sp.set_defaults(fn=cmd_facade)

    sp = sub.add_parser('prop', help='小物（街灯・雪だるまなど）')
    common(sp)
    sp.add_argument('--height', type=int, default=120)
    sp.add_argument('--tol', type=int, default=40)
    sp.set_defaults(fn=cmd_prop)

    args = p.parse_args()
    args.fn(args)


if __name__ == '__main__':
    main()
