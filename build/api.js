/* First Pick API (Dec 8, the owner: "add api for first pick"). The site has no server, so the API is plain JSON files
   written with each build and served by Vercel next to the site (any site or bot can read them):
     api/v1/index.json            what is here, when it was updated, the model version
     api/v1/rankings.json         the overall board: every ranked driver in order
     api/v1/tournament.json       the tournament board
     api/v1/players/<name>.json   one driver (name in lower case, URL-encoded), ranked or not
   The numbers are the ones the site shows: worked out the same way as FS.prep in build/page.html (Overall, the board
   ranks, the 100-game and 60-scored-game rules, the tournament board's 8 recent games) and shown on the same stretched
   scale (DISPLAY_STRETCH in ovr.js). If FS.prep changes how a rank or Overall is worked out, change it here too.
   Only First Pick's own numbers go out: no FRSim ratings, ranks, profiles or records (FRSim's data stays on FRSim).
     node build/api.js <site root>     (run by build.ps1 after js/data.js is joined) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = process.argv[2] || path.join(__dirname, '..');
const ctx = { console, Date, Math, JSON, location: { hostname: 'localhost' } }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'pipeline', 'ovr.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'js', 'data.js'), 'utf8'), ctx);
const OVR = ctx.FP_OVR, C = ctx.FP_COMBINED;
if (!OVR || !C || !C.data) { console.error('api: no joined data (js/data.js); API not written'); process.exit(0); }
const D = C.data, CAREER = C.career || {};
const P = (D.players || []).map((p) => ({ ...p })), T = (D.tournament || []).map((t) => ({ ...t }));
if (!P.some((p) => p.wv === OVR.VERSION)) { console.error('api: saved scores are not at model ' + OVR.VERSION + '; API not written'); process.exit(0); }

const MIN_GAMES = 100, MK = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
const K = OVR.DISPLAY_STRETCH || 1;
// The page's shown scale: the stretch, bending toward 99.9 above 95 (OVR.displayOvr)
const st = (v) => (Number.isFinite(v) ? Math.round(10 * (OVR.displayOvr ? OVR.displayOvr(v) : 75 + (v - 75) * K)) / 10 : null);
const gap = (v) => (Number.isFinite(v) ? Math.round(10 * v * K) / 10 : null);

// Ranks, as FS.prep sets them (saved scale, before the stretch)
const byName = new Map(P.map((p) => [p.player, p]));
for (const p of P) {
  p.careerGames = Math.max(CAREER[p.player] || 0, p.gamesInHand || 0, p.lifetimeGames || 0, MK.reduce((s, [, k]) => s + (p[k + 'games'] || 0), 0));
  p.rankable = p.careerGames >= MIN_GAMES;
  p.rankedOverall = OVR.rankedOverall(p);
}
const rankableName = (n) => (byName.has(n) ? byName.get(n).rankable : (CAREER[n] || 0) >= MIN_GAMES);
OVR.rankPositions(P.filter((p) => p.rankable));
for (const p of P) if (!p.rankable) for (const [, k] of MK) p[k + 'rank'] = null;
const tWeight = (t) => t.ovrWeight ?? t.ovrGames ?? 0, tMin = OVR.TOURNAMENT_MIN_GAMES ?? 8;
T.filter((t) => t.ovr != null && rankableName(t.player) && tWeight(t) >= tMin)
  .sort((a, b) => b.ovr - a.ovr || b.points - a.points || a.player.localeCompare(b.player)).forEach((t, i) => { t.tournamentRank = i + 1; });
const tBy = new Map(T.map((t) => [t.player.toLowerCase(), t]));
for (const p of P) {
  const t = tBy.get(p.player.toLowerCase());
  p.t = t || null;
  p.overall = p.rankedOverall != null ? OVR.overall(p.rankedOverall, t?.ovr ?? null, t ? tWeight(t) : null) : null;
  p.scoredGames = OVR.scoredGames(p);
}
const board = P.filter((p) => p.overall != null && p.rankable && (p.scoredGames == null || p.scoredGames >= OVR.OVERALL_MIN_GAMES))
  .sort((a, b) => b.overall - a.overall || b.rankedOverall - a.rankedOverall || a.player.localeCompare(b.player));
board.forEach((p, i) => { p.overallRank = i + 1; });

const notRanked = (p) => p.overallRank ? null : p.careerGames < MIN_GAMES ? p.careerGames + ' of ' + MIN_GAMES + ' ranked games'
  : p.scoredGames != null && p.scoredGames < OVR.OVERALL_MIN_GAMES ? p.scoredGames + ' of ' + OVR.OVERALL_MIN_GAMES + ' scored games' : 'no OVR yet';
const modes = (p, detail) => Object.fromEntries(MK.map(([m, k]) => [m, p[k + 'skill'] == null ? null : {
  ovr: st(p[k + 'skill']), rank: p[k + 'rank'] ?? null, games: p[k + 'resultGames'] ?? 0,
  ...(detail ? { scoring: st(p[k + 'pointsScore']), defense: st(p[k + 'defenseScore']), winStrength: st(p[k + 'winOvr']),
    results: gap(p[k + 'resultAdjustment']), age: gap(p[k + 'ageAdjustment']),
    // model 48: ovr is the mode alone; predictions use predictionOvr, which otherModes moves toward the driver's other modes
    otherModes: gap(p[k + 'borrowAdjustment']), predictionOvr: st(p[k + 'predSkill'] ?? p[k + 'skill']) } : {})
}]));
const tour = (t) => t && t.ovr != null ? { ovr: st(t.ovr), rank: t.tournamentRank ?? null, points: st(t.ovrPoints), wins: st(t.ovrWins),
  recentGames: Math.round(10 * tWeight(t)) / 10, events: t.events ?? null, titles: t.titles ?? null } : null;
const row = (p) => ({ rank: p.overallRank ?? null, player: p.player, overall: st(p.overall), rankedOvr: st(p.rankedOverall),
  tournamentOvr: st(p.t?.ovr), scoringOvr: st(p.scoringOverall), modes: modes(p, false) });

const updated = new Date(Math.max(Date.parse(D.meta?.lightAt || 0) || 0, Date.parse(D.meta?.fullAt || 0) || 0) || Date.now()).toISOString();
const head = { updated, model: OVR.VERSION, scale: 'OVR: 75 is average. Shown as on the site.', source: 'https://firstpickranking.vercel.app/', note: 'Fan-made. Not affiliated with FRSim.' };
const out = path.join(root, 'api', 'v1');
fs.rmSync(path.join(root, 'api'), { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'players'), { recursive: true });
const write = (f, o) => fs.writeFileSync(path.join(out, f), JSON.stringify(o));
const fileOf = (name) => encodeURIComponent(name.toLowerCase()) + '.json';
write('index.json', { ...head, endpoints: {
  rankings: 'api/v1/rankings.json', tournament: 'api/v1/tournament.json', player: 'api/v1/players/{name in lower case}.json',
  live: 'https://raw.githubusercontent.com/DavidCui5829/firstpick/live-data/live.json'
}, players: P.length, ranked: board.length });
write('rankings.json', { ...head, drivers: board.map(row) });
write('tournament.json', { ...head, drivers: T.filter((t) => t.tournamentRank).sort((a, b) => a.tournamentRank - b.tournamentRank)
  .map((t) => ({ player: t.player, ...tour(t) })) });
for (const p of P) write(path.join('players', fileOf(p.player)), { ...head, ...row(p), notRanked: notRanked(p), was: p.was || null,
  lastPlayed: p.lastPlayed || null, modes: modes(p, true), tournament: tour(p.t) });
console.log('Wrote api/v1: ' + board.length + ' ranked, ' + P.length + ' player files');
