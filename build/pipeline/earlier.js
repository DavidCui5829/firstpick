// Saved drivers from earlier seasons, for scoring across seasons (model 11): renamed drivers (old name -> current name)
// and each earlier season's saved rows, newest season first. Used by build/cloud/collect.mjs and build/pipeline/rescore.js.
const fs = require('node:fs');
const path = require('node:path');

function earlierSeasons(root) {
  const season = JSON.parse(fs.readFileSync(path.join(root, 'season.json'), 'utf8'));
  const read = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')) : []);
  const ids = season.seasons.map((s) => String(s.id));
  const byId = Object.fromEntries(ids.map((id) => [id, read(path.join(root, 'seasons', id, 'players.json'))]));
  // FRSim lists a driver's old names in their profile ("was"); games keep the name used at the time
  const aliases = new Map();
  for (const rows of [read(path.join(root, 'data', 'players.json')), ...Object.values(byId)]) {
    for (const p of rows) for (const w of [].concat(p.was || [])) if (typeof w === 'string' && w && w !== p.player) aliases.set(w.toLowerCase(), p.player);
  }
  const currentName = (name) => {
    let n = name;
    for (let i = 0; i < 10 && aliases.has(String(n).toLowerCase()); i++) n = aliases.get(String(n).toLowerCase());
    return n;
  };
  // Earlier seasons only (the current one is being scored), newest first, under current names
  const players = ids.filter((id) => id !== String(season.current)).reverse()
    .flatMap((id) => byId[id].map((p) => ({ ...p, player: currentName(p.player) })));
  return { season, aliases, currentName, players };
}

module.exports = { earlierSeasons };
