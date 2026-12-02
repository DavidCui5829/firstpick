# Test bench for driver OVR models

This folder holds the tests that every change to the OVR model in `build/pipeline/ovr.js` is checked with. They run on Linux with Node 22. `build-linux.sh` also needs `pwsh`, and `scan.js` needs Playwright. Run everything from the repo root. Output goes to `lab/bench/out/`, which git ignores.

## Tests

### 1. Next-day holdout (main test)

```
bash lab/bench/run-holdout.sh <tag> <variants.json>
```

- **What it does:** for each of the 10 days before `last-full.json`'s `generatedAt`, it scores using only games before that day, then predicts the ranked games played that day.
- **Speed:** 5 processes, about 5 minutes for one variant.
- **Output:** a table with these columns:
  - `ll1` / `ll23`: log loss in 1v1 / team modes, at the best scale.
  - `llAll`: log loss over all games.
  - `dAll`: change from the `BASE` variant, ×1000.
  - `right1` / `right23`: share of games predicted right.
  - `pairs`: agreement with the eye-test list, as the share of list pairs in the list's order.
  - `top27`: how many list drivers are in the top 27.
  - `places`: board spots of some list drivers.
- **Variants:** each line in the variants file is one run.
  - `{"name": "x", "consts": {"CLIP": "3"}}` replaces `const CLIP = ...;` in `ovr.js`.
  - `{"name": "y", "file": "path/to/other-ovr.js"}` loads a different `ovr.js`.
  - `variants.example.json` runs the current model unchanged.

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
