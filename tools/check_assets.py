#!/usr/bin/env python3
"""assets/manifest.js の検査（Codex / Claude Code 共通。画像を追加したら必ず実行）

  python3 tools/check_assets.py

調べること:
  - manifest.js が厳密な JSON として読めるか
  - キャラの id が data.js に存在するか（"id:1" のような2人目以降の体も可）
  - ステージのキーが data.js の THEMES に存在するか
  - 画像ファイルがあるか、PNG として開けるか、キャラ画像の背景が透明か
  - frames の数と画像の横幅が割り切れるか
問題があれば終了コード 1 で終わる。
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
errors, warns = [], []


def err(msg):
    errors.append(msg)


def warn(msg):
    warns.append(msg)


def read(path):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        return f.read()


def load_manifest():
    src = read('assets/manifest.js')
    m = re.search(r'window\.YZ_ASSETS\s*=\s*(\{.*\})\s*;?\s*$', src, re.S)
    if not m:
        sys.exit('assets/manifest.js に "window.YZ_ASSETS = {...};" が見つかりません')
    try:
        return json.loads(m.group(1))
    except json.JSONDecodeError as e:
        sys.exit(f'assets/manifest.js の中身が JSON として読めません: {e}\n'
                 '（キーは "" で囲む・末尾のカンマ禁止・コメント禁止）')


def known_ids():
    src = read('data.js')
    ids = set(re.findall(r"\bid:\s*'([a-z0-9_]+)'", src))
    themes = set(re.findall(r'^\s{2}([a-z_]+):\s*\{\s*walls', src, re.M))
    return ids, themes


def check_image(path, need_alpha=False, frames=1):
    full = os.path.join(ROOT, path)
    if not os.path.isfile(full):
        err(f'画像がありません: {path}')
        return
    if not path.lower().endswith('.png'):
        warn(f'PNG 以外の画像です: {path}')
    try:
        from PIL import Image
    except ImportError:
        warn('Pillow がないため、画像の中身は調べていません（pip install Pillow）')
        return
    try:
        im = Image.open(full)
        im.load()
    except Exception as e:  # noqa: BLE001
        err(f'画像を開けません: {path} ({e})')
        return
    w, h = im.size
    if frames > 1 and w % frames:
        warn(f'{path}: 横幅 {w}px が frames={frames} で割り切れません')
    if need_alpha:
        a = im.convert('RGBA').getchannel('A')
        if a.getextrema()[0] > 0:
            err(f'{path}: 背景が透明になっていません（tools/art.py sprite / prop で加工してください）')
    if max(w, h) > 2048:
        warn(f'{path}: {w}x{h}px は大きすぎます（重くなるので 1024px 以下を推奨）')


def main():
    m = load_manifest()
    ids, themes = known_ids()
    for key, a in (m.get('chars') or {}).items():
        base = key.split(':')[0]
        if base != 'player' and base not in ids:
            err(f'chars."{key}": data.js にないキャラ id です')
        if 'src' not in a:
            err(f'chars."{key}": src がありません')
            continue
        fr = a.get('frames', 1)
        if fr not in (1, 2, 4):
            err(f'chars."{key}": frames は 1, 2, 4 のどれかにしてください')
        check_image(a['src'], need_alpha=True, frames=fr)
        if a.get('back'):
            check_image(a['back'], need_alpha=True, frames=fr)
        h = a.get('h', 72)
        if not (24 <= h <= 140):
            warn(f'chars."{key}": h={h} は大きすぎる/小さすぎるかもしれません（人は 72 前後）')
    for key, s in (m.get('stages') or {}).items():
        if key not in themes:
            err(f'stages."{key}": data.js の THEMES にないキーです（{", ".join(sorted(themes))}）')
        for f in ('road', 'walk'):
            if s.get(f):
                check_image(s[f])
        for b in s.get('buildings', []):
            check_image(b)
        for p in s.get('props', []):
            if 'src' not in p:
                err(f'stages."{key}".props: src がありません')
            else:
                check_image(p['src'], need_alpha=True)
    # 登録されていない画像（置き忘れ）
    listed = set()
    for a in (m.get('chars') or {}).values():
        listed.update(x for x in (a.get('src'), a.get('back')) if x)
    for s in (m.get('stages') or {}).values():
        listed.update(x for x in (s.get('road'), s.get('walk')) if x)
        listed.update(s.get('buildings', []))
        listed.update(p.get('src') for p in s.get('props', []) if p.get('src'))
    for d in ('assets/chars', 'assets/bg'):
        for dp, _, fs in os.walk(os.path.join(ROOT, d)):
            for f in fs:
                if f.lower().endswith('.png'):
                    rel = os.path.relpath(os.path.join(dp, f), ROOT).replace(os.sep, '/')
                    if rel not in listed:
                        warn(f'manifest に登録されていない画像: {rel}')

    for w in warns:
        print('注意:', w)
    for e in errors:
        print('エラー:', e)
    n_c = len(m.get('chars') or {})
    n_s = len(m.get('stages') or {})
    print(f'キャラ {n_c} 件・ステージ {n_s} 件を確認しました。' + ('問題ありません。' if not errors else f'エラー {len(errors)} 件。'))
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
