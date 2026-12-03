#!/bin/bash
# refresh-after-cut.sh: copy main's archive days from last-full.json's generatedAt on into after-cut/ for backtest.js.
# main keeps adding games, so the backtest grows; say which copy a reported number used.
set -e
R=$(git rev-parse --show-toplevel); cd $R; git fetch -q origin main
from=$(node -e "console.log(JSON.parse(require('fs').readFileSync('build/pipeline/last-full.json','utf8').replace(/^﻿/,'')).generatedAt.slice(0,10))")
for f in $(git ls-tree --name-only origin/main build/archive/ranked/); do d=$(basename $f .json)
  [[ "$d" > "$from" || "$d" == "$from" ]] && git show origin/main:$f > lab/bench/after-cut/$d.json && echo "copied $d"; done
