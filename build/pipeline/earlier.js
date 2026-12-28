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
  // (ovr.js nameBook), and a stale row under a driver's earlier name doesn't count as a current name (dropStaleRenames)
  const OVR = require('./ovr');
  const current = OVR.dropStaleRenames(read(path.join(root, 'data', 'players.json'))).players;
  const meta = read(path.join(root, 'data', 'meta.json')), readAt = Date.parse(meta.fullAt || meta.generatedAt || '') || undefined;
  // A name can pass from one driver to another, so every name is read as of its time: an ended season's rows at its end
  const endOf = (id) => { const s = season.seasons.find((x) => String(x.id) === String(id)); return s && s.ended ? Date.parse(s.ended + 'T00:00:00Z') : Infinity; };
  const past = ids.filter((id) => id !== String(season.current));
  const book = OVR.nameBook({ rows: current, at: readAt }, past.map((id) => ({ rows: byId[id], at: endOf(id) })));
  const currentName = (name, at) => book.resolve(name, at);
  // Earlier seasons only (the current one is being scored), newest first, under current names. savedName and savedAt let the
  // collector name them again once it has read this run's profiles.
  const players = past.slice().reverse()
    .flatMap((id) => byId[id].map((p) => ({ ...p, player: currentName(p.player, endOf(id)), savedName: p.player, savedAt: endOf(id) })));
  return { season, book, currentName, endOf, players };
}

module.exports = { earlierSeasons };
