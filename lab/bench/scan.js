// scan.js: open the built site (served on :8093 from the repo root) and look for NaN, undefined, null and script errors
// on every view. Run through scan.sh.
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto('http://localhost:8093/', { waitUntil: 'networkidle' }); await pg.waitForTimeout(3000);
  const views = ['profile','rankings','leaders','records','tournaments','robots','predictor','compare','alliance','about','suggestions'];
  for (const v of views) {
    await pg.evaluate((v) => { const p = document.querySelector('[data-view-panel="' + v + '"]'); document.querySelectorAll('.fs-view').forEach((x) => x.hidden = x !== p); }, v);
    await pg.waitForTimeout(300);
    const bad = await pg.evaluate((v) => { const p = document.querySelector('[data-view-panel="' + v + '"]'); if (!p) return ['no panel']; const t = p.innerText; const out = [];
      for (const w of ['NaN', 'undefined', 'null', 'Infinity', '[object']) { let i = t.indexOf(w), c = 0; while (i >= 0 && c < 3) { out.push(w + ': …' + t.slice(Math.max(0, i - 50), i + 30).replace(/\n/g, ' | ') + '…'); i = t.indexOf(w, i + 1); c++; } }
      return out.concat(['len ' + t.length]); }, v);
    console.log(v, bad);
  }
  // Open profiles for a few drivers through FS
  const prof = await pg.evaluate(() => { const out = []; for (const n of ['Chromey1714', 'dani', '4414', 'beemi']) { try { FS.me = n; out.push(n + ' ok'); } catch (e) { out.push(n + ' ' + e.message); } } return out; });
  console.log(prof, 'errors', errs);
  await b.close(); })();
