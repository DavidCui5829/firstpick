// FRSim's official match feed (api.frsim.com/v1/matches): every match, with each driver's points, blocks and robot, and
// from Dec 1, 2026 their passing (fed). Ranked matches are cached per UTC day in build/feed/<day>.json (one match per line),
// and build/feed/state.json remembers where each day's paging stopped, so a run only asks for what's new.
//
// Older matches aren't marked ranked or room (kind is null), so for those days every complete standard match is kept and
// the scoring tells them apart (likelyRanked in ovr.js: a lineup that plays again within minutes is a private room). From
// Dec 1 the feed marks ranked matches itself. Until model 28 only matches already in the game archive were kept, which
// left out about half of the ranked games before Dec 1 (the archive only has games seen on top drivers' profiles).
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

const MODES = new Set(['1v1', '2v2', '3v3']);
// FRSim marks every match ranked or room from this day on
const MARKED_FROM = Date.UTC(2026, 11, 1);

// Compact form: s = [red total, blue total]; d = [name, side ('r' or 'b'), robot, points, blocks, fed]
export function compactMatch(m) {
  return {
    id: m.id, at: m.at, m: m.mode, k: m.kind ?? null, s: [m.score.red.total, m.score.blue.total],
    d: m.drivers.map((x) => [x.name, x.alliance === 'red' ? 'r' : 'b', x.robot ?? null, x.points ?? null, x.blocked ?? null, x.fed ?? null])
  };
}

// A complete Rebuilt match in a standard mode, nobody left early: ranked, or unmarked (before Dec 1)
export function keepMatch(m) {
  if (!m || m.game !== 'rebuilt' || !MODES.has(m.mode) || m.event || !m.score?.red || !m.score?.blue || !Array.isArray(m.drivers)) return false;
  const size = Number(m.mode[0]);
  if (m.drivers.length !== 2 * size || m.drivers.some((x) => x.left || x.guest || !x.name)) return false;
  if (m.drivers.filter((x) => x.alliance === 'red').length !== size) return false;
  // Casual games (3v3 casual, Dec 26: kind 'room', mode 'casual') never count, and from Dec 1 a match must be marked ranked
  if (m.casual) return false;
  return m.kind === 'ranked' || (m.kind == null && m.at < MARKED_FROM);
}

const nextDay = (day) => new Date(Date.parse(day + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };

// Brings the cache up to date from `start` (the season's first day) to `today`, using get(route) for API requests.
// Returns every cached match of the season, oldest first.
export async function updateFeed({ dir, start, today, known = new Set(), get, log = () => {} }) {
  mkdirSync(dir, { recursive: true });
  const statePath = join(dir, 'state.json');
  const state = readJson(statePath, { days: {} });
  let requests = 0, added = 0;
  for (let day = start; day <= today; day = nextDay(day)) {
    const s = state.days[day] || (state.days[day] = {});
    if (s.done) continue;
    const file = join(dir, day + '.json');
    const have = new Map(readJson(file, []).map((x) => [x.id, x]));
    // The cursor runs on into later days, so a day's paging stops at its first match from the next day
    const end = Date.parse(day + 'T00:00:00Z') + 864e5;
    let route = s.next ? `/matches?after=${encodeURIComponent(s.next)}&limit=100` : `/matches?day=${day}&limit=100`, crossed = false;
    for (;;) {
      const page = await get(route); requests++;
      const list = page.matches || [];
      for (const m of list) {
        if (m.at >= end) { crossed = true; continue; }
        if (!have.has(m.id) && keepMatch(m)) { have.set(m.id, compactMatch(m)); added++; }
      }
      if (crossed) break;
      if (page.next) s.next = page.next;
      if (!list.length || !page.next) break;
      route = `/matches?after=${encodeURIComponent(page.next)}&limit=100`;
    }
    // A past day is complete once its paging reaches the next day or runs dry; today keeps its cursor for the next run
    if (day < today) s.done = true;
    const rows = [...have.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    writeFileSync(file, '[\n' + rows.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n');
  }
  // Only the current season is kept
  for (const f of readdirSync(dir)) {
    const day = f.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}\.json$/.test(f) && day < start) { unlinkSync(join(dir, f)); delete state.days[day]; }
  }
  for (const day of Object.keys(state.days)) if (day < start) delete state.days[day];
  writeFileSync(statePath, JSON.stringify(state, null, 1) + '\n');
  log('match feed:', requests, 'requests,', added, 'new ranked matches');
  return readFeed(dir);
}

// Every match cached in the given feed folders, oldest first, with no API requests. Also reads build/feed-earlier, the
// saved feed for earlier seasons' days.
export function readFeed(...dirs) {
  const all = [];
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort()) all.push(...readJson(join(dir, f), []));
  }
  // One copy of each match, even if an older cache holds a match in two day files
  return [...new Map(all.map((m) => [m.id, m])).values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
}
