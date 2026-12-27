#!/bin/bash
# Runs every test in parallel with macOS's built-in JavaScript engine. No installs needed.  ./tests/run.sh
cd "$(dirname "$0")/.."; J=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc; T=$(mktemp -d); R="$PWD"
one() { "$J" tests/harness.js -- "$R" "$1" "$2" > "$T/$1$2.txt" 2>&1; }
for s in ${SUITES-aero tyres power robust race eras engine}; do one $s "" & done; wait
for i in ${SETUP-0 1 2}; do one setup $i & done; wait
n=0; for id in ${CARS-f4 f3 f2 f1 f1x fc fn gt proto classic touring rally v10 ev}; do one reference $id & n=$((n+1)); [ $((n%6)) = 0 ] && wait; done; wait
cat "$T"/*.txt > "$T/all"; { echo "# Test results"; echo; echo "Run $(date '+%Y-%m-%d %H:%M'). $(grep -c '^PASS' "$T/all") passed, $(grep -vc '^PASS' "$T/all") failed."; echo; echo '| Result | Suite | Test | Measured | Expected |'; echo '|---|---|---|---|---|'; sed 's/^/| /; s/$/ |/' "$T/all"; } > tests/RESULTS.md
grep -v '^PASS' "$T/all"; grep -c '^PASS' "$T/all"; rm -r "$T"
