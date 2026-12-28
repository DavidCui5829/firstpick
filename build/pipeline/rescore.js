// Re-scores saved data with the current driver OVR, without collecting again. Use it after changing the scoring.
//
// Current season: re-scores the last full collection (build/pipeline/last-full.json) as of its own time, with every
// season's games from the game archive up to then (plus earlier seasons' drivers not on a top board now), and writes it as collector output for build/update.ps1:
//   node build/pipeline/rescore.js <output.json>
//   powershell -ExecutionPolicy Bypass -File .\build\update.ps1 -From <output.json> -NoDeploy
//
// Ended season: re-scores that season's saved drivers (build/seasons/<id>/players.json) in place, as of the day the
// season ended, with that season's games from the game archive. Records and ratings are left as they are.
//   node build/pipeline/rescore.js --season 1
// Add --events to re-score that season's tournaments too, or use --events-only for the tournaments alone.
const fs = require('node:fs');
const path = require('node:path');
const OVR = require('./ovr');

const root = path.join(__dirname, '..');
const season = JSON.parse(fs.readFileSync(path.join(root, 'season.json'), 'utf8'));
const dir = process.env.FP_ARCHIVE_DIR || path.join(root, 'archive', 'ranked');

// Renamed drivers (old names become the current one before scoring, e.g. Pongo -> Homeless_Gamer) and earlier seasons'
// saved drivers, newest season first
const EARLIER = require('./earlier').earlierSeasons(root);
const { currentName, book } = EARLIER;
// Games carry current names, so saved rows are scored under their current name too, then keep the name they were saved
// with (an ended season's rows can still hold the old name, e.g. AidoPotatoe in Season 1 for Burgers)
// namesAt: when the rows were named (a season's end, or the last collection)
function applyRanked(players, games, asOf, namesAt = asOf) {
  const saved = players.map((p) => p.player);
  players.forEach((p) => { p.player = currentName(p.player, namesAt); });
  // (as of the collection for every re-scored day too, so the trend line keeps one scale)
  const live = EARLIER.season.seasons.find((s) => String(s.id) === String(EARLIER.season.current));
  OVR.markUnder(players, EARLIER.players, { seasonStart: live?.start ? day(live.start) : null, asOf: namesAt });
  try { OVR.applyRanked(players, games, asOf); } finally { players.forEach((p, i) => { p.player = saved[i]; }); }
}
const day = (d) => Date.parse(d + 'T00:00:00Z');

// Tournament OVRs as of a time, from the scored tournament games saved for every season (model 54) and the given drivers'
// Ranked OVRs (nameOf: a row's current name)
const EVENTS_OVR = require('./event-ovr');
let eventGames = null;
function tournamentsAsOf(players, asOf, nameOf) {
  eventGames ??= EVENTS_OVR.savedGames(EARLIER.season.seasons.map((s) => String(s.id) === String(EARLIER.season.current) ? path.join(root, 'data') : path.join(root, 'seasons', String(s.id)))
    .map((d) => path.join(d, 'eventGames.json')).filter((f) => fs.existsSync(f)).map((f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))), currentName);
  const ranked = new Map(players.filter((p) => p.rankedOverall != null && OVR.scoredGames(p) >= OVR.OVERALL_MIN_GAMES).map((p) => [nameOf(p).toLowerCase(), p.rankedOverall]));
  return EVENTS_OVR.rate(eventGames, { asOf, rankedOf: (n) => ranked.get(n.toLowerCase()) ?? null });
}

// A game from last-full.json carries the names of that collection (at); it gets current names, like the archive and the feed, or a renamed driver is split in two and the feed's points don't line up
const NAME_LISTS = ['playerPoints', 'playerBlocks', 'playerFed', 'robots'];
function renamed(g, at) {
  const cur = (n) => currentName(n, at), r = { ...g, A: (g.A || []).map(cur), B: (g.B || []).map(cur) };
  for (const k of NAME_LISTS) if (Array.isArray(g[k])) r[k] = g[k].map((x) => (Array.isArray(x) ? [cur(x[0]), ...x.slice(1)] : x));
  return r;
}

// Games from the archive between two times (from inclusive, to exclusive), plus any extra games already in hand
function archiveGames(from, to, extra = [], extraAt) {
  const games = new Map(extra.map((g) => [g.id, renamed(g, extraAt)]));
  let added = 0;
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) {
      const d = day(f.slice(0, 10));
      if (d + 864e5 <= from || d >= to) continue;
      for (const row of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) {
        const r = Array.isArray(row?.a) && Array.isArray(row?.b) ? { ...row, a: row.a.map((n) => currentName(n, row.at)), b: row.b.map((n) => currentName(n, row.at)) } : row;
        const g = OVR.archiveGame(r);
        if (!g || !(g.at >= from && g.at < to)) continue;
        const have = games.get(g.id);
        // last-full.json's games (main's collector) carry no score: take the archive's, or the points model skips them
        if (have) OVR.fillScore(have, g);
        else { games.set(g.id, g); added++; }
      }
    }
  }
  return { games: [...games.values()], added };
}

// Tournament OVR for an ended season: the season's official events (build/seasons/<id>/events.json) are read again from
// FRSim's public event data and scored with the current tournament model. Only whether a driver had a ranked rating
// that season counts (it sets the OVR scale). About one request per event and one per playoff series.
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
  // FRSim's event data gives current names; the season's rows have the names of its end
  const byName = new Map(players.map((p) => [currentName(p.player, asOf).toLowerCase(), p]));
  const rankedOf = (name) => byName.get(name.toLowerCase())?.rankedOverall ?? null;
  const data = await EVENTS.collect(entries, (eid, sid) => get('/events/' + encodeURIComponent(eid) + '/match/' + encodeURIComponent(sid)).then((j) => j.match), asOf, {}, rankedOf);
  // The season's scored games, for rating every season's tournaments together
  fs.writeFileSync(path.join(sdir, 'eventGames.json'), JSON.stringify({ savedAt: Date.now(), games: data.games }));
  // Old tournament OVRs are cleared first, so nobody keeps a score from the earlier formula
  const out = {
    tournament: read('tournament').map(({ ovr, ovrGames, ovrScoringGames, ...r }) => r),
    eventQuals: read('eventQuals'), playerEvents: read('playerEvents'), eventPlayoffs: read('eventPlayoffs')
  };
  // The saved rows keep the names drivers had at the event, but FRSim's event data now gives their current names, so a
  // driver who renamed since lost their Tournament OVR (Dec 3: Lifesense12 -> Larpsense12, Johan -> Frie and 4 more).
  // Each saved name is also looked up under its current name: the renames on file (currentName), and for a rename not on
  // file, the name FRSim now gives at the same qualification rank in that event, when the saved name is gone from it.
  const renames = new Map();
  for (const r of [...out.tournament, ...out.eventQuals, ...out.playerEvents]) {
    const now = currentName(r.player, asOf);
    if (now.toLowerCase() !== r.player.toLowerCase()) renames.set(r.player.toLowerCase(), now.toLowerCase());
  }
  for (const { id: eventId, event } of entries) {
    const fetched = new Map((event.rankings || []).filter((r) => r.name && !r.bot).map((r) => [r.rank, r.name.toLowerCase()]));
    const fetchedNames = new Set(fetched.values());
    const saved = out.eventQuals.filter((r) => r.eventId === eventId);
    const savedNames = new Set(saved.map((r) => r.player.toLowerCase()));
    for (const r of saved) {
      const old = r.player.toLowerCase(), now = fetched.get(r.rank);
      if (renames.has(old) || fetchedNames.has(old) || !now || savedNames.has(now)) continue;
      renames.set(old, now);
    }
  }
  // Read from a copy and overwritten: the old name can be someone else's current one (EinSteiner3, Dec 28)
  const copyOf = { ratings: new Map(data.ratings), qualifications: new Map(data.qualifications), playerEvents: new Map(data.playerEvents) };
  const under = (field, key, oldName, nowName) => {
    if (copyOf[field].has(key(nowName))) data[field].set(key(oldName), copyOf[field].get(key(nowName))); else if (book.isCurrent(oldName)) data[field].delete(key(oldName));
  };
  for (const [old, now] of renames) under('ratings', (n) => n, old, now);
  for (const r of [...out.eventQuals, ...out.playerEvents]) {
    const now = renames.get(r.player.toLowerCase());
    if (!now) continue;
    const key = (n) => r.eventId + '/' + n;
    under('qualifications', key, r.player.toLowerCase(), now);
    under('playerEvents', key, r.player.toLowerCase(), now);
  }
  if (renames.size) console.log('Renamed since: ' + [...renames].map(([a, b]) => a + ' -> ' + b).join(', '));
  const next = EVENTS.enrich(out, data);
  for (const [name, list] of Object.entries(next)) fs.writeFileSync(path.join(sdir, name + '.json'), rows(list));
  console.log(`Re-scored season ${id} tournaments: ${entries.length} events, ${next.tournament.filter((t) => t.ovr != null).length} drivers with a tournament OVR, ${requests} requests.`);
}

// Adds per-driver stats from the official match feed cache (build/feed, and build/feed-earlier for earlier seasons' days)
// to the games, and ranked feed matches not seen yet
function withFeed(games, from, to) {
  const feedDirs = [path.join(root, 'feed-earlier'), process.env.FP_FEED_DIR || path.join(root, 'feed')].filter((d) => fs.existsSync(d));
  const byId = new Map(games.map((g) => [g.id, g]));
  let joined = 0, added = 0;
  const all = [];
  for (const feedDir of feedDirs) for (const f of fs.readdirSync(feedDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) {
    all.push(...JSON.parse(fs.readFileSync(path.join(feedDir, f), 'utf8')));
  }
  // Unmarked matches (before Dec 1) count when they don't look like a private room
  const likely = OVR.likelyRanked(all);
  for (const match of all) {
    if (!(match.at >= from && match.at < to)) continue;
    const m = Array.isArray(match.d) ? { ...match, d: match.d.map((x) => [currentName(x[0], match.at), ...x.slice(1)]) } : match;
    const have = byId.get(m.id);
    if (have) { if (OVR.attachFeedStats(have, m)) joined++; }
    else if (m.k === 'ranked' || likely.has(m.id)) { const g = OVR.feedGame(m); if (g) { byId.set(g.id, g); added++; } }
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
  const rows = (list) => '[\n' + list.map((p) => JSON.stringify(p)).join(',\n') + '\n]';
  // --events-only: re-score the season's tournaments and leave its saved ranked scores as they are
  if (!args.includes('--events-only')) {
    const archived = archiveGames(from, asOf);
    const { games } = withFeed(archived.games, from, asOf), added = archived.added;
    applyRanked(players, games, asOf);
    fs.writeFileSync(file, rows(players));
    const rated = OVR.MODES.map(([mode, k]) => mode + ' ' + players.filter((p) => p[k + 'skill'] != null).length).join(', ');
    console.log(`Re-scored season ${id} (${players.length} drivers; rated ${rated}) as of ${s.ended} with model ${OVR.VERSION}: ${added} archived games.`);
  }
  // --events: also re-score that season's tournaments, reading the official events again from FRSim's public event data
  if (args.includes('--events') || args.includes('--events-only')) rescoreEvents(id, players, asOf, rows).catch((error) => { console.error(error); process.exit(1); });
} else if (args[0] === '--history') {
  // The OVR trend line and the weekly movers read only history days saved with the current model (VERSION), so every
  // model change used to blank them. This re-scores each earlier day of the current season (up to HISTORY_DAYS back) that
  // isn't at the current model, as of the end of that day: that day's games and earlier, the drivers from the last full
  // collection. Today is left to history.ps1. Run by history.ps1 after each update; a day already at the model is skipped.
  //   node build/pipeline/rescore.js --history
  const HISTORY_DAYS = 10;
  const histFile = path.join(root, 'data', 'history.json');
  const hist = fs.existsSync(histFile) ? JSON.parse(fs.readFileSync(histFile, 'utf8').replace(/^﻿/, '') || '{}') : {};
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const now = Date.now(), today = iso(now);
  const cur = season.seasons.find((s) => String(s.id) === String(season.current));
  // Days saved before the season began count too (scoring runs over every season's games), so a model change early in a
  // season doesn't leave the last week blank
  const first = day(today) - HISTORY_DAYS * 864e5, start = cur?.start ? day(cur.start) : 0;
  const stale = [];
  for (let t = first; t < day(today); t += 864e5) {
    if (t < start && !hist[iso(t)]) continue;
    const rows = Object.values(hist[iso(t)] || {});
    if (!rows.length || rows.some((r) => r[7] !== OVR.VERSION)) stale.push(iso(t));
  }
  if (!stale.length) { console.log(`History: every day since ${iso(first)} is at model ${OVR.VERSION}.`); process.exit(0); }
  const out = JSON.parse(fs.readFileSync(path.join(__dirname, 'last-full.json'), 'utf8').replace(/^﻿/, ''));
  if (!Array.isArray(out.players)) throw new Error('last-full.json has no drivers to re-score');
  const namedAt = Date.parse(out.generatedAt);
  const { games: archived } = archiveGames(0, now, out.games || [], namedAt);
  const { games: all } = withFeed(archived, 0, now);
  const base = OVR.dropStaleRenames(out.players.filter((p) => !(p.carried && !p.profileAt) && !p.discovered)).players;
  base.push(...OVR.carriedDrivers(base, EARLIER.players));
  const seasonFrom = cur?.start ? day(cur.start) : 0;
  for (const d of stale) {
    const asOf = Math.min(day(d) + 864e5, now);
    const players = JSON.parse(JSON.stringify(base)), before = all.filter((g) => g.at < asOf);
    players.push(...OVR.discoveredDrivers(players, before, seasonFrom, out.excluded || []));
    applyRanked(players, before, asOf, namedAt);
    const nameNow = (p) => currentName(p.player, namedAt), rated = tournamentsAsOf(players, asOf, nameNow).ratings, snap = {};
    for (const p of players) {
      // Same row as history.ps1; a tournament counts only once it had been played by then
      const tk = rated.get(nameNow(p).toLowerCase());
      // Under the name the driver had that day, as a day saved then has it
      snap[book.nameAt(currentName(p.player, namedAt), Math.min(asOf, namedAt))] = [p.rankedOverall ?? null, p.m1_skill ?? null, p.m2_skill ?? null, p.m3_skill ?? null, p.m1_rating ?? null, p.m2_rating ?? null,
        p.m3_rating ?? null, OVR.VERSION, tk?.ovr ?? null, p.m1_games ?? null, p.m2_games ?? null, p.m3_games ?? null, tk?.ovrWeight ?? null, tk?.ovrAt ?? null];
    }
    hist[d] = snap;
    console.log(`History: ${d} re-scored with model ${OVR.VERSION} (${players.filter((p) => p.rankedOverall != null).length} drivers rated).`);
  }
  const keep = Object.fromEntries(Object.keys(hist).sort().slice(-90).map((d) => [d, hist[d]]));
  fs.writeFileSync(histFile, JSON.stringify(keep));
} else {
  const outFile = args[0];
  if (!outFile) { console.error('Usage: node build/pipeline/rescore.js <output.json>  |  --season <ended season id>'); process.exit(1); }
  const out = JSON.parse(fs.readFileSync(path.join(__dirname, 'last-full.json'), 'utf8').replace(/^﻿/, ''));
  if (out.mode !== 'full' || !Array.isArray(out.players)) throw new Error('last-full.json has no full collection to re-score');
  const asOf = Date.parse(out.generatedAt);
  // Model 11: games from every season; each driver's last 50 / 70 count back from the collection's time
  const { games: archived, added } = archiveGames(0, asOf + 1, out.games || [], asOf);
  const { games, joined, added: fromFeed } = withFeed(archived, 0, asOf + 1);
  // Earlier rows saved by an older re-score are replaced, then drivers from earlier seasons not on a top board are added
  // Earlier seasons' drivers with a profile read (profileAt) keep their row; carriedDrivers fills in the rest
  out.players = out.players.filter((p) => !(p.carried && !p.profileAt) && !p.discovered);
  // A driver who renamed has one row: an older row under one of their names goes (Jester -> NotJEster -> Jester kept both)
  { const st = OVR.dropStaleRenames(out.players);
    if (st.dropped.length) { const gone = new Set(st.dropped); out.players = st.players; out.robots = (out.robots || []).filter((r) => !gone.has(r.player)); console.log(`Dropped stale rows under old names: ${st.dropped.join(', ')}`); } }
  out.players.push(...OVR.carriedDrivers(out.players, EARLIER.players));
  // Model 39: everyone else with 100+ games in hand too
  const cur = season.seasons.find((s) => String(s.id) === String(season.current));
  out.players.push(...OVR.discoveredDrivers(out.players, games, cur?.start ? day(cur.start) : 0, out.excluded || []));
  applyRanked(out.players, games, asOf);
  OVR.handRecords(out.players, games);
  out.upsets = OVR.weeklyUpsets(out.players, games, asOf);
  if (Array.isArray(out.tournament)) out.tournament = EVENTS_OVR.rerate(out.tournament, tournamentsAsOf(out.players, asOf, (p) => currentName(p.player, asOf)));
  // Partners and matchups from the games for drivers without a People tab read (found, discovered, earlier seasons)
  out.teammates = (out.teammates || []).filter((r) => !r.fromGames); out.rivals = (out.rivals || []).filter((r) => !r.fromGames);
  { const hasT = new Set(out.teammates.map((r) => r.player)), hasR = new Set(out.rivals.map((r) => r.player));
    const fg = OVR.peopleFromGames(out.players.map((p) => p.player).filter((n) => !hasT.has(n) || !hasR.has(n)), games);
    out.teammates.push(...fg.teammates.filter((r) => !hasT.has(r.player))); out.rivals.push(...fg.rivals.filter((r) => !hasR.has(r.player))); }
  fs.writeFileSync(outFile, JSON.stringify(out));
  console.log(`Re-scored ${out.players.length} drivers (${out.players.filter((p) => p.carried).length} from earlier seasons, ${out.players.filter((p) => p.discovered).length} found in the games) as of ${out.generatedAt} with model ${OVR.VERSION}: ${games.length} games (${added} from the archive; feed stats on ${joined}, ${fromFeed} more from the feed).`);
}
