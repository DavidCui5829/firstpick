/* Tournament evidence from official FRSim standings and match details. */
(() => {
  const OVR = typeof module === 'object' && module.exports ? require('./ovr') : globalThis.FP_OVR;
  const RESULT = { a: 1, b: 0, tie: 0.5, draw: 0.5 };
  const nameOf = (member) => typeof member === 'string' ? member : member?.name;
  const membersOf = (members) => (members || []).filter((m) => !m?.bot).map(nameOf);
  const usable = (game) => !game.by && !game.forfeit && !game.manual && !game.sim && !game.dq && !game.left;
  const sum = (values) => values.reduce((a, b) => a + b, 0);

  function add(samples, metric, avg, weight, n = 1) {
    if (!OVR.observed(avg) || !(weight > 0)) return;
    const current = samples[metric] ?? { total: 0, weight: 0, n: 0 };
    samples[metric] = { total: current.total + avg * weight, weight: current.weight + weight, n: current.n + n };
  }

  function merge(target, source) {
    for (const [metric, sample] of Object.entries(source)) {
      const prior = target[metric] ?? { total: 0, weight: 0, n: 0 };
      target[metric] = { total: prior.total + sample.total, weight: prior.weight + sample.weight, n: prior.n + sample.n };
    }
  }

  function mean(samples, metric) {
    const sample = samples[metric];
    return sample ? OVR.round(sample.total / sample.weight) : null;
  }

  function playoffGame(eventId, series, game, detailed, sides, size) {
    if (!detailed || detailed.id !== series.id || detailed.qual || detailed.subs?.length || !usable(game) || !game.at) return null;
    const match = (detailed.games || []).find((m) => m.at === game.at &&
      m.score?.length === 2 && game.score?.length === 2 && m.score.every((value, i) => value === game.score[i]));
    if (!match || !Number.isInteger(match.n) || !usable(match) || match.played || match.absent?.length || match.winner !== game.winner) return null;
    const played = { id: eventId + '/' + series.id + '/' + match.n, at: match.at, A: membersOf(sides[0]), B: membersOf(sides[1]), y: RESULT[match.winner] };
    if (!OVR.completeGame(played, size)) return null;
    return { played, breakdown: match.breakdown };
  }

  function rosterKeys(sides) {
    const keys = new Map();
    for (const [side, members] of sides.entries()) for (const member of members) {
      if (member?.bot) continue;
      const name = nameOf(member);
      // A stat key needs a named identity on the official roster. Object order and replay seats can change.
      for (const id of new Set([member?.playerKey, name?.toLowerCase()])) {
        if (!id) continue;
        keys.set(id, keys.has(id) ? null : { name, side });
      }
    }
    return keys;
  }

  // One scored tournament game as saved for later seasons (build/seasons/<n>/eventGames.json) and used by rate()
  function packGame(g, mode) {
    const o = { id: g.id, eventId: g.eventId, mode, at: g.at ?? null, score: g.score, A: g.A, B: g.B, y: g.y };
    if (g.playerPoints?.length) o.playerPoints = g.playerPoints;
    if (g.robots?.length) o.robots = g.robots;
    return o;
  }

  // Games saved for ended seasons ([{ savedAt, games }]) under current names: they carry the names of when they were saved
  function savedGames(files, resolve = (n) => n) {
    return files.flatMap(({ savedAt, games }) => (games || []).map((g) => {
      const cur = (n) => resolve(n, savedAt), pairs = (l) => l.map((x) => (Array.isArray(x) ? [cur(x[0]), ...x.slice(1)] : x));
      return { ...g, A: g.A.map(cur), B: g.B.map(cur), ...(g.playerPoints ? { playerPoints: pairs(g.playerPoints) } : {}), ...(g.robots ? { robots: pairs(g.robots) } : {}) };
    }));
  }

  // Puts new ratings (rate) on saved tournament rows, and adds the OVR-only rows (enrich)
  const RATED = ['ovr', 'ovrRaw', 'ovrPoints', 'ovrWins', 'ovrGames', 'ovrScoringGames', 'ovrWeight', 'ovrAt', 'ovrEventId', 'allSeasons'];
  function rerate(rows, { ratings, names }) {
    const kept = rows.filter((r) => !r.ovrOnly).map((r) => { const o = { ...r }; for (const f of RATED) delete o[f]; return { ...o, ...ratings.get(r.player.toLowerCase()) }; });
    const have = new Set(kept.map((r) => r.player.toLowerCase()));
    return [...kept, ...[...ratings].filter(([k]) => !have.has(k)).map(([k, v]) => ({ ...emptyRow(names.get(k)), ovrOnly: true, ...v }))];
  }

  // Tournament OVR from scored games of any season, all in one fit (model 54). Until then each season was rated apart, with
  // 75 as the average of whoever entered it, so a season with one event couldn't tell a good weekend from a strong driver:
  // a few one-event drivers sat near the top. Three things put it on the ranked scale:
  //   - the scale is set by drivers with a Ranked OVR (rankedOf(name): their Ranked OVR, null without enough games);
  //   - the result is moved so those drivers average the same in tournaments as in ranked;
  //   - a driver's tournament OVR is pulled toward their Ranked OVR (TOURNAMENT_NO_RANKED without one) as if by
  //     TOURNAMENT_RANKED_PULL tournament games, so it takes a record to sit far above or below it.
  // Returns ratings by lower-case name, and names (lower case -> as written).
  function rate(games, { asOf = Date.now(), rankedOf = null } = {}) {
    const halfLife = OVR.TOURNAMENT_HALF_LIFE, list = games.filter((g) => !(g.at > asOf));
    // Weights count back from the latest tournament, not from today, so OVRs don't drift while none is played
    const last = list.reduce((m, g) => Math.max(m, g.at || 0), 0), clock = last ? Math.min(asOf, last) : asOf;
    const names = new Map(), latest = new Map(), byDriver = new Map();
    for (const g of list) for (const n of [...g.A, ...g.B]) {
      const k = n.toLowerCase(), have = latest.get(k); names.set(k, n);
      if (!have || (g.at || 0) > have.at) latest.set(k, { id: g.eventId, at: g.at || 0 });
    }
    const ranked = (k) => { const v = rankedOf ? rankedOf(names.get(k) ?? k) : null; return OVR.observed(v) ? v : null; };
    // Same model as ranked: scoring and points prevented from every scored qualification and playoff game. Block counts
    // stay in the data but aren't shown or counted.
    for (const [mode] of OVR.MODES) {
      const own = list.filter((g) => g.mode === mode);
      if (!own.length) continue;
      const weightOf = (g) => OVR.recency(g.at, clock, halfLife);
      const model = OVR.scoringModel(OVR.scoreRows(own, mode, weightOf), OVR.TOURNAMENT_PRIOR);
      const drivers = [...new Set(own.flatMap((g) => [...g.A, ...g.B].map((n) => n.toLowerCase())))].map((k) => {
        const actions = {}, fit = model?.driver(k);
        if (fit?.points) actions.points = fit.points;
        if (fit?.stops) actions.stops = fit.stops;
        return { name: names.get(k), playsRanked: ranked(k) != null, actions };
      });
      // Model 43: part of the OVR is win strength, who wins qualification and playoff games against those opponents with
      // those partners (a Bradley-Terry fit, aged like the points), so winning tournaments counts and not only scoring
      const winShare = OVR.TOURNAMENT_WIN_WEIGHT ?? 0;
      const win = winShare > 0 ? OVR.winStrength(own, mode, null, weightOf) : null;
      const rows = OVR.rateMode(mode, drivers, own, {
        asOf: clock, halfLife, expected: model ? (g) => model.winChance(g) : null,
        reference: (d) => d.playsRanked, win, winShare, winMatch: true
      });
      for (const [key, row] of rows) {
        if (row.ovr == null) continue;
        if (!byDriver.has(key)) byDriver.set(key, []);
        byDriver.get(key).push({ ...row, recencyWeight: row.weight, weight: OVR.rankedModeWeights[mode],
          pointsOvr: row.startingOvr + (row.adjustment ?? 0) });
      }
    }
    const part = (rows, field) => { const have = rows.filter((r) => Number.isFinite(r[field])); return have.length ? OVR.weighted(have.map((r) => [r[field], r.weight])) : null; };
    const raw = [...byDriver].map(([key, rows]) => ({ key, rows, r: ranked(key), ovr: OVR.weighted(rows.map((r) => [r.ovr, r.weight])), w: sum(rows.map((r) => r.recencyWeight || 0)) }));
    const both = raw.filter((x) => x.r != null && x.w >= OVR.TOURNAMENT_PULL), avg = (v) => sum(v) / v.length;
    const shift = both.length >= 10 ? avg(both.map((x) => x.r)) - avg(both.map((x) => x.ovr)) : 0;
    const K = OVR.TOURNAMENT_RANKED_PULL, moved = (v) => (v == null ? null : OVR.round(v + shift));
    const ratings = new Map(raw.map(({ key, rows, r, ovr, w }) => [key, {
      ovr: OVR.round((w * (ovr + shift) + K * (r ?? OVR.TOURNAMENT_NO_RANKED)) / (w + K)),
      // Before the pull, and its two parts: points added and stopped (with the result adjustment), and win strength
      ovrRaw: moved(ovr), ovrPoints: moved(part(rows, 'pointsOvr')), ovrWins: moved(part(rows, 'winOvr')),
      ovrGames: sum(rows.map((x) => x.games)),
      ovrScoringGames: sum(rows.map((x) => x.actions.points?.n || 0)),
      // Games weighted by recency (a game 21 days before the latest tournament counts half): how much recent tournament
      // evidence the OVR stands on, which sets its share of Overall
      ovrWeight: Math.round(10 * w) / 10,
      ovrAt: clock,
      ovrEventId: latest.get(key)?.id ?? null,
      allSeasons: true
    }]));
    return { ratings, names };
  }

  // rankedOf(name): the driver's Ranked OVR, or null without enough ranked games (see rate). replay.earlierGames: the scored
  // games of earlier seasons' tournaments, under current names.
  async function collect(events, fetchMatch, asOf = Date.now(), replay = {}, rankedOf = null) {
    const halfLife = OVR.TOURNAMENT_HALF_LIFE;
    // Recent tournaments count more (weights halve every TOURNAMENT_HALF_LIFE days), counted back from the latest
    // tournament, not from today, so OVRs don't drift toward average while no tournament is played.
    const timeOf = (t) => typeof t === 'number' ? t : Date.parse(t);
    const ends = events.map(({ event }) => timeOf(event?.ended ?? event?.started)).filter(Number.isFinite);
    const clock = ends.length ? Math.min(asOf, Math.max(...ends)) : asOf;
    const distinct = new Map(events.map((entry) => [entry.id, entry]));
    // Only the latest TOURNAMENT_RECENT tournament days are scored (a tournament's divisions and super finals share its
    // day; all of them since model 42); any older ones still give standings and per-event stats
    const dayOf = ({ event }) => { const t = timeOf(event?.started ?? event?.ended); return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : ''; };
    const recentDays = new Set([...new Set([...distinct.values()].map(dayOf))].sort().reverse().slice(0, OVR.TOURNAMENT_RECENT ?? 3));
    const jobs = [...distinct.values()].flatMap(({ id, event }) => (event.bracket?.series || [])
      .filter((s) => s.games?.some(usable)).map((s) => [id, s.id]));
    const details = new Map();
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(jobs.length, 6) }, async () => {
      while (next < jobs.length) {
        const [id, sid] = jobs[next++];
        const detail = await Promise.resolve().then(() => fetchMatch(id, sid)).catch(() => null);
        if (detail) details.set(id + '/' + sid, detail);
      }
    }));

    // Own points (Dec 8, model 46): FRSim gives each driver one average over their qualification games (avgOwn), not points
    // per game. A tournament day's averages (its divisions together, weighted by games) split every scored game's alliance
    // total among its drivers, as feed points do in ranked, so the points fit knows who scored. Before, it saw alliance totals
    // only, and a fixed playoff alliance shared its scoring: Kaiju_Jones averaged 660 at Subzero, more than EinSteiner3
    // (614), ambro (620) and NV_ (643), yet had the lowest points part of them (81.3 vs 85.7-87).
    const ownByDay = new Map();
    if (OVR.TOURNAMENT_OWN_SPLIT) for (const entry of distinct.values()) {
      const day = dayOf(entry), m = ownByDay.get(day) ?? new Map();
      ownByDay.set(day, m);
      for (const row of entry.event?.rankings || []) {
        if (!row.name || row.bot || !OVR.observed(row.avgOwn) || !(row.played > 0)) continue;
        const k = row.name.toLowerCase(), c = m.get(k) ?? { total: 0, n: 0 };
        m.set(k, { total: c.total + row.avgOwn * row.played, n: c.n + row.played });
      }
    }

    const qualifications = new Map(), playerEvents = new Map(), playoffs = new Map();
    const rated = new Map(), replayGroups = [], eventAt = new Map();
    for (const { id, mode, event } of distinct.values()) {
      const size = Number(mode[0]);
      if ((event.config?.game && event.config.game !== 'rebuilt') || !OVR.MODES.some(([m]) => m === mode)) continue;
      const bucket = rated.get(mode) ?? { drivers: new Map(), games: [] };
      rated.set(mode, bucket);
      const eventPlayers = new Map();
      const matches = [];
      const named = (name) => {
        const key = name.toLowerCase();
        if (!eventPlayers.has(key)) eventPlayers.set(key, { name, samples: {}, qual: {}, playoff: {} });
        return eventPlayers.get(key);
      };
      const scored = recentDays.has(dayOf({ event })), own = ownByDay.get(dayOf({ event }));
      const record = (game) => {
        if (!OVR.completeGame(game, size)) return;
        // scoreRows splits a side by these only when every driver on it has one; otherwise that side stays one total
        const split = own ? [...game.A, ...game.B].map((n) => [n, own.get(n.toLowerCase())]).filter(([, c]) => c).map(([n, c]) => [n, c.total / c.n]) : [];
        if (split.length) game.playerPoints = split;
        if (scored) bucket.games.push(game);
        if (game.at && Array.isArray(game.score) && game.score.length === 2 && game.score.every(OVR.observed)) matches.push(game);
        for (const name of [...game.A, ...game.B]) named(name);
      };

      for (const row of event.rankings || []) {
        if (!row.name || row.bot || !OVR.observed(row.played) || row.played === 0) continue;
        const player = named(row.name);
        // The standings give one average per driver over the matches they played, so it counts as that many games
        const weight = OVR.recency(timeOf(event.ended ?? event.started), clock, halfLife);
        add(player.qual, 'points', row.avgOwn, weight * row.played, row.played);
        add(player.qual, 'blocks', row.avgBlocked, weight * row.played, row.played);
        qualifications.set(id + '/' + row.name.toLowerCase(), {
          ownPoints: mean(player.qual, 'points'), frsimBlocks: mean(player.qual, 'blocks')
        });
      }
      for (const q of event.quals || []) {
        if (!q.id || !usable(q)) continue;
        const others = new Map((q.subs || []).map(({ out, in: replacement }) => [out, replacement]));
        if ((q.absent || []).some((n) => !others.has(n))) continue;
        const roster = (side) => membersOf(side).map((n) => others.get(n) ?? n);
        record({ id: id + '/' + q.id, eventId: id, seriesId: q.id, mode, qual: true,
          at: q.at, score: q.score, A: roster(q.red), B: roster(q.blue), y: RESULT[q.result] });
      }
      for (const series of event.bracket?.series || []) {
        const detail = details.get(id + '/' + series.id);
        const sides = [detail?.a?.members || [], detail?.b?.members || []];
        const keys = rosterKeys(sides);
        const seriesStats = [[], []];
        const counted = new Set();
        for (const game of series.games || []) {
          const result = playoffGame(id, series, game, detail, sides, size);
          if (!result || counted.has(result.played.id)) continue;
          counted.add(result.played.id);
          record({ ...result.played, eventId: id, seriesId: series.id, mode, score: game.score });
          const weight = OVR.recency(result.played.at, clock, halfLife);
          const validScores = [0, 1].every((i) => {
            const stats = result.breakdown?.[i];
            if (!stats || !OVR.observed(stats.total) || stats.total !== game.score[i]) return false;
            if (![stats.autoFuel, stats.towerAuto, stats.teleFuel, stats.towerTele].every(OVR.observed)) return false;
            return true;
          });
          if (validScores) result.breakdown.forEach((stats, i) => {
            seriesStats[i].push([stats.autoFuel + stats.towerAuto, stats.teleFuel + stats.towerTele]);
          });
          for (const [field, metric] of [['points', 'points'], ['blocked', 'blocks']]) {
            const countedDrivers = new Set();
            for (const [key, v] of Object.entries(game[field] || {})) {
              const driver = keys.get(key) ?? keys.get(key.toLowerCase());
              if (!driver || !OVR.observed(v)) continue;
              const player = named(driver.name);
              if (countedDrivers.has(player)) continue;
              countedDrivers.add(player);
              add(player.playoff, metric, v, weight);
              if (metric === 'points' && validScores) {
                const total = result.breakdown[driver.side].total;
                if (total > 0) add(player.playoff, 'share', 100 * v / total, weight);
              }
            }
          }
        }
        if (seriesStats[0].length) {
          const averages = seriesStats.map((side) => [0, 1].map((i) => OVR.round(sum(side.map((v) => v[i])) / side.length)));
          playoffs.set(id + '/' + series.id, {
            autoA: averages[0][0], teleA: averages[0][1], autoB: averages[1][0], teleB: averages[1][1], breakdownGames: seriesStats[0].length
          });
        }
      }

      for (const [key, p] of eventPlayers) {
        merge(p.samples, p.qual);
        merge(p.samples, p.playoff);
        if (!bucket.drivers.has(key)) bucket.drivers.set(key, { name: p.name, samples: {} });
        merge(bucket.drivers.get(key).samples, p.samples);
        playerEvents.set(id + '/' + key, {
          playoffOwnPoints: mean(p.playoff, 'points'), playoffPointGames: p.playoff.points?.n ?? 0,
          playoffBlocks: mean(p.playoff, 'blocks'), playoffBlockGames: p.playoff.blocks?.n ?? 0,
          playoffScoringShare: mean(p.playoff, 'share'), playoffShareGames: p.playoff.share?.n ?? 0
        });
      }
      // When the event was played: its last scored game, or the dates the event gives
      const lastGame = Math.max(0, ...bucket.games.filter((g) => g.eventId === id).map((g) => g.at || 0));
      eventAt.set(id, lastGame || Date.parse(event.ended || event.started || 0) || 0);
      const quals = matches.filter((g) => g.qual);
      const playoff = matches.filter((g) => !g.qual);
      // Spread early requests across qualification rounds and the bracket for each division.
      const spread = (games) => [0, 0.25, 0.5, 0.75, 1].map((f) => games[Math.floor(f * (games.length - 1))]).filter(Boolean);
      replayGroups.push([...new Set([...spread(quals), ...spread(playoff), ...quals, ...playoff])]);
    }

    const scoreSamples = [];
    const fingerprint = (game) => JSON.stringify([game.id, game.at, game.mode, game.A, game.B, game.score]);
    const cached = new Map((replay.cache || []).map((row) => [row.match, row]));
    const pending = [];
    for (const group of replayGroups) {
      const uncached = [];
      for (const game of group) {
        const prior = cached.get(fingerprint(game));
        if (prior) scoreSamples.push(prior);
        else uncached.push(game);
      }
      pending.push(uncached);
    }
    if (replay.load) {
      const queue = [], limit = replay.limit ?? 36;
      while (queue.length < limit && pending.some((group) => group.length)) {
        for (const group of pending) if (group.length && queue.length < limit) queue.push(group.shift());
      }
      let cursor = 0;
      await Promise.all(Array.from({ length: Math.min(queue.length, 4) }, async () => {
        while (cursor < queue.length) {
          const game = queue[cursor++];
          const sample = await Promise.resolve().then(() => replay.load(game)).catch(() => null);
          if (sample?.robots?.length) scoreSamples.push({ match: fingerprint(game), mode: game.mode, at: game.at, ...sample });
        }
      }));
    }
    scoreSamples.sort((a, b) => a.match.localeCompare(b.match));
    // Verified replays name the robot each driver used, so those games get robot effects in the points model
    const robotsOf = new Map(scoreSamples.map((sample) => [sample.match, sample.robots]));
    for (const bucket of rated.values()) for (const game of bucket.games) {
      const robots = robotsOf.get(fingerprint(game));
      if (robots?.length) game.robots = robots;
    }

    // Every season's tournaments are rated together (model 54): this season's games and the ones saved for earlier seasons
    const games = [...rated].flatMap(([mode, bucket]) => bucket.games.map((g) => packGame(g, mode)));
    const { ratings, names } = rate([...(replay.earlierGames || []), ...games], { asOf, rankedOf });
    return { ratings, names, games, qualifications, playerEvents, playoffs, scoreSamples };
  }

  const emptyRow = (player) => ({ player, events: 0, points: 0, pointsPerEvent: 0, titles: 0, finals: 0, top4: 0, qualWins: 0, qualLosses: 0,
    playoffWins: 0, playoffLosses: 0, captain: 0, firstPick: 0, secondPick: 0, backup: 0,
    captainTitles: 0, firstPickTitles: 0, secondPickTitles: 0, captainWins: 0, firstPickWins: 0, secondPickWins: 0,
    comebackSeries: 0, lowerBracketWins: 0, lowerBracketTitles: 0, clutchWins: 0, upsetWins: 0 });
  function enrich(out, data) {
    const driverKey = (row) => row.eventId + '/' + row.player.toLowerCase();
    const tournament = out.tournament.map((r) => ({ ...r, ...data.ratings.get(r.player.toLowerCase()) }));
    const seen = new Set(tournament.map((r) => r.player.toLowerCase()));
    const qualificationRows = new Map();
    for (const r of out.eventQuals) {
      const key = r.player.toLowerCase();
      if (!qualificationRows.has(key)) qualificationRows.set(key, []);
      qualificationRows.get(key).push(r);
    }
    // Drivers whose tournaments were all in earlier seasons: a row with only the OVR (their results are in those seasons)
    const played = new Set([...seen, ...qualificationRows.keys()]);
    for (const [key, rating] of data.ratings) if (!played.has(key) && data.names?.get(key)) tournament.push({ ...emptyRow(data.names.get(key)), ovrOnly: true, events: 0, ...rating });
    // Tournament OVR also covers drivers who played qualification games and missed the playoff draft.
    for (const [key, rows] of qualificationRows) {
      const rating = data.ratings.get(key);
      if (!rating || seen.has(key)) continue;
      const best = rows.reduce((a, b) => a.rank < b.rank ? a : b);
      tournament.push({ ...emptyRow(rows[0].player), qualOnly: true,
        events: new Set(rows.map((r) => r.eventId)).size,
        qualWins: sum(rows.map((r) => r.wins || 0)), qualLosses: sum(rows.map((r) => r.losses || 0)),
        bestQualRank: best.rank + ' of ' + best.of, ...rating });
    }
    return {
      tournament,
      eventQuals: out.eventQuals.map((r) => ({ ...r, ...data.qualifications.get(driverKey(r)) })),
      playerEvents: out.playerEvents.map((r) => {
        const sample = data.playerEvents.get(driverKey(r));
        return sample?.playoffPointGames || sample?.playoffBlockGames ? { ...r, ...sample } : r;
      }),
      eventPlayoffs: out.eventPlayoffs.map((r) => ({ ...r, ...data.playoffs.get(r.eventId + '/' + r.seriesId) }))
    };
  }

  const api = { collect, enrich, rate, packGame, savedGames, rerate };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.FP_EVENT_OVR = api;
})();
