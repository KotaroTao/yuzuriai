# 画像の作り方ガイド（ART_GUIDE）

ゆずりあいEX のキャラと背景の画像を作るときの仕様と手順。主に Codex（画像生成）向け。

## 0. 流れ

1. `docs/ART_TODO.md` から作るものを選ぶ
2. 下の「依頼文の見本」に沿って画像を生成する（絵柄は「1. 絵柄」に合わせる）
3. 元画像を `assets/raw/` に保存する
4. `tools/art.py` で加工して `assets/chars/` や `assets/bg/<テーマ>/` に書き出す
5. `assets/manifest.js` に登録する
6. `python3 tools/check_assets.py` と `node tools/smoke_test.js --stage <番号>` を実行し、`tmp/smoke_stage*.png` で見た目を確認する
7. `docs/ART_TODO.md` の進み具合を更新して PR を出す（タイトルは `[画像] ...`）

## 1. 絵柄（スタイルガイド）

- **状態：未決定**。最初に「一般人」の見本を数パターン作ってオーナーに選んでもらい、決まったら下を書き換える。
- 決まった見本画像は `assets/style/reference.png` に置き、以降の画像はすべて **この見本を添付して「同じ絵柄で」** 依頼する（117種の絵柄をそろえるため）。

| 項目 | 方針（たたき台） |
|---|---|
| 雰囲気 | 明るく親しみやすい、ちょっとコミカル |
| 頭身 | 2.5頭身（頭が大きめ） |
| 線 | くっきりした輪郭線 |
| 色・陰影 | 明るめの色、やわらかい影を1段 |
| ドット絵にするか | 決まったらここに書く（ドット絵にする場合は加工時に `--pixel` を使う） |

## 2. 画面の大きさの目安

ゲーム画面は 360×640（論理ピクセル）。歩道は左右2列で、1列の幅は 90px。

| もの | 画面での大きさ | 画像ファイルの目安 |
|---|---|---|
| 人（大人） | 高さ 72px | 1コマの高さ 192px 前後（`tools/art.py sprite` の初期値） |
| 子ども・動物 | 高さ 40〜60px | 同上（manifest の `h` で小さく表示） |
| 横幅の大きいキャラ（荷物など） | 幅 60〜80px | 同上 |
| 車道のタイル | 幅 80px（縦にくり返す） | 幅 160px 前後 |
| 歩道のタイル | 幅 90px ×2列（縦にくり返す） | 幅 180px 前後 |
| 建物の正面 | 90×150px（縦横比 3:5） | 180×300px |
| 小物（街灯・雪だるまなど） | 高さ 30〜60px | 高さ 120px 前後 |

## 3. キャラ画像の仕様

- **向き**：こちら（画面の下）に向かって歩いてくる **正面の全身**。
  - プレイヤー（`player`）は **後ろ姿**。
  - 後ろから追い抜いてくるキャラ（ai が `behind`）は、後ろ姿を `back` に登録できる（なければ正面の絵を使う）。
- **背景**：透明 PNG。透明にできない場合は、絵に使っていない単色（白など）の背景にする（`tools/art.py` が透明にする）。
- **足元**を画像の下の端に。周りの余白は少なめ。
- **コマ**：横に並べる。1・2・4 コマのどれか。
  - 2コマ：「左足が前」「右足が前」
  - 4コマ：「左足が前」「まっすぐ」「右足が前」「まっすぐ」
  - 1コマでもよい（ゲーム側で上下に揺らし、少し傾けて歩いているように見せる）
- 2人以上で1キャラのもの（横並び・犬の散歩・行列など）：1人目を `"<id>"`、2人目以降を `"<id>:1"` `"<id>:2"` … で登録する。
  同じ見た目の人が並ぶだけなら1人目の画像だけで足りる。

## 4. 背景画像の仕様

背景は「テーマ」ごとに作る（テーマは `data.js` の `THEMES`。北海道は `hokkaido`）。

| 部品 | 仕様 |
|---|---|
| `road`（車道） | **真上から見た** 車道。縦にくり返してもつなぎ目が出ない絵（加工で `tile` を使う） |
| `walk`（歩道） | **真上から見た** 歩道のタイル。**点字ブロックは描かない**（ゲームが列の境目に描く） |
| `buildings`（建物） | 歩道に面した店や家の **正面**。縦横比 3:5。何枚でも（ゲームがランダムに並べる） |
| `props`（小物） | 街灯・標識・雪だるまなど。透明 PNG。置く場所は manifest で指定 |

雪・雨などの天気、チェックポイントやゴールの線はゲームが描く。

## 5. 加工のしかた（tools/art.py）

```bash
# キャラ（2コマ）。背景を透明にし、コマごとに切り出して大きさと足元をそろえる
python3 tools/art.py sprite assets/raw/normal.png assets/chars/normal.png --frames 2
# ドット絵にしたい場合（縦48ドット・24色）
python3 tools/art.py sprite assets/raw/normal.png assets/chars/normal.png --frames 2 --pixel 48 --colors 24
# 歩道・車道のタイル（上下のつなぎ目をなじませる）
python3 tools/art.py tile assets/raw/hokkaido_walk.png assets/bg/hokkaido/walk.png --width 180
python3 tools/art.py tile assets/raw/hokkaido_road.png assets/bg/hokkaido/road.png --width 160
# 建物（3:5 に切りそろえ）
python3 tools/art.py facade assets/raw/hokkaido_ramen.png assets/bg/hokkaido/ramen.png
# 小物
python3 tools/art.py prop assets/raw/snowman.png assets/bg/hokkaido/snowman.png --height 120
```

背景の透明化がうまくいかないときは `--tol`（色の許容範囲。初期値 40）を変える。

## 6. manifest の書き方（assets/manifest.js）

**厳密な JSON** で書く（キーは `""` で囲む、末尾のカンマ禁止、コメント禁止）。

```js
window.YZ_ASSETS = {
  "chars": {
    "normal":  { "src": "assets/chars/normal.png", "frames": 2, "h": 72 },
    "player":  { "src": "assets/chars/player.png", "frames": 2, "h": 72 },
    "hk_fox":  { "src": "assets/chars/hk_fox.png", "frames": 1, "h": 44 },
    "dogwalk:1": { "src": "assets/chars/dogwalk_dog.png", "frames": 2, "h": 40 }
  },
  "stages": {
    "hokkaido": {
      "road": "assets/bg/hokkaido/road.png",
      "walk": "assets/bg/hokkaido/walk.png",
      "buildings": ["assets/bg/hokkaido/warehouse.png", "assets/bg/hokkaido/ramen.png"],
      "props": [
        { "src": "assets/bg/hokkaido/lamp.png", "x": 84, "h": 60, "every": 2, "offset": 1 },
        { "src": "assets/bg/hokkaido/snowman.png", "x": 290, "h": 36, "every": 4 }
      ]
    }
  }
};
```

| キャラの項目 | 意味 |
|---|---|
| `src` | 正面の画像（必須） |
| `back` | 後ろ姿の画像（後ろから来るキャラ用。なくてもよい） |
| `frames` | 横に並んだコマ数（1・2・4） |
| `h` | 画面での高さ(px)。大人は 72 |
| `head` | 吹き出しや「💢」を出す高さ（足元からの割合。初期値 0.8） |
| `pixelated` | `true` にすると拡大してもぼかさない（ドット絵向け） |
| `noTilt` | `true` にすると1コマ絵を傾けない |

| ステージの項目 | 意味 |
|---|---|
| `road` / `walk` | 車道・歩道のタイル |
| `buildings` | 建物の正面の画像の配列 |
| `props` | 小物。`x`：横の位置(px、0〜360。車道 0〜80、縁石 80〜90、歩道 90〜270、建物 270〜360)、`h`：高さ、`every`：何区画（150px）ごとに置くか、`offset`：ずらす区画数、`y`：区画の中の位置 |
| `curb` | 縁石の色（例 `"#b9b4a8"`） |
| `pixelated` | `true` にすると背景をぼかさない |

画像を登録すると、そのキャラ・テーマでは画像が優先される（優先順位：画像 ＞ `pixel.js` のドット絵 ＞ コードで描いた絵）。

## 7. 依頼文の見本

### 最初の見本（一般人）
```
日本の歩道を舞台にしたスマホゲームのキャラクターを1体描いてください。
・こちらに向かって歩いてくる、正面向きの全身
・2.5頭身のかわいい絵柄、くっきりした輪郭線、やわらかい陰影、明るい色
・青いシャツにグレーのズボン、黒髪の、ごく普通の会社員の男性
・背景は透明（透明が無理なら真っ白）、余白は少なめ、足元が画像の下の端
・歩きアニメーション用に「左足が前」「右足が前」の2コマを横に並べる
・文字やロゴは入れない
```

### 2体目以降（見本を添付して）
```
添付の画像と同じ絵柄・同じ頭身・同じ線の太さで、次のキャラクターを描いてください。
・〇〇（data.js の desc の内容を書く）
・こちらに向かって歩いてくる正面の全身／背景は透明／足元が下の端／2コマを横に並べる
```

### 背景
```
添付のキャラクターと同じ絵柄で、真上から見下ろした「雪の積もった日本の歩道のタイル」を描いてください。
・縦長、上下につなげてくり返し使えるように
・点字ブロックや文字は入れない
```
```
添付のキャラクターと同じ絵柄で、歩道に面した「北海道の古いレンガ倉庫」の正面を描いてください。
・縦長（縦横比 5:3）、屋根に雪、つらら
・人物や文字は入れない
```

## 8. チェックリスト

- [ ] 見本（`assets/style/reference.png`）と同じ絵柄になっている
- [ ] キャラは正面（プレイヤーは後ろ姿）、背景が透明、足元が下の端
- [ ] 実在の人物・ロゴ・既存作品のキャラに似ていない
- [ ] `python3 tools/check_assets.py` がエラーなし
- [ ] `node tools/smoke_test.js --stage <番号>` が OK、`tmp/smoke_stage*.png` の見た目がおかしくない
- [ ] `docs/ART_TODO.md` を更新した
