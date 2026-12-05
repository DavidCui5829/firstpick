// Saved drivers from earlier seasons, for scoring across seasons (model 11): renamed drivers (old name -> current name)
// and each earlier season's saved rows, newest season first. Used by build/cloud/collect.mjs and build/pipeline/rescore.js.
const fs = require('node:fs');
const path = require('node:path');

function earlierSeasons(root) {
  const season = JSON.parse(fs.readFileSync(path.join(root, 'season.json'), 'utf8'));
  const read = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')) : []);
  const ids = season.seasons.map((s) => String(s.id));
  const byId = Object.fromEntries(ids.map((id) => [id, read(path.join(root, 'seasons', id, 'players.json'))]));
  // FRSim lists a driver's old names in their profile ("was"); games keep the name used at the time. Newer evidence wins
  // (ovr.js aliasMap), and a stale row under a driver's earlier name doesn't count as a current name (dropStaleRenames)
  const OVR = require('./ovr');
  const current = OVR.dropStaleRenames(read(path.join(root, 'data', 'players.json'))).players;
  const aliases = OVR.aliasMap(ids.filter((id) => id !== String(season.current)).flatMap((id) => byId[id]), current);
  const currentName = (name) => {
    let n = name; const seen = new Set();
    while (aliases.has(String(n).toLowerCase()) && !seen.has(String(n).toLowerCase())) { seen.add(String(n).toLowerCase()); n = aliases.get(String(n).toLowerCase()); }
    return n;
  };
  // Earlier seasons only (the current one is being scored), newest first, under current names
  const players = ids.filter((id) => id !== String(season.current)).reverse()
    .flatMap((id) => byId[id].map((p) => ({ ...p, player: currentName(p.player) })));
  return { season, aliases, currentName, players };
}

module.exports = { earlierSeasons };
