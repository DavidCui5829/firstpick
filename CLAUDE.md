# First Pick: notes for Claude

Static scouting site for FRSim Rebuilt, published by GitHub Actions to https://firstpickranking.vercel.app/ (repository DavidCui5829/firstpick). Hosting (Dec 10): the old repository firstpicks/firstpicks.github.io went private and its GitHub Pages site went down at about 17:30 UTC; everything moved here. `update.yml` builds the site as before and force-pushes it (with /preview/) as one commit to the `site` branch, which Vercel publishes as production; security headers and the API's open access come from `build/vercel-site.json`; every other branch has a `vercel.json` with deploys off (`live.yml` writes one into live-data), since the Vercel connector can't change project settings. Live reader (Dec 12): GitHub ran live.yml's 10-minute schedule twice in 40 hours, so the WCP Corgi Cup started with no live standings; every update now runs `live.mjs` once and starts live.yml when a tournament is on or within 30 minutes and no live run is waiting or running, and the live run's hand-off to the next is tried 5 times. Live view (Dec 12, the owner: four divisions side by side was too crowded): a division picker (one at a time or all; kept per event in localStorage `fp-live-div-<id>`; opens on the viewer's own division, marked You, else the first), Find a driver (jumps to the division and flashes the row), a qualification progress bar and "Playing above their OVR" (top 3 by event form, 2+ matches) per division, and a standings age that counts up every 30 s and warns after 8 minutes (`FS.liveAgeText`). Display only. Then (Dec 12, the owner: research what live-event tools offer): the live file carries each division's qualification schedule (`matches`: alliances, score, result, `playing` from FRSim's calls) and drivers' ranking points; a Matches tab shows playing now / up next / results with each alliance's chance and, for results, whether the chance made before that match called it, with the event-wide hit rate; Your next match card; a star shortlist (`fp-live-star-<id>`) with Starred only / Hide crossed out and Copy shortlist; an RP column. Projected final event rank (Dec 12, the owner): `FS.liveProject` plays out the remaining qualification matches 1,000 times (winner by `FS.liveModel`; each of the 3 bonus RP by the alliance's average bonus rate, a driver's bonus RP so far pulled toward the division's rate by 3 matches; FRSim's rules, checked on 544 results: 3 RP a win, 1 a tie, +1 per bonus; rank by average RP, ties by average score) and shows Proj. rank and Top 8 (captain chance). Backtest on the Corgi Cup (standings after round 4, projected to round 8): top-8 Brier 0.061 vs 0.110 for ranks staying put, rank error 8.65 vs 9.54 places, 32.1 top-8 finishes expected vs 32 (8.65 places before match chances were calibrated, 7.56 after). Match chances (Dec 12, the owner: "calibrate ur tournament win prediction"): the average-OVR gap on the ranked scale was far too sure in tournaments (1,795 decided qualification matches of 7 official tournaments, each predicted from a fit on the others: said 85% right 67%, said 94% right 79%; log loss 0.694, 61.2% right). `FS.liveModel(div, size)` is a logistic on three gaps between alliance averages: OVR in the event's mode (no OVR = division average known OVR less 12), alliance score so far in the event (z over the division's scores so far) and win rate so far, both x games / (games + 16); weights `FS.LIVE_W` 0.1582 / 5.2278 / 2.3101 (OVR weight per 3v3 point, scaled by `OVR_LOGIT` for other sizes). Out of sample: log loss 0.538, 71.2% right, said 85% right 86%, said 94% right 92%; worse than the old way only in one 174-match event (0.661 vs 0.660). Each finished match is predicted only from earlier ones (`before`), so Called / Upset can't see its own result. Corgi Cup in the page: 264 of 355 called (74%). Live OVR in the standings is unchanged (display only). Lab: scratchpad `calset.mjs` / `calfit.cjs`. The Live view uses the wide frame only for All divisions, so one division sits centered. The address is `url` in `build/hosting.json` (FP_SITE): the page and `js/data.js` load only there. Driver OVR follows
the owner's spec: active (scoring) / inactive (defense + feeding) 50/50 in 1v1 (60/40 since model 33) and 60/40 in team modes, defense is points
prevented (blocks don't count), each driver's last 75 games in 1v1 and last 150 in team modes (model 23; the spec said 50 / 70), opponent and teammate
strength, robot choice, ranked 70% / tournaments 30% (off in models 26-36, back since model 37), win strength 15% of 2v2 and 3v3 on the same scale as the rest (model 45; 25% on its own 75/10 scale in models 38-44). Since model 22 older ranked games count less (the owner's call,
reversing model 13's equal weighting): a game's weight halves every 21 days from now (`RANKED_HALF_LIFE`), and the FRSim rating is not part of OVR anywhere (no stand-in, no pull toward it). Only drivers with 100+ ranked games in
total (all modes and seasons) are ranked. Seasons are not shown apart: the site has one ranking. Since model 11 the
scoring itself runs over every season's games (the last 50 / 70 can come from any season), and drivers from earlier
seasons who are not on a top board now are scored too (`carriedDrivers`, `build/pipeline/earlier.js`).
`build/seasons.js` only adds up records across seasons. Model 12 set the free settings to agree with top drivers' own
ranking of the best drivers, as long as game predictions got no worse. Model 13: a part from few games sits near 75
(`PART_PULL` games), missing feeding leaves inactive to defense (feeding gains weight with passing data, `FEED_PULL`),
results scale 45 (`RESULT_SCALE`, 35 since model 24). Model 14 (same check, tuned in a lab over every free setting): Ranked OVR counts the
three modes the same, and a mode with no score counts halfway between 75 and the driver's own average in their other
modes (`MISSING_KEEP`). The other free settings sit on a plateau: changing them moves agreement with the list by under
2 points, which is noise. Model 15: the scoring and defense fit is solved fully (BiCGSTAB in `scoringModel`) and its
pull toward average is light (`SCORING_PRIOR` 1/1), so a driver doesn't take a regular teammate's defense or scoring; a
test replaying real lineups with known values cut that from 29% to 17% in 2v2 and 53% to 38% in 3v3. Team defense has no
per-driver data, so always-together drivers still share it. Model 16: per-driver points for Nov 17-27 (Season 1) are saved in
`build/feed-earlier` (read by `rescore.js` and the collector), so own points are known in about 94% of in-window team games
(was 25% / 12%). A separate teammate-support value (feeding seen as teammates' points) was tried and left out: it didn't
beat defense alone against the list or in the backtest. Inactive stays one score: defense, with feeding gaining weight
as passing data builds up. Model 17 (the owner's call): tournament OVR came only from each driver's latest tournament; model 19
loosened that with the owner's leave: every tournament counts and its weight halves every 7 days (`TOURNAMENT_HALF_LIFE`),
counted back from the latest tournament, not today (`clock` in `event-ovr.js`). Ranked games halve every 21 days
since model 22. Across seasons the latest season's tournament OVR is used, not a blend (`build/seasons.js`). The overall board's Scoring OVR (`scoringOverall`) mixes each
mode's active part the same way. Model 18 (tuned to the owner's list, predictions held): the ranked fit's pull toward average is
`SCORING_PRIOR` 4/2 (offense/defense; a little more teammate sharing of defense in exchange for steadier values),
tournaments keep the light 1/1 (`TOURNAMENT_PRIOR`), and a tournament OVR from few games counts less: its 30% is scaled by
games / (games + `TOURNAMENT_PULL` 15) and the rest goes to ranked (`tournamentShare`). History rows carry tournament games
at index 9 for that. Loosening other rules gained nothing (model 19 lab): ranked windows 40-100, active/inactive shares
40-70%, a ranked half-life of 7-30 days and a 60/40 or 80/20 ranked/tournament split all stayed within noise or did worse. Model 20 (logic fixes): a tournament OVR's share of Overall uses `ovrWeight` (games weighted by the same
7-day halving), not the raw game count, so old tournament evidence gives its weight back to ranked; `TOURNAMENT_PULL` is 8
to match. Seasons' tournament OVRs are joined by `tournamentBlend` (weighted by `ovrWeight`, aged from each season's
`ovrAt` to the newest tournament), not replaced by the latest season's. History rows: index 12 is `ovrWeight`, 13 `ovrAt`. Model 21 (the owner's ask): 2v2 and 3v3 mix in win strength, who wins adjusted for
opponents and teammates (`winStrength`: one Bradley-Terry strength per driver, team = average, prior `WIN_PRIOR` 1, fit
over the games in the drivers' windows, put on the OVR scale over the mode's rated drivers). It is `WIN_WEIGHT` 25% of the
mode OVR; the actions and result adjustment keep the rest. 1v1 doesn't use it. Exposed as `m2_winOvr` / `m3_winOvr`. Model 22 (the owner's call, "punish data from a
while ago"): ranked games halve every 21 days (scoring and defense fit, feeding, result adjustment, win strength). The
few-game pull toward 75 still counts games one each; counting them by age gained nothing. 14 and 30 days cost about the
same in the backtest; 7 days did worse. Model 23 (the owner: "optimize the number of games counted too, play around with
everything"): a lab sweep of windows x half-life (150 runs), then every other free setting. Windows are now 75 in 1v1 and
150 in 2v2/3v3 (`RANKED_WINDOW`, was the spec's 50 / 70), `MISSING_KEEP` 0.3, `WIN_WEIGHT` 15%, half-life kept at 21
days. Backtest 3315 -> 3335 games right; built list agreement 79.8% -> 79.3% (top 27 / 15 unchanged). Everything else
(result scale and pull, part pull, scoring prior, active/inactive shares, mode weights, tournament half-life, prior,
pull and the 70/30 split) sat on a plateau or did worse. Model 24 (the owner: "strengthen the teammate + opponent level adjustment"): the
expected result of each ranked game is sharpened (`EXPECT_SHARP` 2: odds squared), so upsets earn much more and expected
wins little, with `RESULT_SCALE` 35 (was 45) so predictions hold. Backtest 3335 -> 3337; lab list agreement within noise.
Sharpening alone (1.5-3) or more win strength (35%) cost 17-44 games in the backtest. Tournaments are not sharpened. Model 25 (the owner: Chromey1714
"stops much more than just 5 points" in 3v3): team defense has no per-driver data, so a driver always paired with strong
teammates got a small share of their side's stops. In 2v2 and 3v3 each driver's defense now starts from `XDEF_RHO` 0.5 of
their defense in their other modes (fit plainly first, weighted by games), worth `XDEF_PULL` 40 games, and team games move
it from there; 1v1 has no starting point. `SCORING_PRIOR` is 2/1 (was 4/2). Next-day holdout (10 days, 2832 games) error
0.5860 -> 0.5811, team modes 0.5339 -> 0.5128; backtest 3337 -> 3349; built list agreement 79.2% -> 80.9%. Splitting a side's
defense by who made the blocks was tried on top and gained nothing, so blocks still don't count. Model 26 (the owner: "cut
tournament"): tournaments no longer count toward Overall (`rankedWeight` 1, so `tournamentShare` is 0); Tournament OVR is
still rated and shown on its own, and a driver with tournaments only keeps it. Built list agreement 80.9% -> 80.5% (top 15:
11 -> 12); ranked scoring is unchanged, so the backtest stays 3349. Setting `rankedWeight` back to 0.70 restores the split. Model 27 (the owner: "why would u place someone who
has only won against weak opponents up this high"): drivers with 6-20 1v1 games (ben2783, Evan_341, Sumone) were in the
1v1 top 10. Two causes: one freak game (an opponent scoring 128 against a usual 572 gave ben2783 a 1v1 defense of 155 from
6 games) and a result adjustment that reached half size after 8 games (a 14-6 two-day run gave +5.9). The ranked fit now
runs twice: after the first pass each side's points are pulled to within `CLIP` 2 spreads of the prediction (`clippedModel`;
tournaments don't use it), and `RESULT_PULL` is 40. Holdout error 0.5811 -> 0.5752, backtest 3349 -> 3358, built list
agreement 80.5% -> 79.1% (dani drops). Tried and worse: a stronger `PART_PULL` (15/25) squeezes everyone and hurt
predictions; `CLIP` alone left the result-driven drivers in place. Mode boards (the owner's call): a driver needs `MODE_MIN_GAMES`
20 games in that mode (`resultGames`, the games the mode OVR is built from) for a mode rank (`rankPositions`); display only,
so no VERSION bump. Ranked OVR still counts every mode. The overall board (the owner's call) also needs `OVERALL_MIN_GAMES`
75 scored games (`scoredGames`, the three modes' `resultGames` added): the 100-game rule counts every FRSim game, but OVR
is built only from window games, so drivers like RyanD (219 games, 44 scored) were ranked on thin evidence. Display only. Since Dec 3 it is 60 (the owner's call): the feed has no games before Nov 17, so drivers who played early in Season 1 (dani: 145 games, 69 in hand) fell short. Model 28 (the owner: Mathew1899 has 266 games
but 68 scored): the archive only had games seen on top drivers' profiles, about half the ranked games before Dec 1. The feed
cache now keeps every complete unmarked match (`keepMatch`), and `likelyRanked` counts one unless the same lineup played again
within `REMATCH_MINUTES` 8 (a private room); on Dec 1, where FRSim marks them, that kept 99% of ranked matches (with archive
games) and let in 60 of 309 rooms. Games 39,673 -> 76,741. Same-game holdout (10 days): right 4324 -> 4528 of 6709 (archive
tests 2073 -> 2160 of 3085, error 0.5826 -> 0.5693); built list agreement 77.7% -> 76.5% (top 27 19 -> 20). The feed has no
games before Nov 17. main's collector doesn't read the feed at all, so the live archive keeps missing these until promotion. Model 29 (the owner: why are fzun and mry so high;
an inactivity penalty was proposed but no board driver had gone more than 8 days without a game, so it would change nothing): thin
evidence counts less. A mode keeps games / (games + `MODE_PULL` 10) of its distance from the missing-mode value in Ranked and
Scoring OVR (fzun's 9-game 3v3 counted a full third: overall #25 -> #33). Players with few games are taken as weak defenders:
the ranked fit's pull aims at `LOW_TARGET` defense -0.2 x the average points, fading as 10 / (games + `LOW_GAMES` 10), since
players with 1-3 games score far under average (1v1: 446 vs 624 for 100+) yet were fit near average on defense. A target
the same for everyone only shifts all values and does nothing. The offense side made predictions worse (1v1 error
0.6063 -> 0.6087) and is off. Holdout (10 days) error 0.5902 -> 0.5901, team modes right 74.9% -> 75.1%; backtest on the 28
rated archive games after 22:20: 21 right for both; built list agreement 76.5% -> 76.3% (top 27 / 15 unchanged). mry (1v1 #8)
stays: 56-19 in their last 75 1v1 games. Model 30 (the owner: David "should be lower" overall; earlier, inactivity should cost
since everyone improves): a mode OVR loses `AGE_PENALTY` 0.5 per day of its games' average age (`gamesAt` to now), up to
`AGE_CAP` 30 days (`ageAdjustment`, shown as `m*_ageAdjustment`, the Age column). The field keeps improving, and an
opponent is rated at their current level, so beating them a week ago over-credits you. David's team games ran Nov 17-30
while BossCamp's 150 were Nov 27-Dec 1. Holdout (10 days, 7065 games): error 0.5901 -> 0.5864, right 4779 -> 4825 (0.3 a
day: 0.5868, 0.75: 0.5877, 1.0: 0.5908); backtest on the 28 rated archive games after 22:20: 21 right for both; built list
agreement 76.3% -> 77.0% (top 27 20 -> 21). Overall: BossCamp #1, David #2. Everyone's OVR is about 2-4 lower (median age
7.6 days). Model 31 (logic fix): model 30 pulled every mode 3-4 under 75, but a missing mode (`MISSING_KEEP`) and the
`MODE_PULL` on a few-game mode still aimed near 75, so skipping a mode or playing few games in it helped. The age now
counts from each mode's typical age (`ageCenter`: median over drivers with `MODE_MIN_GAMES`), so games newer than usual earn
the same 0.5 a day; mode means are back near 75 and gaps inside a mode are unchanged (holdout identical). Backtest 21 right
of 26 decided (2 exact ties); built list agreement 77.0% -> 75.7% (top 27 21, top 15 11 -> 10): dani, Aszura, yippe_,
dowookie lose the edge. Lab (10 days, model 30 base 0.5865): `RESULT_SCALE` 15 -> 0.5839 and 0 -> 0.5841 (the result
adjustment barely helps predictions) but both put David #1; `SCORING_PRIOR` defense 3 -> 0.5882 (list 77.7%); 25 -> 0.5848 and 20 -> 0.5842 also put David #1 (BossCamp leads by 0.2). Not
shipped. Chromey's 1v1 defense (116) is real: opponents score 169 under their usual against them, next best 96;
1v1 defense split-half reliability 0.84 (scoring 0.96). Model 32 (audit): each Mode OVR moves `BORROW` of the way toward the driver's Ranked OVR (1v1 0.4, 2v2/3v3 0.6; since model 35 toward `playedLevel`), since a driver's other modes predict a mode better than its own window alone, most of all in team modes. Ranked OVR is built from each mode's own value (`m*_ownSkill`, read by `acrossModes`), so Overall and the overall board don't move; the change is `m*_borrowAdjustment` (Other modes column). Holdout (10 days) error 0.5865 -> 0.5806 (1v1 0.6027 -> 0.5977, team 0.4900 -> 0.4783; team right 75.4% -> 76.7%); backtest on the 97 fully rated archive games after 22:20: 75 -> 77 right (loss 0.5035 -> 0.5008); built list agreement 75.7% unchanged. The page predictor's fallback for a driver with no Mode OVR is 75 (was 50, from the old 0-100 scale). Predictor (the owner: OVR should count more, rating 10%): `FS.predictP` is Mode OVR 90% and FRSim rating 10%, the OVR gap over `FS.OVR_LOGIT` (5.25 in 1v1, 3.5 in team modes, fitted on the holdout); head-to-head strength is out. On the 90 archive games after 22:20 that have ratings: 72 right vs 62 for the old 45/35/20 blend (strength alone 61). The why-box breaks the gap down by mode (`modeCounts`). Model 33 (the owner: "change what u see fit" on 1v1 defense): 1v1 active/inactive is 60/40 like the team modes. Holdout 1v1 error 0.5977 -> 0.5941 (70/30 0.6025, 80/20 0.6172); backtest 77/97 both (loss 0.5008 -> 0.5140 on the small sample); built list agreement 75.7% -> 75.8% (top 15 10 -> 11). 1v1 board: David #1; Chromey1714's defense counts less. Model 34 (the owner: Chromey "shouldn't be that low", high defense decides matches): at 60/40 Chromey1714 (1v1 Inactive 116, next 96.5) won 137 of 201 holdout games against 122 expected, while drivers with Inactive 90+ as a group were calibrated and drivers under 65 lost more than expected (so low defense isn't softer). In 1v1 the part of Inactive above 95 counts double (`ELITE_DEF`, `eliteInactive`): Chromey expected 135, the 90+ group 548 vs 543 won, 1v1 error unchanged (0.5941); 90 x0.3 cut error to 0.5937 but left Chromey +8.6. The same in all modes (90 x0.5) put David #1 overall, so team modes stay 0. Backtest 77/97 both (loss 0.5140 -> 0.5116); built list agreement 75.8% -> 76.0%. 1v1: Chromey #1 (92.2); overall BossCamp, David, Chromey. Model 35 (audit): `BORROW` leans each mode toward `playedLevel` (the driver's own OVRs in the modes they play: this mode in full, others by games / (games + `MODE_PULL`)), not Ranked OVR, which holds a missing mode near 75; a 2v2-only driver (4414) lost 2.3 on the 2v2 board for skipping 1v1 and 3v3, beemi 2.2. The few-game defense pull (`LOW_TARGET`) now fades by games, not rows (a split team side gave a defender one row per opposing driver). Holdout (10 days) error 0.5774 -> 0.5775, team right 76.7% -> 76.9%; backtest 77 -> 78 of 97 (loss 0.5116 -> 0.5155); built list agreement 76.0% -> 77.2% (top 27 / 15 unchanged). Overall moves at most 0.7. Tried and not shipped: fitting win strength only from each driver's own window (predictions identical, list 77.2% -> 75.8%, top 3 reshuffled). Model 36 (audit, data fixes): the 3720 games in `last-full.json` (main's collector) had no score, so the points fit skipped them; the score now comes from the archive (`fillScore`, lined up by side) or the feed (`attachFeedStats`). Their names were also never mapped to current names in `rescore.js` (`renamed`), so a renamed driver (Connor123423 -> Connor1, Pongo -> DonBongo, and others) was split in two and feed points didn't line up (GucciMane had no points in 1v1 or 2v2). Holdout (10 days) error 0.5775 -> 0.5773, team right 76.9% -> 77.0%; backtest 78 -> 75 of 97 (loss 0.5155 -> 0.5104); built list agreement 77.2% -> 76.0%. Kept as a correctness fix. Page: OVR history reads tournament weight from index 12 of a saved day (9 is 1v1 games there; 9 in the all-seasons rows). History (seasons.js) keeps the pipeline's Ranked OVR (row[0])
for model 11+ rows: recomputing it skipped `MODE_PULL` and put 265 of 281 drivers off their board Overall. Model 37 (the owner's
calls): tournaments are back at 30% of Overall (`rankedWeight` 0.70, scaled by `tournamentShare` as before); win strength is
off (`WIN_WEIGHT` 0 in every mode, the code stays) and so is the sharpened expected result (`EXPECT_SHARP` 1); feeding is off
for now (`inactiveSplit` gives stops 1, feeds 0), since it didn't change predictions. Holdout (10 days) error 0.5705 -> 0.5691,
right 69.1% -> 69.0% (team 0.4662 -> 0.4654, 77.9% -> 77.3%); with feeding left on 0.5696 / 68.9%. Overall-board list
agreement 79.3% -> 80.3% (top 27 22 -> 21). Feeding does move the Ranked OVR board: ranked-only list agreement 75.6% with it off,
79.2% on, mostly Chromey1714 (#7 -> #2 on Ranked OVR). Backtest (17 games after the 15:12 cut): 15 right for both. Saved OVR
history: the page reads only rows at the current `VERSION`, so every bump blanked the profile trend line and the weekly movers.
`rescore.js --history` (run by `history.ps1` after it writes) re-scores the last 10 days that are missing or at an old
`VERSION`, each with only the games before that day's end. Model 38 (the owner: "david should not be #1"): win strength is back
in 2v2 and 3v3 at 25% (`WIN_WEIGHT`; the owner chose more than models 23-36's 15%). In model 37 David's ranked lead (90.7
vs 90.4, 90.3, 90.0) came from team-mode points and defense, and his one tournament win (89.3) made him a clear #1; BossCamp
and EinSteiner3 win more often against the same lineups. Holdout (10 days) error 0.5691 -> 0.5696, team right 77.3% -> 77.2%
(15%: 0.5693 / 78.0%, 20%: 0.5694 / 77.6%, 35%: 0.5703 / 76.6%); backtest (32 archive games after the 15:12 cut, all 1v1) 27
right for both, loss 0.3557 -> 0.3650; ranked-board list agreement 75.6% for both, places off 9.7 -> 8.9 (top 27 22). Overall:
BossCamp 92.0, EinSteiner3 91.4, David 91.1. Tried on model 37 and not shipped (David stayed #1 overall in each): sharpening 2,
feeding on, `AGE_PENALTY` 0.75, team active/inactive 70/30, `RESULT_SCALE` 55, a per-day level prior. Mode cards show each
part's share of the mode OVR (45 / 30 / 25 in team modes), as the How page does. Model 39 (the owner: "score everyone with 100+ games"; xav, 146 games, mostly 1v1, had no row): only
top-board drivers and earlier seasons' saved drivers were scored, everyone else was only a teammate or opponent. Now every
player with `DISCOVER_GAMES` 100 ranked games in hand (archive and feed, every season and mode, current names) gets a row
(`discoveredDrivers`, `discovered: true`, `gamesInHand` for the 100-game rule; records are this season's games in hand; no
FRSim rating, rank or region; a name on the excluded list stays out). 458 found, 639 ranked (was 181). They don't set the
scale (`reference` in `rateMode`, the win-strength scale and the age center use the other drivers): counting them lifted
everyone about 4 points and put David #1; anchored, existing drivers move at most 0.4. Holdout (10 days, model 38 as base)
identical on the shared games (log loss +0.0001, right 69.9% vs 69.8%), and 7,291 more holdout games become predictable
(76.4% right); backtest (after-cut of Dec 3, 50 games) 17/19 for both on shared games, 33/37 for model 39 overall. The help
"?" tagging now scans only what a draw adds (a whole-page scan after every draw cost 0.4 s on a slow phone). Model 40 (the owner: "we can read their profiles"; renames should be solved):
the collector reads the FRSim profiles of those players too (`found: true`, profile only, no People tab), so they get
region, rating, rank, FRSim's own records, old names and the smurf check like board drivers. Asking for an old name returns
the current profile, so renames resolve there (Pongo -> DonBongo), and their games in hand join the current name. A profile
is read again at most every `FOUND_EVERY` 6 hours (`FOUND_PER_RUN` 200 a run, oldest first); in between the row saved in
`last-full.json` is kept (`FP_PREV_FOUND`, `profileAt`): about 1,800 reads a day on the live updates instead of 22,000.
`lifetimeGames` (FRSim's total over every mode) counts for the 100-game rule. Since Dec 4 a player who played since their profile was last read (games in hand newer than `profileAt`) goes to the front and is read again after `ACTIVE_EVERY` 1 hour, so a climbing player's rating and rank aren't up to 6 hours stale (zibbles showed Copper II after reaching Aluminum I); about 60 such players at a time. Found rows don't set the scale either.
`discovered` rows stay the fallback (profile not read, or `rescore.js` with no network). Same scores as model 39 on saved
data until a collection reads the profiles. Partners and matchups for drivers whose People tab isn't read (found, discovered, earlier seasons) come from the games in
hand (`peopleFromGames`, 3+ games together or against, rows marked `fromGames`; partners and matchups each filled on their own), in the collector and `rescore.js`. Display only. Model 41 (the owner: "api data from nov 17-30 has been fixed"): FRSim's feed now marks
Nov 17-30 matches ranked or room (passing is still empty before Dec 1). The cached days were fetched again (`build/feed-earlier`
Nov 17-27, `build/feed` Nov 28-30; 994 requests), so rooms drop out and `likelyRanked` no longer guesses for them: it had
counted 5,565 rooms as ranked and missed 4,428 ranked games of 69,826. Holdout (10 days, both arms tested on the marked
ranked games; `TEST_FEED` in holdout.js): check-day error +0.0003 (CI -0.0012 to 0.0022), right 73.7% both, points-per-side
error 105.66 -> 105.62; backtest 11 -> 9 of 13 (too few to read); list agreement 75.5% -> 75.8%. Median driver move 0.3,
max 4.5; Ranked OVR: BossCamp 92.7, EinSteiner3 92.5. Found players' profiles also give FRSim's lifetime record over every mode and season
(`lifeWins` / `lifeLosses` / `lifeDraws`, set when a profile is read); the page's all-seasons record uses it when it holds
more games than the saved seasons (no earlier-season row exists for these players). Display only. Every profile read
now saves the lifetime totals. Earlier seasons' drivers not on a board now are read in the same 6-hour rotation (profile
only), so they get this season's record, rating, hours and robots; they stay `carried` and keep their place in the scale
(`rescore.js` keeps carried rows with `profileAt`). Reused found rows keep last run's robot lists (`FP_PREV_ROBOTS`); they
were dropped before, which left 268 of 466 found players with none. Every driver also gets a record from the games in hand over every season and mode (`handRecords`:
`handWins` / `handLosses` / `handDraws`); the page's all-seasons record uses it in place of FRSim's lifetime record until
the profile has been read with one (it matched FRSim exactly or within a few games for 318 of 320 players with both). Tournaments (Dec 4, the owner: "have all tournaments on file but only score the recent tournaments"): the collector reads
every official Rebuilt tournament of the season (until then only the latest 3, so Kaiju_Jones showed 3 of FRSim's 5), while
tournament OVR scores only the latest `TOURNAMENT_RECENT` 3 (`event-ovr.js`: a tournament's divisions share its day). Season 1
was re-read with Reckoning (Oct 25) and Rampage (Oct 18) added (`collect.mjs light` with `FP_EVENTS_FROM=` and
`FP_EVENTS_BEFORE=2026-11-28`, no archive writes); its saved tournament OVRs were kept as they were (re-scoring without the
replay samples moved them about 1 point), carried to current names for 4 renamed drivers. The re-read's First Pick tournament
points and strength-of-schedule use today's ratings. No score changed, so no VERSION bump. Model 46 (Dec 8, the owner: why is Kaiju_Jones's tournament OVR low): the tournament points fit saw alliance totals only (FRSim gives no per-game driver points for tournaments), so a fixed playoff alliance shared its scoring; Kaiju averaged 660 own points at Subzero, more than EinSteiner3 (614), ambro (620) and NV_ (643), yet had the lowest points part of them. Each game's alliance total is now split by the drivers' qualification averages that day (FRSim's `avgOwn`, divisions together, `TOURNAMENT_OWN_SPLIT` in `event-ovr.js`), as feed points do in ranked. Correlation of the points part with own averages: Subzero 0.75 -> 0.88, Season 1 0.76 -> 0.81. Season 1's tournaments were re-scored (`rescore.js --season 1 --events-only`; no replay samples, median move 1.0); the current season's change on the next collection. Ranked scores and predictions are unchanged (Mode OVR doesn't use tournaments), so the backtest is unchanged. Display stretch (Dec 8, the owner: "stretch the scale so top numbers read higher", after promoting models 43-46 took the live top 10's Ranked OVR down 1.8 on average, mostly model 45): the page shows every OVR as 75 + (OVR - 75) x `FS.OVR_STRETCH` 1.15 (`FS.stretchRows`, run at the end of `FS.prep` after every rank is set, plus the saved history rows). Saved scores stay as computed, so no VERSION bump. `FS.OVR_LOGIT` and `FS.LIVE_SHIFT` are multiplied by the same factor, so predictions and Live OVR moves don't change; every place on every board is the same as with no stretch (767 of 767 checked). Top: EinSteiner3 88.8 -> 90.9, Chromey1714 88.7 -> 90.8. Model 47 (Dec 8, the owner: "why is chromey #1", "make sure our logic for our algo is sound"): the 1v1 elite-defense boost (`ELITE_DEF`, model 34: Inactive above 95 counted double) is off. It lifted Chromey1714's 1v1 from 86.5 to 95.6 (1v1 defense 117.8, scoring 65.6). Holdout (10 days, `lab/bench/holdout.js`, per-driver calibration with the predictor's OVR scale): with it Chromey won 146 of 191 1v1 games against 171.7 expected, without it 142.8; other top drivers within a few games either way. Error 1v1 0.5146 -> 0.5136, 2v2 0.4506 -> 0.4505, 3v3 0.4273 -> 0.4269 (right % unchanged). Backtest (36 rated games after the 02:32 Dec 8 cut): 21/27 1v1 and 5/8 2v2 for both. Ranked OVR: caseworth_1833 90.5, BossCamp 89.5, Chromey1714 89.4 (was 92.2), EinSteiner3 89.4, David 89.4; Overall (stretched) caseworth_1833 90.9, EinSteiner3 90.9, David 90.8, BossCamp 90.4, Chromey1714 89.1. API (Dec 8, the owner: "add api for first pick"): `build/api.js`, run by `build.ps1` after the seasons are joined, writes static JSON to `api/v1/` (generated, never hand-edit): `index.json`, `rankings.json` (the overall board), `tournament.json` (the tournament board) and `players/<lower-case name, URL-encoded>.json` (every driver). The numbers are the page's: it repeats `FS.prep`'s Overall and ranks (change both together) on the shared stretched scale (`DISPLAY_STRETCH` in `ovr.js`, read by the page as `FS.OVR_STRETCH`); checked equal to the page for all 772 drivers. Only First Pick's own numbers go out, no FRSim ratings, ranks or records. The How page has an API section that links to the API page (`#view-api`, More menu; the owner: "add api docs page with examples for discord bots"): files and fields, rules for bots (lower-case names through `encodeURIComponent`, 404 for no driver, cache a few minutes, credit First Pick), a Try it box that loads one driver's file, and full discord.js 14 and discord.py 2 bots with `/ovr driver` and `/top` (both checked to parse, and their formatting run on real files). The workflow copies only `css`, `js`, `data`, `pipeline` and `seasons` into the published site, so `api` must be added to both copy lists in `update.yml` (main) before it is served. Home "This week" (Dec 4, display only): places gained and lost in the
overall top 100 (`rankDelta7`, in the top 100 now or a week ago), upsets of the week (`weeklyUpsets` in `ovr.js`, run by the
collector and `rescore.js`, saved as `meta.upsets` by `merge.ps1`: ranked games in the last 7 days the lower side won against a
side averaging `UPSET_GIANT` 80+, odds from today's Mode OVR gap on the predictor's scale `UPSET_LOGIT`, one row per lineup), and
neck and neck (smallest Overall gaps between neighbours in the top 25, in the page). Model 42 (the owner: tournaments
"doesnt seem to be the best way"): Tournament OVR scores every official tournament (`TOURNAMENT_RECENT` Infinity, was 3)
and a tournament's weight halves every 21 days before the latest one (`TOURNAMENT_HALF_LIFE`, was 7), like ranked games.
Lab (Dec 6, cached public event data, each of the 5 tournaments after the first predicted from the earlier ones, 1,407
games): latest 3 at 7 days 59.7% right, log loss 0.6578; every tournament at 21 days 61.3%, 0.6552 (better in 100% of
2000 bootstrap resamples; 14 days the same; no fading 61.8% / 0.6564). A wins-only Tournament OVR (Bradley-Terry on who
won, team = average, playoffs x1 or x2, half-life 7 / 21 / none, prior 0.5-2) did worse (best 0.6591), playoff games x2 made
it worse, and mixing wins in at 25-75% gained nothing reliable (71% of resamples): in a drafted alliance a win is shared by
3-4 drivers, while points are each driver's own. On SUBZERO alone (239 games) Tournament OVR from the earlier tournaments
beat ranked 3v3 Mode OVR from the Dec 5 history (66.9% vs 63.2% right, 0.5870 vs 0.6363), and ranked + 0.5 of it did best
(69.0%, 0.5810), so 30% of Overall stays. Season 1's tournament OVRs were re-scored with `rescore.js --season 1
--events-only` (median move 1.4, max 12.8; 67 more drivers rated). Ranked predictions don't use Tournament OVR, so the
ranked holdout and backtest don't change. Live tournament (Dec 5, the owner): while an official Rebuilt tournament has started and not ended, the collector saves each division's qualification standings (record, average alliance score, own points; `live` in `collect.js`, `meta.live` via `merge.ps1`), and the page shows a red Live marker and a Live view (`FS.liveEvent`, hidden once the data is 90 minutes old). Drivers are ranked by Live OVR (`FS.liveRank`): their OVR in the event's mode (else Overall, else 75), moved by event form (own points 60% and win rate 40% above or below what the driver's OVR predicts, each fit on OVR over the division, capped at 2 spreads; so a top driver's usual high scoring isn't counted twice) x `FS.LIVE_SHIFT` 3 x games / (games + 3), about 4.6 at most after 10 quals (the owner asked for more shift on Dec 6; it was 2 x games / (games + 4)). FRSim refuses browser reads from other sites, so it updates with each collection. Display only. Fast refresh (the owner: refresh only the event, faster): the workflow `live.yml` (main only) runs every 10 minutes; while a tournament is on, `build/cloud/live.mjs` reads just that event every 90 seconds and force-pushes `live.json` (one commit) to the `live-data` branch. The page reads it from raw.githubusercontent.com every 2 minutes while an event is on, 10 otherwise (`FS.liveFetch`); the newer of it and `meta.live` wins. During check-in (event not started) both readers save everyone signed up as one list (`phase: 'signup'`, `checkedIn`), shown ranked by OVR; a run keeps reading from 30 minutes before the start and starts the next run itself while an event is on (GitHub's timer runs late). Home shows a Live now card (`home-live`) while an event is on. Tournament board (Dec 6, the owner's call, display only): since model 42 every tournament counts, and the fade only weighs games against a driver's other games, so two October events (Adwaito1796, 30 games worth 6.8) put a driver #4. A board rank now needs `TOURNAMENT_MIN_GAMES` 8 games weighted by age (`ovrWeight`, the same 8 as `TOURNAMENT_PULL`); 152 of 293 keep a rank. The Tournament OVR stays on the card, with "Not ranked · 6.8 of 8 recent games" (`FS.tRankText`). Model 43 (the owner: a driver with 2 events and 0 titles "cannot be good at tourneys or better than people who have won"): Tournament OVR is half win strength (`TOURNAMENT_WIN_WEIGHT` 0.5): a Bradley-Terry fit on who wins every qualification and playoff game, team = average, aged like the points (`winStrength` with `TOURNAMENT_HALF_LIFE`), put on the points part's own mean and spread (`winMatch` in `rateMode`; on the plain 75/10 scale title winners got 98-108 and half counted for far more than half). Saved as `ovrPoints` / `ovrWins` on tournament rows. Lab (same 1,407 games as model 42): log loss points only 0.6552, 25% 0.6532 (better in 100% of resamples), 50% 0.6533 (77%), 75% 0.6552; right 61.3% / 60.8% / 60.8% / 60.5%. Season 1 re-scored (`--season 1 --events-only`): median move 1.2, max 8.0; Adwaito1796 84.3 -> 80.4, Aszura 83.4 -> 87.6, eback09005 77.9 -> 81.4. Ranked predictions don't use Tournament OVR, so the ranked holdout and backtest don't change. Model 44 (the owner: "do like 35% titles the rest pts"): `TOURNAMENT_WIN_WEIGHT` 0.35, points 65%. Lab: log loss 0.6529 (better than points only in 93% of resamples; 50%: 0.6533), right 60.8%. Season 1 re-scored again: median move 0.4 from model 43, max 2.4; Adwaito1796 81.6, Aszura 86.3, Kaiju_Jones 80.8 (Season 1 only). Model 45 (David: "are we over inflating win strength", "try 15%"): ranked win strength was put on a plain 75 / 10 scale while the action part (scoring, defense, results) spreads much less, so top winners' win parts read 95-129 (BossCamp 3v3 128.9) and 25% counted for far more than a quarter. It now takes the action part's own mean and spread over the mode's reference drivers (`winMatch: true` in `rankedModes`, as tournaments do since model 43) and is `WIN_WEIGHT` 15% of 2v2 and 3v3. Holdout (Dec 6, 10 days, scale fit per mode leaving the test day out; scratchpad `hold/run.js`): team error old scale 25% 0.5799 / 68.7% right, old scale 15% 0.5796, off 0.5803, matched 15% 0.5787 / 69.0% (better than old 25% in 98% of day resamples), matched 25% 0.5778, matched 35% 0.5772; 1v1 unchanged. Backtest (archive games after 02:41 Dec 7 UTC, fully rated): 188 -> 190 of 269 / 268, team 44 of 61 both. Top drivers' Ranked OVR falls 1.5-2.5 (BossCamp most); yippe_'s spot is set by an old 1v1 (77.7, age -4.4), not win strength.

## Branches
- `main` is the live site. A bot commits "Data update" about every 30 minutes. Only workflow and collector-infrastructure
  changes go on main directly, and only when the user asks.
- `preview` is where all site and scoring work happens. It is published at `/preview/` with a banner.
  /preview/ only updates when "Update First Pick" runs on main. After a UI-only change, start it with `mode=build`
  (no collecting, about a minute), never `full`: the owner wants data collected only at the normal times.
- Before promoting, or after main gets code changes: `powershell -ExecutionPolicy Bypass -File .\build\preview-sync.ps1`
  (`-NoPush` stops before pushing). Going live is the Actions workflow "Promote preview to live" (type PROMOTE), only on
  the user's say-so.

## Layout
- Edit sources only: `build/page.html` (markup, CSS and app script), `build/seasons.js`, `build/pipeline/*.js`
  (collector and scoring; `ovr.js` is the driver OVR model), `build/cloud/*.mjs` (runs on GitHub), `build/*.ps1`.
- Generated, never hand-edit: `index.html`, `css/`, `js/`, `data/`, `seasons/`, `pipeline/`. Rebuild with `build.ps1`.
- `build.ps1` joins the seasons once with Node (`build/combine.js` runs `js/seasons.js` on the season files) into
  `js/data.js` (`window.FP_COMBINED`), and the page loads that instead of every season's files. Without Node, or if the
  join fails, the page loads `seasons/<n>/*.js` and joins in the browser as before. Files are versioned by a hash of
  their content (`Ver`), so a data update doesn't make visitors download the page script and styles again.
- Saved data: `build/data/*.json` (current season), `build/seasons/<n>/` (season copies; ended seasons are frozen apart
  from `finalize-season.ps1`), `build/pipeline/last-full.json` (last full collection plus block-count cache).
- `build/feed-earlier/` is the same feed for earlier seasons' days (Nov 17-27), filled once by `build/cloud/feed-earlier.mjs`.
  Generated, never hand-edit; the collector only reads it.
- `build/feed/` caches FRSim's official match feed for the current season (ranked matches with each driver's points, blocks,
  robot and passing); `state.json` holds each day's cursor. Written by the collector, generated: never hand-edit.
- `build/archive/ranked/*.json` is the permanent game archive, written only by the live collector. Never rewrite or delete it.

## Commands (PowerShell)
- Model tests: `node --test build/pipeline/ovr.test.js`
- Build the site: `powershell -ExecutionPolicy Bypass -File .\build\build.ps1`
- Preview locally: `powershell -ExecutionPolicy Bypass -File .\build\serve.ps1 -Port 8093` (launch config "firstpick")
- Re-score saved data after a scoring change, without collecting:
  `node build/pipeline/rescore.js <out.json>` then `powershell -ExecutionPolicy Bypass -File .\build\update.ps1 -From <out.json> -NoDeploy`
- Full collection (no browser; needs `FRSIM_API_KEY`, which on this PC is a user environment variable):
  `node build/cloud/collect.mjs full <out.json>`. Set `FP_SKIP_ARCHIVE=1` unless it is the live update.

## Rules
- Merge conflicts in generated data: keep the branch's own copy of `build/data`, the current season folder and
  `build/pipeline/last-*.json`, then rebuild. Never hand-merge those JSON files.
- Workflows (`.github/workflows`) change on main only. Promotion never copies them, and the Actions token can't push them.
- Bump `VERSION` in `ovr.js` whenever the model's output changes; history, predictions and season blending key off it.
- Check scoring changes two ways: the unit tests, and a backtest (score with games up to `last-full.json`'s
  `generatedAt`, then check winners of the archive games played after it). Report both numbers.
- FRSim data: public endpoints only. The official API is api.frsim.com (120 requests/minute, 20,000/day; the key lives in
  the GitHub secret `FRSIM_API_KEY2` and, on this PC, the user environment variable `FRSIM_API_KEY`; never in a file). Don't copy every player's profile; FRSim forbids it.
- Commit after each working step with a message that says why. Run the tests and build before committing.
- Site text: plain, short sentences.
