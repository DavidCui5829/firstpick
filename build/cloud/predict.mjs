// Prediction check, run on GitHub after each full update:
//  1. Scores the games played since the last update against the OVRs the site showed at that update
//     (and, for comparison, against FRSim's rating alone): did the side with the higher OVR win?
//  2. Saves the OVRs the site shows now (read from the freshly built site in a hidden Chrome) for next time.
//   node build/cloud/predict.mjs <collector output.json>
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const dataDir = join(here, '..', 'data');
const snapFile = join(dataDir, 'predict-snapshot.json');
const predFile = join(dataDir, 'predictions.json');
const out = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const now = Date.parse(out.generatedAt) || Date.now();
const version = out.players?.[0]?.wv ?? null;
const KEEP_DAYS = 14;
const MK = { '1v1': 'm1_', '2v2': 'm2_', '3v3': 'm3_' };

// 1. Score games played since the last snapshot
const snap = existsSync(snapFile) ? JSON.parse(readFileSync(snapFile, 'utf8')) : null;
const saved = existsSync(predFile) ? JSON.parse(readFileSync(predFile, 'utf8')) : null;
const pred = saved?.version === version ? saved : { version, since: null, games: [] };
const seen = new Set(pred.games.map((g) => g.id));
let added = 0;
if (snap?.version === version) {
  const mean = (names, k, i) => { const v = names.map((n) => snap.p[n] && snap.p[n][k] && snap.p[n][k][i]).filter((x) => x != null); return v.length === names.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  for (const g of out.games || []) {
    if (seen.has(g.id) || !(g.at > snap.at) || g.at > now || (g.y !== 0 && g.y !== 1)) continue;
    const k = MK[g.mode]; if (!k) continue;
    const oa = mean(g.A, k, 0), ob = mean(g.B, k, 0), ra = mean(g.A, k, 1), rb = mean(g.B, k, 1);
    if (oa == null || ob == null || oa === ob) continue;
    const aWon = g.y === 1;
    pred.games.push({ id: g.id, at: g.at, mode: g.mode, ok: (oa > ob) === aWon ? 1 : 0, okR: ra == null || rb == null || ra === rb ? null : ((ra > rb) === aWon ? 1 : 0), gap: Math.round(Math.abs(oa - ob) * 10) / 10 });
    seen.add(g.id); added++;
  }
  if (!pred.since && pred.games.length) pred.since = Math.min(...pred.games.map((g) => g.at));
}
pred.games = pred.games.filter((g) => g.at > now - KEEP_DAYS * 864e5);
pred.updated = now;
writeFileSync(predFile, JSON.stringify(pred));
const ok = pred.games.reduce((s, g) => s + g.ok, 0);
console.log('prediction check: +' + added + ' games, ' + pred.games.length + ' total, OVR right ' + (pred.games.length ? Math.round(100 * ok / pred.games.length) : '-') + '%');

// 2. Snapshot the OVRs the built site shows now
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const season = JSON.parse(readFileSync(join(here, '..', 'season.json'), 'utf8'));
  await page.goto(pathToFileURL(join(root, 'index.html')).href + '?season=' + encodeURIComponent(season.current) + '#rankings', { waitUntil: 'load' });
  await page.waitForFunction(() => window.FP_DATA && FP_DATA.players && FP_DATA.players.some((p) => p.overall != null), null, { timeout: 60000 });
  const p = await page.evaluate(() => {
    const o = {};
    for (const x of FP_DATA.players) { const r = {}; for (const k of ['m1_', 'm2_', 'm3_']) if (x[k + 'skill'] != null) r[k] = [x[k + 'skill'], x[k + 'rating'] ?? null]; o[x.player] = r; }
    for (const [old, cur] of Object.entries(window.FP_ALIASES || {})) if (o[cur]) o[old] = o[cur];
    return o;
  });
  writeFileSync(snapFile, JSON.stringify({ at: now, version, p }));
  console.log('snapshot saved for', Object.keys(p).length, 'names');
} finally { await browser.close(); }
