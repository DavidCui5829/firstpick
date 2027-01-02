/* Reads the public Rebuilt replay header without downloading the frame data. */
(() => {
  const OVR = typeof module === 'object' && module.exports ? require('./ovr') : globalThis.FP_OVR;
  const MAX_HEADER = 6 * 1024 * 1024;
  const PREFIX = 9;
  const MAX_SKEW = 1000;
  const teamModes = new Set(['2v2', '3v3']);
  const number = (v) => Number.isFinite(v) && v >= 0;
  const names = (list) => (list || []).map((p) => typeof p === 'string' ? p : p?.name);
  const sorted = (side) => side.map((n) => n.toLowerCase()).sort();
  function sameSide(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length ||
      ![...a, ...b].every((n) => typeof n === 'string' && n.length)) return false;
    const other = sorted(b);
    return sorted(a).every((n, i) => n === other[i]);
  }
  const validScore = (score) => Array.isArray(score) && score.length === 2 && score.every(number);
  const sameScore = (a, b) => validScore(a) && validScore(b) && a.every((n, i) => n === b[i]);
  const near = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= MAX_SKEW;

  async function readHeader(response) {
    if (!response.ok || !response.body) return null;
    const reader = response.body.getReader();
    // Read the two variable-length sections without retaining the binary game frames.
    let chunk = new Uint8Array(0), offset = 0;
    const read = async (length) => {
      const bytes = new Uint8Array(length);
      let written = 0;
      while (written < length) {
        if (offset === chunk.length) {
          const next = await reader.read();
          if (next.done) return null;
          chunk = next.value;
          offset = 0;
        }
        const count = Math.min(length - written, chunk.length - offset);
        bytes.set(chunk.subarray(offset, offset + count), written);
        written += count;
        offset += count;
      }
      return bytes;
    };
    try {
      const prefix = await read(PREFIX);
      if (!prefix || String.fromCharCode(...prefix.subarray(0, 4)) !== 'RBRP' || prefix[4] !== 2) return null;
      const length = new DataView(prefix.buffer).getUint32(5, true);
      if (!length || length > MAX_HEADER) return null;
      const bytes = await read(length);
      return bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null;
    } catch {
      return null;
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  function extract(header, game, source) {
    const meta = header?.meta;
    if (meta?.id !== source.replay || meta.kind !== (game.eventId ? 'event' : 'room') || !near(meta.at, game.at) || header.overflow ||
      !Array.isArray(meta.robots) || !Array.isArray(header.metas) || meta.robots.some((p) => !number(p?.id))) return null;
    if (game.eventId && (!meta.official || meta.event?.id !== game.eventId || meta.event.sid !== game.seriesId)) return null;
    const red = meta.robots?.filter((p) => p.alliance === 'red') || [];
    const blue = meta.robots?.filter((p) => p.alliance === 'blue') || [];
    const size = Number(game.mode[0]);
    const sides = source.side === 'red' ? [red, blue] : [blue, red];
    if (!['red', 'blue'].includes(source.side) || meta.robots?.length !== size * 2 ||
      red.length !== size || blue.length !== size || !sameSide(names(sides[0]), game.A) || !sameSide(names(sides[1]), game.B)) return null;
    const final = header.metas?.findLast((frame) => frame?.[1]?.phase === 'done')?.[1];
    const score = [final?.score?.[source.side]?.total, final?.score?.[source.side === 'red' ? 'blue' : 'red']?.total];
    if (!sameScore(score, source.score) || (game.score != null && !sameScore(score, game.score))) return null;
    if (!Array.isArray(final?.drivers) || final.drivers.length !== meta.robots.length || final.drivers.some((r) => !number(r?.robot)) ||
      new Set(meta.robots.map((r) => r.id)).size !== meta.robots.length ||
      new Set(final.drivers.map((r) => r.robot)).size !== final.drivers.length) return null;
    const stats = new Map(final.drivers.map((p) => [p.robot, p.fuel]));
    if (!meta.robots.every((p) => number(stats.get(p.id)))) return null;
    const lineup = [...sides[0], ...sides[1]];
    return { score, points: lineup.map((p) => [p.name, stats.get(p.id)]),
      robots: lineup.flatMap((p) => OVR.robotId(p.team) ? [[p.name, OVR.robotId(p.team)]] : []) };
  }

  function rankedReports(games, profiles) {
    const byId = new Map(games.map((g) => [g.id, g]));
    const reports = [];
    for (const [name, p] of Object.entries(profiles)) {
      for (const r of p?.rebuiltRanked?.recent || []) {
        const g = byId.get(r.game);
        if (!g || r.forfeit || r.mode !== g.mode || r.at !== g.at || !validScore(r.score) ||
          (r.alliance !== 'red' && r.alliance !== 'blue')) continue;
        const mine = [name, ...names(r.mates)], opponents = names(r.opponents);
        const first = sameSide(mine, g.A) && sameSide(opponents, g.B);
        if (!first && !(sameSide(mine, g.B) && sameSide(opponents, g.A))) continue;
        const result = { win: 1, draw: 0.5, loss: 0 }[r.outcome];
        if (result == null || (first ? result : 1 - result) !== g.y) continue;
        const score = first ? r.score : r.score.slice().reverse();
        if (g.score != null && !sameScore(score, g.score)) continue;
        reports.push({ name, p, r, first, score });
      }
    }
    return reports;
  }

  function attachRankedRobots(games, reports) {
    const robots = new Map();
    for (const { name, r } of reports) {
      if (!robots.has(r.game)) robots.set(r.game, new Map());
      const lineup = robots.get(r.game);
      for (const item of [{ name, team: r.team }, ...(r.mates || []), ...(r.opponents || [])]) {
        const robot = OVR.robotId(item.team);
        if (!robot) continue;
        const key = item.name.toLowerCase();
        if (!lineup.has(key)) lineup.set(key, [item.name, robot]);
        else if (lineup.get(key)?.[1] !== robot) lineup.set(key, null);
      }
    }
    for (const game of games) {
      if (robots.has(game.id)) game.robots = [...robots.get(game.id).values()].filter(Boolean);
    }
  }

  function findSources(reports) {
    const found = new Map(), conflicts = new Set();
    for (const { p, r, first, score } of reports) {
      if (!teamModes.has(r.mode)) continue;
      const opponents = names(r.opponents);
      const related = (p.matches?.rebuilt || []).filter((m) => m.ranked && !m.event && near(m.at, r.at) &&
        typeof m.replay === 'string' && /^[a-z0-9]+$/i.test(m.replay) &&
        m.alliance === r.alliance && sameScore([m.scored, m.against], r.score) &&
        sameSide(names(m.mates), names(r.mates)) && sameSide(names(m.foes), opponents));
      if (related.length !== 1) continue;
      const source = { replay: related[0].replay, side: first ? r.alliance : r.alliance === 'red' ? 'blue' : 'red', score };
      const previous = found.get(r.game);
      if (previous && (previous.replay !== source.replay || previous.side !== source.side || !sameScore(previous.score, source.score))) conflicts.add(r.game);
      found.set(r.game, source);
    }
    for (const id of conflicts) found.delete(id);
    return found;
  }

  function cachedPoints(game, prior) {
    if (prior?.at !== game.at || prior.mode !== game.mode || !Array.isArray(prior.teamPoints) ||
      !prior.teamPoints.every((entry) => Array.isArray(entry) && number(entry[1])) ||
      !sameSide(prior.teamPoints.map(([n]) => n), [...game.A, ...game.B])) return null;
    const first = sameSide(prior.A, game.A) && sameSide(prior.B, game.B);
    if (!first && !(sameSide(prior.A, game.B) && sameSide(prior.B, game.A))) return null;
    const score = first ? prior.score : prior.score?.slice().reverse();
    return validScore(score) && (game.score == null || sameScore(score, game.score)) ? { score, points: prior.teamPoints } : null;
  }

  async function collect(games, profiles, loadHeader, cache = [], limit = 24) {
    const reports = rankedReports(games, profiles);
    attachRankedRobots(games, reports);
    const sources = findSources(reports);
    const cached = new Map(cache.map((g) => [g.id, g]));
    const jobs = { '2v2': [], '3v3': [] };
    for (const game of games) {
      if (!teamModes.has(game.mode)) continue;
      const prior = cached.get(game.id), saved = cachedPoints(game, prior);
      if (saved) {
        game.score ??= saved.score;
        game.teamPoints = saved.points;
        game.robots ??= prior.robots;
      }
      if (sources.has(game.id) && (!saved || game.robots?.length !== game.A.length + game.B.length)) jobs[game.mode].push(game);
    }
    for (const rows of Object.values(jobs)) rows.sort((a, b) => b.at - a.at);
    const queue = [];
    while (queue.length < limit && (jobs['2v2'].length || jobs['3v3'].length)) {
      for (const mode of teamModes) if (jobs[mode].length && queue.length < limit) queue.push(jobs[mode].shift());
    }
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(queue.length, 3) }, async () => {
      while (next < queue.length) {
        const game = queue[next++], source = sources.get(game.id);
        const header = await Promise.resolve().then(() => loadHeader(source.replay)).catch(() => null);
        const verified = extract(header, game, source);
        if (verified) {
          game.score ??= verified.score;
          game.teamPoints = verified.points;
          if (verified.robots.length) game.robots = verified.robots;
        }
      }
    }));
  }

  async function tournamentGame(game, loadIndex, loadHeader) {
    const index = await loadIndex(game.eventId, game.seriesId);
    const matches = [];
    for (const entry of index || []) {
      if (entry.event?.id !== game.eventId || entry.event.sid !== game.seriesId || !entry.official || !near(entry.at, game.at) ||
        typeof entry.id !== 'string' || !/^[a-z0-9]+$/i.test(entry.id)) continue;
      for (const side of ['red', 'blue']) {
        const other = side === 'red' ? 'blue' : 'red';
        if (sameScore([entry.score?.[side], entry.score?.[other]], game.score) &&
          sameSide(names(entry.robots?.filter((p) => p.alliance === side)), game.A) &&
          sameSide(names(entry.robots?.filter((p) => p.alliance === other)), game.B)) matches.push({ replay: entry.id, side, score: game.score });
      }
    }
    if (matches.length !== 1) return null;
    return extract(await loadHeader(matches[0].replay), game, matches[0]);
  }

  const api = { readHeader, collect, tournamentGame };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.FP_REPLAY_STATS = api;
})();
