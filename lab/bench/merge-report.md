# Merge report: David's model and Tommy's model

Dec 2, 2026. Branch `merged-model`. Nothing is live and no PR is open. The council record is in `council-2026-12-02.md`, and the tools are in this folder (`README.md`).

## Short answer

- **Tommy's lead came from a leak.** His in-game rank bonus read FRSim ratings from Dec 2, after the test games. With ratings taken as of each test day, his model is behind on every test. On the 1,312 games he rates in full: log loss 0.5902 vs 0.5495, right 68.1% vs 71.8%. Backtest: 67.4% vs 72.1%.
- **None of Tommy's parts beat noise when added to David's model.** Most tie. Seven make it worse: Season 2 only, a 50-game window, blocks, 50/50 in 1v1, top-30 results, his result bonuses together, and those bonuses in place of David's results.
- **Most of David's parts earn their place** when switched off one at a time: borrowing, the age penalty, the few-game pulls, the cross-mode defense start, the clip (on points per side) and elite 1v1 defense (on calibration). 60/40 in 1v1 beats 50/50.
- **Three of David's parts tie on every test:** win strength, the sharpened expected result and feeding. By the brief's rule the simpler model would drop them. You asked for the first two, and feeding is in your spec, so they're questions for you (Q10, Q11).
- **Tournaments at 30%** tie on predictions (they can't change any) and win the list by 3.5 points. By the brief's rule that makes Tommy's way the winner, but it reverses your call, so it's Q1.
- **Re-tuning changes nothing.** Seven settings were tried one step either side of their value (13 runs, picked on tune days). The four picks (result scale 20, half-life 14, mode pull 20, clip 1.5) tie on check days and the list, alone and together. Together they gained 2.8 on tune days but only 0.9 on check days [−2.3, 1.5]. That gain was selection luck.
- **So the merged model is model 36 as it stands**, until you answer the questions. No part of Tommy's and no re-tuned setting beat noise. Your answers to Q1, Q10 and Q11 are the ones that would change it (section 2 shows what each does).

## How it was tested

The brief's step 1, with the council's fairness rules.

- **Same data.** Both models train on the same games: the feed and archive games before each test day, with current names. Tommy's lab ran in a browser (Playwright) on those games, with a small patch so it scores as of each test day (`tommy/lab-bench.patch`). The brief asked for a port of `lab.js` to an `ovr.js`-shaped file. Running his real code instead rules out bugs from porting.
- **No leaks.** FRSim ratings come from main's daily snapshots (`ratings/`), so they exist only from Nov 29. Season 2 games played, the top-30 set, win rates, idle days and titles are all taken as of each test day.
- **Holdout.** 10 days before `last-full.json`'s `generatedAt` (Dec 1, 22:20 UTC). Tune days: Nov 21, 23, 25, 27, 29. Check days: Nov 22, 24, 26, 28, 30. Every settings choice is made on tune days only.
- **Backtest.** 285 of main's archive games after the cut (the copy of Dec 2, 05:30 UTC).
- **Fixed test set.** Every arm is scored on the same games: those where model 36 rates every driver. A driver an arm can't rate counts as 75.
- **Fair scale.** Each arm gets its own logistic slope (1v1 and team apart), fitted on tune days. A different scale can't win.
- **Noise.** The council doubled the brief's bar. A change beats noise when log loss moves 0.002 or more and the 95% interval (resampling whole days) excludes 0, and the backtest is no worse than 2 standard errors. Right picks: 0.5 points. List: 2 points.
- **Ties.** If the holdout ties, the list decides. If both tie, the simpler way wins. For parts that act on the points fit (clip, AFK drop, defense, blocks, window), points per side is a guard, because the council called it the less noisy test for them: a change that makes it worse beyond its interval is blocked, even when the holdout ties. It can't bring in a change by itself. Where a part has no setting to pick, the 10-day number is shown too (it has twice the games and nothing was picked on it).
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
| 10 | Mixes | | | **None pass** | Few-game rating anchor (4f), AFK drop instead of the clip (5a), Tommy's results in place of David's (4d). Win strength and sharpening off together: −1.0 [−2.8, 1.2], 10 days −1.1 [−2.3, 0.1], bt +2.6 (±5.5), list 77.8 (tie). Feeding off too: the same on the holdout, bt −5.8 (±11.7), list 76.5 (tie). | |

### Re-tune at the end

The brief's last step: re-tune together, then check for overfitting with the holdout and the list halves. Each setting got one value on either side of its own. The better one on tune days (model 36: 0.5815) went to check days. Win strength at 0% is row 4a.

| Setting | Now | Tried, tune-day log loss | Pick | Check ×1000 [95%] | Backtest (±2 SE) | 10 days | List all / A / B | Result |
|---|---|---|---|---|---|---|---|---|
| Result scale | 35 | 20: 0.5794, 50: 0.5846 | 20 | −0.6 [−2.3, 1.7] | −2.9 (±4.2) | −1.3 [−2.2, −0.0] | 76.6 / 83.0 / 75.0 | Tie, keep 35 |
| Win strength | 15% | 25%: 0.5819 | 15% | 25%: +0.8 [0.3, 1.4] | −1.1 (±2.2) | +0.6 | 76.6 / 80.8 / 75.0 | Keep |
| Age penalty | 0.5 a day | 0.3: 0.5821, 0.75: 0.5820 | 0.5 | +0.8 / +0.8 | +2.0 / −1.3 | +0.7 / +0.7 | 78.2 / 75.9 | Keep |
| Borrow | 0.4 / 0.6 | 0.2/0.4: 0.5820, 0.6/0.8: 0.5826 | 0.4 / 0.6 | +1.3 / +0.8 | +0.3 / +0.9 | +1.0 / +1.0 | 77.4 (Overall can't move) | Keep |
| Half-life | 21 days | 14: 0.5812, 30: 0.5816 | 14 | −0.0 [−0.4, 0.4] | −0.7 (±1.5) | −0.1 | 76.4 / 81.9 / 73.1 | Tie, keep 21 |
| Clip | 2 spreads | 1.5: 0.5814, 3: 0.5819 | 1.5 | +0.2 [−0.1, 0.4] | −0.8 (±1.1) | +0.1 | 76.6 / 81.3 / 75.0 | Tie, keep 2 |
| Mode pull | 10 games | 5: 0.5817, 20: 0.5813 | 20 | −0.0 [−1.0, 0.5] | −0.1 (±1.3) | −0.1 | 75.9 / 81.3 / 73.1 | Tie, keep 10 |
| All four picks together | | 0.5787 (−2.8) | | −0.9 [−2.3, 1.5] | −2.3 (±5.2) | −1.8 [−2.8, −0.5] | 75.5 / 80.8 / 72.4 | Tie, keep all |

Overfitting check:
- **Holdout.** The joint pick gained 2.8 on the days it was picked on and 0.9 on check days, with an interval that includes 0. That's what overfitting looks like. Its 10-day number excludes 0, but half of those days are the tune days, and it's still under the 2.0 bar.
- **List halves.** Every pick lowers the list a little, and the joint pick most (−1.9; half A −1.1, half B −2.0). All within noise, but none points the other way.
- **Points per side.** Half-life 14 (−0.03 [−0.04, −0.01]), clip 1.5 (−0.05 [−0.09, −0.02]) and the joint pick (−0.08 [−0.13, −0.02]) fit points per side slightly better. By the rule, points per side can only block a change, not bring one in.
- **Slices.** The joint pick is worse for drivers under 20 games (+3.9, 381 games) and better for returners (−13.7, only 83 games).

Every other run is in the appendix, with the losers.

## 2. Numbers: merged model and both starting models

| Test | David (model 36) | Tommy, leak-free | Merged |
|---|---|---|---|
| Holdout, 10 days, log loss / right | 0.5774 / 68.6% (7,065 games) | Season 2 days only, see below | 0.5774 / 68.6% |
| 1v1 | 0.5943 / 67.2% (6,049) | | 0.5943 / 67.2% |
| Team | 0.4766 / 77.0% (1,016) | | 0.4766 / 77.0% |
| A top-30 driver | 0.5217 / 73.6% (2,745) | | 0.5217 / 73.6% |
| Backtest (285 games) | 0.5434 / 71.8% | | 0.5434 / 71.8% |
| List: pairs / places off / within 3 | 77.4% / 10.2 / 10 of 27 | 76.7% / 10.2 / 12 of 25 | 77.4% / 10.2 / 10 of 27 |
| List halves A / B | 81.9% / 74.4% | 76.9% / 81.8% | 81.9% / 74.4% |

The merged model is model 36, so its numbers are David's. What your answers would do:

| If you say yes to | Holdout, 10 days | Backtest | List: pairs / A / B |
|---|---|---|---|
| Q1: tournaments back at 30% | 0.5774 / 68.6% (can't change) | 0.5434 / 71.8% (can't change) | 80.9% / 83.5% / 84.6% (8.7 off, 16 within 3) |
| Q10: win strength and sharpening off | 0.5763 / 68.5% (check −1.0 [−2.8, 1.2]) | 0.5460 / 70.4% | 77.8% / 82.4% / 75.6% |
| Q10 and Q11: feeding off too | 0.5763 / 68.5% | 0.5376 / 72.1% | 76.5% / 81.9% / 71.8% |

None of these beats noise on the holdout. Q1 beats it on the list.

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
10. **Win strength and the sharpened expected result.** You asked for both (models 21 and 24). Each ties on every test. Switched off together they still tie: −1.0 [−2.8, 1.2] on check days (team games +1.1), backtest +2.6 (±5.5), list 77.8 vs 77.4. With feeding off as well: backtest −5.8 (±11.7), list 76.5. The result adjustment must stay if win strength goes (with both off, right picks drop 0.8 points). Cut win strength and sharpening for a simpler model?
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

| Arm | Pick (of the tune-day settings) | Check ×1000 [95%] | Right % (arm / base) | Backtest ×1000 (±2 SE) | 10 days ×1000 [95%] | Points per side | List all / A / B |
|---|---|---|---|---|---|---|---|
| rating: base + rating in predictor |  | 2.3 [-0.6, 5.2] (games), n 649 | 73.5 / 73.5 | -0.4 (±5.8) | 0.7 [-0.5, 2.3] |  |  |
| rating: capped bonus | +5 (+5:0.5425 +10:0.5446 +20:0.5504) | 0.3 [-2.1, 2.8] (games), n 649 | 73.7 / 73.5 | 4.6 (±5.6) |  |  | 76.1 / 80.2 / 75.6 |
| rating: few-game anchor | f5 (f5:0.5409 f10:0.5410 f20:0.5416) | -0.6 [-1.7, 0.5] (games), n 649 | 73.2 / 73.5 | -0.4 (±2.1) |  |  |  |
| win rate bonus | 0.5 (0.5:0.5822 1:0.5837 2:0.5877) | 0.0 [-1.8, 1.2], n 3764 | 69.6 / 69.3 | 1.6 (±4.4) |  |  | 78.9 / 83.0 / 74.4 |
| top-30 results | 2 (2:0.5817 5:0.5836 10:0.5897) | 0.4 [-1.3, 1.6], n 3764 | 69.4 / 69.3 | 5.8 (±3.7) |  |  | 78.6 / 85.2 / 74.4 |
| opponent/teammate reward | 2 (2:0.5814 5:0.5825 10:0.5871) | 0.0 [-1.1, 0.9], n 3764 | 69.3 / 69.3 | 0.7 (±2.5) |  |  | 78.2 / 83.0 / 74.4 |
| tournament titles | 1 (1:0.5810 2:0.5813 4:0.5836) | -0.1 [-0.9, 0.4], n 3764 | 69.3 / 69.3 | 2.1 (±3.9) |  |  | 77.8 / 80.8 / 76.9 |
| games-played credit | 2 (2:0.5818 5:0.5829 10:0.5854) | 0.2 [-0.1, 0.9], n 3764 | 69.4 / 69.3 | -0.5 (±6.5) |  |  | 76.5 / 79.7 / 75.6 |
| results batch | 0.5/5/2 (0.5/5/2:0.5846 1/10/5:0.5911 2/10/10:0.5942) | 2.7 [-1.0, 5.5], n 3764 | 69.3 / 69.3 | 15.4 (±10.5) |  |  | 77.8 / 82.4 / 74.4 |
| blocks in team defense | 15% (15%:0.4819 30%:0.4875 50%:0.5033) | 4.3 [1.6, 10.1], n 520 | 77.9 / 77.6 | 7.1 (±15.1) |  |  |  |
| escalating idle cost, on top | 7 free (3 free:0.6162 5 free:0.5699 7 free:0.5185) | 2.9 [-5.5, 15.5], n 83 | 75.9 / 74.7 |  |  |  |  |
| escalating idle cost, instead | 7 free (3 free:0.6030 5 free:0.5360 7 free:0.4868) | 45.0 [4.7, 99.6], n 83 | 74.7 / 74.7 |  |  |  |  |
| results instead: Tommy's bonuses replace win strength + result adjustment | 0.5/5/5 (0.5/10/10:0.5964 0.5/5/5:0.5848 1/10/10:0.5982) | 5.9 [-1.3, 11.6], n 3764 | 68.2 / 69.3 | 23.5 (±18.8) |  |  |  |
| in-model: afk60 |  | -0.0 [-0.8, 0.5], n 3764 | 69.3 / 69.3 | -0.5 (±2.1) | -0.0 [-0.5, 0.4] | -0.03 [-0.08, 0.03] | 78.1 / 81.9 / 77.6 |
| in-model: afk80 |  | -0.1 [-0.8, 0.4], n 3764 | 69.3 / 69.3 | -0.7 (±2.1) | -0.1 [-0.6, 0.3] | -0.05 [-0.11, 0.02] | 78.1 / 81.9 / 77.6 |
| in-model: afk100 |  | -0.1 [-0.5, 0.3], n 3764 | 69.2 / 69.3 | -0.4 (±2.1) | -0.0 [-0.4, 0.3] | -0.05 [-0.11, 0.02] | 77.6 / 81.3 / 76.9 |
| in-model: s2only |  | 97.1 [59.7, 127.4], n 3764 | 54.6 / 69.3 | 29.1 (±22.9) | 89.1 [63.9, 112.7] | 2.42 [1.97, 5.72] | 73.3 / 73.1 / 79.1 |
| in-model: window50 |  | 2.2 [1.0, 3.6], n 3764 | 69.0 / 69.3 | 2.0 (±9.3) | 2.2 [0.5, 3.9] | 0.39 [0.13, 0.62] | 76.2 / 80.8 / 74.4 |
| in-model: nofeed |  | 0.0 [0.0, 0.0], n 3764 | 69.3 / 69.3 | -9.1 (±10.3) | 0.0 [0.0, 0.0] | 0.00 [0.00, 0.00] | 77.1 / 81.3 / 74.4 |
| in-model: onev1_5050 |  | 4.1 [0.1, 7.0], n 3764 | 69.6 / 69.3 | -0.1 (±10.2) | 4.0 [-0.7, 8.2] | 0.00 [0.00, 0.00] | 76.5 / 80.2 / 76.9 |
| in-model: noborrow |  | 4.7 [-2.0, 8.0], n 3764 | 69.3 / 69.3 | 3.3 (±10.5) | 4.3 [1.1, 6.7] | 0.00 [0.00, 0.00] | 77.4 / 81.9 / 74.4 |
| in-model: oppw1.5 |  | -0.1 [-0.8, 0.6], n 3764 | 69.3 / 69.3 | 0.8 (±3.0) | 0.1 [-0.5, 0.9] | -0.04 [-0.11, 0.05] | 77.2 / 80.2 / 78.2 |
| in-model: oppw2 |  | 0.1 [-0.8, 0.8], n 3764 | 69.4 / 69.3 | 0.9 (±5.1) | 0.6 [-0.4, 1.7] | 0.03 [-0.08, 0.16] | 76.6 / 78.6 / 78.2 |
| in-model: nowin |  | -0.3 [-1.3, 0.8], n 3764 | 69.1 / 69.3 | 1.5 (±3.7) | -0.1 [-0.9, 0.9] | 0.00 [0.00, 0.00] | 78.5 / 82.4 / 75.0 |
| in-model: noresadj |  | 0.7 [-2.9, 6.5], n 3764 | 69.0 / 69.3 | -4.0 (±9.6) | -0.8 [-3.0, 2.1] | 0.00 [0.00, 0.00] | 75.9 / 81.3 / 75.6 |
| in-model: noresults |  | 0.5 [-3.1, 5.6], n 3764 | 68.5 / 69.3 | -2.3 (±10.3) | -0.7 [-3.0, 2.1] | 0.00 [0.00, 0.00] | 76.4 / 82.4 / 73.7 |
| in-model: nosharp |  | -0.7 [-3.0, 2.1], n 3764 | 69.1 / 69.3 | 0.7 (±4.5) | -0.9 [-2.2, 0.5] | 0.00 [0.00, 0.00] | 77.4 / 83.5 / 74.4 |
| in-model: noclip |  | 0.8 [0.1, 2.0], n 3764 | 69.1 / 69.3 | 1.8 (±2.2) | 0.9 [0.4, 1.5] | 0.36 [0.27, 0.47] | 77.5 / 83.0 / 75.0 |
| in-model: noclip_afk100 |  | 0.0 [-0.4, 0.4], n 3764 | 69.3 / 69.3 | 0.5 (±2.2) | 0.4 [-0.3, 1.0] | 0.16 [0.03, 0.34] | 77.8 / 83.0 / 78.2 |
| in-model: nopull |  | 2.3 [0.9, 3.4], n 3764 | 69.1 / 69.3 | 3.8 (±3.2) | 1.8 [0.0, 3.2] | -0.01 [-0.07, 0.06] | 79.6 / 84.1 / 78.2 |
| in-model: noelite |  | 0.2 [0.1, 0.5], n 3764 | 69.3 / 69.3 | -2.4 (±10.5) | 0.2 [-0.2, 0.5] | 0.00 [0.00, 0.00] | 77.2 / 82.4 / 74.4 |
| in-model: noxdef |  | 2.0 [1.2, 3.6], n 3764 | 69.3 / 69.3 | 4.7 (±3.8) | 2.7 [1.7, 4.1] | 0.23 [0.05, 0.48] | 77.8 / 83.0 / 75.0 |
| in-model: noage |  | 3.9 [0.7, 6.1], n 3764 | 69.3 / 69.3 | 9.3 (±11.3) | 3.7 [1.5, 5.8] | 0.00 [0.00, 0.00] | 78.2 / 79.1 / 75.6 |
| in-model: rt_rs20 |  | -0.6 [-2.3, 1.7], n 3764 | 69.2 / 69.3 | -2.9 (±4.2) | -1.3 [-2.2, -0.0] | 0.00 [0.00, 0.00] | 76.6 / 83.0 / 75.0 |
| in-model: rt_rs50 |  | 2.4 [0.4, 3.9], n 3764 | 69.7 / 69.3 | 2.9 (±4.3) | 2.7 [1.6, 3.7] | 0.00 [0.00, 0.00] | 78.1 / 83.5 / 75.6 |
| in-model: rt_ww25 |  | 0.8 [0.3, 1.4], n 3764 | 69.2 / 69.3 | -1.1 (±2.2) | 0.6 [0.2, 1.1] | 0.00 [0.00, 0.00] | 76.6 / 80.8 / 75.0 |
| in-model: rt_age03 |  | 0.8 [-0.8, 1.9], n 3764 | 69.3 / 69.3 | 2.0 (±4.6) | 0.7 [-0.2, 1.7] | 0.00 [0.00, 0.00] | 78.2 / 80.8 / 75.6 |
| in-model: rt_age075 |  | 0.8 [-0.8, 3.5], n 3764 | 69.1 / 69.3 | -1.3 (±5.5) | 0.7 [-0.5, 2.1] | 0.00 [0.00, 0.00] | 75.9 / 80.2 / 75.0 |
| in-model: rt_borrow_lo |  | 1.3 [-1.9, 2.9], n 3764 | 69.4 / 69.3 | 0.3 (±5.1) | 1.0 [-0.6, 2.2] | 0.00 [0.00, 0.00] | 77.4 / 81.9 / 74.4 |
| in-model: rt_borrow_hi |  | 0.8 [-0.9, 4.2], n 3764 | 69.1 / 69.3 | 0.9 (±5.2) | 1.0 [-0.2, 2.6] | 0.00 [0.00, 0.00] | 77.4 / 81.9 / 74.4 |
| in-model: rt_hl14 |  | -0.0 [-0.4, 0.4], n 3764 | 69.3 / 69.3 | -0.7 (±1.5) | -0.1 [-0.3, 0.1] | -0.03 [-0.04, -0.01] | 76.4 / 81.9 / 73.1 |
| in-model: rt_hl30 |  | 0.2 [-0.0, 0.4], n 3764 | 69.3 / 69.3 | -0.1 (±1.2) | 0.2 [0.0, 0.4] | 0.02 [0.01, 0.03] | 78.1 / 82.4 / 76.3 |
| in-model: rt_clip15 |  | 0.2 [-0.1, 0.4], n 3764 | 69.3 / 69.3 | -0.8 (±1.1) | 0.1 [-0.2, 0.3] | -0.05 [-0.09, -0.02] | 76.6 / 81.3 / 75.0 |
| in-model: rt_clip3 |  | 0.6 [0.3, 1.0], n 3764 | 69.1 / 69.3 | 0.5 (±1.3) | 0.5 [0.3, 0.8] | 0.11 [0.07, 0.14] | 77.4 / 82.4 / 74.4 |
| in-model: rt_mp5 |  | 0.2 [-0.3, 1.1], n 3764 | 69.3 / 69.3 | -0.6 (±1.3) | 0.3 [-0.1, 0.7] | 0.00 [0.00, 0.00] | 78.8 / 83.5 / 76.3 |
| in-model: rt_mp20 |  | -0.0 [-1.0, 0.5], n 3764 | 69.2 / 69.3 | -0.1 (±1.3) | -0.1 [-0.5, 0.3] | 0.00 [0.00, 0.00] | 75.9 / 81.3 / 73.1 |
| in-model: simple_ws |  | -1.0 [-2.8, 1.2], n 3764 | 69.2 / 69.3 | 2.6 (±5.5) | -1.1 [-2.3, 0.1] | 0.00 [0.00, 0.00] | 77.8 / 82.4 / 75.6 |
| in-model: simple_wsf |  | -1.0 [-2.8, 1.2], n 3764 | 69.2 / 69.3 | -5.8 (±11.7) | -1.1 [-2.3, 0.1] | 0.00 [0.00, 0.00] | 76.5 / 81.9 / 71.8 |
| in-model: rt_joint |  | -0.9 [-2.3, 1.5], n 3764 | 69.2 / 69.3 | -2.3 (±5.2) | -1.8 [-2.8, -0.5] | -0.08 [-0.13, -0.02] | 75.5 / 80.8 / 72.4 |

How to read it:
- Base (model 36): check 0.5738 / 69.3% (3,764 games), backtest 0.5434 / 71.8% (285), 10 days 0.5774 / 68.6% (7,065), list 77.4 / 81.9 / 74.4.
- Numbers are the arm minus the base, ×1000 log loss. Plus is worse for the arm. The pick is the setting with the best tune-day log loss (shown in brackets for each one tried).
- "(games)": the rating arms have ratings on Nov 30 only among check days, so the interval resamples games, not days.
- 10 days is shown for arms with no setting to pick. For the re-tune arms (`rt_`) it includes the tune days the value was picked on, so it leans their way.
- Points per side: change in the error of each side's points on the same 7,528 sides (lower is better). 0.00 means the part doesn't touch the points fit.
- In-model names: `afk*` drop sides under that many points per driver, `s2only` Season 2 games only, `window50` 50-game windows, `nofeed` feeding off, `onev1_5050` 1v1 at 50/50, `noborrow` no borrowing, `oppw*` Tommy's opponent weights on the joint fit, `nowin` win strength off, `noresadj` result adjustment off, `noresults` both off, `nosharp` sharpening off, `noclip` clip off, `noclip_afk100` the AFK drop in place of the clip, `nopull` few-game pulls off, `noelite` elite 1v1 defense off, `noxdef` cross-mode defense start off, `noage` age penalty off, `simple_ws` win strength and sharpening off, `simple_wsf` the same with feeding off, `rt_*` the re-tune.

List-only runs (they can't change a prediction):

| Run | List all / A / B | Places off | Within 3 |
|---|---|---|---|
| Scale: 3rd best = 99 | 77.2 / 81.3 / 74.4 | 9.9 | 9 of 27 |
| Mode weights 25/40/35 | 76.4 / 80.8 / 74.4 | 10.1 | 9 of 27 |
| Tournaments 30% | 80.9 / 83.5 / 84.6 | 8.7 | 16 of 27 |

Every setting tried for Tommy's add-ons, on the list (the table above shows only the pick):

| Add-on | Smallest | Middle | Largest |
|---|---|---|---|
| Win-rate bonus (0.5 / 1 / 2) | 78.9 | 79.8 | 78.9 |
| Top-30 results (±2 / 5 / 10) | 78.6 | 79.6 | 80.1 |
| Opponent / teammate reward (±2 / 5 / 10) | 78.2 | 79.9 | 80.6 |
| Games-played credit (2 / 5 / 10) | 76.5 | 75.1 | 71.4 |
| Titles (1 / 2 / 4) | 77.8 | 78.6 | 78.8 |
| Rating bonus (+5 / 10 / 20) | 76.1 | 75.9 | 74.2 |

The larger result bonuses raise the list but were the worst on tune days, so the list can't bring them in.

Other runs:
- Season 2 only, scored on Season 2 cut days only: +40.8 [19.3, 62.3], backtest +28.0. Still far worse.
- Tommy's own model (leak-free) on the list, the 25 names it rates: 76.7 / 76.9 / 81.8, 10.2 places off, 12 within 3. Without his rank bonus: 72.3 / 76.9 / 63.6.
- Known-value replay (`replay.js`, defense correlation with the truth): 1v1 joint fit .933, weighted .921, held down .771; 3v3 .722, .643, .471.
- Runs voided and rerun: the first top-30 run (a rank bug left it empty) and the first 50-game window run (mixed pieces). Only the reruns are shown.
