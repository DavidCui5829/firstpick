#!/bin/bash
# build-linux.sh <rescored.json>: run build/update.ps1 -NoDeploy under pwsh on Linux. The .ps1 files use Windows
# paths, so they are patched to forward slashes for the run and put back after. Log: lab/bench/out/build.log.
R=$(git rev-parse --show-toplevel); O=$R/lab/bench/out; mkdir -p $O/ps; cd $R
F="build/update.ps1 build/build.ps1 build/pipeline/merge.ps1 build/pipeline/history.ps1 build/pipeline/finalize-season.ps1"
for f in $F; do cp $f $O/ps/$(basename $f); done
sed -i 's#\\#/#g; s#<//script>#<\\/script>#' $F
pwsh -NoProfile -File build/update.ps1 -From $1 -NoDeploy > $O/build.log 2>&1; rc=$?
for f in $F; do cp $O/ps/$(basename $f) $f; done
# files the Linux run rewrites with no real change (line endings, timestamps)
git checkout -- css/style.css build/data/robots.json build/seasons/2/robots.json data/robots.js seasons/2/robots.js build/data/meta.json build/seasons/2/meta.json data/meta.js seasons/2/meta.js 2>/dev/null
echo build rc=$rc; tail -3 $O/build.log
