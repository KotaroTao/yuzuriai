(() => {
'use strict';

// キャラ・ステージのデータは data.js
const { REGIONS, COMMON, PREFS, CHARS, ORDER, THEMES } = window.YZ_DATA;

// ============================================================
// 定数
// ============================================================
const W = 360, H = 640;          // 論理解像度
const PLAY_H = 560;               // ゲーム画面の高さ（下はボタン）
const PLAYER_Y = 470;             // プレイヤーの足元の y
const PX = 34;                    // 1m あたりのピクセル
const SPAWN_GAP = 15;             // 通行人が出現する距離 (m)
const FAST_GAP = 26;              // 速いキャラは遠くから（⚠・ベルで予告）
const BEHIND_GAP = 7;             // 後ろから来るキャラの出現位置
const LANE_X0 = 135, LANE_W = 90; // 列の中心 x
const WALK = 2.4, HURRY = 3.8;    // プレイヤーの速さ (m/s)
const MAX_LIVES = 3;
// エンドレス・デイリー：100mごとに終電までの時間が延びる。距離が伸びるほど延長が減る
const START_TIME = 50, CHECK_EVERY = 100;
const checkBonus = (k) => Math.max(28, 44 - 2 * k);
// 全国行脚：1ステージ680m（急ぎ続けて約3分、歩き続けて約4分45秒）
const STAGE_LEN = 680;
// 制限時間：最初は歩くだけで間に合い、後半のステージほど「急ぐ」が必要になる
const stageTimeLimit = (k) => Math.round(STAGE_LEN / (2.15 + 0.014 * k));
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",Meiryo,sans-serif';
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const LS = 'yuzuriai.';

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
    case 'clear': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.5 : 0.14, 'triangle', 0.1, i * 0.12)); break;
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
// セーブデータ
// ============================================================
// stats[id] = { met: 出会った回数, pass: すれ違い, near: ギリギリ回避, hit: ぶつかった }
const stats = load('stats', {});
// 旧バージョンの「出会ったキャラ」一覧を引き継ぐ
for (const id of load('seen', [])) {
  if (CHARS[id] && !stats[id]) stats[id] = { met: 1, pass: 0, near: 0, hit: 0 };
}
// stages[k] = { stars: 0〜3, best: ベストスコア }
const stages = load('stages', {});

function statOf(id) { return stats[id] || (stats[id] = { met: 0, pass: 0, near: 0, hit: 0 }); }
function everMet(id) { return !!(stats[id] && stats[id].met > 0); }
function metCount() { return ORDER.filter(everMet).length; }
function saveStats() { save('stats', stats); }
function stageCleared(k) { return !!(stages[k] && stages[k].stars > 0); }
function stageUnlocked(k) { return k === 0 || stageCleared(k - 1); }
function totalStars() { let s = 0; for (let k = 0; k < PREFS.length; k++) s += (stages[k] && stages[k].stars) || 0; return s; }
function nextStage() { for (let k = 0; k < PREFS.length; k++) if (!stageCleared(k)) return k; return PREFS.length - 1; }

// 図鑑の熟練度：★1 出会う／★2 すれ違い20回／★3 ギリギリ回避5回
function mastery(id) {
  const s = stats[id];
  if (!s || !s.met) return 0;
  if (s.pass < 20) return 1;
  if (s.near < 5) return 2;
  return 3;
}

function dailyPref() { return hashStr('daily-' + todayKey()) % PREFS.length; }

// ============================================================
// 出現するキャラの構成（モードごと）
// ============================================================
// intros: 決まった人数目で必ず1回登場させるキャラ（初登場は紹介カード付き）
// prior:  最初から出てくるキャラ / late: lateAt 人目から出てくるキャラ
const ENDLESS_INTRO = [0, 3, 7, 11, 16, 22, 28, 35, 42, 50, 58, 66, 74, 82, 90, 98, 106, 114, 122, 130];

function buildRun(mode, stage) {
  const run = { mode, stage, pref: -1, theme: 'town', intros: [], prior: [], late: [], lateAt: 1e9, weights: {} };
  const w = (id, v) => { run.weights[id] = v; };
  if (mode === 'stage') {
    const pf = PREFS[stage];
    run.pref = stage;
    run.theme = pf.theme;
    const newCommons = COMMON.filter((c) => c.stage === stage).map((c) => c.id);
    const locals = pf.chars.map((c) => c.id);
    [...newCommons, ...locals].forEach((id, i) => run.intros.push({ id, at: (stage === 0 ? 0 : 1) + i * 4 }));
    for (const id of newCommons) w(id, 3);
    for (const id of locals) w(id, 4);
    for (const c of COMMON) if (c.stage < stage) { w(c.id, c.id === 'normal' ? 3 : 1.2); run.prior.push(c.id); }
    // 少し前のステージのご当地キャラ ＋ 昔のステージからランダムに4種
    const rng = mulberry32(hashStr('pool-' + stage));
    const prev = [];
    for (let k = Math.max(0, stage - 3); k < stage; k++) prev.push(...PREFS[k].chars.map((c) => c.id));
    const older = [];
    for (let k = 0; k < stage - 3; k++) older.push(...PREFS[k].chars.map((c) => c.id));
    for (let i = 0; i < 4 && older.length; i++) prev.push(older.splice(Math.floor(rng() * older.length), 1)[0]);
    for (const id of prev) { w(id, 0.8); run.prior.push(id); }
  } else {
    COMMON.forEach((c, i) => { run.intros.push({ id: c.id, at: ENDLESS_INTRO[i] }); w(c.id, c.id === 'normal' ? 3 : 1.2); });
    if (mode === 'daily') {
      // 今日の舞台の県のキャラは早めに登場、同じ地方のキャラは途中から
      const pi = dailyPref();
      const pf = PREFS[pi];
      run.pref = pi;
      run.theme = pf.theme;
      pf.chars.forEach((c, i) => { run.intros.push({ id: c.id, at: 2 + i * 7 }); w(c.id, 3); });
      PREFS.forEach((q, k) => {
        if (q.region === pf.region && k !== pi) for (const c of q.chars) { run.late.push(c.id); w(c.id, 0.6); }
      });
      run.lateAt = 30;
    } else {
      // エンドレス：全国行脚で出会ったご当地キャラが途中から混ざる
      for (const id of ORDER) {
        if (CHARS[id].pref >= 0 && everMet(id)) { run.late.push(id); w(id, 0.5); }
      }
      run.lateAt = 20;
    }
    run.intros.sort((a, b) => a.at - b.at);
  }
  return run;
}

// ============================================================
// ゲーム状態
// ============================================================
let state = 'title';   // title | play | over | clear
let g = null;
let titleScroll = 0;

function newGame(mode, stage = 0) {
  const seed = mode === 'daily' ? hashStr('yuzuriai-' + todayKey()) : (Math.random() * 4294967296) >>> 0;
  const run = buildRun(mode, stage);
  g = {
    mode, stage, run, seed,
    rng: mulberry32(seed),          // 出現パターン（デイリーでは全員共通）
    t: 0, dist: 0, bonus: 0, lives: MAX_LIVES,
    timeLeft: mode === 'stage' ? stageTimeLimit(stage) : START_TIME,
    nextCheck: CHECK_EVERY,
    p: { lane: 0, x: 0, lastMove: -9, speed: WALK, stopped: false, hurry: false, stagger: 0, step: 0, hist: [{ t: -99, lane: 0 }] },
    npcs: [], fx: [],
    combo: 0, maxCombo: 0, passes: 0, hits: {},
    spawnCount: 0, introIdx: 0, introduced: new Set(), carded: new Set(), runMet: new Set(),
    pending: null, jitter: 1,
    card: null, banner: null, slow: 0, shake: 0, flash: 0,
    overTimer: 0, reason: '', result: null,
  };
  if (mode === 'stage') {
    const pf = PREFS[stage];
    g.banner = { life: 2.8, max: 2.8, l1: `第${stage + 1}面`, l2: pf.name, l3: `〜 ${pf.cap}駅を目指せ 〜` };
  } else if (mode === 'daily') {
    g.banner = { life: 2.4, max: 2.4, l1: `デイリー ${todayLabel()}`, l2: PREFS[g.run.pref].name, l3: '今日はみんな同じコース' };
  }
  g.pending = pickType();
  g.jitter = 0.85 + g.rng() * 0.5;
}

function level() {
  if (g.mode === 'stage') return clamp(0.05 + 0.55 * g.stage / (PREFS.length - 1) + 0.3 * (g.dist / STAGE_LEN), 0, 1);
  return Math.min(1, g.spawnCount / 120);
}

function availableIds() {
  const R = g.run;
  const ids = [...R.prior, ...g.introduced];
  if (g.spawnCount >= R.lateAt) ids.push(...R.late);
  return ids;
}

function pickType() {
  const R = g.run;
  const next = R.intros[g.introIdx];
  const avail = availableIds();
  if (next && (g.spawnCount >= next.at || avail.length === 0)) {
    g.introIdx++;
    g.introduced.add(next.id);
    return next.id;
  }
  let total = 0;
  for (const id of avail) total += R.weights[id] || 1;
  let r = g.rng() * total;
  for (const id of avail) { r -= R.weights[id] || 1; if (r < 0) return id; }
  return avail[avail.length - 1] || 'normal';
}

// 出現位置と速さ
function planOf(id) {
  const c = CHARS[id];
  const dir = c.ai === 'behind' ? -1 : 1;
  const vn = c.speed * (1 + 0.3 * level());
  const gap = dir === -1 ? -BEHIND_GAP : c.speed >= 3.5 ? FAST_GAP : SPAWN_GAP;
  return { dir, vn, gap };
}

// プレイヤーの速さが vp のとき、何秒後にすれ違うか
function arrival(dir, gapEnd, vn, vp) {
  return dir === 1 ? gapEnd / (vp + vn) : -gapEnd / Math.max(0.1, vn - vp);
}

function body(lane, look, off, hit) {
  return { x: lane, tx: lane, off, toff: off, passed: false, lastChange: -9, look, hit };
}

function trySpawn() {
  if (g.mode === 'stage' && g.dist > STAGE_LEN - 15) return; // ゴール直前は出さない
  const id = g.pending;
  const c = CHARS[id];
  const pl = planOf(id);
  const interval = (2.1 - 1.15 * level()) * g.jitter;

  // 前の人と「すれ違うタイミング」が近すぎないようにする（どう動いても避けられない状況を作らない）
  for (const n of g.npcs) {
    const last = n.gap + n.dir * n.maxOff;
    if (n.dir === 1 ? last <= 0 : last >= 0) continue;
    for (const vp of [0, WALK, HURRY]) {
      const tNew = arrival(pl.dir, pl.gap, pl.vn, vp);
      const tOld = arrival(n.dir, last, n.vn, vp);
      const need = vp === WALK ? interval : 0.6;
      if (tNew < tOld + need) return;
    }
  }

  // ここから先の乱数の使い方は毎回同じ回数（デイリーで全員同じ展開にするため）
  const lane = g.rng() < 0.5 ? 0 : 1;
  const seed = (g.rng() * 4294967296) >>> 0;
  const phase = g.rng() * Math.PI * 2;
  const n = {
    c, id, dir: pl.dir, gap: pl.gap, vn: pl.vn, t0: g.t, phase, rnd: mulberry32(seed),
    bodies: [], maxOff: 0, anyHit: false, done: false, say: null, omiai: false, visible: false,
    noticed: false, charged: false, angry: false, merged: false, yielding: false, tele: false,
    feinted: false, returned: false, home: lane, checkedManner: false, early: false, queue: [],
    nextHop: 0, nextMove: 0, mergeLane: 0,
  };
  const p = c.p;
  if (c.ai === 'wide' || c.ai === 'wideSelf') {
    const look2 = c.look2 || c.look;
    n.bodies = [body(0, c.look, 0, c.hit), body(1, look2, 0, c.look2 && c.look2.emoji ? 0.45 : c.hit)];
  } else if (p.count) {
    for (let i = 0; i < p.count; i++) {
      const lk = (c.looks && c.looks[i]) || c.look;
      n.bodies.push(body(lane, lk, i * 0.9, c.hit));
    }
  } else {
    n.bodies = [body(lane, c.look, 0, c.hit)];
  }
  n.maxOff = Math.max(...n.bodies.map((b) => b.off));
  n.mergeLane = n.rnd() < 0.5 ? 0 : 1;
  n.nextHop = g.t + 0.3 + n.rnd() * (p.period || 1.2);
  n.nextMove = g.t + 0.6 + n.rnd() * 1.2;
  g.npcs.push(n);
  g.spawnCount++;
  if (p.bell) sfx('bell');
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
  // 「遅れて寄ってくる」タイプ：delay 秒後にこちらが移った側へ
  for (const n of g.npcs) {
    if (n.c.ai === 'late' && n.noticed && !n.done) n.queue.push({ at: g.t + (n.c.p.delay || 0.5), lane: l });
  }
}

// すれ違うまでの時間
function ttc(n) {
  if (n.dir === 1) return Math.max(0, n.gap) / Math.max(0.2, g.p.speed + n.vn);
  return Math.max(0, -n.gap) / Math.max(0.2, n.vn - g.p.speed);
}

function setTx(n, b, l) {
  if (b.tx === l) return;
  b.tx = l;
  b.lastChange = g.t;
  const T = ttc(n);
  if (!n.omiai && n.dir === 1 && l === g.p.lane && g.t - g.p.lastMove < 0.6 && T > 0.2 && T < 2.5) {
    n.omiai = true;
    addFx('お見合い!?', laneX(0.5), PLAYER_Y - n.gap * PX * 0.5 - 30, '#ffffff', 18);
  }
}
function setAll(n, l) { for (const b of n.bodies) setTx(n, b, l); }

function merge(n, l, text) {
  if (n.merged) return;
  n.merged = true;
  const other = n.bodies.find((b) => Math.round(b.tx) !== l);
  if (other) { other.tx = l; other.lastChange = g.t; other.toff = 0.9; }
  if (text) say(n, text, 1.0);
}

function addFx(text, x, y, color = '#fff', size = 16, life = 1.0) {
  g.fx.push({ text, x, y, color, size, life, max: life });
}

function say(n, text, life = 1.0) { n.say = { text, life }; }

// ============================================================
// 更新
// ============================================================
function update(rdt) {
  if (g.card) { g.card.life -= rdt; if (g.card.life <= 0) g.card = null; }
  if (g.banner) { g.banner.life -= rdt; if (g.banner.life <= 0) g.banner = null; }
  if (g.slow > 0) g.slow -= rdt;
  const dt = rdt * (g.slow > 0 ? 0.25 : 1);
  g.shake = Math.max(0, g.shake - rdt * 2.5);
  g.flash = Math.max(0, g.flash - rdt * 2);

  if (state === 'over' || state === 'clear') {
    g.overTimer -= rdt;
    if (g.overTimer <= 0 && overlay.classList.contains('hidden')) {
      if (state === 'clear') showClear(); else showGameOver();
    }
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

  // --- 時間・チェックポイント・ゴール ---
  g.timeLeft -= dt;
  if (g.dist >= g.nextCheck) {
    if (g.mode === 'stage') {
      if (g.nextCheck < STAGE_LEN) addFx(`${g.nextCheck}m 通過！ ゴールまで ${STAGE_LEN - g.nextCheck}m`, W / 2, 110, '#ffd34d', 16, 1.6);
    } else {
      const bonus = checkBonus(g.nextCheck / CHECK_EVERY);
      g.timeLeft += bonus;
      addFx(`${g.nextCheck}m 通過！ 終電 +${bonus}秒`, W / 2, 110, '#ffd34d', 17, 1.6);
      sfx('check');
    }
    g.nextCheck += CHECK_EVERY;
  }
  if (g.mode === 'stage' && g.dist >= STAGE_LEN) { stageClear(); return; }
  if (g.timeLeft <= 0) { g.timeLeft = 0; gameOver('終電を逃してしまった…'); return; }

  // --- 出現 ---
  trySpawn();

  // --- 通行人 ---
  for (const n of g.npcs) updateNpc(n, dt);
  g.npcs = g.npcs.filter((n) => (n.dir === 1 ? n.gap + n.maxOff > -4 : n.gap - n.maxOff < 18));

  updateFx(dt);
}

function updateFx(dt) {
  for (const f of g.fx) { f.life -= dt; f.y -= dt * 28; }
  g.fx = g.fx.filter((f) => f.life > 0);
  for (const n of g.npcs) if (n.say) { n.say.life -= dt; if (n.say.life <= 0) n.say = null; }
}

function meetNpc(n) {
  // 画面に現れたら「出会った」。その回で初めてのキャラは紹介カードを出す
  n.visible = true;
  if (!g.runMet.has(n.id)) {
    g.runMet.add(n.id);
    const isNew = !everMet(n.id);
    statOf(n.id).met++;
    if (isNew) saveStats();
    if (!g.carded.has(n.id)) {
      g.carded.add(n.id);
      g.card = { id: n.id, life: isNew ? 3.0 : 1.4, max: isNew ? 3.0 : 1.4, isNew };
      if (isNew) { g.slow = 1.5; sfx('new'); }
    }
  }
}

function updateNpc(n, dt) {
  const P = g.p;
  const c = n.c, p = c.p;
  n.gap += n.dir === 1 ? -(P.speed + n.vn) * dt : (n.vn - P.speed) * dt;
  const T = ttc(n);
  const b0 = n.bodies[0];

  if (!n.visible) {
    const onScreen = n.dir === 1 ? n.gap < 13 : true; // 後ろから来るキャラは予告が出た時点で紹介
    if (onScreen) meetNpc(n);
  }

  const before = n.dir === 1 ? n.gap > 0 : n.gap < 0;
  if (before) {
    switch (c.ai) {
      case 'yield':
        if (T < (p.notice || 2.2) && T > (p.lock || 0.7)) setAll(n, 1 - laneAt(g.t - (p.delay || 0.3)));
        break;
      case 'straight':
      case 'behind':
        break;
      case 'sway': {
        const s = clamp((p.amp || 1.7) * Math.sin(n.phase + (g.t - n.t0) * (p.freq || 2.3)), -1, 1);
        for (const b of n.bodies) b.x = b.tx = 0.5 + 0.5 * s;
        break;
      }
      case 'late':
        if (!n.noticed && T < (p.notice || 2.4)) { n.noticed = true; setAll(n, 1 - P.lane); }
        while (n.queue.length && n.queue[0].at <= g.t) {
          const q = n.queue.shift();
          setAll(n, q.lane);
          if (T > 0.5) say(n, 'あら、こっち？', 0.8);
        }
        break;
      case 'charge':
        if (!n.angry && T < (p.warn || 1.3)) { n.angry = true; sfx('angry'); }
        if (!n.charged && T < (p.at || 0.55)) { n.charged = true; setAll(n, P.lane); }
        break;
      case 'wide':
        if (!n.merged && P.stopped && T < 3) merge(n, 1 - P.lane, 'あ、すみませ〜ん');
        break;
      case 'wideSelf':
        if (!n.merged && T < (p.at || 1.6)) merge(n, n.mergeLane, 'どうぞ〜');
        break;
      case 'mirror':
        if (!n.yielding && P.stopped && T < 2.6) { n.yielding = true; say(n, 'お先にどうぞ…いや、どうも', 1.2); }
        if (T < 2.6 && T > (p.lock || 0.35)) {
          setAll(n, n.yielding ? 1 - laneAt(g.t - 0.3) : laneAt(g.t - (p.delay || 0.15)));
        }
        break;
      case 'hop':
        // 一定間隔で左右へ。すれ違う直前（freeze 秒前）からは動かない
        if (T > (p.freeze || 0.9) && g.t >= n.nextHop) {
          setAll(n, 1 - Math.round(b0.tx));
          n.nextHop = g.t + (p.period || 1.2);
        }
        break;
      case 'random':
        // 動く0.5秒前に「！」。すれ違う直前は動かない
        if (g.t >= n.nextMove) {
          if (n.tele && T > 0.85) setAll(n, 1 - Math.round(b0.tx));
          n.tele = false;
          n.nextMove = g.t + 0.8 + n.rnd() * 1.4;
        } else if (!n.tele && g.t >= n.nextMove - 0.5 && T > 1.45) {
          n.tele = true;
        }
        break;
      case 'feint':
        if (!n.noticed && T < 2.2) { n.noticed = true; n.home = 1 - P.lane; setAll(n, n.home); }
        if (n.noticed && !n.feinted && T < (p.at || 1.1)) { n.feinted = true; setAll(n, 1 - n.home); }
        if (n.feinted && !n.returned && T < (p.back || 0.7)) { n.returned = true; setAll(n, n.home); }
        break;
    }
    if (p.manner && !n.checkedManner && T < 1.8) { n.checkedManner = true; n.early = P.lane !== Math.round(b0.tx); }
  }

  // 体の移動
  n.maxOff = 0;
  for (const b of n.bodies) {
    if (c.ai !== 'sway') {
      const d = b.tx - b.x;
      const sp = c.look && c.look.bike ? 5 : 4;
      b.x += Math.sign(d) * Math.min(Math.abs(d), dt * sp);
    }
    const od = b.toff - b.off;
    b.off += Math.sign(od) * Math.min(Math.abs(od), dt * 2);
    n.maxOff = Math.max(n.maxOff, b.off);
  }

  // すれ違い判定
  for (const b of n.bodies) {
    if (b.passed) continue;
    const bg = n.gap + n.dir * b.off;
    if (n.dir === 1 ? bg > 0 : bg < 0) continue;
    b.passed = true;
    if (Math.abs(P.x - b.x) < b.hit) onHit(n);
  }
  if (!n.done && n.bodies.every((b) => b.passed)) {
    n.done = true;
    if (!n.anyHit) onPass(n);
  }
}

function hitLine(n) {
  if (n.c.ai === 'charge') return n.id === 'ojisan' ? 'チッ！' : 'ドンッ！';
  if (n.c.ai === 'behind' || n.c.speed >= 3.5) return '危ねぇ！';
  if (n.c.ai === 'mirror') return 'すみません！';
  return ['あっ', 'おっと', 'いてっ', 'あらら'][Math.floor(n.phase) % 4];
}

function onHit(n) {
  if (n.anyHit) return;
  n.anyHit = true;
  g.lives--;
  g.combo = 0;
  g.hits[n.id] = (g.hits[n.id] || 0) + 1;
  statOf(n.id).hit++;
  g.shake = 1;
  g.flash = 1;
  g.p.stagger = 0.45;
  sfx('bump');
  addFx('すみません！', laneX(g.p.x), PLAYER_Y - 80, '#ff6b5b', 20, 1.1);
  say(n, hitLine(n), 1.1);
  if (navigator.vibrate) { try { navigator.vibrate(120); } catch (e) { /* 無視 */ } }
  if (g.lives <= 0) gameOver(`${MAX_LIVES}回ぶつかってしまった…`);
}

function onPass(n) {
  g.passes++;
  g.combo++;
  g.maxCombo = Math.max(g.maxCombo, g.combo);
  const st = statOf(n.id);
  st.pass++;
  const x = laneX(g.p.x);
  let pts = 10 * Math.min(g.combo, 10);
  let label = null, color = '#fff';

  const lastNpcMove = Math.max(...n.bodies.map((b) => b.lastChange));
  if (n.c.ai === 'charge' && n.charged) {
    pts += 80; label = 'かわした！'; color = '#7cf0ff';
  } else if (n.c.ai === 'feint' && n.returned && g.t - g.p.lastMove > 0.8) {
    pts += 80; label = '見切った！'; color = '#7cf0ff';
  } else if (g.t - g.p.lastMove < 0.35 || (n.c.ai !== 'sway' && g.t - lastNpcMove < 0.35)) {
    pts += 50; label = 'ギリギリ！'; color = '#7cf0ff';
  }
  if (label) st.near++;
  if (n.c.p.manner && n.early) {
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
  saveStats();
  bgmSync();
  sfx('over');
}

function stageClear() {
  if (state !== 'play') return;
  state = 'clear';
  const hitsN = MAX_LIVES - g.lives;
  const stars = hitsN === 0 ? 3 : hitsN === 1 ? 2 : 1;
  const timeBonus = Math.floor(g.timeLeft) * 10;
  const lifeBonus = g.lives * 300;
  g.bonus += timeBonus + lifeBonus;
  const sc = score();
  const prev = stages[g.stage] || { stars: 0, best: 0 };
  g.result = { stars, timeBonus, lifeBonus, score: sc, newBest: sc > prev.best, firstClear: !prev.stars };
  stages[g.stage] = { stars: Math.max(prev.stars, stars), best: Math.max(prev.best, sc) };
  save('stages', stages);
  saveStats();
  g.overTimer = 1.0;
  bgmSync();
  sfx('clear');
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
// ドット絵（pixel.js）。いまは第1面 北海道だけドット絵で描く
const PIXEL = window.YZ_PIXEL;
const SPR = PIXEL.buildSprites();
const HK = PIXEL.buildHokkaido(hashStr, mulberry32);
const TAU = Math.PI * 2;
function pixelMode() { return !!(g && state !== 'title' && THEMES[g.run.theme] && THEMES[g.run.theme].pixel); }

function drawSprite(spr, step, x, y, lift = 0) {
  const A = PIXEL.PIXEL_SCALE;
  const idx = Math.floor((((step % TAU) + TAU) % TAU) / (TAU / 4)) % 4;
  const f = spr.frames[idx];
  const w = f.width * A, h = f.height * A;
  ctx.fillStyle = 'rgba(30,40,60,.22)';
  ctx.beginPath(); ctx.ellipse(x, y, spr.shadow * A * (lift > 2 ? 0.7 : 1), 2 * A, 0, 0, TAU); ctx.fill();
  const yy = Math.round(y - h - lift + (spr.bob[idx] || 0) * A);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(f, Math.round(x - w / 2), yy, w, h);
  ctx.imageSmoothingEnabled = true;
  return yy + 14;
}

// ------------------------------------------------------------
// 画像アセット（assets/manifest.js に登録された画像）
// 優先順位：画像アセット ＞ ドット絵（北海道） ＞ コードで描いた絵
// ------------------------------------------------------------
const ASSETS = window.YZ_ASSETS || { chars: {}, stages: {} };
const ART = { chars: {}, stages: {} };
function loadImg(src) {
  const img = new Image();
  const o = { img, ok: false };
  img.onload = () => { o.ok = img.naturalWidth > 0; };
  img.onerror = () => { console.warn('画像を読み込めません:', src); };
  img.src = src;
  return o;
}
for (const [key, a] of Object.entries(ASSETS.chars || {})) {
  ART.chars[key] = { ...a, front: loadImg(a.src), back: a.back ? loadImg(a.back) : null };
}
for (const [key, s] of Object.entries(ASSETS.stages || {})) {
  ART.stages[key] = {
    ...s,
    road: s.road ? loadImg(s.road) : null,
    walk: s.walk ? loadImg(s.walk) : null,
    buildings: (s.buildings || []).map(loadImg),
    props: (s.props || []).map((p) => ({ ...p, im: loadImg(p.src) })),
  };
}
const ready = (o) => !!(o && o.ok);

// 体 i のキャラ画像（2人目以降は "id:1" のように登録。なければ同じ見た目の体だけ1人目の画像を使う）
function charArt(n, i, b) {
  const a = ART.chars[i === 0 ? n.id : `${n.id}:${i}`] || (i > 0 && b.look === n.c.look ? ART.chars[n.id] : null);
  return a && ready(a.front) ? a : null;
}

function drawCharArt(a, step, x, y, back = false, lift = 0) {
  const o = back && ready(a.back) ? a.back : a.front;
  const img = o.img;
  const frames = Math.max(1, a.frames || 1);
  const fw = img.naturalWidth / frames, fh = img.naturalHeight;
  const h = a.h || 72;
  const w = fw * h / fh;
  const ph = (((step % TAU) + TAU) % TAU) / TAU;
  const idx = frames >= 4 ? Math.floor(ph * 4) % frames : frames >= 2 ? (ph < 0.5 ? 0 : 1) : 0;
  const bob = frames === 1 ? Math.abs(Math.sin(step)) * 3 : 0;
  ctx.fillStyle = 'rgba(30,40,60,.22)';
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(10, w * 0.32) * (lift > 2 ? 0.7 : 1), 6, 0, 0, TAU); ctx.fill();
  ctx.save();
  ctx.imageSmoothingEnabled = !a.pixelated;
  ctx.translate(x, y - lift - bob);
  if (frames === 1 && !a.noTilt) ctx.rotate(Math.sin(step) * 0.035); // 1枚絵は少し傾けて歩いているように見せる
  ctx.drawImage(img, idx * fw, 0, fw, fh, -w / 2, -h, w, h);
  ctx.restore();
  return y - lift - bob - h * (a.head != null ? a.head : 0.8);
}

// 縦につなげて並べる（背景のタイル）
function tileV(o, x, w, scroll) {
  const img = o.img;
  const h = img.naturalHeight * (w / img.naturalWidth);
  const top = scroll + PLAYER_Y, bottom = scroll - (PLAY_H - PLAYER_Y);
  for (let k = Math.floor(bottom / h) - 1; k * h < top + h; k++) {
    const y0 = Math.floor(PLAYER_Y - ((k + 1) * h - scroll));
    ctx.drawImage(img, x, y0, w, Math.ceil(h) + 1);
  }
}

function drawArtBg(art, dist, themeKey, time) {
  const th = THEMES[themeKey] || THEMES.town;
  const scroll = dist * PX;
  const sy = (s) => PLAYER_Y - (s - scroll);
  const top = scroll + PLAYER_Y, bottom = scroll - (PLAY_H - PLAYER_Y);
  ctx.save();
  ctx.imageSmoothingEnabled = !art.pixelated;
  // 車道・縁石・歩道
  if (ready(art.road)) tileV(art.road, 0, 80, scroll); else { ctx.fillStyle = '#3b3f46'; ctx.fillRect(0, 0, 80, PLAY_H); }
  ctx.fillStyle = art.curb || '#b9b4a8';
  ctx.fillRect(80, 0, 10, PLAY_H);
  if (ready(art.walk)) { tileV(art.walk, 90, 90, scroll); tileV(art.walk, 180, 90, scroll); }
  else { ctx.fillStyle = th.walk; ctx.fillRect(90, 0, 180, PLAY_H); }
  // 点字ブロック（列の境目は常にコードで描く）
  if (art.tactile !== false) {
    ctx.fillStyle = '#e8c23a';
    ctx.fillRect(174, 0, 12, PLAY_H);
    ctx.fillStyle = '#c9a41f';
    for (let k = Math.floor(bottom / 12) - 1; k * 12 < top + 12; k++) ctx.fillRect(176, sy(k * 12) - 3, 8, 2);
  }
  // 建物（150px ごとに1軒）
  const blds = art.buildings.filter(ready);
  const seg = 150;
  for (let k = Math.floor(bottom / seg) - 1; k * seg < top + seg; k++) {
    const y0 = Math.floor(sy((k + 1) * seg));
    if (blds.length) ctx.drawImage(blds[hashStr('ab' + k) % blds.length].img, 270, y0, 90, seg);
    else { ctx.fillStyle = segColor(k, th.walls); ctx.fillRect(270, y0, 90, seg); }
  }
  // 小物（every 区画ごと、offset 区画ずらして置く）
  for (const p of art.props) {
    if (!ready(p.im)) continue;
    const every = p.every || 2, off = p.offset || 0;
    const h = p.h || 40;
    const w = p.im.img.naturalWidth * h / p.im.img.naturalHeight;
    for (let k = Math.floor(bottom / seg) - 1; k * seg < top + seg; k++) {
      if (((k - off) % every + every) % every !== 0) continue;
      ctx.drawImage(p.im.img, (p.x || 84) - w / 2, Math.floor(sy(k * seg + (p.y || 75))) - h, w, h);
    }
  }
  ctx.restore();
  if (th.snow) {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 40; i++) {
      const x = (i * 97 + Math.sin(time * 0.8 + i) * 18 + 400) % W;
      const y = (i * 53 + time * (30 + (i % 3) * 14)) % PLAY_H;
      ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3) * 0.6, 0, TAU); ctx.fill();
    }
  }
}

function drawDeco(img, x, yBottom) {
  const A = PIXEL.PIXEL_SCALE;
  ctx.drawImage(img, x, Math.round(yBottom - img.height * A), img.width * A, img.height * A);
}

function drawHokkaidoBg(dist, time) {
  const A = PIXEL.PIXEL_SCALE, seg = 150;
  const scroll = dist * PX;
  const sy = (s) => PLAYER_Y - (s - scroll);
  const top = scroll + PLAYER_Y;
  const bottom = scroll - (PLAY_H - PLAYER_Y);
  const k0 = Math.floor(bottom / seg) - 1, k1 = Math.ceil((top + seg) / seg);
  ctx.imageSmoothingEnabled = false;
  for (let k = k0; k <= k1; k++) {
    const h = hashStr('hb' + k);
    const bv = h % 9 === 0 ? 2 : [0, 1, 3][h % 3];
    const sv = (h >>> 4) % 3;
    ctx.drawImage(HK.segment(sv, bv), 0, Math.floor(sy((k + 1) * seg)), W, seg);
  }
  for (let k = k0; k <= k1; k++) {
    const y0 = Math.floor(sy(k * seg));
    if (k % 2 === 0) drawDeco(HK.deco.yabane, 19 * A, y0 - 60);
    else drawDeco(HK.deco.lamp, 26 * A, y0 - 30);
    if (hashStr('hd' + k) % 4 === 0) drawDeco(HK.deco.snowman, 91 * A, y0 - 9);
  }
  ctx.imageSmoothingEnabled = true;
  // 雪（ドットの粒）
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  for (let i = 0; i < 60; i++) {
    const x = (i * 97 + Math.sin(time * 0.7 + i) * 14 + 400) % W;
    const y = (i * 53 + time * (26 + (i % 3) * 16)) % PLAY_H;
    const s = i % 4 === 0 ? 6 : 3;
    ctx.fillRect(Math.floor(x / 3) * 3, Math.floor(y / 3) * 3, s, s);
  }
}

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

function drawTree(kind, x, y) {
  switch (kind) {
    case 'pine':
      ctx.fillStyle = '#5a3a24'; ctx.fillRect(x - 2, y - 2, 4, 8);
      ctx.fillStyle = '#2f5d3a';
      ctx.beginPath(); ctx.moveTo(x, y - 22); ctx.lineTo(x - 11, y + 2); ctx.lineTo(x + 11, y + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4f8ff';
      ctx.beginPath(); ctx.moveTo(x, y - 22); ctx.lineTo(x - 5, y - 11); ctx.lineTo(x + 5, y - 11); ctx.closePath(); ctx.fill();
      break;
    case 'palm':
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.quadraticCurveTo(x + 3, y - 8, x, y - 18); ctx.stroke();
      ctx.strokeStyle = '#3a9a4a'; ctx.lineWidth = 3;
      ctx.beginPath();
      for (const a of [-2.6, -1.9, -1.2, -0.5, 0.2]) { ctx.moveTo(x, y - 18); ctx.lineTo(x + Math.cos(a) * 14, y - 18 + Math.sin(a) * 9 + 6); }
      ctx.stroke();
      break;
    case 'sakura':
      ctx.fillStyle = '#6a4a3a'; ctx.fillRect(x - 2, y - 2, 4, 8);
      ctx.fillStyle = '#f4b8c8';
      ctx.beginPath(); ctx.arc(x, y - 6, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f8d0dc';
      ctx.beginPath(); ctx.arc(x - 3, y - 9, 6, 0, Math.PI * 2); ctx.fill();
      break;
    default:
      ctx.fillStyle = '#4f8a4a';
      ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#62a35b';
      ctx.beginPath(); ctx.arc(x - 3, y - 3, 7, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBackground(dist, themeKey, time) {
  const art = ART.stages[themeKey];
  if (art && (ready(art.road) || ready(art.walk) || art.buildings.some(ready))) { drawArtBg(art, dist, themeKey, time); drawMarks(); return; }
  if (THEMES[themeKey] && THEMES[themeKey].pixel) { drawHokkaidoBg(dist, time); drawMarks(); return; }
  const th = THEMES[themeKey] || THEMES.town;
  const scroll = dist * PX;
  const sy = (s) => PLAYER_Y - (s - scroll);
  const top = scroll + PLAYER_Y;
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
  ctx.fillStyle = th.walk;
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
  // 雪の吹きだまり
  if (th.snow) {
    ctx.fillStyle = '#f4f7fb';
    for (let k = Math.floor(bottom / 50) - 1; k * 50 < top + 50; k++) {
      const y = sy(k * 50);
      ctx.beginPath(); ctx.ellipse(86, y, 9, 22, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 建物
  const seg = 150;
  for (let k = Math.floor(bottom / seg) - 1; k * seg < top + seg; k++) {
    const y0 = sy((k + 1) * seg), y1 = sy(k * seg);
    ctx.fillStyle = segColor(k, th.walls);
    ctx.fillRect(270, y0, 90, seg);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(270, y0, 90, 2);
    ctx.fillStyle = segColor(k + 7, th.awn);
    ctx.fillRect(270, y0 + 30, 14, 90);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fillRect(292, y0 + 22, 56, 40);
    ctx.fillRect(292, y0 + 80, 56, 40);
    ctx.fillStyle = 'rgba(0,0,0,.15)';
    ctx.fillRect(270, y1 - 6, 90, 6);
    if (th.snow) { ctx.fillStyle = '#f4f7fb'; ctx.fillRect(270, y0, 90, 5); }
  }
  // 車道側の木
  for (let k = Math.floor(bottom / 220) - 1; k * 220 < top + 220; k++) drawTree(th.tree, 84, sy(k * 220 + 110));
  // 雪が降る
  if (th.snow) {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 36; i++) {
      const x = (i * 97 + Math.sin(time * 0.8 + i) * 18 + 400) % W;
      const y = (i * 53 + time * (30 + (i % 3) * 14)) % PLAY_H;
      ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3) * 0.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawMarks();
}

// チェックポイントの線とゴール
function drawMarks() {
  if (!g || state === 'title') return;
  // チェックポイントの線
  for (const m of [g.nextCheck - CHECK_EVERY, g.nextCheck]) {
    if (m <= 0 || (g.mode === 'stage' && m >= STAGE_LEN)) continue;
    const y = PLAYER_Y - (m - g.dist) * PX;
    if (y < -20 || y > PLAY_H + 20) continue;
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let x = 92; x < 268; x += 22) ctx.fillRect(x, y - 3, 14, 6);
    ctx.fillStyle = '#1d2430';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${m}m`, 225, y - 8);
  }
  // ゴール（駅）
  if (g.mode === 'stage') {
    const y = PLAYER_Y - (STAGE_LEN - g.dist) * PX;
    if (y > -60 && y < PLAY_H + 20) {
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = (i % 2) ? '#222' : '#fff';
        ctx.fillRect(90 + i * 10, y - 5, 10, 5);
        ctx.fillStyle = (i % 2) ? '#fff' : '#222';
        ctx.fillRect(90 + i * 10, y, 10, 5);
      }
      ctx.fillStyle = '#1d3b6b';
      rr(112, y - 48, 136, 34, 6); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `bold 16px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${PREFS[g.stage].cap}駅`, 180, y - 26);
      ctx.font = `bold 9px ${FONT}`;
      ctx.fillStyle = '#ffd34d';
      ctx.fillText('GOAL', 180, y - 16);
    }
  }
}

function drawHat(x, hy, kind, color) {
  ctx.fillStyle = color || '#333';
  switch (kind) {
    case 'cap':
      ctx.beginPath(); ctx.arc(x, hy - 2, 11, Math.PI, 0); ctx.fill();
      ctx.fillRect(x - 13, hy - 3, 26, 3);
      break;
    case 'beanie':
      ctx.beginPath(); ctx.arc(x, hy - 2, 11.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - 11.5, hy - 4, 23, 3);
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, hy - 14, 3, 0, Math.PI * 2); ctx.fill();
      break;
    case 'kasa':
      ctx.beginPath(); ctx.moveTo(x - 20, hy); ctx.lineTo(x, hy - 15); ctx.lineTo(x + 20, hy); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 1; ctx.stroke();
      break;
    case 'hachimaki':
      ctx.fillRect(x - 11, hy - 6, 22, 4);
      ctx.fillRect(x + 9, hy - 6, 7, 2);
      break;
    case 'tenugui':
      ctx.fillStyle = color || '#e8e0d0';
      ctx.beginPath(); ctx.arc(x, hy - 1, 11.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(40,60,120,.45)';
      for (let i = -8; i <= 8; i += 5) ctx.fillRect(x + i - 1, hy - 8, 2, 2);
      break;
    case 'helmet':
      ctx.beginPath(); ctx.arc(x, hy - 1, 12, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(x - 6, hy - 10, 4, 3);
      break;
  }
}

function drawEmoji(ch, x, y, size) {
  ctx.font = `${size}px ${EMOJI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, x, y);
  ctx.textBaseline = 'alphabetic';
}

// 人を描く。y は足元。戻り値は頭の y
function drawPerson(x, y, o, step = 0, back = false, extra = {}) {
  const w = o.w || 26;
  const skin = o.skin || '#f2cba8';
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.ellipse(x, y, w * 0.65, 5, 0, 0, Math.PI * 2); ctx.fill();
  const s = Math.sin(step) * 3;
  ctx.fillStyle = o.legs || '#2d2d35';
  ctx.fillRect(x - 8, y - 14, 6, 12 + s);
  ctx.fillRect(x + 2, y - 14, 6, 12 - s);
  ctx.fillStyle = o.body;
  ctx.fillRect(x - w / 2 - 4, y - 38 - s, 5, 20);
  ctx.fillRect(x + w / 2 - 1, y - 38 + s, 5, 20);
  rr(x - w / 2, y - 42, w, 30, 8);
  ctx.fill();
  if (!back && o.tie) { ctx.fillStyle = o.tie; ctx.fillRect(x - 2, y - 40, 4, 16); }
  if (!back && o.ribbon) { ctx.fillStyle = o.ribbon; ctx.fillRect(x - 5, y - 41, 10, 5); }
  const hy = y - 52 + (o.lookDown && !back ? 3 : 0);
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(x, hy, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = o.hair;
  if (back) {
    if (!o.bald) { ctx.beginPath(); ctx.arc(x, hy, 10.5, 0, Math.PI * 2); ctx.fill(); }
  } else if (o.bald) {
    ctx.fillRect(x - 10, hy - 3, 3, 6); ctx.fillRect(x + 7, hy - 3, 3, 6);
  } else {
    ctx.beginPath(); ctx.arc(x, hy - 1, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(x - 10.5, hy - 2, 21, 3);
  }
  if (!back) {
    ctx.fillStyle = '#222';
    if (o.lookDown) {
      ctx.fillRect(x - 5, hy + 4, 3, 1.5); ctx.fillRect(x + 2, hy + 4, 3, 1.5);
    } else {
      ctx.fillRect(x - 5, hy + 1, 2.5, 3); ctx.fillRect(x + 2.5, hy + 1, 2.5, 3);
    }
    if (extra.angry) {
      ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - 6, hy - 3); ctx.lineTo(x - 2, hy - 1); ctx.moveTo(x + 6, hy - 3); ctx.lineTo(x + 2, hy - 1); ctx.stroke();
    }
  }
  if (o.hat) drawHat(x, hy, o.hat, o.hatColor);
  if (o.cane) {
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + w / 2 + 3, y - 20); ctx.lineTo(x + w / 2 + 7, y); ctx.stroke();
  }
  if (o.hold) drawEmoji(o.hold, x + w / 2 + 8, y - 24, 16);
  return hy;
}

function drawBike(x, y, o, back = false) {
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.ellipse(x, y, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2;
  ctx.beginPath();
  // スピード線（進む向きの反対側に出す）
  for (const dx of [-14, 0, 14]) {
    if (back) { ctx.moveTo(x + dx, y + 8); ctx.lineTo(x + dx, y + 36 + Math.abs(dx)); }
    else { ctx.moveTo(x + dx, y - 88); ctx.lineTo(x + dx, y - 118 - Math.abs(dx)); }
  }
  ctx.stroke();
  ctx.fillStyle = '#1e1e1e';
  rr(x - 3.5, y - 26, 7, 26, 3); ctx.fill();
  ctx.strokeStyle = '#999'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - 18, y - 34); ctx.lineTo(x + 18, y - 34); ctx.stroke();
  ctx.fillStyle = o.body;
  ctx.fillRect(x - 17, y - 50, 5, 18); ctx.fillRect(x + 12, y - 50, 5, 18);
  rr(x - 13, y - 62, 26, 28, 8); ctx.fill();
  const hy = y - 72;
  ctx.fillStyle = '#f2cba8';
  ctx.beginPath(); ctx.arc(x, hy, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = o.helmet || '#e04040';
  if (back) { ctx.beginPath(); ctx.arc(x, hy, 11, 0, Math.PI * 2); ctx.fill(); }
  else {
    ctx.beginPath(); ctx.arc(x, hy - 1, 11, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.fillRect(x - 5, hy + 1, 2.5, 3); ctx.fillRect(x + 2.5, hy + 1, 2.5, 3);
  }
  return hy;
}

function drawLook(look, x, y, step, back, extra) {
  if (look.emoji) {
    const sz = look.size || 34;
    ctx.fillStyle = 'rgba(0,0,0,.2)';
    ctx.beginPath(); ctx.ellipse(x, y, sz * 0.45, 5, 0, 0, Math.PI * 2); ctx.fill();
    const bob = Math.abs(Math.sin(step)) * 3;
    drawEmoji(look.emoji, x, y - sz * 0.5 - bob, sz);
    return y - sz - bob;
  }
  if (look.bike) return drawBike(x, y, look, back);
  return drawPerson(x, y, look, step, back, extra);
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

function drawWorld() {
  const items = [];
  for (const n of g.npcs) {
    const c = n.c;
    n.bodies.forEach((b, i) => {
      const sy = PLAYER_Y - (n.gap + n.dir * b.off) * PX;
      if (sy < -40 || sy > PLAY_H + 90) return;
      items.push({ y: sy, draw: () => {
        const x = laneX(b.x);
        const step = (g.t - n.t0) * n.vn * 4 + n.phase + i;
        const ca = charArt(n, i, b);
        const spr = !ca && pixelMode() && SPR[n.id];
        const rem = Math.abs(b.tx - b.x);
        let hy;
        if (ca) {
          hy = drawCharArt(ca, step, x, sy, n.dir === -1, n.c.ai === 'hop' && rem > 0.01 ? Math.sin(rem * Math.PI) * 14 : 0);
        } else if (spr) {
          hy = drawSprite(spr, step, x, sy, spr.hop && rem > 0.01 ? Math.sin(rem * Math.PI) * 14 : 0);
        } else {
          hy = drawLook(b.look, x, sy, step, n.dir === -1, { angry: n.angry });
        }
        if (i !== 0) return;
        // 予兆アイコン
        if (c.ai === 'charge' && n.angry && !n.anyHit) drawEmoji('💢', x + 16, hy - 10, 20 * (1 + 0.15 * Math.sin(g.t * 20)));
        else if (c.ai === 'random' && n.tele) drawEmoji('❗', x, hy - 14, 18);
        else if (c.ai === 'feint' && n.noticed && !n.returned) drawEmoji('❓', x + 14, hy - 10, 16);
        else if (c.ai === 'mirror') drawEmoji(n.yielding ? '🙇' : '😅', x + 16, hy - 8, 14);
        if (n.say) drawBubble(n.say.text, x, hy - 16);
      } });
    });
    // 画面外から来る速いキャラの予告
    const x = laneX(n.bodies[0].x);
    const blink = Math.sin(g.t * 18) > 0;
    if (n.dir === 1 && n.gap * PX > PLAYER_Y + 20) {
      items.push({ y: -999, draw: () => {
        ctx.fillStyle = blink ? 'rgba(255,80,60,.9)' : 'rgba(255,200,60,.9)';
        ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x - 20, 96); ctx.lineTo(x + 20, 96); ctx.closePath(); ctx.fill();
        drawEmoji(c.p.bell ? '🔔' : '⚠️', x, 84, 16);
      } });
    } else if (n.dir === -1 && PLAYER_Y - n.gap * PX > PLAY_H - 10) {
      items.push({ y: 9999, draw: () => {
        ctx.fillStyle = blink ? 'rgba(255,80,60,.9)' : 'rgba(255,200,60,.9)';
        ctx.beginPath(); ctx.moveTo(x, PLAY_H - 42); ctx.lineTo(x - 20, PLAY_H - 10); ctx.lineTo(x + 20, PLAY_H - 10); ctx.closePath(); ctx.fill();
        drawEmoji(c.p.bell ? '🔔' : '❗', x, PLAY_H - 22, 16);
      } });
    }
  }
  const p = g.p;
  items.push({ y: PLAYER_Y, draw: () => {
    const x = laneX(p.x);
    const pa = ART.chars.player && ready(ART.chars.player.front) ? ART.chars.player : null;
    const hy = pa ? drawCharArt(pa, p.step, x, PLAYER_Y)
      : pixelMode() ? drawSprite(SPR.player, p.step, x, PLAYER_Y)
      : drawPerson(x, PLAYER_Y, { body: '#e0533f', hair: '#2b1d14', legs: '#33425c' }, p.step, true);
    if (p.stopped) drawEmoji('✋', x + 20, hy - 6, 16);
    else if (p.hurry) drawEmoji('💨', x - 24, PLAYER_Y - 10, 16);
    if (p.stagger > 0) drawEmoji('💫', x, hy - 16, 18);
  } });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
}

function modeLabel() {
  if (g.mode === 'stage') return `第${g.stage + 1}面 ${PREFS[g.stage].name}`;
  if (g.mode === 'daily') return `デイリー ${todayLabel()} ${PREFS[g.run.pref].name}`;
  return 'エンドレス';
}

function drawHud() {
  ctx.fillStyle = 'rgba(20,26,36,.72)';
  ctx.fillRect(0, 0, W, 56);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = `bold 11px ${FONT}`;
  ctx.fillText(modeLabel(), 10, 16);
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(`${score()}`, 10, 40);

  ctx.textAlign = 'center';
  if (g.mode === 'stage') {
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText(`${Math.min(STAGE_LEN, Math.floor(g.dist))}m`, W / 2 + 6, 32);
    ctx.font = `10px ${FONT}`;
    ctx.fillStyle = '#cfd6e0';
    ctx.fillText(`/ ${STAGE_LEN}m`, W / 2 + 6, 45);
  } else {
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(`${Math.floor(g.dist)}m`, W / 2 + 6, 34);
  }
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = '#cfd6e0';
  if (g.combo >= 2) ctx.fillText(`${g.combo}人連続`, W / 2 + 6, g.mode === 'stage' ? 72 : 50);

  ctx.textAlign = 'right';
  const tl = Math.ceil(g.timeLeft);
  const warn = g.timeLeft < 10;
  ctx.fillStyle = warn && Math.sin(g.t * 12) > 0 ? '#ff6b5b' : '#fff';
  ctx.font = `bold 11px ${FONT}`;
  ctx.fillText('終電まで', W - 10, 16);
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(`${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`, W - 10, 40);

  // ゴールまでの進み具合
  if (g.mode === 'stage') {
    const r = clamp(g.dist / STAGE_LEN, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(0, 56, W, 4);
    ctx.fillStyle = '#ffd34d';
    ctx.fillRect(0, 56, W * r, 4);
  }
  for (let i = 0; i < MAX_LIVES; i++) drawEmoji(i < g.lives ? '❤️' : '🤍', 14 + i * 20, 72, 15);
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

// 動き方ごとの攻略法（紹介カード・図鑑で使う）
function tipOf(c) {
  const p = c.p;
  let t;
  switch (c.ai) {
    case 'yield': t = (p.delay || 0.3) >= 0.45 ? '反対側に避けてくれるが、反応が遅め。早めに寄っておこう。' : 'こちらと反対側に素直に避けてくれる。早めに寄れば安心。'; break;
    case 'straight': t = c.speed >= 3.5 ? 'ものすごい速さでまっすぐ来る。上に予告が出たら、その側から離れろ。' : '一切避けない。自分から避けよう。'; break;
    case 'sway': t = 'ふらふら左右に揺れる。リズムを読んで、逆側を抜けろ。'; break;
    case 'late': t = `こちらが動いた${p.delay || 0.5}秒後に、こちらの側へ寄ってくる。近づいたら動かないか、ギリギリで避けよう。`; break;
    case 'charge': t = 'すれ違う直前にこちらの側へ寄ってくる。💢が出たら身構え、寄ってきた瞬間に逆へ！'; break;
    case 'wide': t = '2人で道をふさいでいる。立ち止まれば一列になってくれる。'; break;
    case 'wideSelf': t = '道をふさいでいるが、直前で片側に寄ってくれる。寄った側の反対へ。'; break;
    case 'mirror': t = 'こちらと同じ側に避けてしまう（お見合い）。立ち止まれば譲ってくれる。'; break;
    case 'hop': t = '一定のリズムで左右に跳ねる。すれ違う直前は止まるので見極めろ。'; break;
    case 'random': t = '気まぐれに左右へ動く。❗が出たら動く合図。直前は動かない。'; break;
    case 'feint': t = '直前にこちらへ寄るが、すぐ元の側へ戻る。慌てて動くと逆にぶつかる！'; break;
    case 'behind': t = '後ろから追い抜いてくる。画面の下に予告が出たら、その側から離れろ。'; break;
    default: t = '';
  }
  if (p.count) t = `${p.count}人が一列でやってくる。${t}最後尾まで油断禁物。`;
  if (c.hit >= 0.7) t += '横幅が大きいので注意。';
  else if (c.hit <= 0.5 && c.ai !== 'sway') t += '小さいので当たりにくい。';
  if (p.manner) t += '早めに道を空けるとマナーボーナス。';
  return t;
}

function drawCard() {
  // 紹介カードは画面下（プレイヤーの足元）に出す。上から来るキャラを隠さないため
  const cd = g.card;
  if (!cd) return;
  const c = CHARS[cd.id];
  const a = Math.min(1, cd.life / 0.3, (cd.max - cd.life) / 0.15 + 0.2);
  ctx.globalAlpha = clamp(a, 0, 1);
  ctx.font = `11px ${FONT}`;
  const lines = cd.isNew ? wrapText(tipOf(c), 310) : [];
  const h = 32 + lines.length * 15;
  const y = PLAY_H - h - 4;
  ctx.fillStyle = 'rgba(20,26,36,.9)';
  rr(8, y, 344, h, 10); ctx.fill();
  ctx.strokeStyle = cd.isNew ? '#ffd34d' : 'rgba(255,255,255,.3)'; ctx.lineWidth = 2; ctx.stroke();
  drawEmoji(c.icon, 28, y + 17, 20);
  ctx.textAlign = 'left';
  let nx = 46;
  if (cd.isNew) {
    ctx.fillStyle = '#ffd34d';
    ctx.font = `bold 11px ${FONT}`;
    ctx.fillText('NEW!', nx, y + 22);
    nx += 36;
  }
  ctx.fillStyle = '#fff';
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText(c.name, nx, y + 22);
  if (c.pref >= 0) {
    ctx.font = `10px ${FONT}`;
    ctx.fillStyle = '#9fb0c8';
    ctx.textAlign = 'right';
    ctx.fillText(PREFS[c.pref].name, 344, y + 20);
    ctx.textAlign = 'left';
  }
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = '#dfe5ee';
  lines.forEach((ln, i) => ctx.fillText(ln, 22, y + 42 + i * 15));
  ctx.globalAlpha = 1;
}

function drawBanner() {
  const b = g.banner;
  if (!b) return;
  const a = clamp(Math.min(b.life / 0.5, (b.max - b.life) / 0.3), 0, 1);
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(20,26,36,.82)';
  ctx.fillRect(0, 190, W, 104);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillText(b.l1, W / 2, 216);
  ctx.fillStyle = '#fff';
  ctx.font = `bold 34px ${FONT}`;
  ctx.fillText(b.l2, W / 2, 256);
  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = '#cfd6e0';
  ctx.fillText(b.l3, W / 2, 281);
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
    drawBackground(titleScroll, 'town', titleScroll);
  } else {
    drawBackground(g.dist, g.run.theme, g.t);
    drawWorld();
    drawFx();
    drawHud();
    drawBanner();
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

const starStr = (n, max = 3) => '★'.repeat(n) + '☆'.repeat(max - n);

function showOverlay(html) {
  overlay.classList.remove('hidden');
  overlay.innerHTML = html;
  overlay.scrollTop = 0;
}

function showTitle() {
  state = 'title';
  const k = nextStage();
  const allClear = PREFS.every((_, i) => stageCleared(i));
  showOverlay(`
    <h1>ゆずりあい<span class="ex">EX</span></h1>
    <p class="sub">47都道府県の歩道で、上手に道を譲り合え！</p>
    <button class="btn" data-act="stages">全国行脚<small>${allClear ? '全国制覇！' : `次は 第${k + 1}面 ${esc(PREFS[k].name)}`} ／ ★${totalStars()}/${PREFS.length * 3}</small></button>
    <button class="btn" data-act="endless">エンドレス<small>出会ったキャラが全国から登場</small></button>
    <button class="btn" data-act="daily">デイリーチャレンジ<small>${todayLabel()} の舞台は${esc(PREFS[dailyPref()].name)}（全員共通）</small></button>
    <div class="row2">
      <button class="btn alt" data-act="zukan">図鑑 ${metCount()}/${ORDER.length}</button>
      <button class="btn alt" data-act="rank">ランキング</button>
    </div>
    <div class="howto">
      画面タップ：反対側へ寄る　長押し：急ぐ　✋：立ち止まる<br>
      3回ぶつかるか、終電に間に合わないとゲームオーバー
    </div>
    <div>
      <button class="btn small alt" data-act="mute">${muted ? '🔇 音：OFF' : '🔊 音：ON'}</button>
      <button class="btn small alt" data-act="bgm">${bgmOn ? '🎵 BGM：ON' : '🎵 BGM：OFF'}</button>
    </div>`);
  bgmSync();
}

function showStages() {
  state = 'title';
  const regionHtml = REGIONS.map((rname, r) => {
    const items = PREFS.map((pf, k) => ({ pf, k })).filter((o) => o.pf.region === r);
    return `<h3 class="region">${esc(rname)}</h3><div class="sgrid">${items.map(({ pf, k }) => {
      const open = stageUnlocked(k);
      const st = (stages[k] && stages[k].stars) || 0;
      return `<button class="sbtn ${open ? '' : 'locked'} ${st === 3 ? 'gold' : ''}" data-act="stage" data-k="${k}" ${open ? '' : 'disabled'}>
        <span class="snum">${k + 1}</span><span class="sname">${esc(pf.name)}</span>
        <span class="sstar">${open ? starStr(st) : '🔒'}</span></button>`;
    }).join('')}</div>`;
  }).join('');
  showOverlay(`
    <h2>全国行脚</h2>
    <p class="stats">北海道から沖縄まで47ステージ ／ ★${totalStars()}/${PREFS.length * 3}</p>
    <div class="stages">${regionHtml}</div>
    <button class="btn alt" data-act="title">戻る</button>`);
}

function showRanking(mode = 'endless') {
  const list = load(rankKey(mode), []);
  showOverlay(`
    <h2>ランキング</h2>
    <div class="tabs">
      <button class="btn ${mode === 'endless' ? '' : 'off'}" data-act="rank-endless">エンドレス</button>
      <button class="btn ${mode === 'daily' ? '' : 'off'}" data-act="rank-daily">デイリー ${todayLabel()}</button>
    </div>
    ${rankTable(list, -1)}
    <p class="empty">※ この端末内の記録です</p>
    <button class="btn alt" data-act="title">戻る</button>`);
}

// ---------------- 図鑑 ----------------
let zukanTab = -2; // -2: すべて, -1: 共通, 0〜: 地方
function zukanIds() {
  return ORDER.filter((id) => {
    const c = CHARS[id];
    if (zukanTab === -2) return true;
    if (zukanTab === -1) return c.pref < 0;
    return c.pref >= 0 && PREFS[c.pref].region === zukanTab;
  });
}
const thumbCache = {};
function iconHtml(id) {
  const a = ASSETS.chars && ASSETS.chars[id];
  if (a && ART.chars[id] && ready(ART.chars[id].front)) {
    // 横に並んだコマの1コマ目だけを見せる
    const f = Math.max(1, a.frames || 1);
    const im = ART.chars[id].front.img;
    return `<span class="artthumb" style="background-image:url('${esc(a.src)}');background-size:${f * 100}% 100%;aspect-ratio:${im.naturalWidth / f}/${im.naturalHeight};${a.pixelated ? 'image-rendering:pixelated;' : ''}"></span>`;
  }
  if (!SPR[id] || id === 'player') return CHARS[id].icon;
  if (!thumbCache[id]) thumbCache[id] = PIXEL.thumb(SPR[id]);
  return `<img class="pix" src="${thumbCache[id]}" alt="">`;
}
function originOf(c) { return c.pref < 0 ? '全国' : PREFS[c.pref].name; }

function showZukan() {
  const tabs = [[-2, 'すべて'], [-1, '全国共通'], ...REGIONS.map((r, i) => [i, r])];
  const ids = zukanIds();
  const met = ids.filter(everMet).length;
  showOverlay(`
    <h2>キャラ図鑑 ${metCount()}/${ORDER.length}</h2>
    <div class="ztabs">${tabs.map(([v, label]) => `<button class="btn ${zukanTab === v ? '' : 'off'}" data-act="ztab" data-v="${v}">${esc(label)}</button>`).join('')}</div>
    <p class="stats">このページ ${met}/${ids.length}</p>
    <div class="zgrid">${ids.map((id) => {
      const c = CHARS[id];
      const no = ORDER.indexOf(id) + 1;
      if (!everMet(id)) return `<button class="zc unknown" data-act="zdetail" data-id="${id}"><span class="zi">❔</span><span class="zno">No.${no}</span></button>`;
      const m = mastery(id);
      return `<button class="zc ${m === 3 ? 'gold' : ''}" data-act="zdetail" data-id="${id}"><span class="zi">${iconHtml(id)}</span><span class="zno">${starStr(m)}</span></button>`;
    }).join('')}</div>
    <button class="btn alt" data-act="title">戻る</button>`);
}

function showZukanDetail(id) {
  const ids = zukanIds();
  const i = ids.indexOf(id);
  const c = CHARS[id];
  const no = ORDER.indexOf(id) + 1;
  const prevId = ids[(i - 1 + ids.length) % ids.length];
  const nextId = ids[(i + 1) % ids.length];
  const nav = `<div class="row2">
      <button class="btn alt" data-act="zdetail" data-id="${prevId}">◀ 前</button>
      <button class="btn alt" data-act="zdetail" data-id="${nextId}">次 ▶</button>
    </div>
    <button class="btn alt" data-act="zukan">一覧へ</button>`;
  if (!everMet(id)) {
    const where = c.pref < 0 ? `全国行脚の第${c.stage + 1}面（${PREFS[c.stage].name}）から登場` : `${PREFS[c.pref].name}で出会える`;
    showOverlay(`
      <div class="zdetail unknown">
        <div class="zbig">❔</div>
        <div class="zname">No.${no} ？？？</div>
        <p class="zdesc">まだ出会っていない。<br>${esc(where)}</p>
      </div>${nav}`);
    return;
  }
  const s = statOf(id);
  const m = mastery(id);
  const nextGoal = m === 1 ? `次の★まで：すれ違い ${s.pass}/20` : m === 2 ? `次の★まで：ギリギリ回避 ${s.near}/5` : '熟練度MAX！';
  showOverlay(`
    <div class="zdetail ${m === 3 ? 'gold' : ''}">
      <div class="zbig">${iconHtml(id)}</div>
      <div class="zname">No.${no} ${esc(c.name)}</div>
      <div class="zorigin">出身：${esc(originOf(c))}</div>
      <div class="zstars">${starStr(m)}<small>${esc(nextGoal)}</small></div>
      <p class="zdesc">${esc(c.desc)}</p>
      <div class="ztip"><b>攻略</b> ${esc(tipOf(c))}</div>
      <table class="zstat">
        <tr><td>出会った</td><td>${s.met}回</td><td>すれ違い</td><td>${s.pass}回</td></tr>
        <tr><td>ギリギリ回避</td><td>${s.near}回</td><td>ぶつかった</td><td>${s.hit}回</td></tr>
      </table>
    </div>${nav}`);
}

// ---------------- ゲームオーバー・クリア ----------------
function damageText() {
  const parts = Object.entries(g.hits).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${CHARS[k].name}×${v}`);
  return parts.length ? parts.join('、') : 'なし（えらい！）';
}

function metIcons() {
  const ids = [...g.runMet];
  return ids.length ? ids.map((id) => `<span title="${esc(CHARS[id].name)}">${CHARS[id].icon}</span>`).join('') : 'なし';
}

function showGameOver() {
  const sc = score();
  if (g.mode === 'stage') {
    showOverlay(`
      <h2>ゲームオーバー</h2>
      <p class="reason">${esc(g.reason)}</p>
      <p class="stats">第${g.stage + 1}面 ${esc(PREFS[g.stage].name)} ／ ${Math.floor(g.dist)}m / ${STAGE_LEN}m</p>
      <div class="big">${sc}</div>
      <div class="damage">ぶつかった人：${esc(damageText())}</div>
      <button class="btn" data-act="retry">もう一度</button>
      <button class="btn alt" data-act="stages">ステージ選択</button>
      <button class="btn alt" data-act="title">タイトルへ</button>`);
    return;
  }
  showOverlay(`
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
    <button class="btn alt" data-act="title">タイトルへ</button>`);
}

function showClear() {
  const r = g.result;
  const k = g.stage;
  const last = k === PREFS.length - 1;
  const allClear = PREFS.every((_, i) => stageCleared(i));
  showOverlay(`
    <h2>${esc(PREFS[k].name)} クリア！</h2>
    <p class="stats">第${k + 1}面 ${esc(PREFS[k].cap)}駅に到着</p>
    <div class="cstars">${starStr(r.stars)}</div>
    <div class="big">${r.score}</div>
    <p class="stats">${r.newBest ? '🎉 ベスト更新！ ／ ' : ''}残り時間 +${r.timeBonus} ／ 残りライフ +${r.lifeBonus}</p>
    <div class="damage">出会ったキャラ：<span class="icons">${metIcons()}</span><br>ぶつかった人：${esc(damageText())}</div>
    ${last ? `<p class="reason">${allClear ? '🎌 全国制覇おめでとう！' : '沖縄に到着！ ほかの県も制覇しよう'}</p>` :
      `<button class="btn" data-act="next">次へ：第${k + 2}面 ${esc(PREFS[k + 1].name)}</button>`}
    <button class="btn alt" data-act="retry">もう一度（★${starStr(r.stars)}）</button>
    <button class="btn alt" data-act="stages">ステージ選択</button>`);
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
  const where = g.mode === 'daily' ? `デイリー${todayLabel()}・${PREFS[g.run.pref].name}` : 'エンドレス';
  const text = `ゆずりあいEX（${where}）\n` +
    `スコア ${score()} ／ ${Math.floor(g.dist)}m\nぶつかった人：${damageText()}\n#ゆずりあいEX`;
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
    await navigator.clipboard.writeText(text);
    if (btn) btn.textContent = '結果をコピーしました';
  } catch (e) { if (btn) btn.textContent = 'シェアできませんでした'; }
}

function startGame(mode, stage = 0) {
  ensureAudio();
  newGame(mode, stage);
  state = 'play';
  bgmSync();
  overlay.classList.add('hidden');
  overlay.innerHTML = '';
}

overlay.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled) return;
  ensureAudio();
  switch (btn.dataset.act) {
    case 'stages': showStages(); break;
    case 'stage': startGame('stage', Number(btn.dataset.k)); break;
    case 'next': startGame('stage', g.stage + 1); break;
    case 'endless': startGame('endless'); break;
    case 'daily': startGame('daily'); break;
    case 'retry': startGame(g.mode, g.stage); break;
    case 'rank': case 'rank-endless': showRanking('endless'); break;
    case 'rank-daily': showRanking('daily'); break;
    case 'zukan': showZukan(); break;
    case 'ztab': zukanTab = Number(btn.dataset.v); showZukan(); break;
    case 'zdetail': showZukanDetail(btn.dataset.id); break;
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
const dbg = { paused: false }; // テスト用：更新を止めて描画だけする
function frame(now) {
  const rdt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (g && !dbg.paused && (state === 'play' || state === 'over' || state === 'clear')) update(rdt);
  render(rdt);
  requestAnimationFrame(frame);
}

// テスト・デバッグ用
window.__yuzuriai = {
  get g() { return g; }, get state() { return state; }, startGame, moveTo, input, bgm, ttc, stats, stages,
  step: (dt) => update(dt), CHARS, PREFS, trySpawn, dbg, ART,
};

showTitle();
requestAnimationFrame(frame);
})();
