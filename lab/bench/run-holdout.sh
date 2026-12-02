#!/bin/bash
# run-holdout.sh <tag> <variants.json>: the 10-day next-day holdout for every variant, in 5 processes (2 cuts each).
# Output: lab/bench/out/<tag>.json (records) and the summary table on stdout.
set -e
R=$(git rev-parse --show-toplevel); B=$R/lab/bench; O=$B/out; mkdir -p $O; cd $R
i=0; for c in 10,9 8,7 6,5 4,3 2,1; do
  TRAIN_INFER=1 TEST_INFER=1 CUTS=$c node $B/holdout.js $R $R/build/archive/ranked $R/build/feed-earlier,$R/build/feed $O/$1-$i.json $2 0/1 2> $O/$1-$i.log &
  i=$((i+1)); done; wait
node -e "
const fs=require('fs');const out=[];for(let i=0;i<5;i++){const rs=JSON.parse(fs.readFileSync('$O/$1-'+i+'.json'));rs.forEach((r,j)=>{if(!out[j])out[j]={...r,recs:[]};out[j].recs.push(...r.recs);});}
fs.writeFileSync('$O/$1.json',JSON.stringify(out));"
node $B/summarize.js $O/$1.json
