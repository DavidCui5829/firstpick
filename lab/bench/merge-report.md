# Merge report: David's model and Tommy's model

**Draft:** the re-tune and the combined batch are still running. Placeholders in capitals get their numbers when they finish.

Dec 2, 2026. Branch `merged-model`. Nothing is live and no PR is open. The council record is in `council-2026-12-02.md`, and the tools are in this folder (`README.md`).

## Short answer

- **Tommy's lead came from a leak.** His in-game rank bonus read FRSim ratings from Dec 2, after the test games. With ratings taken as of each test day, his model is behind on every test. On the 1,312 games he rates in full: log loss 0.5902 vs 0.5495, right 68.1% vs 71.8%. Backtest: 67.4% vs 72.1%.
- **None of Tommy's parts beat noise when added to David's model.** Most tie. Seven make it worse: Season 2 only, a 50-game window, blocks, 50/50 in 1v1, top-30 results, his result bonuses together, and those bonuses in place of David's results.
- **Most of David's parts earn their place** when switched off one at a time: borrowing, the age penalty, the few-game pulls, the cross-mode defense start, the clip (on points per side) and elite 1v1 defense (on calibration). 60/40 in 1v1 beats 50/50.
- **Three of David's parts tie on every test:** win strength, the sharpened expected result and feeding. By the brief's rule the simpler model would drop them. You asked for the first two, and feeding is in your spec, so they're questions for you (Q10, Q11).
- **Tournaments at 30%** tie on predictions (they can't change any) and win the list by 3.5 points. By the brief's rule that makes Tommy's way the winner, but it reverses your call, so it's Q1.
- **Re-tuning:** RETUNE_SHORT
- **So the merged model is model 36 as it stands**, until you answer the questions. MERGED_NOTE

## How it was tested

The brief's step 1, with the council's fairness rules.

- **Same data.** Both models train on the same games: the feed and archive games before each test day, with current names. Tommy's lab ran in a browser (Playwright) on those games, with a small patch so it scores as of each test day (`tommy/lab-bench.patch`). The brief asked for a port of `lab.js` to an `ovr.js`-shaped file. Running his real code instead rules out bugs from porting.
- **No leaks.** FRSim ratings come from main's daily snapshots (`ratings/`), so they exist only from Nov 29. Season 2 games played, the top-30 set, win rates, idle days and titles are all taken as of each test day.
- **Holdout.** 10 days before `last-full.json`'s `generatedAt` (Dec 1, 22:20 UTC). Tune days: Nov 21, 23, 25, 27, 29. Check days: Nov 22, 24, 26, 28, 30. Every settings choice is made on tune days only.
- **Backtest.** 285 of main's archive games after the cut (the copy of Dec 2, 05:30 UTC).
- **Fixed test set.** Every arm is scored on the same games: those where model 36 rates every driver. A driver an arm can't rate counts as 75.
- **Fair scale.** Each arm gets its own logistic slope (1v1 and team apart), fitted on tune days. A different scale can't win.
- **Noise.** The council doubled the brief's bar. A change beats noise when log loss moves 0.002 or more and the 95% interval (resampling whole days) excludes 0, and the backtest is no worse than 2 standard errors. Right picks: 0.5 points. List: 2 points.
- **Ties.** If the holdout ties, the list decides. If both tie, the simpler way wins. For parts that act on points (clip, AFK drop, defense, blocks), points per side breaks the tie first (council ruling). Where a part has no setting to pick, the 10-day number is shown too.
- **List.** The 27 names, only as a check. Pairs in the list's order, average places off, within 3, and both halves (odd and even places).

Model 36 reproduces its own number: 10-day log loss 0.5774 (target 0.5773 ±0.0002).

## 1. Part by part

David's way is model 36 itself: check days 0.5738 / 69.3% right (3,764 games), backtest 0.5434 / 71.8% (285), list 77.4%. Tommy's way is model 36 with that one part swapped. Numbers are the change in log loss ×1000 on check days, with the 95% interval. Plus is worse for Tommy's way (or for the part switched off). "bt" is the backtest change (±2 SE). List is the share of list pairs in order. The appendix has both sides' right % for every run.

| # | Part | David | Tommy | Winner | Numbers | Why |
|---|---|---|---|---|---|---|
| 1a | Which games | All seasons, 21-day half-life | Season 2 only | **David** | +97.1 [59.7, 127.4]; on Season 2 test days only +40.8 [19.3, 62.3]; bt +28.0 (±22.9); list 73.3 | Throws away games. Skill didn't reset when FRSim's ratings did. |
| 1b | Window | 75 / 150 games | 50 | **David** | +2.2 [1.0, 3.6]; 10 days +2.2 [0.5, 3.9]; bt +2.0 (±9.3); points per side +0.39 [0.13, 0.62]; list 76.2 | Fewer games, worse on every test. |
| 2a | Defense method | Joint fit of points prevented | Held down, weighted by opponent strength | **David** | Weights on the joint fit, x1.5 per SD: −0.1 [−0.8, 0.6], x2: +0.1 [−0.8, 0.8]; points per side −0.04 / +0.03 (ties); list 77.2 / 76.6. Known-value replay, 3v3: joint r .722, weighted .643, held down .471 | Ties on real games; the replay favours the joint fit (its caveat: the simulated world is the joint fit's own). No weights is simpler. |
| 2b | Blocks | Out | 30% of team defense | **David** | Best of 15/30/50% on tune days was 15%: +4.3 [1.6, 10.1] on team games; bt +7.1 (±15.1) | Worse beyond noise even at half Tommy's weight. Approximated after the fit. |
| 2c | Feeding | In, gains weight with passing data | Out | **Tommy by the tie rule, your call** (Q11) | 0.0 (no passing data before Nov 30, so the holdout can't see it); bt −9.1 (±10.3); list 77.1, within 3: 13 vs 10 | Ties everywhere, and out is simpler. It's in your spec. |
| 2d | 1v1 split | 60/40 | 50/50 | **David** | +4.1 [0.1, 7.0]; bt −0.1; Inactive 90+ group wins 6.7% fewer than expected (3.4% more with 60/40); list 76.5 | Worse beyond noise, and it misreads elite defenders. |
| 2e | Elite 1v1 defense (David only) | Above 95 counts double | None | **David** | Off: +0.2 [0.1, 0.5]; Inactive 90+ group wins 6.9% more than expected (3.4% with it) | Ties on log loss, but fails the council's 2-point calibration bar for elite defenders, which is its job. |
| 2f | Cross-mode defense start (David only) | On | None | **David** | Off: +2.0 [1.2, 3.6]; 10 days +2.7 [1.7, 4.1]; bt +4.7 (±3.8); points per side +0.23 [0.05, 0.48] | Worse beyond noise. |
| 3a | Opponent / teammate | Fitted, inside the points fit and result adjustment | Capped reward, up to ±10 | **David** | On top, best ±2: 0.0 [−1.1, 0.9]; bt +0.7; list 78.2. ±10 was worst on tune days (0.5871 vs 0.5814) | Tie; leaving it out is simpler. |
| 3b | Sharpened expected result (David only) | Odds squared | None | **Tie, your call** (Q10) | Off: −0.7 [−3.0, 2.1]; 10 days −0.9 [−2.2, 0.5]; bt +0.7; list 77.4 | Ties everywhere. You asked for it (model 24). |
| 3c | Top-30 results | None | Up to ±10 | **David** | Best ±2: +0.4 [−1.3, 1.6]; bt +5.8 (±3.7); list 78.6 | Backtest worse beyond noise. |
| 4a | Win strength (David) | 15% in team modes | None (win-rate bonus instead) | **Tie, your call** (Q10) | Off: −0.3 [−1.3, 0.8]; 10 days −0.1; bt +1.5; list 78.5 | Ties everywhere. You asked for it (model 21). |
| 4b | Result adjustment (David) | Results vs expected, scale 35 | None | **David** | Off: +0.7 [−2.9, 6.5]; bt −4.0; list 75.9. With win strength also off: right picks 68.5% vs 69.3% (−0.8, beyond the 0.5 bar) | Needed unless win strength stays. Keeping both, or one, is Q10. |
| 4c | Win-rate bonus | None | 0.5 per 10% above 50% | **David** | Best 0.5: 0.0 [−1.8, 1.2]; bt +1.6; list 78.9 | Tie; leaving it out is simpler. |
| 4d | Tommy's results in place of David's | Win strength + result adjustment | Win rate + opponent/teammate + top 30 | **David** | Best 0.5/5/5: +5.9 [−1.3, 11.6]; bt +23.5 (±18.8); right 68.2% vs 69.3% | Backtest worse beyond noise. |
| 4e | Tommy's result bonuses together, on top | None | Win rate + top 30 + games played | **David** | Best 0.5/5/2: +2.7 [−1.0, 5.5]; bt +15.4 (±10.5); list 77.8 | Backtest worse beyond noise. |
| 4f | FRSim rating | 0 in OVR, 10% in the page predictor | Up to +20 | **David** | Check is Nov 30 only (649 games). Against model 36 with the rating in its predictor: capped bonus, best +5: +0.3 [−2.1, 2.8], bt +4.6 (±5.6), list 76.1. Few-game anchor (a new mix): −0.6 [−1.7, 0.5], under 20 games −1.3 | Ties. Q2. |
| 5a | Freak games | Clip at 2 spreads | Drop games with a side under 100 per driver | **David** | AFK drop instead: 0.0 [−0.4, 0.4], points per side +0.16 [0.03, 0.34], list 77.8. On top (60/80/100): −0.0 to −0.1, points per side −0.03 to −0.05 (ties), Inactive 90+ calibration holds (4.0–4.2% vs 3.4%). Clip off alone: +0.8 [0.1, 2.0], points per side +0.36 [0.27, 0.47] | The clip wins points per side. The drop adds nothing on top. |
| 5b | Thin data | Few-game pulls | Games-played credit | **David** | Pulls off: +2.3 [0.9, 3.4], bt +3.8 (±3.2), under 20 games +21.8, list 79.6. Credit, best +2: +0.2 [−0.1, 0.9], bt −0.5, list 76.5 | Pulls earn their place. Their list gain (+2.2) can't override a holdout loss. |
| 6 | Inactivity | 0.5 a day against the mode's typical age | Escalating after 3 free days, up to 30 | **David** for the 0.5; escalating untestable (Q8) | Age penalty off: +3.9 [0.7, 6.1], 10 days +3.7 [1.5, 5.8], returners +25.8. Escalating on top, best 7 free days: +2.9 [−5.5, 15.5]; instead: +45.0 [4.7, 99.6]. Only 194 returner games | The age penalty earns its place. The council needs 300 returner games to test escalating. |
| 7 | Scale | Centered on 75 | 3rd best = 99 | **Tie, your call** (Q5) | Predictions can't change (each arm's slope is fitted). List 77.2 / 9.9 off / 9 within 3 vs 77.4 / 10.2 / 10 | Tie; 75-centered stays as the simpler. |
| 8a | Borrowing from other modes | On | None | **David** | Off: +4.7 [−2.0, 8.0]; 10 days +4.3 [1.1, 6.7]; under 20 games +18.4; list same | Worse on 10 days and for thin drivers. |
| 8b | Mode weights | Equal | 25/40/35 | **Tie, your call** (Q6) | Predictions can't change. List 76.4 vs 77.4 | Tie; equal stays as the simpler. |
| 9a | Tournaments | 0% of Overall | 30% | **Tommy by the tie rule, your call** (Q1) | Predictions can't change. List 80.9 / 8.7 off / 16 within 3; half A 83.5 (+1.6), half B 84.6 (+10.2) | Beats the list's noise. Caveats: Season 1 tournaments only, and the raters know who won them. |
| 9b | Track record | Out | Titles and Season 2 games, 25% of Scoring | **David** | Titles, best +1 each: −0.1 [−0.9, 0.4], bt +2.1, list 77.8. Games played: row 5b | Ties; out is simpler. Q7. |
| 10 | Mixes | | | **None pass** | Few-game rating anchor (4f), AFK drop instead of the clip (5a), Tommy's results in place of David's (4d). BATCH4_ROW | |

Every other run is in the appendix, with the losers.

## 2. Numbers: merged model and both starting models

| Test | David (model 36) | Tommy, leak-free | Merged |
|---|---|---|---|
| Holdout, 10 days, log loss / right | 0.5774 / 68.6% (7,065 games) | Season 2 days only, see below | MERGED_HOLD |
| 1v1 | 0.5943 / 67.2% (6,049) | | MERGED_1V1 |
| Team | 0.4766 / 77.0% (1,016) | | MERGED_TEAM |
| A top-30 driver | 0.5217 / 73.6% (2,745) | | MERGED_TOP |
| Backtest (285 games) | 0.5434 / 71.8% | | MERGED_BT |
| List: pairs / places off / within 3 | 77.4% / 10.2 / 10 of 27 | 76.7% / 10.2 / 12 of 25 | MERGED_LIST |
| List halves A / B | 81.9% / 74.4% | 76.9% / 81.8% | MERGED_HALVES |

Tommy's model counts Season 2 only, so it rates drivers only at the Nov 28 cut and later. Head to head on those days:

| Games | David | Tommy (Mode OVR) | Tommy (Overall) |
|---|---|---|---|
| The 1,312 games Tommy rates in full | 0.5495 / 71.8% | 0.5902 / 68.1% | 0.5877 / 69.1% |
| 1v1 / team | 0.5621 / 71.1%, 0.4886 / 74.9% | 0.6009 / 67.3%, 0.5383 / 71.6% | |
| A top-30 driver | 0.4998 / 75.6% | 0.5423 / 72.7% | |
| Backtest, the 267 games he rates | 0.5447 / 72.1% | 0.6260 / 67.4% | 0.6057 / 65.5% |
| Without his rank bonus | | 0.5815 / 70.2%; bt 65.2% | 0.5747 / 69.7%; bt 65.9% |
| All Season 2 test games (unrated = 75) | 0.5420 / 72.2% | 0.6506 / 61.2% | 0.6326 / 64.3% |

On the check days the gap is +47.4 [45.3, 61.5] (Tommy's Mode OVR vs David).

Tommy's own numbers in the brief (68.1% of 6,315 games, 81.9% with a top-30 driver, 8.40 places off) used Dec 2 ratings and his list-tuned settings, so they can't be compared with these.

## 3. The council: agreed, clashed, decided

**Agreed**
- Tommy's only lead was the leaked rating bonus. The leak-free rerun came first. (It confirmed this: see section 2.)
- David's model is the base. Season 2 only throws away games.
- The list can't decide anything alone. Its noise is 2 points.
- Scale, mode weights and tournaments change no prediction, so no holdout can settle them.
- A next-day holdout can't see inactivity well, because idle drivers play no games in it.

**Clashed, and the chairman's rulings**
- **Rating.** One advisor wanted it in the predictor only, one as an anchor for thin drivers, two wanted the owner to see the number. Ruling: test both forms, and refit the predictor's rating weight in both arms so counting it twice can't fake a gain. Result: both tie.
- **Skipping parts by argument.** Ruling: a bundle that loses doesn't prove each part loses, so every part gets a cheap test. Done: every part was tested alone, and David's parts were switched off one at a time too.
- **AFK drop.** One advisor said it deletes an elite defender's best evidence, another wanted it everywhere. Ruling: test it with a kill condition (the Inactive 90+ group stays within 2 points of expected). Result: calibration held, but it ties, so it isn't added.
- **Noise bar.** Ruling: 2x the brief's, because about 8 tests at 1x would pass one by luck.

**Blind spots the review caught, and what was done**
- David's settings were tuned on these same 10 days, a home advantage. No later data exists to remove it. It favours keeping David's parts, so his removal tests lean his way.
- Other leaks (Season 2 games played, top-30 set, win rate): all taken as of each test day.
- Top of the board and thin drivers: every run is sliced by top-30 and under-20-games games.
- Points per side: used as the less noisy test for defense, clip and AFK parts.
- Blocks were last tested before the games doubled: retested, still worse.
- The list's raters see FRSim's ladder and tournament results, so the list favours rating and tournament parts.

## 4. Questions for you

The four calls from the brief first:

1. **Tournaments are cut from Overall.** At 30% they win the list by 3.5 points (half B +10.2) and can't change predictions. By the brief's rule that's a win. Caveats: Season 2 has no tournaments yet, so it uses Season 1's, and the list's raters know who won them. Bring them back at 30%?
2. **The FRSim rating is out of OVR.** As a capped bonus or a thin-driver anchor it ties (Nov 30 only, 649 games). Keep it out? Also: adding the rating to the prediction itself, as the page predictor does at 10%, ties on those games too (+2.3 [−0.6, 5.2], weight fitted on Nov 29). Keep it in the predictor?
3. **1v1 is 60/40.** Holds: 50/50 is worse (+4.1 [0.1, 7.0]) and misreads elite defenders. Keep 60/40?
4. **Every season counts.** Holds: Season 2 only is far worse (+97.1). Keep?

Then the others:

5. **Scale.** 3rd best = 99 ties on the list and can't change predictions. It's a look. Keep 75-centered?
6. **Mode weights.** 25/40/35 ties on the list. Keep equal?
7. **Track record.** Titles and games played tie. Leave them out?
8. **Inactivity.** 0.5 a day earns its place. An escalating cost after 3 free days can't be tested yet (194 returner games, 300 needed). Want a harsher cost for long breaks anyway, as a rule rather than a tested gain?
9. **Current skill or attendance.** The half-life and age penalty make OVR current form. Games-played credit doesn't predict results. Should OVR reward playing a lot anyway?
10. **Win strength and the sharpened expected result.** You asked for both (models 21 and 24). Each ties on every test. BATCH4_Q The result adjustment must stay if win strength goes (with both off, right picks drop 0.8 points). Cut win strength and sharpening for a simpler model?
11. **Feeding.** It's in your spec (inactive = defense + feeding). The holdout can't see it yet (passing data starts Nov 30), and the backtest leans toward leaving it out (−9.1 ±10.3). Cut it, or keep it until passing data covers a full holdout?

## 5. Plan for `ovr.js` on `merged-model`

Waiting for your go-ahead. Nothing goes live and no PR is opened.

- **If your answers keep everything:** `ovr.js` stays model 36. Its output doesn't change, so no VERSION bump. `merged-model` keeps the bench and this report.
- **If an answer changes the model** (Q1, Q2, Q5–Q11):
  1. Change the setting in `build/pipeline/ovr.js` (each is one constant, for example `rankedWeight` 0.70 for Q1, `WIN_WEIGHT` 0 and `EXPECT_SHARP` 1 for Q10, `inactiveSplit` for Q11).
  2. Bump `VERSION` to 37 and add a model 37 note to `CLAUDE.md` with the numbers.
  3. `node --test build/pipeline/ovr.test.js`, and update tests that check a changed setting.
  4. Re-score: `node build/pipeline/rescore.js lab/bench/out/m37.json`, then the build (`build-linux.sh`, which runs `update.ps1 -NoDeploy`).
  5. Backtest (`backtest.js`), the bench holdout (`run-holdout.sh` + `eval.js`) and the list check. Report all three next to model 36.
  6. Commit on `merged-model` with the why, and push.
- **Site text** for any change: plain, short sentences in the page's How it works notes.

## Appendix: every run

APPENDIX
