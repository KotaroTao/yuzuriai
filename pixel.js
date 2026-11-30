// ============================================================
// ゆずりあいEX ドット絵（第1面 北海道）
// ------------------------------------------------------------
// 画像ファイルは使わず、ドット絵をここに直接書いている。
// 1文字 = 1ドット。'.' は透明。色は各キャラのパレットで決める。
// ゲーム画面では 1ドット = 3px で表示する（PIXEL_SCALE）。
// ============================================================
(function () {
'use strict';

const PIXEL_SCALE = 3;
const OUT = '#2a2230'; // 輪郭線

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// 文字の配列からドット絵を作る
function paint(rows, pal, w, h, target) {
  const c = target || canvas(w || rows[0].length, h || rows.length);
  const x = c.getContext('2d');
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '.') continue;
      const col = ch === 'o' ? (pal.o || OUT) : pal[ch];
      if (!col) { console.warn('pixel: パレットにない色', ch); continue; }
      x.fillStyle = col;
      x.fillRect(i, j, 1, 1);
    }
  });
  return c;
}

function check(name, rows, w) {
  rows.forEach((r, j) => { if (r.length !== w) console.warn(`pixel: ${name} の${j}行目の長さが ${r.length}（${w} のはず）`); });
}

// 左半分から左右対称の絵を作る
const mirror = (half) => half.map((r) => r + [...r].reverse().join(''));
// 文字の配列を書き換えやすい形にする
const grid = (rows) => rows.map((r) => [...r]);
const toRows = (g) => g.map((r) => r.join(''));

// ---------------- 人（16×24ドット・2.5頭身） ----------------
// h 髪 / H 髪のつや / s 肌 / S 肌の影 / m 口 / c 服 / C 服の影 / a 袖 / k 手 / p ズボン / P ズボンの影 / f 靴
const HEAD_FRONT = [
  '....oooooooo....',
  '...ohhHHhhhho...',
  '..ohhHhhhhhhho..',
  '..ohhhhhhhhhho..',
  '..ohhhhhhhhhho..',
  '..ohssssssssho..',
  '..ohsossssosho..',
  '..ohsossssosho..',
  '..oSssssssssSo..',
  '...osssmmssso...',
  '....oossssoo....',
];
const HEAD_BACK = [
  '....oooooooo....',
  '...ohhHHhhhho...',
  '..ohhHhhhhhhho..',
  '..ohhhhhhhhhho..',
  '..ohhhhhhhhhho..',
  '..ohhhhhhhhhho..',
  '..oshhhhhhhhso..',
  '..oshhhhhhhhso..',
  '..ohhhhhhhhhho..',
  '...ohhhhhhhho...',
  '....oossssoo....',
];
const BODY = [
  '...occcccccco...',
  '.oaaccccccccaao.',
  '.oaacCccccCcaao.',
  '.oaaccccccccaao.',
  '.oaaccccccccaao.',
  '.okkCCCCCCCCkko.',
  '...oppppppppo...',
  '...opppPPpppo...',
];
const LEGS_N = [
  '...opppoopppo...',
  '...opppoopppo...',
  '...opppoopppo...',
  '...offfoofffo...',
  '...oooo..oooo...',
];
const LEGS_A = [ // 左足を上げた
  '...opppoopppo...',
  '...opppoopppo...',
  '...offfoopppo...',
  '...oooo.offfo...',
  '........oooo....',
];
const LEGS_B = LEGS_A.map((r) => [...r].reverse().join(''));
const WALK = [LEGS_A, LEGS_N, LEGS_B, LEGS_N];

[['HEAD_FRONT', HEAD_FRONT], ['HEAD_BACK', HEAD_BACK], ['BODY', BODY], ['LEGS_N', LEGS_N], ['LEGS_A', LEGS_A]].forEach(([n, r]) => check(n, r, 16));

// 人の4コマ歩きアニメーションを作る。patch で服や持ち物を描き足す
function human(pal, { back = false, patch = null, width = 16, height = 24, offsetX = 0, after = null } = {}) {
  return WALK.map((legs, f) => {
    const g = grid([...(back ? HEAD_BACK : HEAD_FRONT), ...BODY, ...legs]);
    if (patch) patch(g, f);
    const c = canvas(width, height);
    const tmp = paint(toRows(g), pal);
    c.getContext('2d').drawImage(tmp, offsetX, height - 24);
    if (after) after(c, f);
    return c;
  });
}

const set = (g, x, y, ch) => { if (g[y] && x >= 0 && x < g[y].length) g[y][x] = ch; };

// ---------------- キャラ ----------------
const SKIN = { s: '#f2c9a0', S: '#d9a37c', k: '#f2c9a0', m: '#c06a5a' };

function buildSprites() {
  const S = {};

  // プレイヤー（後ろ姿）：赤いジャケットにリュック
  S.player = {
    frames: human({ ...SKIN, h: '#3a2418', H: '#5a3a26', c: '#d8483a', C: '#b0352a', a: '#d8483a', p: '#3b4f7a', P: '#2e3e62', f: '#f4f4f4', b: '#3a4a6a', B: '#2a3650', y: '#e8c040' }, {
      back: true,
      patch: (g) => {
        for (let y = 12; y <= 16; y++) for (let x = 5; x <= 10; x++) set(g, x, y, y === 12 || y === 16 || x === 5 || x === 10 ? 'B' : 'b');
        set(g, 7, 14, 'y'); set(g, 8, 14, 'y');
        set(g, 4, 11, 'B'); set(g, 11, 11, 'B');
      },
    }),
    shadow: 6, bob: [0, -1, 0, -1],
  };

  // 一般人：青いシャツ
  S.normal = {
    frames: human({ ...SKIN, h: '#4a3020', H: '#6a4a30', c: '#4f7fb8', C: '#3a6496', a: '#4f7fb8', p: '#5a5f6e', P: '#464a57', f: '#2d2d35' }),
    shadow: 6, bob: [0, -1, 0, -1],
  };

  // 歩きスマホ：紫のパーカー。下を向いてスマホを見ている
  S.phone = {
    frames: human({ ...SKIN, h: '#222233', H: '#3a3a50', c: '#8a62b0', C: '#6c4a90', a: '#8a62b0', p: '#3a3f4e', P: '#2c303c', f: '#e8e8e8', w: '#f4f4f4', g: '#a8f0ff', G: '#e0fbff' }, {
      patch: (g, f) => {
        set(g, 5, 6, 's'); set(g, 10, 6, 's');      // 目を伏せる
        set(g, 6, 7, 'o'); set(g, 9, 7, 'o');
        set(g, 6, 12, 'w'); set(g, 9, 12, 'w');     // パーカーのひも
        set(g, 6, 13, 'w'); set(g, 9, 13, 'w');
        for (const x of [2, 3, 12, 13]) set(g, x, 16, 'a'); // 手は胸の前へ
        for (let y = 14; y <= 17; y++) for (let x = 6; x <= 9; x++) set(g, x, y, 'o');
        set(g, 7, 15, 'G'); set(g, 8, 15, 'g'); set(g, 7, 16, 'g'); set(g, 8, 16, f % 2 ? 'G' : 'g');
        set(g, 5, 16, 'k'); set(g, 10, 16, 'k');
      },
    }),
    shadow: 6, bob: [0, -1, 0, -1],
  };

  // 雪かき中のおじさん：赤いニット帽、紺の防寒着、スノーダンプを押している（24×24）
  const tray = [
    '..oooooooooooooooooooo..',
    '.owwwwwwwWwwwwwwwwWwwwo.',
    '.oWwwwwwwwwwwwwwwwwwwWo.',
    '.oBBBBBBBBBBBBBBBBBBBBo.',
    '.oBbbbbbbbbbbbbbbbbbbBo.',
    '..oooooooooooooooooooo..',
  ];
  check('tray', tray, 24);
  const snowPal = { ...SKIN, h: '#8a8a90', H: '#a0a0a8', c: '#2a3f66', C: '#1e2f4e', a: '#2a3f66', p: '#3a3a40', P: '#2a2a30', f: '#222', r: '#d33a3a', R: '#a82a2a', w: '#f6f9ff', W: '#cfdcf0', B: '#2f6fd0', b: '#2558aa', y: '#e8e070', G: '#9a9aa0', n: '#7a7a80' };
  S.hk_snow = {
    frames: human(snowPal, {
      width: 24, height: 26, offsetX: 4,
      patch: (g) => {
        for (let y = 1; y <= 3; y++) for (let x = 3; x <= 12; x++) if (g[y][x] === 'h' || g[y][x] === 'H') g[y][x] = (x + y) % 3 === 0 ? 'R' : 'r';
        for (let x = 3; x <= 12; x++) set(g, x, 4, 'w');  // 帽子の折り返し
        set(g, 7, 0, 'w'); set(g, 8, 0, 'w');              // ぼんぼり
        for (const x of [6, 7, 8, 9]) set(g, x, 9, 'G');  // 口ひげ
        for (let x = 4; x <= 11; x++) set(g, x, 14, 'y'); // 反射テープ
        set(g, 2, 16, 'n'); set(g, 13, 16, 'n');
      },
      after: (c, f) => {
        const x = c.getContext('2d');
        x.fillStyle = '#6a6a70';
        x.fillRect(6, 18, 1, 3); x.fillRect(17, 18, 1, 3); // 持ち手
        const t = paint(tray, snowPal);
        x.drawImage(t, 0, 20);
        if (f % 2) { x.fillStyle = '#ffffff'; x.fillRect(8 + f, 20, 2, 1); x.fillRect(15 - f, 20, 1, 1); } // 雪がこぼれる
      },
    }),
    shadow: 10, bob: [0, -1, 0, -1],
  };

  // キタキツネ（22×16）。尻尾を先に描いてから体を重ねる
  const foxHalf = [
    '..oo....',
    '.okko...',
    '.okAo...',
    '.oaAaooo',
    '.oaaaaaa',
    'oaaaaaaa',
    'oaaeaaaa',
    'oaaeaaww',
    'owaaaaww',
    '.owwwwwk',
    '..owwwww',
    '..ooaaaw',
    '.oaaaaaw',
    '.oaaaaww',
    '.okkaaaw',
    '.ooooooo',
  ];
  const foxTail = [
    '................ooo...',
    '...............oaaao..',
    '..............oaaaAao.',
    '..............oaaaAAo.',
    '...............oaaAwo.',
    '................owwwo.',
    '.................ooo..',
  ];
  check('foxHalf', foxHalf, 8); check('foxTail', foxTail, 22);
  const foxPal = { a: '#e8842e', A: '#c0601e', w: '#fbf4ea', k: '#2a2230', e: '#2a2230' };
  const foxFrame = (wag) => {
    const c = canvas(22, 16);
    const x = c.getContext('2d');
    const tail = paint(foxTail, foxPal);
    x.drawImage(tail, 0, 8 - wag);
    x.drawImage(paint(mirror(foxHalf), foxPal), 0, 0);
    return c;
  };
  S.hk_fox = { frames: [foxFrame(0), foxFrame(1), foxFrame(0), foxFrame(1)], shadow: 6, bob: [0, 0, 0, 0], hop: true };

  return S;
}

// ---------------- 背景：北海道（1区画 = 横120×縦50ドット = 360×150px） ----------------
function buildHokkaido(hashStr, mulberry32) {
  const cache = {};

  function segment(sv, bv) {
    const key = sv + '-' + bv;
    if (cache[key]) return cache[key];
    const c = canvas(120, 50);
    const x = c.getContext('2d');
    const R = mulberry32(hashStr('hk-' + key));
    const P = (col, x0, y0, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(x0, y0, w, h); };

    // 車道（わだち・白線・路肩の雪）
    P('#4e535d', 0, 0, 26, 50);
    for (let i = 0; i < 90; i++) P(R() < 0.5 ? '#5a606b' : '#454a53', Math.floor(R() * 26), Math.floor(R() * 50));
    P('#5f6570', 8, 0, 3, 50); P('#5f6570', 17, 0, 3, 50);
    for (let i = 0; i < 24; i++) P('#c8d0da', (R() < 0.5 ? 8 : 17) + Math.floor(R() * 3), Math.floor(R() * 50));
    for (const y0 of [0, 25]) P('#e6e6e6', 3, y0, 2, 12);
    // 縁石
    P('#9a9ca4', 26, 0, 4, 50);
    for (let y = 0; y < 50; y += 10) P('#7e8088', 26, y, 4, 1);
    // 歩道のタイル
    const tiles = ['#cfccc6', '#c9c5be', '#d4d1cb', '#ccc9c2'];
    for (let ty = 0; ty < 5; ty++) for (let tx = 0; tx < 6; tx++) {
      P(tiles[Math.floor(R() * tiles.length)], 30 + tx * 10, ty * 10, 10, 10);
      P('#b3afa8', 30 + tx * 10, ty * 10, 10, 1);
      P('#b3afa8', 30 + tx * 10, ty * 10, 1, 10);
    }
    // 歩道の雪だまり
    const blobs = sv === 0 ? 2 : sv === 1 ? 4 : 6;
    for (let i = 0; i < blobs; i++) {
      const cx = 34 + Math.floor(R() * 50), cy = 3 + Math.floor(R() * 44), r = 2 + Math.floor(R() * 3);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -r; dx <= r; dx++) {
        if ((dx * dx) / (r * r) + (dy * dy) / 4 > 1) continue;
        P(dy === 2 || (dy === 1 && Math.abs(dx) === r) ? '#d6e0ec' : '#eef3f9', cx + dx, cy + dy);
      }
    }
    // 点字ブロック
    P('#e5be2e', 58, 0, 4, 50);
    for (let y = 1; y < 50; y += 5) { P('#c79f1c', 59, y, 2, 2); P('#f0d460', 59, y, 1, 1); }
    // 道の脇の雪山（車道と歩道の間）
    const ph = R() * 6;
    for (let y = 0; y < 50; y++) {
      const wv = Math.round(1.6 * Math.sin(y * 0.38 + ph) + 1.2 * Math.sin(y * 0.9 + ph * 2));
      const l = 23 - Math.max(0, wv), r = 32 + Math.max(0, -wv);
      P('#f4f8fe', l, y, r - l, 1);
      P('#d7e2ef', l, y, 1, 1); P('#cfdbe9', r - 1, y, 1, 1);
      if (y % 7 === 3) P('#ffffff', l + 3, y, 2, 1);
    }
    building(P, R, bv);
    return (cache[key] = c);
  }

  // つらら
  function icicles(P, R, y, x0 = 91, x1 = 119) {
    for (let xx = x0; xx < x1; xx += 2 + Math.floor(R() * 3)) P('#dbe8f6', xx, y, 1, 1 + Math.floor(R() * 3));
  }

  function building(P, R, v) {
    const X = 90;
    if (v === 0) {
      // 古いレンガ倉庫
      P('#9b4b3b', X, 0, 30, 50);
      for (let y = 3; y < 48; y += 3) {
        P('#7d3a2e', X, y, 30, 1);
        for (let k = (y / 3) % 2 ? 3 : 0; k < 30; k += 6) P('#7d3a2e', X + k, y, 1, 3);
      }
      for (const wy of [10, 28]) {
        P('#3a2a24', X + 10, wy, 12, 11);
        P('#f2c46a', X + 11, wy + 2, 10, 8);
        P('#ffe2a0', X + 12, wy + 3, 3, 2);
        P('#3a2a24', X + 15, wy + 2, 1, 8); P('#3a2a24', X + 11, wy + 6, 10, 1);
        P('#9b4b3b', X + 10, wy, 2, 1); P('#9b4b3b', X + 20, wy, 2, 1); // アーチ
      }
      P('#2e2a28', X, 22, 4, 13);
      for (let y = 24; y < 34; y += 3) P('#6a6a70', X + 2, y, 1, 1);
    } else if (v === 1) {
      // ラーメン屋：木の壁、看板、のれん、赤ちょうちん
      P('#8a5c3c', X, 0, 30, 50);
      for (let k = 2; k < 30; k += 3) P('#6f4a30', X + k, 0, 1, 50);
      P('#4a3020', X + 6, 5, 22, 8);
      P('#f2e6c8', X + 7, 6, 20, 6);
      for (const sx of [9, 15, 21]) { P('#2a2230', X + sx, 7, 3, 1); P('#2a2230', X + sx + 1, 8, 1, 3); P('#2a2230', X + sx, 10, 3, 1); }
      P('#2a3a6a', X, 16, 7, 11);
      P('#f4f4f4', X + 2, 16, 1, 11); P('#f4f4f4', X + 4, 16, 1, 11);
      P('#f4f4f4', X + 1, 19, 5, 2);
      P('#2a2230', X + 8, 27, 4, 1); P('#d43a2e', X + 8, 28, 4, 6); P('#f07a5a', X + 9, 29, 1, 3); P('#2a2230', X + 8, 34, 4, 1);
      P('#5a3a22', X + 13, 17, 15, 14);
      P('#f2c46a', X + 14, 18, 13, 12);
      for (let k = 14; k < 27; k += 4) P('#6f4a30', X + k, 18, 1, 12);
      P('#ffffff', X + 18, 15, 1, 2); P('#ffffff', X + 21, 14, 1, 2); P('#ffffff', X + 24, 15, 1, 2); // 湯気
    } else if (v === 2) {
      // 白い時計台のある建物
      P('#eeeae2', X, 0, 30, 50);
      for (let y = 8; y < 50; y += 2) P('#d6d0c6', X, y, 30, 1);
      P('#b83a30', X, 0, 30, 7);
      P('#8e2a22', X, 6, 30, 1);
      P('#2a2230', X + 10, 9, 11, 11);
      P('#fffef8', X + 11, 10, 9, 9);
      P('#fffef8', X + 10, 12, 11, 5); P('#fffef8', X + 12, 9, 7, 11);
      P('#2a2230', X + 15, 11, 1, 4); P('#2a2230', X + 15, 14, 3, 1);
      for (const wx of [8, 20]) { P('#2f5a3e', X + wx, 25, 4, 13); P('#bcd4e6', X + wx + 1, 26, 2, 11); }
      P('#6a4a32', X, 30, 5, 15); P('#c8a060', X + 3, 37, 1, 1);
    } else {
      // おみやげ屋：しま模様の日よけ、カニの看板
      P('#a9c0b4', X, 0, 30, 50);
      P('#2a4a7a', X + 4, 4, 24, 6);
      for (let k = 6; k < 27; k += 3) P('#f4f4f4', X + k, 6, 1, 2);
      for (let k = 0; k < 30; k += 2) { P('#d0443a', X + k, 12, 1, 5); P('#f4f4f4', X + k + 1, 12, 1, 5); }
      P('#a8322a', X, 16, 30, 1);
      icicles(P, R, 17);
      P('#5a6a74', X + 5, 21, 23, 16);
      P('#cfe3f0', X + 6, 22, 21, 14);
      // カニ
      P('#d0402e', X + 9, 29, 7, 3); P('#e86a50', X + 10, 29, 3, 1);
      P('#d0402e', X + 8, 27, 2, 2); P('#d0402e', X + 15, 27, 2, 2);
      P('#2a2230', X + 11, 28, 1, 1); P('#2a2230', X + 13, 28, 1, 1);
      for (const lx of [9, 11, 13, 15]) P('#b03020', X + lx, 32, 1, 2);
      P('#f0d27a', X + 19, 30, 6, 5); P('#c8a040', X + 19, 32, 6, 1);
      P('#3a5a6a', X, 26, 4, 18);
    }
    // 屋根の雪とつらら、足もとの影
    P('#f4f8fe', X, 0, 30, 3);
    P('#dbe8f6', X, 2, 30, 1);
    icicles(P, R, 3);
    P('rgba(0,0,0,0.18)', X, 47, 30, 3);
  }

  // 小物：矢羽根、雪をかぶった街灯、雪だるま
  const deco = {
    yabane: paint([
      '.rr.',
      'rrrr',
      'wwww',
      'rrrr',
      'wwww',
      'rrrr',
      '.rr.',
      '.g..',
      '.g..',
      '.g..',
      '.g..',
      '.g..',
      '.g..',
      '.g..',
    ], { r: '#d83a2e', w: '#f4f4f4', g: '#8a8c94' }),
    lamp: paint([
      '.www.',
      'wwwww',
      'odddo',
      'oyyyo',
      '.ooo.',
      '..g..',
      '..g..',
      '..g..',
      '..g..',
      '..g..',
      '..g..',
      '.ggg.',
    ], { w: '#f4f8fe', d: '#3a3a44', y: '#ffe68a', g: '#5a5c66' }),
    snowman: paint([
      '..ooo..',
      '.owwwo.',
      '.owewo.',
      '.ownwo.',
      '.rrrrr.',
      'owwwwwo',
      'owwwwwo',
      'owwewwo',
      'owwwwwo',
      '.ooooo.',
    ], { o: '#9fb4cc', w: '#f8fbff', e: '#2a2230', n: '#f08a2a', r: '#d83a2e' }),
  };
  return { segment, deco };
}

// 図鑑用の画像（data URL）
function thumb(sprite, scale = 3) {
  const f = sprite.frames[1];
  const c = canvas(f.width * scale, f.height * scale);
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(f, 0, 0, c.width, c.height);
  return c.toDataURL();
}

window.YZ_PIXEL = { PIXEL_SCALE, buildSprites, buildHokkaido, thumb };
})();
