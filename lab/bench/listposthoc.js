// listposthoc.js <records with poolFeat (POOLFEAT=1 run)> <out.json>: boards for the post-hoc arms of eval.js at the
// backtest cut, so listcheck.js can check them against the eye-test list. Each arm adds the same term as in eval.js to
// every mode's own OVR, then Ranked OVR is rebuilt with ovr.js (rankedOverall). "posthoc-none" rebuilds the base as is.
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.join(__dirname, '../..');
const OVR = (() => { const module = { exports: {} }; vm.runInNewContext(fs.readFileSync(path.join(R, 'build/pipeline/ovr.js'), 'utf8'), { module, globalThis: {}, Math, Number, Date, Map, Set, Array, Object, String, JSON, isFinite }); return module.exports; })();
const [inFile, outFile] = process.argv.slice(2);
const base = JSON.parse(fs.readFileSync(inFile)).find((v) => v.poolFeat); if (!base) throw new Error('no poolFeat (run with POOLFEAT=1 CUTS=0)');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// FRSim ratings known at the backtest cut (main's snapshot of Dec 1), share of the way from #100 to #1 per mode
const RJ = JSON.parse(fs.readFileSync(path.join(__dirname, 'ratings/2026-12-01.json')));
const RS = [0, 1, 2].map((i) => Object.values(RJ.ratings).map((r) => r[i]).filter(Number.isFinite).sort((a, b) => b - a));
const grn = (m, x) => { const s = RS[Number(m) - 1]; if (!Number.isFinite(x.rating)) return 0; const r1 = s[0], r100 = s[Math.min(99, s.length - 1)]; return r1 > r100 ? clamp((x.rating - r100) / (r1 - r100), 0, 1) : 0; };
const wr = (x) => ((x.w50 + 2.5) / (x.w50 + x.l50 + 5) - 0.5) * 10, t30 = (x) => clamp(2 * x.s30 / (x.n30 + 10), -1, 1), gp = (x) => Math.min(1, x.s2 / 200);
const oa = (x) => clamp(2 * (x.oaR || 0) / ((x.oaN || 0) + 10), -1, 1);
const E0 = require(path.join(R, 'build/pipeline/earlier.js')).earlierSeasons(path.join(R, 'build'));
const T0 = Date.parse(JSON.parse(fs.readFileSync(path.join(R, 'build/pipeline/last-full.json'), 'utf8').replace(/^\uFEFF/, '')).generatedAt);
const TT = new Map(); for (const e of require('./titles.json').events) if (Date.parse(e.date) + 864e5 <= T0) for (const n of e.champ) { const k = E0.currentName(n).toLowerCase(); TT.set(k, (TT.get(k) || 0) + 1); }
const ARMS = [['posthoc-none', () => 0],
  ...[1, 2, 4].map((v) => ['titles ' + v, (x) => v * Math.min(2, TT.get(x.n) || 0)]),
  ...[0.5, 1, 2].map((v) => ['winrate ' + v, (x) => v * wr(x)]),
  ...[2, 5, 10].map((v) => ['top30 ' + v, (x) => v * t30(x)]),
  ...[2, 5, 10].map((v) => ['gamesplayed ' + v, (x) => v * gp(x)]),
  ...[2, 5, 10].map((v) => ['oppmate ' + v, (x) => v * oa(x)]),
  ['results batch 0.5/5/2', (x) => 0.5 * wr(x) + 5 * t30(x) + 2 * gp(x)],
  ...[5, 10, 20].map((v) => ['rating +' + v, (x, m) => v * grn(m, x)])];
const out = ARMS.map(([name, term]) => { const val = new Map();
  for (const d of base.poolFeat) { const q = {}; for (const [, k] of OVR.MODES) { const m = k[1], x = d.m[m]; q[k + 'ownSkill'] = Number.isFinite(x.own) ? x.own + term({ ...x, n: d.n }, m) : null; q[k + 'resultGames'] = x.games; }
    const v = OVR.rankedOverall(q); if (Number.isFinite(v)) val.set(d.n, v); }
  return { name, board: [...val].sort((a, b) => b[1] - a[1]) }; });
fs.writeFileSync(outFile, JSON.stringify(out)); console.error(out.length, 'boards');
