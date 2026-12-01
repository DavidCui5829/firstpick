// Runs the First Pick collector in a hidden Chrome on GitHub's servers, signed out (FRSim's leaderboards, profiles and
// events are all public), and writes the collector output to a file for build/update.ps1 -From.
//   node build/cloud/collect.mjs <full|light> <output.json>
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const mode = process.argv[2] || 'full';
const outFile = process.argv[3] || 'cloud-out.json';
const here = dirname(fileURLToPath(import.meta.url));
const pipe = join(here, '..', 'pipeline');
const season = JSON.parse(readFileSync(join(here, '..', 'season.json'), 'utf8'));
const cur = season.seasons.find((s) => String(s.id) === String(season.current)) || {};
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
let replayCache = [];
const eventReplayCache = [];
for (const kind of ['light', 'full']) {
  try {
    const prior = JSON.parse(readFileSync(join(pipe, 'last-' + kind + '.json'), 'utf8').replace(/^\uFEFF/, ''));
    if (mode === 'full' && kind === 'full') replayCache = (prior.games || []).filter((g) => g.teamPoints || g.playerBlocks);
    eventReplayCache.push(...(prior.eventScoreSamples || []));
  } catch (error) {
    log('Ranked replay cache unavailable:', error.message);
  }
}
// This season's games from the permanent game archive, so scoring sees the whole season rather than each profile's last
// 30 games. FP_ARCHIVE_DIR points elsewhere (the preview refresh reads the live archive that way).
const archive = [];
const archiveDir = process.env.FP_ARCHIVE_DIR || join(here, '..', 'archive', 'ranked');
if (mode === 'full' && cur.start && existsSync(archiveDir)) {
  for (const f of readdirSync(archiveDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f) && f.slice(0, 10) >= cur.start)) {
    try { archive.push(...JSON.parse(readFileSync(join(archiveDir, f), 'utf8'))); } catch (error) { log('archive file skipped:', f, error.message); }
  }
}
log('archive games this season:', archive.length);

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (e) => log('page error:', String(e).slice(0, 200)));
  log('opening rebuilt.frsim.com');
  await page.goto('https://rebuilt.frsim.com/', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(6000);
  // A "new version" card can appear; reload past it
  const restart = page.getByRole('button', { name: /^Restart$/ });
  if (await restart.count()) { await restart.first().click(); await page.waitForTimeout(8000); }
  log('opening Ranked');
  const boardRows = () => page.evaluate(() => document.querySelectorAll("button[title$=\"'s profile\"]").length);
  for (let i = 0; i < 3 && (await boardRows()) < 100; i++) {
    await page.getByText(/^Ranked$/i).first().click({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(6000);
  }
  const n = await boardRows();
  log('board rows:', n);
  if (n < 100) throw new Error('The Ranked leaderboard did not load (rows: ' + n + ')');
  for (const script of ['ovr.js', 'replay-stats.js', 'ranked-stats.js', 'event-ovr.js', 'score.js', 'collect.js']) {
    await page.addScriptTag({ content: readFileSync(join(pipe, script), 'utf8') });
  }
  await page.evaluate(([m, start, replayCache, eventReplayCache, archive]) => {
    window.FP_SEASON_START = start;
    window.FP_COLLECT(m, replayCache, eventReplayCache, archive);
  }, [mode, cur.start || null, replayCache, eventReplayCache, archive]);
  const t0 = Date.now(); let last = '';
  for (;;) {
    await page.waitForTimeout(10000);
    const p = await page.evaluate(() => window.__FP && window.__FP.progress);
    if (p && p.step !== last) { log(p.step); last = p.step; }
    if (p && p.error) throw new Error('Collector error: ' + p.error);
    if (p && p.done) break;
    if (Date.now() - t0 > 25 * 60000) throw new Error('Collector took longer than 25 minutes');
  }
  const out = await page.evaluate(() => window.__FP.out);
  const o = JSON.parse(out);
  // Early in a season the 2v2/3v3 boards can be short; the 1v1 board always has the top 100
  if (!o.boards || !(o.boards['1v1'] || []).length || Object.values(o.boards).flat().length < 50) throw new Error('Leaderboards look incomplete');
  log('board sizes:', Object.entries(o.boards).map(([m, b]) => m + ' ' + b.length).join(', '));
  if (mode === 'full' && !(o.players && o.players.length >= 100)) throw new Error('Too few drivers scored: ' + (o.players || []).length);
  writeFileSync(outFile, out);
  log('saved', outFile, out.length, 'bytes,', (o.players || []).length, 'drivers');

  // Preview refreshes (.github/workflows/preview.yml) set FP_SKIP_ARCHIVE: only the live updates write the game archive,
  // and the preview reads a copy of it through FP_ARCHIVE_DIR.
  if (process.env.FP_SKIP_ARCHIVE) log('game archive skipped (FP_SKIP_ARCHIVE)');
  else {
    // ---------- Game archive ----------
    // Profiles only show each driver's last 30 ranked games, so every game seen on any profile is kept for good in
    // build/archive/ranked/<day>.json (one file per UTC day, one game per line).
    const fromProfile = await page.evaluate(() => Object.values((window.__FP && window.__FP.profiles) || {}).filter(Boolean).map((pr) => ({ name: pr.name, lastOnline: pr.lastOnline || 0, recent: (pr.rebuiltRanked && pr.rebuiltRanked.recent) || [] })));
    const dir = join(here, '..', 'archive', 'ranked'); mkdirSync(dir, { recursive: true });
    const toGames = (name, recent) => recent.filter((g) => g.game && !g.forfeit && Array.isArray(g.score)).map((g) => ({
      // a/b: drivers on each side (a[0] is the profile's driver); ra/rb: the robot (team number) each of them used
      id: g.game, at: g.at, m: g.mode, r: g.outcome, s: g.score, a: [name, ...(g.mates || []).map((x) => x.name)], b: (g.opponents || []).map((x) => x.name),
      ra: [g.team ?? null, ...(g.mates || []).map((x) => x.team ?? null)], rb: (g.opponents || []).map((x) => x.team ?? null), mvp: g.mvp ? name : null }));
    const saveGames = (games) => {
      const byDay = {}; for (const g of games) (byDay[new Date(g.at).toISOString().slice(0, 10)] ||= []).push(g);
      let added = 0;
      for (const [day, list] of Object.entries(byDay)) {
        const f = join(dir, day + '.json'); const have = new Map();
        if (existsSync(f)) for (const g of JSON.parse(readFileSync(f, 'utf8'))) have.set(g.id, g);
        for (const g of list) { const o = have.get(g.id); if (!o) { have.set(g.id, g); added++; } else if (!o.ra && g.ra) have.set(g.id, g); }   // older rows get robots filled in
        const rows = [...have.values()].sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1));
        writeFileSync(f, '[\n' + rows.map((g) => JSON.stringify(g)).join(',\n') + '\n]\n');
      }
      return added;
    };
    const games = fromProfile.flatMap((p) => toGames(p.name, p.recent));
    log('game archive:', saveGames(games), 'new games from', games.length, 'seen on top profiles');

    // ---------- Sweep: every known driver, not just the top boards ----------
    // build/archive/names.json remembers every driver ever seen (name -> [last checked, last online]). Each run reads the
    // public profiles that are due - active drivers (online in the last 36 h) every hour, everyone else every 12 hours -
    // and adds every teammate and opponent in their games to the list, so it spreads to every ranked player. Signed out,
    // public data only. First run gets extra time to grab everything still visible before it drops off.
    const namesFile = join(dir, '..', 'names.json');
    const known = existsSync(namesFile) ? JSON.parse(readFileSync(namesFile, 'utf8')) : {};
    const first = !Object.keys(known).length;
    const addName = (n) => { if (n && typeof n === 'string' && !(n in known)) known[n] = [0, 0]; };
    for (const f of readdirSync(dir)) if (f.endsWith('.json')) for (const g of JSON.parse(readFileSync(join(dir, f), 'utf8'))) [...(g.a || []), ...(g.b || [])].forEach(addName);
    Object.values(o.boards || {}).flat().forEach((r) => addName(r.player));
    (o.playerEvents || []).forEach((r) => addName(r.player));
    const now = Date.now();
    for (const p of fromProfile) known[p.name] = [now, p.lastOnline];
    const due = (n) => { const [ls, lo] = known[n]; return ls + (now - lo < 36 * 3600e3 ? 3600e3 : 12 * 3600e3); };
    const queue = Object.keys(known).filter((n) => due(n) <= now).sort((x, y) => due(x) - due(y));
    // OFF since Nov 30, 2026: FRSim's new public API rules say "Don't use the API to ... copy everyone's profiles", so the
    // sweep of every known driver no longer runs (budget 0). The top-board profiles above are still archived every run.
    const SWEEP_ON = false;
    const budget = SWEEP_ON ? (first ? 18 : 8) * 60000 : 0, ts = Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const API = 'https://reefscape-ws.frsim.com'; let swept = 0, gone = 0; const found = [];
    const worker = async () => {
      while (queue.length && Date.now() - ts < budget) {
        const n = queue.shift();
        try {
          const r = await fetch(API + '/account/profile?name=' + encodeURIComponent(n), { headers: { 'user-agent': 'FirstPick-archive (public profiles)' } });
          if (r.status === 404) { delete known[n]; gone++; continue; }
          if (!r.ok) { await sleep(3000); continue; }
          const pr = (await r.json()).profile; if (!pr) continue;
          if (pr.name && pr.name !== n) { delete known[n]; addName(pr.name); }
          known[pr.name || n] = [Date.now(), pr.lastOnline || 0]; swept++;
          const gs = toGames(pr.name || n, (pr.rebuiltRanked && pr.rebuiltRanked.recent) || []);
          // New names found in these games join this run's queue too, so the sweep keeps spreading while time is left
          for (const g of gs) { found.push(g); for (const x of [...g.a, ...g.b]) if (x && typeof x === 'string' && !(x in known)) { addName(x); queue.push(x); } }
        } catch (e) { await sleep(1000); }
        await sleep(150);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    writeFileSync(namesFile, JSON.stringify(known));
    log('sweep:', swept, 'profiles read,', queue.length, 'still due,', gone, 'gone,', Object.keys(known).length, 'drivers known;', saveGames(found), 'new games');
  }
} finally {
  await browser.close();
}
