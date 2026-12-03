// eval.js: the council's fair comparison of OVR model arms (lab/bench/council-2026-12-02.md, fairness rules).
//   node lab/bench/eval.js <records.json> [more.json ...]      (run-holdout.sh output; BASE=base names the base variant)
// - Fixed test set: games where the base variant rates every driver; every arm is scored on those same games. A driver an
//   arm can't rate counts as 75. AFK games stay in.
// - Day split: cuts 10, 8, 6, 4, 2 days back (Nov 21, 23, 25, 27, 29) tune; 9, 7, 5, 3, 1 (Nov 22 ... 30) check. Cut 0 is
//   the backtest (main's games after last-full.json's generatedAt).
// - Each arm gets its own logistic slope (1v1 and team modes apart), fitted on tune days only, so a scale can't win.
// - An arm with settings picks one on tune days only. Then the check half: paired per-game log-loss difference against
//   the base, a 95% interval from resampling whole check days, and McNemar on the games where the picks differ.
// - Pass: check gain of 0.002 or more, interval below 0, backtest loss no worse than 2 standard errors.
// Post-hoc arms (built here from the base variant's leak-free inputs) add a term to each driver's Mode OVR; in-model arms
// are other variants in the files. ONLY=name,name limits the arms.
const fs = require('fs'), path = require('path');
const DAY = 864e5, S2START = Date.parse('2026-11-28T21:37:34.939Z');
const T0 = Date.parse(JSON.parse(fs.readFileSync(path.join(__dirname, '../../build/pipeline/last-full.json'), 'utf8').replace(/^﻿/, '')).generatedAt);
const sig = (z) => 1 / (1 + Math.exp(-z)), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const variants = new Map(); for (const f of process.argv.slice(2)) for (const v of JSON.parse(fs.readFileSync(f))) variants.set(v.name, v);
const baseName = process.env.BASE || 'base', base = variants.get(baseName); if (!base) throw new Error('no base variant ' + baseName);
const key = (r) => r.id + '|' + r.cut, dayOf = (r) => Math.round((T0 - r.cut) / DAY);
const rated = (r) => (r.y === 0 || r.y === 1) && [...r.A, ...r.B].every((x) => x && x.skill != null);
// KMAX=3 keeps cuts 3 days back and newer (Tommy's Season 2 cuts); RATEDBY=name keeps games that variant rates in full too
const KMAX = process.env.KMAX != null ? Number(process.env.KMAX) : Infinity, RB = process.env.RATEDBY ? new Map(variants.get(process.env.RATEDBY).recs.map((r) => [key(r), r])) : null;
const G = base.recs.filter((r) => rated(r) && dayOf(r) <= KMAX && (!RB || (RB.has(key(r)) && rated(RB.get(key(r)))))); for (const g of G) { g.k = dayOf(g); g.part = g.k === 0 ? 'bt' : g.k % 2 === 0 ? 'tune' : 'check'; g.grp = g.mode === '1' ? '1' : '23'; }
// slices (from the base inputs, known at the cut)
for (const g of G) { const all = [...g.A, ...g.B];
  g.s2 = g.at >= S2START; g.top50 = all.every((x) => x.rk != null && x.rk <= 50); g.top30 = all.some((x) => x.rk != null && x.rk <= 30); g.thin = all.some((x) => (x.games || 0) < 20);
  g.ret = all.some((x) => x.lastAt == null || g.cut - x.lastAt >= 4 * DAY); g.afkGame = !!g.afk; }
// FRSim ratings at the cut (main's snapshots): per cut and mode, sorted, for Tommy's in-game rank share and a fill value
const RS = new Map(); for (const f of fs.readdirSync(path.join(__dirname, 'ratings'))) { const j = JSON.parse(fs.readFileSync(path.join(__dirname, 'ratings', f)));
  const T = Date.parse(f.slice(0, 10) + 'T22:20:40.577Z'), cut = G.find((g) => Math.abs(g.cut - T) < 6e4)?.cut ?? T;
  RS.set(cut, [0, 1, 2].map((i) => Object.values(j.ratings).map((r) => r[i]).filter(Number.isFinite).sort((a, b) => b - a))); }
const grn = (g, x) => { const s = RS.get(g.cut)?.[Number(g.mode) - 1]; if (!s || !Number.isFinite(x.rating)) return 0; const r1 = s[0], r100 = s[Math.min(99, s.length - 1)]; return r1 > r100 ? clamp((x.rating - r100) / (r1 - r100), 0, 1) : 0; };
const rfill = (g) => { const s = RS.get(g.cut)?.[Number(g.mode) - 1]; return s ? s[Math.floor(0.75 * (s.length - 1))] : 1000; };
const hasR = (g) => RS.has(g.cut);
// rating -> Mode OVR map at each cut and mode (drivers with 50+ mode games), for the few-game anchor
const RMAP = new Map(); for (const g of G) if (hasR(g)) for (const x of [...g.A, ...g.B]) if (Number.isFinite(x.rating) && x.games >= 50) { const k = g.cut + '|' + g.mode; if (!RMAP.has(k)) RMAP.set(k, new Map()); RMAP.get(k).set(x.n, [x.rating, x.skill]); }
for (const [k, m] of RMAP) { const p = [...m.values()], mx = mean(p.map((v) => v[0])), my = mean(p.map((v) => v[1])); const b = p.reduce((s, v) => s + (v[0] - mx) * (v[1] - my), 0) / p.reduce((s, v) => s + (v[0] - mx) ** 2, 0); RMAP.set(k, (r) => my + b * (r - mx)); }
const rmap = (g, r) => RMAP.get(g.cut + '|' + g.mode)?.(r);
// fit the slope(s) on tune games of a scope: z = a*d (+ c*dr)
function fit(rows) { let a = 0.1, c = 0; const two = rows.some((r) => r.dr != null);
  for (let it = 0; it < 50; it++) { let ga = 0, gc = 0, haa = 0, hac = 0, hcc = 0;
    for (const r of rows) { const dr = r.dr ?? 0, p = sig(a * r.d + c * dr), e = r.y - p, w = p * (1 - p); ga += e * r.d; gc += e * dr; haa += w * r.d * r.d; hac += w * r.d * dr; hcc += w * dr * dr; }
    if (!two) { a += ga / (haa || 1); continue; } const det = haa * hcc - hac * hac || 1; a += (hcc * ga - hac * gc) / det; c += (haa * gc - hac * ga) / det; }
  return [a, c]; }
// score an arm: val(x, g) per driver, optional dr(g) rating covariate; scope(g) limits games
function score(val, dr, scope) { const rows = G.filter(scope).map((g) => ({ g, y: g.y, d: mean(g.A.map((x) => val(x, g))) - mean(g.B.map((x) => val(x, g))), dr: dr ? dr(g) : null }));
  const ab = {}; for (const grp of ['1', '23']) ab[grp] = fit(rows.filter((r) => r.g.grp === grp && r.g.part === 'tune'));
  for (const r of rows) { const [a, c] = ab[r.g.grp]; r.p = sig(a * r.d + c * (r.dr ?? 0)); r.ll = -Math.log(r.y ? r.p : 1 - r.p); r.right = r.d === 0 ? 0.5 : (r.d > 0) === (r.y === 1) ? 1 : 0; }
  return new Map(rows.map((r) => [key(r.g), r])); }
const llOf = (S, f) => { const v = [...S.values()].filter((r) => f(r.g)); return v.length ? mean(v.map((r) => r.ll)) : NaN; };
function compare(A, B, f) { const games = [...A.values()].filter((r) => f(r.g) && B.has(key(r.g))); if (!games.length) return null;
  const diffs = games.map((r) => [r.g.k, r.ll - B.get(key(r.g)).ll]), days = [...new Set(diffs.map((d) => d[0]))], by = new Map(days.map((k) => [k, []]));
  for (const [k, v] of diffs) by.get(k).push(v); const mdiff = mean(diffs.map((d) => d[1]));
  let lo = NaN, hi = NaN; if (days.length > 1) { const bs = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 4000; i++) { let s = 0, n = 0; for (let j = 0; j < days.length; j++) { const v = by.get(days[Math.floor(rnd() * days.length)]); s += v.reduce((a, b) => a + b, 0); n += v.length; } bs.push(s / n); }
    bs.sort((a, b) => a - b); lo = bs[100]; hi = bs[3899]; }
  const se = Math.sqrt(diffs.reduce((s, d) => s + (d[1] - mdiff) ** 2, 0) / diffs.length / diffs.length);
  // one day only (the rating arms' check half): games resampled instead, i.e. +-1.96 standard errors, marked 'g'
  const oneDay = days.length < 2; if (oneDay) { lo = mdiff - 1.96 * se; hi = mdiff + 1.96 * se; }
  let b = 0, c = 0; for (const r of games) { const o = B.get(key(r.g)); if (r.right === 1 && o.right === 0) b++; if (r.right === 0 && o.right === 1) c++; }
  const chi = b + c ? (Math.abs(b - c) - 1) ** 2 / (b + c) : 0;
  return { n: games.length, d: mdiff, lo, hi, se, oneDay, b, c, chi, rA: mean(games.map((r) => r.right)), rB: mean(games.map((r) => B.get(key(r.g)).right)) }; }
// arms: [name, settings [[label, val, dr]], scope, note]
const sk = (x) => x.skill, prR = (g) => mean(g.A.map((x) => x.rating ?? rfill(g))) - mean(g.B.map((x) => x.rating ?? rfill(g)));
const all = () => true, team = (x, g) => g.mode !== '1';
const blkZ = new Map(); for (const g of G) if (g.mode !== '1') for (const x of [...g.A, ...g.B]) if (Number.isFinite(x.blk)) { const k = g.cut + '|' + g.mode; if (!blkZ.has(k)) blkZ.set(k, new Map()); blkZ.get(k).set(x.n, x.blk); }
for (const [k, m] of blkZ) { const v = [...m.values()], mu = mean(v), sd = Math.sqrt(mean(v.map((b) => (b - mu) ** 2))) || 1; blkZ.set(k, new Map([...m].map(([n, b]) => [n, 75 + 10 * (b - mu) / sd]))); }
const idle = (x, g) => (x.lastAt == null ? 0 : (g.cut - x.lastAt) / DAY), esc = (f) => (x, g) => { const k = Math.floor(idle(x, g)) - f; return k > 0 ? Math.min(30, k * (k + 1) / 2) : 0; };
const wr = (x) => ((x.w50 + 2.5) / (x.w50 + x.l50 + 5) - 0.5) * 10, t30 = (x) => clamp(2 * x.s30 / (x.n30 + 10), -1, 1), gp = (x) => Math.min(1, x.s2 / 200);
const oa = (x) => clamp(2 * (x.oaR || 0) / ((x.oaN || 0) + 10), -1, 1);
// tournament titles won before the cut (whole day before it), current names
const E0 = require(path.join(__dirname, '../../build/pipeline/earlier.js')).earlierSeasons(path.join(__dirname, '../../build'));
const TEV = require('./titles.json').events.map((e) => ({ end: Date.parse(e.date) + DAY, champ: e.champ.map((n) => E0.currentName(n).toLowerCase()) }));
const titles = (x, g) => TEV.filter((e) => e.end <= g.cut && e.champ.includes(x.n)).length;
const vsk = (name) => (x, g) => { const o = IDX.get(name)?.get(key(g)); const y = o && [...o.A, ...o.B].find((z) => z.n === x.n); return y?.skill ?? 75; };
const ARMS = [
  ['rating: base + rating in predictor', [['', sk, prR]], hasR, 'reference for the rating arms (predictP refit)'],
  ['rating: capped bonus', [5, 10, 20].map((v) => ['+' + v, (x, g) => x.skill + v * grn(g, x), prR]), hasR, 'Tommy: up to +v by share of the top-100 board'],
  ['rating: few-game anchor', [5, 10, 20].map((v) => ['f' + v, (x, g) => { const m = Number.isFinite(x.rating) ? rmap(g, x.rating) : null; return m == null ? x.skill : x.skill + v / ((x.games || 0) + v) * (m - x.skill); }, prR]), hasR, 'pull toward the rating level, fading v/(games+v)'],
  ['win rate bonus', [0.5, 1, 2].map((v) => ['' + v, (x) => x.skill + v * wr(x)]), all, 'v OVR per 10% above 50% (last 50 mode games, smoothed)'],
  ['top-30 results', [2, 5, 10].map((v) => ['' + v, (x) => x.skill + v * t30(x)]), all, 'up to +-v'],
  ['opponent/teammate reward', [2, 5, 10].map((v) => ['' + v, (x) => x.skill + v * oa(x)]), all, 'Tommy: won - expected vs the sides\' levels, lopsided games count less, up to +-v (on top of David)'],
  ['tournament titles', [1, 2, 4].map((v) => ['' + v, (x, g) => x.skill + v * Math.min(2, titles(x, g))]), all, 'Tommy\'s track record, titles part: +v per title won before the cut (up to 2)'],
  ['games-played credit', [2, 5, 10].map((v) => ['' + v, (x) => x.skill + v * gp(x)]), all, 'up to +v at 200 Season 2 games'],
  ['results batch', [[0.5, 5, 2], [1, 10, 5], [2, 10, 10]].map(([a, b, c]) => [a + '/' + b + '/' + c, (x) => x.skill + a * wr(x) + b * t30(x) + c * gp(x)]), all, 'win rate / top 30 / games played together'],
  ['blocks in team defense', [0.15, 0.3, 0.5].map((v) => [v * 100 + '%', (x, g) => { const b = g.mode !== '1' && blkZ.get(g.cut + '|' + g.mode)?.get(x.n); return b == null || b === false || x.inact == null ? x.skill : x.skill + 0.4 * v * (b - x.inact); }]), (g) => g.mode !== '1', 'post-hoc: v of team Inactive from blocks (approximation)'],
  ['escalating idle cost, on top', [3, 5, 7].map((f) => [f + ' free', (x, g) => x.skill - esc(f)(x, g)]), (g) => g.ret, 'returner games only'],
  ['escalating idle cost, instead', [3, 5, 7].map((f) => [f + ' free', (x, g) => x.skill - (x.age ?? 0) - esc(f)(x, g)]), (g) => g.ret, 'returner games only; age penalty off'],
];
if (variants.has('noresults')) ARMS.push(['results instead: Tommy\'s bonuses replace win strength + result adjustment', [[0.5, 10, 10], [0.5, 5, 5], [1, 10, 10]].map(([a, b, c]) => [a + '/' + b + '/' + c, (x, g) => vsk('noresults')(x, g) + a * wr(x) + b * oa(x) + c * t30(x)]), all, 'noresults variant + win rate / opp-teammate / top 30']);
for (const [name, v] of variants) if (name !== baseName) ARMS.push(['in-model: ' + name, [['', (x, g) => { const o = IDX.get(name).get(key(g)); const y = o && [...o.A, ...o.B].find((z) => z.n === x.n); return y?.skill ?? 75; }]], all, 'variant run']);
const IDX = new Map([...variants].map(([n, v]) => [n, new Map(v.recs.map((r) => [key(r), r]))]));
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const f3 = (v) => (v * 1000).toFixed(1).padStart(6), pct = (v) => (100 * v).toFixed(1);
const SL = [['1v1', (g) => g.grp === '1'], ['team', (g) => g.grp === '23'], ['S2', (g) => g.s2], ['top30', (g) => g.top30], ['top50', (g) => g.top50], ['<20g', (g) => g.thin], ['ret', (g) => g.ret], ['afk', (g) => g.afkGame]];
const cnt = (p) => G.filter(p).length;
console.log('fixed test set: tune', cnt((g) => g.part === 'tune'), 'check', cnt((g) => g.part === 'check'), 'backtest', cnt((g) => g.part === 'bt'), '| check slices:', SL.map(([n, f]) => n + ' ' + cnt((g) => g.part === 'check' && f(g))).join(', '));
console.log('base check: loss', llOf(score(sk, null, all), (g) => g.part === 'check').toFixed(4), '| all 10 days', llOf(score(sk, null, all), (g) => g.part !== 'bt').toFixed(4));
// Step 1 table: log loss and right % (slope fitted on tune days), all 10 days / check half / backtest, by slice
function summary(label, S) { const parts = [['10 days', (g) => g.part !== 'bt'], ['check', (g) => g.part === 'check'], ['backtest', (g) => g.part === 'bt']];
  const sl = [['all', all], ['1v1', (g) => g.grp === '1'], ['team', (g) => g.grp === '23'], ['top-30 driver', (g) => g.top30]];
  for (const [pn, pf] of parts) console.log('  ' + (label + ' ' + pn).padEnd(22), sl.map(([sn, sf]) => { const v = [...S.values()].filter((r) => pf(r.g) && sf(r.g)); return sn + ' ' + (v.length ? mean(v.map((r) => r.ll)).toFixed(4) + ' / ' + pct(mean(v.map((r) => r.right))) + '% (' + v.length + ')' : '-'); }).join(' | ')); }
console.log('\nstep 1 (log loss / right %, games):'); summary(baseName, score(sk, null, all));
for (const n of (process.env.SUMMARY || '').split(',').filter((n) => variants.has(n))) summary(n, score(vsk(n), null, all));
const out = [];
for (const [name, settings, scope, note] of ARMS) { if (only && !only.some((o) => name.includes(o))) continue;
  // rating arms are compared with the base plus the rating in the predictor (refit), so counting the rating twice can't fake a gain
  const B = score(sk, name.startsWith('rating:') && !name.includes('base +') ? prR : null, scope);
  const tried = settings.map(([label, val, dr]) => { const S = score(val, dr, scope); return { label, S, tune: llOf(S, (g) => g.part === 'tune') }; });
  const best = tried.reduce((a, b) => (b.tune < a.tune ? b : a));
  const ck = compare(best.S, B, (g) => g.part === 'check'), bt = compare(best.S, B, (g) => g.part === 'bt');
  const pass = ck && ck.d <= -0.002 && ck.hi < 0 && (!bt || bt.d < 2 * bt.se);
  // Inactive 90+ in 1v1 (check): expected vs actual wins for those drivers
  let ew = 0, aw = 0, ng = 0; for (const r of best.S.values()) if (r.g.part === 'check' && r.g.grp === '1') for (const [x, side] of [[r.g.A[0], 1], [r.g.B[0], 0]]) if (x.inact >= 90) { ew += side ? r.p : 1 - r.p; aw += side ? r.y : 1 - r.y; ng++; }
  const row = { name, note, pick: best.label, tune: tried.map((t) => t.label + ':' + t.tune.toFixed(4)).join(' '), ck, bt, pass, slices: Object.fromEntries(SL.map(([n, f]) => [n, compare(best.S, B, (g) => g.part === 'check' && f(g))])), elite: ng ? { n: ng, exp: ew, won: aw } : null };
  out.push(row);
  console.log('\n' + name + (best.label ? ' [' + best.label + ']' : '') + ' - ' + note + (pass ? '  PASS' : ''));
  console.log('  tune:', row.tune);
  if (ck) console.log('  check n', ck.n, 'dLoss x1000', f3(ck.d), 'CI' + (ck.oneDay ? '(games)' : '') + ' [' + f3(ck.lo).trim() + ', ' + f3(ck.hi).trim() + ']', 'right', pct(ck.rA), 'vs', pct(ck.rB), 'McNemar', ck.b + '/' + ck.c, 'chi2', ck.chi.toFixed(1));
  if (bt) console.log('  backtest n', bt.n, 'dLoss x1000', f3(bt.d), '(2se ' + f3(2 * bt.se).trim() + ')', 'right', pct(bt.rA), 'vs', pct(bt.rB));
  // supplementary, arms with one setting only (nothing picked on tune days): all 10 days, interval from 10 days
  if (settings.length === 1) { const a10 = compare(best.S, B, (g) => g.part !== 'bt'); row.all10 = a10; if (a10) console.log('  all 10 days (supplementary) n', a10.n, 'dLoss x1000', f3(a10.d), 'CI [' + f3(a10.lo).trim() + ', ' + f3(a10.hi).trim() + ']', 'right', pct(a10.rA), 'vs', pct(a10.rB)); }
  console.log('  slices dLoss x1000:', Object.entries(row.slices).filter(([, s]) => s).map(([n, s]) => n + ' ' + f3(s.d).trim() + ' (' + s.n + ')').join(', '));
  if (row.elite) console.log('  1v1 Inactive 90+ (check): won', row.elite.won, 'expected', row.elite.exp.toFixed(1), 'of', row.elite.n, '(' + pct(row.elite.won / row.elite.exp - 1) + '%)');
}
// Points per side (in-model arms): side points ~ a + b * own drivers' adjusted points + c * opposing drivers' stops, fitted
// per mode group on tune days, error (RMSE) on check days, for the arm's own fields and the base's
function ppsErr(rec, only) { const rows = []; for (const g of G) { const r = rec(g); if (!r || !Array.isArray(g.score) || g.score.length !== 2 || (only && !only(g))) continue;
    const s = (xs, f) => xs.reduce((t, x) => t + (x[f] ?? NaN), 0);
    for (const [own, opp, y] of [[r.A, r.B, g.score[0]], [r.B, r.A, g.score[1]]]) { const x1 = s(own, 'pAdj'), x2 = s(opp, 'stops'); if (Number.isFinite(x1) && Number.isFinite(x2) && Number.isFinite(y)) rows.push({ g, x1, x2, y }); } }
  let se = 0, n = 0; for (const grp of ['1', '2', '3']) { const T = rows.filter((r) => r.g.mode === grp && r.g.part === 'tune'), C = rows.filter((r) => r.g.mode === grp && r.g.part === 'check'); if (T.length < 10) continue;
    // least squares for [1, x1, x2]
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0]; for (const r of T) { const v = [1, r.x1, r.x2]; for (let i = 0; i < 3; i++) { b[i] += v[i] * r.y; for (let j = 0; j < 3; j++) A[i][j] += v[i] * v[j]; } }
    const det = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    const D = det(A), w = [0, 1, 2].map((k) => det(A.map((row, i) => row.map((v, j) => (j === k ? b[i] : v)))) / D);
    for (const r of C) { r.e2 = (r.y - (w[0] + w[1] * r.x1 + w[2] * r.x2)) ** 2; se += r.e2; n++; } }
  return n ? { rmse: Math.sqrt(se / n), n, rows: rows.filter((r) => r.e2 != null) } : null; }
// paired interval for an RMSE difference: resample whole check days (the same sides in both)
function ppsCI(e, b) { const by = new Map(); e.rows.forEach((r, i) => { const k = r.g.k; if (!by.has(k)) by.set(k, []); by.get(k).push([r.e2, b.rows[i].e2]); });
  const days = [...by.keys()]; let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), bs = [];
  for (let i = 0; i < 4000; i++) { let a = 0, c = 0, n = 0; for (let j = 0; j < days.length; j++) for (const [x, y] of by.get(days[Math.floor(rnd() * days.length)])) { a += x; c += y; n++; } bs.push(Math.sqrt(a / n) - Math.sqrt(c / n)); }
  bs.sort((x, y) => x - y); return [bs[100], bs[3899]]; }
const ppsBase = ppsErr((g) => g);
console.log('\npoints per side, check days (RMSE): base', ppsBase ? ppsBase.rmse.toFixed(2) + ' (' + ppsBase.n + ' sides)' : '-');
// each arm on the sides where both it and the base have every input (so a variant can't win by dropping hard sides)
const hasAll = (r) => r && [...r.A, ...r.B].every((x) => Number.isFinite(x.pAdj) && Number.isFinite(x.stops));
for (const [name] of variants) if (name !== baseName && (!only || only.some((o) => ('in-model: ' + name).includes(o)))) { const both = (g) => hasAll(g) && hasAll(IDX.get(name).get(key(g)));
  const e = ppsErr((g) => IDX.get(name).get(key(g)), both), b = ppsErr((g) => g, both); const row = out.find((r) => r.name === 'in-model: ' + name); if (row) row.pps = { ...e, base: b?.rmse };
  const ci = e && b && e.n === b.n ? ppsCI(e, b) : null; if (row && ci) row.pps.ci = ci;
  console.log('  ' + name.padEnd(16), e ? e.rmse.toFixed(2) + ' vs base ' + b.rmse.toFixed(2) + ' on the same ' + e.n + ' sides' + (ci ? ', diff ' + (e.rmse - b.rmse).toFixed(2) + ' CI [' + ci[0].toFixed(2) + ', ' + ci[1].toFixed(2) + ']' : '') : '-'); }
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out.map((r) => ({ ...r, pps: r.pps && { rmse: r.pps.rmse, n: r.pps.n, base: r.pps.base, ci: r.pps.ci } }))));
