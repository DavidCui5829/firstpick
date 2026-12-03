# Test bench for driver OVR models

This folder holds the tests that every change to the OVR model in `build/pipeline/ovr.js` is checked with. They run on Linux with Node 22. `build-linux.sh` also needs `pwsh`, and `scan.js` needs Playwright. Run everything from the repo root. Output goes to `lab/bench/out/`, which git ignores.

The David + Tommy merge used these tests: the result is `merge-report.md`, the council's record `council-2026-12-02.md`. The runs are `variants-*.json`; `appendix.js` turns their eval and list output into the report's appendix.

## Tests

### 1. Next-day holdout and backtest (main test)

```
PAR=5 bash lab/bench/run-holdout.sh <tag> <variants.json>     # records: lab/bench/out/<tag>.json
node lab/bench/eval.js lab/bench/out/<tag>.json [more.json]   # the fair comparison of every arm against "base"
node lab/bench/listcheck.js lab/bench/out/<tag>.json          # list check with split halves
```

- **What it does:** for each of the 10 days before `last-full.json`'s `generatedAt`, it scores using only games before that day, then predicts the ranked games played that day. Cut 0 scores at `generatedAt` and predicts main's games after it (the backtest).
- **Speed:** one process per variant and cut group, about 1.5 minutes each and 2.4 GB of memory. `PAR=4` or `5` is safe here.
- **Variants:** each line in the variants file is one run.
  - `{"name": "x", "consts": {"CLIP": "3"}}` replaces `const CLIP = ...;` in `ovr.js`.
  - `{"name": "y", "file": "path/to/other-ovr.js"}` loads a different `ovr.js`.
  - `{"name": "z", "env": {"AFK": "100"}}` sets a training rule (`AFK`, `MIN_AT=S2`).
  - `variants.example.json` runs the current model unchanged.
- **`eval.js` rules** (the council's fairness rules, `council-2026-12-02.md`):
  - One fixed test set: games where the base rates every driver. An arm that can't rate a driver counts them as 75.
  - Tune days are cuts 10, 8, 6, 4, 2. Check days are 9, 7, 5, 3, 1. Cut 0 is the backtest.
  - Each arm gets its own logistic slope (1v1 and team apart), fitted on tune days, so a scale can't win.
  - An arm has at most 3 settings, picked on tune days only.
  - Check: paired log-loss change ×1000 with a 95% interval from resampling whole days, and McNemar.
  - Pass: a gain of 0.002 or more, an interval that excludes 0, and a backtest no worse than 2 standard errors.
  - Slices: 1v1, team, Season 2, a top-30 driver, both sides top 50, drivers under 20 games, returners, AFK games, the 1v1 Inactive 90+ group's calibration, and points per side.
  - `ONLY=a,b` limits the arms. `KMAX=3` keeps the newest cuts. `SUMMARY=a,b` prints step-1 rows for those variants.
- **Post-hoc arms** in `eval.js` add one term to each driver's Mode OVR from leak-free inputs: Tommy's bonuses, the FRSim rating (from `ratings/`, main's snapshots, so only from Nov 29), blocks, idle days. `listposthoc.js` builds their boards for the list check (needs a `POOLFEAT=1` base run).
- **Tommy's model:** `tommy/tbench.js` runs his lab in the browser at each Season 2 cut on the same games (patch: `tommy/lab-bench.patch`), and `tommy/torecs.js` turns the result into records for `eval.js`.
- **Defense replay:** `node lab/bench/replay.js` fits known values on real lineups and checks which defense method gets them back.

### 2. Backtest (`CLAUDE.md` requires it)

```
bash lab/bench/refresh-after-cut.sh               # copy main's newest archive games into after-cut/
node build/pipeline/rescore.js lab/bench/out/x.json
node lab/bench/backtest.js lab/bench/out/x.json   # several files can be compared side by side
```

- Checks the winners of main's archive games played after `last-full.json`'s `generatedAt`. A game counts when every driver in it has a Mode OVR.
- main keeps adding games, so this test grows over time. When you report a number, say which copy of `after-cut/` you used.

### 3. Build and page check

```
bash lab/bench/build-linux.sh lab/bench/out/x.json   # build/update.ps1 -NoDeploy under pwsh
bash lab/bench/scan.sh                               # every view: no NaN, undefined or script errors
```

## Files

- **`list.json`:** the eye-test list (27 names, best first, from the FIRST picks doc of Dec 1) and each driver's career games. Only drivers with 100+ career games count. Names are changed to current names when loaded.
  - Never use the list inside a model. It's only a check.
  - When you tune against it, tune on half the list and check on the other half.
- **`after-cut/`:** main's archive games for the backtest.
- **Noise limits used so far:** differences under these are ties.
  - Holdout log loss: 0.001.
  - Share right: 0.5 points.
  - List agreement: 2 points.

## Model 36 baselines (Dec 2)

| Test | Result |
|---|---|
| Holdout, 10 days, 7,065 games | log loss 0.5773 (1v1 0.5943, team 0.4762); right: 1v1 66.8%, team 77.0% |
| Backtest (`after-cut/` of Dec 2 05:30 UTC) | 204 of 285 right (1 tie), loss 0.5490 |
| List agreement | 77.4% of pairs, 21 of the top 27 |

Before this bench, list agreement didn't count DonBongo. The list says Homeless_Gamer, the old name. That made the list numbers from model 36 and earlier about 1 point low.
