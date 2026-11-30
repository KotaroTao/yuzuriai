(() => {
'use strict';

// ============================================================
// 定数
// ============================================================
const W = 360, H = 640;          // 論理解像度
const PLAY_H = 560;               // ゲーム画面の高さ（下はボタン）
const PLAYER_Y = 470;             // プレイヤーの足元の y
const PX = 34;                    // 1m あたりのピクセル
const SPAWN_GAP = 15;             // 通行人が出現する距離 (m)
const BIKE_GAP = 26;              // 自転車は遠くから（ベルで予告）
const LANE_X0 = 135, LANE_W = 90; // 列の中心 x
const HIT = 0.62;                 // 列単位での当たり判定幅
const HIT_DRUNK = 0.45;           // 酔っ払いは細め（真ん中にいる瞬間はどちらの列でもすり抜けられる）
const WALK = 2.4, HURRY = 3.8;    // プレイヤーの速さ (m/s)
const START_TIME = 50, CHECK_EVERY = 100;
// 100mごとに終電までの時間が延びる。距離が伸びるほど延長が減り、「急ぐ」が必要になる
const checkBonus = (k) => Math.max(28, 44 - 2 * k);
const MAX_LIVES = 3;
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",Meiryo,sans-serif';
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const LS = 'yuzuriai.';

// unlock = 何人目の通行人から登場するか（デイリーで全員同じ順番になるよう、距離ではなく人数で管理）
const TYPES = {
  normal: { name: '一般人', icon: '🙂', body: '#5f86b0', hair: '#3a2a1a', speed: 1.6, unlock: 0, weight: 5,
    tip: 'こちらと反対側に素直に避けてくれる。早めに寄れば安心。' },
  phone:  { name: '歩きスマホ', icon: '📱', body: '#8a6fb0', hair: '#222', speed: 1.5, unlock: 3, weight: 3,
    tip: '画面しか見ていないので一切避けない。自分から避けよう。' },
  elder:  { name: 'お年寄り', icon: '👴', body: '#9a8a70', hair: '#e8e8e8', speed: 0.8, unlock: 7, weight: 2,
    tip: 'ゆっくり歩く。早めに道を空けるとマナーボーナス。' },
  drunk:  { name: '酔っ払いサラリーマン', icon: '🍺', body: '#3d4a5c', hair: '#222', speed: 1.4, unlock: 11, weight: 3,
    tip: 'ふらふら左右に揺れる。揺れのリズムを読んで、逆側を抜けろ。' },
  shufu:  { name: 'タイミングの悪い主婦', icon: '🛍️', body: '#c07a8a', hair: '#4a2a1a', speed: 1.7, unlock: 16, weight: 3,
    tip: 'こちらが動いた0.5秒後に、こちらの側へ寄ってくる。近づいたら動かないか、ギリギリで避けよう。' },
  ojisan: { name: 'ぶつかりおじさん', icon: '💢', body: '#4a4a4a', hair: '#777', speed: 1.9, unlock: 22, weight: 3,
    tip: 'すれ違う直前にこちらの側へ寄ってくる。💢が出たら身構え、寄ってきた瞬間に逆へ！' },
  bike:   { name: '自転車', icon: '🔔', body: '#d08a30', hair: '#222', speed: 5.0, unlock: 28, weight: 2,
    tip: '普通の人の3倍の速さ。ベルが鳴ったら、🔔の出た側から離れろ。' },
  pair:   { name: '横並び女子高生', icon: '💬', body: '#2f4f8f', hair: '#2a1a10', speed: 1.5, unlock: 35, weight: 2,
    tip: '2人で道をふさいでくる。立ち止まれば一列になってくれる。' },
  polite: { name: '譲り合いすぎる人', icon: '😅', body: '#5aa070', hair: '#333', speed: 1.7, unlock: 42, weight: 2,
    tip: 'こちらと同じ側に避けてしまう（お見合い）。立ち止まれば譲ってくれる。' },
};
const ORDER = Object.keys(TYPES);

const HIT_LINES = {
  normal: 'あっ', phone: 'うわっ', elder: 'おっとと', drunk: 'ういっ', shufu: 'あらっ',
  ojisan: 'チッ！', bike: '危ねぇ！', pair: 'え〜', polite: 'すみません！',
};

// ============================================================
// ユーティリティ
// ============================================================
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const laneX = (l) => LANE_X0 + l * LANE_W;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}
function todayLabel() {
  const d = new Date();
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
function load(k, def) {
  try { const v = localStorage.getItem(LS + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
}
function save(k, v) {
  try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) { /* 保存できなくても続行 */ }
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ============================================================
// サウンド（WebAudio で簡単な効果音を合成）
// ============================================================
let actx = null;
let muted = load('muted', false);

function ensureAudio() {
  if (!actx) {
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
  }
  if (actx && actx.state === 'suspended' && !document.hidden) actx.resume();
  bgmSync();
}
function tone(freq, dur, type = 'sine', vol = 0.15, delay = 0, slideTo = 0) {
  if (!actx || muted) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator();
  const gn = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gn.gain.setValueAtTime(vol, t);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn).connect(actx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.2) {
  if (!actx || muted) return;
  const len = Math.floor(actx.sampleRate * dur);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = actx.createBufferSource();
  const gn = actx.createGain();
  gn.gain.value = vol;
  src.buffer = buf;
  src.connect(gn).connect(actx.destination);
  src.start();
}
function sfx(name) {
  switch (name) {
    case 'move': tone(520, 0.05, 'triangle', 0.06); break;
    case 'bump': tone(160, 0.3, 'sawtooth', 0.2, 0, 50); noise(0.18, 0.25); break;
    case 'pass': tone(700, 0.06, 'sine', 0.05); break;
    case 'near': tone(880, 0.07, 'square', 0.06); tone(1320, 0.12, 'square', 0.06, 0.07); break;
    case 'manner': tone(660, 0.1, 'sine', 0.08); tone(990, 0.16, 'sine', 0.08, 0.1); break;
    case 'bell':
      for (let i = 0; i < 2; i++) { tone(2350, 0.18, 'sine', 0.12, i * 0.2); tone(3100, 0.12, 'sine', 0.05, i * 0.2); }
      break;
    case 'check': [660, 880, 1100, 1320].forEach((f, i) => tone(f, 0.12, 'triangle', 0.08, i * 0.08)); break;
    case 'new': tone(990, 0.1, 'triangle', 0.08); tone(1320, 0.2, 'triangle', 0.08, 0.1); break;
    case 'over': [440, 370, 311, 220].forEach((f, i) => tone(f, 0.25, 'triangle', 0.1, i * 0.18)); break;
    case 'angry': tone(220, 0.12, 'square', 0.05); break;
  }
}

// ============================================================
// BGM（オリジナル曲をその場で合成。C-Am-F-G / C-Am-Dm-G の8小節ループ）
// タイトル：ゆっくり・ドラムなし ／ プレイ中：急ぐとテンポアップ、終電間際はさらに速く
// ============================================================
let bgmOn = load('bgm', true);
const BGM_BPM = 128;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
// 8分音符ごとのメロディ（MIDIノート番号、0は休み）
const MELODY = [
  76, 79, 84, 79, 81, 79, 76, 0,
  72, 76, 81, 76, 79, 76, 72, 0,
  69, 72, 77, 81, 79, 77, 76, 74,
  74, 0, 71, 0, 67, 0, 0, 0,
  76, 79, 84, 79, 81, 79, 76, 0,
  72, 76, 81, 83, 84, 83, 81, 0,
  74, 77, 81, 77, 79, 77, 74, 72,
  71, 0, 74, 0, 79, 0, 0, 0,
];
const BASS_ROOTS = [48, 45, 41, 43, 48, 45, 38, 43]; // 各小節のベース音
const bgm = { mode: 'off', timer: null, step: 0, next: 0, tempo: 1, targetTempo: 1, bus: null, noise: null };

function bgmNote(freq, t, dur, type, vol) {
  const o = actx.createOscillator();
  const gn = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.linearRampToValueAtTime(vol, t + 0.005);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn).connect(bgm.bus);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function bgmNoise(t, dur, vol, highpass) {
  if (!bgm.noise) {
    const len = Math.floor(actx.sampleRate * 0.3);
    bgm.noise = actx.createBuffer(1, len, actx.sampleRate);
    const d = bgm.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = actx.createBufferSource();
  const f = actx.createBiquadFilter();
  const gn = actx.createGain();
  src.buffer = bgm.noise;
  f.type = 'highpass';
  f.frequency.value = highpass;
  gn.gain.setValueAtTime(vol, t);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(gn).connect(bgm.bus);
  src.start(t);
  src.stop(t + dur + 0.02);
}

function bgmKick(t) {
  const o = actx.createOscillator();
  const gn = actx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  gn.gain.setValueAtTime(0.45, t);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(gn).connect(bgm.bus);
  o.start(t);
  o.stop(t + 0.18);
}

function bgmStep(i, t, sd) {
  const bar = Math.floor(i / 8) % 8;
  const s = i % 8;
  const m = MELODY[i % MELODY.length];
  if (m) bgmNote(mtof(m), t, sd * 0.9, 'square', 0.05);
  bgmNote(mtof(BASS_ROOTS[bar] + (s % 2 ? 12 : 0)), t, sd * 0.8, 'triangle', 0.16);
  if (bgm.mode !== 'play') return;
  if (s === 0 || s === 4) bgmKick(t);
  if (s === 2 || s === 6) bgmNoise(t, 0.12, 0.16, 1500);   // スネア
  bgmNoise(t + sd / 2, 0.03, 0.05, 7000);                    // 裏拍のハイハット
  if (bgm.tempo > 1.1) bgmNoise(t, 0.03, 0.04, 7000);       // 急いでいるときは刻みを細かく
}

function bgmTick() {
  if (!actx || bgm.mode === 'off') return;
  bgm.tempo += (bgm.targetTempo - bgm.tempo) * 0.15;
  const now = actx.currentTime;
  if (bgm.next < now) bgm.next = now + 0.05; // タブが裏に回るなどして遅れたら追いつかせる
  while (bgm.next < now + 0.15) {
    const sd = 60 / (BGM_BPM * bgm.tempo) / 2; // 8分音符の長さ
    bgmStep(bgm.step, bgm.next, sd);
    bgm.next += sd;
    bgm.step++;
  }
}

// 画面の状態と設定に合わせて BGM を切り替える
function bgmSync() {
  const want = !actx || muted || !bgmOn ? 'off' : state === 'play' ? 'play' : state === 'title' ? 'title' : 'off';
  if (want === bgm.mode) return;
  if (bgm.bus) {
    const old = bgm.bus;
    old.gain.setTargetAtTime(0, actx.currentTime, 0.05);
    setTimeout(() => old.disconnect(), 600);
    bgm.bus = null;
  }
  clearInterval(bgm.timer);
  bgm.timer = null;
  bgm.mode = want;
  if (want === 'off') return;
  bgm.bus = actx.createGain();
  bgm.bus.gain.value = want === 'title' ? 0.45 : 0.6;
  bgm.bus.connect(actx.destination);
  bgm.step = 0;
  bgm.next = actx.currentTime + 0.1;
  bgm.tempo = bgm.targetTempo = want === 'title' ? 0.85 : 1;
  bgm.timer = setInterval(bgmTick, 25);
  bgmTick();
}

// アプリを裏に回したら音を止める
document.addEventListener('visibilitychange', () => {
  if (!actx) return;
  if (document.hidden) actx.suspend();
  else actx.resume();
});

// ============================================================
// 画面とキャンバス
// ============================================================
const wrap = document.getElementById('wrap');
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
let viewScale = 1, dpr = 1;

function resize() {
  viewScale = Math.min(window.innerWidth / W, window.innerHeight / H);
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  wrap.style.width = `${W * viewScale}px`;
  wrap.style.height = `${H * viewScale}px`;
  wrap.style.fontSize = `${16 * viewScale}px`;
  canvas.width = Math.round(W * viewScale * dpr);
  canvas.height = Math.round(H * viewScale * dpr);
}
window.addEventListener('resize', resize);
resize();

// ============================================================
// ゲーム状態
// ============================================================
let state = 'title';   // title | play | over
let g = null;
let titleScroll = 0;
const seenEver = new Set(load('seen', []));

function newGame(mode) {
  const seed = mode === 'daily' ? hashStr('yuzuriai-' + todayKey()) : (Math.random() * 4294967296) >>> 0;
  g = {
    mode, seed,
    rng: mulberry32(seed),          // 出現パターン（デイリーでは全員共通）
    t: 0, dist: 0, bonus: 0, lives: MAX_LIVES,
    timeLeft: START_TIME, nextCheck: CHECK_EVERY,
    p: { lane: 0, x: 0, lastMove: -9, speed: WALK, stopped: false, hurry: false, stagger: 0, step: 0, hist: [{ t: -99, lane: 0 }] },
    npcs: [], fx: [],
    combo: 0, maxCombo: 0, passes: 0, hits: {},
    spawnCount: 0, unlocked: new Set(), introduced: new Set(),
    pending: null, jitter: 1,
    card: null, slow: 0, shake: 0, flash: 0,
    overTimer: 0, reason: '',
  };
  g.pending = pickType();
  g.jitter = 0.85 + g.rng() * 0.5;
}

function level() { return Math.min(1, g.spawnCount / 120); }

function pickType() {
  // 新キャラは決まった人数で必ず1回登場させる
  for (const k of ORDER) {
    if (!g.unlocked.has(k) && g.spawnCount >= TYPES[k].unlock) { g.unlocked.add(k); return k; }
  }
  let total = 0;
  for (const k of g.unlocked) total += TYPES[k].weight;
  let r = g.rng() * total;
  for (const k of g.unlocked) { r -= TYPES[k].weight; if (r < 0) return k; }
  return 'normal';
}

function body(lane) {
  return { x: lane, tx: lane, off: 0, toff: 0, passed: false, lastChange: -9 };
}

function trySpawn() {
  const type = g.pending;
  const T = TYPES[type];
  const lvl = level();
  const vn = T.speed * (1 + 0.35 * lvl);
  const gap0 = type === 'bike' ? BIKE_GAP : SPAWN_GAP;
  const interval = (2.1 - 1.15 * lvl) * g.jitter;

  // 前の人と「すれ違うタイミング」が近すぎないようにする（どう動いても避けられない状況を作らない）
  for (const n of g.npcs) {
    const last = n.gap + n.maxOff;
    if (last <= 0) continue;
    for (const vp of [0, WALK, HURRY]) {
      const tNew = gap0 / (vp + vn);
      const tOld = last / (vp + n.vn);
      const need = vp === WALK ? interval : 0.6;
      if (tNew < tOld + need) return;
    }
  }

  const lane = g.rng() < 0.5 ? 0 : 1;
  const n = {
    type, gap: gap0, vn, t0: g.t, phase: g.rng() * Math.PI * 2,
    bodies: type === 'pair' ? [body(0), body(1)] : [body(lane)],
    maxOff: 0, anyHit: false, say: null, omiai: false,
    noticed: false, charged: false, angry: false, merged: false, yielding: false,
    checkedManner: false, early: false, queue: [],
  };
  g.npcs.push(n);
  g.spawnCount++;
  if (type === 'bike') sfx('bell');
  g.pending = pickType();
  g.jitter = 0.85 + g.rng() * 0.5;
}

// プレイヤーが t 秒の時点でいた列
function laneAt(t) {
  const h = g.p.hist;
  for (let i = h.length - 1; i >= 0; i--) if (h[i].t <= t) return h[i].lane;
  return h[0].lane;
}

function moveTo(l) {
  if (state !== 'play' || !g) return;
  const p = g.p;
  if (p.lane === l) return;
  p.lane = l;
  p.lastMove = g.t;
  p.hist.push({ t: g.t, lane: l });
  if (p.hist.length > 40) p.hist.shift();
  sfx('move');
  // タイミングの悪い主婦：0.5秒後にこちらが移った側へ寄ってくる
  for (const n of g.npcs) {
    if (n.type === 'shufu' && n.noticed && n.gap > 0) n.queue.push({ at: g.t + 0.5, lane: l });
  }
}

function ttc(n) {
  return n.gap / Math.max(0.2, g.p.speed + n.vn);
}

function setTx(n, b, l) {
  if (b.tx === l) return;
  b.tx = l;
  b.lastChange = g.t;
  const T = ttc(n);
  if (!n.omiai && l === g.p.lane && g.t - g.p.lastMove < 0.6 && T > 0.2 && T < 2.5) {
    n.omiai = true;
    addFx('お見合い!?', laneX(0.5), PLAYER_Y - n.gap * PX * 0.5 - 30, '#ffffff', 18);
  }
}

function addFx(text, x, y, color = '#fff', size = 16, life = 1.0) {
  g.fx.push({ text, x, y, color, size, life, max: life });
}

function say(n, text, life = 1.0) { n.say = { text, life }; }

// ============================================================
// 更新
// ============================================================
function update(rdt) {
  // 新キャラ紹介中はスローモーション
  if (g.card) { g.card.life -= rdt; if (g.card.life <= 0) g.card = null; }
  if (g.slow > 0) g.slow -= rdt;
  const dt = rdt * (g.slow > 0 ? 0.25 : 1);
  g.shake = Math.max(0, g.shake - rdt * 2.5);
  g.flash = Math.max(0, g.flash - rdt * 2);

  if (state === 'over') {
    g.overTimer -= rdt;
    if (g.overTimer <= 0 && overlay.classList.contains('hidden')) showGameOver();
    updateFx(rdt);
    return;
  }

  g.t += dt;
  const p = g.p;

  // --- プレイヤー ---
  recomputeHolds(); // 長押しの判定は時間で変わるので毎フレーム更新
  p.stopped = input.stop;
  p.hurry = input.hurry && !p.stopped;
  bgm.targetTempo = g.timeLeft < 10 ? 1.22 : p.hurry ? 1.14 : p.stopped ? 0.94 : 1;
  let target = p.stopped ? 0 : p.hurry ? HURRY : WALK;
  if (p.stagger > 0) { p.stagger -= dt; target = 0; }
  p.speed += (target - p.speed) * Math.min(1, dt * 10);
  const dx = p.lane - p.x;
  p.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * 8);
  p.step += p.speed * dt * 4;
  g.dist += p.speed * dt;

  // --- 終電タイマーとチェックポイント ---
  g.timeLeft -= dt;
  if (g.dist >= g.nextCheck) {
    const bonus = checkBonus(g.nextCheck / CHECK_EVERY);
    g.timeLeft += bonus;
    addFx(`${g.nextCheck}m 通過！ 終電 +${bonus}秒`, W / 2, 110, '#ffd34d', 17, 1.6);
    g.nextCheck += CHECK_EVERY;
    sfx('check');
  }
  if (g.timeLeft <= 0) { g.timeLeft = 0; gameOver('終電を逃してしまった…'); return; }

  // --- 出現 ---
  trySpawn();

  // --- 通行人 ---
  for (const n of g.npcs) updateNpc(n, dt);
  g.npcs = g.npcs.filter((n) => n.gap + n.maxOff > -4);

  updateFx(dt);
}

function updateFx(dt) {
  for (const f of g.fx) { f.life -= dt; f.y -= dt * 28; }
  g.fx = g.fx.filter((f) => f.life > 0);
  for (const n of g.npcs) if (n.say) { n.say.life -= dt; if (n.say.life <= 0) n.say = null; }
}

function updateNpc(n, dt) {
  const p = g.p;
  n.gap -= (p.speed + n.vn) * dt;
  const T = ttc(n);
  const b = n.bodies[0];

  // 初登場キャラの紹介カード
  if (!g.introduced.has(n.type) && n.gap < 13 && n.gap > 3) {
    g.introduced.add(n.type);
    const isNew = !seenEver.has(n.type);
    g.card = { type: n.type, life: isNew ? 2.6 : 1.4, max: isNew ? 2.6 : 1.4, isNew };
    if (isNew) {
      g.slow = 1.4;
      seenEver.add(n.type);
      save('seen', [...seenEver]);
      sfx('new');
    }
  }

  if (n.gap > 0) {
    switch (n.type) {
      case 'normal':
        // 素直：0.3秒遅れでこちらと反対側へ。直前は固定
        if (T < 2.2 && T > 0.7) setTx(n, b, 1 - laneAt(g.t - 0.3));
        break;
      case 'phone':
        break; // 一切避けない
      case 'elder':
        if (!n.checkedManner && T < 1.8) { n.checkedManner = true; n.early = p.lane !== b.tx; }
        break;
      case 'drunk': {
        const s = clamp(1.7 * Math.sin(n.phase + (g.t - n.t0) * 2.3), -1, 1);
        b.x = b.tx = 0.5 + 0.5 * s;
        break;
      }
      case 'shufu':
        if (!n.noticed && T < 2.4) { n.noticed = true; setTx(n, b, 1 - p.lane); }
        while (n.queue.length && n.queue[0].at <= g.t) {
          const q = n.queue.shift();
          setTx(n, b, q.lane);
          if (n.gap > 0.5) say(n, 'あら、こっち？', 0.8);
        }
        break;
      case 'ojisan':
        if (!n.angry && T < 1.3) { n.angry = true; sfx('angry'); }
        if (!n.charged && T < 0.55) { n.charged = true; setTx(n, b, p.lane); }
        break;
      case 'bike':
        break; // まっすぐ突っ込んでくる
      case 'pair':
        if (!n.merged && p.stopped && T < 3) {
          n.merged = true;
          const l = 1 - p.lane;
          const other = n.bodies[1 - l];
          other.tx = l; other.lastChange = g.t;
          other.toff = 0.9;
          say(n, 'あ、すみませ〜ん', 1.0);
        }
        break;
      case 'polite':
        if (!n.yielding && p.stopped && T < 2.6) { n.yielding = true; say(n, 'お先にどうぞ…いや、どうも', 1.2); }
        if (T < 2.6 && T > 0.35) {
          if (n.yielding) setTx(n, b, 1 - laneAt(g.t - 0.3));
          else setTx(n, b, laneAt(g.t - 0.15)); // こちらの真似をしてしまう
        }
        break;
    }
  }

  // 体の移動
  n.maxOff = 0;
  for (const bd of n.bodies) {
    if (n.type !== 'drunk') {
      const d = bd.tx - bd.x;
      const sp = n.type === 'bike' ? 5 : 4;
      bd.x += Math.sign(d) * Math.min(Math.abs(d), dt * sp);
    }
    const od = bd.toff - bd.off;
    bd.off += Math.sign(od) * Math.min(Math.abs(od), dt * 2);
    n.maxOff = Math.max(n.maxOff, bd.off);
  }

  // すれ違い判定
  for (const bd of n.bodies) {
    if (bd.passed || n.gap + bd.off > 0) continue;
    bd.passed = true;
    if (Math.abs(p.x - bd.x) < (n.type === 'drunk' ? HIT_DRUNK : HIT)) onHit(n, bd);
  }
  if (!n.done && n.bodies.every((bd) => bd.passed)) {
    n.done = true;
    if (!n.anyHit) onPass(n);
  }
}

function onHit(n, bd) {
  if (n.anyHit) return;
  n.anyHit = true;
  g.lives--;
  g.combo = 0;
  g.hits[n.type] = (g.hits[n.type] || 0) + 1;
  g.shake = 1;
  g.flash = 1;
  g.p.stagger = 0.45;
  sfx('bump');
  addFx('すみません！', laneX(g.p.x), PLAYER_Y - 80, '#ff6b5b', 20, 1.1);
  say(n, HIT_LINES[n.type] || 'あっ', 1.1);
  if (navigator.vibrate) { try { navigator.vibrate(120); } catch (e) { /* 無視 */ } }
  if (g.lives <= 0) gameOver(`${MAX_LIVES}回ぶつかってしまった…`);
}

function onPass(n) {
  g.passes++;
  g.combo++;
  g.maxCombo = Math.max(g.maxCombo, g.combo);
  const x = laneX(g.p.x);
  let pts = 10 * Math.min(g.combo, 10);
  let label = null, color = '#fff';

  const lastNpcMove = Math.max(...n.bodies.map((bd) => bd.lastChange));
  if (n.type === 'ojisan' && n.charged) {
    pts += 80; label = 'かわした！'; color = '#7cf0ff';
  } else if (g.t - g.p.lastMove < 0.35 || (n.type !== 'drunk' && g.t - lastNpcMove < 0.35)) {
    pts += 50; label = 'ギリギリ！'; color = '#7cf0ff';
  }
  if (n.type === 'elder' && n.early) {
    pts += 50; label = 'マナー◎'; color = '#9dff8a';
  }
  g.bonus += pts;
  if (label) {
    addFx(`${label} +${pts}`, x, PLAYER_Y - 70, color, 17);
    sfx(label === 'マナー◎' ? 'manner' : 'near');
  } else {
    sfx('pass');
  }
  if (g.combo > 0 && g.combo % 10 === 0) addFx(`${g.combo}人連続！`, W / 2, 140, '#ffd34d', 20, 1.2);
}

function gameOver(reason) {
  if (state !== 'play') return;
  state = 'over';
  g.reason = reason;
  g.overTimer = 1.0;
  bgmSync();
  sfx('over');
}

function score() { return g ? Math.floor(g.dist * 10) + g.bonus : 0; }

// ============================================================
// 入力
// ============================================================
const input = { stop: false, hurry: false, keyStop: false, keyHurry: false, flashL: 0, flashR: 0 };
// pointerId -> { kind: 'screen' | 'stop' | 'hurry' | null, down: 押した時刻(ms) }
// 'screen'（ゲーム画面）は、すぐ離せばタップ＝反対側へ、押し続ければ長押し＝急ぐ
const pointers = new Map();
const LONG_PRESS_MS = 250;

function isLongPress(pt, now = performance.now()) {
  return pt.kind === 'screen' && now - pt.down >= LONG_PRESS_MS;
}

function recomputeHolds() {
  let s = input.keyStop, h = input.keyHurry;
  const now = performance.now();
  for (const pt of pointers.values()) {
    if (pt.kind === 'stop') s = true;
    if (pt.kind === 'hurry' || isLongPress(pt, now)) h = true;
  }
  input.stop = s; input.hurry = h;
}

function toggleLane() {
  if (state !== 'play' || !g) return;
  const l = 1 - g.p.lane;
  moveTo(l);
  if (l === 0) input.flashL = 0.15; else input.flashR = 0.15;
}

function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  ensureAudio();
  if (state !== 'play') return;
  const { x, y } = toLogical(e);
  let kind = null;
  if (y >= PLAY_H) {
    const col = Math.floor(x / (W / 4));
    if (col <= 0) { moveTo(0); input.flashL = 0.15; }
    else if (col === 1) kind = 'stop';
    else if (col === 2) kind = 'hurry';
    else { moveTo(1); input.flashR = 0.15; }
  } else {
    kind = 'screen'; // タップか長押しかは、離したとき／押し続けた時間で判定
  }
  pointers.set(e.pointerId, { kind, down: performance.now() });
  recomputeHolds();
});
canvas.addEventListener('pointerup', (e) => {
  const pt = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if (pt && pt.kind === 'screen' && !isLongPress(pt)) toggleLane();
  recomputeHolds();
});
const cancel = (e) => { pointers.delete(e.pointerId); recomputeHolds(); };
canvas.addEventListener('pointercancel', cancel);
canvas.addEventListener('pointerleave', cancel);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  ensureAudio();
  const k = e.key;
  if (state === 'play') {
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { if (!e.repeat) { moveTo(0); input.flashL = 0.15; } e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { if (!e.repeat) { moveTo(1); input.flashR = 0.15; } e.preventDefault(); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S' || k === ' ') { input.keyStop = true; recomputeHolds(); e.preventDefault(); }
    else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'Shift') { input.keyHurry = true; recomputeHolds(); e.preventDefault(); }
  } else if (state === 'title' && (k === 'Enter' || k === ' ')) {
    startGame('endless'); e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key;
  if (k === 'ArrowDown' || k === 's' || k === 'S' || k === ' ') input.keyStop = false;
  if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'Shift') input.keyHurry = false;
  recomputeHolds();
});
window.addEventListener('blur', () => {
  pointers.clear(); input.keyStop = false; input.keyHurry = false; recomputeHolds();
});

// ============================================================
// 描画
// ============================================================
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function segColor(k, palette) {
  const h = hashStr('s' + k);
  return palette[h % palette.length];
}

function drawBackground(dist) {
  const scroll = dist * PX;
  // 世界座標（m×PX）の s が画面のどこに来るか
  const sy = (s) => PLAYER_Y - (s - scroll);
  const top = scroll + PLAYER_Y;       // 画面上端の世界座標
  const bottom = scroll - (PLAY_H - PLAYER_Y);

  // 車道
  ctx.fillStyle = '#3b3f46';
  ctx.fillRect(0, 0, 80, PLAY_H);
  ctx.fillStyle = '#d8d8d8';
  for (let k = Math.floor(bottom / 60) - 1; k * 60 < top + 60; k++) ctx.fillRect(16, sy(k * 60) - 30, 4, 30);
  // 縁石
  ctx.fillStyle = '#b9b4a8';
  ctx.fillRect(80, 0, 10, PLAY_H);
  ctx.fillStyle = 'rgba(0,0,0,.12)';
  for (let k = Math.floor(bottom / 40) - 1; k * 40 < top + 40; k++) ctx.fillRect(80, sy(k * 40), 10, 2);
  // 歩道
  ctx.fillStyle = '#ddd5c5';
  ctx.fillRect(90, 0, 180, PLAY_H);
  ctx.strokeStyle = 'rgba(0,0,0,.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = Math.floor(bottom / 30) - 1; k * 30 < top + 30; k++) { const y = sy(k * 30); ctx.moveTo(90, y); ctx.lineTo(270, y); }
  for (let x = 120; x < 270; x += 30) { ctx.moveTo(x, 0); ctx.lineTo(x, PLAY_H); }
  ctx.stroke();
  // 点字ブロック（列の境目）
  ctx.fillStyle = '#e8c23a';
  ctx.fillRect(174, 0, 12, PLAY_H);
  ctx.fillStyle = '#c9a41f';
  for (let k = Math.floor(bottom / 12) - 1; k * 12 < top + 12; k++) ctx.fillRect(176, sy(k * 12) - 3, 8, 2);
  // 建物
  const seg = 150;
  const walls = ['#c8b8a6', '#a9b8c4', '#d4c3a0', '#b7a3b5', '#9fb3a2', '#c9a89a'];
  const awn = ['#d9534f', '#3a7bd5', '#2e9e6a', '#e0a030', '#8e5bb5'];
  for (let k = Math.floor(bottom / seg) - 1; k * seg < top + seg; k++) {
    const y0 = sy((k + 1) * seg), y1 = sy(k * seg);
    ctx.fillStyle = segColor(k, walls);
    ctx.fillRect(270, y0, 90, seg);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(270, y0, 90, 2);
    ctx.fillStyle = segColor(k + 7, awn);
    ctx.fillRect(270, y0 + 30, 14, 90);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fillRect(292, y0 + 22, 56, 40);
    ctx.fillRect(292, y0 + 80, 56, 40);
    ctx.fillStyle = 'rgba(0,0,0,.15)';
    ctx.fillRect(270, y1 - 6, 90, 6);
  }
  // 車道側の植え込み
  for (let k = Math.floor(bottom / 220) - 1; k * 220 < top + 220; k++) {
    const y = sy(k * 220 + 110);
    ctx.fillStyle = '#4f8a4a';
    ctx.beginPath(); ctx.arc(84, y, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#62a35b';
    ctx.beginPath(); ctx.arc(81, y - 3, 7, 0, Math.PI * 2); ctx.fill();
  }

  // チェックポイントの線
  if (g) {
    for (const m of [g.nextCheck - CHECK_EVERY, g.nextCheck]) {
      if (m <= 0) continue;
      const y = PLAYER_Y - (m - g.dist) * PX;
      if (y < -20 || y > PLAY_H + 20) continue;
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (let x = 92; x < 268; x += 22) ctx.fillRect(x, y - 3, 14, 6);
      ctx.fillStyle = '#1d2430';
      ctx.font = `bold 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${m}m`, 225, y - 8);
    }
  }
}

function drawPerson(x, y, o) {
  const w = o.w || 26;
  const skin = o.skin || '#f2cba8';
  // 影
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.ellipse(x, y, w * 0.65, 5, 0, 0, Math.PI * 2); ctx.fill();
  // 脚
  const s = Math.sin(o.step || 0) * 3;
  ctx.fillStyle = o.legs || '#2d2d35';
  ctx.fillRect(x - 8, y - 14, 6, 12 + s);
  ctx.fillRect(x + 2, y - 14, 6, 12 - s);
  // 腕
  ctx.fillStyle = o.body;
  ctx.fillRect(x - w / 2 - 4, y - 38 - s, 5, 20);
  ctx.fillRect(x + w / 2 - 1, y - 38 + s, 5, 20);
  // 胴
  rr(x - w / 2, y - 42, w, 30, 8);
  ctx.fill();
  if (o.tie) { ctx.fillStyle = o.tie; ctx.fillRect(x - 2, y - 40, 4, 16); }
  if (o.ribbon) { ctx.fillStyle = o.ribbon; ctx.fillRect(x - 5, y - 41, 10, 5); }
  // 頭
  const hy = y - 52 + (o.headDy || 0);
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(x, hy, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = o.hair;
  if (o.back) {
    ctx.beginPath(); ctx.arc(x, hy, 10.5, 0, Math.PI * 2); ctx.fill();
  } else if (o.bald) {
    ctx.fillRect(x - 10, hy - 3, 3, 6); ctx.fillRect(x + 7, hy - 3, 3, 6);
  } else {
    ctx.beginPath(); ctx.arc(x, hy - 1, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(x - 10.5, hy - 2, 21, 3);
  }
  if (!o.back) {
    ctx.fillStyle = '#222';
    if (o.lookDown) {
      ctx.fillRect(x - 5, hy + 4, 3, 1.5); ctx.fillRect(x + 2, hy + 4, 3, 1.5);
    } else {
      ctx.fillRect(x - 5, hy + 1, 2.5, 3); ctx.fillRect(x + 2.5, hy + 1, 2.5, 3);
    }
    if (o.angry) {
      ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - 6, hy - 3); ctx.lineTo(x - 2, hy - 1); ctx.moveTo(x + 6, hy - 3); ctx.lineTo(x + 2, hy - 1); ctx.stroke();
    }
  }
  if (o.cane) {
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + w / 2 + 3, y - 20); ctx.lineTo(x + w / 2 + 7, y); ctx.stroke();
  }
  return hy;
}

function drawBike(x, y, o) {
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.ellipse(x, y, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
  // スピード線
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (const dx of [-14, 0, 14]) { ctx.moveTo(x + dx, y - 88); ctx.lineTo(x + dx, y - 118 - Math.abs(dx)); }
  ctx.stroke();
  // タイヤ・ハンドル
  ctx.fillStyle = '#1e1e1e';
  rr(x - 3.5, y - 26, 7, 26, 3); ctx.fill();
  ctx.strokeStyle = '#999'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - 18, y - 34); ctx.lineTo(x + 18, y - 34); ctx.stroke();
  ctx.fillStyle = '#ccc';
  ctx.fillRect(x - 6, y - 32, 12, 6);
  // 乗っている人
  ctx.fillStyle = o.body;
  ctx.fillRect(x - 17, y - 50, 5, 18); ctx.fillRect(x + 12, y - 50, 5, 18);
  rr(x - 13, y - 62, 26, 28, 8); ctx.fill();
  const hy = y - 72;
  ctx.fillStyle = '#f2cba8';
  ctx.beginPath(); ctx.arc(x, hy, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e04040';
  ctx.beginPath(); ctx.arc(x, hy - 1, 11, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#222';
  ctx.fillRect(x - 5, hy + 1, 2.5, 3); ctx.fillRect(x + 2.5, hy + 1, 2.5, 3);
  return hy;
}

function drawEmoji(ch, x, y, size) {
  ctx.font = `${size}px ${EMOJI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, x, y);
  ctx.textBaseline = 'alphabetic';
}

function drawBubble(text, x, y) {
  ctx.font = `bold 12px ${FONT}`;
  const w = ctx.measureText(text).width + 14;
  const bx = clamp(x - w / 2, 4, W - w - 4);
  ctx.fillStyle = 'rgba(255,255,255,.95)';
  rr(bx, y - 22, w, 20, 8); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 4, y - 3); ctx.lineTo(x + 4, y - 3); ctx.lineTo(x, y + 4); ctx.fill();
  ctx.fillStyle = '#222';
  ctx.textAlign = 'center';
  ctx.fillText(text, bx + w / 2, y - 8);
}

function drawNpcBody(n, bd, sx, sy) {
  const T = TYPES[n.type];
  const step = (g.t - n.t0) * n.vn * 4 + n.phase;
  let hy;
  switch (n.type) {
    case 'bike':
      hy = drawBike(sx, sy, { body: T.body });
      break;
    case 'drunk':
      hy = drawPerson(sx, sy, { body: T.body, hair: T.hair, skin: '#f3a58e', tie: '#c0392b', step });
      drawEmoji('🍺', sx + 22, hy + 8, 16);
      break;
    case 'phone':
      hy = drawPerson(sx, sy, { body: T.body, hair: T.hair, step, headDy: 3, lookDown: true });
      drawEmoji('📱', sx + 10, hy + 13, 13);
      break;
    case 'elder':
      hy = drawPerson(sx, sy, { body: T.body, hair: T.hair, step: step * 0.5, cane: true });
      break;
    case 'shufu':
      hy = drawPerson(sx, sy, { body: T.body, hair: T.hair, step });
      drawEmoji('🛍️', sx - 22, sy - 22, 18);
      break;
    case 'ojisan':
      hy = drawPerson(sx, sy, { body: T.body, hair: T.hair, step, bald: true, tie: '#1d3b6b', angry: n.angry, w: 30 });
      if (n.angry && !n.anyHit) {
        const pulse = 1 + 0.15 * Math.sin(g.t * 20);
        drawEmoji('💢', sx + 16, hy - 12, 20 * pulse);
      }
      break;
    case 'pair':
      hy = drawPerson(sx, sy, { body: T.body, hair: T.hair, step, ribbon: '#d23c4a', legs: '#3a3a4a' });
      break;
    case 'polite':
      hy = drawPerson(sx, sy, { body: T.body, hair: T.hair, step });
      drawEmoji(n.yielding ? '🙇' : '😅', sx + 18, hy - 10, 16);
      break;
    default:
      hy = drawPerson(sx, sy, { body: T.body, hair: T.hair, step });
  }
  return hy;
}

function drawWorld() {
  const items = [];
  for (const n of g.npcs) {
    n.bodies.forEach((bd, i) => {
      const sy = PLAYER_Y - (n.gap + bd.off) * PX;
      if (sy < -40 || sy > PLAY_H + 90) return;
      items.push({ y: sy, draw: () => {
        const hy = drawNpcBody(n, bd, laneX(bd.x), sy);
        if (i === 0 && n.say) drawBubble(n.say.text, laneX(bd.x), hy - 16);
      } });
    });
    // 自転車のベル予告
    if (n.type === 'bike' && n.gap * PX > PLAYER_Y + 20) {
      items.push({ y: -999, draw: () => {
        const x = laneX(n.bodies[0].x);
        const blink = Math.sin(g.t * 18) > 0;
        ctx.fillStyle = blink ? 'rgba(255,80,60,.9)' : 'rgba(255,200,60,.9)';
        ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x - 20, 96); ctx.lineTo(x + 20, 96); ctx.closePath(); ctx.fill();
        drawEmoji('🔔', x, 84, 16);
      } });
    }
  }
  const p = g.p;
  items.push({ y: PLAYER_Y, draw: () => {
    const x = laneX(p.x);
    const hy = drawPerson(x, PLAYER_Y, { body: '#e0533f', hair: '#2b1d14', back: true, step: p.step, legs: '#33425c' });
    if (p.stopped) drawEmoji('✋', x + 20, hy - 6, 16);
    else if (p.hurry) drawEmoji('💨', x - 24, PLAYER_Y - 10, 16);
    if (p.stagger > 0) drawEmoji('💫', x, hy - 16, 18);
  } });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
}

function drawHud() {
  ctx.fillStyle = 'rgba(20,26,36,.72)';
  ctx.fillRect(0, 0, W, 56);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = `bold 11px ${FONT}`;
  ctx.fillText(g.mode === 'daily' ? `デイリー ${todayLabel()}` : 'エンドレス', 10, 16);
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(`${score()}`, 10, 40);

  ctx.textAlign = 'center';
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText(`${Math.floor(g.dist)}m`, W / 2, 34);
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = '#cfd6e0';
  ctx.fillText(g.combo >= 2 ? `${g.combo}人連続` : ' ', W / 2, 50);

  ctx.textAlign = 'right';
  const tl = Math.ceil(g.timeLeft);
  const warn = g.timeLeft < 10;
  ctx.fillStyle = warn && Math.sin(g.t * 12) > 0 ? '#ff6b5b' : '#fff';
  ctx.font = `bold 11px ${FONT}`;
  ctx.fillText('終電まで', W - 10, 16);
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(`${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`, W - 10, 40);

  // ライフ
  for (let i = 0; i < MAX_LIVES; i++) drawEmoji(i < g.lives ? '❤️' : '🤍', 14 + i * 20, 70, 15);
}

function wrapText(text, maxW) {
  const lines = [];
  let cur = '';
  for (const ch of text) {
    if (ctx.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch; } else cur += ch;
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawCard() {
  // 紹介カードは画面下（プレイヤーの足元）に出す。上から来るキャラを隠さないため
  const c = g.card;
  if (!c) return;
  const T = TYPES[c.type];
  const a = Math.min(1, c.life / 0.3, (c.max - c.life) / 0.15 + 0.2);
  ctx.globalAlpha = clamp(a, 0, 1);
  ctx.font = `11px ${FONT}`;
  const lines = c.isNew ? wrapText(T.tip, 296) : [];
  const h = 32 + lines.length * 15;
  const y = PLAY_H - h - 6;
  ctx.fillStyle = 'rgba(20,26,36,.9)';
  rr(12, y, 336, h, 10); ctx.fill();
  ctx.strokeStyle = c.isNew ? '#ffd34d' : 'rgba(255,255,255,.3)'; ctx.lineWidth = 2; ctx.stroke();
  drawEmoji(T.icon, 32, y + 17, 20);
  ctx.textAlign = 'left';
  let nx = 50;
  if (c.isNew) {
    ctx.fillStyle = '#ffd34d';
    ctx.font = `bold 11px ${FONT}`;
    ctx.fillText('NEW!', nx, y + 22);
    nx += 36;
  }
  ctx.fillStyle = '#fff';
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText(T.name, nx, y + 22);
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = '#dfe5ee';
  lines.forEach((ln, i) => ctx.fillText(ln, 26, y + 42 + i * 15));
  ctx.globalAlpha = 1;
}

function drawFx() {
  for (const f of g.fx) {
    ctx.globalAlpha = clamp(f.life / (f.max * 0.4), 0, 1);
    ctx.font = `bold ${f.size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

const BTNS = [
  { k: 'left', icon: '◀', label: '左へ' },
  { k: 'stop', icon: '✋', label: '止まる' },
  { k: 'hurry', icon: '💨', label: '急ぐ' },
  { k: 'right', icon: '▶', label: '右へ' },
];

function drawButtons(rdt) {
  input.flashL = Math.max(0, input.flashL - rdt);
  input.flashR = Math.max(0, input.flashR - rdt);
  ctx.fillStyle = '#1d2430';
  ctx.fillRect(0, PLAY_H, W, H - PLAY_H);
  const bw = W / 4;
  BTNS.forEach((b, i) => {
    const on = (b.k === 'left' && input.flashL > 0) || (b.k === 'right' && input.flashR > 0) ||
      (b.k === 'stop' && input.stop) || (b.k === 'hurry' && input.hurry);
    ctx.fillStyle = on ? '#ffd34d' : '#334055';
    rr(i * bw + 5, PLAY_H + 8, bw - 10, H - PLAY_H - 16, 12); ctx.fill();
    ctx.fillStyle = on ? '#1d2430' : '#fff';
    if (b.k === 'left' || b.k === 'right') {
      ctx.font = `bold 24px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(b.icon, i * bw + bw / 2, PLAY_H + 42);
    } else {
      drawEmoji(b.icon, i * bw + bw / 2, PLAY_H + 34, 20);
    }
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = on ? '#1d2430' : '#cfd6e0';
    ctx.fillText(b.label, i * bw + bw / 2, PLAY_H + 62);
  });
}

function render(rdt) {
  ctx.setTransform(viewScale * dpr, 0, 0, viewScale * dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (g && g.shake > 0) {
    const m = g.shake * 6;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  ctx.beginPath(); ctx.rect(0, 0, W, PLAY_H); ctx.clip();
  if (state === 'title' || !g) {
    titleScroll += rdt * 1.2;
    drawBackground(titleScroll);
  } else {
    drawBackground(g.dist);
    drawWorld();
    drawFx();
    drawHud();
    drawCard();
  }
  ctx.restore();
  if (g && g.flash > 0) {
    ctx.fillStyle = `rgba(255,60,40,${g.flash * 0.3})`;
    ctx.fillRect(0, 0, W, PLAY_H);
  }
  drawButtons(rdt);
}

// ============================================================
// メニュー画面（HTML オーバーレイ）
// ============================================================
function rankKey(mode) { return mode === 'daily' ? `rank.daily.${todayKey()}` : 'rank.endless'; }

function rankTable(list, highlight) {
  if (!list.length) return '<p class="empty">まだ記録がありません</p>';
  return `<table class="rank">${list.map((r, i) => `<tr class="${i === highlight ? 'me' : ''}">
    <td>${i + 1}</td><td>${esc(r.name)}</td><td class="num">${r.score}</td><td class="num">${r.dist}m</td></tr>`).join('')}</table>`;
}

function showTitle() {
  state = 'title';
  overlay.classList.remove('hidden');
  overlay.innerHTML = `
    <h1>ゆずりあい<span class="ex">EX</span></h1>
    <p class="sub">歩道で上手に道を譲り合え！</p>
    <button class="btn" data-act="endless">エンドレス</button>
    <button class="btn" data-act="daily">デイリーチャレンジ<small>${todayLabel()} の全員共通コース</small></button>
    <button class="btn alt" data-act="rank">ランキング</button>
    <button class="btn alt" data-act="zukan">キャラ図鑑（${seenEver.size}/${ORDER.length}）</button>
    <div class="howto">
      画面をタップ：反対側へ寄る　画面を長押し：急ぐ<br>
      ✋ボタン（長押し）：立ち止まる<br>
      PC：← → で寄る ／ ↓・Space で止まる ／ ↑・Shift で急ぐ<br>
      3回ぶつかるか、終電に間に合わないとゲームオーバー
    </div>
    <div>
      <button class="btn small alt" data-act="mute">${muted ? '🔇 音：OFF' : '🔊 音：ON'}</button>
      <button class="btn small alt" data-act="bgm">${bgmOn ? '🎵 BGM：ON' : '🎵 BGM：OFF'}</button>
    </div>`;
  bgmSync();
}

function showRanking(mode = 'endless') {
  overlay.classList.remove('hidden');
  const list = load(rankKey(mode), []);
  overlay.innerHTML = `
    <h2>ランキング</h2>
    <div class="tabs">
      <button class="btn ${mode === 'endless' ? '' : 'off'}" data-act="rank-endless">エンドレス</button>
      <button class="btn ${mode === 'daily' ? '' : 'off'}" data-act="rank-daily">デイリー ${todayLabel()}</button>
    </div>
    ${rankTable(list, -1)}
    <p class="empty">※ プロトタイプのため、この端末内の記録です</p>
    <button class="btn alt" data-act="title">戻る</button>`;
}

function showZukan() {
  overlay.classList.remove('hidden');
  overlay.innerHTML = `
    <h2>キャラ図鑑 ${seenEver.size}/${ORDER.length}</h2>
    <div class="zukan">${ORDER.map((k) => {
      const T = TYPES[k];
      return seenEver.has(k)
        ? `<div class="card"><div class="icon">${T.icon}</div><div><div class="name">${esc(T.name)}</div><div class="tip">${esc(T.tip)}</div></div></div>`
        : '<div class="card unknown"><div class="icon">❔</div><div><div class="name">？？？</div><div class="tip">まだ出会っていない</div></div></div>';
    }).join('')}</div>
    <button class="btn alt" data-act="title">戻る</button>`;
}

function damageText() {
  const parts = Object.entries(g.hits).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${TYPES[k].name}×${v}`);
  return parts.length ? parts.join('、') : 'なし（えらい！）';
}

function showGameOver() {
  overlay.classList.remove('hidden');
  const sc = score();
  overlay.innerHTML = `
    <h2>ゲームオーバー</h2>
    <p class="reason">${esc(g.reason)}</p>
    <div class="big">${sc}</div>
    <p class="stats">${Math.floor(g.dist)}m ／ すれ違い ${g.passes}人 ／ 最大 ${g.maxCombo}人連続</p>
    <div class="damage">ぶつかった人：${esc(damageText())}</div>
    <div class="row" id="regRow">
      <input id="nameInput" maxlength="10" placeholder="なまえ" value="${esc(load('name', ''))}">
      <button class="btn" data-act="register">登録</button>
    </div>
    <div id="rankArea"></div>
    <button class="btn" data-act="retry">もう一度</button>
    <button class="btn alt" data-act="share">結果をシェア</button>
    <button class="btn alt" data-act="title">タイトルへ</button>`;
}

function register() {
  const inputEl = document.getElementById('nameInput');
  const name = (inputEl.value || '').trim().slice(0, 10) || 'ななし';
  save('name', name);
  const key = rankKey(g.mode);
  const list = load(key, []);
  const entry = { name, score: score(), dist: Math.floor(g.dist), at: Date.now() };
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  const top = list.slice(0, 10);
  save(key, top);
  const idx = top.indexOf(entry);
  document.getElementById('regRow').remove();
  document.getElementById('rankArea').innerHTML =
    (idx >= 0 ? `<p>${idx + 1}位にランクイン！</p>` : '<p>ランク外…</p>') + rankTable(top, idx);
}

async function share(btn) {
  const text = `ゆずりあいEX（${g.mode === 'daily' ? `デイリー${todayLabel()}` : 'エンドレス'}）\n` +
    `スコア ${score()} ／ ${Math.floor(g.dist)}m\nぶつかった人：${damageText()}\n#ゆずりあいEX`;
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
    await navigator.clipboard.writeText(text);
    if (btn) btn.textContent = '結果をコピーしました';
  } catch (e) { if (btn) btn.textContent = 'シェアできませんでした'; }
}

function startGame(mode) {
  ensureAudio();
  newGame(mode);
  state = 'play';
  bgmSync();
  overlay.classList.add('hidden');
  overlay.innerHTML = '';
}

overlay.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  ensureAudio();
  switch (btn.dataset.act) {
    case 'endless': startGame('endless'); break;
    case 'daily': startGame('daily'); break;
    case 'retry': startGame(g.mode); break;
    case 'rank': case 'rank-endless': showRanking('endless'); break;
    case 'rank-daily': showRanking('daily'); break;
    case 'zukan': showZukan(); break;
    case 'title': showTitle(); break;
    case 'register': register(); break;
    case 'share': share(btn); break;
    case 'mute': muted = !muted; save('muted', muted); showTitle(); break;
    case 'bgm': bgmOn = !bgmOn; save('bgm', bgmOn); showTitle(); break;
  }
});
overlay.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'nameInput') register();
});

// ============================================================
// メインループ
// ============================================================
let last = performance.now();
function frame(now) {
  const rdt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (g && (state === 'play' || state === 'over')) update(rdt);
  render(rdt);
  requestAnimationFrame(frame);
}

// テスト・デバッグ用
window.__yuzuriai = { get g() { return g; }, get state() { return state; }, startGame, moveTo, TYPES, input, step: (dt) => update(dt), ttc, bgm };

showTitle();
requestAnimationFrame(frame);
})();
