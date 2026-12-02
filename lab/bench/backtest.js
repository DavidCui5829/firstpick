// backtest.js <players.json> [...]: CLAUDE.md's backtest. Checks the winners of main's archive games played after
// last-full.json's generatedAt (copied into after-cut/ by refresh-after-cut.sh) against a rescore's output
// (node build/pipeline/rescore.js <out.json>). A game counts when every driver has that mode's OVR; right = higher
// average Mode OVR won. Also log loss at the best scale.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'after-cut');
const T = Date.parse(JSON.parse(fs.readFileSync(path.join(__dirname, '../../build/pipeline/last-full.json'), 'utf8').replace(/^\uFEFF/, '')).generatedAt);
const G = []; for (const f of fs.readdirSync(dir)) for (const g of JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8').replace(/^﻿/, ''))) if (g.at > T && (g.r === 'win' || g.r === 'loss')) G.push(g);
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length; const sig = (z) => 1 / (1 + Math.exp(-z));
for (const file of process.argv.slice(2)) {
  const J = JSON.parse(fs.readFileSync(file)); const L = Array.isArray(J) ? J : J.players;
  const P = new Map(L.map((p) => [p.player.toLowerCase(), p]));
  const out = {}; const all = [];
  for (const g of G) {
    const k = 'm' + String(g.m)[0] + '_'; const sk = (s) => s.map((x) => P.get(String(x).toLowerCase())?.[k + 'skill']);
    const a = sk(g.a), b = sk(g.b); if ([...a, ...b].some((v) => !Number.isFinite(v))) continue;
    const d = mean(a) - mean(b); const y = g.r === 'win' ? 1 : 0; all.push([d, y]);
    const o = out[g.m] ??= { n: 0, right: 0, tie: 0 }; o.n++; if (!d) o.tie++; else if ((d > 0) === (y === 1)) o.right++;
  }
  let best = 1e9; for (let s = 2; s <= 30; s += 0.5) { let ll = 0; for (const [d, y] of all) { const p = sig(d / s); ll -= Math.log(y ? p : 1 - p); } best = Math.min(best, ll / all.length); }
  const tot = Object.values(out).reduce((t, o) => ({ n: t.n + o.n, right: t.right + o.right, tie: t.tie + o.tie }), { n: 0, right: 0, tie: 0 });
  console.log(path.basename(file).padEnd(14), 'right', tot.right + '/' + tot.n, '(' + tot.tie + ' ties)', 'loss', best.toFixed(4), '|', Object.entries(out).map(([m, o]) => m + ' ' + o.right + '/' + o.n).join(' '));
}
