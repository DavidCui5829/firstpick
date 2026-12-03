// appendix.js: every run as one markdown table, for merge-report.md.
//   node lab/bench/appendix.js --eval <eval.json ...> --list <listcheck OUT.json ...>
// eval.json is eval.js's OUT; the list files are listcheck.js's OUT. Rows follow the eval files' order. Each arm is matched
// to its list row by name (in-model arms) or by arm and picked setting (post-hoc arms, as listposthoc.js names them).
const fs = require('fs');
const args = process.argv.slice(2), files = { eval: [], list: [] }; let at = null;
for (const a of args) if (a === '--eval' || a === '--list') at = a.slice(2); else files[at].push(a);
const rows = files.eval.flatMap((f) => JSON.parse(fs.readFileSync(f)));
const lists = new Map(files.list.flatMap((f) => JSON.parse(fs.readFileSync(f))).map((r) => [r.name, r]));
const POST = { 'win rate bonus': 'winrate', 'top-30 results': 'top30', 'opponent/teammate reward': 'oppmate', 'games-played credit': 'gamesplayed',
  'results batch': 'results batch', 'rating: capped bonus': 'rating', 'tournament titles': 'titles' };
const listOf = (r) => { if (r.name.startsWith('in-model: ')) return lists.get(r.name.slice(10)); const p = POST[r.name]; return p ? lists.get(p + ' ' + r.pick) : null; };
const k = (v) => (v * 1000).toFixed(1), p1 = (v) => (100 * v).toFixed(1);
const seen = new Set(), out = ['| Arm | Pick (of the tune-day settings) | Check ×1000 [95%] | Right % (arm / base) | Backtest ×1000 (±2 SE) | 10 days ×1000 [95%] | Points per side | List all / A / B |', '|---|---|---|---|---|---|---|---|'];
for (const r of rows) { if (seen.has(r.name + r.pick)) continue; seen.add(r.name + r.pick); const L = listOf(r);
  out.push('| ' + [r.name.replace(/\|/g, '/') + (r.pass ? ' **PASS**' : ''), r.pick ? r.pick + ' (' + r.tune + ')' : '', r.ck ? k(r.ck.d) + ' [' + k(r.ck.lo) + ', ' + k(r.ck.hi) + ']' + (r.ck.oneDay ? ' (games)' : '') + ', n ' + r.ck.n : '',
    r.ck ? p1(r.ck.rA) + ' / ' + p1(r.ck.rB) : '', r.bt ? k(r.bt.d) + ' (±' + k(2 * r.bt.se) + ')' : '', r.all10 ? k(r.all10.d) + ' [' + k(r.all10.lo) + ', ' + k(r.all10.hi) + ']' : '',
    r.pps && r.pps.ci ? (r.pps.rmse - r.pps.base).toFixed(2) + ' [' + r.pps.ci[0].toFixed(2) + ', ' + r.pps.ci[1].toFixed(2) + ']' : '',
    L ? p1(L.all.pairs) + ' / ' + p1(L.a.pairs) + ' / ' + p1(L.b.pairs) : ''].join(' | ') + ' |'); }
console.log(out.join('\n'));
