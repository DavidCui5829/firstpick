// Next-day holdout: score the model at several cuts (days before last-full.json's generatedAt) with only the games
// before each cut, then predict the next 24 hours of ranked games. Writes per-game records for summarize.js, plus
// agreement with the eye-test list (list.json) at the cut. Usually run through run-holdout.sh.
//   node holdout.js <repo> <archive dir> <feed dirs, comma-separated> <out.json> <variants.json> [part/parts]
// variants.json: [{ "name": "base", "consts": {} }, { "name": "x", "consts": { "CLIP": "3" } }, { "name": "y", "file": "path/to/ovr.js" }]
// patch: [[old, new], ...] replaces text in ovr.js. LIST_ONLY=1 skips the cuts (list check only).
// env sets AFK / MIN_AT for that variant only: { "name": "afk80", "env": { "AFK": "80" } }.
// consts replace `const NAME = ...;` lines in build/pipeline/ovr.js; file loads another ovr.js instead.
// CUTS=10,9 picks the cuts (days back; 0 = the backtest cut, generatedAt, tested on after-cut/). TRAIN_INFER=1 / TEST_INFER=1
// also use unmarked feed matches judged ranked. AFK=100 drops training games where a side scored under 100 per driver.
// MIN_AT=<ms> drops training games before that time (S2 = Season 2 only). Every test game is kept, rated or not, with
// leak-free inputs as of the cut (ratings from main's snapshots in ratings/, win/loss and top-30 results over the last 50
// mode games, Season 2 games, last game time, blocks). eval.js picks the fixed test set and compares arms.
const fs = require('fs'), vm = require('vm'), path = require('path');
const [repo, archDir, feedDir, outFile, varFile, varName] = process.argv.slice(2);
const S = __dirname;
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
const base = fs.readFileSync(path.join(repo, 'build/pipeline/ovr.js'), 'utf8');
const load = (consts, file, patch) => { let src = file ? fs.readFileSync(file, 'utf8') : base;
  for (const [a, b] of patch || []) { if (!src.includes(a)) throw new Error('patch not found: ' + a.slice(0, 60)); src = src.replace(a, b); }
  for (const [k, v] of Object.entries(consts || {})) { const re = new RegExp('const ' + k + ' = [^;]+;'); if (!re.test(src)) throw new Error('no ' + k); src = src.replace(re, 'const ' + k + ' = ' + v + ';'); }
  const module = { exports: {} };
  vm.runInNewContext(src, { module, globalThis: {}, Math, Number, Date, Map, Set, Array, Object, String, JSON, isFinite });
  return module.exports; };
const E = require(path.join(repo, 'build/pipeline/earlier.js')).earlierSeasons(path.join(repo, 'build'));
const cn = E.currentName;
const lastFull = rd(path.join(repo, 'build/pipeline/last-full.json'));
// Model 39+: players found in the games with 100+ games in hand get a row too (only when the loaded ovr.js has it)
const seasonJ = rd(path.join(repo, 'build/season.json')), curSeason = seasonJ.seasons.find((s) => String(s.id) === String(seasonJ.current));
const SEASON_FROM = curSeason?.start ? Date.parse(curSeason.start + 'T00:00:00Z') : 0;
const addFound = (OVR, players, games) => { if (OVR.discoveredDrivers) players.push(...OVR.discoveredDrivers(players, games, SEASON_FROM, lastFull.excluded || [])); };
const T0 = Date.parse(lastFull.generatedAt);
const O = load({});
const archived = [];
for (const f of fs.readdirSync(archDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) for (const r of rd(path.join(archDir, f))) {
  const g = O.archiveGame({ ...r, a: r.a.map(cn), b: r.b.map(cn) }); if (g) archived.push(g); }
const loadFeed = (dirs) => { const out = [];
  for (const fd of dirs.split(',')) for (const f of fs.readdirSync(fd).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) for (const m of rd(path.join(fd, f))) out.push({ ...m, d: (m.d || []).map((x) => [cn(x[0]), ...x.slice(1)]) });
  return out; };
const feed = loadFeed(feedDir);
const LIKELY = O.likelyRanked(feed);
// TEST_FEED=<dirs> takes the test games from another feed than the training games, so two feeds can be compared on the
// same test set (Dec 2026: FRSim marked Nov 17-30 ranked or room; old guessed feed vs new marked feed, both tested on
// the marked games)
const testFeed = process.env.TEST_FEED ? loadFeed(process.env.TEST_FEED) : feed;
const TEST_LIKELY = process.env.TEST_FEED ? O.likelyRanked(testFeed) : LIKELY;
const S2START = Date.parse('2026-11-28T21:37:34.939Z');
const sideMin = (g) => Array.isArray(g.score) && g.score.length === 2 && g.score.every(Number.isFinite) ? Math.min(...g.score) / Number(String(g.mode)[0]) : null;
const trainKeep = (g) => { if (process.env.MIN_AT && !(g.at >= Number(process.env.MIN_AT === 'S2' ? S2START : process.env.MIN_AT))) return false;
  if (process.env.AFK) { const v = sideMin(g); if (v != null && v < Number(process.env.AFK)) return false; } return true; };
const ratingsAt = (T) => { const f = path.join(S, 'ratings', new Date(T).toISOString().slice(0, 10) + '.json'); if (!fs.existsSync(f)) return null;
  const j = rd(f); if (!(Date.parse(j.at) <= T + 1)) return null; const out = new Map(); for (const [n, r] of Object.entries(j.ratings)) out.set(cn(n).toLowerCase(), r); return out; };
const afterCut = () => { const d = path.join(S, 'after-cut'), out = []; for (const f of fs.readdirSync(d)) for (const r of rd(path.join(d, f))) if (r.at > T0) { const g = O.archiveGame({ ...r, a: r.a.map(cn), b: r.b.map(cn) }); if (g) out.push(g); } return out; };
function gamesBefore(OVR, T) {
  const by = new Map();
  for (const g of (lastFull.games || [])) if (g.at < T) { const h = JSON.parse(JSON.stringify(g)); if (process.env.RENAME !== '0') { h.A = h.A.map(cn); h.B = h.B.map(cn); for (const k of ['playerPoints','playerBlocks','playerFed','robots']) if (Array.isArray(h[k])) h[k] = h[k].map((x) => [cn(x[0]), ...x.slice(1)]); } by.set(g.id, h); }
  for (const g of archived) if (g.at < T) { const h = by.get(g.id); if (!h) by.set(g.id, { ...g, robots: g.robots.slice() }); else if (OVR.fillScore) OVR.fillScore(h, g); }
  for (const f of feed) { if (!(f.at < T)) continue; const h = by.get(f.id); if (h) OVR.attachFeedStats(h, f); else if (f.k === 'ranked' || (process.env.TRAIN_INFER && LIKELY.has(f.id))) { const g = OVR.feedGame(f); if (g) by.set(g.id, g); } }
  return [...by.values()].filter(trainKeep);
}
const testsIn = (T, U) => { const by = new Map();
  for (const f of testFeed) if (f.at >= T && f.at < U && (f.k === 'ranked' || (process.env.TEST_INFER && TEST_LIKELY.has(f.id)))) { const g = O.feedGame(f); if (g) by.set(g.id, g); }
  for (const g of archived) if (g.at >= T && g.at < U && !by.has(g.id)) by.set(g.id, g);
  return [...by.values()].filter((g) => g.y === 0 || g.y === 1); };
const [part, parts] = (varName || '0/1').split('/').map(Number);
const variants = rd(varFile).filter((_, i) => i % parts === part);
const stats = rd(path.join(S, 'list.json'));
// list and pool under current names (Homeless_Gamer is now DonBongo)
const listed = new Map(stats.list.map((n, i) => [cn(n).toLowerCase(), i]));
const pool = new Set(stats.drivers.filter((d) => d.career >= 100).map((d) => cn(d.name).toLowerCase()));
const results = [];
for (const v of variants) { const OVR = load(v.consts, v.file, v.patch); let poolFeat = null;
for (const k of ['AFK', 'MIN_AT']) { if (v.env && k in v.env) process.env[k] = v.env[k]; else if (v.env) delete process.env[k]; }
const DAY = 864e5;
const cuts = process.env.LIST_ONLY ? [] : (process.env.CUTS || '10,9,8,7,6,5,4,3,2,1').split(',').map(Number).map((k) => T0 - k * DAY);
const recs = [];
for (const T of cuts) {
  const t = Date.now();
  const games = gamesBefore(OVR, T);
  const players = JSON.parse(JSON.stringify(lastFull.players)).filter((p) => !p.carried && !p.discovered);
  players.push(...OVR.carriedDrivers(players, E.players));
  addFound(OVR, players, games);
  OVR.markUnder && OVR.markUnder(players, E.players); OVR.applyRanked(players, games, T);
  const by = new Map(players.map((p) => [p.player.toLowerCase(), p]));
  // teammate concentration per mode: share of a driver's team games (before T, last 150) with their most frequent teammate
  const conc = new Map();
  for (const m of ['2', '3']) { const cnt = new Map();
    for (const g of games) if (String(g.mode)[0] === m) for (const side of [g.A, g.B]) for (const n of side) { const k = n.toLowerCase(); if (!cnt.has(k)) cnt.set(k, { n: 0, w: new Map() }); const c = cnt.get(k); c.n++; for (const o of side) if (o !== n) c.w.set(o.toLowerCase(), (c.w.get(o.toLowerCase()) || 0) + 1); }
    for (const [k, c] of cnt) conc.set(m + k, c.n ? Math.max(0, ...c.w.values()) / c.n : 0); }
  // leak-free inputs from the games before T: last 50 per mode (newest first), last game, Season 2 games
  const hist = new Map(), lastAt = new Map(), s2 = new Map();
  for (const g of games) { const m = String(g.mode)[0]; const blk = new Map((g.playerBlocks || []).map(([n, b]) => [String(n).toLowerCase(), b]));
    for (const [side, other, won] of [[g.A, g.B, g.y], [g.B, g.A, 1 - g.y]]) for (const n of side) { const k = n.toLowerCase();
      if (!hist.has(m + k)) hist.set(m + k, []); hist.get(m + k).push({ at: g.at, won, with: side.filter((x) => x !== n).map((x) => x.toLowerCase()), vs: other.map((x) => x.toLowerCase()), blk: blk.get(k) });
      if (!(lastAt.get(k) >= g.at)) lastAt.set(k, g.at); if (g.at >= S2START) s2.set(k, (s2.get(k) || 0) + 1); } }
  for (const h of hist.values()) { h.sort((a, b) => b.at - a.at); h.length = Math.min(h.length, 50); }
  const RT = ratingsAt(T);
  // top 30 at T: Ranked OVR on the overall board at T; each driver's level in a mode = Mode OVR (75 if none)
  // the site's overall-board rules at T: 100+ games before T (all modes and seasons) and OVERALL_MIN_GAMES scored games
  const career = new Map(); for (const g of games) for (const n of [...g.A, ...g.B]) { const k = n.toLowerCase(); career.set(k, (career.get(k) || 0) + 1); }
  const board = players.filter((p) => (career.get(p.player.toLowerCase()) || 0) >= 100 && OVR.scoredGames(p) >= OVR.OVERALL_MIN_GAMES && Number.isFinite(p.rankedOverall)).sort((a, b) => b.rankedOverall - a.rankedOverall);
  const top30 = new Set(board.slice(0, 30).map((p) => p.player.toLowerCase()));
  const rk = new Map(board.map((p, i) => [p.player.toLowerCase(), i + 1]));
  const lvl = (m, k) => by.get(k)?.['m' + m + '_skill'] ?? 75;
  // Tommy's opponent and teammate reward (oppAdjust in lab.js, one pass on the base's Mode OVRs): won - expected per decided
  // game, expected from the two sides' average level / 8, lopsided games (80%+ expected) down to 5% weight
  const gameW = (pf) => Math.min(1, Math.max(0.05, 1 - 0.95 * (pf - 0.8) / 0.15));
  const extra = (n, m) => { const k = n.toLowerCase(), h = hist.get(m + k) || []; let w = 0, l = 0, s30 = 0, n30 = 0, bs = 0, bn = 0, oaR = 0, oaN = 0;
    for (const x of h) { if (x.won === 1) w++; else if (x.won === 0) l++; if (Number.isFinite(x.blk)) { bs += x.blk; bn++; }
      if (x.won === 0 || x.won === 1) { const mn = (a) => a.reduce((s, v) => s + v, 0) / a.length;
        const E = 1 / (1 + Math.exp(-(mn([lvl(m, k), ...x.with.map((o) => lvl(m, o))]) - mn(x.vs.map((o) => lvl(m, o)))) / 8)), gw = gameW(Math.max(E, 1 - E)); oaR += gw * (x.won - E); oaN += gw; }
      if (x.vs.some((o) => top30.has(o))) { const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
        const E = 1 / (1 + Math.exp(-(mean([lvl(m, k), ...x.with.map((o) => lvl(m, o))]) - mean(x.vs.map((o) => lvl(m, o)))) / 8)); s30 += x.won - E; n30++; } }
    return { w50: w, l50: l, s30, n30, oaR, oaN, blk: bn ? bs / bn : null, lastAt: lastAt.get(k) ?? null, s2: s2.get(k) || 0, rating: RT ? RT.get(k)?.[Number(m) - 1] ?? null : undefined, rk: rk.get(k) ?? null }; };
  const feat = (n, m) => { const p = by.get(n.toLowerCase()); if (!p) return { n: n.toLowerCase(), skill: null, ...extra(n, m) }; const k = 'm' + m + '_';
    const modes = [1, 2, 3].filter((i) => p['m' + i + '_skill'] != null).length;
    return { n: n.toLowerCase(), skill: p[k + 'skill'], start: p[k + 'startingOvr'], pts: p[k + 'pointsScore'], inact: p[k + 'inactiveScore'], adj: p[k + 'resultAdjustment'],
      win: p[k + 'winOvr'], games: p[k + 'resultGames'], season: p[k + 'games'] || 0, ranked: p.rankedOverall, modes, region: p.region, conc: conc.get(m + n.toLowerCase()) ?? 0,
      robot: p[k + 'robotBaseline'], opp: p[k + 'oppExp'], career: p.careerGames, at: p[k + 'gamesAt'], age: p[k + 'ageAdjustment'],
      pAdj: p[k + 'pointsAdjustedAvg'], stops: p[k + 'stopsAvg'], ...extra(n, m) }; };
  const tests = T === T0 ? afterCut() : testsIn(T, T + DAY);
  for (const g of tests) { const m = String(g.mode)[0];
    const A = g.A.map((n) => feat(n, m)), B = g.B.map((n) => feat(n, m));
    recs.push({ id: g.id, cut: T, at: g.at, mode: m, y: g.y, score: g.score || null, afk: (sideMin(g) ?? 999) < 100, A, B }); }
  // POOLFEAT=1: at the backtest cut, every pool driver's own Mode OVRs and add-on inputs, so listcheck.js can rebuild Overall
  // with a post-hoc term (win rate, games played, top 30, opponent/teammate reward, rating)
  if (process.env.POOLFEAT && T === T0) poolFeat = [...pool].map((n) => { const p = by.get(n); if (!p) return null;
    return { n, m: Object.fromEntries(['1', '2', '3'].map((m) => [m, { own: p['m' + m + '_ownSkill'] ?? null, games: p['m' + m + '_resultGames'] ?? 0, inact: p['m' + m + '_inactiveScore'] ?? null, ...extra(n, m) }])) }; }).filter(Boolean);
  console.error('cut', new Date(T).toISOString(), 'games', games.length, 'tests', tests.length, 'records', recs.length, ((Date.now() - t) / 1000).toFixed(0) + 's');
}
// list agreement at T0
const players = JSON.parse(JSON.stringify(lastFull.players)).filter((p) => !p.carried && !p.discovered);
players.push(...OVR.carriedDrivers(players, E.players));
{ const g0 = gamesBefore(OVR, T0); addFound(OVR, players, g0); OVR.markUnder && OVR.markUnder(players, E.players); OVR.applyRanked(players, g0, T0); }
const by = new Map(players.map((p) => [p.player.toLowerCase(), p]));
const val = (n) => by.get(n)?.rankedOverall;
const L = [...listed.keys()].filter((n) => pool.has(n) && Number.isFinite(val(n)));
let c = 0, t = 0; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [x, y] = listed.get(L[i]) < listed.get(L[j]) ? [L[i], L[j]] : [L[j], L[i]]; t++; c += val(x) > val(y) ? 1 : val(x) === val(y) ? 0.5 : 0; }
const ranked = [...pool].filter((n) => Number.isFinite(val(n))).sort((x, y) => val(y) - val(x));
const top = ranked.slice(0, 15).map((n) => n + ' ' + val(n));
// scale test (Tommy's 99): each mode stretched so its 3rd-best driver (MODE_MIN_GAMES+ games, pool) is 99, 75 kept as 75
// (David's missing-mode value stays meaningful), then Ranked OVR rebuilt the same way
const third = Object.fromEntries(OVR.MODES.map(([, k]) => [k, [...pool].map((n) => by.get(n)).filter((p) => p && Number.isFinite(p[k + 'ownSkill']) && OVR.modeGames(p, k) >= OVR.MODE_MIN_GAMES).map((p) => p[k + 'ownSkill']).sort((a, b) => b - a)[2]]));
const st = (k, v) => (Number.isFinite(v) && third[k] > 75 ? 75 + (v - 75) * 24 / (third[k] - 75) : v);
const val99 = (n) => { const p = by.get(n); if (!p) return undefined; const q = { ...p }; for (const [, k] of OVR.MODES) { q[k + 'ownSkill'] = st(k, p[k + 'ownSkill']); q[k + 'skill'] = st(k, p[k + 'skill']); } return OVR.rankedOverall(q); };
const board99 = [...pool].filter((n) => Number.isFinite(val99(n))).sort((x, y) => val99(y) - val99(x)).map((n) => [n, val99(n)]);
results.push({ name: v.name, pairs: c / t, top27: ranked.slice(0, 27).filter((n) => listed.has(n)).length, recs, top, board: ranked.map((n) => [n, val(n)]), board99, third, poolFeat,
  places: Object.fromEntries(['bosscamp','einsteiner3','burgers','david','chromey1714','caseworth_1833','jorge','donbongo','nv_','dani','mathew1899','aszura','eback09005','kaiju_jones','matt','eatrocks31'].map((n) => [n, ranked.indexOf(n) + 1])) });
console.error(v.name, 'done');
}
fs.writeFileSync(outFile, JSON.stringify(results));
