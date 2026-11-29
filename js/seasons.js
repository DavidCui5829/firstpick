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
    const L = (S[id] && S[id].players) || []; if (!L.length || L.every((p) => p.wv === WV)) continue;
    for (const k of ['m1_', 'm2_', 'm3_']) {
      const W = k === 'm1_' ? W1 : WT; const raw = new Map();
      for (const p of L) { if (p.wv === WV || p[k + 'skill'] == null) continue; let s = 0, w = 0; for (const f in W) { const v = p[k + f]; if (v == null || !W[f]) continue; s += W[f] * v; w += W[f]; } if (w) raw.set(p, s / w); }
      const v = [...raw.values()]; if (v.length < 5) continue;
      const mu = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / v.length) || 1;
      for (const [p, x] of raw) p[k + 'skill'] = Math.max(1, Math.min(99, Math.round(50 + 15 * (x - mu) / sd)));
    }
  }
  const parts = sel.ids.map((i) => S[i]).filter((p) => p && p.players && p.players.length);
  window.FP_SEASON_EMPTY = !parts.length;
  // Last season's drivers, used early in a season as the starting point for modes not played much yet
  window.FP_PREV_PLAYERS = sel.prev && S[sel.prev] && S[sel.prev].players ? S[sel.prev].players : null;
  if (parts.length <= 1) { window.FP_DATA = parts[0] || {}; return; }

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
  const SUM = /^m[123]_(wins|losses|draws|games|h2hGames|h2hWins|h2hLosses|marginGames)$/;
  const AVG = /^m[123]_(skill|c[A-Z][A-Za-z0-9]*|fairWinPct|avgMargin|mvpRate|strength|bestRobotScore)$/;
  const MAX = /^(m[123]_(peak|bestStreak)|hoursPlayed|playersMet|highScore)$/;
  const partIds = sel.ids.filter((i) => S[i] && S[i].players && S[i].players.length);
  const by = {}, sid = new Map(); parts.forEach((p, pi) => (p.players || []).forEach((r) => { sid.set(r, partIds[pi]); (by[r.player] = by[r.player] || []).push(r); }));
  // Ratings (and the board place and rank name that go with them) come from the newest season the mode was played in,
  // and remember which season, so rank names follow that season's rank system.
  const rateFrom = (o, rows) => { for (const k of ['m1_', 'm2_', 'm3_']) { const r = rows.slice().reverse().find((x) => x[k + 'rating'] != null && x[k + 'games']); if (!r) continue; o[k + 'rating'] = r[k + 'rating']; o[k + 'board'] = r[k + 'board'] ?? null; o[k + 'finalRank'] = r[k + 'finalRank'] ?? null; o[k + 'ratingSeason'] = sid.get(r); } return o; };
  D.players = Object.values(by).map((rows) => {
    if (rows.length === 1) return rateFrom(Object.assign({}, rows[0]), rows);
    const o = Object.assign({}, rows[rows.length - 1]);
    const keys = new Set(rows.flatMap((r) => Object.keys(r)));
    for (const f of keys) {
      const vals = rows.map((r) => r[f]);
      if (SUM.test(f)) o[f] = vals.reduce((s, v) => s + (v || 0), 0);
      else if (MAX.test(f)) { const v = vals.filter((x) => x != null); o[f] = v.length ? Math.max(...v) : null; }
      else if (AVG.test(f)) {
        const g = f.slice(0, 3) + 'games'; let a = 0, w = 0;
        rows.forEach((r) => { if (r[f] != null && r[g]) { a += r[f] * r[g]; w += r[g]; } });
        o[f] = w ? Math.round(a / w * 10) / 10 : null;
      } else if (/^m[123]_(bestRobot|mostPlayed|bestWith|bestWithRec|bestVs|bestVsRec|worstVs|worstVsRec|bestWin)$/.test(f)) {
        // Per-mode picks (best robot, best partner, matchups): from the season with the most games in that mode
        const g = f.slice(0, 3) + 'games'; const r = rows.filter((x) => x[f] != null).sort((a, b) => (b[g] || 0) - (a[g] || 0))[0]; o[f] = r ? r[f] : null;
      } else if (o[f] == null) { const v = vals.filter((x) => x != null); o[f] = v.length ? v[v.length - 1] : null; }
    }
    for (const k of ['m1_', 'm2_', 'm3_']) { const dec = (o[k + 'wins'] || 0) + (o[k + 'losses'] || 0) + (o[k + 'draws'] || 0); o[k + 'winPct'] = dec ? Math.round(1000 * ((o[k + 'wins'] || 0) + 0.5 * (o[k + 'draws'] || 0)) / dec) / 10 : null; }
    return rateFrom(o, rows);
  });
  // Tournaments: counts add up; schedule strength is averaged by games
  const tby = {}; parts.forEach((p) => (p.tournament || []).forEach((r) => (tby[r.player] = tby[r.player] || []).push(r)));
  const TW = { qualSos: ['qualWins', 'qualLosses'], playoffSos: ['playoffWins', 'playoffLosses'], avgOppStrength: ['qualWins', 'qualLosses', 'playoffWins', 'playoffLosses'] };
  D.tournament = Object.values(tby).map((rows) => {
    if (rows.length === 1) return rows[0];
    const o = Object.assign({}, rows[rows.length - 1]);
    for (const f of Object.keys(o)) {
      if (f === 'pointsPerEvent' || TW[f]) continue;
      if (typeof o[f] === 'number') o[f] = rows.reduce((s, r) => s + (r[f] || 0), 0);
    }
    for (const [f, ws] of Object.entries(TW)) { let a = 0, w = 0; rows.forEach((r) => { const n = ws.reduce((s, k) => s + (r[k] || 0), 0); if (r[f] != null && n) { a += r[f] * n; w += n; } }); o[f] = w ? Math.round(a / w) : null; }
    o.pointsPerEvent = o.events ? Math.round(o.points / o.events) : 0;
    return o;
  });
  D.history = Object.assign({}, ...parts.map((p) => p.history || {}));
  D.meta = Object.assign({}, last.meta || {}, { lastEvents: parts.flatMap((p) => (p.meta || {}).lastEvents || []) });
  window.FP_DATA = D;
})();
