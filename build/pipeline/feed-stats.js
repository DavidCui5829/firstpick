// Fun stats from FRSim's match feed (build/feed-earlier and build/feed: every ranked match since Nov 17, each match once).
// Ranked matches are picked with the model's own rule (likelyRanked in ovr.js for days before FRSim marked them) and old
// names are joined to current ones (the "was" lists of every season). Nothing here feeds OVR: the site shows it on
// Fun stats and on each driver's card.
//   node build/pipeline/feed-stats.js <out.js>     (build.ps1 runs it; writes window.FP_MATCHES and window.FP_FUN)
//
// Per driver (short keys keep the file small; dates are UTC days):
//   g w l dr   games, wins, losses, draws in the feed           cs   current streak: +5 = five wins in a row, -3 = three losses
//   ws wsD     longest win streak and the day it ended          ls lsD  longest losing streak and the day it ended
//   f20        last 20 results, oldest first (W, L or D)          days    days with a ranked game
//   md mdD     most games in one day                             pd pdD  most wins in one day without a loss
//   pts ptsM ptsD  most points in one game (mode, day)           blk blkD  most blocks in one game
//   fed fedD   most fuel fed in one game (passing since Dec 1)   bw bwM bwD  biggest winning margin in one game
//   cl         clutch wins: won by under 3% of the points        rb      different robots driven
//   carry carryN  2v2/3v3 average share of the team's points x team size (1 = an even share), over carryN games
const fs = require('fs');
const path = require('path');
const O = require('./ovr.js');

const root = path.resolve(__dirname, '..');
const readJson = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } };

// The site's drivers (current names) and every old name they had. A name is read as of the game's time (nameBook in ovr.js), so a driver who
// renamed and renamed back (Jester -> NotJEster -> Jester) doesn't map both ways
const names = new Map();
const currentSeason = String((readJson(path.join(root, 'season.json'), {}) || {}).current || '');
const currentRows = O.dropStaleRenames(readJson(path.join(root, 'data', 'players.json'), []).filter((p) => p && p.player)).players;
const earlierRows = fs.readdirSync(path.join(root, 'seasons')).filter((s) => s !== currentSeason)
  .flatMap((s) => readJson(path.join(root, 'seasons', s, 'players.json'), []).filter((p) => p && p.player));
for (const p of [...earlierRows, ...currentRows]) names.set(p.player.toLowerCase(), p.player);
const { book } = require('./earlier').earlierSeasons(root);   // who each name belonged to, and when

// Every match in the feed, once
const all = new Map();
for (const dir of ['feed-earlier', 'feed']) {
  const d = path.join(root, dir);
  if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d).filter((x) => /^\d{4}-\d\d-\d\d\.json$/.test(x))) {
    for (const g of readJson(path.join(d, f), [])) if (g && g.id && !all.has(g.id)) all.set(g.id, g);
  }
}
const feed = [...all.values()];
// Ranked games under current names, oldest first (gamesInHand: marked ranked, or likelyRanked before Dec 1)
const games = O.gamesInHand([], feed, book).filter((g) => g.fromFeed).sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));

const byMode = {};
let from = Infinity, to = -Infinity;
for (const g of games) { byMode[g.mode] = (byMode[g.mode] || 0) + 1; if (g.at < from) from = g.at; if (g.at > to) to = g.at; }
const day = (at) => new Date(at).toISOString().slice(0, 10);

const D = new Map();
const rowFor = (name) => {
  const k = String(name).toLowerCase(); if (!names.has(k)) return null;
  if (!D.has(k)) D.set(k, { name: names.get(k), g: 0, w: 0, l: 0, dr: 0, res: [], days: new Map(), robots: new Set(), cl: 0, carryS: 0, carryN: 0,
    pts: null, blk: null, fed: null, bw: null });
  return D.get(k);
};
const better = (cur, v, extra) => (cur == null || v > cur.v ? { v, ...extra } : cur);
// Feeder robots (model 49, 7415b): their drivers score 0 and teammates score the fed points, so a side with one has no
// carry share (it would credit the teammate with the whole team)
const feeders = O.supportRobots ? O.supportRobots(games) : new Set();
for (const g of games) {
  const total = g.score[0] + g.score[1], date = day(g.at), size = Number(g.mode[0]);
  const pts = new Map((g.playerPoints || []).map(([n, v]) => [String(n).toLowerCase(), v]));
  const blk = new Map((g.playerBlocks || []).map(([n, v]) => [String(n).toLowerCase(), v]));
  const fed = new Map((g.playerFed || []).map(([n, v]) => [String(n).toLowerCase(), v]));
  const rob = new Map((g.robots || []).map(([n, v]) => [String(n).toLowerCase(), v]));
  for (const [side, own, opp, y] of [[g.A, g.score[0], g.score[1], g.y], [g.B, g.score[1], g.score[0], 1 - g.y]]) {
    // The team's points from its drivers' own points, when all are known (for the carry share)
    const sidePts = side.map((n) => pts.get(String(n).toLowerCase()));
    const fedSide = side.some((n) => feeders.has(String(rob.get(String(n).toLowerCase()))));
    const teamPts = !fedSide && sidePts.every((v) => Number.isFinite(v)) ? sidePts.reduce((a, b) => a + b, 0) : null;
    for (const n of side) {
      const r = rowFor(n); if (!r) continue;
      const k = String(n).toLowerCase(), res = y === 1 ? 'W' : y === 0 ? 'L' : 'D';
      r.g++; if (res === 'W') r.w++; else if (res === 'L') r.l++; else r.dr++;
      r.res.push([res, date]);
      const dd = r.days.get(date) || { g: 0, w: 0, l: 0 }; dd.g++; if (res === 'W') dd.w++; if (res === 'L') dd.l++; r.days.set(date, dd);
      if (rob.has(k)) r.robots.add(rob.get(k));
      if (Number.isFinite(pts.get(k))) r.pts = better(r.pts, pts.get(k), { m: g.mode, d: date });
      if (Number.isFinite(blk.get(k))) r.blk = better(r.blk, blk.get(k), { d: date });
      if (Number.isFinite(fed.get(k)) && fed.get(k) > 0) r.fed = better(r.fed, fed.get(k), { d: date });
      if (res === 'W') { r.bw = better(r.bw, own - opp, { m: g.mode, d: date }); if (total > 0 && (own - opp) / total < 0.03) r.cl++; }
      if (size > 1 && teamPts > 0 && Number.isFinite(pts.get(k))) { r.carryS += pts.get(k) / teamPts * size; r.carryN++; }
    }
  }
}

const out = {};
for (const r of D.values()) {
  if (!r.g) continue;
  // Streaks: runs of W or L; a draw ends both
  let ws = 0, wsD = null, ls = 0, lsD = null, run = 0, kind = null;
  for (const [res, d] of r.res) {
    if (res === kind) run++; else { kind = res; run = 1; }
    if (kind === 'W' && run > ws) { ws = run; wsD = d; }
    if (kind === 'L' && run > ls) { ls = run; lsD = d; }
  }
  const last = r.res[r.res.length - 1][0];
  let cs = 0; for (let i = r.res.length - 1; i >= 0 && r.res[i][0] === last && last !== 'D'; i--) cs++;
  if (last === 'L') cs = -cs;
  let md = 0, mdD = null, pd = 0, pdD = null;
  for (const [d, x] of r.days) { if (x.g > md) { md = x.g; mdD = d; } if (!x.l && x.w > pd) { pd = x.w; pdD = d; } }
  const o = { g: r.g, w: r.w, l: r.l, dr: r.dr, cs, ws, wsD, ls, lsD, f20: r.res.slice(-20).map((x) => x[0]).join(''), days: r.days.size, md, mdD, pd, pdD, cl: r.cl, rb: r.robots.size };
  if (r.pts) Object.assign(o, { pts: r.pts.v, ptsM: r.pts.m, ptsD: r.pts.d });
  if (r.blk) Object.assign(o, { blk: r.blk.v, blkD: r.blk.d });
  if (r.fed) Object.assign(o, { fed: r.fed.v, fedD: r.fed.d });
  if (r.bw) Object.assign(o, { bw: r.bw.v, bwM: r.bw.m, bwD: r.bw.d });
  if (r.carryN) Object.assign(o, { carry: Math.round(100 * r.carryS / r.carryN) / 100, carryN: r.carryN });
  out[r.name] = o;
}
const matches = games.length ? { ranked: games.length, byMode, from: new Date(from).toISOString(), to: new Date(to).toISOString() } : null;
const fun = games.length ? { from: matches.from, to: matches.to, d: out } : null;
fs.writeFileSync(process.argv[2] || path.join(root, '..', 'js', 'feed-stats.js'),
  'window.FP_MATCHES = ' + JSON.stringify(matches) + ';\nwindow.FP_FUN = ' + JSON.stringify(fun) + ';\n');
console.log(matches ? 'Feed stats: ' + matches.ranked + ' ranked matches, ' + Object.keys(out).length + ' drivers.' : 'No match feed.');
