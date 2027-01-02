/* Driver OVR shared by collection, rescoring and the site. */
(() => {
  // 11: seasons don't matter. One scoring pass over every game from any season; drivers from earlier seasons who are
  // not on a top board now are scored too (carriedDrivers).
  // 12: settings picked to agree with a ranking of the best drivers made by top drivers, as long as predicting game
  // winners got no worse: 2v2 and 3v3 count more, a mode a driver has no score in counts as an average driver, and in
  // ranked a part measured from few games leans more on the FRSim rating. The structure (active / inactive split,
  // windows, opponents, teammates, robots, recency, results) is unchanged.
  // 13: the FRSim rating is no longer part of OVR, and recent games no longer count more (the owner's calls). OVR comes
  // only from scoring, defense, feeding and results. A part measured from few games sits near average (75); missing
  // feeding leaves inactive to defense. Every game in a driver's last 50 / 70 counts the same; results count a bit more.
  // 25: team-mode defense starts from half the driver's defense in their other modes (XDEF_RHO, XDEF_PULL), and the
  // scoring fit's pull toward average is halved (SCORING_PRIOR 2/1).
  // 26: tournaments no longer count toward Overall (the owner's call): Overall is Ranked OVR. Tournament OVR is still
  // rated and shown on its own.
  // 27: one freak game can't make a driver (outlier games are pulled in before the fit is final, CLIP), and the result
  // adjustment needs about 40 games, not 8, to reach full size (RESULT_PULL), so a short lucky run doesn't lift a mode.
  // 28: ranked games from FRSim's match feed before Dec 1 are used even when they never showed up on a top driver's
  // profile (likelyRanked). The game archive only had about half of them, so drivers outside the top profiles were
  // scored on far fewer games than they played.
  // 29: thin evidence counts less (the owner's ask). A mode from few games counts partly as a missing mode in Ranked OVR
  // (MODE_PULL), and players with few games are taken as weak defenders until their games say otherwise (LOW_TARGET), so
  // big scores against random lobbies earn less.
  // 30: old evidence counts against a mode (the owner: inactivity should cost, since everyone keeps improving). A mode
  // OVR loses AGE_PENALTY per day between its games' average time and now, up to AGE_CAP days. Beating a driver a week
  // ago credited you with beating who they are now; next-day predictions were best at 0.5 a day.
  // 31 (logic fix): model 30's age cost pulled every mode about 3-4 under 75, while a missing mode (and the pull on a
  // few-game mode) still aimed near 75, so skipping a mode or playing few games in it helped. The age now counts from the
  // mode's typical age (the median over its board drivers): the field stays near 75 and gaps between drivers are unchanged.
  // 32: each mode OVR leans toward the driver's Ranked OVR (BORROW 0.4 in 1v1, 0.6 in team modes). Holdout checks found
  // a driver's other modes still predicted results after the mode's own OVR (1v1 z +4.7, team +2.3); the modes still
  // average to the same Ranked OVR, so Overall stays put and mode boards and predictions improve.
  // 33: active/inactive 60/40 in 1v1 too. 34: in 1v1 the part of Inactive above 95 counts double (ELITE_DEF).
  // 35 (audit): a mode leans toward the driver's level in the modes they play, not Ranked OVR, which holds missing modes
  // near 75: a 2v2-only driver lost up to 2.6 on the 2v2 board for skipping 1v1 and 3v3. The few-game defense pull
  // fades by games, not rows (team games gave a defender one row per opposing driver, so it faded 2-3 times too fast).
  // 37 (the owner's answers after the David + Tommy merge): tournaments count 30% of Overall again; win strength, the
  // sharpened expected result and feeding are off. Each tied on every test, so the simpler model wins. Each is one
  // setting here (rankedWeight, WIN_WEIGHT, EXPECT_SHARP, inactiveSplit) and can come back by changing it.
  // 38 (the owner: David shouldn't be #1): win strength is back in 2v2 and 3v3 at 25% (WIN_WEIGHT). David's ranked lead
  // came from team-mode points and defense, while BossCamp and EinSteiner3 win more often against the same lineups.
  // 42 (the owner: tournaments "doesnt seem to be the best way"): Tournament OVR counts every official tournament with its
  // weight halving every 21 days, like ranked games, instead of the latest 3 at 7 days (TOURNAMENT_HALF_LIFE, TOURNAMENT_RECENT).
  // 43 (the owner: a driver with 2 events and 0 titles "cannot be ... better than people who have won"): Tournament OVR is
  // half win strength, who wins tournament games against those opponents with those partners (TOURNAMENT_WIN_WEIGHT).
  // 44 (the owner: "do like 35% titles the rest pts"): the win-strength share of Tournament OVR is 35%, points 65%.
  // 45 (David: "are we over inflating win strength", "try 15%"): ranked win strength is 15% of the 2v2 and 3v3 Mode OVR
  // and sits on the same scale as the rest of it (winMatch), like tournaments.
  // 46 (the owner: why is Kaiju_Jones's tournament OVR low): the tournament points fit splits each game's alliance total by
  // the drivers' own qualification averages that day (TOURNAMENT_OWN_SPLIT, event-ovr.js); it saw alliance totals only.
  // 47 (the owner: "why is chromey #1", "make sure our logic for our algo is sound"): the 1v1 rule that counted Inactive
  // above 95 double (ELITE_DEF, model 34) is off. On 10 held-out days Chromey1714 won 146 of 191 1v1 games against 171.7
  // expected with it (142.8 without it); it gave Chromey about 9 points of 1v1 OVR. 1v1 error 0.5146 -> 0.5136, team
  // modes about the same.
  const VERSION = 54;
  const MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
  const rankedModeWeights = { '1v1': 1 / 3, '2v2': 1 / 3, '3v3': 1 / 3 };
  // Ranked share of Overall; tournaments get the rest. 0.70 until model 26, 1 (no tournaments) in models 26-36, 0.70 again
  // since model 37 (the owner's call: at 30% they agree better with top drivers' list, 80.9% vs 77.4%, and can't change a
  // game prediction).
  const rankedWeight = 0.70;
  // Older ranked games count less (the owner's call, model 22): a game's weight halves every 21 days, counted back from now.
  // This weights the scoring and defense fit, feeding, the result adjustment and win strength. The windows below still keep
  // each driver's most recent games only. 14 and 30 days did no better in the backtest; 7 did worse.
  const RANKED_HALF_LIFE = 21;
  // A tournament's weight halves every 21 days, counted back from the latest tournament (model 42; 7 days in models 19-41).
  // Lab (Dec 6): each of the 5 tournaments after the first predicted from the ones before it, 1,407 games: the latest 3
  // at 7 days got 59.7% right (log loss 0.6578), every tournament at 21 days 61.3% (0.6552; better in 100% of 2000
  // bootstrap resamples), 14 days the same, no fading 61.8% but 0.6564. A wins-only Tournament OVR (Bradley-Terry on who
  // won, playoffs x1 or x2) did worse (best 0.6591); mixed in at half it ties or does better (model 43, TOURNAMENT_WIN_WEIGHT).
  const TOURNAMENT_HALF_LIFE = 21;
  // How many of the latest tournament days are scored: all of them since model 42 (3 from Dec 4 to model 41)
  const TOURNAMENT_RECENT = Infinity;
  // How many games a measured part needs before it counts as much as the average (75) it starts from
  const PART_PULL = 5;
  // Results: OVR points for winning more than expected against those opponents with those teammates
  const RESULT_SCALE = 35;
  // Games of results needed before the result adjustment reaches half its full size. 8 until model 27; at 8 a 14-6 run
  // over two days (Sumone, 1v1) was worth +5.9 and put drivers with 11-20 games in the 1v1 top 5. 40 (with CLIP) improved
  // next-day predictions (0.5811 -> 0.5752) and the backtest (3349 -> 3358).
  const RESULT_PULL = 40;
  // How hard the scoring and defense fit pulls a driver toward average (in games), and the robot effects. Scoring: with
  // each driver's own points known in nearly every team game (model 16), a firmer pull costs nothing in a test that
  // replays every real lineup with known values (teammate leak stays about 0) and agrees better with top drivers' list.
  // Defense has no per-driver data, so its pull is a trade: firmer reads defense more accurately overall (2v2 .81 -> .84,
  // 3v3 .69 -> .73 at 2) but shares more of it with regular teammates. 2 is the middle (model 18). Few-game drivers are
  // pulled toward 75 one by one afterwards (PART_PULL), which shares nothing with teammates. Model 25 halved it to 2/1:
  // with team defense starting from each driver's other modes (XDEF_PULL), the light pull no longer leaks defense to
  // regular teammates as much, and predictions and the owner's list both improved.
  const SCORING_PRIOR = { offense: 2, defense: 1, robot: 8 };
  // Ranked fit: for players with few games the pull toward average aims below it, at this share of the average points
  // (offense and defense), fading with their games. Players with few games score well under average, so a random
  // opponent counts as weak until their games say otherwise.
  const LOW_TARGET = { offense: 0, defense: -0.2 };
  const LOW_GAMES = 10;
  // Tournaments: a driver's tournament games are few, so the fit there keeps a light pull
  const TOURNAMENT_PRIOR = { offense: 1, defense: 1 };
  // A tournament OVR from little recent evidence counts less in Overall: its share (none since model 26) is scaled by w / (w + this), where w
  // is the driver's tournament games weighted by recency (ovrWeight: a game 21 days before the latest tournament counts half)
  const TOURNAMENT_PULL = 8;
  // Tournament OVR is pulled toward the driver's Ranked OVR as if by this many tournament games (event-ovr.js rate, model 54);
  // a driver without one is pulled toward TOURNAMENT_NO_RANKED, a little under the ranked average
  const TOURNAMENT_RANKED_PULL = 20;
  const TOURNAMENT_NO_RANKED = 70;
  // From this model on a Tournament OVR covers every season's tournaments, so seasons' values aren't blended any more
  const TOURNAMENT_ALL = 54;
  // A mode with no score counts this far from average (75) toward the driver's own average in the modes they play
  // (0: counts as 75; 1: counts as their own average). Used in Ranked OVR and Scoring OVR.
  const MISSING_KEEP = 0.3;
  // A mode from few games counts partly as a missing mode in Ranked OVR: its score keeps games / (games + this) of its
  // distance from the missing-mode value (0: every mode counts in full)
  const MODE_PULL = 10;
  // This much of the mode mix in Ranked and Scoring OVR follows how much the driver plays each mode (their share of ranked
  // games, halving every RANKED_HALF_LIFE days); the rest stays equal, a third each (model 52)
  const PLAY_MIX = 0.25;
  // A mode OVR loses this much per day of its games' average age (days from their mean time to now), counting up to
  // AGE_CAP days: the field keeps improving, so older results overstate where a driver stands now
  // A mode OVR leans this share of the way toward the driver's level in the modes they play (playedLevel): one mode's
  // games are a noisy read of a driver, and their level in the other modes predicts that mode's results too. Ranked OVR
  // is built from each mode's own OVR (ownSkill), so Overall doesn't move. Since model 35 a missing mode doesn't pull
  // (Ranked OVR, the target until then, holds missing modes near 75) and a mode from few games pulls little.
  const BORROW = { '1v1': 0.4, '2v2': 0.6, '3v3': 0.6 };
  const AGE_PENALTY = 0.4;   // 0.5 in models 30-50 (the owner, Dec 17: a little less)
  const AGE_CAP = 30;
  // Since model 31 the age counts from the mode's typical age (center, the median over the mode's board drivers), so the
  // field stays centered near 75 like a missing mode's value: fresher games than usual earn a little, older ones cost
  const ageDays = (gamesAt, asOf) => gamesAt > 0 && asOf > 0 ? Math.min(AGE_CAP, Math.max(0, asOf - gamesAt) / 864e5) : null;
  const ageAdjustment = (gamesAt, asOf, center = 0) => { const d = ageDays(gamesAt, asOf);
    return d == null ? 0 : 0 - round(AGE_PENALTY * (d - Math.min(AGE_CAP, center))) || 0; };
  // How many games of passing data feeding needs to carry half its weight inside inactive
  const FEED_PULL = 10;
  // Each driver's ranked OVR in a mode uses only their most recent games there: 75 in 1v1, 150 in 2v2
  // and 3v3 (model 23, tuned with the backtest; the owner's spec was 50 / 70), counted back from now, from any season. Older games still help rate the other drivers in them, with this
  // driver's current values.
  const RANKED_WINDOW = { '1v1': 75, '2v2': 150, '3v3': 150 };
  // The owner's spec: active contribution (scoring) and inactive contribution (what a driver does while their hub is
  // inactive: defense and feeding) weigh 50/50 in 1v1 and 60/40 in 2v2 and 3v3. Model 33 (the owner: "change what u see
  // fit"): 1v1 is 60/40 too. Holdout (10 days) 1v1 error 0.5977 -> 0.5941; 70/30 0.6025 and 80/20 0.6172 did worse.
  const actionShares = (mode) => mode === '1v1' ? { active: 0.60, inactive: 0.40 } : { active: 0.60, inactive: 0.40 };
  // Inside inactive, defense and feeding kept the earlier spec's ratio (35:20 in 1v1, 30:20 in team modes) until model 37,
  // which turned feeding off (below). Defense is points prevented: how far opponents score below what they (and their robots) usually would. FRSim's block count
  // doesn't count; a block that costs the other side points is already in points prevented.
  // Elite defense (model 34, the owner: "low level of defense doesn't affect a match that much, but a high level defense
  // really does"): the part of an Inactive score above ELITE_DEF[mode][0] counts ELITE_DEF[mode][1] extra. At 60/40
  // Chromey1714 (1v1 Inactive 116, next best 96.5) won 137 of 201 holdout games against 122 expected. 1v1 above 95 counted
  // double: expected 135, drivers with Inactive 90+ still calibrated (543 won, 548 expected), 1v1 error unchanged (0.5941).
  // Low defense showed no matching softness (drivers under 65 lose more than expected, not less). The same in team modes
  // gained nothing there and put David #1 overall, so it is 1v1 only.
  // Feeding is off since model 37 (the owner's call): passing data only starts Dec 1, so no test can see it yet, and with
  // it off the 10-day holdout is unchanged. Defense is all of inactive. Feeding is still measured and shown. To bring it
  // back: { stops: 35 / 55, feeds: 20 / 55 } in 1v1 and { stops: 30 / 50, feeds: 20 / 50 } in team modes.
  // Off since model 47 (1v1 was [95, 1]): it over-predicted the one driver it moved most
  const ELITE_DEF = { '1v1': [95, 0], '2v2': [90, 0], '3v3': [90, 0] };
  const eliteInactive = (mode, v) => v == null ? v : v + ELITE_DEF[mode][1] * Math.max(0, v - ELITE_DEF[mode][0]);
  const inactiveSplit = () => ({ stops: 1, feeds: 0 });
  const actionWeights = (mode) => {
    const s = actionShares(mode), split = inactiveSplit(mode);
    return { points: s.active, stops: s.inactive * split.stops, feeds: s.inactive * split.feeds };
  };
  // Win strength (team modes only, model 21): who wins, adjusted for opponents and teammates. Each driver gets one strength,
  // a team's is its drivers' average, and the gap sets the chance of winning (Bradley-Terry), fit over the games in the
  // drivers' windows. It is put on the scale of the mode's action part (scoring + defense + results; winMatch, model 45;
  // until then 75 average, 10 one spread, which put top winners at 95-129) and mixed into the mode's OVR with this weight.
  // 1v1 keeps its result adjustment alone: there the opponent is the only other driver, which that adjustment already uses.
  // 0.15 in models 23-36, off in model 37 (it tied on every test). 0.25 in models 38-44 (the owner: David shouldn't be #1;
  // the owner chose more than 15%). 0.15 since model 45 (David: "are we over inflating win strength ... try 15%"). Holdout
  // (Dec 6, 10 days, 8,449 team games, scale fit leaving the test day out): team error, old scale 25% 0.5799, 15% 0.5796,
  // off 0.5803; matched scale 15% 0.5787 (better than old 25% in 98% of day resamples), 25% 0.5778, 35% 0.5772. At 0 the
  // fit doesn't run.
  const WIN_WEIGHT = { '1v1': 0, '2v2': 0.15, '3v3': 0.15 };
  // Tournament OVR's share from win strength (model 43): who wins tournament games, quals and playoffs, adjusted for
  // opponents and alliance partners and aged like the points (TOURNAMENT_HALF_LIFE), on the points part's own scale
  // (winMatch in rateMode). 0 in models 17-42 (points only). Lab (Dec 6, same 1,407 games as model 42): log loss
  // points only 0.6552, 25% 0.6532 (better in 100% of resamples), 35% 0.6529 (93%), 50% 0.6533 (77%), 75% 0.6552, 100% 0.6583; right
  // 61.3% / 60.8% / 60.8% / 60.5% / 60.1%. 50% in model 43; 35% since model 44 (the owner's call: "35% titles the rest
  // pts"). Title winners move above drivers like Adwaito1796 (2 events, 0 titles: 85.9 -> 81.8 in the lab at 50%).
  const TOURNAMENT_WIN_WEIGHT = 0.35;
  // Model 46: split tournament alliance totals by each driver's qualification average that day (FRSim's avgOwn)
  const TOURNAMENT_OWN_SPLIT = true;
  // Display only (Dec 8): the site and its API show every OVR as 75 + (OVR - 75) x DISPLAY_STRETCH; saved scores stay as
  // computed. Read by the page (FS.OVR_STRETCH) and build/api.js, so both show the same numbers.
  const DISPLAY_STRETCH = 1.15;
  /* Top of the display scale (Dec 13, the owner: why does someone have 99+ in 2v2): the straight stretch has no ceiling, so a
     saved 96.3 showed as 99.5 and 96.7 would show 100+. Above DISPLAY_KNEE the shown value bends smoothly toward
     DISPLAY_CEIL and never reaches it (same slope at the knee, so nothing jumps). It only changes how numbers read: the
     order of every board is the same, and the predictors read the straight-stretched value (displayLinear). */
  const DISPLAY_KNEE = 95, DISPLAY_CEIL = 99.9;
  const displayOvr = (v) => {
    if (!Number.isFinite(v)) return v;
    const lin = 75 + (v - 75) * DISPLAY_STRETCH, room = DISPLAY_CEIL - DISPLAY_KNEE;
    return lin <= DISPLAY_KNEE ? lin : DISPLAY_KNEE + room * (1 - Math.exp(-(lin - DISPLAY_KNEE) / room));
  };
  // A shown value back on the straight-stretched scale (what the predictors' OVR_LOGIT is fit for)
  const displayLinear = (d) => {
    if (!Number.isFinite(d) || d <= DISPLAY_KNEE) return d;
    const room = DISPLAY_CEIL - DISPLAY_KNEE;
    return DISPLAY_KNEE - room * Math.log(Math.max(1e-6, 1 - (d - DISPLAY_KNEE) / room));
  };
  // How hard the win-strength fit pulls a driver toward average (as a prior on the logit scale), so few games stay modest
  const WIN_PRIOR = 1;
  // How sharply the expected result of a game follows the gap between the lineups (1: as the scoring fit predicts). Above 1
  // the level of opponents and teammates counts more: beating a stronger lineup earns more, beating a weaker one less.
  // 2 (model 24, the owner's ask to strengthen it), with RESULT_SCALE 35 so game predictions hold: an upset of a lineup
  // you'd beat 30% of the time earns about 5.5 times what beating one you'd beat 70% of the time does (was 2.3).
  // Off (1) since model 37 (the owner's call: it tied on every test). RESULT_SCALE stays 35, as tested.
  const EXPECT_SHARP = 1;
  // Team-mode defense starting point (model 25). Team defense has no per-driver data, so a driver who always plays with
  // the same strong teammates got a small share of the stops their side made (Chromey1714: 5 points in 3v3 while his
  // opponents scored about 56 under their usual). In 2v2 and 3v3 each driver's defense now starts from XDEF_RHO of their
  // defense in their other modes (fit plainly, weighted by games), worth XDEF_PULL games, and the team games move it from
  // there. A driver with no other-mode defense starts from 0 as before. Tested over 10 days of next-day games: error
  // 0.5860 -> 0.5811, team-mode error 0.5339 -> 0.5128, list agreement 77.2 -> 80.5, backtest 3337 -> 3349. Splitting the
  // side's defense by blocks was tried on top and gained nothing.
  const XDEF_RHO = 0.5;
  const XDEF_PULL = 40;
  const sharpen = (p) => EXPECT_SHARP === 1 || p <= 0 || p >= 1 ? p : 1 / (1 + ((1 - p) / p) ** EXPECT_SHARP);
  const MIN_SPREAD = { points: 50, stops: 25, feeds: 10 };
  const neutral = 75;
  const bounded = (v) => Math.max(40, Math.min(99, v));
  const round = (v) => v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10;
  const observed = (v) => Number.isFinite(v) && v >= 0;
  const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const key = (name) => name.toLowerCase();
  const recency = (at, asOf, halfLife) => Number.isFinite(at) && at > 0 && Number.isFinite(asOf)
    ? 2 ** (-Math.max(0, asOf - at) / (864e5 * halfLife)) : 1;
  const validScore = (score) => Array.isArray(score) && score.length === 2 && score.every(observed);

  function weighted(values) {
    let sum = 0, weight = 0;
    for (const [value, w] of values) {
      if (!Number.isFinite(value) || !Number.isFinite(w) || !(w > 0)) continue;
      sum += value * w;
      weight += w;
    }
    return weight ? sum / weight : null;
  }

  // Places a value among the rated drivers: 75 is their average and 10 points is one spread. Not capped here, so the
  // best drivers stay apart; only the final OVR is held to 40-99.
  function standardize(values, minSpread) {
    if (!values.length) return () => neutral;
    const center = mean(values);
    const spread = Math.max(minSpread, Math.sqrt(mean(values.map((v) => (v - center) ** 2))));
    return (v) => neutral + 10 * (v - center) / spread;
  }

  const robotId = (v) => (typeof v === 'number' || typeof v === 'string' && /^\d+$/.test(v)) &&
    Number.isSafeInteger(Number(v)) && Number(v) > 0 ? String(Number(v)) : null;

  function completeGame(game, size) {
    const { A, B, y } = game;
    return [0, 0.5, 1].includes(y) && Array.isArray(A) && Array.isArray(B) &&
      A.length === size && B.length === size && [...A, ...B].every((n) => typeof n === 'string' && n.trim()) &&
      new Set([...A, ...B].map(key)).size === 2 * size;
  }

  // For each driver, the ids of their last "size" games in this mode (newest first)
  function recentWindows(games, mode, size) {
    const n = Number(mode[0]), byDriver = new Map(), seen = new Set();
    for (const g of games) {
      if (!g.id || seen.has(g.id) || !completeGame(g, n)) continue;
      seen.add(g.id);
      for (const name of [...g.A, ...g.B]) {
        const d = key(name);
        if (!byDriver.has(d)) byDriver.set(d, []);
        byDriver.get(d).push(g);
      }
    }
    const out = new Map();
    for (const [d, list] of byDriver) {
      list.sort((a, b) => (b.at || 0) - (a.at || 0) || String(b.id).localeCompare(String(a.id)));
      out.set(d, new Set(list.slice(0, size).map((g) => g.id)));
    }
    return out;
  }
  // Whether a game counts for this driver (always, when no windows are given)
  const inWindow = (windows, name, id) => !windows || (windows.get(key(name))?.has(id) ?? false);

  // A game from the permanent archive (build/archive/ranked): a/b sides, s score, r result for side a, ra/rb robots
  function archiveGame(r) {
    if (!r || !r.id || !['1v1', '2v2', '3v3'].includes(r.m) || !['win', 'loss', 'draw'].includes(r.r) || !Array.isArray(r.a) || !Array.isArray(r.b)) return null;
    const game = { mode: r.m, A: r.a, B: r.b, y: r.r === 'win' ? 1 : r.r === 'draw' ? 0.5 : 0, at: r.at, id: r.id, score: r.s, archived: true,
      robots: [...r.a.map((x, i) => [x, r.ra?.[i]]), ...r.b.map((x, i) => [x, r.rb?.[i]])].filter(([, t]) => t != null) };
    return completeGame(game, Number(r.m[0])) ? game : null;
  }

  // A match from FRSim's official match feed, stored compactly in build/feed: s = [red total, blue total] and d = drivers as
  // [name, side ('r' or 'b'), robot, points, blocks, fed]. k is 'ranked' for ranked matches (the feed marks them from Dec 1, 2026).
  function feedGame(f) {
    if (!f || !f.id || !['1v1', '2v2', '3v3'].includes(f.m) || !validScore(f.s) || !Array.isArray(f.d)) return null;
    const A = f.d.filter((x) => x[1] === 'r').map((x) => x[0]), B = f.d.filter((x) => x[1] === 'b').map((x) => x[0]);
    const game = { mode: f.m, id: f.id, at: f.at, A, B, score: f.s.slice(), y: f.s[0] > f.s[1] ? 1 : f.s[0] < f.s[1] ? 0 : 0.5, fromFeed: true };
    if (!completeGame(game, Number(f.m[0]))) return null;
    attachFeedStats(game, f);
    return game;
  }

  // Before Dec 1, 2026 the feed doesn't mark ranked matches (k is null). Ranked and private-room matches look the same,
  // except that a room plays the same lineup again within minutes; ranked matchmaking rarely does. On Dec 1 (marked) this
  // kept 94% of ranked matches and let in 60 of 309 room matches; games already in the archive count as ranked anyway.
  // Returns the ids of unmarked matches to treat as ranked.
  const REMATCH_MINUTES = 8;
  // Only days before FRSim marked matches (Dec 1, 2026) are judged: a later match with no mark is never taken as ranked, so
  // casual games (3v3 casual, from Dec 26) can't come in that way.
  const MARKED_FROM = Date.UTC(2026, 11, 1);
  function likelyRanked(feed) {
    const lineup = (f) => f.d.map((x) => key(x[0])).sort().join('\n');
    const by = new Map();
    for (const f of feed || []) if (f && f.k == null && !(f.at >= MARKED_FROM) && Array.isArray(f.d)) {
      const l = f.m + '\n' + lineup(f); if (!by.has(l)) by.set(l, []); by.get(l).push(f);
    }
    const ids = new Set();
    for (const list of by.values()) {
      list.sort((a, b) => a.at - b.at);
      list.forEach((f, i) => {
        const near = (j) => j >= 0 && j < list.length && Math.abs(list[j].at - f.at) < REMATCH_MINUTES * 60000;
        if (!near(i - 1) && !near(i + 1)) ids.add(f.id);
      });
    }
    return ids;
  }

  // Gives game g the score of `other`, the same game from another source (the archive), when g has none: main's
  // collector saves profile games without a score, and the points model skips a game without one. The sides are matched
  // by lineup, and a score that contradicts g's result is not taken. Returns whether it did.
  function fillScore(g, other) {
    if (!g || validScore(g.score) || !other || !validScore(other.score)) return false;
    const names = (side) => (side || []).map(key).sort().join('\n');
    const score = names(g.A) === names(other.A) && names(g.B) === names(other.B) ? other.score
      : names(g.A) === names(other.B) && names(g.B) === names(other.A) ? [other.score[1], other.score[0]] : null;
    if (!score || (g.y === 1 && score[0] < score[1]) || (g.y === 0 && score[0] > score[1])) return false;
    g.score = score;
    return true;
  }

  // Copies a feed match's per-driver points, blocks, passing (fed) and robots onto a game we already have, but only when
  // the lineups and the final score match exactly. Returns whether it did.
  function attachFeedStats(g, f) {
    const red = f.d.filter((x) => x[1] === 'r').map((x) => key(x[0])), blue = f.d.filter((x) => x[1] === 'b').map((x) => key(x[0]));
    const same = (side, names) => side.length === names.length && side.map(key).sort().join('\n') === [...names].sort().join('\n');
    const redIsA = same(g.A, red) && same(g.B, blue);
    if (!redIsA && !(same(g.A, blue) && same(g.B, red))) return false;
    const score = redIsA ? f.s : [f.s[1], f.s[0]];
    if (validScore(g.score) && (g.score[0] !== score[0] || g.score[1] !== score[1])) return false;
    // A game without a score (main's collector saves profile games without one) takes the feed's, unless it contradicts
    // the recorded result; without a score the points model skips the game
    if (!validScore(g.score) && !(g.y === 1 && score[0] < score[1]) && !(g.y === 0 && score[0] > score[1])) g.score = score;
    const list = (i, ok) => f.d.filter((x) => ok(x[i])).map((x) => [x[0], x[i]]);
    g.playerPoints = list(3, observed);
    g.playerBlocks = list(4, (v) => Number.isSafeInteger(v) && v >= 0);
    const fed = list(5, observed);
    if (fed.length) g.playerFed = fed;
    const robots = f.d.filter((x) => robotId(x[2])).map((x) => [x[0], robotId(x[2])]);
    if (robots.length) g.robots = robots;
    return true;
  }

  /* Feeder robots (model 49, Dec 14, the owner: the new 7415b holds 190 fuel and only outtakes to teammates). Its drivers
     score 0 own points in every game while their teammates score far more than usual (+256 a game in 2v2, +130 in 3v3 on
     its first day), so splitting a side's total by own points handed the fed points to the teammate and nothing to the
     feeder. A robot whose drivers average under SUPPORT_MAX own points in team games, with 0 in at least SUPPORT_ZERO of
     them, over SUPPORT_ROWS+ rows, is a feeder (found from the games, so the next one is caught too; on Dec 14 only 7415b,
     the next lowest robot averages 178). A side with a feeder is one row: its total is explained by all its drivers and
     robots together, so a teammate isn't credited with fed points and the feeder is judged by what their alliance
     scores. FRSim's feed has no outtake count yet (passing reads 0 for 7415b); once it has one, the split can credit it. */
  const SUPPORT_MAX = 50, SUPPORT_ZERO = 0.8, SUPPORT_ROWS = 20;
  const supportCache = new WeakMap();
  function supportRobots(games) {
    if (supportCache.has(games)) return supportCache.get(games);
    const count = new Map();
    for (const g of games) {
      if (!g.robots || !g.playerPoints || !((g.A || []).length > 1)) continue;
      const pts = new Map(g.playerPoints.map(([n, v]) => [key(n), v]));
      for (const [n, t] of g.robots) {
        const id = robotId(t), v = pts.get(key(n));
        if (!id || !observed(v)) continue;
        const c = count.get(id) ?? { rows: 0, sum: 0, zero: 0 }; c.rows++; c.sum += v; if (v === 0) c.zero++; count.set(id, c);
      }
    }
    const out = new Set([...count].filter(([, c]) => c.rows >= SUPPORT_ROWS && c.sum / c.rows < SUPPORT_MAX && c.zero / c.rows >= SUPPORT_ZERO).map(([id]) => id));
    supportCache.set(games, out);
    return out;
  }

  // Rows of every scored game. A side whose drivers' own points are all known gets one row per driver (the side's total
  // split by those points, each facing the opposing defense shared out); otherwise the side is one row. weightOf(game)
  // gives the game's weight (recency), or 0 to leave it out. With windows, offFit/defFit mark which drivers the game
  // counts for: the others are held at their values from their own recent games.
  // feeders: the feeder robots, found over every team mode's games (a robot's role doesn't change with the mode)
  function scoreRows(games, mode, weightOf, windows, feeders = supportRobots(games)) {
    const size = Number(mode[0]), rows = [], seen = new Set();
    for (const g of games) {
      if (!g.id || seen.has(g.id) || !completeGame(g, size) || !validScore(g.score)) continue;
      const w = weightOf(g);
      if (!(w > 0)) continue;
      seen.add(g.id);
      const robots = new Map((g.robots || []).map(([n, t]) => [key(n), robotId(t)]));
      const points = new Map((g.playerPoints || []).filter(([, v]) => observed(v)).map(([n, v]) => [key(n), v]));
      const scorer = (n) => [key(n), robots.get(key(n)) || null];
      const fits = (n) => inWindow(windows, n, g.id);
      [[g.A, g.B, g.score[0], 0], [g.B, g.A, g.score[1], 1]].forEach(([own, other, total, side]) => {
        const def = other.map(key), defFit = other.map(fits), split = own.map((n) => points.get(key(n)));
        const sum = split.reduce((a, v) => a + (v ?? 0), 0);
        // A side with a feeder robot stays one row (model 49): its own points don't show who made them
        const fed = own.some((n) => feeders.has(robots.get(key(n))));
        if (size > 1 && !fed && split.every((v) => v != null) && sum > 0) {
          own.forEach((n, i) => rows.push({ game: g.id, side, w, y: total * split[i] / sum, off: [scorer(n)], offFit: [fits(n)], def, defFit, defScale: 1 / size }));
        } else rows.push({ game: g.id, side, w, y: total, off: own.map(scorer), offFit: own.map(fits), def, defFit, defScale: 1 });
      });
    }
    return rows;
  }

  /* Points model fitted on every scored game, teammates and opponents included:
       side total = drivers x average + each driver's scoring + each robot's effect - the opposing drivers' defense.
     A driver's scoring is what they add with an average robot against average defense; their defense is how many points
     opponents score below what those opponents (and their robots) usually would. Ridge priors pull drivers and robots with
     few games toward average. The same fit gives every driver who appears in a game a strength, top 100 or not. */
  // Outlier games (model 27): the ranked fit runs once, then every side's points are pulled to within CLIP spreads of what
  // that fit predicted, and it runs again. One game where an opponent scored 128 against a usual 572 (likely a disconnect)
  // made ben2783's 1v1 defense 155 from 6 games; now such a game counts as a strong game, not a freak one.
  const CLIP = 2;
  function clippedModel(rows, prior = {}, targets = null) {
    const m = scoringModel(rows, prior, targets);
    if (!(CLIP > 0) || !m) return m;
    const yhat = (r) => r.off.length * m.mu + r.off.reduce((s, [d, t]) => s + (m.offense.get(d) ?? 0) + (t ? m.robot.get(t) ?? 0 : 0), 0)
      - (r.defScale ?? 1) * r.def.reduce((s, d) => s + (m.defense.get(d) ?? 0), 0);
    let sq = 0, sw = 0; const p = rows.map((r) => { const h = yhat(r); sq += r.w * (r.y - h) ** 2; sw += r.w; return h; });
    const lim = CLIP * Math.sqrt(sq / sw);
    return scoringModel(rows.map((r, i) => ({ ...r, y: Math.min(p[i] + lim, Math.max(p[i] - lim, r.y)) })), prior, targets);
  }
  function scoringModel(rows, prior = {}, targets = null) {
    const lambda = { ...SCORING_PRIOR, ...prior };
    if (!rows.length) return null;
    const W = rows.reduce((s, r) => s + r.w, 0);
    let mu = rows.reduce((s, r) => s + r.w * r.y / r.off.length, 0) / W;
    const pred = rows.map((r) => r.off.length * mu);
    const terms = { offense: new Map(), robot: new Map(), defense: new Map() };
    // Each term lists its rows as [coefficient, fit]: every row moves the prediction, but a driver's value is fitted only
    // from the rows inside their window (fit). Robots and the average use every row.
    const addTerm = (kind, id, i, c, fit = true) => {
      const list = terms[kind].get(id) ?? new Map();
      const [old] = list.get(i) ?? [0];
      list.set(i, [old + c, fit]);
      terms[kind].set(id, list);
    };
    rows.forEach((r, i) => {
      r.off.forEach(([driver, team], j) => { addTerm('offense', driver, i, 1, r.offFit?.[j] ?? true); if (team) addTerm('robot', team, i, 1); });
      r.def.forEach((driver, j) => addTerm('defense', driver, i, -(r.defScale ?? 1), r.defFit?.[j] ?? true));
    });
    // Every value at once (BiCGSTAB with a diagonal preconditioner): the average, then each driver's scoring, each robot's
    // effect and each driver's defense. Each value's equation uses only the rows it is fitted from (its driver's window),
    // so the system is not symmetric. Solving it fully matters: drivers who always play together settle slowly when solved
    // one at a time, and stopping early leaves more of their shared credit with whoever happens to be solved first.
    const kinds = ['offense', 'robot', 'defense'], ids = [], index = new Map();
    for (const kind of kinds) for (const id of terms[kind].keys()) { index.set(kind + '|' + id, ids.length + 1); ids.push([kind, id]); }
    const size = ids.length + 1, entries = rows.map((r) => [[0, r.off.length, true]]);
    ids.forEach(([kind, id], j) => { for (const [i, [c, fit]] of terms[kind].get(id)) entries[i].push([j + 1, c, fit]); });
    const ridge = new Float64Array(size), diag = new Float64Array(size), b = new Float64Array(size);
    ids.forEach(([kind, id], j) => { ridge[j + 1] = lambda[kind] + (kind === 'defense' && targets?.has(id) ? XDEF_PULL : 0); });
    rows.forEach((r, i) => { for (const [v, c, fit] of entries[i]) if (fit) { diag[v] += r.w * c * c; b[v] += r.w * c * r.y; } });
    ids.forEach(([kind, id], j) => { if (kind === 'defense' && targets?.has(id)) b[j + 1] += XDEF_PULL * targets.get(id); });
    // Low-game target: full for a player with no games in their window, fading as games / (games + LOW_GAMES) grows
    if (prior.low) ids.forEach(([kind, id], j) => { if (!LOW_TARGET[kind]) return;
      // Games, not rows: in team games with each driver's points known, a defender is in one row per opposing driver
      const counted = new Set(); for (const [i, [, fit]] of terms[kind].get(id)) if (fit) counted.add(rows[i].game);
      const n = counted.size;
      b[j + 1] += lambda[kind] * LOW_TARGET[kind] * mu * LOW_GAMES / (n + LOW_GAMES); });
    for (let v = 0; v < size; v++) diag[v] = diag[v] + ridge[v] || 1;
    const predict = (x) => rows.map((r, i) => entries[i].reduce((sum, [v, c]) => sum + c * x[v], 0));
    const apply = (x) => {
      const out = new Float64Array(size), p = predict(x);
      for (let v = 1; v < size; v++) out[v] = ridge[v] * x[v];
      rows.forEach((r, i) => { for (const [v, c, fit] of entries[i]) if (fit) out[v] += r.w * c * p[i]; });
      return out;
    };
    const dot = (a, c) => { let t = 0; for (let v = 0; v < size; v++) t += a[v] * c[v]; return t; };
    const precond = (a) => a.map((t, v) => t / diag[v]);
    // Converged when no value's equation is off by more than 0.001 points
    const done = (res) => res.every((t, v) => Math.abs(t / diag[v]) < 1e-3);
    let x = new Float64Array(size); x[0] = mu;
    const ax = apply(x);
    let r = b.map((t, v) => t - ax[v]);
    const r0 = r.slice();
    let rho = 1, alpha = 1, omega = 1, vv = new Float64Array(size), pp = new Float64Array(size);
    for (let it = 0; it < 2000 && !done(r); it++) {
      const rhoNext = dot(r0, r);
      if (!rhoNext) break;
      const beta = (rhoNext / rho) * (alpha / omega);
      rho = rhoNext;
      pp = pp.map((t, v) => r[v] + beta * (t - omega * vv[v]));
      const y = precond(pp);
      vv = apply(y);
      alpha = rho / dot(r0, vv);
      const h = x.map((t, v) => t + alpha * y[v]), sres = r.map((t, v) => t - alpha * vv[v]);
      if (done(sres)) { x = h; r = sres; break; }
      const z = precond(sres), t = apply(z);
      omega = dot(t, sres) / dot(t, t);
      x = h.map((u, v) => u + omega * z[v]);
      r = sres.map((u, v) => u - omega * t[v]);
      if (!omega) break;
    }
    mu = x[0];
    const value = { offense: new Map(), robot: new Map(), defense: new Map() };
    ids.forEach(([kind, id], j) => value[kind].set(id, x[j + 1]));
    predict(x).forEach((v, i) => { pred[i] = v; });

    // Spread of game margins the model can't explain, used to turn a predicted margin into a win chance. A side can be one
    // row or one row per driver, so margins are side totals.
    const byGame = new Map();
    rows.forEach((r, i) => { if (!byGame.has(r.game)) byGame.set(r.game, [[], []]); byGame.get(r.game)[r.side ?? 0].push(i); });
    const total = (list, f) => list.reduce((s, i) => s + f(i), 0);
    let sq = 0, sw = 0;
    for (const [a, b] of byGame.values()) {
      if (!a.length || !b.length) continue;
      const miss = (total(a, (i) => rows[i].y) - total(b, (i) => rows[i].y)) - (total(a, (i) => pred[i]) - total(b, (i) => pred[i]));
      sq += rows[a[0]].w * miss * miss; sw += rows[a[0]].w;
    }
    const sigma = Math.max(1, Math.sqrt(sw ? sq / sw : 1));
    const logisticScale = sigma * Math.sqrt(3) / Math.PI;

    const drivers = new Map(), defended = new Set();
    const stat = (id) => { if (!drivers.has(id)) drivers.set(id, { pts: 0, base: 0, w: 0, n: 0, dw: 0, dn: 0, split: 0 }); return drivers.get(id); };
    // Each driver's sample: only the games inside their window
    for (const r of rows) {
      r.off.forEach(([driver, team], j) => {
        if (r.offFit && !r.offFit[j]) return;
        const s = stat(driver);
        s.pts += r.w * r.y / r.off.length; s.base += r.w * (mu + (team ? value.robot.get(team) ?? 0 : 0)); s.w += r.w; s.n++;
        if ((r.defScale ?? 1) < 1) s.split++;
      });
      // Defense counts once per game, even when the other side is one row per driver
      r.def.forEach((driver, j) => {
        if (r.defFit && !r.defFit[j] || defended.has(r.game + '|' + driver)) return;
        defended.add(r.game + '|' + driver); const s = stat(driver); s.dw += r.w; s.dn++;
      });
    }
    const strength = (names) => names.reduce((sum, n) => sum + (value.offense.get(key(n)) ?? 0) + (value.defense.get(key(n)) ?? 0), 0);
    return {
      mu, sigma, offense: value.offense, defense: value.defense, robot: value.robot,
      driver(id) {
        const s = drivers.get(id);
        if (!s) return null;
        return {
          rawAvg: s.w ? s.pts / s.w : null, baseline: s.w ? s.base / s.w : null, splitGames: s.split,
          points: s.n ? { avg: mu + (value.offense.get(id) ?? 0), n: s.n, weight: s.w } : null,
          stops: s.dn ? { avg: value.defense.get(id) ?? 0, n: s.dn, weight: s.dw } : null
        };
      },
      // Chance side A wins, from both sides' scoring, robots and defense
      winChance(game) {
        const sides = byGame.get(game.id);
        let margin;
        if (sides && sides[0].length && sides[1].length) margin = total(sides[0], (i) => pred[i]) - total(sides[1], (i) => pred[i]);
        else margin = strength(game.A) - strength(game.B);
        return 1 / (1 + Math.exp(-margin / logisticScale));
      }
    };
  }

  /* Feeding: fuel passed per game ("fed", in FRSim's official match feed from Dec 1, 2026), with each robot's effect taken
     out the same way as scoring: fed = average + driver effect + robot effect, priors pulling small samples toward average. */
  function feedingModel(games, mode, weightOf, windows) {
    const size = Number(mode[0]), rows = [], seen = new Set();
    for (const g of games) {
      if (!g.id || seen.has(g.id) || !Array.isArray(g.playerFed) || !completeGame(g, size)) continue;
      const w = weightOf(g);
      if (!(w > 0)) continue;
      seen.add(g.id);
      const robots = new Map((g.robots || []).map(([n, t]) => [key(n), robotId(t)]));
      const roster = new Set([...g.A, ...g.B].map(key)), counted = new Set();
      for (const [name, fed] of g.playerFed) {
        const driver = key(name);
        if (!roster.has(driver) || counted.has(driver) || !observed(fed) || !inWindow(windows, driver, g.id)) continue;
        counted.add(driver);
        rows.push({ driver, robot: robots.get(driver) || null, y: fed, w });
      }
    }
    if (!rows.length) return null;
    const lambda = { driver: 4, robot: 8 };
    const group = (f) => { const m = new Map(); for (const r of rows) { const id = r[f]; if (id == null) continue; if (!m.has(id)) m.set(id, []); m.get(id).push(r); } return m; };
    const byDriver = group('driver'), byRobot = group('robot'), a = new Map(), b = new Map();
    const W = rows.reduce((s, r) => s + r.w, 0);
    let mu = rows.reduce((s, r) => s + r.w * r.y, 0) / W;
    const fit = (list, own, other, otherKey, prior) => {
      let num = 0, den = prior;
      for (const r of list) { num += r.w * (r.y - mu - (r[otherKey] == null ? 0 : other.get(r[otherKey]) ?? 0)); den += r.w; }
      return num / den;
    };
    for (let pass = 0; pass < 30; pass++) {
      mu = rows.reduce((s, r) => s + r.w * (r.y - (a.get(r.driver) ?? 0) - (r.robot == null ? 0 : b.get(r.robot) ?? 0)), 0) / W;
      for (const [d, list] of byDriver) a.set(d, fit(list, a, b, 'robot', lambda.driver));
      for (const [t, list] of byRobot) b.set(t, fit(list, b, a, 'driver', lambda.robot));
    }
    return {
      driver(id) {
        const list = byDriver.get(id);
        if (!list) return null;
        const w = list.reduce((s, r) => s + r.w, 0);
        return { avg: mu + (a.get(id) ?? 0), raw: list.reduce((s, r) => s + r.w * r.y, 0) / w, n: list.length, weight: w };
      }
    };
  }

  // Bradley-Terry fit: strengths (logit units) for every driver in the games, with a pull of WIN_PRIOR toward 0. Full-batch
  // Adam steps, so the result is the same every run.
  function winStrength(games, mode, windows, weightOf = () => 1) {
    const size = Number(mode[0]), idx = new Map(), rows = [], seen = new Set();
    const id = (n) => { const k = key(n); if (!idx.has(k)) idx.set(k, idx.size); return idx.get(k); };
    for (const g of games) {
      if (!g.id || seen.has(g.id) || !completeGame(g, size)) continue;
      seen.add(g.id);
      if (![...g.A, ...g.B].some((n) => inWindow(windows, n, g.id))) continue;
      rows.push({ A: g.A.map(id), B: g.B.map(id), y: g.y, w: weightOf(g) });
    }
    const n = idx.size;
    if (!rows.length) return null;
    const th = new Float64Array(n), m = new Float64Array(n), v = new Float64Array(n), grad = new Float64Array(n), count = new Float64Array(n);
    for (const r of rows) for (const i of [...r.A, ...r.B]) count[i]++;
    const b1 = 0.9, b2 = 0.999, rate = 0.05;
    for (let step = 1; step <= 500; step++) {
      grad.fill(0);
      for (const r of rows) {
        let d = 0;
        for (const i of r.A) d += th[i] / r.A.length;
        for (const i of r.B) d -= th[i] / r.B.length;
        const e = r.w * (r.y - 1 / (1 + Math.exp(-d)));
        for (const i of r.A) grad[i] += e / r.A.length;
        for (const i of r.B) grad[i] -= e / r.B.length;
      }
      for (let i = 0; i < n; i++) {
        const g = grad[i] - WIN_PRIOR * th[i];
        m[i] = b1 * m[i] + (1 - b1) * g;
        v[i] = b2 * v[i] + (1 - b2) * g * g;
        th[i] += rate * (m[i] / (1 - b1 ** step)) / (Math.sqrt(v[i] / (1 - b2 ** step)) + 1e-8);
      }
    }
    const out = new Map();
    for (const [k, i] of idx) out.set(k, { theta: th[i], games: count[i] });
    return out;
  }

  function rateMode(mode, drivers, games, timing = {}) {
    const weights = actionWeights(mode);
    const shares = actionShares(mode);
    const metrics = Object.keys(weights);
    // The scale (75 = average, 10 = one spread) comes from a reference group when given: tournaments use drivers who
    // also play ranked, so a field full of newer players doesn't push the top drivers' scores far above ranked ones
    const picked = timing.reference ? drivers.filter(timing.reference) : drivers;
    const ref = picked.length >= 5 ? picked : drivers;
    const fields = Object.fromEntries(metrics.map((metric) => [
      metric, standardize(ref.map((d) => d.actions?.[metric]?.avg).filter(Number.isFinite), MIN_SPREAD[metric])
    ]));
    const rows = new Map();
    const strength = new Map();
    const pull = timing.pull ?? PART_PULL;
    for (const d of drivers) {
      const actions = {};
      for (const metric of metrics) {
        const sample = d.actions?.[metric];
        // A part measured from few games sits near average (75) and moves to the measurement as games build up
        actions[metric] = Number.isFinite(sample?.avg) && sample.n > 0 ? {
          avg: round(sample.avg), n: sample.n,
          raw: neutral + (fields[metric](sample.avg) - neutral) * sample.n / (sample.n + pull)
        } : null;
        // Part scores are kept off the 40-99 cap so they add up to the starting OVR; the site shows 99+ / <40
        if (actions[metric]) actions[metric].score = round(actions[metric].raw);
      }
      // Inactive is defense and feeding, whichever are measured. Feeding gains its full weight as passing data builds up
      // (FRSim records passing from Dec 1, 2026). Its weight is 0 since model 37, so defense carries inactive.
      const inStops = actions.stops ? weights.stops : 0;
      const inFeeds = actions.feeds ? weights.feeds * actions.feeds.n / (actions.feeds.n + FEED_PULL) : 0;
      const inactive = eliteInactive(mode, inStops + inFeeds > 0
        ? (inStops * (actions.stops?.raw ?? 0) + inFeeds * (actions.feeds?.raw ?? 0)) / (inStops + inFeeds) : null);
      const active = actions.points?.raw ?? null;
      const used = active != null && inactive != null ? shares : { active: active != null ? 1 : 0, inactive: inactive != null ? 1 : 0 };
      const startingOvr = active == null && inactive == null ? null : (active ?? 0) * used.active + (inactive ?? 0) * used.inactive;
      // Each part's share of the starting OVR, as used for this driver
      const inSum = inStops + inFeeds || 1;
      const partShares = { points: used.active, stops: used.inactive * inStops / inSum, feeds: used.inactive * inFeeds / inSum };
      const name = key(d.name);
      strength.set(name, startingOvr ?? neutral);
      rows.set(name, { actions, action: round(startingOvr), defenseScore: actions.stops?.score ?? null, inactiveScore: round(inactive), partShares,
        startingOvr, residual: 0, expected: 0, games: 0, weight: 0, atSum: 0, atN: 0 });
    }

    const seen = new Set();
    for (const game of games) {
      if (!game.id || seen.has(game.id) || !completeGame(game, Number(mode[0]))) continue;
      seen.add(game.id);
      const [a, b] = [game.A, game.B].map((side) => side.map(key));
      const weight = recency(game.at, timing.asOf, timing.halfLife ?? RANKED_HALF_LIFE);
      const averageStrength = (side) => mean(side.map((n) => strength.get(n) ?? neutral));
      const pA = timing.expected ? timing.expected(game) : 1 / (1 + Math.exp((averageStrength(b) - averageStrength(a)) / 10));
      for (const [side, result, expected] of [[a, game.y, pA], [b, 1 - game.y, 1 - pA]]) {
        for (const name of side) {
          const row = rows.get(name);
          if (!row || !inWindow(timing.windows, name, game.id)) continue;
          row.games++;
          if (game.at > 0) { row.atSum += game.at; row.atN++; }
          row.weight += weight;
          row.residual += (result - expected) * weight;
          row.expected += expected * weight;
        }
      }
    }
    for (const row of rows.values()) {
      row.adjustment = row.weight ? round(RESULT_SCALE * row.residual / (row.weight + RESULT_PULL)) : null;
      row.expected = row.weight ? round(100 * row.expected / row.weight) : null;
      if (row.startingOvr == null && row.games) row.startingOvr = neutral;
      // A mode needs something measured: an action or a result
      const measured = row.action != null || row.games > 0;
      row.ovr = row.startingOvr == null || !measured ? null : round(bounded(row.startingOvr + (row.adjustment ?? 0)));
      row.startingOvr = round(row.startingOvr);
    }
    // Team modes: mix in win strength, on the OVR scale over the drivers rated here
    const share = timing.win ? timing.winShare ?? (WIN_WEIGHT[mode] || 0) : 0;
    if (share > 0) {
      const named = drivers.map((d) => [key(d.name), timing.win.get(key(d.name)), d]).filter(([, w]) => w);
      const refNamed = timing.reference ? named.filter(([, , d]) => timing.reference(d)) : named;
      const ref = refNamed.length >= 5 ? refNamed : named;
      let scale = standardize(ref.map(([, w]) => w.theta), 0.05);
      // timing.winMatch (tournaments since model 43, ranked since model 45): win strength takes the action part's own mean
      // and spread over the same drivers. The action part shrinks few-game drivers after putting them on the scale, win
      // strength before, so on the plain scale its spread is far wider (title winners 98-108; ranked 3v3 up to 129) and
      // a share counts for much more than its size.
      const both = timing.winMatch ? ref.map(([name, w]) => [w.theta, rows.get(name)]).filter(([, r]) => r?.ovr != null) : [];
      if (both.length >= 5) {
        const t = both.map(([x]) => x), p = both.map(([, r]) => r.startingOvr + (r.adjustment ?? 0));
        const sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map((x) => (x - m) ** 2))); };
        const mt = mean(t), st = Math.max(sd(t), 1e-6), mp = mean(p), sp = sd(p);
        scale = (x) => mp + (x - mt) * sp / st;
      }
      for (const [name, w] of named) {
        const row = rows.get(name);
        row.winOvr = round(scale(w.theta));
        if (row.ovr != null) row.ovr = round(bounded((1 - share) * (row.startingOvr + (row.adjustment ?? 0)) + share * scale(w.theta)));
      }
    }
    return rows;
  }

  function rankedModes(players, games, asOf) {
    const plain = {}, feeders = supportRobots(games);
    for (const [mode] of MODES) {
      const size = Number(mode[0]);
      const modeGames = games.filter((g) => g.mode === mode && completeGame(g, size));
      const weightOf = (g) => recency(g.at, asOf, RANKED_HALF_LIFE);
      const windows = recentWindows(modeGames, mode, RANKED_WINDOW[mode]);
      const rows = scoreRows(modeGames, mode, weightOf, windows, feeders);
      plain[mode] = { modeGames, weightOf, windows, rows, model: clippedModel(rows, { low: true }) };
    }
    const targetsFor = (mode) => {
      if (mode === '1v1' || !(XDEF_PULL > 0)) return null;
      const t = new Map(), acc = new Map();
      for (const [other] of MODES) { if (other === mode) continue; const m = plain[other].model; if (!m) continue;
        for (const p of players) { const id = key(p.player); const d = m.driver(id)?.stops; if (!d || !d.n) continue;
          const a = acc.get(id) ?? [0, 0]; a[0] += d.avg * d.n; a[1] += d.n; acc.set(id, a); } }
      for (const [id, [s, n]] of acc) t.set(id, XDEF_RHO * s / n);
      return t;
    };
    return Object.fromEntries(MODES.map(([mode, k]) => {
      const size = Number(mode[0]);
      const { modeGames, weightOf, windows, rows } = plain[mode];
      const targets = targetsFor(mode);
      const model = targets ? clippedModel(rows, { low: true }, targets) : plain[mode].model;
      const feeding = feedingModel(modeGames, mode, weightOf, windows);
      // 5+ games in the mode, from any season: this season's record or the games in hand (the window holds up to 50 / 70)
      const drivers = players.filter((p) => p[k + 'games'] >= 5 || (windows.get(key(p.player))?.size || 0) >= 5).map((p) => {
        const id = key(p.player);
        const fit = model?.driver(id), fed = feeding?.driver(id);
        const actions = {};
        if (fit?.points) actions.points = fit.points;
        if (fit?.stops) actions.stops = fit.stops;
        if (fed) actions.feeds = { avg: fed.avg, n: fed.n, weight: fed.weight };
        return { name: p.player, actions, ref: setsScale(p) };
      });
      return [k, { model, feeding, rated: rateMode(mode, drivers, modeGames, {
        asOf, halfLife: RANKED_HALF_LIFE, windows, reference: (d) => d.ref,
        expected: model ? (g) => sharpen(model.winChance(g)) : null,
        win: WIN_WEIGHT[mode] > 0 ? winStrength(modeGames, mode, windows, weightOf) : null, winMatch: true
      }) }];
    }));
  }

  function applyRanked(players, games, asOf = Date.now()) {
    const modes = rankedModes(players, games, asOf);
    // Each mode's typical age: the median over drivers with a board's worth of games (all rated drivers if none); players
    // found in the games (model 39) don't move it, like the rest of the scale
    const found = new Set(players.filter((p) => !setsScale(p)).map((p) => key(p.player)));
    // Each driver's ranked games per mode, newer ones counting more, for PLAY_MIX
    const plays = new Map(players.map((p) => [key(p.player), [0, 0, 0]]));
    for (const g of games) {
      const i = MODES.findIndex(([mode]) => mode === g.mode); if (i < 0) continue;
      const w = recency(g.at, asOf, RANKED_HALF_LIFE);
      for (const n of [...g.A, ...g.B]) { const x = plays.get(key(n)); if (x) x[i] += w; }
    }
    const ageCenter = Object.fromEntries(MODES.map(([, k]) => {
      const rated = [...modes[k].rated.entries()].filter(([n, r]) => r.ovr != null && r.atN && !found.has(n)).map(([, r]) => r);
      const board = rated.filter((r) => r.games >= MODE_MIN_GAMES);
      const ages = (board.length ? board : rated).map((r) => ageDays(r.atSum / r.atN, asOf)).filter((d) => d != null).sort((a, b) => a - b);
      return [k, ages.length ? (ages[(ages.length - 1) >> 1] + ages[ages.length >> 1]) / 2 : 0];
    }));
    for (const p of players) {
      p.wv = VERSION;
      p.inactivityPenalty = null;
      for (const [mode, k] of MODES) {
        const name = key(p.player);
        const row = modes[k].rated.get(name);
        const fit = row ? modes[k].model?.driver(name) : null;
        const fed = row ? modes[k].feeding?.driver(name) : null;
        // Older field names are cleared so snapshots never mix versions
        for (const f of ['baselineOvr', 'baselineOvrShare', 'ratingOvr', 'pointsScoreShare', 'blocksScoreShare', 'pointsN', 'blocksScore', 'blocksAvg', 'blocksN', 'ownSkill']) delete p[k + f];
        // Age: the mode OVR loses AGE_PENALTY per day its games' average age (gamesAt below) is past the mode's typical age
        const at = row?.atN ? row.atSum / row.atN : null;
        p[k + 'ageAdjustment'] = row?.ovr == null ? null : ageAdjustment(at, asOf, ageCenter[k]);
        p[k + 'skill'] = row?.ovr == null ? null : round(bounded(row.ovr + p[k + 'ageAdjustment']));
        p[k + 'startingOvr'] = row?.startingOvr ?? null;
        p[k + 'action'] = row?.action ?? null;
        // Active contribution is scoring; inactive is defense and feeding together
        p[k + 'pointsScore'] = row?.actions.points?.score ?? null;
        p[k + 'inactiveScore'] = row?.inactiveScore ?? null;
        p[k + 'pointsAvg'] = round(fit?.rawAvg);
        p[k + 'pointsAdjustedAvg'] = row?.actions.points?.avg ?? null;
        p[k + 'pointsAdjustedN'] = row?.actions.points?.n ?? 0;
        // Team games where the match listed this driver's own points, so their share of the alliance score is known
        p[k + 'pointsSplitN'] = fit?.splitGames ?? 0;
        p[k + 'robotBaseline'] = round(fit?.baseline);
        p[k + 'defenseScore'] = row?.defenseScore ?? null;
        p[k + 'stopsScore'] = row?.actions.stops?.score ?? null;
        p[k + 'stopsAvg'] = row?.actions.stops?.avg ?? null;
        p[k + 'stopsN'] = row?.actions.stops?.n ?? 0;
        p[k + 'feedsScore'] = row?.actions.feeds?.score ?? null;
        p[k + 'feedsAvg'] = row?.actions.feeds?.avg ?? null;
        p[k + 'feedsRaw'] = round(fed?.raw);
        p[k + 'feedsN'] = row?.actions.feeds?.n ?? 0;
        // Each part's share of the starting OVR for this driver: they add up to 1 (feeding's grows with passing data)
        p[k + 'shares'] = row?.ovr == null ? null : Object.fromEntries(['points', 'stops', 'feeds'].map((f) => [f, round(row.partShares[f] * 1000) / 1000]));
        p[k + 'resultAdjustment'] = row?.adjustment ?? null;
        // Win strength on the OVR scale (2v2 and 3v3 only): who wins, adjusted for opponents and teammates
        p[k + 'winOvr'] = row?.winOvr ?? null;
        p[k + 'resultGames'] = row?.games ?? 0;
        // When this mode's games were played on average
        p[k + 'gamesAt'] = row?.atN ? Math.round(row.atSum / row.atN) : null;
        p[k + 'oppExp'] = row?.expected ?? null;
        p[k + 'oppExpGames'] = row?.games ?? 0;
      }
      // The games a mode counts as in that mix: halved for every RANKED_HALF_LIFE days its games are older than usual for the
      // mode, so a few old games weigh little (Firebolt13: ten 1v1 games, 18 days older than usual, cost about 3 points)
      for (const [, k] of MODES) {
        const old = ageDays(p[k + 'gamesAt'], asOf), n = p[k + 'resultGames'];
        p[k + 'countGames'] = old == null ? n : Math.round(10 * n * 2 ** (-Math.max(0, old - ageCenter[k]) / RANKED_HALF_LIFE)) / 10;
      }
      const played = plays.get(key(p.player)), total = played.reduce((s, x) => s + x, 0);
      MODES.forEach(([, k], i) => { p[k + 'playShare'] = total > 0 ? Math.round(1000 * played[i] / total) / 1000 : null; });
      p.rankedOverall = rankedOverall(p);
      p.scoringOverall = scoringOverall(p);
      /* Model 48 (Dec 13, the owner, after BossCamp asked why his 1v1 pulls his 3v3 down): the Mode OVR (skill) is the
         mode's own value, so a mode board and card show that mode alone. Leaning each mode toward the driver's level in
         the modes they play (BORROW, playedLevel) predicts that mode's games better (model 32: team-mode holdout error
         0.4900 -> 0.4783), so that value is kept as predSkill and the match predictors read it; borrowAdjustment is the
         difference. ownSkill stays, equal to skill. */
      for (const [, k] of MODES) p[k + 'ownSkill'] = p[k + 'skill'];
      for (const [mode, k] of MODES) {
        const own = p[k + 'ownSkill'];
        const toward = playedLevel(p, k);
        p[k + 'borrowAdjustment'] = own == null || toward == null ? null : round(BORROW[mode] * (toward - own));
        p[k + 'predSkill'] = own == null ? null : toward == null ? own : round(bounded(own + BORROW[mode] * (toward - own)));
      }
    }
    // Drivers from earlier seasons (carriedDrivers) and players found in the games (discoveredDrivers): last played is their
    // newest game in hand, which can be this season's
    const carried = new Map(players.filter((p) => p.carried || p.discovered).map((p) => [key(p.player), p]));
    if (carried.size) {
      for (const g of games) for (const n of [...(g.A || []), ...(g.B || [])]) {
        const p = carried.get(key(n));
        if (p && g.at > 0 && g.at <= asOf && !(p._last >= g.at)) p._last = g.at;
      }
      for (const p of carried.values()) {
        if (p._last) { p.lastPlayed = new Date(p._last).toISOString().slice(0, 10); p.daysInactive = Math.round(Math.max(0, asOf - p._last) / 864e5); }
        delete p._last;
      }
    }
    rankPositions(players);
  }

  // A mode board ranks only drivers with this many games in that mode (the owner's call): the games the mode OVR is built
  // from (resultGames, inside the window, any season), or the season's games where that isn't recorded. Display only: a
  // mode from fewer games still counts toward Ranked OVR.
  const MODE_MIN_GAMES = 20;
  const modeGames = (p, k) => p[k + 'resultGames'] ?? p[k + 'games'] ?? 0;
  // The overall board ranks only drivers with this many scored games across the three modes (the owner's call): the
  // 100-game rule counts every FRSim game, but OVR is built only from the games in each mode's window. Display only.
  // 60 since Dec 3 (was 75): the feed has no games before Nov 17, so early Season 1 players like dani fell short.
  const OVERALL_MIN_GAMES = 60;
  // The Tournament board ranks only drivers with this many tournament games weighted by age (ovrWeight; the owner's call,
  // Dec 6): since model 42 every tournament counts, so two October events (Adwaito1796, 6.8) put a driver #4 on games
  // that count a quarter each. Same as TOURNAMENT_PULL, where Tournament OVR gets half its share of Overall. Display only.
  const TOURNAMENT_MIN_GAMES = 8;
  const scoredGames = (p) => MODES.reduce((s, [, k]) => s + modeGames(p, k), 0);
  function rankPositions(players) {
    for (const [, k] of MODES) {
      const ranks = players.filter((p) => p[k + 'skill'] != null && modeGames(p, k) >= MODE_MIN_GAMES).sort((a, b) =>
        b[k + 'skill'] - a[k + 'skill'] || modeGames(b, k) - modeGames(a, k) ||
        a.player.localeCompare(b.player));
      players.forEach((p) => { p[k + 'rank'] = null; });
      ranks.forEach((p, i) => { p[k + 'rank'] = i + 1; });
    }
  }

  // The three modes with rankedModeWeights. A mode the driver has no score in counts 30% of the way from average (75) toward
  // their own average in the modes they play (a mode from few games keeps part of its distance from that, modeKeep), so playing every mode well still ranks above skipping one; with no score
  // in any mode there is none.
  // What each mode counts as in that mix: { mode, k, own (the mode's value, null if missing), counted, weight }. The page's
  // "why is X ahead" box reads it too.
  function modeCounts(player, field = 'skill') {
    // Ranked OVR is built from each mode's own OVR (before BORROW leans it toward Ranked OVR)
    const read = (k) => field === 'skill' && Number.isFinite(player[k + 'ownSkill']) ? player[k + 'ownSkill'] : player[k + field];
    const played = MODES.map(([, k]) => read(k)).filter(Number.isFinite);
    if (!played.length) return null;
    const missing = 75 + (played.reduce((a, b) => a + b, 0) / played.length - 75) * MISSING_KEEP;
    const value = (mode, k) => { const v = read(k), g = player[k + 'countGames'] ?? player[k + 'resultGames'];
      if (!Number.isFinite(v)) return missing;
      return MODE_PULL > 0 && Number.isFinite(g) ? missing + (v - missing) * modeKeep(mode, g) : v; };
    const share = MODES.map(([, k]) => player[k + 'playShare']), shared = share.every(Number.isFinite);
    return MODES.map(([mode, k], i) => ({ mode, k, own: Number.isFinite(read(k)) ? read(k) : null, counted: value(mode, k),
      weight: shared ? (1 - PLAY_MIX) * rankedModeWeights[mode] + PLAY_MIX * share[i] : rankedModeWeights[mode] }));
  }
  // How much of a mode's own OVR counts: games / (games + MODE_PULL), scaled so a full window counts in full. Until model
  // 52 a full window kept only 88% (1v1) or 94%, so Ranked OVR sat under the average of three full modes.
  // games: the mode's games, fewer when they are old (countGames, model 53).
  function modeKeep(mode, games) {
    const full = RANKED_WINDOW[mode];
    return Math.min(1, games / (games + MODE_PULL) * (full + MODE_PULL) / full);
  }
  // What each mode adds to the Ranked OVR gap between two drivers (modeCounts of each), adding up to the whole gap: the
  // difference in the mode at their average weight, plus what playing that mode more or less does for them
  function modeGaps(ca, cb) {
    const level = [...ca, ...cb].reduce((s, c) => s + c.weight * c.counted, 0) / 2;
    return ca.map((x, i) => (x.weight + cb[i].weight) / 2 * (x.counted - cb[i].counted)
      + (x.weight - cb[i].weight) * ((x.counted + cb[i].counted) / 2 - level));
  }
  // The level a mode leans toward (BORROW): the driver's own OVRs in the modes they play, this mode in full and each
  // other mode by games / (games + MODE_PULL). With one mode played it is that mode, so nothing moves.
  function playedLevel(player, k) {
    const parts = [];
    for (const [mode, j] of MODES) { const v = player[j + 'ownSkill'], g = player[j + 'resultGames'];
      if (!Number.isFinite(v)) continue;
      parts.push([v, rankedModeWeights[mode] * (j === k || !(MODE_PULL > 0) ? 1 : (Number.isFinite(g) ? g : 0) / ((Number.isFinite(g) ? g : 0) + MODE_PULL))]); }
    return round(weighted(parts));
  }
  function acrossModes(player, field) {
    const counts = modeCounts(player, field);
    return counts ? round(weighted(counts.map((c) => [c.counted, c.weight]))) : null;
  }
  const rankedOverall = (player) => acrossModes(player, 'skill');
  // Scoring across modes (the overall board's Scoring column): each mode's active part, mixed the same way
  const scoringOverall = (player) => acrossModes(player, 'pointsScore');

  // Ranked rankedWeight, tournaments the rest (0% in models 26-36, 30% since 37). A tournament OVR from few games gives part of its share back to ranked; with no game
  // count given it counts in full.
  const tournamentShare = (games) => (1 - rankedWeight) * (Number.isFinite(games) ? games / (games + TOURNAMENT_PULL) : 1);
  // Joins tournament OVRs rated apart (each season rates its own tournaments). Each one weighs its recency-weighted games,
  // aged by the time from its latest tournament (ovrAt) to the newest tournament anywhere (newest), the same 7-day halving
  // as inside a season. Rows from before model 20 (no ovrAt) fall back to the latest one.
  function tournamentBlend(rows, newest) {
    const rated = rows.filter((r) => r && Number.isFinite(r.ovr));
    if (!rated.length) return null;
    const last = rated[rated.length - 1];
    if (!Number.isFinite(newest) || !rated.every((r) => Number.isFinite(r.ovrAt) && Number.isFinite(r.ovrWeight))) {
      return { ovr: last.ovr, ovrWeight: Number.isFinite(last.ovrWeight) ? last.ovrWeight : last.ovrGames ?? null, ovrAt: last.ovrAt ?? null };
    }
    const w = rated.map((r) => r.ovrWeight * recency(r.ovrAt, newest, TOURNAMENT_HALF_LIFE));
    const total = w.reduce((s, x) => s + x, 0);
    return {
      ovr: total > 0 ? round(rated.reduce((s, r, i) => s + r.ovr * w[i], 0) / total) : last.ovr,
      ovrWeight: Math.round(10 * total) / 10,
      ovrAt: Math.max(...rated.map((r) => r.ovrAt))
    };
  }
  function overall(ranked, tournament, games) {
    if (!Number.isFinite(tournament)) return round(ranked);
    if (!Number.isFinite(ranked)) return round(tournament);
    const share = tournamentShare(games);
    return round(ranked * (1 - share) + tournament * share);
  }

  // Scores from an earlier season (any formula) placed on this scale: that season's average driver in a mode is 75 and one
  // spread is 10 points, and a mode with few games is pulled toward 75 (as if 15 average games were added).
  function archivedScale(values) {
    const v = values.filter(Number.isFinite);
    if (v.length < 5) return () => null;
    const center = mean(v), spread = Math.max(1, Math.sqrt(mean(v.map((x) => (x - center) ** 2))));
    return (x, games) => Number.isFinite(x)
      ? round(bounded(neutral + 10 * (x - center) / spread * (games > 0 ? games / (games + 15) : 1))) : null;
  }

  // Drivers from earlier seasons who are not in this collection (not on a top board now) are scored too, from their games
  // in the game archive and the match feed. earlier: their saved rows, newest season first, under current names. Records
  // start at 0 here; the site adds the saved seasons' records. FRSim resets ratings each season, so an earlier rating is
  // put on this season's scale: drivers who played both seasons show how the two line up (same place in the spread).
  // Who sets the OVR scale (75 = their average): drivers on a top board now or on one in a saved season. Players found
  // under the boards (model 39/40) don't, and since model 50 neither does an earlier season's driver who was only ever
  // found there: when Season 3 began, Season 2's 665 found players became carried rows and set the scale with the board
  // drivers, which lifted everyone about 3 points on Dec 14 (median Ranked OVR 70.2 -> 72.8).
  const setsScale = (p) => !p.discovered && !p.found && !p.under;
  // Marks rows that don't set the scale with `under`: carried rows (earlier seasons' drivers not on a board now) that no saved
  // season had on a board, and in a season's first BOARD_DAYS days its new board drivers too. Boards start empty, so at
  // first they list whoever has finished placement: on Season 4's first day that lifted everyone about 2 points.
  // earlier: every saved season's rows, under current names. seasonStart, asOf: ms.
  const BOARD_DAYS = 7;
  function markUnder(players, earlier, { seasonStart = null, asOf = Date.now() } = {}) {
    const top = new Set((earlier || []).filter((r) => r && r.player && setsScale(r)).map((r) => key(r.player)));
    const young = Number.isFinite(seasonStart) && asOf - seasonStart < BOARD_DAYS * 864e5 && top.size > 0;
    for (const p of players) {
      if ((p.carried || (young && !p.found && !p.discovered)) && !top.has(key(p.player))) p.under = true; else delete p.under;
    }
    return players;
  }

  function carriedDrivers(players, earlier) {
    const now = new Map(players.map((p) => [key(p.player), p]));
    const last = new Map();
    for (const r of earlier || []) if (r && r.player && !last.has(key(r.player))) last.set(key(r.player), r);
    const spread = (v) => { const c = mean(v); return [c, Math.sqrt(mean(v.map((x) => (x - c) ** 2)))]; };
    const scale = Object.fromEntries(MODES.map(([, k]) => {
      const pairs = [...last.values()].map((r) => [r[k + 'rating'], now.get(key(r.player))?.[k + 'rating']]).filter(([a, b]) => observed(a) && observed(b));
      if (pairs.length < 10) return [k, (v) => v];
      const [c1, s1] = spread(pairs.map((x) => x[0])), [c2, s2] = spread(pairs.map((x) => x[1]));
      return [k, (v) => Math.round(c2 + (v - c1) * (s1 > 0 ? s2 / s1 : 1))];
    }));
    const out = [];
    for (const r of last.values()) {
      if (now.has(key(r.player))) continue;
      const row = { player: r.player, was: r.was ?? null, region: r.region ?? null, lastPlayed: r.lastPlayed ?? null, carried: true };
      for (const [, k] of MODES) {
        row[k + 'rating'] = observed(r[k + 'rating']) ? scale[k](r[k + 'rating']) : null;
        for (const f of ['wins', 'losses', 'draws', 'games']) row[k + f] = 0;
      }
      out.push(row);
    }
    return out;
  }

  // Model 39 (the owner: "score everyone with 100+ games"): only top-board drivers and earlier seasons' saved drivers had a
  // row, so a player under the boards (xav: 146 games, mostly 1v1) showed up only as a teammate or opponent. Everyone with
  // DISCOVER_GAMES ranked games in hand (archive and feed, every season and mode, current names) now gets a row and is
  // scored like any driver. Since model 40 the collector reads their FRSim profiles (found: true, see collect.js), which
  // gives region, rating, rank, FRSim's own records, old names and the smurf check; a row from here (discovered: true)
  // is the fallback for a player whose profile couldn't be read, or a re-score with no network. They were already in
  // every fit as teammates and opponents; neither kind sets the scale (75 is
  // still the average top-board driver, rateMode's reference), or 458 mostly weaker players would lift everyone about 4
  // points and squeeze the top against 99. gamesInHand counts them all for the 100-game rule; the records count this season's games in
  // hand (from `from`). They have no profile, so no FRSim rating, rank or region, and no smurf check: a name on the
  // excluded list stays out.
  const DISCOVER_GAMES = 100;
  function discoveredDrivers(players, games, from = 0, excluded = []) {
    const skip = new Set([...players.map((p) => key(p.player)), ...excluded.map((x) => key(String(x.player || x)))]);
    const per = new Map();
    for (const g of games) {
      if (!g || !MODES.some(([m]) => m === g.mode)) continue;
      const k = 'm' + g.mode[0] + '_';
      for (const [side, won] of [[g.A || [], g.y], [g.B || [], 1 - g.y]]) for (const n of side) {
        if (!n || typeof n !== 'string' || skip.has(key(n))) continue;
        let r = per.get(key(n));
        if (!r) { r = { player: n, n: 0, last: 0, rec: {} }; for (const [, mk] of MODES) r.rec[mk] = [0, 0, 0]; per.set(key(n), r); }
        r.n++; if (g.at > r.last) r.last = g.at;
        if (g.at >= from) r.rec[k][won === 1 ? 0 : won === 0 ? 1 : 2]++;
      }
    }
    const out = [];
    for (const r of per.values()) {
      if (r.n < DISCOVER_GAMES) continue;
      const row = { player: r.player, was: null, region: null, lastPlayed: r.last ? new Date(r.last).toISOString().slice(0, 10) : null, discovered: true, gamesInHand: r.n };
      for (const [, k] of MODES) { const [w, l, d] = r.rec[k]; Object.assign(row, { [k + 'rating']: null, [k + 'wins']: w, [k + 'losses']: l, [k + 'draws']: d, [k + 'games']: w + l + d }); }
      out.push(row);
    }
    return out.sort((a, b) => b.gamesInHand - a.gamesInHand);
  }

  // Upsets of the week for the home page: ranked games in the last 7 days that the side with the lower Mode OVR won, by how
  // unlikely the win was from the OVR gap (the page predictor's scale, UPSET_LOGIT OVR points per logit; side = average).
  // Today's OVRs, not the ones on the day. Every player in the game needs a Mode OVR; one row per lineup (its biggest upset).
  // Only giants count as beaten: the losing side averages UPSET_GIANT+ (80 is about a top-50 driver).
  const UPSET_GIANT = 80;
  const UPSET_LOGIT = { 1: 5.25, 2: 3.5, 3: 3.5 };
  function weeklyUpsets(players, games, asOf, n = 10) {
    const ovr = new Map(players.map((p) => [key(p.player), p]));
    const from = asOf - 7 * 864e5, best = new Map();
    for (const g of games) {
      if (!g || !(g.at >= from && g.at <= asOf) || (g.y !== 0 && g.y !== 1) || !Array.isArray(g.A) || !Array.isArray(g.B)) continue;
      const k = 'm' + String(g.mode)[0] + '_', size = Number(String(g.mode)[0]);
      if (!UPSET_LOGIT[size] || g.A.length !== size || g.B.length !== size) continue;
      const side = (names) => { const v = names.map((x) => { const o = ovr.get(key(x)); return o ? o[k + 'predSkill'] ?? o[k + 'skill'] : undefined; }); return v.every((x) => Number.isFinite(x)) ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      const a = side(g.A), b = side(g.B); if (a == null || b == null) continue;
      const [win, lose, w, l] = g.y === 1 ? [g.A, g.B, a, b] : [g.B, g.A, b, a];
      const chance = 1 / (1 + Math.exp((l - w) / UPSET_LOGIT[size]));
      if (chance >= 0.25 || l < UPSET_GIANT) continue;
      const lineup = g.mode + '|' + [win.map(key).sort().join(','), lose.map(key).sort().join(',')].join('>');
      const have = best.get(lineup);
      if (!have || chance < have.chance) best.set(lineup, { at: g.at, mode: g.mode, winners: win, losers: lose, winOvr: round(w), loseOvr: round(l),
        chance: Math.round(chance * 1000) / 1000, score: Array.isArray(g.score) ? (g.y === 1 ? g.score : [g.score[1], g.score[0]]) : null });
    }
    return [...best.values()].sort((x, y) => x.chance - y.chance || y.loseOvr - x.loseOvr).slice(0, n);
  }

  // A renamed driver can be left with two rows: the profile read under the new name, and last run's saved row under the old
  // name (reused until its own turn comes). Rows are the same driver when one lists the other's name as an old name ("was");
  // the freshest wins (top-board rows are read every run; others by profileAt). Jester / NotJEster renamed back and forth and
  // had a row under each name, each listing the other.
  // A driver can take a name someone else just gave up (Dec 28: EinSteiner3 became Aiden, and eight seconds later
  // Unethical_Hoops became EinSteiner3), so with dates a row under an old name only goes when it was saved before the rename.
  function dropStaleRenames(players) {
    const fresh = (p) => (p.profileAt != null ? p.profileAt : (p.carried || p.found || p.discovered) ? 0 : Infinity);
    const byName = new Map(players.map((p) => [key(p.player), p])), drop = new Set();
    for (const p of [...players].sort((a, b) => fresh(b) - fresh(a))) {
      if (drop.has(p)) continue;
      for (const [w, until] of oldNamesOf(p)) {
        const q = byName.get(key(w));
        if (q && q !== p && !drop.has(q) && (until == null ? fresh(q) <= fresh(p) : fresh(q) < until)) drop.add(q);
      }
    }
    return { players: players.filter((p) => !drop.has(p)), dropped: [...drop].map((p) => p.player) };
  }
  // A driver's old names as [name, when they gave it up (ms) or null]: oldNames from FRSim's profile, or the plain "was"
  // list of rows saved before Dec 28. A row's own name can be in oldNames (Jester -> NotJEster -> Jester).
  function oldNamesOf(p) {
    const dated = (p.oldNames || []).filter((x) => Array.isArray(x) && typeof x[0] === 'string' && x[0]);
    if (dated.length) return dated.map(([w, u]) => [w, Number.isFinite(u) ? u : null]);
    return [].concat(p.was || []).filter((w) => typeof w === 'string' && w && key(w) !== key(p.player)).map((w) => [w, null]);
  }

  // Who a name meant at a given time, as the driver's current name. Games, saved days and ended seasons carry the name
  // used then, and names get reused, so a plain old -> current list mixes two people up.
  //   current: { rows, at }: the newest rows and when they were read. earlier: [{ rows, at }]: ended seasons, oldest first.
  // resolve(name, at): the driver who gave the name up first after that time, else the driver who has it now, else the
  // last one who had it; names known only from undated lists are followed as before (newest evidence wins). FRSim never
  // lists the name a driver has now, so going back to an own old name (Pancake -> hey_Zislin -> Pancake) looks like taking
  // someone's: such games stay the driver's unless they are more than they ever played (markTaken, a row's tookName).
  // Then they are kept apart (LOST) until the earlier owner is found.
  const LOST = ' (old)';
  function nameBook(current = { rows: [] }, earlier = []) {
    const held = new Map(), now = new Map(), loose = new Map(), spell = new Map(), olds = new Map(), since = new Map(), taken = new Set();
    const readAt = (p, at) => (p.profileAt != null ? p.profileAt : (p.carried || p.found || p.discovered) ? 0 : at ?? Infinity);
    // A driver's profile, read at `at`: replaces what was known about them. since: when they took the name they have now
    function add(player, names, at = Infinity) {
      const k = key(player); spell.set(k, player);
      for (const list of held.values()) for (let i = list.length - 1; i >= 0; i--) if (key(list[i].to) === k) list.splice(i, 1);
      const had = now.get(k); if (!had || at >= had.at) now.set(k, { player, at });
      const took = Math.max(-Infinity, ...(names || []).filter(([w, u]) => Number.isFinite(u) && key(w) !== k).map(([, u]) => u)); since.set(k, took);
      for (const [w, until] of names || []) {
        const o = key(w); if (!spell.has(o)) spell.set(o, w);
        if (o !== k) { if (!olds.has(k)) olds.set(k, new Set()); olds.get(k).add(w); }
        if (until == null) { if (o !== k) loose.set(o, { to: player, at: Infinity }); continue; }
        if (!held.has(o)) held.set(o, []);
        held.get(o).push({ until, to: player }); held.get(o).sort((a, b) => a.until - b.until);
        const holder = now.get(o); if (o !== k && holder && holder.at < until) now.delete(o);
      }
    }
    for (const { rows, at } of earlier) for (const p of rows || []) if (p && p.player) {
      if (!spell.has(key(p.player))) spell.set(key(p.player), p.player);
      for (const [w] of oldNamesOf(p)) if (key(w) !== key(p.player)) { loose.set(key(w), { to: p.player, at }); if (!spell.has(key(w))) spell.set(key(w), w); }
    }
    for (const p of [...(current.rows || [])].filter((p) => p && p.player).sort((a, b) => readAt(a, current.at) - readAt(b, current.at))) { add(p.player, oldNamesOf(p), readAt(p, current.at)); if (p.tookName) taken.add(key(p.player)); }
    function resolve(name, at = Infinity) {
      if (typeof name !== 'string' || !name) return name;
      let n = name, t = at ?? Infinity; const seen = new Set();
      for (;;) {
        const k = key(n); if (seen.has(k)) return n; seen.add(k);
        const list = held.get(k), hit = list && list.find((x) => x.until >= t);
        if (hit) return hit.to;
        if (now.has(k) && !(t < since.get(k))) return now.get(k).player;
        if (list && list.length) return list[list.length - 1].to;
        const l = loose.get(k); if (!l) return now.has(k) ? now.get(k).player + (taken.has(k) ? LOST : '') : n;
        n = l.to; t = l.at ?? t;
      }
    }
    // The name a driver went by at a time (the other way round), for rows saved about an earlier day or season
    function nameAt(player, at) {
      let best = null; const k = key(player);
      for (const [o, list] of held) for (const x of list) if (key(x.to) === k && x.until >= at && (!best || x.until < best.until)) best = { until: x.until, name: spell.get(o) };
      return best ? best.name : player;
    }
    // Marks the names in these games that were someone else's before: with them, the driver who has the name now would
    // have more ranked games than FRSim's own count (life: a function, name -> lifetime games or null). games: the same
    // matches can come from two sources, so each source is its own list of [time, names] and the larger count is used.
    function markTaken(sources, life) {
      const most = new Map(), maybe = new Set();
      for (const games of sources) {
        const c = new Map();
        for (const [at, list] of games) for (const n of list) {
          if (typeof n !== 'string') continue;
          const to = key(resolve(n, at)); c.set(to, (c.get(to) || 0) + 1);
          if (to === key(n) && at < since.get(to)) maybe.add(to);
        }
        for (const [k, v] of c) most.set(k, Math.max(most.get(k) || 0, v));
      }
      for (const k of maybe) { const had = life(now.get(k).player); if (had != null && most.get(k) > had * 1.1 + 10) taken.add(k); }
    }
    return { add, resolve, markTaken, isTaken: (n) => taken.has(key(n)), nameAt, names: () => [...spell.values()], isCurrent: (n) => now.has(key(n)), since: (n) => since.get(key(n)) ?? -Infinity,
      oldNames: (player) => [...(olds.get(key(player)) || [])] };
  }

  // Every season's record from the games in hand (archive and feed, every mode, current names): handWins / handLosses /
  // handDraws. The page uses it for the all-seasons record when it holds more games than the saved seasons and FRSim's
  // lifetime record (a player with no earlier-season row whose profile hasn't been read again yet). Display only.
  function handRecords(players, games) {
    const by = new Map(players.map((p) => [key(p.player), [0, 0, 0]]));
    for (const g of games) {
      if (!g || !Array.isArray(g.A) || !Array.isArray(g.B) || ![0, 0.5, 1].includes(g.y)) continue;
      for (const [side, won] of [[g.A, g.y], [g.B, 1 - g.y]]) for (const n of side) {
        const r = typeof n === 'string' && by.get(key(n)); if (r) r[won === 1 ? 0 : won === 0 ? 1 : 2]++;
      }
    }
    for (const p of players) { const [w, l, d] = by.get(key(p.player)); p.handWins = w; p.handLosses = l; p.handDraws = d; }
  }

  // Partners and matchups from the games in hand, for drivers whose FRSim People tab isn't read (found and discovered
  // players get a profile read only). Same rules as score.js (8+ games together or against there; 3 here, since fewer games are in hand than FRSim counts): partners by (wins + 3) /
  // (games + 5), the best and toughest matchup by win and loss rate, and who they lose to most. Rows carry fromGames.
  const PEOPLE_MIN = 3;
  function peopleFromGames(names, games) {
    const want = new Map(names.map((n) => [key(n), n])), P = new Map();
    const rec = (m, n) => { let r = m.get(n); if (!r) { r = { w: 0, l: 0, t: 0, games: 0 }; m.set(n, r); } return r; };
    for (const g of games) {
      if (!g || !Array.isArray(g.A) || !Array.isArray(g.B)) continue;
      for (const [mine, opp, res] of [[g.A, g.B, g.y], [g.B, g.A, g.y == null ? null : 1 - g.y]]) for (const n of mine) {
        const me = typeof n === 'string' && want.get(key(n)); if (!me) continue;
        let p = P.get(me); if (!p) { p = { with: new Map(), vs: new Map() }; P.set(me, p); }
        const add = (r) => { r.games++; if (res === 1) r.w++; else if (res === 0) r.l++; else r.t++; };
        for (const t of mine) if (t !== n && typeof t === 'string') add(rec(p.with, t));
        for (const o of opp) if (typeof o === 'string') add(rec(p.vs, o));
      }
    }
    const teammates = [], rivals = [];
    // Ties go to more games together, then the name, so the collector and rescore.js (which see the games in a different
    // order) pick the same people
    const tie = (a, b) => b[1].games - a[1].games || (key(a[0]) < key(b[0]) ? -1 : key(a[0]) > key(b[0]) ? 1 : 0);
    for (const [n, p] of P) {
      [...p.with].filter(([, r]) => r.games >= PEOPLE_MIN).map(([t, r]) => [t, r, (r.w + 3) / (r.games + 5)]).sort((a, b) => b[2] - a[2] || tie(a, b)).slice(0, 3)
        .forEach(([t, r], j) => teammates.push({ player: n, pick: j + 1, teammate: t, wins: r.w, losses: r.l, draws: r.t, games: r.games, winPct: Math.round(1000 * r.w / r.games) / 10, fromGames: true }));
      const vs = [...p.vs].filter(([, r]) => r.games >= PEOPLE_MIN);
      const easy = vs.slice().sort((a, b) => b[1].w / b[1].games - a[1].w / a[1].games || b[1].w - a[1].w || tie(a, b))[0];
      const tough = vs.filter(([, r]) => r.l > 0).sort((a, b) => b[1].l / b[1].games - a[1].l / a[1].games || b[1].l - a[1].l || tie(a, b))[0];
      const most = [...p.vs].filter(([, r]) => r.l > 0).sort((a, b) => b[1].l - a[1].l || a[1].w - b[1].w || tie(a, b))[0];
      if (easy) rivals.push({ player: n, kind: 'Best matchup', opponent: easy[0], wins: easy[1].w, losses: easy[1].l, fromGames: true });
      if (tough) rivals.push({ player: n, kind: 'Toughest matchup', opponent: tough[0], wins: tough[1].w, losses: tough[1].l, fromGames: true });
      if (most && most[0] !== (tough && tough[0])) rivals.push({ player: n, kind: 'Loses to most', opponent: most[0], wins: most[1].w, losses: most[1].l, fromGames: true });
    }
    return { teammates, rivals };
  }

  // Model 40: the games in hand (raw archive rows and feed matches) under current names, for finding players to read
  // before scoring. alias: old name -> current (lowercase keys). Unmarked feed matches count when likelyRanked.
  // names: a nameBook (who had the name when the game was played), or a plain old -> current list
  function gamesInHand(archive = [], feed = [], names = {}) {
    const al = names.resolve ? null : new Map(Object.entries(names).map(([a, b]) => [a.toLowerCase(), b]));
    const cur = names.resolve || ((n) => { let x = n; for (let i = 0; i < 10 && x && al.has(String(x).toLowerCase()); i++) x = al.get(String(x).toLowerCase()); return x; });
    const byId = new Map();
    for (const r of archive) { if (!Array.isArray(r?.a) || !Array.isArray(r?.b)) continue; const g = archiveGame({ ...r, a: r.a.map((n) => cur(n, r.at)), b: r.b.map((n) => cur(n, r.at)) }); if (g) byId.set(g.id, g); }
    const likely = likelyRanked(feed);
    for (const f of feed) { if (!f || byId.has(f.id) || !Array.isArray(f.d) || !(f.k === 'ranked' || likely.has(f.id))) continue; const g = feedGame({ ...f, d: f.d.map((x) => [cur(x[0], f.at), ...x.slice(1)]) }); if (g) byId.set(g.id, g); }
    return [...byId.values()];
  }

  const api = { VERSION, MODES, rankedModeWeights, MISSING_KEEP, MODE_PULL, PLAY_MIX, modeKeep, modeGaps, BORROW, LOW_TARGET, AGE_PENALTY, AGE_CAP, ageAdjustment, rankedWeight, TOURNAMENT_PRIOR, TOURNAMENT_PULL, TOURNAMENT_RANKED_PULL, TOURNAMENT_NO_RANKED, TOURNAMENT_ALL, tournamentShare, RANKED_HALF_LIFE, TOURNAMENT_HALF_LIFE, TOURNAMENT_RECENT, RANKED_WINDOW,
    PART_PULL, FEED_PULL, RESULT_PULL, CLIP, MODE_MIN_GAMES, modeGames, OVERALL_MIN_GAMES, TOURNAMENT_MIN_GAMES, scoredGames, recentWindows, scoringOverall,
    actionShares, inactiveSplit, actionWeights, observed, validScore, completeGame, archiveGame, feedGame, fillScore, attachFeedStats, likelyRanked, REMATCH_MINUTES, robotId, scoreRows, scoringModel,
    feedingModel, rateMode, applyRanked, carriedDrivers, markUnder, BOARD_DAYS, setsScale, discoveredDrivers, DISCOVER_GAMES, gamesInHand, peopleFromGames, handRecords, weeklyUpsets, UPSET_LOGIT, supportRobots, displayOvr, displayLinear, DISPLAY_KNEE, DISPLAY_CEIL, dropStaleRenames, nameBook, LOST, oldNamesOf, WIN_WEIGHT, TOURNAMENT_WIN_WEIGHT, TOURNAMENT_OWN_SPLIT, DISPLAY_STRETCH, winStrength, EXPECT_SHARP, sharpen, XDEF_RHO, XDEF_PULL, ELITE_DEF, eliteInactive,
    rankPositions, rankedOverall, modeCounts, playedLevel, overall, tournamentBlend, archivedScale, weighted, round, recency };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.FP_OVR = api;
})();
