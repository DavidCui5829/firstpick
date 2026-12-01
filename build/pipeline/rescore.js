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
const day = (d) => Date.parse(d + 'T00:00:00Z');

// Games from the archive between two times (from inclusive, to exclusive), plus any extra games already in hand
function archiveGames(from, to, extra = []) {
  const games = new Map(extra.map((g) => [g.id, g]));
  let added = 0;
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) {
      const d = day(f.slice(0, 10));
      if (d + 864e5 <= from || d >= to) continue;
      for (const r of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) {
        const g = OVR.archiveGame(r);
        if (g && !games.has(g.id) && g.at >= from && g.at < to) { games.set(g.id, g); added++; }
      }
    }
  }
  return { games: [...games.values()], added };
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
  OVR.applyRanked(players, games, asOf);
  fs.writeFileSync(file, '[\n' + players.map((p) => JSON.stringify(p)).join(',\n') + '\n]');
  const rated = OVR.MODES.map(([mode, k]) => mode + ' ' + players.filter((p) => p[k + 'skill'] != null).length).join(', ');
  console.log(`Re-scored season ${id} (${players.length} drivers; rated ${rated}) as of ${s.ended} with model ${OVR.VERSION}: ${added} archived games.`);
} else {
  const outFile = args[0];
  if (!outFile) { console.error('Usage: node build/pipeline/rescore.js <output.json>  |  --season <ended season id>'); process.exit(1); }
  const out = JSON.parse(fs.readFileSync(path.join(__dirname, 'last-full.json'), 'utf8').replace(/^﻿/, ''));
  if (out.mode !== 'full' || !Array.isArray(out.players)) throw new Error('last-full.json has no full collection to re-score');
  const cur = season.seasons.find((s) => String(s.id) === String(season.current)) || {};
  const asOf = Date.parse(out.generatedAt);
  const { games, added } = archiveGames(cur.start ? day(cur.start) : 0, asOf + 1, out.games || []);
  OVR.applyRanked(out.players, games, asOf);
  fs.writeFileSync(outFile, JSON.stringify(out));
  console.log(`Re-scored ${out.players.length} drivers as of ${out.generatedAt} with model ${OVR.VERSION}: ${games.length} games (${added} from the archive).`);
}
