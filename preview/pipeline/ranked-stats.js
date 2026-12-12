/* Verifies named block counts from the official ranked match-history scoreboard. */
(() => {
  const modeOrder = ['1v1', '2v2', '3v3'];
  const sameSide = (a, b) => a.length === b.length && a.map((n) => n.toLowerCase()).sort().join('\n') ===
    b.map((n) => n.toLowerCase()).sort().join('\n');
  const scorePair = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n) && n >= 0);
  const sameScore = (a, b) => scorePair(a) && scorePair(b) && a[0] === b[0] && a[1] === b[1];

  function officialBlocks(match, detail) {
    if (detail?.id !== match.id || detail.mode !== match.mode || !Number.isFinite(detail.at) ||
      Math.abs(detail.at - match.at) > 1000 || !Array.isArray(detail.players) ||
      detail.players.length !== match.A.length + match.B.length ||
      detail.players.some((p) => typeof p?.name !== 'string' || !p.name)) return null;
    const red = detail.players.filter((p) => p.alliance === 'red').map((p) => p.name);
    const blue = detail.players.filter((p) => p.alliance === 'blue').map((p) => p.name);
    const side = sameSide(match.A, red) && sameSide(match.B, blue) ? 'red'
      : sameSide(match.A, blue) && sameSide(match.B, red) ? 'blue' : null;
    if (!side) return null;
    const other = side === 'red' ? 'blue' : 'red';
    const score = [detail.score?.[side]?.total, detail.score?.[other]?.total];
    if (!scorePair(score) || (match.score != null && !sameScore(score, match.score))) return null;
    const result = score[0] === score[1] ? 0.5 : Number(score[0] > score[1]);
    if (result !== match.y) return null;
    const counts = detail.players.filter((p) => Number.isSafeInteger(p.blocked) && p.blocked >= 0)
      .map((p) => [p.name, p.blocked]);
    return counts.length ? { counts, score } : null;
  }

  function cachedBlocks(game, prior) {
    if (prior?.mode !== game.mode || Math.abs(prior.at - game.at) > 1000 ||
      !Array.isArray(prior.playerBlocks) || !prior.playerBlocks.length || !scorePair(prior.score)) return null;
    const same = sameSide(prior.A, game.A) && sameSide(prior.B, game.B);
    if (!same && !(sameSide(prior.B, game.A) && sameSide(prior.A, game.B))) return null;
    const score = same ? prior.score : prior.score.slice().reverse();
    return game.score == null || sameScore(game.score, score) ? { counts: prior.playerBlocks, score } : null;
  }

  async function collect(games, loadDetail, cache = [], limit = 360) {
    const cached = new Map(cache.map((g) => [g.id, g]));
    const pending = new Map(modeOrder.map((m) => [m, []]));
    for (const game of games) {
      // Games the official match feed already covered need no lookup
      if (!game.id || !Number.isFinite(game.at) || game.at <= 0 || !pending.has(game.mode) || Array.isArray(game.playerBlocks)) continue;
      const prior = cachedBlocks(game, cached.get(game.id));
      if (prior) {
        game.score ??= prior.score;
        game.playerBlocks = prior.counts;
      } else pending.get(game.mode).push(game);
    }
    for (const rows of pending.values()) rows.sort((a, b) => b.at - a.at);
    const queue = [];
    while (queue.length < limit && [...pending.values()].some((rows) => rows.length)) {
      for (const rows of pending.values()) if (rows.length && queue.length < limit) queue.push(rows.shift());
    }
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
      while (next < queue.length) {
        const game = queue[next++];
        const detail = await Promise.resolve().then(() => loadDetail(game.id)).catch(() => null);
        const info = officialBlocks(game, detail);
        if (info) {
          game.score ??= info.score;
          game.playerBlocks = info.counts;
        }
      }
    }));
  }

  const api = { collect, officialBlocks };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.FP_RANKED_STATS = api;
})();
