// tommy/torecs.js <tbench out.json> <base records.json> <out.json>: Tommy's ratings at each Season 2 cut as bench
// records (the base's test games and driver inputs, skill = Tommy's value), so eval.js can score them on the same games.
// Variants: <name>-mode (Mode OVR of that game's mode) and <name>-overall (his Overall, the same for every mode).
// A driver Tommy doesn't rate gets skill null (eval.js counts it as 75). KMAX=3 in eval.js keeps the cuts Tommy has.
const fs = require('fs');
const [tFile, recFile, outFile] = process.argv.slice(2);
const T = JSON.parse(fs.readFileSync(tFile)), base = JSON.parse(fs.readFileSync(recFile)).find((v) => v.name === 'base');
const MODE = { 1: '1v1', 2: '2v2', 3: '3v3' }, out = [];
for (const v of T) for (const kind of ['mode', 'overall']) {
  const recs = [];
  for (const r of base.recs) { const c = v.cuts[r.cut]; if (!c) continue;
    const src = new Map((kind === 'mode' ? c.modes[MODE[r.mode]] : c.overall).map(([p, score]) => [String(p).toLowerCase(), score]));
    const f = (x) => ({ ...x, skill: src.has(x.n) && Number.isFinite(src.get(x.n)) ? src.get(x.n) : null });
    recs.push({ ...r, A: r.A.map(f), B: r.B.map(f) }); }
  // list check board: his Overall at the backtest cut (the newest cut), current names lower-cased
  const last = Math.max(...Object.keys(v.cuts).map(Number)), board = kind === 'overall' ? v.cuts[last].overall.filter(([, s]) => Number.isFinite(s)).map(([p, s]) => [String(p).toLowerCase(), s]).sort((a, b) => b[1] - a[1]) : undefined;
  out.push({ name: v.name + '-' + kind, recs, board }); }
fs.writeFileSync(outFile, JSON.stringify(out)); console.error(out.map((v) => v.name + ' ' + v.recs.length).join(', '));
