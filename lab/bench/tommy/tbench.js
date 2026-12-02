// tommy/tbench.js <lab dir> <base records.json> <out.json>: Tommy's lab (tommys-list lab/, with the bench patch to
// cutRows) at the Season 2 cuts, fed the bench's own games instead of its snapshot: the same feed matches David's model
// trains on (ranked or judged ranked, current names). In-game rank comes from main's rating snapshots at the cut
// (none before Nov 29, so no bonus at the Nov 28 cut) and titles only from events whose day is before the cut.
// Serves <lab dir>/.. on port 8094 itself. Needs Playwright.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http');
const [labDir, recFile, outFile] = process.argv.slice(2); const R = path.join(__dirname, '../../..');
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
const E = require(path.join(R, 'build/pipeline/earlier.js')).earlierSeasons(path.join(R, 'build')), cn = E.currentName;
const vm = require('vm'); const O = (() => { const module = { exports: {} }; vm.runInNewContext(fs.readFileSync(path.join(R, 'build/pipeline/ovr.js'), 'utf8'), { module, globalThis: {}, Math, Number, Date, Map, Set, Array, Object, String, JSON, isFinite }); return module.exports; })();
const feed = []; for (const d of ['build/feed-earlier', 'build/feed']) for (const f of fs.readdirSync(path.join(R, d)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) for (const m of rd(path.join(R, d, f))) feed.push({ ...m, d: (m.d || []).map((x) => [cn(x[0]), ...x.slice(1)]) });
const LIKELY = O.likelyRanked(feed);
const matches = feed.filter((m) => m.k === 'ranked' || LIKELY.has(m.id)).filter((m) => Array.isArray(m.s)).map((m) => ({ id: m.id, at: m.at, m: m.m, k: m.k, r: m.s[0], b: m.s[1],
  d: m.d.map((x) => [x[0], x[1], x[2], x[3], null, null, x[4] ?? null, x[5] ?? null, null, 0, 0, 0]) }));
const snap = rd(path.join(labDir, 'data.json')); snap.matches = matches; const body = JSON.stringify(snap);
const DAY = 864e5, T0 = Date.parse(rd(path.join(R, 'build/pipeline/last-full.json')).generatedAt);
const recs = rd(recFile).find((v) => v.name === 'base').recs; const cuts = [3, 2, 1, 0].map((k) => T0 - k * DAY);
const grnAt = (T) => { const f = path.join(__dirname, '../ratings', new Date(T).toISOString().slice(0, 10) + '.json'); if (!fs.existsSync(f)) return {};
  const j = rd(f), out = {}; ['1v1', '2v2', '3v3'].forEach((m, i) => { const rows = Object.entries(j.ratings).map(([n, r]) => [cn(n), r[i]]).filter(([, r]) => Number.isFinite(r)).sort((a, b) => b[1] - a[1]).slice(0, 100);
    const r1 = rows[0]?.[1], r100 = rows[rows.length - 1]?.[1]; out[m] = rows.map(([n, r]) => [n, r1 > r100 ? Math.max(0, Math.min(1, (r - r100) / (r1 - r100))) : 0]); }); return out; };
const variants = [{ name: 'tommy' }, { name: 'tommy-no-rank-bonus', o: { gr: 0 } }];
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/data.json')) { res.setHeader('content-type', 'application/json'); return res.end(body); }
  const f = path.join(labDir, '..', u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'application/octet-stream'); res.end(fs.readFileSync(f)); }).listen(8094);
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage(); pg.on('pageerror', (e) => console.error('ERR', e.message));
  await pg.goto('http://localhost:8094/lab/index.html'); await pg.waitForFunction(() => window.LAB_DEBUG, null, { timeout: 300000 });
  const allNames = await pg.evaluate(() => [...new Set(window.LAB_DEBUG.ALL.flatMap((g) => [...g.A, ...g.B]))]); const lower = new Map(allNames.map((n) => [n.toLowerCase(), n]));
  console.error('lab loaded,', allNames.length, 'drivers,', matches.length, 'matches');
  const out = [];
  for (const v of variants) { const res = { name: v.name, cuts: {} };
    for (const cut of cuts) { const t = Date.now();
      const names = [...new Set(recs.filter((g) => g.cut === cut).flatMap((g) => [...g.A, ...g.B].map((x) => x.n)))].map((n) => lower.get(n) || n);
      res.cuts[cut] = await pg.evaluate(([c, o, ns, ext]) => window.LAB_DEBUG.cutRows(c, o, ns, ext), [cut, v.o || {}, names, { grn: grnAt(cut), titlesBefore: cut - DAY }]);
      console.error(v.name, new Date(cut).toISOString(), ((Date.now() - t) / 1000).toFixed(0) + 's'); }
    out.push(res); }
  fs.writeFileSync(outFile, JSON.stringify(out)); await b.close(); server.close(); })();
