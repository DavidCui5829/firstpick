#!/bin/bash
# run-holdout.sh <tag> <variants.json>: the 10-day next-day holdout plus the backtest cut (0) for every variant. Each
# process scores one variant on one group of cuts (6 at a time; one process per variant keeps memory low).
# Output: lab/bench/out/<tag>.json (records). Compare arms with eval.js; list check with listcheck.js.
# CUTGROUPS="6,5 0" reruns only some cut groups (into the same pieces).
set -e
R=$(git rev-parse --show-toplevel); B=$R/lab/bench; O=$B/out; mkdir -p $O; cd $R
N=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$2')).length)")
GR=${CUTGROUPS:-"10,9 8,7 6,5 4,3 2,1 0"}
jobs=(); for j in $(seq 0 $((N-1))); do for c in $GR; do jobs+=("$j:$c"); done; done
run() { local j=${1%%:*} c=${1#*:}; TRAIN_INFER=1 TEST_INFER=1 CUTS=$c node $B/holdout.js $R $R/build/archive/ranked $R/build/feed-earlier,$R/build/feed $O/$TAG-v$j-c${c//,/_}.json $VARS $j/$N 2> $O/$TAG-v$j-c${c//,/_}.log; }
export -f run; export TAG=$1 VARS=$2 B R O N
printf '%s\n' "${jobs[@]}" | xargs -P ${PAR:-6} -I{} bash -c 'run {}'
node -e "
const fs=require('fs');const out=[];const vs=JSON.parse(fs.readFileSync('$2'));
vs.forEach((v,j)=>{const r={name:v.name,recs:[]};for(const c of '10,9 8,7 6,5 4,3 2,1 0'.split(' ')){const f='$O/$1-v'+j+'-c'+c.replace(/,/g,'_')+'.json';if(!fs.existsSync(f)){console.error('missing',f);continue;}
 const x=JSON.parse(fs.readFileSync(f))[0];Object.assign(r,x,{recs:r.recs.concat(x.recs)});}out.push(r);});
fs.writeFileSync('$O/$1.json',JSON.stringify(out));console.error('merged',out.length,'variants');"
