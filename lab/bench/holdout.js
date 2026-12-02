// Next-day holdout: score the model at several cuts (days before last-full.json's generatedAt) with only the games
// before each cut, then predict the next 24 hours of ranked games. Writes per-game records for summarize.js, plus
// agreement with the eye-test list (list.json) at the cut. Usually run through run-holdout.sh.
//   node holdout.js <repo> <archive dir> <feed dirs, comma-separated> <out.json> <variants.json> [part/parts]
// variants.json: [{ "name": "base", "consts": {} }, { "name": "x", "consts": { "CLIP": "3" } }, { "name": "y", "file": "path/to/ovr.js" }]
// consts replace `const NAME = ...;` lines in build/pipeline/ovr.js; file loads another ovr.js instead.
// CUTS=10,9 picks the cuts (days back). TRAIN_INFER=1 / TEST_INFER=1 also use unmarked feed matches judged ranked.
const fs = require('fs'), vm = require('vm'), path = require('path');
const [repo, archDir, feedDir, outFile, varFile, varName] = process.argv.slice(2);
const S = __dirname;
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
const base = fs.readFileSync(path.join(repo, 'build/pipeline/ovr.js'), 'utf8');
const load = (consts, file) => { let src = file ? fs.readFileSync(file, 'utf8') : base;
  for (const [k, v] of Object.entries(consts || {})) { const re = new RegExp('const ' + k + ' = [^;]+;'); if (!re.test(src)) throw new Error('no ' + k); src = src.replace(re, 'const ' + k + ' = ' + v + ';'); }
  const module = { exports: {} };
  vm.runInNewContext(src, { module, globalThis: {}, Math, Number, Date, Map, Set, Array, Object, String, JSON, isFinite });
  return module.exports; };
const E = require(path.join(repo, 'build/pipeline/earlier.js')).earlierSeasons(path.join(repo, 'build'));
const cn = E.currentName;
const lastFull = rd(path.join(repo, 'build/pipeline/last-full.json'));
const T0 = Date.parse(lastFull.generatedAt);
const O = load({});
const archived = [];
for (const f of fs.readdirSync(archDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) for (const r of rd(path.join(archDir, f))) {
  const g = O.archiveGame({ ...r, a: r.a.map(cn), b: r.b.map(cn) }); if (g) archived.push(g); }
const feed = [];
for (const fd of feedDir.split(',')) for (const f of fs.readdirSync(fd).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) for (const m of rd(path.join(fd, f))) feed.push({ ...m, d: (m.d || []).map((x) => [cn(x[0]), ...x.slice(1)]) });
const LIKELY = O.likelyRanked(feed);
function gamesBefore(OVR, T) {
  const by = new Map();
  for (const g of (lastFull.games || [])) if (g.at < T) { const h = JSON.parse(JSON.stringify(g)); if (process.env.RENAME !== '0') { h.A = h.A.map(cn); h.B = h.B.map(cn); for (const k of ['playerPoints','playerBlocks','playerFed','robots']) if (Array.isArray(h[k])) h[k] = h[k].map((x) => [cn(x[0]), ...x.slice(1)]); } by.set(g.id, h); }
  for (const g of archived) if (g.at < T) { const h = by.get(g.id); if (!h) by.set(g.id, { ...g, robots: g.robots.slice() }); else if (OVR.fillScore) OVR.fillScore(h, g); }
  for (const f of feed) { if (!(f.at < T)) continue; const h = by.get(f.id); if (h) OVR.attachFeedStats(h, f); else if (f.k === 'ranked' || (process.env.TRAIN_INFER && LIKELY.has(f.id))) { const g = OVR.feedGame(f); if (g) by.set(g.id, g); } }
  return [...by.values()];
}
const testsIn = (T, U) => { const by = new Map();
  for (const f of feed) if (f.at >= T && f.at < U && (f.k === 'ranked' || (process.env.TEST_INFER && LIKELY.has(f.id)))) { const g = O.feedGame(f); if (g) by.set(g.id, g); }
  for (const g of archived) if (g.at >= T && g.at < U && !by.has(g.id)) by.set(g.id, g);
  return [...by.values()].filter((g) => g.y === 0 || g.y === 1); };
const [part, parts] = (varName || '0/1').split('/').map(Number);
const variants = rd(varFile).filter((_, i) => i % parts === part);
const stats = rd(path.join(S, 'list.json'));
// list and pool under current names (Homeless_Gamer is now DonBongo)
const listed = new Map(stats.list.map((n, i) => [cn(n).toLowerCase(), i]));
const pool = new Set(stats.drivers.filter((d) => d.career >= 100).map((d) => cn(d.name).toLowerCase()));
const results = [];
for (const v of variants) { const OVR = load(v.consts, v.file);
const DAY = 864e5;
const cuts = (process.env.CUTS || '6,5,4,3,2,1').split(',').map(Number).map((k) => T0 - k * DAY);
const recs = [];
for (const T of cuts) {
  const t = Date.now();
  const games = gamesBefore(OVR, T);
  const players = JSON.parse(JSON.stringify(lastFull.players)).filter((p) => !p.carried);
  players.push(...OVR.carriedDrivers(players, E.players));
  OVR.applyRanked(players, games, T);
  const by = new Map(players.map((p) => [p.player.toLowerCase(), p]));
  // teammate concentration per mode: share of a driver's team games (before T, last 150) with their most frequent teammate
  const conc = new Map();
  for (const m of ['2', '3']) { const cnt = new Map();
    for (const g of games) if (String(g.mode)[0] === m) for (const side of [g.A, g.B]) for (const n of side) { const k = n.toLowerCase(); if (!cnt.has(k)) cnt.set(k, { n: 0, w: new Map() }); const c = cnt.get(k); c.n++; for (const o of side) if (o !== n) c.w.set(o.toLowerCase(), (c.w.get(o.toLowerCase()) || 0) + 1); }
    for (const [k, c] of cnt) conc.set(m + k, c.n ? Math.max(0, ...c.w.values()) / c.n : 0); }
  const feat = (n, m) => { const p = by.get(n.toLowerCase()); if (!p) return null; const k = 'm' + m + '_';
    const modes = [1, 2, 3].filter((i) => p['m' + i + '_skill'] != null).length;
    return { n: n.toLowerCase(), skill: p[k + 'skill'], start: p[k + 'startingOvr'], pts: p[k + 'pointsScore'], inact: p[k + 'inactiveScore'], adj: p[k + 'resultAdjustment'],
      win: p[k + 'winOvr'], games: p[k + 'resultGames'], season: p[k + 'games'] || 0, ranked: p.rankedOverall, modes, region: p.region, conc: conc.get(m + n.toLowerCase()) ?? 0,
      robot: p[k + 'robotBaseline'], opp: p[k + 'oppExp'], career: p.careerGames, at: p[k + 'gamesAt'] }; };
  const tests = testsIn(T, T + DAY);
  for (const g of tests) { const m = String(g.mode)[0];
    const A = g.A.map((n) => feat(n, m)), B = g.B.map((n) => feat(n, m));
    if (A.some((x) => !x || x.skill == null) || B.some((x) => !x || x.skill == null)) continue;
    recs.push({ cut: T, at: g.at, mode: m, y: g.y, A, B, robotsA: (g.robots || []).slice(0, A.length), robotsB: (g.robots || []).slice(A.length) }); }
  console.error('cut', new Date(T).toISOString(), 'games', games.length, 'tests', tests.length, 'kept', recs.length, ((Date.now() - t) / 1000).toFixed(0) + 's');
}
// list agreement at T0
const players = JSON.parse(JSON.stringify(lastFull.players)).filter((p) => !p.carried);
players.push(...OVR.carriedDrivers(players, E.players));
OVR.applyRanked(players, gamesBefore(OVR, T0), T0);
const by = new Map(players.map((p) => [p.player.toLowerCase(), p]));
const val = (n) => by.get(n)?.rankedOverall;
const L = [...listed.keys()].filter((n) => pool.has(n) && Number.isFinite(val(n)));
let c = 0, t = 0; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [x, y] = listed.get(L[i]) < listed.get(L[j]) ? [L[i], L[j]] : [L[j], L[i]]; t++; c += val(x) > val(y) ? 1 : val(x) === val(y) ? 0.5 : 0; }
const ranked = [...pool].filter((n) => Number.isFinite(val(n))).sort((x, y) => val(y) - val(x));
const top = ranked.slice(0, 15).map((n) => n + ' ' + val(n));
results.push({ name: v.name, pairs: c / t, top27: ranked.slice(0, 27).filter((n) => listed.has(n)).length, recs, top,
  places: Object.fromEntries(['bosscamp','einsteiner3','burgers','david','chromey1714','caseworth_1833','jorge','donbongo','nv_','dani','mathew1899','aszura','eback09005','kaiju_jones','matt','eatrocks31'].map((n) => [n, ranked.indexOf(n) + 1])) });
console.error(v.name, 'done');
}
fs.writeFileSync(outFile, JSON.stringify(results));
