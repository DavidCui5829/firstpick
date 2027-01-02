/* Combines every season into one data set. Seasons are no longer shown apart, so the site has one ranking: each mode
   uses a driver's last 75 games in 1v1 and last 150 in 2v2 and 3v3, from any season. Runs before js/runtime.js. */
(function () {
  const sel = window.FP_SEASON_SEL || { id: '1', ids: ['1'] };
  const S = window.FP_S || {};
  // Renamed drivers: FRSim keeps a driver's old names in their profile, with the time each was given up. Every old name is
  // replaced with the current one in every season and list, so a renamed driver shows up once (e.g. AidoPotatoe -> Burgers).
  // A name can pass to someone else (Dec 28: EinSteiner3 became Aiden, and Unethical_Hoops became EinSteiner3), so each
  // season's names are read as of its end (nameBook in pipeline/ovr.js). FP_ALIASES: old name -> current, for search; a name
  // someone has now is never in it.
  const NB = window.FP_OVR;
  const ids = Object.keys(S).sort((a, b) => Number(a) - Number(b)), newest = ids[ids.length - 1];
  const info = ((window.FP_SEASONS && window.FP_SEASONS.seasons) || []);
  const endOf = (id) => { const s = info.find((x) => String(x.id) === String(id)); return id !== newest && s && s.ended ? Date.parse(s.ended + 'T00:00:00Z') : Infinity; };
  const rowsOf = (id) => ((S[id] && S[id].players) || []).filter((p) => p && p.player);
  const readAt = Date.parse(S[newest] && S[newest].meta && S[newest].meta.fullAt) || undefined;
  const BOOK = NB.nameBook({ rows: ids.length ? NB.dropStaleRenames(rowsOf(newest)).players : [], at: readAt },
    [{ rows: Object.entries(window.FP_ALIAS_BASE || {}).map(([o, n]) => ({ player: n, was: [o] })), at: Infinity },
      ...ids.slice(0, -1).map((id) => ({ rows: rowsOf(id), at: endOf(id) }))]);
  const everyName = BOOK.names();
  const renamesAt = (at) => { const m = {}; for (const n of everyName) { const r = BOOK.resolve(n, at); if (r !== n) m[n] = r; } return m; };
  const AL = {};
  for (const n of everyName) if (!BOOK.isCurrent(n)) { const r = BOOK.resolve(n); if (r !== n) AL[n] = r; }
  window.FP_ALIASES = AL;
  {
    const renamedRow = new WeakSet();
    for (const id of ids) {
      const M = renamesAt(endOf(id)); if (!Object.keys(M).length) continue;
      // A plain name is one lookup; only lists ("a, b") and labels ("x: y") are split into names
      const fix = (s) => (M[s] ? M[s] : s.indexOf(',') < 0 && s.indexOf(':') < 0 ? s : s.replace(/[^,:]+/g, (tok) => { const t = tok.trim(); return M[t] ? tok.replace(t, M[t]) : tok; }));
      for (const set of Object.keys(S[id] || {})) {
        const rows = S[id][set]; if (!Array.isArray(rows)) continue;
        // (for...in and writing only what changes: rows have hundreds of fields and most are numbers)
        for (const r of rows) if (r && typeof r === 'object') for (const f in r) { const v = r[f]; if (typeof v === 'string' && f !== 'event' && f !== 'eventId') { const n = fix(v); if (n !== v) { r[f] = n; if (f === 'player') renamedRow.add(r); } } }
        if (set === 'players') {
          // Both names in one season: keep the row saved under the current name (the newer one), else the one with more
          // games, and remember the old name
          const by = new Map();
          for (const r of rows) {
            const g = (r.m1_games || 0) + (r.m2_games || 0) + (r.m3_games || 0), cur = renamedRow.has(r) ? 0 : 1, o = by.get(r.player);
            if (!o || cur > o[2] || (cur === o[2] && g > o[1])) by.set(r.player, [r, g, cur]);
          }
          S[id][set] = [...by.values()].map(([r]) => r);
        }
      }
    }
    // Every row of a renamed driver lists their old names (names on file but not dated are found through AL)
    const olds = {}; const list = (n, o) => { if (o !== n && !(olds[n] = olds[n] || []).includes(o)) olds[n].push(o); };
    for (const [o, n] of Object.entries(AL)) list(n, o);
    for (const id of ids) for (const p of rowsOf(id)) { for (const o of BOOK.oldNames(p.player)) list(p.player, o); if (olds[p.player]) p.was = olds[p.player]; delete p.oldNames; }
  }
  // Ranked games in every season (1v1 + 2v2 + 3v3) under each driver's current name. Only drivers with 100+ in total are
  // ranked. Both names in one season: the row with more games, as above.
  const CAREER = {};
  for (const [id, games] of Object.entries(window.FP_CAREER_BASE || {})) {
    const season = {};
    for (const [name, n] of Object.entries(games || {})) { const cur = BOOK.resolve(name, endOf(id)); season[cur] = Math.max(season[cur] || 0, n || 0); }
    for (const [name, n] of Object.entries(season)) CAREER[name] = (CAREER[name] || 0) + n;
  }
  window.FP_CAREER = CAREER;
  // Seasons scored with older weights (wv below 3) get their mode skill rebuilt from the saved score parts with today's
  // weights (FRSim rating + peak only 5% in total, points scored not counted), then re-spread so 50 = that season's
  // average again. Same weights as pipeline/score.js.
  const WV = 3;
  const W1 = { cRating: 0.04, cPeak: 0.01, cWin: 0.42, cAdj: 0, cH2H: 0.48, cForm: 0.025, cMech: 0, cMvp: 0.025 };
  const WT = { cRating: 0.04, cPeak: 0.01, cWin: 0.20, cAdj: 0.23, cH2H: 0.47, cForm: 0.025, cMech: 0, cMvp: 0.025 };
  for (const id of Object.keys(S)) {
    const L = (S[id] && S[id].players) || []; if (!L.some((p) => (p.wv || 0) < WV)) continue;
    for (const k of ['m1_', 'm2_', 'm3_']) {
      const W = k === 'm1_' ? W1 : WT; const raw = new Map();
      for (const p of L) { if (p.wv >= WV || p[k + 'skill'] == null) continue; let s = 0, w = 0; for (const f in W) { const v = p[k + f]; if (v == null || !W[f]) continue; s += W[f] * v; w += W[f]; } if (w) raw.set(p, s / w); }
      const v = [...raw.values()]; if (v.length < 5) continue;
      const mu = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / v.length) || 1;
      for (const [p, x] of raw) p[k + 'skill'] = Math.max(1, Math.min(99, Math.round(50 + 15 * (x - mu) / sd)));
    }
  }

  // The archive and All Seasons use the same displayed mode scores.
  const st = (a) => { const v = a.filter((x) => x != null && isFinite(x)); if (!v.length) return [0, 1]; const mu = v.reduce((s, x) => s + x, 0) / v.length; const sd = Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / v.length) || 1; return [mu, sd]; };
  /* Madden-style OVR: anyone level with the 2nd-best score is 99; everyone else loses
     6.5 points per standard deviation behind that mark (top 20 ~ high 80s, average ~ high 70s). */
  const scale = (vals) => {
    const v = vals.filter((x) => x != null && isFinite(x)).sort((a, b) => b - a);
    if (!v.length) return () => null;
    const [, sd] = st(v), anchor = v[Math.min(1, v.length - 1)];
    return (x) => (x == null || !isFinite(x) ? null : Math.max(40, Math.min(99, Math.round(99 - 6.5 * (anchor - x) / sd))));
  };
  /* Carried check (2v2 and 3v3): win % and rating go up with every team win, even when strong partners did the work.
     Team-adjusted wins (wins vs what partners' and opponents' ratings predicted) and head-to-head (which splits credit
     between partners) don't. When someone's wins and rating are well above what those two say, the gap is mostly their
     partners, so part of it comes off their mode score. Stored as p.m2_carry / p.m3_carry (points taken off). */
  // Top drivers naturally have win % and rating a bit further from average than the other two, so the gap is measured
  // against what's normal for someone with that win % and rating (a line fitted over all drivers), not against equal.
  const carryFix = (L) => {
    for (const k of ['m2_', 'm3_']) {
      const pts = L.map((p) => {
        const inf = [p[k + 'cWin'], p[k + 'cRating']].filter((x) => x != null), prf = [p[k + 'cAdj'], p[k + 'cH2H']].filter((x) => x != null);
        return p[k + 'skill'] != null && inf.length === 2 && prf.length ? [p, (inf[0] + inf[1]) / 2, prf.reduce((a, b) => a + b, 0) / prf.length] : [p];
      });
      const ok = pts.filter((x) => x.length === 3); if (ok.length < 10) continue;
      const mx = ok.reduce((s, x) => s + x[1], 0) / ok.length, my = ok.reduce((s, x) => s + x[2], 0) / ok.length;
      const slope = ok.reduce((s, x) => s + (x[1] - mx) * (x[2] - my), 0) / (ok.reduce((s, x) => s + (x[1] - mx) ** 2, 0) || 1);
      for (const [p, inf, prf] of pts) {
        if (p._carry && p._carry[k]) continue; (p._carry = p._carry || {})[k] = 1; p[k + 'carry'] = 0; if (inf == null) continue;
        const below = my + slope * (inf - mx) - prf; const pen = Math.min(6, Math.round(Math.max(0, below - 8) * 0.45)); // light: "wins vs expected" (23%) already handles most of it
        if (pen > 0) { p[k + 'carry'] = pen; p[k + 'skill'] = Math.max(1, p[k + 'skill'] - pen); }
      }
    }
  };
  /* 1v1: win rate counts more the more games someone has played (20% of the 1v1 score with few games, up to 50% at 200+).
     Win rate is first pulled toward 45% by 20 games, so 8-2 doesn't count as 80%. Lots of games at a high win rate
     moves you up; lots of games at a low win rate keeps you low. Stored as p.m1_provenWin (the pulled win %). */
  const winFix = (L) => {
    const rows = L.filter((p) => p.m1_skill != null && !(p._win1));
    // Opponent difficulty: m1_oppExp = how often an average top driver would win the same games (%). An easy schedule
    // (say 70%) takes points off the win rate, a hard one (30%) adds them, scaled by how many games it's based on.
    const pw = rows.map((p) => { const n = (p.m1_wins || 0) + (p.m1_losses || 0) + (p.m1_draws || 0); let w = ((p.m1_wins || 0) + 0.5 * (p.m1_draws || 0) + 0.45 * 20) / (n + 20);
      if (p.m1_oppExp != null && p.m1_oppExpGames) w += (0.5 - p.m1_oppExp / 100) * (p.m1_oppExpGames / (p.m1_oppExpGames + 10));
      return w; });
    if (rows.length < 10) return;
    const [mu, sd] = st(pw);
    rows.forEach((p, i) => { p._win1 = true; const a = 0.2 + 0.3 * Math.min(1, (p.m1_games || 0) / 200); p.m1_provenWin = Math.round(pw[i] * 1000) / 10; p.m1_skill = (1 - a) * p.m1_skill + a * (50 + 15 * (pw[i] - mu) / sd); });
  };
  const adjust = (rows) => { winFix(rows); carryFix(rows); };
  window.FP_ARCHIVED_SCORES = { stats: st, scale, adjust };
  // The build joins the seasons once (build/combine.js, js/data.js) and the page uses that, skipping the join below
  const pre = window.FP_COMBINED;
  if (pre && pre.data) {
    window.FP_ALIASES = pre.aliases; window.FP_CAREER = pre.career; window.FP_SEASON_EMPTY = false; window.FP_PREV_PLAYERS = null;
    window.FP_DATA = pre.data; window.FP_COMBINED = null;
    return;
  }

  const parts = sel.ids.map((i) => S[i]).filter((p) => p && p.players && p.players.length);
  window.FP_SEASON_EMPTY = !parts.length;
  // Last season's drivers, used early in a season as the starting point for modes not played much yet
  window.FP_PREV_PLAYERS = sel.prev && S[sel.prev] && S[sel.prev].players ? S[sel.prev].players : null;
  const OVR = window.FP_OVR;
  const modern = parts.some((part) => part.players.some((p) => p.wv === OVR.VERSION));
  if (parts.length <= 1) {
    const part = parts[0] || {};
    window.FP_DATA = !modern && part.tournament ? { ...part, tournament: part.tournament.filter((r) => !r.qualOnly) } : part;
    return;
  }

  const compatiblePlayers = parts.map((part) => {
    if (!modern || part.players.every((p) => p.wv === OVR.VERSION)) return part.players;
    const older = part.players.filter((p) => p.wv !== OVR.VERSION).map((p) => ({ ...p }));
    // Version 4 introduced stored mode OVR. Earlier rows get the archive page's adjustments, then are placed on today's
    // scale by that season's own average and spread (not the archive page's "2nd best = 99" display, which ran several
    // points high and capped many drivers at 99), with small samples pulled toward average.
    const archived = older.filter((p) => (p.wv || 0) < 4);
    adjust(archived);
    for (const [, k] of OVR.MODES) {
      const place = OVR.archivedScale(archived.map((p) => p[k + 'skill']));
      for (const p of archived) p[k + 'skill'] = place(p[k + 'skill'], p[k + 'games'] || 0);
    }
    for (const p of older) { p.wv = OVR.VERSION; p.inactivityPenalty = null; }
    return [...part.players.filter((p) => p.wv === OVR.VERSION), ...older];
  });
  const last = parts[parts.length - 1];
  const D = {};
  for (const k of ['events', 'playerEvents', 'eventQuals', 'eventPlayoffs', 'excluded']) D[k] = parts.flatMap((p) => p[k] || []);
  // Robots, partners and matchups: for each driver, the lists from the season they played the most ranked games in
  // (not simply the newest season, so neither season is favoured)
  const gTot = (r) => ['m1_', 'm2_', 'm3_'].reduce((s, k) => s + (r[k + 'games'] || 0), 0);
  const mainPart = {};
  parts.forEach((p, pi) => (p.players || []).forEach((r) => { const g = gTot(r); if (!mainPart[r.player] || g > mainPart[r.player][1]) mainPart[r.player] = [pi, g]; }));
  // Robots come from the newest season with a list: FRSim's robot games and best scores are all-time totals, so it holds the
  // older ones too (EinSteiner3's list stayed as it was at the end of Season 2)
  for (const k of ['robots', 'teammates', 'rivals']) {
    const out = [], have = new Set();
    if (k !== 'robots') parts.forEach((p, pi) => (p[k] || []).forEach((r) => { if (mainPart[r.player] && mainPart[r.player][0] === pi) { out.push(r); have.add(r.player); } }));
    for (const p of parts.slice().reverse()) { const rows = (p[k] || []).filter((r) => !have.has(r.player)); rows.forEach((r) => out.push(r)); rows.forEach((r) => have.add(r.player)); }
    D[k] = out;
  }
  // Drivers: records add up across seasons; the score, its parts and the card's per-game stats come from the same last
  // 50 / 70 games; rating is the newest one
  const SUM = /^m[123]_(wins|losses|draws|games|h2hGames|h2hWins|h2hLosses|marginGames|pointsN|pointsAdjustedN|pointsSplitN|stopsN|feedsN|resultGames|oppExpGames)$/;
  // Counts of the games behind the score (not records): only the games that fit the window count
  const WINDOW_SUM = /^m[123]_(pointsN|pointsAdjustedN|pointsSplitN|stopsN|feedsN|resultGames|oppExpGames)$/;
  const AVG = /^m[123]_(skill|c[A-Z][A-Za-z0-9]*|fairWinPct|avgMargin|mvpRate|strength|bestRobotScore)$/;
  const SAMPLE_WEIGHT = { action: 'pointsAdjustedN', pointsScore: 'pointsAdjustedN', pointsAvg: 'pointsAdjustedN',
    pointsAdjustedAvg: 'pointsAdjustedN', robotBaseline: 'pointsAdjustedN', stopsAvg: 'stopsN', stopsScore: 'stopsN',
    defenseScore: 'stopsN', inactiveScore: 'stopsN', feedsAvg: 'feedsN', feedsScore: 'feedsN', feedsRaw: 'feedsN',
    resultAdjustment: 'resultGames', oppExp: 'oppExpGames' };
  const MAX = /^(m[123]_(peak|bestStreak)|hoursPlayed|playersMet|highScore)$/;
  const partIds = sel.ids.filter((i) => S[i] && S[i].players && S[i].players.length);
  if (modern) D.rankingSeasons = partIds;
  const seasonAt = new Map(partIds.map((id) => [id, Date.parse(S[id].meta?.fullAt)]));
  const asOf = seasonAt.get(partIds[partIds.length - 1]);
  const current = partIds[partIds.length - 1];
  const by = {}, sid = new Map(); compatiblePlayers.forEach((rows, pi) => rows.forEach((r) => { sid.set(r, partIds[pi]); (by[r.player] = by[r.player] || []).push(r); }));
  // Model 11 scores each driver once over every season's games (their last 50 / 70 from any season), so a current-season
  // row from model 11 already holds the whole score and its parts: nothing is blended in from earlier seasons' rows.
  const ALL_GAMES = 11;
  const allGames = (r) => r && sid.get(r) === current && r.wv >= ALL_GAMES;
  // Each driver's mode score uses only their last 75 games in 1v1 and last 150 in 2v2 and 3v3 (OVR.RANKED_WINDOW), across
  // seasons: the newest season takes its games first and an earlier season counts only for what is left of the window.
  // entries: newest first, [games on record, games behind the score, when they were played]. windowFit gives how many of
  // each one's games behind the score fit (rows without those fields use games on record); windowWeights weighs those
  // by how long ago they were played.
  const windowFit = (mode, entries) => {
    let left = OVR.RANKED_WINDOW[mode];
    return entries.map(([onRecord, behind]) => {
      const fit = Math.min(left, Math.max(onRecord || 0, behind || 0));
      left -= fit;
      return Math.min(fit, behind || onRecord || 0);
    });
  };
  const windowWeights = (mode, entries, at) => windowFit(mode, entries).map((n, i) => n * OVR.recency(entries[i][2], at, OVR.RANKED_HALF_LIFE));
  const seasonEntry = (row, k) => [row[k + 'games'], row[k + 'resultGames'], row[k + 'gamesAt'] || seasonAt.get(sid.get(row))];
  // For one driver: per mode, each season row's share of its own games behind the score that fit the window, and their
  // recency, so the card's game counts and per-game stats describe the same games as the score
  const windowShares = (rows) => Object.fromEntries(OVR.MODES.map(([mode, k]) => {
    const scored = rows.filter((r) => Number.isFinite(r[k + 'skill'])).reverse();   // newest season first
    const entries = scored.map((r) => seasonEntry(r, k));
    const fits = windowFit(mode, entries);
    return [k, new Map(scored.map((r, i) => {
      const behind = entries[i][1] || entries[i][0] || 0;
      return [r, { share: behind ? fits[i] / behind : 0, recency: OVR.recency(entries[i][2], asOf, OVR.RANKED_HALF_LIFE) }];
    }))];
  }));
  // Ratings (and the board place and rank name that go with them) come from the newest season the mode was played in,
  // and remember which season, so rank names follow that season's rank system.
  const rateFrom = (o, rows) => { for (const k of ['m1_', 'm2_', 'm3_']) { const r = rows.slice().reverse().find((x) => x[k + 'rating'] != null && x[k + 'games']); if (!r) continue; o[k + 'rating'] = r[k + 'rating']; o[k + 'board'] = r[k + 'board'] ?? null; o[k + 'finalRank'] = r[k + 'finalRank'] ?? null; o[k + 'ratingSeason'] = sid.get(r); } return o; };
  const MODE_PARTS = ['pointsScore', 'stopsScore', 'feedsScore', 'defenseScore', 'inactiveScore', 'resultAdjustment'];
  const addSeasonInputs = (player, rows) => {
    if (!modern) return;
    for (const [mode, k] of OVR.MODES) {
      const scored = allGames(rows[rows.length - 1]) ? [rows[rows.length - 1]].filter((r) => Number.isFinite(r[k + 'skill']))
        : rows.filter((r) => Number.isFinite(r[k + 'skill'])).reverse();   // newest season first
      const evidence = windowWeights(mode, scored.map((r) => seasonEntry(r, k)), asOf);
      const inputs = scored.map((r, i) => [r, rows.length === 1 ? 1 : evidence[i]]).filter(([, w]) => w > 0);
      const total = inputs.reduce((sum, [, w]) => sum + w, 0);
      for (const [r, w] of inputs) {
        const field = k + 'season' + sid.get(r);
        player[field] = r[k + 'skill'];
        player[field + 'Share'] = w / total;
      }
      // A mode not played this season keeps its last score, since its last 50 / 70 games all come from earlier seasons
      player[k + 'skill'] = OVR.round(OVR.weighted(inputs.map(([r, w]) => [r[k + 'skill'], w])));
      // The parts behind it (active, inactive, results) come from the same games: same weights
      for (const f of MODE_PARTS) player[k + f] = OVR.round(OVR.weighted(inputs.map(([r, w]) => [r[k + f], w])));
      if (inputs.some(([r]) => r[k + 'shares'])) {
        const mean = (get) => inputs.reduce((sum, [r, w]) => sum + w * (get(r) || 0), 0) / total;
        player[k + 'shares'] = Object.fromEntries(['points', 'stops', 'feeds'].map((f) => [f, mean((r) => r[k + 'shares'] && r[k + 'shares'][f])]));
      }
    }
  };
  // How each field is joined across seasons depends only on its name, so each name is worked out once, not once per driver
  const KINDS = new Map();
  const kindOf = (f) => {
    let k = KINDS.get(f); if (k) return k;
    const sample = SAMPLE_WEIGHT[f.slice(3)];
    k = { skip: modern && /^m[123]_skill$/.test(f), whole: !!(WINDOW_SUM.test(f) || sample || /^m[123]_(c[A-Z][A-Za-z0-9]*|gamesAt|startingOvr|ratingOvr|action)$/.test(f)),
      sum: SUM.test(f), windowSum: WINDOW_SUM.test(f), sample: !!sample, weightBy: f.slice(0, 3) + (sample || 'games'),
      pick: /^m[123]_(bestRobot|mostPlayed|bestWith|bestWithRec|bestVs|bestVsRec|worstVs|worstVsRec|bestWin)$/.test(f) };
    k.max = !k.sum && MAX.test(f); k.avg = !k.sum && !k.max && !!(AVG.test(f) || sample);
    KINDS.set(f, k); return k;
  };
  D.players = Object.values(by).map((rows) => {
    if (rows.length === 1) {
      const player = rateFrom({ ...rows[0] }, rows);
      addSeasonInputs(player, rows);
      return player;
    }
    const o = Object.assign({}, rows[rows.length - 1]);
    const keys = new Set(rows.flatMap((r) => Object.keys(r)));
    const whole = allGames(rows[rows.length - 1]) ? rows[rows.length - 1] : null;
    const fit = modern ? windowShares(whole ? [whole] : rows) : null;
    const inWindow = (f, r) => fit[f.slice(0, 3)].get(r) || { share: 0, recency: 0 };
    for (const f of keys) {
      const kind = kindOf(f);
      if (kind.skip) continue;
      // The games behind a model 11 score and their per-game stats: that row's own (records still add up below)
      if (whole && kind.whole) { o[f] = whole[f] ?? null; continue; }
      const vals = rows.map((r) => r[f]);
      if (kind.sum) {
        o[f] = modern && kind.windowSum ? rows.reduce((s, r) => s + Math.round((r[f] || 0) * inWindow(f, r).share), 0)
          : vals.reduce((s, v) => s + (v || 0), 0);
      } else if (kind.max) { const v = vals.filter((x) => x != null); o[f] = v.length ? Math.max(...v) : null; }
      else if (kind.avg) {
        const g = kind.weightBy;
        // Per-game stats behind the score: only the games that fit the window, newer ones counting more
        o[f] = OVR.round(OVR.weighted(rows.map((r) => { const w = modern && kind.sample ? inWindow(f, r) : null; return [r[f], (r[g] || 0) * (w ? w.share * w.recency : 1)]; })));
      } else if (kind.pick) {
        // Per-mode picks (best robot, best partner, matchups): from the season with the most games in that mode
        const g = f.slice(0, 3) + 'games'; const r = rows.filter((x) => x[f] != null).sort((a, b) => (b[g] || 0) - (a[g] || 0))[0]; o[f] = r ? r[f] : null;
      } else if (o[f] == null) { const v = vals.filter((x) => x != null); o[f] = v.length ? v[v.length - 1] : null; }
    }
    for (const k of ['m1_', 'm2_', 'm3_']) { const dec = (o[k + 'wins'] || 0) + (o[k + 'losses'] || 0) + (o[k + 'draws'] || 0); o[k + 'winPct'] = dec ? Math.round(1000 * ((o[k + 'wins'] || 0) + 0.5 * (o[k + 'draws'] || 0)) / dec) / 10 : null; }
    addSeasonInputs(o, rows);
    return rateFrom(o, rows);
  });
  // Tournaments: counts add up; schedule strength is averaged by games
  const tby = {};
  // (an OVR-only row has no results: its OVR is read from the current season below)
  parts.forEach((p) => (p.tournament || []).forEach((r) => { if (!r.ovrOnly) (tby[r.player] = tby[r.player] || []).push(r); }));
  const TW = { qualSos: ['qualWins', 'qualLosses'], playoffSos: ['playoffWins', 'playoffLosses'], avgOppStrength: ['qualWins', 'qualLosses', 'playoffWins', 'playoffLosses'] };
  // The newest tournament in any season: older seasons' tournament OVRs are aged from there
  const newestTournament = Math.max(-Infinity, ...parts.flatMap((p) => (p.tournament || []).map((r) => r.ovrAt)).filter(Number.isFinite));
  // Since model 54 the current season's rows rate every season's tournaments together, so nothing is blended: a driver has
  // that OVR or none
  const wholeT = (last.tournament || []).some((r) => r.allSeasons), RATED = ['ovr', 'ovrRaw', 'ovrPoints', 'ovrWins', 'ovrGames', 'ovrScoringGames', 'ovrWeight', 'ovrAt', 'ovrEventId'];
  // Two rows can end up under one name (someone renamed while the event was read): the one with more games is the driver's
  const lastT = new Map();
  for (const r of last.tournament || []) { const h = lastT.get(r.player); if (!h || (r.ovrWeight || 0) > (h.ovrWeight || 0)) lastT.set(r.player, r); }
  const whole = (o) => { const r = lastT.get(o.player); for (const f of RATED) o[f] = r ? r[f] ?? null : null; delete o.allSeasons; return o; };
  D.tournament = Object.values(tby).map((rows) => {
    if (rows.length === 1) return wholeT ? whole(Object.assign({}, rows[0])) : Object.assign({}, rows[0], OVR.tournamentBlend(rows, newestTournament) || {});
    const o = Object.assign({}, rows[rows.length - 1]);
    for (const f of Object.keys(o)) {
      if (f === 'pointsPerEvent' || f === 'ovr' || TW[f]) continue;
      if (typeof o[f] === 'number') o[f] = rows.reduce((s, r) => s + (r[f] || 0), 0);
    }
    // Every season's tournaments count, recent ones more (OVR.tournamentBlend)
    const rated = rows.filter((r) => Number.isFinite(r.ovr));
    const blend = OVR.tournamentBlend(rows, newestTournament);
    o.ovr = blend?.ovr ?? null;
    o.ovrWeight = blend?.ovrWeight ?? null;
    o.ovrAt = blend?.ovrAt ?? null;
    // Tournament OVR's two parts (model 43) are joined the same way, not added up
    for (const f of ['ovrPoints', 'ovrWins']) {
      const part = rows.filter((r) => Number.isFinite(r[f])).map((r) => ({ ovr: r[f], ovrWeight: r.ovrWeight, ovrAt: r.ovrAt, ovrGames: r.ovrGames }));
      o[f] = part.length ? OVR.tournamentBlend(part, newestTournament)?.ovr ?? null : null;
    }
    o.ovrEventId = rated.length ? rated[rated.length - 1].ovrEventId ?? null : null;
    for (const f of ['ovrGames', 'ovrScoringGames']) o[f] = rated.length ? rated[rated.length - 1][f] ?? null : null;
    o.qualOnly = rows.every((r) => r.qualOnly);
    for (const [f, ws] of Object.entries(TW)) { let a = 0, w = 0; rows.forEach((r) => { const n = ws.reduce((s, k) => s + (r[k] || 0), 0); if (r[f] != null && n) { a += r[f] * n; w += n; } }); o[f] = w ? Math.round(a / w) : null; }
    o.pointsPerEvent = o.events ? Math.round(o.points / o.events) : 0;
    return wholeT ? whole(o) : o;
  });
  D.history = Object.assign({}, ...parts.map((p) => p.history || {}));
  if (modern) {
    const archivedTournaments = new Map();
    for (const part of parts.slice(0, -1)) for (const row of part.tournament || []) {
      const key = row.player.toLowerCase();
      if (!archivedTournaments.has(key)) archivedTournaments.set(key, []);
      archivedTournaments.get(key).push(row);
    }
    const newestEarlier = Math.max(-Infinity, ...[...archivedTournaments.values()].flat().map((r) => r.ovrAt).filter(Number.isFinite));
    const newestOn = (snap) => Math.max(newestEarlier, ...Object.values(snap).map((row) => row[13]).filter(Number.isFinite));
    D.history = Object.fromEntries(Object.entries(last.history || {}).map(([day, snap]) => {
      const scores = {};
      // The newest tournament on this day is the same for every driver: work it out once, not once per driver
      const newest = newestOn(snap);
      const date = Math.min(Date.parse(day + 'T23:59:59Z'), asOf);
      for (const [name, row] of Object.entries(snap)) {
        if (row[7] !== OVR.VERSION || row[0] == null) continue;
        const driver = BOOK.resolve(name, date);   // the name's holder that day
        const earlier = row[7] >= ALL_GAMES ? [] : (by[driver] || []).filter((p) => sid.get(p) !== current);
        // Model 11 snapshots already cover every season. Older ones: same window as above: that day's games first, then earlier seasons for what is left
        const modeScores = Object.fromEntries(OVR.MODES.map(([mode, k], i) => {
          if (row[7] >= ALL_GAMES) return [k + 'skill', Number.isFinite(row[i + 1]) ? row[i + 1] : null];
          const before = earlier.filter((p) => Number.isFinite(p[k + 'skill'])).reverse();
          const now = Number.isFinite(row[i + 1]) ? row[i + 9] || 0 : 0;
          const w = windowWeights(mode, [[now, now, date], ...before.map((p) => seasonEntry(p, k))], date);
          return [k + 'skill', OVR.weighted([[row[i + 1], w[0]], ...before.map((p, j) => [p[k + 'skill'], w[j + 1]])])];
        }));
        // Earlier seasons' tournament OVRs and that day's, joined the same way as the current board
        const earlierTournaments = (archivedTournaments.get(driver.toLowerCase()) || []).filter((r) => Number.isFinite(r.ovr));
        const joined = row[7] >= OVR.TOURNAMENT_ALL ? (Number.isFinite(row[8]) ? { ovr: row[8], ovrWeight: row[12] } : null) : OVR.tournamentBlend([...earlierTournaments, ...(Number.isFinite(row[8]) ? [{ ovr: row[8], ovrWeight: row[12], ovrAt: row[13] }] : [])], newest);
        // Model 11+ rows already hold the pipeline's Ranked OVR (row[0]), which counts each mode's scored games
        // (MODE_PULL); history rows don't carry those, so recomputing from the mode skills would drift from the board
        scores[driver] = [row[7] >= ALL_GAMES ? OVR.round(row[0]) : OVR.rankedOverall(modeScores), ...row.slice(1, 8), OVR.round(joined?.ovr ?? null), joined?.ovrWeight ?? null];
      }
      return [day, scores];
    }));
  }
  // The newest 3 official events over every season, newest first: each season lists its own latest 3, so gluing the
  // lists put a new season's first tournament after the last season's three (Dec 6: "Last 3 official events" showed 4,
  // with SUBZERO SHOWDOWN last)
  const seen = new Set();
  const lastEvents = parts.flatMap((p) => (p.meta || {}).lastEvents || [])
    .filter((e) => { const k = e.name + '|' + e.date; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 3);
  D.meta = Object.assign({}, last.meta || {}, { lastEvents });
  window.FP_DATA = D;
})();
