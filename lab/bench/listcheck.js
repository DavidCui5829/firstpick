// listcheck.js <records.json> [...]: the eye-test list check for every variant with a board (holdout.js output; run with
// LIST_ONLY=1 for the list alone). Pool: drivers with 100+ career games. For each variant: share of list pairs in list
// order, average places off (board place among the pool vs list place among list drivers in the pool), within 3, and
// both split halves (odd and even list places), so a setting tuned on one half can be checked on the other.
const fs = require('fs'), path = require('path');
const E = require(path.join(__dirname, '../../build/pipeline/earlier.js')).earlierSeasons(path.join(__dirname, '../../build'));
const L = require('./list.json'), cn = (n) => E.currentName(n).toLowerCase();
const pool = new Set(L.drivers.filter((d) => d.career >= 100).map((d) => cn(d.name)));
const list = L.list.map(cn).filter((n) => pool.has(n));
function check(board, names) { const place = new Map(board.filter(([n]) => pool.has(n)).map(([n], i) => [n, i + 1])); const val = new Map(board);
  const ns = names.filter((n) => place.has(n)); let c = 0, t = 0;
  for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) { t++; c += val.get(ns[i]) > val.get(ns[j]) ? 1 : val.get(ns[i]) === val.get(ns[j]) ? 0.5 : 0; }
  const off = ns.map((n) => Math.abs(place.get(n) - (list.indexOf(n) + 1)));
  return { n: ns.length, pairs: c / t, off: off.reduce((s, v) => s + v, 0) / off.length, within3: off.filter((v) => v <= 3).length, top27: [...place].filter(([, p]) => p <= 27).filter(([n]) => list.includes(n)).length }; }
// tourn30: Overall with tournaments at 30% (rankedWeight 0.70), from the Season 1 tournament OVRs (Season 2 has none yet)
const TOUR = new Map(JSON.parse(fs.readFileSync(path.join(__dirname, '../../build/seasons/1/tournament.json'), 'utf8').replace(/^\uFEFF/, '')).filter((t) => t.ovr != null).map((t) => [cn(t.player), t]));
const share = (w) => 0.3 * (Number.isFinite(w) ? w / (w + 8) : 1);
const withTour = (board) => board.map(([n, v]) => { const t = TOUR.get(n); return [n, t ? v * (1 - share(t.ovrWeight)) + t.ovr * share(t.ovrWeight) : v]; }).sort((a, b) => b[1] - a[1]);
const f = (r) => (100 * r.pairs).toFixed(1).padStart(5) + ' ' + r.off.toFixed(1).padStart(5) + ' ' + String(r.within3).padStart(3) + '/' + r.n;
console.log('variant'.padEnd(28), 'all: pairs  off  w3   | half A (odd)        | half B (even)       | top27');
const out = [];
for (const file of process.argv.slice(2)) for (const v of JSON.parse(fs.readFileSync(file))) { if (!v.board) continue; if (v.name.startsWith('tourn')) v.board = withTour(v.board);
  const all = check(v.board, list), a = check(v.board, list.filter((_, i) => i % 2 === 0)), b = check(v.board, list.filter((_, i) => i % 2 === 1));
  out.push({ name: v.name, all, a, b }); console.log(v.name.padEnd(28), f(all), '|', f(a), '|', f(b), '|', all.top27);
  if (v.board99 && v.name === 'base') { const all = check(v.board99, list), a = check(v.board99, list.filter((_, i) => i % 2 === 0)), b = check(v.board99, list.filter((_, i) => i % 2 === 1));
    out.push({ name: 'scale99', all, a, b }); console.log('scale99 (3rd best = 99)'.padEnd(28), f(all), '|', f(a), '|', f(b), '|', all.top27); } }
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out));
