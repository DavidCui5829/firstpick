#!/bin/bash
# scan.sh: serve the built site on :8093 and run scan.js over every view
R=$(git rev-parse --show-toplevel); cd $R
python3 -m http.server 8093 >/dev/null 2>&1 & P=$!; sleep 1
node lab/bench/scan.js; kill $P
