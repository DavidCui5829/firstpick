// Runs the First Pick collector in a hidden Chrome on GitHub's servers, signed out (FRSim's leaderboards, profiles and
// events are all public), and writes the collector output to a file for build/update.ps1 -From.
//   node build/cloud/collect.mjs <full|light> <output.json>
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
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
  await page.evaluate(([m, start, replayCache, eventReplayCache]) => {
    window.FP_SEASON_START = start;
    window.FP_COLLECT(m, replayCache, eventReplayCache);
  }, [mode, cur.start || null, replayCache, eventReplayCache]);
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
} finally {
  await browser.close();
}
