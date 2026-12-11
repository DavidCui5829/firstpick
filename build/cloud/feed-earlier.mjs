// Earlier seasons' ranked matches from FRSim's official match feed (api.frsim.com/v1/matches), with each driver's points,
// blocks and robot. The feed reaches back to the first day of the game archive, but build/feed keeps the current season
// only, so ended seasons' days are cached here, in build/feed-earlier/<day>.json, in the same compact form. An ended
// season doesn't change, so a finished day is never asked for again.
//   node build/cloud/feed-earlier.mjs        (uses FRSIM_API_KEY when it is set)
// Older matches aren't marked ranked: every complete unmarked match is kept (keepMatch in feed.mjs), and scoring treats one
// as ranked unless the same lineup played again within minutes (likelyRanked in ovr.js). `known` is passed but no longer used.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { updateFeed } from './feed.mjs';

const here = dirname(fileURLToPath(import.meta.url)), build = join(here, '..');
const season = JSON.parse(readFileSync(join(build, 'season.json'), 'utf8'));
const cur = season.seasons.find((s) => s.id === season.current);
const archiveDir = join(build, 'archive', 'ranked');
const days = readdirSync(archiveDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const known = new Set();
for (const f of days) for (const r of JSON.parse(readFileSync(join(archiveDir, f), 'utf8'))) known.add(r.id);
const lastFull = join(here, '..', 'pipeline', 'last-full.json');
if (existsSync(lastFull)) for (const g of JSON.parse(readFileSync(lastFull, 'utf8')).games || []) known.add(g.id);

const key = process.env.FRSIM_API_KEY, UA = 'FirstPick (https://firstpickranking.vercel.app)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let slot = 0;
async function get(route) {
  for (let attempt = 0; ; attempt++) {
    // Well under the 120-a-minute limit
    const wait = Math.max(0, slot - Date.now()); slot = Math.max(Date.now(), slot) + 650; if (wait) await sleep(wait);
    const headers = { 'User-Agent': UA }; if (key) headers.Authorization = 'Bearer ' + key;
    const r = await fetch('https://api.frsim.com/v1' + route, { headers, signal: AbortSignal.timeout(20000) });
    if ((r.status === 429 || r.status >= 500) && attempt < 3) { await sleep((Number(r.headers.get('retry-after')) || 30) * 1000); continue; }
    if (!r.ok) throw new Error('FRSim API ' + route + ' answered ' + r.status);
    return r.json();
  }
}
const start = days[0].slice(0, 10), last = new Date(Date.parse(cur.start + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
const all = await updateFeed({ dir: join(build, 'feed-earlier'), start, today: last, known, get, log: (...a) => console.log(...a) });
console.log(`Earlier seasons' feed, ${start} to ${last}: ${all.length} ranked matches cached (${known.size} archive games known).`);
