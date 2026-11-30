/* Driver OVR shared by collection, snapshot upgrades and the site. */
(() => {
  const VERSION = 7;
  const MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
  const rankedModeWeights = { '1v1': 0.40, '2v2': 0.30, '3v3': 0.30 };
  const rankedWeight = 0.70;
  const RANKED_HALF_LIFE = 7;
  const TOURNAMENT_HALF_LIFE = 30;
  const actionWeights = (mode) => mode === '1v1'
    ? { points: 0.45, blocks: 0.35, feeds: 0.20 }
    : { points: 0.50, blocks: 0.30, feeds: 0.20 };
  const neutral = 75;
  const bounded = (v) => Math.max(40, Math.min(99, v));
  const round = (v) => v == null ? null : Math.round(v * 10) / 10;
  const observed = (v) => Number.isFinite(v) && v >= 0;
  const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const key = (name) => name.toLowerCase();
  const recency = (at, asOf, halfLife) => Number.isFinite(at) && at > 0 && Number.isFinite(asOf)
    ? 2 ** (-Math.max(0, asOf - at) / (864e5 * halfLife)) : 1;

  function weighted(values) {
    let sum = 0, weight = 0;
    for (const [value, w] of values) {
      if (!Number.isFinite(value) || !Number.isFinite(w) || !(w > 0)) continue;
      sum += value * w;
      weight += w;
    }
    return weight ? sum / weight : null;
  }

  function standardize(values, minSpread) {
    if (!values.length) return () => neutral;
    const center = mean(values);
    const spread = Math.max(minSpread, Math.sqrt(mean(values.map((v) => (v - center) ** 2))));
    return (v) => bounded(neutral + 10 * (v - center) / spread);
  }

  function groupBy(rows, field) {
    const grouped = new Map();
    for (const row of rows) {
      const id = row[field];
      if (!grouped.has(id)) grouped.set(id, []);
      grouped.get(id).push(row);
    }
    return grouped;
  }

  function robotAdjustedScoring(observations) {
    const paired = observations.filter((r) => r.robot != null);
    const center = weighted(paired.map((r) => [r.points, r.weight]));
    const drivers = groupBy(paired, 'driver');
    const robots = groupBy(paired, 'robot');
    const switchers = new Set([...drivers].filter(([, rows]) => new Set(rows.map((r) => r.robot)).size > 1).map(([id]) => id));
    const supported = new Map([...robots].filter(([, rows]) => rows.length >= 4 &&
      new Set(rows.map((r) => r.driver)).size >= 2 && rows.some((r) => switchers.has(r.driver))));

    // Fit driver and robot effects separately. Sparse groups are pulled toward the mode average.
    const driverEffect = new Map(), robotEffect = new Map();
    const fit = (rows, peer, peerKey, prior) => weighted([
      [0, prior], ...rows.map((r) => [r.points - center - (peer.get(r[peerKey]) ?? 0), r.weight])
    ]);
    for (let pass = 0; pass < 16; pass++) {
      for (const [id, rows] of drivers) driverEffect.set(id, fit(rows, robotEffect, 'robot', 6));
      for (const [id, rows] of supported) robotEffect.set(id, fit(rows, driverEffect, 'driver', 12));
    }

    return new Map([...groupBy(observations, 'driver')].map(([id, rows]) => {
      const adjusted = rows.filter((r) => robotEffect.has(r.robot));
      const baseline = (r) => Math.max(0, center + robotEffect.get(r.robot));
      const adjustedAvg = weighted(adjusted.map((r) => [Math.max(0, r.points - baseline(r) + center), r.weight]));
      return [id, {
        rawAvg: round(weighted(rows.map((r) => [r.points, r.weight]))),
        rawN: rows.length,
        baseline: round(weighted(adjusted.map((r) => [baseline(r), r.weight]))),
        points: adjustedAvg == null ? null : { avg: adjustedAvg, n: adjusted.length, weight: adjusted.reduce((n, r) => n + r.weight, 0) }
      }];
    }));
  }

  const robotId = (v) => (typeof v === 'number' || typeof v === 'string' && /^\d+$/.test(v)) &&
    Number.isSafeInteger(Number(v)) && Number(v) > 0 ? String(Number(v)) : null;

  function completeGame(game, size) {
    const { A, B, y } = game;
    return [0, 0.5, 1].includes(y) && Array.isArray(A) && Array.isArray(B) &&
      A.length === size && B.length === size && [...A, ...B].every((n) => typeof n === 'string' && n.trim()) &&
      new Set([...A, ...B].map(key)).size === 2 * size;
  }

  function rateMode(mode, drivers, games, timing = {}) {
    const weights = actionWeights(mode);
    const metrics = Object.keys(weights);
    const ratingField = standardize(drivers.map((d) => d.rating).filter(observed), 100);
    const fields = Object.fromEntries(metrics.map((metric) => [
      metric, standardize(drivers.map((d) => d.actions?.[metric]?.avg).filter(observed), metric === 'points' ? 50 : 1)
    ]));
    const rows = new Map();
    const strength = new Map();
    for (const d of drivers) {
      const actions = {};
      const rating = observed(d.rating) ? ratingField(d.rating) : null;
      const start = timing.shrinkToRating ? (rating ?? neutral) : neutral;
      for (const metric of metrics) {
        const sample = d.actions?.[metric];
        const weight = sample?.weight ?? sample?.n;
        actions[metric] = observed(sample?.avg) && sample.n > 0 ? {
          avg: round(sample.avg), n: sample.n,
          score: round(start + (fields[metric](sample.avg) - start) * weight / (weight + 5))
        } : null;
      }
      const action = weighted(metrics.map((m) => [actions[m]?.score, weights[m]]));
      const priorShare = timing.fillMissingRankedActions ? metrics.reduce((sum, m) => sum + (actions[m] ? 0 : weights[m]), 0) : 0;
      const prior = priorShare > 0 ? rating ?? neutral : null;
      const startingOvr = priorShare > 0 && (action != null || rating != null)
        ? round(weighted(metrics.map((m) => [actions[m]?.score ?? prior, weights[m]])))
        : round(action) ?? rating;
      const name = key(d.name);
      strength.set(name, (timing.fillMissingRankedActions ? startingOvr : action ?? rating) ?? neutral);
      rows.set(name, { actions, action: round(action), startingOvr, prior, priorShare, residual: 0, expected: 0, games: 0, weight: 0 });
    }

    const seen = new Set();
    for (const game of games) {
      if (!game.id || seen.has(game.id) || !completeGame(game, Number(mode[0]))) continue;
      seen.add(game.id);
      const [a, b] = [game.A, game.B].map((side) => side.map(key));
      const weight = recency(game.at, timing.asOf, timing.halfLife ?? RANKED_HALF_LIFE);
      const averageStrength = (side) => mean(side.map((n) => strength.get(n) ?? neutral));
      const pA = 1 / (1 + Math.exp((averageStrength(b) - averageStrength(a)) / 10));
      for (const [side, result, expected] of [[a, game.y, pA], [b, 1 - game.y, 1 - pA]]) {
        for (const name of side) {
          const row = rows.get(name);
          if (!row) continue;
          row.games++;
          row.weight += weight;
          row.residual += (result - expected) * weight;
          row.expected += expected * weight;
        }
      }
    }
    for (const row of rows.values()) {
      row.adjustment = row.weight ? round(30 * row.residual / (row.weight + 8)) : null;
      row.expected = row.weight ? round(100 * row.expected / row.weight) : null;
      if (row.startingOvr == null && row.games) row.startingOvr = neutral;
      row.ovr = row.startingOvr == null ? null : round(bounded(row.startingOvr + (row.adjustment ?? 0)));
    }
    return rows;
  }

  function rankedModes(players, games, asOf) {
    return Object.fromEntries(MODES.map(([mode, k]) => {
      const modeGames = games.filter((g) => g.mode === mode && completeGame(g, Number(mode[0])));
      const observations = [], seen = new Set(), blocks = new Map();
      for (const g of modeGames) {
        if (!g.id || seen.has(g.id)) continue;
        seen.add(g.id);
        const weight = recency(g.at, asOf, RANKED_HALF_LIFE);
        const roster = new Set([...g.A, ...g.B].map(key));
        const counted = new Set();
        for (const [name, count] of g.playerBlocks || []) {
          const driver = key(name);
          if (!roster.has(driver) || counted.has(driver) || !Number.isSafeInteger(count) || count < 0) continue;
          counted.add(driver);
          const sample = blocks.get(driver) ?? { total: 0, weight: 0, n: 0 };
          sample.total += count * weight;
          sample.weight += weight;
          sample.n++;
          blocks.set(driver, sample);
        }
        const scores = mode === '1v1'
          ? (Array.isArray(g.score) && g.score.length === 2 ? [[g.A[0], g.score[0]], [g.B[0], g.score[1]]] : [])
          : (g.teamPoints || []);
        if (!Array.isArray(scores) || scores.length !== 2 * Number(mode[0]) ||
          !scores.every((row) => Array.isArray(row) && typeof row[0] === 'string' && observed(row[1]))) continue;
        if (new Set(scores.map(([name]) => key(name))).size !== roster.size ||
          !scores.every(([name]) => roster.has(key(name)))) continue;
        const robots = new Map((g.robots || []).map(([name, team]) => [key(name), robotId(team)]));
        for (const [name, score] of scores) {
          const driver = key(name);
          observations.push({ driver, robot: robots.get(driver), points: score, weight });
        }
      }
      const scoring = robotAdjustedScoring(observations);
      const drivers = players.filter((p) => p[k + 'games'] >= 5).map((p) => {
        const id = key(p.player);
        const sample = blocks.get(id);
        const actions = { points: scoring.get(id)?.points };
        if (sample?.weight) actions.blocks = { avg: sample.total / sample.weight, n: sample.n, weight: sample.weight };
        return { name: p.player, rating: p[k + 'rating'], actions };
      });
      return [k, { scoring, rated: rateMode(mode, drivers, modeGames, {
        asOf, halfLife: RANKED_HALF_LIFE, shrinkToRating: mode !== '1v1', fillMissingRankedActions: true
      }) }];
    }));
  }

  function applyRanked(players, games, asOf = Date.now()) {
    const modes = rankedModes(players, games, asOf);
    for (const p of players) {
      p.wv = VERSION;
      p.inactivityPenalty = null;
      for (const [mode, k] of MODES) {
        const name = key(p.player);
        const row = modes[k].rated.get(name);
        const scoring = row ? modes[k].scoring.get(name) : null;
        p[k + 'skill'] = row?.ovr ?? null;
        p[k + 'startingOvr'] = round(row?.startingOvr);
        p[k + 'baselineOvr'] = row?.ovr == null ? null : round(row.prior);
        p[k + 'baselineOvrShare'] = row?.ovr == null ? null : row.priorShare;
        p[k + 'action'] = row?.action ?? null;
        p[k + 'pointsScore'] = row?.actions.points?.score ?? null;
        p[k + 'pointsScoreShare'] = row?.actions.points ? actionWeights(mode).points : null;
        p[k + 'pointsAvg'] = scoring?.rawAvg ?? null;
        p[k + 'pointsN'] = scoring?.rawN ?? 0;
        p[k + 'pointsAdjustedAvg'] = row?.actions.points?.avg ?? null;
        p[k + 'pointsAdjustedN'] = row?.actions.points?.n ?? 0;
        p[k + 'robotBaseline'] = scoring?.baseline ?? null;
        p[k + 'blocksScore'] = row?.actions.blocks?.score ?? null;
        p[k + 'blocksScoreShare'] = row?.actions.blocks ? actionWeights(mode).blocks : null;
        p[k + 'blocksAvg'] = row?.actions.blocks?.avg ?? null;
        p[k + 'blocksN'] = row?.actions.blocks?.n ?? 0;
        p[k + 'feedsScore'] = row?.actions.feeds?.score ?? null;
        p[k + 'resultAdjustment'] = row?.adjustment ?? null;
        p[k + 'resultGames'] = row?.games ?? 0;
        p[k + 'oppExp'] = row?.expected ?? null;
        p[k + 'oppExpGames'] = row?.games ?? 0;
      }
      p.rankedOverall = rankedOverall(p);
    }
    rankPositions(players);
  }

  function rankPositions(players) {
    for (const [, k] of MODES) {
      const ranks = players.filter((p) => p[k + 'skill'] != null).sort((a, b) =>
        b[k + 'skill'] - a[k + 'skill'] || (b[k + 'rating'] ?? 0) - (a[k + 'rating'] ?? 0) ||
        a.player.localeCompare(b.player));
      players.forEach((p) => { p[k + 'rank'] = null; });
      ranks.forEach((p, i) => { p[k + 'rank'] = i + 1; });
    }
  }

  function rankedOverall(player) {
    return round(weighted(MODES.map(([mode, k]) => [player[k + 'skill'], rankedModeWeights[mode]])));
  }

  function overall(ranked, tournament) {
    return round(weighted([[ranked, rankedWeight], [tournament, 1 - rankedWeight]]));
  }

  const api = { VERSION, MODES, rankedModeWeights, rankedWeight, RANKED_HALF_LIFE, TOURNAMENT_HALF_LIFE, actionWeights, observed, completeGame, robotId, robotAdjustedScoring,
    rateMode, applyRanked, rankPositions, rankedOverall, overall, weighted, round, recency };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.FP_OVR = api;
})();
