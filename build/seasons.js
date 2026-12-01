/* Picks which season's data the page shows (from ?season=1, ?season=2 or ?season=all; default = Overall, all seasons)
   and, for Overall, combines every season into one data set. Runs before js/runtime.js. */
(function () {
  const sel = window.FP_SEASON_SEL || { id: '1', ids: ['1'] };
  const S = window.FP_S || {};
  // Renamed drivers: FRSim keeps a driver's old name(s) in their profile ("was"). Every old name is replaced with the
  // current one in every season and list, so a renamed driver shows up once (e.g. AidoPotatoe -> Burgers).
  const AL = Object.assign({}, window.FP_ALIAS_BASE || {});
  for (const id of Object.keys(S)) for (const p of (S[id] && S[id].players) || []) for (const w of p.was || []) if (w && w !== p.player) AL[w] = p.player;
  for (const k of Object.keys(AL)) { let v = AL[k], guard = 0; while (AL[v] && guard++ < 10) v = AL[v]; AL[k] = v; }
  window.FP_ALIASES = AL;
  if (Object.keys(AL).length) {
    const fix = (s) => (AL[s] ? AL[s] : s.replace(/[^,:]+/g, (tok) => { const t = tok.trim(); return AL[t] ? tok.replace(t, AL[t]) : tok; }));
    for (const id of Object.keys(S)) for (const set of Object.keys(S[id] || {})) {
      const rows = S[id][set]; if (!Array.isArray(rows)) continue;
      for (const r of rows) if (r && typeof r === 'object') for (const f of Object.keys(r)) { if (typeof r[f] === 'string' && f !== 'event' && f !== 'eventId') r[f] = fix(r[f]); }
      if (set === 'players') {
        // Both names in one season: keep the row with more games, and remember the old name
        const by = new Map();
        for (const r of rows) { const g = (r.m1_games || 0) + (r.m2_games || 0) + (r.m3_games || 0); const o = by.get(r.player); if (!o || g > o[1]) by.set(r.player, [r, g]); }
        S[id][set] = [...by.values()].map(([r]) => r);
      }
    }
    // Every row of a renamed driver lists their old names
    const olds = {}; for (const [o, n] of Object.entries(AL)) (olds[n] = olds[n] || []).push(o);
    for (const id of Object.keys(S)) for (const p of (S[id] && S[id].players) || []) if (olds[p.player]) p.was = olds[p.player];
  }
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
  for (const k of ['robots', 'teammates', 'rivals']) {
    const out = [], have = new Set();
    parts.forEach((p, pi) => (p[k] || []).forEach((r) => { if (mainPart[r.player] && mainPart[r.player][0] === pi) { out.push(r); have.add(r.player); } }));
    for (const p of parts.slice().reverse()) { const rows = (p[k] || []).filter((r) => !have.has(r.player)); rows.forEach((r) => out.push(r)); rows.forEach((r) => have.add(r.player)); }
    D[k] = out;
  }
  // Drivers: records add up across seasons; skill and its parts are averaged by games played; rating is the newest one
  const SUM = /^m[123]_(wins|losses|draws|games|h2hGames|h2hWins|h2hLosses|marginGames|pointsN|pointsAdjustedN|blocksN|resultGames|oppExpGames)$/;
  const AVG = /^m[123]_(skill|c[A-Z][A-Za-z0-9]*|fairWinPct|avgMargin|mvpRate|strength|bestRobotScore)$/;
  const SAMPLE_WEIGHT = { action: 'pointsAdjustedN', pointsScore: 'pointsAdjustedN', pointsAvg: 'pointsN',
    pointsAdjustedAvg: 'pointsAdjustedN', robotBaseline: 'pointsAdjustedN', blocksAvg: 'blocksN', blocksScore: 'blocksN',
    resultAdjustment: 'resultGames', oppExp: 'oppExpGames' };
  const MAX = /^(m[123]_(peak|bestStreak)|hoursPlayed|playersMet|highScore)$/;
  const partIds = sel.ids.filter((i) => S[i] && S[i].players && S[i].players.length);
  if (modern) D.rankingSeasons = partIds;
  const seasonAt = new Map(partIds.map((id) => [id, Date.parse(S[id].meta?.fullAt)]));
  const asOf = seasonAt.get(partIds[partIds.length - 1]);
  const by = {}, sid = new Map(); compatiblePlayers.forEach((rows, pi) => rows.forEach((r) => { sid.set(r, partIds[pi]); (by[r.player] = by[r.player] || []).push(r); }));
  const rankedRecency = (row, at) => OVR.recency(seasonAt.get(sid.get(row)), at, OVR.RANKED_HALF_LIFE);
  // How much a season's mode score counts: the games actually behind it (not the season's total games on record), weighted
  // by when they were played. Older rows without those fields fall back to total games at the season's last update.
  const evidence = (row, k, at) => (row[k + 'resultGames'] || row[k + 'games'] || 0) *
    OVR.recency(row[k + 'gamesAt'] || seasonAt.get(sid.get(row)), at, OVR.RANKED_HALF_LIFE);
  // Ratings (and the board place and rank name that go with them) come from the newest season the mode was played in,
  // and remember which season, so rank names follow that season's rank system.
  const rateFrom = (o, rows) => { for (const k of ['m1_', 'm2_', 'm3_']) { const r = rows.slice().reverse().find((x) => x[k + 'rating'] != null && x[k + 'games']); if (!r) continue; o[k + 'rating'] = r[k + 'rating']; o[k + 'board'] = r[k + 'board'] ?? null; o[k + 'finalRank'] = r[k + 'finalRank'] ?? null; o[k + 'ratingSeason'] = sid.get(r); } return o; };
  const addSeasonInputs = (player, rows) => {
    if (!modern) return;
    for (const [, k] of OVR.MODES) {
      const inputs = rows.map((r) => [r, rows.length === 1 ? 1 : evidence(r, k, asOf)])
        .filter(([r, w]) => Number.isFinite(r[k + 'skill']) && w > 0);
      const total = inputs.reduce((sum, [, w]) => sum + w, 0);
      for (const [r, w] of inputs) {
        const field = k + 'season' + sid.get(r);
        player[field] = r[k + 'skill'];
        player[field + 'Share'] = w / total;
      }
      let skill = OVR.weighted(inputs.map(([r, w]) => [r[k + 'skill'], w]));
      // A mode with no games this season fades: its earlier-season score is pulled toward the driver's current level (this
      // season's Ranked OVR, or 75 if they haven't played this season) by how much old evidence there is, which shrinks as
      // those games age. A mode with games this season stays the plain blend.
      const current = partIds[partIds.length - 1];
      if (skill != null && !inputs.some(([r]) => sid.get(r) === current)) {
        const now = rows.find((r) => sid.get(r) === current);
        const level = Number.isFinite(now?.rankedOverall) ? now.rankedOverall : 75;
        const old = inputs.reduce((sum, [r]) => sum + evidence(r, k, asOf), 0), keep = old / (old + 10);
        skill = level + (skill - level) * keep;
        player[k + 'faded'] = true;
        // Shown as its own part, so the seasons' weights and the current level add up to the mode's score
        for (const [r] of inputs) player[k + 'season' + sid.get(r) + 'Share'] *= keep;
        player[k + 'fadeLevel'] = OVR.round(level);
        player[k + 'fadeLevelShare'] = 1 - keep;
      }
      player[k + 'skill'] = OVR.round(skill);
    }
  };
  D.players = Object.values(by).map((rows) => {
    if (rows.length === 1) {
      const player = rateFrom({ ...rows[0] }, rows);
      addSeasonInputs(player, rows);
      return player;
    }
    const o = Object.assign({}, rows[rows.length - 1]);
    const keys = new Set(rows.flatMap((r) => Object.keys(r)));
    for (const f of keys) {
      const vals = rows.map((r) => r[f]);
      if (modern && /^m[123]_skill$/.test(f)) continue;
      if (SUM.test(f)) o[f] = vals.reduce((s, v) => s + (v || 0), 0);
      else if (MAX.test(f)) { const v = vals.filter((x) => x != null); o[f] = v.length ? Math.max(...v) : null; }
      else if (AVG.test(f) || SAMPLE_WEIGHT[f.slice(3)]) {
        const g = f.slice(0, 3) + (SAMPLE_WEIGHT[f.slice(3)] || 'games');
        o[f] = OVR.round(OVR.weighted(rows.map((r) => [r[f], (r[g] || 0) *
          (modern && SAMPLE_WEIGHT[f.slice(3)] ? rankedRecency(r, asOf) : 1)])));
      } else if (/^m[123]_(bestRobot|mostPlayed|bestWith|bestWithRec|bestVs|bestVsRec|worstVs|worstVsRec|bestWin)$/.test(f)) {
        // Per-mode picks (best robot, best partner, matchups): from the season with the most games in that mode
        const g = f.slice(0, 3) + 'games'; const r = rows.filter((x) => x[f] != null).sort((a, b) => (b[g] || 0) - (a[g] || 0))[0]; o[f] = r ? r[f] : null;
      } else if (o[f] == null) { const v = vals.filter((x) => x != null); o[f] = v.length ? v[v.length - 1] : null; }
    }
    for (const k of ['m1_', 'm2_', 'm3_']) { const dec = (o[k + 'wins'] || 0) + (o[k + 'losses'] || 0) + (o[k + 'draws'] || 0); o[k + 'winPct'] = dec ? Math.round(1000 * ((o[k + 'wins'] || 0) + 0.5 * (o[k + 'draws'] || 0)) / dec) / 10 : null; }
    addSeasonInputs(o, rows);
    return rateFrom(o, rows);
  });
  // Tournaments: counts add up; schedule strength is averaged by games
  const tby = {}, tournamentAt = new Map();
  parts.forEach((p, i) => (p.tournament || []).forEach((r) => {
    (tby[r.player] = tby[r.player] || []).push(r);
    tournamentAt.set(r, seasonAt.get(partIds[i]));
  }));
  const tournamentWeight = (r, at) => Math.max(1, r.ovrGames || 0) * OVR.recency(tournamentAt.get(r), at, OVR.TOURNAMENT_HALF_LIFE);
  const TW = { qualSos: ['qualWins', 'qualLosses'], playoffSos: ['playoffWins', 'playoffLosses'], avgOppStrength: ['qualWins', 'qualLosses', 'playoffWins', 'playoffLosses'] };
  D.tournament = Object.values(tby).map((rows) => {
    if (rows.length === 1) return rows[0];
    const o = Object.assign({}, rows[rows.length - 1]);
    for (const f of Object.keys(o)) {
      if (f === 'pointsPerEvent' || f === 'ovr' || TW[f]) continue;
      if (typeof o[f] === 'number') o[f] = rows.reduce((s, r) => s + (r[f] || 0), 0);
    }
    o.ovr = OVR.round(OVR.weighted(rows.map((r) => [r.ovr, tournamentWeight(r, asOf)])));
    o.qualOnly = rows.every((r) => r.qualOnly);
    for (const [f, ws] of Object.entries(TW)) { let a = 0, w = 0; rows.forEach((r) => { const n = ws.reduce((s, k) => s + (r[k] || 0), 0); if (r[f] != null && n) { a += r[f] * n; w += n; } }); o[f] = w ? Math.round(a / w) : null; }
    o.pointsPerEvent = o.events ? Math.round(o.points / o.events) : 0;
    return o;
  });
  D.history = Object.assign({}, ...parts.map((p) => p.history || {}));
  if (modern) {
    const archivedTournaments = new Map();
    for (const part of parts.slice(0, -1)) for (const row of part.tournament || []) {
      const key = row.player.toLowerCase();
      if (!archivedTournaments.has(key)) archivedTournaments.set(key, []);
      archivedTournaments.get(key).push(row);
    }
    const current = partIds[partIds.length - 1];
    D.history = Object.fromEntries(Object.entries(last.history || {}).map(([day, snap]) => {
      const scores = {};
      const date = Math.min(Date.parse(day + 'T23:59:59Z'), asOf);
      for (const [name, row] of Object.entries(snap)) {
        if (row[7] !== OVR.VERSION || row[0] == null) continue;
        const driver = AL[name] || name;
        const earlier = (by[driver] || []).filter((p) => sid.get(p) !== current);
        const modeScores = Object.fromEntries(OVR.MODES.map(([, k], i) => [k + 'skill', OVR.weighted(
          [[row[i + 1], row[i + 9]], ...earlier.map((p) => [p[k + 'skill'], evidence(p, k, date)])]
        )]));
        const earlierTournaments = (archivedTournaments.get(driver.toLowerCase()) || []).map((r) => [r.ovr, tournamentWeight(r, date)]);
        const tournament = OVR.weighted([[row[8], Math.max(1, row[12] || 0)], ...earlierTournaments]);
        scores[driver] = [OVR.rankedOverall(modeScores), ...row.slice(1, 8), OVR.round(tournament)];
      }
      return [day, scores];
    }));
  }
  D.meta = Object.assign({}, last.meta || {}, { lastEvents: parts.flatMap((p) => (p.meta || {}).lastEvents || []) });
  window.FP_DATA = D;
})();
