#!/usr/bin/env node
// ============================================================
// ゆずりあいEX 動作確認（Codex / Claude Code 共通。変更したら必ず実行）
//
//   node tools/smoke_test.js                # 第1面を自動プレイ
//   node tools/smoke_test.js --stage 12     # 第13面（0 から数える）
//   node tools/smoke_test.js --all          # 全47ステージ（時間がかかる）
//
// 必要なもの: Node.js と Playwright（npm i -D playwright && npx playwright install chromium）
//
// 調べること:
//   - コンソールにエラー・警告（画像の読み込み失敗など）が出ないか
//   - 正しく操作するボットが、ぶつからずにステージをクリアできるか
//     （ぶつかった場合は「避けようのない場面」ができている可能性がある）
//   - 画面のスクリーンショットを tmp/ に保存（見た目の確認用）
// 問題があれば終了コード 1 で終わる。
// ============================================================
'use strict';
const path = require('path');
const fs = require('fs');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  console.error('Playwright が必要です: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const ROOT = path.resolve(__dirname, '..');
const stagesToRun = args.includes('--all') ? [...Array(47).keys()] : [Number(opt('--stage', '0'))];

// 正しく操作するボット（ページの中で動く）
function botStep() {
  const Y = window.__yuzuriai, g = Y.g, P = g.p;
  let stop = false, want = P.lane;
  const c = g.npcs.filter((n) => n.bodies.some((b) => !b.passed)).map((n) => ({ n, T: Y.ttc(n) })).sort((a, b) => a.T - b.T)[0];
  if (c) {
    const { n, T } = c;
    const b0 = n.bodies.find((b) => !b.passed) || n.bodies[0];
    const lane = Math.round(b0.tx);
    switch (n.c.ai) {
      case 'sway': {
        const p = n.c.p;
        const s = Math.max(-1, Math.min(1, (p.amp || 1.7) * Math.sin(n.phase + (g.t + T - n.t0) * (p.freq || 2.3))));
        if (T < 1.0) want = s > 0 ? 0 : 1;
        break;
      }
      case 'late': if (n.noticed && lane === P.lane && n.queue.length === 0 && T < 0.45) want = 1 - P.lane; break;
      case 'charge': if (n.charged && lane === P.lane) want = 1 - P.lane; break;
      case 'wide': if (!n.merged) stop = T < 3.2; else want = 1 - Math.round(n.bodies[0].tx); break;
      case 'wideSelf': if (n.merged) want = 1 - Math.round(n.bodies[0].tx); break;
      case 'mirror': if (!n.yielding) stop = T < 2.5; break;
      case 'yield': if (T < 0.65 && lane === P.lane) want = 1 - P.lane; break;
      case 'hop': case 'random': if (T < 0.85 && lane === P.lane) want = 1 - P.lane; break;
      case 'feint':
        if (n.returned && lane === P.lane) want = 1 - P.lane;
        else if (!n.noticed && T < 2.4 && lane === P.lane) want = 1 - P.lane;
        break;
      default: if (T < 2.0) want = 1 - lane;
    }
  }
  if (want !== P.lane) Y.moveTo(want);
  Y.input.keyStop = stop;
  Y.input.keyHurry = true;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  const problems = [];
  page.on('pageerror', (e) => problems.push(`エラー: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`); });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(800); // 画像の読み込み待ち
  fs.mkdirSync(path.join(ROOT, 'tmp'), { recursive: true });
  let failed = false;

  for (const k of stagesToRun) {
    await page.evaluate((k) => {
      const Y = window.__yuzuriai;
      Y.startGame('stage', k);
      Y.dbg.paused = true; // ボットが自分で時間を進める
    }, k);
    // 見た目の確認用：始まって少したった画面
    await page.evaluate((src) => {
      const Y = window.__yuzuriai, g = Y.g, bot = eval('(' + src + ')');
      g.banner = null;
      for (let i = 0; i < 60 * 12; i++) { g.slow = 0; bot(); Y.step(1 / 60); }
    }, botStep.toString());
    await page.waitForTimeout(50);
    const shot = path.join(ROOT, 'tmp', `smoke_stage${k + 1}.png`);
    await page.screenshot({ path: shot });
    const r = await page.evaluate((src) => {
      const Y = window.__yuzuriai, g = Y.g, bot = eval('(' + src + ')');
      for (let i = 0; i < 60 * 600 && Y.state === 'play'; i++) { g.slow = 0; g.card = null; bot(); Y.step(1 / 60); }
      return { state: Y.state, reason: g.reason, time: Math.round(g.t), dist: Math.round(g.dist), hits: g.hits, met: g.runMet.size };
    }, botStep.toString());
    const ok = r.state === 'clear' && Object.keys(r.hits).length === 0;
    if (!ok) failed = true;
    console.log(`第${k + 1}面: ${ok ? 'OK' : 'NG'}  ${r.state} ${r.reason || ''} ${r.time}秒 ${r.dist}m 出会ったキャラ${r.met}種 ぶつかった=${JSON.stringify(r.hits)}  画面: ${path.relative(ROOT, shot)}`);
  }
  await browser.close();
  for (const p of problems) console.log(p);
  if (problems.length) failed = true;
  console.log(failed ? '問題があります。' : 'すべて OK です。');
  process.exit(failed ? 1 : 0);
})();
