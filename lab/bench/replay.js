// replay.js: known-value lineup replay for the defense test (council test 6, after model 15's check).
//   node lab/bench/replay.js [days=7] [seeds=3]
// Real lineups from the last <days> of ranked feed games before last-full.json's generatedAt. The truth is each driver's
// scoring and defense from a joint fit of the real points; side points are then simulated from the truth plus noise of
// the real fit's spread, and each method recovers defense from the simulated points:
//   joint      David's joint fit (scoringModel), with the clip pass
//   oppw2      the same fit with rows weighted x2 per spread of the scorers' strength (Tommy's dw 2, capped x4 and x1/4)
//   heldDown   Tommy-style: points held under the scorers' usual average, weighted the same way, split over the defenders
// Reported: correlation with the true defense and error after a linear fit, for drivers with 20+ defending rows.
// Caveat: the simulated world is the joint model's own, which favours the joint fit; points per side on real games
// (eval.js) is the fairer check. Blocks can't be simulated (they don't enter the points), so they aren't in this test.
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.join(__dirname, '../..'), rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
const days = Number(process.argv[2] || 7), seeds = Number(process.argv[3] || 3);
const load = (patch) => { let src = fs.readFileSync(path.join(R, 'build/pipeline/ovr.js'), 'utf8'); for (const [a, b] of patch || []) src = src.replace(a, b);
  const module = { exports: {} }; vm.runInNewContext(src, { module, globalThis: {}, Math, Number, Date, Map, Set, Array, Object, String, JSON, isFinite }); return module.exports; };
const O = load();
const E = require(path.join(R, 'build/pipeline/earlier.js')).earlierSeasons(path.join(R, 'build')), cn = E.currentName;
const T0 = Date.parse(rd(path.join(R, 'build/pipeline/last-full.json')).generatedAt);
const feed = []; for (const f of fs.readdirSync(path.join(R, 'build/feed')).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) for (const m of rd(path.join(R, 'build/feed', f))) if (m.at < T0 && m.at >= T0 - days * 864e5) feed.push({ ...m, d: (m.d || []).map((x) => [cn(x[0]), ...x.slice(1)]) });
const LIKELY = O.likelyRanked(feed);
const games = feed.filter((m) => m.k === 'ranked' || LIKELY.has(m.id)).map((m) => O.feedGame(m)).filter(Boolean);
let seed = 12345; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const yhat = (m, r) => r.off.length * m.mu + r.off.reduce((s, [d, t]) => s + (m.offense.get(d) ?? 0) + (t ? m.robot.get(t) ?? 0 : 0), 0) - (r.defScale ?? 1) * r.def.reduce((s, d) => s + (m.defense.get(d) ?? 0), 0);
const clipFit = (rows) => { const m = O.scoringModel(rows); let sq = 0, sw = 0; const p = rows.map((r) => { const h = yhat(m, r); sq += r.w * (r.y - h) ** 2; sw += r.w; return h; });
  const lim = 2 * Math.sqrt(sq / sw); return { m: O.scoringModel(rows.map((r, i) => ({ ...r, y: Math.min(p[i] + lim, Math.max(p[i] - lim, r.y)) }))), p }; };
const oppWeights = (rows, m) => { const s = rows.map((r) => r.off.reduce((t, [d]) => t + (m.offense.get(d) ?? 0), 0) / r.off.length), mu = s.reduce((a, b) => a + b, 0) / s.length, sd = Math.sqrt(s.reduce((a, b) => a + (b - mu) ** 2, 0) / s.length) || 1;
  return s.map((v) => Math.min(4, Math.max(0.25, Math.pow(2, (v - mu) / sd)))); };
function stats(est, truth, cnt) { const ids = [...truth.keys()].filter((d) => (cnt.get(d) || 0) >= 20 && Number.isFinite(est.get(d))); const x = ids.map((d) => est.get(d)), y = ids.map((d) => truth.get(d));
  const mx = x.reduce((a, b) => a + b, 0) / x.length, my = y.reduce((a, b) => a + b, 0) / y.length; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  const b = sxy / sxx, rmse = Math.sqrt(y.reduce((s, v, i) => s + (v - (my + b * (x[i] - mx))) ** 2, 0) / y.length); return { n: ids.length, r: sxy / Math.sqrt(sxx * syy), rmse, sdTrue: Math.sqrt(syy / y.length) }; }
const out = {};
for (const mode of ['1v1', '2v2', '3v3']) {
  const rows = O.scoreRows(games.filter((g) => g.mode === mode), mode, () => 1, null); if (!rows.length) continue;
  const truth = clipFit(rows).m; let sq = 0; for (const r of rows) sq += (r.y - yhat(truth, r)) ** 2; const sigma = Math.sqrt(sq / rows.length);
  const cnt = new Map(); for (const r of rows) for (const d of r.def) cnt.set(d, (cnt.get(d) || 0) + 1);
  const res = { joint: [], oppw2: [], heldDown: [] };
  for (let s = 0; s < seeds; s++) {
    const sim = rows.map((r) => ({ ...r, y: yhat(truth, r) + sigma * gauss() }));
    const j = clipFit(sim); res.joint.push(stats(j.m.defense, truth.defense, cnt));
    const w = oppWeights(sim, j.m); const ow = O.scoringModel(sim.map((r, i) => ({ ...r, w: r.w * w[i], y: Math.min(j.p[i] + 2 * sigma, Math.max(j.p[i] - 2 * sigma, r.y)) })));
    res.oppw2.push(stats(ow.defense, truth.defense, cnt));
    // held down: scorers' usual = their average points per row (robots ignored, as in a plain average)
    const avg = new Map(), n = new Map(); for (const r of sim) for (const [d] of r.off) { avg.set(d, (avg.get(d) || 0) + r.y / r.off.length); n.set(d, (n.get(d) || 0) + 1); }
    const usual = (d) => avg.get(d) / n.get(d); const hs = new Map(), hw = new Map();
    sim.forEach((r, i) => { const e = r.off.reduce((t, [d]) => t + usual(d), 0); for (const d of r.def) { hs.set(d, (hs.get(d) || 0) + w[i] * (e - r.y) * (r.defScale ?? 1)); hw.set(d, (hw.get(d) || 0) + w[i]); } });
    res.heldDown.push(stats(new Map([...hs].map(([d, v]) => [d, v / hw.get(d)])), truth.defense, cnt));
  }
  const avgOf = (a, k) => a.reduce((s, x) => s + x[k], 0) / a.length;
  out[mode] = Object.fromEntries(Object.entries(res).map(([k, a]) => [k, { n: a[0].n, r: +avgOf(a, 'r').toFixed(3), rmse: +avgOf(a, 'rmse').toFixed(2), sdTrue: +avgOf(a, 'sdTrue').toFixed(2) }]));
  out[mode].rows = rows.length; out[mode].sigma = +sigma.toFixed(1);
  console.log(mode, JSON.stringify(out[mode]));
}
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out));
