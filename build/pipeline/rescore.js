// Re-scores saved data with the current driver OVR, without collecting again. Use it after changing the scoring.
//
// Current season: re-scores the last full collection (build/pipeline/last-full.json) as of its own time, with this
// season's games from the game archive up to then, and writes it as collector output for build/update.ps1:
//   node build/pipeline/rescore.js <output.json>
//   powershell -ExecutionPolicy Bypass -File .\build\update.ps1 -From <output.json> -NoDeploy
//
// Ended season: re-scores that season's saved drivers (build/seasons/<id>/players.json) in place, as of the day the
// season ended, with that season's games from the game archive. Records and ratings are left as they are.
//   node build/pipeline/rescore.js --season 1
const fs = require('node:fs');
const path = require('node:path');
const OVR = require('./ovr');

const root = path.join(__dirname, '..');
const season = JSON.parse(fs.readFileSync(path.join(root, 'season.json'), 'utf8'));
const dir = process.env.FP_ARCHIVE_DIR || path.join(root, 'archive', 'ranked');

// Renamed drivers: FRSim lists a driver's old names in their profile ("was"), and games keep the name used at the time,
// so old names become the current one before scoring (e.g. Pongo -> Homeless_Gamer).
const ALIAS = (() => {
  const map = new Map();
  const files = [path.join(root, 'data', 'players.json'), ...season.seasons.map((s) => path.join(root, 'seasons', String(s.id), 'players.json'))];
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    for (const p of JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))) {
      for (const w of [].concat(p.was || [])) if (typeof w === 'string' && w && w !== p.player) map.set(w.toLowerCase(), p.player);
    }
  }
  return map;
})();
const currentName = (name) => {
  let n = name;
  for (let i = 0; i < 10 && ALIAS.has(String(n).toLowerCase()); i++) n = ALIAS.get(String(n).toLowerCase());
  return n;
};
// Games carry current names, so saved rows are scored under their current name too, then keep the name they were saved
// with (an ended season's rows can still hold the old name, e.g. AidoPotatoe in Season 1 for Burgers)
function applyRanked(players, games, asOf) {
  const saved = players.map((p) => p.player);
  players.forEach((p) => { p.player = currentName(p.player); });
  try { OVR.applyRanked(players, games, asOf); } finally { players.forEach((p, i) => { p.player = saved[i]; }); }
}
const day = (d) => Date.parse(d + 'T00:00:00Z');

// Games from the archive between two times (from inclusive, to exclusive), plus any extra games already in hand
function archiveGames(from, to, extra = []) {
  const games = new Map(extra.map((g) => [g.id, g]));
  let added = 0;
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) {
      const d = day(f.slice(0, 10));
      if (d + 864e5 <= from || d >= to) continue;
      for (const row of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) {
        const r = Array.isArray(row?.a) && Array.isArray(row?.b) ? { ...row, a: row.a.map(currentName), b: row.b.map(currentName) } : row;
        const g = OVR.archiveGame(r);
        if (g && !games.has(g.id) && g.at >= from && g.at < to) { games.set(g.id, g); added++; }
      }
    }
  }
  return { games: [...games.values()], added };
}

// Tournament OVR for an ended season: the season's official events (build/seasons/<id>/events.json) are read again from
// FRSim's public event data and scored with the current tournament model. Each driver's FRSim rating that season stands
// in for anything that can't be measured. About one request per event and one per playoff series.
async function rescoreEvents(id, players, asOf, rows) {
  const EVENTS = require('./event-ovr');
  const sdir = path.join(root, 'seasons', id);
  const read = (n) => JSON.parse(fs.readFileSync(path.join(sdir, n + '.json'), 'utf8').replace(/^﻿/, ''));
  const API = 'https://reefscape-ws.frsim.com';
  let requests = 0;
  const get = async (url) => {
    requests++;
    const r = await fetch(API + url, { headers: { 'user-agent': 'FirstPick (re-scoring saved events)' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(url + ' answered ' + r.status);
    return r.json();
  };
  const entries = [];
  for (const e of read('events').filter((e) => e.game === 'rebuilt')) entries.push({ id: e.eventId, mode: e.mode, event: (await get('/events/' + encodeURIComponent(e.eventId))).event });
  const byName = new Map(players.map((p) => [p.player.toLowerCase(), p]));
  const ratingOf = (name, mode) => {
    const p = byName.get(name.toLowerCase());
    if (!p) return null;
    return p['m' + mode[0] + '_rating'] ?? (Math.max(0, ...['m1_', 'm2_', 'm3_'].map((k) => p[k + 'rating'] || 0)) || null);
  };
  const data = await EVENTS.collect(entries, (eid, sid) => get('/events/' + encodeURIComponent(eid) + '/match/' + encodeURIComponent(sid)).then((j) => j.match), asOf, {}, ratingOf);
  // Old tournament OVRs are cleared first, so nobody keeps a score from the earlier formula
  const out = {
    tournament: read('tournament').map(({ ovr, ovrGames, ovrScoringGames, ...r }) => r),
    eventQuals: read('eventQuals'), playerEvents: read('playerEvents'), eventPlayoffs: read('eventPlayoffs')
  };
  const next = EVENTS.enrich(out, data);
  for (const [name, list] of Object.entries(next)) fs.writeFileSync(path.join(sdir, name + '.json'), rows(list));
  console.log(`Re-scored season ${id} tournaments: ${entries.length} events, ${next.tournament.filter((t) => t.ovr != null).length} drivers with a tournament OVR, ${requests} requests.`);
}

// Adds per-driver stats from the official match feed cache (build/feed) to the games, and ranked feed matches not seen yet
function withFeed(games, from, to) {
  const feedDir = process.env.FP_FEED_DIR || path.join(root, 'feed');
  if (!fs.existsSync(feedDir)) return { games, joined: 0, added: 0 };
  const byId = new Map(games.map((g) => [g.id, g]));
  let joined = 0, added = 0;
  for (const f of fs.readdirSync(feedDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) {
    for (const match of JSON.parse(fs.readFileSync(path.join(feedDir, f), 'utf8'))) {
      if (!(match.at >= from && match.at < to)) continue;
      const m = Array.isArray(match.d) ? { ...match, d: match.d.map((x) => [currentName(x[0]), ...x.slice(1)]) } : match;
      const have = byId.get(m.id);
      if (have) { if (OVR.attachFeedStats(have, m)) joined++; }
      else if (m.k === 'ranked') { const g = OVR.feedGame(m); if (g) { byId.set(g.id, g); added++; } }
    }
  }
  return { games: [...byId.values()], joined, added };
}

const args = process.argv.slice(2);
const at = args.indexOf('--season');
if (at >= 0) {
  const id = String(args[at + 1] || '');
  const s = season.seasons.find((x) => String(x.id) === id);
  if (!s) throw new Error('No season ' + id + ' in build/season.json');
  if (s.status !== 'ended' || !s.ended) throw new Error('Season ' + id + ' has not ended; re-score the current season without --season');
  const file = path.join(root, 'seasons', id, 'players.json');
  const players = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  const prev = season.seasons.find((x) => String(x.id) === String(Number(id) - 1));
  const from = prev?.ended ? day(prev.ended) : s.start ? day(s.start) : 0;
  const asOf = day(s.ended);
  const { games, added } = archiveGames(from, asOf);
  applyRanked(players, games, asOf);
  const rows = (list) => '[\n' + list.map((p) => JSON.stringify(p)).join(',\n') + '\n]';
  fs.writeFileSync(file, rows(players));
  const rated = OVR.MODES.map(([mode, k]) => mode + ' ' + players.filter((p) => p[k + 'skill'] != null).length).join(', ');
  console.log(`Re-scored season ${id} (${players.length} drivers; rated ${rated}) as of ${s.ended} with model ${OVR.VERSION}: ${added} archived games.`);
  // --events: also re-score that season's tournaments, reading the official events again from FRSim's public event data
  if (args.includes('--events')) rescoreEvents(id, players, asOf, rows).catch((error) => { console.error(error); process.exit(1); });
} else {
  const outFile = args[0];
  if (!outFile) { console.error('Usage: node build/pipeline/rescore.js <output.json>  |  --season <ended season id>'); process.exit(1); }
  const out = JSON.parse(fs.readFileSync(path.join(__dirname, 'last-full.json'), 'utf8').replace(/^﻿/, ''));
  if (out.mode !== 'full' || !Array.isArray(out.players)) throw new Error('last-full.json has no full collection to re-score');
  const cur = season.seasons.find((s) => String(s.id) === String(season.current)) || {};
  const asOf = Date.parse(out.generatedAt);
  const from = cur.start ? day(cur.start) : 0;
  const { games: archived, added } = archiveGames(from, asOf + 1, out.games || []);
  const { games, joined, added: fromFeed } = withFeed(archived, from, asOf + 1);
  applyRanked(out.players, games, asOf);
  fs.writeFileSync(outFile, JSON.stringify(out));
  console.log(`Re-scored ${out.players.length} drivers as of ${out.generatedAt} with model ${OVR.VERSION}: ${games.length} games (${added} from the archive; feed stats on ${joined}, ${fromFeed} more from the feed).`);
}
