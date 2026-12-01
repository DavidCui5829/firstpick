// Re-scores the last full collection (build/pipeline/last-full.json) with the current driver OVR, without collecting again,
// and writes it as collector output for build/update.ps1. Use it after changing the scoring so the saved data matches.
// Scores as of the collection's own time, with this season's games from the game archive up to then.
//   node build/pipeline/rescore.js <output.json>
//   powershell -ExecutionPolicy Bypass -File .\build\update.ps1 -From <output.json> -NoDeploy
const fs = require('node:fs');
const path = require('node:path');
const OVR = require('./ovr');

const outFile = process.argv[2];
if (!outFile) { console.error('Usage: node build/pipeline/rescore.js <output.json>'); process.exit(1); }
const out = JSON.parse(fs.readFileSync(path.join(__dirname, 'last-full.json'), 'utf8').replace(/^﻿/, ''));
if (out.mode !== 'full' || !Array.isArray(out.players)) throw new Error('last-full.json has no full collection to re-score');
const season = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'season.json'), 'utf8'));
const cur = season.seasons.find((s) => String(s.id) === String(season.current)) || {};
const asOf = Date.parse(out.generatedAt);
const start = cur.start ? Date.parse(cur.start + 'T00:00:00Z') : 0;

const games = new Map((out.games || []).map((g) => [g.id, g]));
const dir = process.env.FP_ARCHIVE_DIR || path.join(__dirname, '..', 'archive', 'ranked');
let added = 0;
if (cur.start && fs.existsSync(dir)) {
  for (const f of fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f) && f.slice(0, 10) >= cur.start)) {
    for (const r of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) {
      const g = OVR.archiveGame(r);
      if (g && !games.has(g.id) && g.at >= start && g.at <= asOf) { games.set(g.id, g); added++; }
    }
  }
}
OVR.applyRanked(out.players, [...games.values()], asOf);
fs.writeFileSync(outFile, JSON.stringify(out));
console.log(`Re-scored ${out.players.length} drivers as of ${out.generatedAt} with model ${OVR.VERSION}: ${games.size} games (${added} from the archive).`);
