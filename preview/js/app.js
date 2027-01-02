/* Copies and framing: the site runs only at its own address (FP_SITE, from build/hosting.json), on this computer for
   building and testing, or through Google Translate. A copy put up somewhere else, or a page that loads this script from
   another site, shows a note with a link to the real site instead of the rankings. So does the site inside another
   site's frame (browsers don't let a frame take over the tab on its own, so the note's link does it). */
(() => {
  let home = 'firstpickranking.vercel.app';
  try { home = new URL(window.FP_SITE).hostname || home; } catch (e) { /* keep the default */ }
  const h = location.hostname;
  const ok = !h || h === home || h === 'localhost' || h === '127.0.0.1' || /\.translate\.goog$/.test(h);
  let framed = false;
  try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (ok && !framed) return;
  window.FP_START = () => {};
  const url = 'https://' + home + '/';
  const box = document.createElement('div');
  box.setAttribute('style', 'max-width:520px;margin:18vh auto;padding:0 20px;font:16px/1.5 system-ui,sans-serif;color:#eae8e3');
  const t = document.createElement('h1'); t.textContent = ok ? 'Open First Pick in its own tab' : 'This is a copy of First Pick'; t.setAttribute('style', 'font-size:28px;margin:0 0 12px');
  const p = document.createElement('p'); p.textContent = 'First Pick only runs on its own site. The rankings there are live and kept up to date.';
  const a = document.createElement('a'); a.href = ok ? location.href : url; a.target = '_top'; a.rel = 'noopener'; a.textContent = 'Open ' + home; a.setAttribute('style', 'color:#f4ce23;font-weight:700');
  box.append(t, p, a);
  document.body.setAttribute('style', 'background:#0b0d11;margin:0');
  document.body.replaceChildren(box);
  throw new Error('First Pick runs only at ' + url);
})();
/* Visit counts: Vercel Web Analytics and GoatCounter (no cookies, no personal data), only on the real site; GoatCounter
   only when build/hosting.json has a site code. Each page load counts once (path / or /preview/); switching pages counts as an event, not a visit.
   The script is GoatCounter's fixed v5 with the hash they publish, so the browser refuses it if it ever changes.
   A newer version means a new file name and hash (goatcounter.com/help/countjs-versions). */
(() => {
  const code = window.FP_GOATCOUNTER;
  let home = 'firstpickranking.vercel.app';
  try { home = new URL(window.FP_SITE).hostname || home; } catch (e) { /* keep the default */ }
  if (location.hostname !== home) return;
  // Vercel Web Analytics (page views, visitors, countries, devices, referrers): the script is served by Vercel on this
  // site and counts nothing until Analytics is turned on in the Vercel project.
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  const va = document.createElement('script');
  va.defer = true; va.src = '/_vercel/insights/script.js';
  document.head.append(va);
  if (!code) return;
  const s = document.createElement('script');
  s.async = true; s.src = 'https://gc.zgo.at/count.v5.js'; s.crossOrigin = 'anonymous';
  s.integrity = 'sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ';
  s.dataset.goatcounter = 'https://' + code + '.goatcounter.com/count';
  document.head.append(s);
})();
if (!window.FS) {
  let saved = '';
  try { saved = localStorage.getItem('frsim-me') || ''; } catch (e) { saved = ''; }
  window.FS = { me: saved, sel: saved, tsel: saved, q: '', tq: '', mode: 'overall', pmode: 1, sort: {} };
}
const FS = window.FS;
// The user chip shows your initial from the first paint, before the data loads
{ const ini = document.getElementById('fs-me-i'); if (ini && FS.me) { ini.textContent = FS.me[0].toUpperCase(); ini.classList.add('on'); } }
// '1 title', '2 titles'
FS.plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
FS.ME_DRAWS = ['me-note', 'leaders', 'lede', 'ovrscale', 'hero-me', 'fun-stats', 'lb-overall', 'lb-1v1', 'lb-2v2', 'lb-3v3', 'detail', 't-you', 't-awards', 't-body', 't-detail', 'predict', 'compare', 'alliance', 'rb-sum', 'rb-body', 'rec-body'];
FS.setMe = (typed) => {
  const lc = (typed || '').trim().toLowerCase();
  const all = [...FS.rows('players').map((p) => p.player), ...FS.rows('tournament').map((t) => t.player), ...FS.rows('excluded').map((s) => s.player)];
  const hit = all.find((n) => n.toLowerCase() === lc);
  FS.me = hit || (typed || '').trim();
  FS.sel = FS.me; FS.tsel = FS.me;
  try { if (FS.me) localStorage.setItem('frsim-me', FS.me); else localStorage.removeItem('frsim-me'); } catch (e) { /* storage blocked */ }
  { const ini = document.getElementById('fs-me-i'); if (ini) { ini.textContent = FS.me ? FS.me[0].toUpperCase() : ''; ini.classList.toggle('on', !!FS.me); } }
  document.querySelectorAll('#fs-me').forEach((i) => { if (i.value !== FS.me) i.value = FS.me; });
  document.querySelectorAll('#pa1').forEach((i) => { i.value = FS.me; });
  document.querySelectorAll('#sg-name').forEach((i) => { if (!i.value) i.value = FS.me; });
  // Typing a name and then clicking "Show me" calls this twice (change, then click): the second time has nothing new to draw
  const same = FS.meDrawn === FS.me && FS.rows('players').length > 0;
  FS.meDrawn = FS.me;
  if (!same) for (const d of FS.ME_DRAWS) FS.drawIfSeen(d);
};
/* Redraw a section now if it is on screen; one on a hidden page waits until that page opens (FS.show). Redrawing every
   board, table and tool at once froze slower phones for a second or more each time you picked your name. */
FS.stale = new Set();
// A mode board behind another mode's tab counts as unseen too: it draws when its tab opens (FS.catchUp)
FS.seen = (d) => [...document.querySelectorAll('[data-draw="' + d + '"]')].some((e) => { const v = e.closest('[data-view-panel]'); return (!v || !v.hidden) && !e.closest('[data-lb][hidden]'); });
FS.catchUp = () => { for (const d of [...FS.stale]) if (FS.seen(d)) { FS.stale.delete(d); dash.draw(d); } };
FS.LBS = ['lb-overall', 'lb-1v1', 'lb-2v2', 'lb-3v3'];
FS.drawIfSeen = (d) => { if (FS.seen(d)) { FS.stale.delete(d); dash.draw(d); } else FS.stale.add(d); };
/* First load: draw the page you opened now, and the hidden pages one section at a time while the browser is idle.
   Drawing all of them up front built 41,000 elements and kept a phone busy for about a second before it could respond. */
window.FP_DEFER = (d) => { if (FS.seen(d)) return false; FS.stale.add(d); return true; };
FS.idle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 2000 }) : (fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 50);
window.FP_AFTER_START = () => {
  FS.liveMark(); FS.liveFetch();
  if (FS.linkedDriver) { FS.openLinked(FS.linkedDriver); FS.linkedDriver = null; }
  const step = (deadline) => {
    // One section per idle slot at least, more while there is idle time left
    do { const d = FS.stale.values().next().value; if (d === undefined) return; FS.stale.delete(d); dash.draw(d); } while (deadline.timeRemaining() > 12);
    FS.idle(step);
  };
  FS.idle(step);
};
{ // A section drawn any other way (a filter, a mode button) is up to date, so it leaves the waiting list
  const draw = dash.draw.bind(dash);
  dash.draw = (n, fn) => { if (typeof fn !== 'function') FS.stale.delete(n); return draw(n, fn); };
}
FS.show = (v) => {
  document.querySelectorAll('#fs-nav [data-view]').forEach((x) => {
    const views = (x.getAttribute('data-views') || x.getAttribute('data-view')).split(' ');
    x.setAttribute('aria-pressed', String(views.includes(v)));
  });
  FS.navEdge();
  document.querySelectorAll('[data-view-panel]').forEach((s) => { s.hidden = s.getAttribute('data-view-panel') !== v; });
  FS.closeMenus();
  dash.setLink(v);
  FS.catchUp();
  // Which pages get used (an event in GoatCounter, so it doesn't add to visits)
  if (FS.shownView !== v && window.goatcounter && window.goatcounter.count) {
    try { window.goatcounter.count({ path: 'page-' + v, title: v, event: true }); } catch (e) { /* counting never breaks the page */ }
  }
  FS.shownView = v;
};
/* Motion that answers a click: the page, section or board that opens fades up into place, and the highlight in the menu
   and the mode pills slides to the new choice. Off when the system asks for less motion. */
FS.calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
FS.enter = (el) => {
  if (!el || FS.calm() || !FS.ready) return;
  el.classList.remove('fp-enter'); void el.offsetWidth; el.classList.add('fp-enter');
};
document.addEventListener('animationend', (e) => { if (e.animationName === 'fp-enter') e.target.classList.remove('fp-enter'); });
FS.THUMBS = '#fs-nav, .fs .fs-seg:not(.big), .fp-lvtabs';
FS.thumb = (box) => {
  if (!box.offsetParent) return;
  let t = box.querySelector(':scope > .fp-thumb');
  if (!t) { t = document.createElement('span'); t.className = 'fp-thumb'; t.setAttribute('aria-hidden', 'true'); box.prepend(t); box.classList.add('fp-has-thumb'); }
  const on = [...box.querySelectorAll('[aria-pressed="true"]')].find((b) => b.closest('.fp-ddmenu') == null);
  if (!on || !on.offsetWidth) { t.style.opacity = '0'; return; }
  const a = on.getBoundingClientRect(), b = box.getBoundingClientRect();
  const x = a.left - b.left + box.scrollLeft - box.clientLeft, y = a.top - b.top + box.scrollTop - box.clientTop;
  // The first placement doesn't slide in from the left edge
  if (!t._placed) { t.style.transition = 'none'; requestAnimationFrame(() => requestAnimationFrame(() => { t.style.transition = ''; })); t._placed = true; }
  t.style.opacity = '1'; t.style.width = a.width + 'px'; t.style.height = a.height + 'px'; t.style.transform = 'translate(' + x + 'px,' + y + 'px)';
};
FS.thumbs = () => document.querySelectorAll(FS.THUMBS).forEach(FS.thumb);
{
  let queued = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; FS.thumbs(); }); };
  const panels = '[data-view-panel], [data-lb], [data-tsub-panel]';
  new MutationObserver((list) => {
    let move = false;
    for (const m of list) {
      if (m.attributeName === 'aria-pressed') move = true;
      // Other hidden switches (rows, notes) don't move a highlight, and measuring after each one cost a phone ~40 ms at load
      else if (m.attributeName === 'hidden' && m.target.matches(panels)) { move = true; if (!m.target.hidden) FS.enter(m.target); }
    }
    if (move) later();
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'hidden'] });
  addEventListener('resize', later, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(later);
  // Motion starts after the first paint, so opening the site doesn't animate every panel
  addEventListener('load', () => { later(); setTimeout(() => { FS.ready = true; }, 300); });
}
/* On a phone the menu is one row that slides sideways: keep the open section in view */
FS.navEdge = () => {
  const nav = document.getElementById('fs-nav'), on = nav && nav.querySelector('[aria-pressed="true"]');
  if (!on || nav.scrollWidth <= nav.clientWidth) return;
  const a = on.getBoundingClientRect(), b = nav.getBoundingClientRect();
  if (a.left < b.left + 8 || a.right > b.right - 8) nav.scrollLeft += a.left - b.left - 24;
};
/* Once the page scrolls, the floating header gets its dark backdrop */
{ let on = null; const tick = () => { const s = scrollY > 6; if (s !== on) { on = s; document.documentElement.classList.toggle('fp-scrolled', s); } }; addEventListener('scroll', tick, { passive: true }); tick(); }
/* Dropdown menus in the top bar */
FS.closeMenus = () => document.querySelectorAll('.fp-dd').forEach((d) => { d.classList.remove('open'); d.querySelectorAll('.fp-ddbtn').forEach((b) => b.setAttribute('aria-expanded', 'false')); });
/* "view" or "view:sub" (rankings mode or tournaments section) */
FS.go = (target) => {
  const [v, sub] = target.split(':');
  FS.show(v);
  if (v === 'rankings' && sub) document.querySelectorAll('#fs-modes button[data-mode="' + sub + '"]').forEach((b) => b.click());
  if (v === 'tournaments' && sub) FS.tshow(sub);
  window.scrollTo({ top: 0, behavior: 'smooth' });
};
FS.tshow = (sub) => {
  document.querySelectorAll('#fs-tsub button').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-tsub') === sub)));
  document.querySelectorAll('[data-tsub-panel]').forEach((s) => { s.hidden = s.getAttribute('data-tsub-panel') !== sub; });
};
/* Colored stat badge: one hue per band, so strong numbers stand out at a glance */
/* Part scores (scoring, defense, rating) can run past the 40-99 OVR scale for the very best or weakest; they show as 99+ or <40 */
FS.scoreText = (v) => (v == null ? '—' : v > 99 ? '99+' : v < 40 ? '<40' : String(v));
/* OVR levels in clean 5-point bands in the item-rarity order players know from games, so each step up is a new hue:
   grey under 75, green 75-79, blue 80-84, purple 85-89, orange 90-94, and FRSim's red only for the very top (95+,
   glowing). It skips yellow, which marks you.
   FS.TIER_TEXT is the same set for numbers written in the color (a touch lighter so it reads as text). */
FS.TIER_COLORS = [[95, '#f91418'], [90, '#ff8a00'], [85, '#9b4dff'], [80, '#2f7bff'], [75, '#22b45a'], [-1, '#6b7280']];
FS.TIER_TEXT = [[95, '#ff4a4e'], [90, '#ffa33a'], [85, '#c08bff'], [80, '#6aa8ff'], [75, '#4ade80'], [-1, '#8f96a0']];
FS.tierColor = (v) => v == null ? 'var(--ink-3)' : FS.TIER_COLORS.find(([min]) => v >= min)[1];
FS.tierText = (v) => v == null ? 'var(--ink-3)' : FS.TIER_TEXT.find(([min]) => v >= min)[1];
FS.heat = (v, isOvr) => {
  const s = document.createElement('span'); s.className = 'fp-heat';
  if (v == null) { s.textContent = '—'; s.classList.add('none'); return s; }
  s.textContent = isOvr ? FS.scoreText(v) : v;
  if (isOvr) s.classList.add(v >= 95 ? 'h6' : v >= 90 ? 'h5' : v >= 85 ? 'h4' : v >= 80 ? 'h3' : v >= 75 ? 'h2' : 'h1');
  else s.classList.add(v >= 85 ? 'h5' : v >= 70 ? 'h4' : v >= 55 ? 'h3' : v >= 40 ? 'h2' : 'h1');
  return s;
};
/* Week-over-week OVR change: green up, red down */
FS.delta = (v) => {
  const s = document.createElement('span'); s.className = 'fp-delta';
  if (v == null) { s.textContent = '—'; s.classList.add('none'); return s; }
  s.textContent = v > 0 ? '▲ ' + v : v < 0 ? '▼ ' + -v : '0';
  s.classList.add(v > 0 ? 'up' : v < 0 ? 'down' : 'flat');
  return s;
};
/* Tiny OVR trend line */
FS.spark = (hist) => {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 120 32'); svg.setAttribute('class', 'fp-spark'); svg.setAttribute('aria-hidden', 'true');
  if (!hist || hist.length < 2) return svg;
  const v = hist.map((h) => h[1]); const lo = Math.min(...v) - 1, hi = Math.max(...v) + 1;
  const pts = v.map((y, i) => [(i / (v.length - 1)) * 116 + 2, 30 - ((y - lo) / (hi - lo)) * 28]);
  const line = document.createElementNS(ns, 'polyline'); line.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
  const dot = document.createElementNS(ns, 'circle'); const last = pts[pts.length - 1]; dot.setAttribute('cx', last[0]); dot.setAttribute('cy', last[1]); dot.setAttribute('r', 2.6);
  svg.append(line, dot); return svg;
};
FS.trendText = (p) => (p.ovrDelta7 != null ? (p.ovrDelta7 > 0 ? '+' : '') + p.ovrDelta7 + ' in 7 days' : 'tracking since ' + d3.utcFormat('%b %-d')(new Date((FS.histDays[0] || new Date().toISOString().slice(0, 10)) + 'T00:00:00Z')));
FS.tierOf = (r) => { if (r == null) return null; for (const [name, min] of FS.rankSet().tiers) if (r >= min) return name; return 'low'; };
dash.draw('me-note', (el) => {
  const lc = (FS.me || '').toLowerCase();
  // The user chip shows your initial in a yellow square, like FRSim's header
  const ini = document.getElementById('fs-me-i'); if (ini) { ini.textContent = FS.me ? FS.me[0].toUpperCase() : ''; ini.classList.toggle('on', !!FS.me); }
  const inP = FS.rows('players').some((p) => p.player.toLowerCase() === lc), inT = FS.rows('tournament').some((t) => t.player.toLowerCase() === lc);
  el.textContent = !FS.me ? ''
    : FS.rows('excluded').some((s) => s.player.toLowerCase() === lc) ? 'Left out as a likely smurf.'
    : inP ? ''
    : inT ? 'Fewer than 100 ranked games so far. See Tournaments.'
    : 'No driver called "' + FS.me + '" with 100+ ranked games.';
});
FS.fmt = d3.format(',');
FS.MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
// Only drivers with this many ranked games in total (every season, 1v1 + 2v2 + 3v3 added together) are ranked
FS.MIN_GAMES = 100;
FS.rankText = (p) => (p.overallRank ? '#' + p.overallRank : 'not ranked');
// Why a driver has no overall rank: under 100 ranked games in total, or under 60 scored games (the games OVR is built from)
FS.shortText = (p) => (p.careerGames || 0) < FS.MIN_GAMES ? FS.fmt(p.careerGames || 0) + ' of ' + FS.MIN_GAMES + ' ranked games'
  : p.scoredGames != null && p.scoredGames < window.FP_OVR.OVERALL_MIN_GAMES ? FS.fmt(p.scoredGames) + ' of ' + window.FP_OVR.OVERALL_MIN_GAMES + ' scored games' : '';
FS.unrankedText = (p) => FS.shortText(p) ? 'Not ranked: ' + FS.shortText(p) : 'not ranked';
/* Display stretch (Dec 8, the owner: "stretch the scale so top numbers read higher"). Model 45 put ranked win strength on
   the same scale as the rest and the top drivers' OVRs fell 1.5-2.5. Every OVR the page shows is 75 + (OVR - 75) x
   OVR_STRETCH; the saved scores stay as computed. It runs after FS.prep has set every rank, and a straight stretch around
   75 keeps every gap ratio; the predictor's OVR scale and the Live OVR shift grow by the same factor, so predictions don't
   change. Anything worked out from these fields later (Ranked OVR in the why-box, Overall) stays a straight stretch, since
   each is a weighted average around 75. */
FS.OVR_STRETCH = (window.FP_OVR && window.FP_OVR.DISPLAY_STRETCH) || 1.15;   // shared with build/api.js
// Since Dec 13 the shown value bends toward 99.9 above 95 (OVR.displayOvr; the owner: no 99+). FS.linear undoes the bend
// for the predictors, whose OVR scale is fit for the straight stretch.
FS.stretch = (v) => (Number.isFinite(v) ? Math.round(10 * (window.FP_OVR && window.FP_OVR.displayOvr ? window.FP_OVR.displayOvr(v) : 75 + (v - 75) * FS.OVR_STRETCH)) / 10 : v);
FS.stretchLin = (v) => (Number.isFinite(v) ? Math.round(10 * (75 + (v - 75) * FS.OVR_STRETCH)) / 10 : v);
FS.linear = (d) => (window.FP_OVR && window.FP_OVR.displayLinear ? window.FP_OVR.displayLinear(d) : d);
FS.stretchGap = (v) => (Number.isFinite(v) ? Math.round(10 * v * FS.OVR_STRETCH) / 10 : v);
FS.stretchRows = (P, T) => {
  const LEVEL = ['skill', 'predSkill', 'startingOvr', 'action', 'pointsScore', 'inactiveScore', 'defenseScore', 'stopsScore', 'feedsScore', 'winOvr', 'ownSkill', 'oppExp'];
  const GAP = ['ageAdjustment', 'resultAdjustment', 'borrowAdjustment'];
  for (const p of P) {
    if (p.__stretched) continue;
    Object.defineProperty(p, '__stretched', { value: true });
    // The predictors read the straight-stretched values (predLin, overallLin), exactly as before the top bend
    for (const k of ['m1_', 'm2_', 'm3_']) { const pv = p[k + 'predSkill'] ?? p[k + 'skill']; if (Number.isFinite(pv)) p[k + 'predLin'] = FS.stretchLin(pv); for (const f of LEVEL) p[k + f] = FS.stretch(p[k + f]); for (const f of GAP) p[k + f] = FS.stretchGap(p[k + f]); }
    if (Number.isFinite(p.overall)) p.overallLin = FS.stretchLin(p.overall); if (Number.isFinite(p.rankedOverall)) p.rankedLin = FS.stretchLin(p.rankedOverall);
    for (const f of ['scoringOverall', 'rankedOverall', 'raw_rankedOverall', 'overall', 'raw_overall', 'tourneyScore']) p[f] = FS.stretch(p[f]);
  }
  for (const t of T) {
    if (t.__stretched) continue;
    Object.defineProperty(t, '__stretched', { value: true });
    for (const f of ['ovr', 'ovrPoints', 'ovrWins', 'eventScore', 'tournamentPower', 'overall']) t[f] = FS.stretch(t[f]);
  }
};
FS.raw =(id) => (dash.data(id).status === 'ok' ? dash.data(id).data : []);
FS.rows = (id) => { FS.prep(); return FS.raw(id); };
/* Prepare standings once. Earlier season views keep their archived scoring. */
FS.prep = () => {
  if (FS.prepped) return;
  const P = FS.raw('players'), T = FS.raw('tournament');
  if (!P.length || dash.data('tournament').status !== 'ok') return;
  FS.prepped = true;
  const OVR = window.FP_OVR;
  const modern = FS.modern = P.some((p) => p.wv === OVR.VERSION);
  const { stats: st, scale, adjust: adjustArchivedModes } = window.FP_ARCHIVED_SCORES;
  const clamp = (z) => Math.max(1, Math.min(99, Math.round(50 + 15 * z)));
  const lg = (x) => Math.sign(x) * Math.log1p(Math.abs(x));
  const MK = ['m1_', 'm2_', 'm3_'];
  const byName = {}; for (const p of P) byName[p.player] = p;
  /* Who gets a rank: 100+ ranked games in total, every season and mode added together (names merged after renames) */
  const CAREER = window.FP_CAREER || {};
  for (const p of P) {
    // Players under the boards (models 39-40) carry their games in hand and FRSim's lifetime total, every season and mode
    p.careerGames = Math.max(CAREER[p.player] || 0, p.gamesInHand || 0, p.lifetimeGames || 0, MK.reduce((s, k) => s + (p[k + 'games'] || 0), 0));
    p.rankable = p.careerGames >= FS.MIN_GAMES;
  }
  const rankableName = (n) => (byName[n] ? byName[n].rankable : (CAREER[n] || 0) >= FS.MIN_GAMES);
  /* Mode weights for the original archived rankings. */
  const MODE_W = FS.MODE_W = [0.25, 0.40, 0.35];
  /* Ranked OVR = the three mode OVRs mixed with those weights. A mode with few games is pulled toward
     an "unproven" value (a below-average top-100 driver), and a mode never played counts as unproven. Checked against
     tournament results: this predicted playoffs better than averaging only the modes someone plays. */
  const UNPROVEN_GAMES = 30;
  /* Early in a season most drivers have only played one or two modes. A mode with few games this season starts from
     the driver's OVR in that mode last season (pulled a quarter of the way toward "unproven", since it is older), and
     moves to this season's numbers as games are played (about 30). Drivers new this season start at "unproven". */
  if (!modern) adjustArchivedModes(P);
  const PREV = {};
  {
    const PP = modern ? [] : (window.FP_PREV_PLAYERS || []); adjustArchivedModes(PP);
    const fns = [0, 1, 2].map((i) => scale(PP.map((p) => p[MK[i] + 'skill'])));
    for (const p of PP) PREV[p.player] = MK.map((k, i) => fns[i](p[k + 'skill']));
  }
  const ranked = (rows) => {
    // rows: { name, raw: [s1, s2, s3], games: [g1, g2, g3] } -> { name: { modes: [o1, o2, o3], combined } }
    const fns = [0, 1, 2].map((i) => scale(rows.map((r) => r.raw[i])));
    const out = {}; const all = [];
    for (const r of rows) { const o = r.raw.map((x, i) => fns[i](x)); out[r.name] = { modes: o }; o.forEach((x) => { if (x != null) all.push(x); }); }
    all.sort((a, b) => a - b); const prior = all.length ? all[Math.floor(all.length * 0.25)] : 75;
    for (const r of rows) {
      const o = out[r.name].modes; const last = PREV[r.name] || [];
      if (!o.some((x) => x != null)) { out[r.name].combined = null; continue; }
      const est = [], src = [];
      out[r.name].combined = o.reduce((s, x, i) => {
        const start = last[i] != null ? 0.75 * last[i] + 0.25 * prior : prior;
        const g = Math.min(r.games[i] || 0, 100);
        const e = x != null ? (x * g + start * UNPROVEN_GAMES) / (g + UNPROVEN_GAMES) : start;
        est.push(e); src.push(x == null ? (last[i] != null ? 'last' : 'unproven') : g < UNPROVEN_GAMES ? (last[i] != null ? 'mixLast' : 'mixUnproven') : 'season');
        return s + e * MODE_W[i];
      }, 0);
      out[r.name].est = est; out[r.name].src = src;
    }
    FS.unproven = prior;
    return out;
  };
  const gamesOf = (p) => MK.map((k) => p[k + 'games'] || 0);
  if (modern) {
    for (const p of P) p.rankedOverall = p.raw_rankedOverall = OVR.rankedOverall(p);
  } else {
    const R = ranked(P.map((p) => ({ name: p.player, raw: MK.map((k) => p[k + 'skill']), games: gamesOf(p) })));
    const rankedFn = scale(Object.values(R).map((x) => x.combined));
    for (const p of P) {
      MK.forEach((k, i) => { if (p[k + 'skill'] != null) { p['raw_' + k + 'skill'] = p[k + 'skill']; p[k + 'skill'] = R[p.player].modes[i]; } });
      p.raw_rankedOverall = R[p.player].combined; p.rankedOverall = rankedFn(p.raw_rankedOverall);
      p.modeEst = R[p.player].est || null; p.modeSrc = R[p.player].src || null;
    }
  }
  // Mode ranks only among drivers who can be ranked
  OVR.rankPositions(P.filter((p) => p.rankable));
  for (const p of P) if (!p.rankable) for (const k of MK) p[k + 'rank'] = null;
  /* Tournaments: event score from points (log-scaled), and tournament power that also counts ranked skill */
  const [m1, s1] = st(T.map((t) => lg(t.points))), [m2, s2] = st(T.map((t) => lg(t.points / (t.events + 2))));
  const [m3, s3] = st(P.map((p) => p.rankedOverall));
  const sq = (x) => Math.sign(x) * Math.sqrt(Math.abs(x));
  const q1 = st(T.map((t) => sq(t.points))), q2 = st(T.map((t) => sq(t.points / (t.events + 2)))), qt = st(T.map((t) => Math.sqrt(t.titles || 0)));
  const raw = T.map((t) => {
    const p = byName[t.player]; t.overall = p ? p.rankedOverall : null;
    const z1 = (lg(t.points) - m1) / s1, z2 = (lg(t.points / (t.events + 2)) - m2) / s2, zc = t.overall != null ? (t.overall - m3) / s3 : -0.5;
    t.raw_eventScore = 0.7 * z1 + 0.3 * z2;
    return [zc];
  }).map(([zc], i) => {
    /* Tournament power: mostly what happened at tournaments. Points are square-rooted (not logged), so twice the points is a
       real gap; titles count on their own (each one adds, the 2nd and 3rd a bit less); ranked OVR counts only a little.
       Points 40%, points per event 25%, titles 20%, ranked OVR 15%. */
    const t = T[i];
    const y1 = (sq(t.points) - q1[0]) / q1[1], y2 = (sq(t.points / (t.events + 2)) - q2[0]) / q2[1], yt = (Math.sqrt(t.titles || 0) - qt[0]) / qt[1];
    return 0.4 * y1 + 0.25 * y2 + 0.2 * yt + 0.15 * zc;
  });
  const evFn = scale(T.map((t) => t.raw_eventScore)); T.forEach((t) => { t.eventScore = modern ? (t.ovr ?? null) : evFn(t.raw_eventScore); });
  const [m4, s4] = st(raw); const tpFn = scale(raw);
  T.forEach((t, i) => { t.raw_tournamentPower = (raw[i] - m4) / s4; t.tournamentPower = modern ? t.eventScore : tpFn(raw[i]); t.tournamentRank = null; });
  // The Tournament board needs TOURNAMENT_MIN_GAMES games weighted by age (ovrWeight), so a few old events don't rank high
  const tMin = modern ? (OVR.TOURNAMENT_MIN_GAMES ?? 8) : 0, tWeight = (t) => t.ovrWeight ?? t.ovrGames ?? 0;
  T.filter((t) => t.tournamentPower != null && rankableName(t.player) && tWeight(t) >= tMin).sort((a, b) => b.tournamentPower - a.tournamentPower || b.points - a.points || a.player.localeCompare(b.player))
    .forEach((t, i) => { t.tournamentRank = i + 1; });
  const tBy = new Map(T.map((t) => [t.player.toLowerCase(), t]));
  /* Earlier season snapshots retain their original tournament blend. */
  const blend = (rOvr, t) => { if (rOvr == null) return null; const wT = t ? 0.25 * Math.min(1, t.events / 3) : 0; return t && t.eventScore != null ? (1 - wT) * rOvr + wT * t.eventScore : rOvr; };
  for (const p of P) {
    const t = tBy.get(p.player.toLowerCase());
    p.tourneyScore = modern ? (t?.ovr ?? null) : (t?.eventScore ?? null);
    p.tourneyEvents = t?.events || 0;
    p.tourneyGames = modern ? (t?.ovrWeight ?? t?.ovrGames ?? null) : null;
    p.raw_overall = modern && p.rankedOverall != null ? OVR.overall(p.rankedOverall, p.tourneyScore, p.tourneyGames) : blend(p.rankedOverall, t);
  }
  const ovFn = scale(P.map((p) => p.raw_overall));
  for (const p of P) p.overall = modern ? p.raw_overall : ovFn(p.raw_overall);
  for (const p of P) p.overallRank = null;
  /* The overall board also needs OVERALL_MIN_GAMES scored games, the games OVR is built from (modern seasons only) */
  for (const p of P) p.scoredGames = modern ? OVR.scoredGames(p) : null;
  P.filter((p) => p.overall != null && p.rankable && (p.scoredGames == null || p.scoredGames >= OVR.OVERALL_MIN_GAMES)).sort((a, b) => b.raw_overall - a.raw_overall ||
    (modern ? b.rankedOverall - a.rankedOverall || a.player.localeCompare(b.player) : 0)).forEach((p, i) => { p.overallRank = i + 1; });
  FS.count = P.filter((p) => p.overallRank).length;
  // After every rank is set from the saved scale, so a stretch can't reorder drivers tied at one decimal
  if (modern) FS.stretchRows(P, T);
  FS.modeCount = Object.fromEntries(MK.map((k) => [k, P.filter((p) => p[k + 'rank']).length]));
  /* Total record across 1v1, 2v2 and 3v3; win % counts games with a result (draws as half a win) */
  for (const p of P) {
    p.tot_wins = MK.reduce((s, k) => s + (p[k + 'wins'] || 0), 0); p.tot_losses = MK.reduce((s, k) => s + (p[k + 'losses'] || 0), 0);
    p.tot_draws = MK.reduce((s, k) => s + (p[k + 'draws'] || 0), 0); p.tot_games = MK.reduce((s, k) => s + (p[k + 'games'] || 0), 0);
    // Players found under the boards have no earlier-season row, so their seasons add up to this season only. FRSim's
    // lifetime record from their profile covers every season, so it's used when it holds more games. Until the profile
    // has been read with it, the record from the games in hand (archive and feed, every season) stands in
    for (const [w, l, d] of [p.lifeWins != null ? ['lifeWins', 'lifeLosses', 'lifeDraws'] : ['handWins', 'handLosses', 'handDraws']]) {
      const n = (p[w] || 0) + (p[l] || 0) + (p[d] || 0);
      if (p[w] != null && n > p.tot_wins + p.tot_losses + p.tot_draws) {
        p.tot_wins = p[w]; p.tot_losses = p[l] || 0; p.tot_draws = p[d] || 0; p.tot_games = Math.max(p.tot_games, n);
      }
    }
    const dec = p.tot_wins + p.tot_losses + p.tot_draws; p.tot_winPct = dec ? Math.round(1000 * (p.tot_wins + 0.5 * p.tot_draws) / dec) / 10 : null;
    const bm = MK.filter((k) => p[k + 'rating'] != null && p[k + 'games']).sort((a, b) => p[b + 'rating'] - p[a + 'rating'])[0];
    p.bestRating = bm ? p[bm + 'rating'] : null; p.bestRatingBoard = bm ? p[bm + 'board'] : null; p.bestRatingSeason = bm ? p[bm + 'ratingSeason'] : null;
  }
  /* OVR history: rebuild each saved day's OVR the same way (that day's mode scores, today's games and tournaments). */
  const H = (window.FP_DATA && window.FP_DATA.history) || {};
  const days = Object.keys(H).sort();
  FS.histDays = days;
  for (const p of P) { p.ovrHist = []; p.modeHist = { m1_: [], m2_: [], m3_: [] }; }
  for (const d of days) {
    const snap = H[d] || {};
    if (modern) {
      for (const [n, row] of Object.entries(snap)) {
        const p = byName[(window.FP_ALIASES || {})[n] || n];
        // Tournament weight: index 12 in a day's saved snapshot (index 9 there is 1v1 games), 9 in the all-seasons view
        if (p && row[7] === OVR.VERSION && row[0] != null) p.ovrHist.push([d, FS.stretch(OVR.overall(row[0], row[8], row.length > 12 ? row[12] : row[9]))]);
        // Each mode's OVR that day (indexes 1-3), for the profile's OVR-over-time chart
        if (p && row[7] === OVR.VERSION) ['m1_', 'm2_', 'm3_'].forEach((k, i) => { if (row[i + 1] != null) p.modeHist[k].push([d, FS.stretch(row[i + 1])]); });
      }
      continue;
    }
    const rows = Object.entries(snap).filter(([n]) => byName[n]).map(([n, row]) => ({ name: n, raw: [row[1], row[2], row[3]], games: gamesOf(byName[n]) }));
    const Rd = ranked(rows); const rf = scale(Object.values(Rd).map((x) => x.combined));
    const bl = {}; for (const r of rows) bl[r.name] = blend(rf(Rd[r.name].combined), tBy.get(r.name.toLowerCase()));
    const of = scale(Object.values(bl));
    for (const r of rows) if (bl[r.name] != null) byName[r.name].ovrHist.push([d, of(bl[r.name])]);
  }
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  for (const p of P) {
    const h = p.ovrHist; if (!modern && h.length) h[h.length - 1][1] = p.overall;
    const base = h.find(([d]) => d >= weekAgo);
    p.ovrDelta7 = h.length > 1 && base && base !== h[h.length - 1] ? Math.round((p.overall - base[1]) * 10) / 10 : null;   // rounded: OVRs have one decimal
  }
  /* Places moved this week on the overall board: today's board ranked by each driver's Overall on the first saved day
     of the last 7 (the same day the OVR change counts from). A driver with no OVR that day is new. */
  // Only a day with rows at the current model counts (a model change once left the week-old day with none, and every
  // driver showed as new)
  const atModel = (d) => !modern || Object.values(H[d] || {}).some((r) => r && r[7] === OVR.VERSION);
  FS.weekBase = days.find((d) => d >= weekAgo && atModel(d)) || null;
  for (const p of P) p.rankDelta7 = null;
  if (FS.weekBase && FS.weekBase !== days[days.length - 1]) {
    const board = P.filter((p) => p.overallRank != null);
    const then = board.map((p) => [p, (p.ovrHist.find(([d]) => d === FS.weekBase) || [])[1]]).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1]);
    then.forEach(([p], i) => { p.rankDelta7 = i + 1 - p.overallRank; });
    for (const p of board) if (p.rankDelta7 == null) p.rankDelta7 = 'new';
  }
};
/* ▲3 / ▼2 / NEW next to a rank: places moved on the overall board this week (nothing when unchanged) */
FS.moveBadge = (p) => {
  const m = p && p.rankDelta7; if (m == null || m === 0) return null;
  const b = document.createElement('span'); b.className = 'fp-move ' + (m === 'new' ? 'new' : m > 0 ? 'up' : 'down');
  b.textContent = m === 'new' ? 'NEW' : (m > 0 ? '▲' : '▼') + Math.abs(m);
  b.title = m === 'new' ? 'New on the board this week' : (m > 0 ? 'Up ' : 'Down ') + Math.abs(m) + ' place' + (Math.abs(m) === 1 ? '' : 's') + ' this week';
  return b;
};
FS.meta = () => { if (window.FP_DATA && window.FP_DATA.meta) return window.FP_DATA.meta; const d = dash.data('meta'); return d.status === 'ok' && d.data && !Array.isArray(d.data) ? d.data : null; };
FS.mark = (tag, text, field, player, cls, src) => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  e.setAttribute('data-source', src || 'players');
  e.setAttribute('data-field', field);
  e.setAttribute('data-where', 'player=' + encodeURIComponent(player));
  return e;
};
FS.bar = (v, color) => {
  const b = document.createElement('div'); b.className = 'fs-bar';
  const i = document.createElement('i'); i.style.width = Math.max(0, Math.min(100, v || 0)) + '%'; i.style.background = color;
  b.append(i); return b;
};
FS.color = (p) => (p && p.player === FS.me ? 'var(--ei-gold)' : 'var(--ink-2)');
// A bar for another driver takes the color of its OVR level; yours stays yellow
FS.barColor = (p, v) => (p && p.player === FS.me ? 'var(--ei-gold)' : FS.tierColor(v));
FS.list = (el, items) => {
  el.replaceChildren();
  if (!items.length) { el.textContent = el.closest('#you') && !FS.me ? '—' : 'Nothing recorded.'; return; }
  for (const [a, b] of items) {
    const it = document.createElement('div'); it.className = 'it';
    const x = document.createElement('span'); x.textContent = a;
    const y = document.createElement('span'); y.textContent = b;
    it.append(x, y); el.append(it);
  }
};
/* Tabs: one panel shows at a time, so extra detail is a click away instead of always on screen. Built here for drawn
   cards; static ones in the markup use the same classes. The picked tab is kept per group (data-tabs) across redraws. */
FS.tabPick = {};
FS.tabs = (key, label, tabs) => {
  const root = document.createElement('div'); root.className = 'fp-tabs'; root.dataset.tabs = key;
  const bar = document.createElement('div'); bar.className = 'fs-seg'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', label);
  const want = tabs.some(([n]) => n === FS.tabPick[key]) ? FS.tabPick[key] : tabs[0][0];
  root.append(bar);
  for (const [name, panel] of tabs) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.tab = name; b.textContent = name; b.setAttribute('aria-pressed', String(name === want)); bar.append(b);
    panel.classList.add('fp-tabpanel'); panel.dataset.tab = name; panel.hidden = name !== want; root.append(panel);
  }
  return root;
};
FS.showTab = (root, name) => {
  FS.tabPick[root.dataset.tabs] = name;
  root.querySelectorAll(':scope > .fs-seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === name)));
  root.querySelectorAll(':scope > .fp-tabpanel').forEach((p) => { p.hidden = p.dataset.tab !== name; });
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('.fp-tabs > .fs-seg button[data-tab]');
  if (b) FS.showTab(b.closest('.fp-tabs'), b.dataset.tab);
});
/* A short list that shows its first few rows and opens to the rest on a click */
FS.moreList = (el, items, shown, more) => {
  FS.list(el, items);
  if (items.length <= shown) return;
  const rows = [...el.children].slice(shown);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-morebtn';
  const set = (open) => { rows.forEach((r) => { r.hidden = !open; }); b.setAttribute('aria-expanded', String(open)); b.textContent = open ? 'Show less' : more; };
  b.addEventListener('click', () => set(b.getAttribute('aria-expanded') !== 'true'));
  set(false); el.after(b);
};
FS.rec = (w, l) => (w + l ? w + '-' + l : '—');
FS.partners = (n) => FS.rows('teammates').filter((m) => m.player === n).sort((a, b) => a.pick - b.pick).map((m) => [m.teammate, m.wins + '-' + m.losses + ' · ' + m.winPct + '%']);
FS.rivals = (n) => FS.rows('rivals').filter((r) => r.player === n).map((r) => [r.kind + ': ' + r.opponent, r.wins + '-' + r.losses]);
FS.PARTS = [['cRating', 'Rating'], ['cWin', 'Win %'], ['cAdj', 'Team-adjusted'], ['cH2H', 'Head-to-head'], ['cMech', 'Scoring'], ['cForm', 'Form'], ['cMvp', 'MVP rate']];
// How much each part counts toward a mode's OVR (same weights as pipeline/score.js)
FS.PART_W = {
  m1_: { cRating: 0.04, cWin: 0.42, cAdj: 0, cH2H: 0.48, cMech: 0, cForm: 0.025, cMvp: 0.025 },
  team: { cRating: 0.04, cWin: 0.20, cAdj: 0.23, cH2H: 0.47, cMech: 0, cForm: 0.025, cMvp: 0.025 },
};
FS.partW = (k, f) => (k === 'm1_' ? FS.PART_W.m1_ : FS.PART_W.team)[f] || 0;
// Part bars use the recipe colors, the same as the How it works charts
FS.PART_COLOR = { Active: '#7aa2ff', Inactive: '#1bd4b7', Defense: '#1bd4b7', Feeding: '#1bd4b7', 'Win strength': '#b59cff' };
FS.parts = (p, k, color) => {
  const box = document.createElement('div'); box.className = 'fs-parts';
  if (p.wv === window.FP_OVR.VERSION) {
    const has = (f) => p[k + f] != null;
    if (p[k + 'skill'] != null && !has('pointsScore') && !has('stopsScore')) {
      const note = document.createElement('p'); note.className = 'fs-muted';
      note.textContent = 'From earlier seasons only. No games this season yet.';
      box.append(note);
      return box;
    }
    // The parts at their share of the mode OVR: active (scoring) and inactive (defense, which is points prevented, and
    // feeding, which is passing from FRSim's match feed), and in 2v2 and 3v3 win strength (15% since model 45), which
    // takes its share from the other two
    const w = p[k + 'shares'] || {}, ws = FS.modeRankingShares(p, k)[k + 'winOvr'] || 0, keep = 1 - ws;
    const head = document.createElement('div'); head.className = 'fs-part head'; head.setAttribute('aria-hidden', 'true');
    const mark = document.createElement('span'); mark.className = 'fp-avgmark'; const avg = document.createElement('small'); avg.textContent = 'avg 75'; mark.append(avg);
    head.append(document.createElement('span'), mark, document.createElement('span')); box.append(head);
    const parts = [
      ['Active', 'pointsScore', (w.points || 0) * keep],
      ['Inactive', 'inactiveScore', ((w.stops || 0) + (w.feeds || 0)) * keep]
    ];
    // Defense and feeding show under Inactive only when they add something: while feeding counts (it doesn't since model
    // 37; fuel fed is with the stats then), or when 1v1's elite bonus makes Inactive differ from defense
    if (w.feeds) parts.push(['Defense', 'defenseScore', (w.stops || 0) * keep, true], ['Feeding', 'feedsScore', w.feeds * keep, true]);
    else if (has('defenseScore') && has('inactiveScore') && FS.scoreText(p[k + 'defenseScore']) !== FS.scoreText(p[k + 'inactiveScore'])) parts.push(['Defense', 'defenseScore', (w.stops || 0) * keep, true, ' before the 95+ bonus']);
    if (ws) parts.push(['Win strength', 'winOvr', ws]);
    for (const [label, field, share, sub, say] of parts) {
      const value = share ? p[k + field] : null;
      const r = document.createElement('div'); r.className = 'fs-part' + (sub ? ' sub' : '') + (value == null ? ' off' : '');
      const a = document.createElement('span'); a.textContent = label;
      const note = document.createElement('small'); note.className = 'fs-part-w';
      note.textContent = say || (share ? ' ' + Math.round(share * 100) + '%' : ' no data');
      a.append(note);
      r.append(a, FS.avgBar(value, FS.PART_COLOR[label] || color), FS.mark('span', FS.scoreText(value), k + field, p.player, 'pv'));
      box.append(r);
    }
    return box;
  }
  for (const [f, label] of FS.PARTS) {
    const v = p[k + f], w = FS.partW(k, f);
    const r = document.createElement('div'); r.className = 'fs-part' + (w ? '' : ' off');
    r.title = w ? 'Counts ' + Math.round(w * 1000) / 10 + '% of this mode\'s OVR' : 'Shown for interest only: doesn\'t count toward OVR';
    const a = document.createElement('span'); a.textContent = label;
    const pct = document.createElement('small'); pct.className = 'fs-part-w'; pct.textContent = w ? ' ' + (Math.round(w * 1000) / 10) + '%' : ' not counted'; a.append(pct);
    const n = FS.mark('span', v == null ? '—' : String(v), k + f, p.player, 'pv');
    r.append(a, FS.bar(v, v == null ? 'transparent' : (v >= 60 ? 'var(--color-ok)' : v < 40 ? 'var(--color-bad)' : color)), n);
    box.append(r);
  }
  return box;
};
FS.sw = (p, k) => {
  if (p.wv === window.FP_OVR.VERSION) return '';
  const vals = FS.PARTS.filter(([f]) => FS.partW(k, f) >= 0.1).map(([f, label]) => [label, p[k + f]]).filter(([, v]) => v != null);
  if (!vals.length) return '';
  const hi = vals.slice().sort((a, b) => b[1] - a[1])[0], lo = vals.slice().sort((a, b) => a[1] - b[1])[0];
  return 'Strongest: ' + hi[0].toLowerCase() + ' · Weakest: ' + lo[0].toLowerCase();
};
FS.sorted = (rows, draw, defField, defDir) => {
  const s = FS.sort[draw] || { f: defField, dir: defDir || 'asc' };
  const m = s.dir === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const x = a[s.f], y = b[s.f];
    const xn = x == null || x === '', yn = y == null || y === '';
    if (xn && yn) return 0; if (xn) return 1; if (yn) return -1;
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * m;
    if (typeof x === 'boolean') return ((x ? 1 : 0) - (y ? 1 : 0)) * m;
    return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) * m;
  });
};
FS.modeCard = (p, m, k, color, cmp) => {
  const c = document.createElement('div'); c.className = 'fs-mode';
  const t = document.createElement('div'); t.className = 't';
  const b = document.createElement('b'); b.textContent = FS.MODE_NAMES[m] || m;
  const r = FS.medal(FS.mark('span', p[k + 'rank'] ? '#' + p[k + 'rank'] + ' of ' + FS.modeCount[k] : 'not ranked', k + 'rank', p.player, 'fs-muted'), p[k + 'rank']);
  t.append(b, r);
  const sk = document.createElement('div'); sk.className = 'sk';
  sk.append(FS.mark('span', p[k + 'skill'] == null ? '—' : String(p[k + 'skill']), k + 'skill', p.player));
  const fr = p[k + 'finalRank'];
  const tr = fr ? [fr, ((FS.rankSet().bands.find(([n]) => fr.startsWith(n)) || [, '#f4ce23'])[1])] : FS.rank(p[k + 'rating'], p[k + 'board'], p[k + 'ratingSeason']);
  if (tr) { const chip = document.createElement('span'); chip.className = 'fs-tier'; chip.textContent = tr[0] + (p[k + 'ratingSeason'] && String(p[k + 'ratingSeason']) !== String(window.FP_SEASONS?.current) ? ' (S' + p[k + 'ratingSeason'] + ')' : ''); chip.style.setProperty('--tc', tr[1]); sk.append(chip); }
  // In view: the record, rating and how much evidence there is. The rest sits behind "Details" in three groups: the
  // model's own numbers, other stats, and people
  const kv = () => { const d = document.createElement('dl'); d.className = 'fs-kv'; return d; };
  const dl = kv(), built = kv(), stats = kv(), people = kv();
  let into = dl;
  const row = (a, text) => { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = text; into.append(dt, dd); };
  // A rating from an earlier season says so, since rank names and rating scales change between seasons
  const ratingFrom = p[k + 'ratingSeason'] && String(p[k + 'ratingSeason']) !== String(window.FP_SEASONS?.current) ? ' · Season ' + p[k + 'ratingSeason'] : '';
  row('Record', p[k + 'wins'] + '-' + p[k + 'losses'] + (p[k + 'draws'] ? '-' + p[k + 'draws'] : '') + (p[k + 'winPct'] == null ? '' : ' · ' + p[k + 'winPct'] + '%'));
  row('Rating', p[k + 'rating'] == null ? '—' : FS.fmt(p[k + 'rating']) + (p[k + 'peak'] && p[k + 'peak'] !== p[k + 'rating'] ? ' (peak ' + FS.fmt(p[k + 'peak']) + ')' : '') + ratingFrom);
  row('Confidence', FS.conf(p[k + 'games']) + ' · ' + (p[k + 'games'] || 0) + ' games');
  if (cmp && cmp.player !== p.player && p[k + 'skill'] != null && cmp[k + 'skill'] != null) row('vs you', (p[k + 'skill'] >= cmp[k + 'skill'] ? '+' : '') + Math.round((p[k + 'skill'] - cmp[k + 'skill']) * 10) / 10 + ' OVR');
  into = stats;
  row('FRSim top 100', p[k + 'board'] ? '#' + p[k + 'board'] : '—');
  if (p[k + 'trend'] != null) row('Rating trend', (p[k + 'trend'] >= 25 ? 'Rising' : p[k + 'trend'] <= -25 ? 'Cooling' : 'Steady') + ' · ' + (p[k + 'trend'] > 0 ? '+' : '') + p[k + 'trend'] + ' in last 20 games');
  row('Best robot', FS.bestRobotOf(p, k) || '—');
  row('Head-to-head', FS.rec(p[k + 'h2hWins'], p[k + 'h2hLosses']) + (p[k + 'bestWin'] ? ' · best win ' + p[k + 'bestWin'] : ''));
  row('Win margin', p[k + 'avgMargin'] == null ? '—' : (p[k + 'avgMargin'] > 0 ? '+' : '') + p[k + 'avgMargin'] + '% of points');
  // Feeding is shown with the stats while it has no share of OVR (model 37)
  if (p.wv === window.FP_OVR.VERSION && p[k + 'feedsN'] > 0 && !p[k + 'shares']?.feeds) row('Fuel fed / game', p[k + 'feedsRaw'] + ' (' + p[k + 'feedsAvg'] + ', robot taken out) · ' + p[k + 'feedsN'] + (p[k + 'feedsN'] === 1 ? ' game' : ' games'));
  into = built;
  // The steps chart shows results, age and the other-modes lean; the rows stay as a fallback
  const wf = FS.waterfall(p, k, m, color);
  if (p.wv === window.FP_OVR.VERSION) {
    const delta = p[k + 'resultAdjustment'];
    const shares = (window.FP_DATA?.rankingSeasons || []).map((id) => [id, p[k + 'season' + id + 'Share']]).filter(([, s]) => s > 0);
    if (shares.length > 1) row('Seasons', shares.map(([id, s]) => 'Season ' + id + ' ' + Math.round(100 * s) + '%').join(' · '));
    if (!window.FP_DATA?.rankingSeasons) row('Starting OVR', p[k + 'startingOvr'] ?? '—');
    // Team modes: the driver's own share of their alliance's points, where the match feed lists each driver's points
    if (p[k + 'pointsAvg'] != null) row('Points / game', p[k + 'pointsAvg'] + ' · last ' + p[k + 'pointsAdjustedN'] + ' games' +
      (m !== '1v1' && p[k + 'pointsAdjustedN'] ? ' · ' + Math.round(100 * (p[k + 'pointsSplitN'] || 0) / p[k + 'pointsAdjustedN']) + '% with your own points' : ''));
    if (p[k + 'pointsAdjustedAvg'] != null) {
      row('Average driver, same robot', p[k + 'robotBaseline'] ?? '—');
      row('Scoring, robot taken out', p[k + 'pointsAdjustedAvg']);
    }
    // Relative to an average defender: positive means opponents score less than they usually do
    if (p[k + 'stopsN'] > 0) row('Points stopped / game', (p[k + 'stopsAvg'] > 0 ? '+' : '') + p[k + 'stopsAvg'] + ' · last ' + p[k + 'stopsN'] + ' games');
    if (p[k + 'feedsN'] > 0 && p[k + 'shares']?.feeds) row('Fuel fed / game', p[k + 'feedsRaw'] + ' (' + p[k + 'feedsAvg'] + ', robot taken out) · ' + p[k + 'feedsN'] + (p[k + 'feedsN'] === 1 ? ' game' : ' games'));
    if (!wf) row('Results', delta == null ? '—' : (delta > 0 ? '+' : '') + delta + ' OVR · last ' + p[k + 'resultGames'] + ' games');
    // 2v2 and 3v3 (off in model 37, back since 38): who wins, adjusted for opponents and teammates
    if (p[k + 'winOvr'] != null && !wf) row('Win strength', p[k + 'winOvr']);
    // Older games count against the mode: 0.5 OVR per day their average age is past the mode's usual age, up to 30 days
    if (p[k + 'ageAdjustment'] != null && !wf) {
      const m = FS.meta() || {}, now = Date.parse(m.lightAt || m.fullAt || '') || Date.now();
      const days = p[k + 'gamesAt'] ? Math.round((now - p[k + 'gamesAt']) / 864e5) : null;
      row('Age', (p[k + 'ageAdjustment'] > 0 ? '+' : '') + p[k + 'ageAdjustment'] + ' OVR' + (days == null ? '' : ' · games ' + days + (days === 1 ? ' day' : ' days') + ' old on average'));
    }
    // Predictions lean this mode part of the way toward the driver's level in the modes they play (predSkill); the
    // Mode OVR shown is the mode alone (model 48)
    if (p[k + 'predSkill'] != null && p[k + 'borrowAdjustment'] != null && !wf) {
      row('In predictions', p[k + 'predSkill'] + ' · ' + (p[k + 'borrowAdjustment'] > 0 ? '+' : '') + p[k + 'borrowAdjustment'] + ' toward your level across modes (' + window.FP_OVR.playedLevel(p, k) + ')');
    }
  } else if (m !== '1v1') row('Carried check', p[k + 'carry'] ? '−' + p[k + 'carry'] + ' (wins came with strong partners)' : 'No penalty');
  into = people;
  if (m !== '1v1') row('Best with', p[k + 'bestWith'] ? p[k + 'bestWith'] + ' (' + p[k + 'bestWithRec'] + ')' : '—');
  row('Best against', p[k + 'bestVs'] ? p[k + 'bestVs'] + ' (' + p[k + 'bestVsRec'] + ')' : '—');
  row('Worst against', p[k + 'worstVs'] ? p[k + 'worstVs'] + ' (' + p[k + 'worstVsRec'] + ')' : '—');
  const sw = document.createElement('p'); sw.className = 'fs-muted'; sw.textContent = FS.sw(p, k);
  sk.firstChild.style.color = FS.tierText(p[k + 'skill']);
  c.append(t, sk, FS.avgBar(p[k + 'skill'], p.player === FS.me ? color : FS.tierColor(p[k + 'skill'])));
  if (sw.textContent) c.append(sw);
  c.append(FS.parts(p, k, color), dl);
  const more = document.createElement('details'); more.className = 'fp-built';
  const sum = document.createElement('summary'); sum.textContent = 'Details';
  more.append(sum);
  for (const [title, list, lead] of [['How this OVR is built', built, wf], ['Stats', stats], ['People', people]]) {
    if (!list.childElementCount && !lead) continue;
    const g = document.createElement('div'); g.className = 'fp-group';
    const h = document.createElement('h4'); h.textContent = title;
    g.append(h);
    if (lead) g.append(lead);
    if (list.childElementCount) g.append(list);
    more.append(g);
  }
  c.append(more);
  return c;
};
/* ===== Pictures that explain =====
   OVR bars run on the OVR scale (40 to 99) with a tick at 75, so a bar shows above or below average at a glance. The
   waterfall shows how a mode OVR is built: from the average driver (75), each step moves it up (green) or down (red). */
FS.scaleW = (v) => v == null ? null : Math.max(0, Math.min(100, (v - 40) * 100 / 59));
FS.avgBar = (v, color) => { const b = FS.bar(FS.scaleW(v), color); b.classList.add('fp-avgbar'); return b; };
FS.signed = (d) => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(Math.round(d * 10) / 10).toFixed(1);
// The steps add up exactly to the mode OVR: each part's share of the starting OVR, the result adjustment, win strength
// (when the mode mixes it in, what that moved; otherwise only the 40-99 bound can leave a gap here), game age and the
// lean toward the driver's other modes
FS.buildSteps = (p, k, m) => {
  const shown = p[k + 'skill'], L = FS.linear;
  // Worked out on the straight-stretched scale; the bend at the top of the scale is its own last step
  const start = L(p[k + 'startingOvr']), final = L(shown);
  if (p.wv !== window.FP_OVR.VERSION || start == null || final == null) return null;
  const w = p[k + 'shares'] || {};
  const scoring = p[k + 'pointsScore'] != null ? (w.points || 0) * (L(p[k + 'pointsScore']) - 75) : 0;
  const res = p[k + 'resultAdjustment'] || 0, age = p[k + 'ageAdjustment'] || 0;
  // Since model 48 the Mode OVR is the mode alone; older rows (skill leaned toward other modes) show that step
  const lean = p[k + 'predSkill'] === undefined ? p[k + 'borrowAdjustment'] || 0 : 0;
  const rest = (L(p[k + 'ownSkill']) ?? final - lean) - age - start - res;
  const steps = [['Active', scoring], ['Inactive', start - 75 - scoring], ['Results', res]];
  if (p[k + 'winOvr'] != null) steps.push(['Win strength', rest]); else if (Math.abs(rest) >= 0.3) steps.push(['Capped', rest]);
  steps.push(['Age', age], ['Other modes', lean], ['Top of scale', shown - final]);
  return { steps: steps.filter(([, d]) => Math.abs(d) >= 0.05), final: shown };
};
FS.waterfall = (p, k, m, color) => {
  const s = FS.buildSteps(p, k, m); if (!s) return null;
  let run = 75; const ends = [75, s.final];
  const rows = s.steps.map(([label, d]) => { const a = run; run += d; ends.push(run); return [label, a, run, d]; });
  const lo = Math.floor((Math.min(...ends) - 0.5) / 5) * 5, hi = Math.ceil((Math.max(...ends) + 0.5) / 5) * 5;
  const x = (v) => (v - lo) * 100 / (hi - lo);
  const box = document.createElement('div'); box.className = 'fp-wf'; box.style.setProperty('--avg', x(75) + '%');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'Average driver 75, ' + rows.map(([l, , , d]) => l + ' ' + FS.signed(d)).join(', ') + ', ' + m + ' OVR ' + FS.scoreText(s.final));
  const line = (label, a, b, text, cls) => {
    const r = document.createElement('div'); r.className = 'fp-wf-row ' + cls;
    const l = document.createElement('span'); l.className = 'fp-wf-l'; l.textContent = label;
    const t = document.createElement('span'); t.className = 'fp-wf-t';
    const i = document.createElement('i');
    if (cls === 'base') i.style.left = x(a) + '%';
    else { i.style.left = x(Math.min(a, b)) + '%'; i.style.width = Math.max(0.8, Math.abs(x(b) - x(a))) + '%'; }
    if (cls === 'total') i.style.background = color;
    t.append(i);
    const v = document.createElement('span'); v.className = 'fp-wf-v'; v.textContent = text;
    r.append(l, t, v); box.append(r);
  };
  line('Average driver', 75, 75, '75', 'base');
  for (const [label, a, b, d] of rows) line(label, a, b, FS.signed(d), d > 0 ? 'up' : 'down');
  line(m + ' OVR', 75, s.final, FS.scoreText(s.final), 'total');
  const ax = document.createElement('div'); ax.className = 'fp-wf-row axis'; ax.setAttribute('aria-hidden', 'true');
  const t = document.createElement('span'); t.className = 'fp-wf-t';
  for (let v = lo; v <= hi; v += (hi - lo > 30 ? 10 : 5)) { const n = document.createElement('small'); n.style.left = x(v) + '%'; n.textContent = v; t.append(n); }
  ax.append(document.createElement('span'), t, document.createElement('span'));
  box.append(ax);
  return box;
};
/* A recipe bar: what a number is made of, each part's width its share. The key sits under each part when there is
   room; on a narrow screen, or when a part is too thin for its name, it wraps as a legend with color swatches */
FS.mix = (parts) => {
  const d = document.createElement('div'); d.className = 'fp-mix' + (Math.min(...parts.map(([, s]) => s)) < 0.12 ? ' flow' : '');
  d.setAttribute('role', 'img'); d.setAttribute('aria-label', parts.map(([l, s]) => l + ' ' + Math.round(s * 100) + '%').join(', '));
  const bar = document.createElement('div'); bar.className = 'fp-mix-bar';
  const key = document.createElement('div'); key.className = 'fp-mix-key'; key.setAttribute('aria-hidden', 'true');
  for (const [label, share, tone, note] of parts) {
    const seg = document.createElement('i'); seg.className = 'fp-mix-' + tone; seg.style.setProperty('--s', share); bar.append(seg);
    const s = document.createElement('span'); s.className = 'fp-mix-' + tone; s.style.setProperty('--s', share);
    const b = document.createElement('b'); b.textContent = Math.round(share * 100) + '%';
    const t = document.createElement('small'); t.textContent = label;
    s.append(b, t);
    if (note) { const n = document.createElement('em'); n.textContent = note; s.append(n); }
    key.append(s);
  }
  d.append(bar, key);
  return d;
};
/* A row of labelled bars on a 0-100% scale with a dashed line at 50% (a coin flip) */
FS.pctBars = (rows) => {
  const box = document.createElement('div'); box.className = 'fp-pct';
  for (const [label, v, note, tone] of rows) {
    // A row with no value is a heading for the bars under it
    if (v == null) { const h = document.createElement('div'); h.className = 'fp-pct-h'; h.textContent = label; box.append(h); continue; }
    const r = document.createElement('div'); r.className = 'fp-pct-row' + (tone ? ' ' + tone : '');
    const l = document.createElement('span'); l.className = 'fp-pct-l'; l.textContent = label;
    if (note) { const n = document.createElement('small'); n.textContent = note; l.append(n); }
    const t = document.createElement('span'); t.className = 'fp-pct-t';
    const i = document.createElement('i'); i.style.width = Math.round(v * 100) + '%'; t.append(i);
    const val = document.createElement('b'); val.textContent = Math.round(v * 100) + '%';
    r.append(l, t, val); box.append(r);
  }
  const ax = document.createElement('div'); ax.className = 'fp-pct-row axis'; ax.setAttribute('aria-hidden', 'true');
  const t = document.createElement('span'); t.className = 'fp-pct-t';
  const c = document.createElement('small'); c.textContent = 'coin flip'; t.append(c);
  ax.append(document.createElement('span'), t, document.createElement('span'));
  box.append(ax);
  return box;
};
/* An SVG drawn in a 0-100 box that stretches to its container; labels sit in HTML on top so text stays readable */
FS.svgEl = (tag, attrs, parent) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [a, v] of Object.entries(attrs || {})) e.setAttribute(a, v);
  if (parent) parent.append(e);
  return e;
};
FS.plot = (cls, label) => {
  const box = document.createElement('div'); box.className = 'fp-plot ' + cls; box.setAttribute('role', 'img'); box.setAttribute('aria-label', label);
  const svg = FS.svgEl('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  box.append(svg);
  const tag = (text, x, y, c) => { const s = document.createElement('small'); s.className = c || ''; s.style.left = x + '%'; s.style.top = y + '%'; s.textContent = text; box.append(s); return s; };
  return { box, svg, tag };
};
/* The predictor's curve: blue's win chance (up) by blue's OVR lead (across), at this match's rating gap. The dot is
   this match. */
FS.predCurve = (el, dR, dK, size) => {
  el.replaceChildren();
  const span = size === 1 ? 20 : 12;
  const P = (g) => FS.predictP(dR, g, size);
  const { box, svg, tag } = FS.plot('fp-curve', 'Blue\'s win chance by OVR lead' + (dK == null ? '' : '. This match: ' + Math.round(P(dK) * 100) + '%'));
  const X = (g) => (g + span) * 50 / span, Y = (p) => 100 - p * 100;
  FS.svgEl('line', { x1: 0, x2: 100, y1: 50, y2: 50, class: 'mid' }, svg);
  FS.svgEl('line', { x1: 50, x2: 50, y1: 0, y2: 100, class: 'mid' }, svg);
  let d = '';
  for (let g = -span; g <= span + 1e-9; g += span / 40) d += (d ? 'L' : 'M') + X(g).toFixed(2) + ' ' + Y(P(g)).toFixed(2);
  FS.svgEl('path', { d, class: 'line' }, svg);
  tag('100%', 0, 0, 'y'); tag('50%', 0, 50, 'y'); tag('0%', 0, 100, 'y');
  tag('Red +' + span, 0, 100, 'x first'); tag('even', 50, 100, 'x'); tag('Blue +' + span, 100, 100, 'x last');
  if (dK != null) {
    const g = Math.max(-span, Math.min(span, dK));
    const dot = document.createElement('i'); dot.className = 'dot'; dot.style.left = X(g) + '%'; dot.style.top = Y(P(g)) + '%'; box.append(dot);
    tag('This match ' + Math.round(P(dK) * 100) + '%', X(g), Y(P(g)), 'val');
  }
  const cap = document.createElement('p'); cap.className = 'fp-cap'; cap.textContent = 'Blue\'s win chance by OVR lead';
  el.append(cap, box);
};
FS.big = (el, k, text, sub, field, player, src) => {
  const d = document.createElement('div'); d.className = 'fs-big';
  const a = document.createElement('span'); a.className = 'k'; a.textContent = k;
  const v = FS.mark('span', text, field, player, 'v', src);
  const s = document.createElement('span'); s.className = 's'; s.textContent = sub;
  d.append(a, v, s); el.append(d);
};
/* The driver's in-game FRSim rank, from current rating, using the game's bands (each 100 wide, Einstein III at 1,700+). */
/* Season 1: Wood, Polycarb, Aluminum, Titanium, Champion, Einstein. Season 2: Wood, Polycarb, Copper, Aluminum, Gold,
   Champion, and Einstein only for the top 5 in a mode at 1,800+. */
FS.seasonInfo = () => { const C = window.FP_SEASONS || {}; const sel = (window.FP_SEASON_SEL || {}).id || C.current; const id = sel === 'all' ? C.current : sel; return (C.seasons || []).find((s) => s.id === id) || { ranks: 's1' }; };
FS.RANK_SETS = {
  s1: { bands: [['Wood', '#b07a48'], ['Polycarb', '#7cc6e8'], ['Aluminum', '#9aa3ad'], ['Titanium', '#5b8db8'], ['Champion', '#8b5cf6'], ['Einstein', '#f4ce23']], tiers: [['Einstein', 1500], ['Champion', 1200], ['Titanium', 900]], low: 'Aluminum or lower' },
  s2: { bands: [['Wood', '#b07a48'], ['Polycarb', '#7cc6e8'], ['Copper', '#c8794a'], ['Aluminum', '#9aa3ad'], ['Gold', '#eab308'], ['Champion', '#8b5cf6']], einstein: 1800, tiers: [['Champion', 1500], ['Gold', 1200], ['Aluminum', 900]], low: 'Copper or lower' },
};
FS.rankSet = () => FS.RANK_SETS[FS.seasonInfo().ranks] || FS.RANK_SETS.s1;
FS.RANKS = FS.rankSet().bands;
FS.rank = (rating, board, seasonId) => {
  if (rating == null) return null;
  const sz = seasonId && ((window.FP_SEASONS || {}).seasons || []).find((s) => s.id === String(seasonId));
  const set = (sz && FS.RANK_SETS[sz.ranks]) || FS.rankSet();
  if (set.einstein && rating >= set.einstein && board && board <= 5) return ['Einstein', '#f4ce23'];
  const step = Math.max(0, Math.min(17, Math.floor(rating / 100)));
  const [name, color] = set.bands[Math.floor(step / 3)];
  return [name + ' ' + ['I', 'II', 'III'][step % 3], color];
};
FS.conf = (g) => (!g ? 'None' : g >= 150 ? 'High' : g >= 50 ? 'Medium' : 'Low');
// [section, icon, title, what it counts, value per driver, how a row reads ({ value, unit, note })]
FS.LEADERS = [
  ['win', 'zap', 'Longest win streak', 'Most wins in a row, any mode.', (p) => Math.max(p.m1_bestStreak || 0, p.m2_bestStreak || 0, p.m3_bestStreak || 0), (p, v) => ({ value: v, unit: 'in a row' })],
  ['win', 'swords', 'Head-to-head kings', '1v1 win rate against other top drivers, 10+ games.', (p) => ((p.m1_h2hWins || 0) + (p.m1_h2hLosses || 0) >= 10 ? Math.round(1000 * p.m1_h2hWins / (p.m1_h2hWins + p.m1_h2hLosses)) / 10 : null), (p, v) => ({ value: v + '%', unit: 'won', note: p.m1_h2hWins + '-' + p.m1_h2hLosses + ' against top drivers' })],
  ['win', 'up', 'Biggest margins', 'Biggest average winning margin in 1v1.', (p) => (p.m1_marginGames >= 8 ? p.m1_avgMargin : null), (p, v) => ({ value: '+' + v + '%', unit: 'of the points' })],
  ['rating', 'star', 'Highest peak rating', 'Highest rating ever, any mode.', (p) => Math.max(p.m1_peak || 0, p.m2_peak || 0, p.m3_peak || 0), (p, v) => ({ value: FS.fmt(v), unit: 'rating' })],
  // Only drivers ranked on all three mode boards (rankable, MODE_MIN_GAMES in each), so a mode from a few games doesn't qualify
  ['rating', 'shield', 'Best all-rounders', 'Strong in every mode: sorted by their weakest mode OVR.', (p) => (p.m1_rank != null && p.m2_rank != null && p.m3_rank != null ? Math.min(p.m1_skill, p.m2_skill, p.m3_skill) : null), (p, v) => ({ value: v, unit: 'weakest mode', note: '1v1 ' + p.m1_skill + ' · 2v2 ' + p.m2_skill + ' · 3v3 ' + p.m3_skill })],
  ['rating', 'flame', 'Hottest right now', '1v1 rating gained over the last 20 games.', (p) => p.m1_trend, (p, v) => ({ value: (v > 0 ? '+' : '') + v, unit: 'rating' })],
  ['team', 'clock', 'Most games', 'Ranked games across all modes.', (p) => (p.m1_games || 0) + (p.m2_games || 0) + (p.m3_games || 0), (p, v) => ({ value: FS.fmt(v), unit: 'games' })]
];
/* ===== Stat cards: one look for Fun stats, Leaders and Tournament standouts. A small grey icon, the title and a plain
   line on what it counts, then a ranked list: the #1 a little bigger with its unit, the rest just name and number.
   o.rows: [{ names, value, unit, note }]; o.open: { can(name), go(name) } makes names buttons; o.shown: rows before a
   "Show top N" button; o.notes 'all' shows every row's note (otherwise only the #1's). ===== */
FS.statWho = (names, open) => {
  const w = document.createElement('span'); w.className = 'who';
  names.forEach((n, i) => {
    if (i) w.append(Object.assign(document.createElement('i'), { textContent: ' + ' }));
    const can = open && open.can(n), a = document.createElement(can ? 'button' : 'span'); a.textContent = n;
    if (can) { a.type = 'button'; a.addEventListener('click', () => open.go(n)); }
    if (n === FS.me) a.className = 'me';
    w.append(a);
  });
  return w;
};
FS.statCard = (o) => {
  const c = document.createElement('article'); c.className = 'fp-stat'; if (o.id) c.id = o.id;
  const head = document.createElement('header'), tx = document.createElement('div');
  const h = document.createElement('h4'); h.textContent = o.title; tx.append(h);
  if (o.desc) { const d = document.createElement('p'); d.textContent = o.desc; tx.append(d); }
  if (o.icon) head.append(FS.funIcon(o.icon));
  head.append(tx); c.append(head);
  if (!o.rows.length) { const e = document.createElement('p'); e.className = 'fp-stat-none'; e.textContent = 'Nothing recorded yet.'; c.append(e); return c; }
  const ol = document.createElement('ol'); ol.className = 'fp-stat-list';
  o.rows.forEach((it, i) => {
    const li = document.createElement('li'); if (!i) li.className = 'first';
    const r = document.createElement('span'); r.className = 'r'; r.textContent = i + 1;
    const v = document.createElement('span'); v.className = 'v'; v.textContent = it.value;
    if (it.unit && !i) { const u = document.createElement('small'); u.textContent = it.unit; v.append(u); }
    li.append(r, FS.statWho(it.names, o.open), v);
    if (it.note && (!i || o.notes === 'all')) { const n = document.createElement('span'); n.className = 'note'; n.textContent = it.note; li.append(n); }
    ol.append(li);
  });
  c.append(ol);
  if (o.shown && o.rows.length > o.shown) {
    const rest = [...ol.children].slice(o.shown);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-morebtn';
    const set = (on) => { rest.forEach((x) => { x.hidden = !on; }); b.setAttribute('aria-expanded', String(on)); b.textContent = on ? 'Show less' : (o.more || 'Show top ' + o.rows.length); };
    b.addEventListener('click', () => set(b.getAttribute('aria-expanded') !== 'true')); set(false); c.append(b);
  }
  return c;
};
// A titled group of stat cards; it stays hidden until a card goes in
FS.statSection = (parent, title, note) => {
  const sec = document.createElement('section'); sec.className = 'fp-stat-sec'; sec.hidden = true;
  const h = document.createElement('h3'); h.className = 'fp-sech'; h.textContent = title;
  if (note) { const n = document.createElement('small'); n.textContent = note; h.append(n); }
  const grid = document.createElement('div'); grid.className = 'fp-stat-grid';
  sec.append(h, grid); parent.append(sec);
  return { sec, grid, add: (c) => { grid.append(c); sec.hidden = false; } };
};
FS.HIDE = new Set(['daysInactive', 'inactivityPenalty', 'eventScore', 'overall', 'points', 'finals', 'top4', 'qualWins', 'qualLosses', 'captainTitles', 'firstPickTitles', 'secondPickTitles', 'lowerBracketWins', 'lowerBracketTitles', 'avgOppStrength', 'bestQualRank', 'weight', 'game',
  ...['m1_', 'm2_', 'm3_'].flatMap((k) => [k + 'cRating', k + 'cWin', k + 'cMargin', k + 'cMech', k + 'cForm', k + 'cMvp', k + 'board', k + 'worstVs', k + 'bestVs'])]);
FS.colmark = (tb) => {
  const table = tb.closest('table'); if (!table) return;
  const hidden = [...table.querySelectorAll('thead tr:last-child th')].map((th) => th.classList.contains('x'));
  tb.querySelectorAll('tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (hidden[i]) td.classList.add('x'); }));
};
/* Rank #1, #2 and #3 in gold, silver and bronze, like FRSim's podium */
FS.medal = (e, rank) => { if (rank >= 1 && rank <= 3) e.classList.add('fp-medal', 'r' + rank); return e; };
FS.MODE_NAMES = { '1v1': '1v1 Duel', '2v2': '2v2 Doubles', '3v3': '3v3 Standard' };
/* The profile head, laid out like FRSim's title screen: the driver's name huge on the left, Overall OVR as the big
   number in the corner. Used for your own profile and for any driver you scout. */
FS.hero = (el, p, me) => {
  const l = document.createElement('div'); l.className = 'fp-hero-l';
  const sz = FS.seasonInfo(), sel = (window.FP_SEASON_SEL || {}).id;
  const kick = document.createElement('p'); kick.className = 'fp-kicker';
  kick.textContent = (me === null && p.player === FS.me ? 'You · ' : '') + (sel === 'all' ? 'All seasons' : sz.label || (sz.id ? 'Season ' + sz.id : 'This season')) + (p.region ? ' · ' + p.region : '');
  const nm = document.createElement('h2'); nm.className = 'fp-hero-name'; nm.textContent = p.player;
  const stats = document.createElement('div'); stats.className = 'fp-hero-stats';
  const tr = document.createElement('span'); tr.className = 'fp-trendchip'; tr.title = 'OVR change this week';
  const tt = document.createElement('small'); tt.textContent = p.ovrDelta7 != null ? 'this week' : FS.trendText(p);
  tr.append(FS.delta(p.ovrDelta7), FS.spark(p.ovrHist), tt);
  const rec = document.createElement('span'); rec.className = 'fp-hero-rec';
  rec.append(FS.mark('b', FS.recStr(p.tot_wins, p.tot_losses, p.tot_draws), 'tot_wins', p.player), ' ' + (p.tot_winPct != null ? p.tot_winPct + '% win' : 'no games'));
  const last = document.createElement('span'); last.className = 'fp-hero-last';
  last.append('Last played ', FS.mark('b', p.lastPlayed ? d3.utcFormat('%b %-d')(new Date(p.lastPlayed + 'T00:00:00Z')) : '—', 'lastPlayed', p.player));
  const cp = document.createElement('button'); cp.type = 'button'; cp.className = 'fp-copylink'; cp.textContent = 'Copy link';
  cp.title = 'Copy a link to ' + p.player + '\'s card';
  cp.addEventListener('click', () => FS.copy(FS.driverLink(p.player), cp));
  stats.append(tr, rec, last, cp, FS.cardBtn(p));
  l.append(kick, nm, stats);
  const r = document.createElement('div'); r.className = 'fp-hero-r';
  const big = FS.mark('span', p.overall == null ? '—' : String(p.overall), 'overall', p.player, 'fp-hero-ovr');
  const rk = document.createElement('p'); rk.className = 'fp-hero-rank';
  if (p.overallRank) rk.append('Overall ', FS.medal(FS.mark('b', '#' + p.overallRank, 'overallRank', p.player), p.overallRank), ' of ' + FS.count);
  else rk.append('Overall · ', FS.unrankedText ? FS.unrankedText(p) : FS.shortText(p) || 'not ranked');
  const mixed = p.tourneyScore != null && p.overall !== p.rankedOverall;
  const sub = document.createElement('p'); sub.className = 'fp-hero-sub';
  sub.textContent = (mixed ? 'ranked ' + p.rankedOverall + ' · tournaments ' + p.tourneyScore : 'from ranked games') +
    (me && me.player !== p.player && p.overall != null && me.overall != null ? ' · ' + (p.overall >= me.overall ? '+' : '') + Math.round((p.overall - me.overall) * 10) / 10 + ' vs you' : '');
  big.style.color = FS.tierText(p.overall);
  // A driver on the Overall board gets the mini map under the head (where they sit among everyone); others keep the bar
  if (p.overallRank != null) { r.append(big, rk, sub); el.append(l, r, FS.miniMap(p)); }
  else { r.append(big, rk, sub, FS.avgBar(p.overall, FS.barColor(p, p.overall))); el.append(l, r); }
};
/* Partners (blue edge, they're on your alliance), matchups (red edge, the other alliance) and robots, side by side */
FS.people3 = (p) => {
  const box = document.createElement('div'); box.className = 'fp-people3';
  for (const [title, cls, items] of [['Partners', 'blue', FS.partners(p.player)], ['Matchups', 'red', FS.rivals(p.player)]]) {
    const c = document.createElement('div'); c.className = 'fp-col ' + cls;
    const h = document.createElement('h3'); h.textContent = title;
    const l = document.createElement('div'); l.className = 'fs-list'; FS.list(l, items);
    c.append(h, l); box.append(c);
  }
  return box;
};
FS.nameBlock = (tagText, name) => {
  const h = document.createElement('div'); h.className = 'fs-head fs-name';
  const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = tagText;
  const nm = document.createElement('h2'); nm.textContent = name;
  h.append(tag, nm); return h;
};

dash.draw('lede', (el) => {
  const P = FS.rows('players');
  el.replaceChildren();
  if (!P.length) { el.textContent = '—'; return; }
  const top = P.find((p) => p.overallRank === 1);
  const me = P.find((p) => p.player === FS.me);
  el.append(FS.mark('b', top.player, 'player', top.player), ' rates best overall at ', FS.mark('span', String(top.overall), 'overall', top.player), '.');
  if (me) {
    const best = FS.MODES.filter(([, k]) => me[k + 'skill'] != null).sort((a, b) => me[b[1] + 'skill'] - me[a[1] + 'skill'])[0];
    if (me.overallRank) el.append(' You are #', FS.mark('span', String(me.overallRank), 'overallRank', me.player), ' of ' + FS.count + ' at ', FS.mark('span', String(me.overall), 'overall', me.player), ', strongest in ' + (best ? best[0] : '—') + '.');
    else el.append(' You are not ranked yet' + (FS.shortText(me) ? ' (' + FS.shortText(me) + ')' : '') + '.');
  }
});


/* A link straight to a driver's card: #driver/Name. Picking a driver puts it in the address bar, so it can be shared. */
FS.copy = (text, btn) => {
  const done = (ok) => { if (!btn) return; const was = btn.dataset.label || btn.textContent; btn.dataset.label = was; btn.textContent = ok ? 'Link copied' : 'Copy failed'; clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = was; }, 1600); };
  const fallback = () => { const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } t.remove(); done(ok); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => done(true), fallback); else fallback();
};
/* Driver card, drawn on a 1080x1350 canvas: the same picture on the page and in the download.
   The look follows the OVR band, in the site's rarity colors: 95+ red, 90-94 orange, 85-89 purple, 80-84 blue, 75-79 green, under 75 grey. */
(function () {
  const W = 1080, H = 1350;
  const BANDS = [
    [95, { main: '#f91418', hi: '#ff8a8c', glow: 'rgba(249,20,24,.6)', name: '95+' }],
    [90, { main: '#ff8a00', hi: '#ffc98a', glow: 'rgba(255,138,0,.5)', name: '90-94' }],
    [85, { main: '#9b4dff', hi: '#d9bdff', glow: 'rgba(155,77,255,.45)', name: '85-89' }],
    [80, { main: '#2f7bff', hi: '#b3cfff', glow: 'rgba(47,123,255,.38)', name: '80-84' }],
    [75, { main: '#22b45a', hi: '#a8efc2', glow: 'rgba(34,180,90,.32)', name: '75-79' }],
    [-1, { main: '#7d8590', hi: '#cfd3d8', glow: 'rgba(125,133,144,.16)', name: 'Under 75' }]
  ];
  // Whole numbers on the card are rounded down, like the chart's columns, so the number always matches its color band
  const band = (v) => BANDS.find(([m]) => (v ?? -1) >= m)[1];
  const MARK = new Path2D('M9 15H31V22.5H17.5V49H9Z'), ARROW = new Path2D('M17.5 28.5H24V24.5L31.5 32L24 39.5V35.5H17.5Z'),
    P = new Path2D('M34.5 15H46A10 10 0 0 1 46 35H43V49H34.5ZM43 22.5V27.5H45.5A2.5 2.5 0 0 0 45.5 22.5Z');
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  const font = (c, weight, size, stretch) => { c.font = weight + ' ' + size + 'px "Mona Sans", system-ui, sans-serif'; if ('fontStretch' in c) c.fontStretch = stretch || 'normal'; };
  // Shrink a line until it fits
  const fit = (c, text, weight, size, stretch, maxW) => { let s = size; font(c, weight, s, stretch); while (c.measureText(text).width > maxW && s > 20) { s -= 4; font(c, weight, s, stretch); } return s; };
  window.FPCard = { W, H, band, BANDS,
    draw(cv, d) {
      cv.width = W; cv.height = H; const c = cv.getContext('2d'); const b = band(d.ovr);
      c.clearRect(0, 0, W, H);
      // Card body
      c.save(); rr(c, 0, 0, W, H, 56); c.clip();
      c.fillStyle = '#0d0e12'; c.fillRect(0, 0, W, H);
      let g = c.createRadialGradient(W * .85, H * .08, 20, W * .85, H * .08, W * 1.05); g.addColorStop(0, b.glow); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      g = c.createRadialGradient(W * .05, H * 1, 10, W * .05, H, W * .9); g.addColorStop(0, b.glow.replace(/[\d.]+\)$/, (m) => (parseFloat(m) * .45) + ')')); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      // Fine lines, like a printed card
      c.strokeStyle = 'rgba(255,255,255,.035)'; c.lineWidth = 2;
      for (let x = -H; x < W; x += 34) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + H, 0); c.stroke(); }
      c.restore();
      // Border in the band color
      c.save(); rr(c, 9, 9, W - 18, H - 18, 50); c.lineWidth = 14;
      c.strokeStyle = b.main; c.stroke(); c.restore();
      const L = 84, R = W - 84;
      // Mark, top right
      c.save(); c.translate(R - 132, 78); c.scale(132 / 64, 132 / 64); rr(c, 0, 0, 64, 64, 14); c.fillStyle = '#0f0f0f'; c.fill();
      c.fillStyle = '#fff'; c.fill(MARK); c.fill(P, 'evenodd'); c.fillStyle = '#f91418'; c.fill(ARROW); c.restore();
      // Big OVR
      c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      font(c, 900, 330, 'condensed'); c.fillStyle = b.main;
      c.fillText(d.ovr == null ? '—' : String(Math.floor(d.ovr)), L - 8, 370);
      font(c, 800, 44, 'expanded'); c.fillStyle = '#eae8e3'; c.fillText('OVR', L, 436);
      font(c, 600, 40, 'normal'); c.fillStyle = 'rgba(234,232,227,.62)';
      c.fillText(d.rank ? 'Overall #' + d.rank + ' of ' + d.count : 'Not ranked yet', L + 150, 436);
      // Top % badge, right
      if (d.rank && d.count) {
        const pct = Math.max(1, Math.ceil(100 * d.rank / d.count)); const t = pct <= 50 ? 'TOP ' + pct + '%' : '#' + d.rank;
        font(c, 900, 44, 'expanded'); const tw = c.measureText(t).width + 56; rr(c, R - tw, 262, tw, 76, 38); c.fillStyle = b.main; c.fill();
        c.fillStyle = '#100a04'; c.textAlign = 'center'; c.fillText(t, R - tw / 2, 316); c.textAlign = 'left';
      }
      // Name
      const name = d.name.toUpperCase(); fit(c, name, 900, 132, 'expanded', R - L); c.fillStyle = '#ffffff'; c.fillText(name, L - 4, 640);
      font(c, 500, 40, 'normal'); c.fillStyle = 'rgba(234,232,227,.62)'; c.fillText([d.region, d.season].filter(Boolean).join('  ·  '), L, 706);
      // Divider
      g = c.createLinearGradient(L, 0, R, 0); g.addColorStop(0, b.main); g.addColorStop(1, 'rgba(255,255,255,.08)'); c.fillStyle = g; c.fillRect(L, 766, R - L, 4);
      // Three modes
      const colW = (R - L) / 3;
      d.modes.forEach((m, i) => {
        const x = L + i * colW; const mb = band(m.ovr);
        font(c, 800, 40, 'expanded'); c.fillStyle = 'rgba(234,232,227,.62)'; c.fillText(m.label, x, 850);
        font(c, 900, 170, 'condensed'); c.fillStyle = m.ovr == null ? 'rgba(234,232,227,.3)' : mb.main; c.fillText(m.ovr == null ? '—' : String(Math.floor(m.ovr)), x - 4, 1010);
        font(c, 600, 38, 'normal'); c.fillStyle = 'rgba(234,232,227,.55)'; c.fillText(m.rank ? '#' + m.rank : 'no rank', x, 1064);
      });
      // Bottom: record and this week
      c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(L, 1120, R - L, 2);
      font(c, 800, 46, 'normal'); c.fillStyle = '#eae8e3'; c.fillText(d.record || '', L, 1196);
      if (d.winPct != null) { const rw = c.measureText(d.record || '').width; font(c, 500, 40, 'normal'); c.fillStyle = 'rgba(234,232,227,.62)'; c.fillText('  ' + d.winPct + '% win', L + rw, 1196); }
      if (d.week != null && d.week !== 0) { font(c, 800, 44, 'normal'); c.textAlign = 'right'; c.fillStyle = d.week > 0 ? '#5fd37f' : d.week < 0 ? '#f14445' : '#a8a8a8'; c.fillText((d.week > 0 ? '▲ +' : d.week < 0 ? '▼ ' : '') + d.week + ' this week', R, 1196); c.textAlign = 'left'; }
      font(c, 600, 32, 'normal'); c.fillStyle = 'rgba(234,232,227,.42)'; c.fillText('firstpickranking.vercel.app', L, 1272);
      c.textAlign = 'right'; c.fillText('FRSim Rebuilt', R, 1272); c.textAlign = 'left';
    }
  };
})();

/* The driver card on the page and as a download. FPCard (above) draws it; this fills it from a driver's row. */
FS.cardData = (p) => {
  const sz = FS.seasonInfo(), sel = (window.FP_SEASON_SEL || {}).id;
  return { name: p.player, ovr: p.overall, rank: p.overallRank, count: FS.count, region: p.region,
    season: sel === 'all' ? 'All seasons' : sz.label || (sz.id ? 'Season ' + sz.id : ''),
    modes: [['1V1', 'm1_'], ['2V2', 'm2_'], ['3V3', 'm3_']].map(([label, k]) => ({ label, ovr: p[k + 'skill'], rank: p[k + 'rank'] })),
    record: FS.recStr(p.tot_wins, p.tot_losses, p.tot_draws), winPct: p.tot_winPct, week: p.ovrDelta7 };
};
// The card's lettering needs Mona Sans at full weight, narrow and wide, before it is drawn
FS.cardFonts = () => FS._cardFonts || (FS._cardFonts = document.fonts ? Promise.all(['900 condensed', '900 expanded', '800 expanded', '800', '600', '500'].map((f) => document.fonts.load(f + ' 100px "Mona Sans"'))).catch(() => null) : Promise.resolve());
/* Save the card as a picture. On a phone that can share files, the share sheet opens instead (straight to Discord). */
FS.saveCard = async (p, btn) => {
  await FS.cardFonts();
  const cv = document.createElement('canvas'); FPCard.draw(cv, FS.cardData(p));
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png')); if (!blob) return;
  const fname = 'first-pick-' + p.player.replace(/[^\w-]+/g, '_') + '.png';
  const file = typeof File === 'function' ? new File([blob], fname, { type: 'image/png' }) : null;
  if (file && FS.touch && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: p.player + ' on First Pick', url: FS.driverLink(p.player) }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  if (btn) { const was = btn.textContent; btn.textContent = 'Saved'; setTimeout(() => { btn.textContent = was; }, 1600); }
};
FS.cardBtn = (p, text = 'Download card') => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-copylink fp-cardbtn'; b.textContent = text; b.addEventListener('click', () => FS.saveCard(p, b)); return b; };
/* Open a shared driver link. A name nobody has goes into the Rankings search instead, so the board shows there is no match. */
FS.openLinked = (name) => {
  const p = FS.find(name);
  if (p) { FS.openInRankings(p.player); return; }
  FS.show('rankings');
  const q = document.getElementById('fs-search'); if (q) { q.value = name; q.dispatchEvent(new Event('input', { bubbles: true })); }
};
FS.driverLink = (name) => location.origin + location.pathname + location.search + '#driver/' + encodeURIComponent(name);
FS.linkTo = (name) => { if (name && document.querySelector('[data-view-panel="rankings"]')?.hidden === false) dash.setLink('driver/' + encodeURIComponent(name)); };
FS.pick = (name) => {
  FS.sel = name;
  FS.linkTo(name);
  dash.draw('detail');
  FS.LBS.forEach(FS.drawIfSeen);
  const s = document.getElementById('scout');
  if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

FS.rankingColumns = new Map();
FS.setupRankingColumns = () => {
  FS.prep();
  for (const section of document.querySelectorAll('[data-lb]')) {
    const mode = section.dataset.lb;
    const prefix = FS.MODES.find(([name]) => name === mode)?.[1];
    const rank = prefix ? prefix + 'rank' : 'overallRank';
    const columns = [[rank, '#', 'number'], ['player', 'Driver', 'driver']];
    // The overall board shows only what Overall is made of: Ranked and Tournament OVR while tournaments have a share
    // (rankedWeight under 1: 0.70 since model 37; it was 1 in models 26-36), and the three Mode OVRs Ranked is built from.
    // Scoring OVR is on each profile.
    const split = !FS.modern || window.FP_OVR.rankedWeight < 1;
    if (!prefix) columns.push(['overall', 'Overall OVR', 'skill'], ...(split ? [['rankedOverall', 'Ranked OVR', 'ovr'], ['tourneyScore', 'Tournament OVR', 'ovr']] : []),
      ...FS.MODES.map(([name, k]) => [k + 'skill', name, 'ovr']));
    else {
      columns.push([prefix + 'skill', FS.modern ? 'Mode OVR' : 'Archived OVR', 'skill']);
      if (FS.modern) {
        // Exactly what the Mode OVR is built from: active (scoring) and inactive (defense and feeding), each with its
        // weight for that driver, then the result adjustment (and win strength in 2v2 and 3v3: off in model 37, 25% in 38-44, 15% since model 45)
        columns.push([prefix + 'pointsScore', 'Active', 'ovr'], [prefix + 'inactiveScore', 'Inactive', 'ovr'],
          [prefix + 'resultAdjustment', 'Results', 'adjustment'], ...(window.FP_OVR.WIN_WEIGHT[mode] ? [[prefix + 'winOvr', 'Win strength', 'ovr']] : []),
          [prefix + 'ageAdjustment', 'Age', 'adjustment']);
      }
    }
    FS.rankingColumns.set(mode, columns);
    const header = section.querySelector('thead tr');
    for (const [field, label, kind] of columns) {
      const th = document.createElement('th'); th.scope = 'col'; th.dataset.field = field; th.textContent = label;
      if (kind !== 'driver' && kind !== 'skill') th.className = 'n';
      if (field === rank) th.setAttribute('aria-sort', 'ascending');
      header.append(th);
    }
  }
};

/* Each part's weight in a driver's Mode OVR (inactive is defense alone until feeding has data) */
FS.modeRankingShares = (p, k) => {
  const s = p[k + 'shares'];
  if (!FS.modern || !s) return {};
  // 2v2 and 3v3: win strength takes its share and the actions keep the rest
  const mode = FS.MODES.find(([, x]) => x === k)?.[0];
  const w = p[k + 'winOvr'] == null ? 0 : window.FP_OVR.WIN_WEIGHT?.[mode] || 0;
  return { [k + 'pointsScore']: s.points * (1 - w), [k + 'inactiveScore']: ((s.stops || 0) + (s.feeds || 0)) * (1 - w), ...(w ? { [k + 'winOvr']: w } : {}) };
};
FS.overallRankingShares = (p) => {
  if (!FS.modern) return {};
  const { tournamentShare, rankedModeWeights, modeCounts } = window.FP_OVR;
  // Mode weights lean a quarter toward the modes the driver plays (PLAY_MIX, model 52). A mode not played counts 30% of the way from 75 to the driver's other modes (one from few games
  // partly so, MODE_PULL; the shares shown stay the mode weights). Tournaments take tournamentShare (30% at most since
  // model 37, less with few tournament games).
  const t = p.tourneyScore == null ? 0 : tournamentShare(p.tourneyGames), weights = modeCounts(p) || [];
  return { rankedOverall: 1 - t, tourneyScore: t,
    ...Object.fromEntries(FS.MODES.map(([mode, k]) => [k + 'skill', weights.find((c) => c.k === k)?.weight ?? rankedModeWeights[mode]])) };
};

FS.lb = (tb, mode, draw) => {
  const D = dash.data('players');
  tb.replaceChildren();
  if (D.status !== 'ok') return;
  const columns = FS.rankingColumns.get(mode);
  const k = FS.MODES.find(([name]) => name === mode)?.[1];
  const rankKey = columns[0][0];
  const q = (FS.q || '').toLowerCase();
  const rating = (p) => k ? p[k + 'rating'] : Math.max(p.m1_rating || 0, p.m2_rating || 0, p.m3_rating || 0) || null;
  const games = (p) => k ? p[k + 'games'] || 0 : (p.m1_games || 0) + (p.m2_games || 0) + (p.m3_games || 0);
  // Drivers under 100 ranked games aren't ranked, so they're left out unless searched for by name
  // Mode boards also need MODE_MIN_GAMES games in that mode, the overall board OVERALL_MIN_GAMES scored games (no rank without them)
  const filtered = D.data.filter((p) => ((p.rankable && (k ? p[k + 'rank'] != null : p.overallRank != null || p.overall == null)) || (q && p.player.toLowerCase().includes(q)))
    && (!q || [p.player, p.m1_bestRobot, p.m2_bestRobot, p.m3_bestRobot, p.bestPartner].some((v) => v && String(v).toLowerCase().includes(q)))
    && (!FS.region || p.region === FS.region) && (!FS.tier || FS.tierOf(rating(p)) === FS.tier) && games(p) >= (FS.ming || 0));
  const rows = FS.sorted(filtered, draw, rankKey, 'asc');
  const me = FS.me ? D.data.find((p) => p.player === FS.me) : null;
  const row = (p) => {
    const tr = document.createElement('tr'); tr.dataset.key = encodeURIComponent(p.player);
    tr.classList.toggle('me', p.player === FS.me);
    tr.classList.toggle('sel', p.player === FS.sel);
    tr.classList.toggle('dim', p[rankKey] == null);
    const overallShares = k ? FS.modeRankingShares(p, k) : FS.overallRankingShares(p);
    for (const [field, , kind] of columns) {
      const cell = document.createElement('td');
      const value = p[field];
      if (kind === 'driver') {
        cell.textContent = value; cell.title = value;
        if (!k && me?.overallRank && p.overallRank && p.overallRank < me.overallRank) cell.append(' ', FS.whyLink(p.player));
      } else if (kind === 'skill') {
        const bar = document.createElement('span'); bar.className = 'fs-sk';
        bar.append(FS.heat(value, true), FS.avgBar(value, FS.barColor(p, value)));
        cell.append(bar);
      } else {
        cell.className = 'n';
        if (kind === 'number' && field === rankKey) FS.medal(cell, value);
        if (kind === 'ovr') cell.append(FS.heat(value, true));
        else cell.textContent = value == null ? '—' : kind === 'rating' ? FS.fmt(value) : kind === 'adjustment' && value > 0 ? '+' + value : value;
        if (!k && field === rankKey && value != null) { const mv = FS.moveBadge(p); if (mv) cell.prepend(mv); }
        const share = p[field + 'Share'] ?? overallShares[field];
        // On the overall board a mode with no score still counts in Ranked OVR: 30% of the way from 75 to the driver's
        // average in their other modes (MISSING_KEEP)
        const asAverage = value == null && !k && FS.modern && /^m[123]_skill$/.test(field) && p.rankedOverall != null;
        const counted = asAverage ? (window.FP_OVR.modeCounts(p) || []).find((c) => c.k === field.slice(0, 3))?.counted : null;
        const as = counted == null ? '75' : String(Math.round(counted * 10) / 10);
        // The weight sits in the tooltip; a mode with no score shows what it counts as
        if ((value != null || asAverage) && share > 0) {
          const pct = Math.round(share * 1000) / 10 + '%';
          cell.title = asAverage ? pct + ' weight. No score in this mode, so it counts as ' + as + ': 30% of the way from 75 to their average in the other modes.' : pct + ' weight';
          if (asAverage) { const weight = document.createElement('small'); weight.className = 'fs-ranking-weight'; weight.textContent = 'counts as ' + as; cell.append(weight); }
        }
      }
      tr.append(cell);
    }
    tr.addEventListener('click', () => FS.pick(p.player));
    return tr;
  };
  // A board has up to 650 rows. Drawing them all made every visit to Rankings lay out and paint about 12,000 elements
  // (0.2 s on a laptop, 0.8 s on a phone). The rows down to the open driver and you (100 at least) are drawn now, and 100
  // more each time the bottom of the board comes near the screen.
  const at = (n) => (n ? rows.findIndex((p) => p.player === n) : -1);
  let next = Math.min(rows.length, Math.max(100, at(FS.sel) + 30, at(FS.me) + 30));
  const put = (from, to) => { const f = document.createDocumentFragment(); for (let i = from; i < to; i++) f.append(row(rows[i])); tb.append(f); };
  if (tb._io) { tb._io.disconnect(); tb._io = null; }
  put(0, next);
  if (next >= rows.length || !window.IntersectionObserver) { if (next < rows.length) put(next, rows.length); return; }
  const end = document.createElement('tr'); end.className = 'fp-more'; end.setAttribute('aria-hidden', 'true');
  const cell = document.createElement('td'); cell.colSpan = columns.length; end.append(cell); tb.append(end);
  tb._io = new IntersectionObserver((seen) => {
    if (!seen.some((e) => e.isIntersecting)) return;
    const to = Math.min(rows.length, next + 100); end.remove(); put(next, to); next = to;
    if (next < rows.length) tb.append(end); else { tb._io.disconnect(); tb._io = null; }
  }, { root: FS.scrollBox(tb), rootMargin: '1200px 0px' });
  tb._io.observe(end);
};
dash.draw('lb-note', (el) => {
  const P = FS.rows('players');
  const out = P.filter((p) => !p.rankable).length;
  // What this board means (Overall: the most complete driver, every mode counting the same; a mode tab: that mode alone),
  // who is on it (How it works has the other game counts), and that a search finds everyone else
  const what = (FS.mode || 'overall') === 'overall'
    ? 'Overall ranks the most complete drivers: 1v1, 2v2 and 3v3 all count, and the modes a driver plays most count a bit more. For the best at one mode, pick its tab.'
    : 'The best at ' + FS.mode + ' alone. A ' + FS.mode + ' rank needs ' + window.FP_OVR.MODE_MIN_GAMES + ' ' + FS.mode + ' games.';
  el.textContent = P.length ? what + ' Drivers with ' + FS.MIN_GAMES + '+ ranked games.' + (out ? ' Search finds the ' + out + ' others.' : '') : '';
});
// The box a board scrolls in (its own when it has a height limit), so new rows come in before its bottom shows
FS.scrollBox = (el) => { const box = el.closest('.fs-scroll'); if (!box) return null; const cs = getComputedStyle(box); return /(auto|scroll)/.test(cs.overflowY) && cs.maxHeight !== 'none' ? box : null; };
dash.draw('lb-overall', (tb) => FS.lb(tb, 'overall', 'lb-overall'));
dash.draw('lb-1v1', (tb) => FS.lb(tb, '1v1', 'lb-1v1'));
dash.draw('lb-2v2', (tb) => FS.lb(tb, '2v2', 'lb-2v2'));
dash.draw('lb-3v3', (tb) => FS.lb(tb, '3v3', 'lb-3v3'));

/* OVR over time on a profile: one point per saved day (the same history as the weekly change), Overall or one mode.
   Colored bands behind the line mark the OVR tiers; hover or tap shows the day's value. */
FS.ovrChart = (p) => {
  const sec = document.createElement('section'); sec.className = 'fp-ovrchart';
  const top = document.createElement('div'); top.className = 'fp-ovrchart-top';
  const h = document.createElement('h3'); h.className = 'fp-subhead'; h.textContent = 'OVR over time'; top.append(h);
  const series = [['Overall', p.ovrHist || []], ...FS.MODES.map(([m, k]) => [m, (p.modeHist && p.modeHist[k]) || []])].filter(([, s]) => s.length);
  const seg = document.createElement('div'); seg.className = 'fs-seg'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'OVR to show');
  const box = document.createElement('div'); box.className = 'fp-ovrchart-box';
  const note = document.createElement('p'); note.className = 'fs-muted fp-ovrchart-note';
  sec.append(top, box, note);
  if (!series.length || series.every(([, s]) => s.length < 2)) {
    note.textContent = 'Not enough days yet. A point is added after each daily update.'; box.remove(); return sec;
  }
  let cur = series[0][0];
  const fmtDay = d3.utcFormat('%b %-d'), NS = 'http://www.w3.org/2000/svg';
  const el = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  const draw = () => {
    const data = (series.find(([n]) => n === cur) || series[0])[1].map(([d, v]) => ({ d: Date.parse(d + 'T12:00:00Z'), v }));
    box.replaceChildren();
    const W = Math.max(280, box.clientWidth || 640), H = W < 520 ? 200 : 240, m = { t: 14, r: 46, b: 26, l: 34 };
    const vals = data.map((q) => q.v), lo = Math.floor(Math.min(...vals) - 1.5), hi = Math.ceil(Math.max(...vals) + 1.5);
    const t0 = data[0].d, t1 = data[data.length - 1].d;
    const x = (t) => (t1 === t0 ? (m.l + W - m.r) / 2 : m.l + (t - t0) / (t1 - t0) * (W - m.l - m.r));
    const y = (v) => H - m.b - (v - lo) / (hi - lo) * (H - m.t - m.b);
    const last = data[data.length - 1], col = FS.tierText(last.v);
    const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img',
      'aria-label': cur + ' OVR from ' + data[0].v + ' to ' + last.v + ' over ' + data.length + ' days' });
    // Tier bands (95+, 90-94, ...) clipped to the chart's range
    FS.TIER_COLORS.forEach(([min, c], i) => {
      const top = i ? FS.TIER_COLORS[i - 1][0] : hi, a = Math.max(min < 0 ? lo : min, lo), b = Math.min(top, hi);
      if (b > a) svg.append(el('rect', { x: m.l, width: W - m.l - m.r, y: y(b), height: y(a) - y(b), fill: c, opacity: 0.07 }));
    });
    const step = Math.max(1, Math.ceil((hi - lo) / 5));
    for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) {
      svg.append(el('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), class: 'fp-oc-grid' }));
      const tx = el('text', { x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'fp-oc-axis' }); tx.textContent = t; svg.append(tx);
    }
    const every = Math.max(1, Math.ceil(data.length / (W < 520 ? 4 : 7)));
    data.forEach((q, i) => { if (i % every && i !== data.length - 1) return; const tx = el('text', { x: x(q.d), y: H - 6, 'text-anchor': 'middle', class: 'fp-oc-axis' }); tx.textContent = fmtDay(new Date(q.d)); svg.append(tx); });
    const pts = data.map((q) => x(q.d).toFixed(1) + ',' + y(q.v).toFixed(1));
    const grad = 'oc' + Math.random().toString(36).slice(2, 7), defs = el('defs', {}), lg = el('linearGradient', { id: grad, x1: 0, x2: 0, y1: 0, y2: 1 });
    lg.append(el('stop', { offset: 0, 'stop-color': col, 'stop-opacity': 0.28 }), el('stop', { offset: 1, 'stop-color': col, 'stop-opacity': 0 })); defs.append(lg); svg.append(defs);
    svg.append(el('path', { d: 'M' + x(t0) + ',' + (H - m.b) + 'L' + pts.join('L') + 'L' + x(t1) + ',' + (H - m.b) + 'Z', fill: 'url(#' + grad + ')' }));
    svg.append(el('polyline', { points: pts.join(' '), fill: 'none', stroke: col, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    data.forEach((q) => svg.append(el('circle', { cx: x(q.d), cy: y(q.v), r: q === last ? 4.5 : 2.6, fill: FS.tierText(q.v) })));
    const lt = el('text', { x: x(last.d) + 8, y: y(last.v) + 4, class: 'fp-oc-last', fill: col }); lt.textContent = last.v.toFixed(1); svg.append(lt);
    // Hover / tap: the nearest day's value
    const rule = el('line', { class: 'fp-oc-rule', y1: m.t, y2: H - m.b }); rule.style.display = 'none'; svg.append(rule);
    const hit = el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: 'transparent' }); svg.append(hit);
    box.append(svg);
    const tip = document.createElement('div'); tip.className = 'fp-oc-tip'; tip.hidden = true; box.append(tip);
    hit.addEventListener('pointermove', (ev) => {
      const r = svg.getBoundingClientRect(), mx = (ev.clientX - r.left) * W / r.width;
      const q = data.reduce((a, b) => (Math.abs(x(b.d) - mx) < Math.abs(x(a.d) - mx) ? b : a)), i = data.indexOf(q);
      rule.style.display = ''; rule.setAttribute('x1', x(q.d)); rule.setAttribute('x2', x(q.d));
      const dv = i ? Math.round((q.v - data[i - 1].v) * 10) / 10 : 0;
      tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: q.v.toFixed(1) }), ' ' + fmtDay(new Date(q.d)) + (dv ? ' · ' + (dv > 0 ? '+' : '') + dv : ''));
      tip.hidden = false; tip.style.left = Math.min(r.width - 130, Math.max(0, x(q.d) * r.width / W - 55)) + 'px'; tip.style.top = Math.max(0, y(q.v) * r.height / H - 42) + 'px';
    });
    hit.addEventListener('pointerleave', () => { rule.style.display = 'none'; tip.hidden = true; });
    const ch = Math.round((last.v - data[0].v) * 10) / 10;
    note.textContent = data.length + ' days · ' + (ch === 0 ? 'no change' : (ch > 0 ? '+' : '') + ch + ' since ' + fmtDay(new Date(t0))) + '. A point is added after each daily update.';
  };
  if (series.length > 1) {
    for (const [n] of series) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.setAttribute('aria-pressed', String(n === cur));
      b.addEventListener('click', () => { cur = n; seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.textContent === n))); draw(); });
      seg.append(b);
    }
    top.append(seg);
  }
  // Drawn once it has a width, and again when the width changes
  let w0 = 0;
  const ro = window.ResizeObserver ? new ResizeObserver(() => { const w = box.clientWidth; if (w && Math.abs(w - w0) > 4) { w0 = w; draw(); } }) : null;
  if (ro) ro.observe(box); else setTimeout(draw, 0);
  return sec;
};
dash.draw('detail', (el) => {
  const P = FS.rows('players');
  el.replaceChildren();
  const p = P.find((x) => x.player === FS.sel) || P.find((x) => x.overallRank === 1);
  if (!p) { el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  // A new driver fades in; a redraw of the same one (data refresh, mode switch) doesn't move
  if (el._shown && el._shown !== p.player) FS.enter(el);
  el._shown = p.player;
  const me = P.find((x) => x.player === FS.me);
  const head = document.createElement('div'); head.className = 'fp-hero';
  FS.hero(head, p, me || undefined);
  if (me && p.player !== me.player && p.overallRank && me.overallRank && p.overallRank < me.overallRank) { const w = document.createElement('p'); w.className = 'fp-whyline'; w.append(FS.whyLink(p.player, 'Why is ' + p.player + ' ahead of you?')); head.querySelector('.fp-hero-l').append(w); }
  const modes = document.createElement('div'); modes.className = 'fs-modes';
  for (const [m, k] of FS.MODES) modes.append(FS.modeCard(p, m, k, FS.color(p), me));
  const robotsWrap = document.createElement('div'); robotsWrap.className = 'fs-head';
  const rh = document.createElement('p'); rh.className = 'fs-muted'; rh.textContent = 'Best first, the same order as the Robots page.';
  const wrap = document.createElement('div'); wrap.className = 'fs-wrap';
  const tbl = document.createElement('table'); tbl.className = 'fs-mini';
  const thead = document.createElement('tr');
  for (const [txt, n] of [['Robot'], ['Robot OVR', 1], ['1v1', 1], ['2v2', 1], ['3v3', 1], ['1v1 record', 1], ['2v2 record', 1], ['3v3 record', 1], ['Personal best', 1], ['Picked', 1]]) { const th = document.createElement('th'); th.textContent = txt; if (n) th.className = 'n'; thead.append(th); }
  const th0 = document.createElement('thead'); th0.append(thead);
  const tb = document.createElement('tbody');
  // Same order and score as the Robots page, so the first robot here is the driver's best robot everywhere
  for (const r of FS.robotsOf(p)) {
    const tr = document.createElement('tr');
    const cell = (v, n) => { const c = document.createElement('td'); c.textContent = v == null ? '—' : v; if (n) c.className = 'n'; tr.append(c); };
    cell(r.robot); cell(r.ovr, 1); cell(r.ovr1, 1); cell(r.ovr2, 1); cell(r.ovr3, 1);
    cell(FS.rec(r.w1v1, r.l1v1), 1); cell(FS.rec(r.w2v2, r.l2v2), 1); cell(FS.rec(r.w3v3, r.l3v3), 1);
    cell(r.personalBest ? FS.fmt(r.personalBest) + (r.pbVsField ? ' (' + r.pbVsField + '% of field)' : '') : null, 1); cell(r.timesPlayed + 'x', 1);
    tb.append(tr);
  }
  tbl.append(th0, tb); wrap.append(tbl); robotsWrap.append(rh, wrap);
  // Highlights, then partners and matchups side by side, then every robot they drive
  const hl = document.createElement('div'); FS.quick(hl, p);
  const rt = document.createElement('h3'); rt.className = 'fp-subhead'; rt.textContent = 'Robots';
  robotsWrap.prepend(rt);
  const fun = FS.funPanel(p);
  el.append(head, modes, FS.ovrChart(p), hl, FS.people3(p), ...(fun ? [fun] : []), robotsWrap);
});

/* A small "This week ↓" cue at the bottom of the home hero: the cards sit below the fold on most screens. It fades once the
   page is scrolled and jumps to the cards when clicked. */
FS.scrollCue = (on) => {
  const b = document.getElementById('fp-scrollcue'); if (!b) return;
  b.hidden = !on;
  if (b._wired) return; b._wired = true;
  b.addEventListener('click', () => { const w = document.getElementById('fp-home-week'); if (w) w.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
  const fade = () => b.classList.toggle('gone', window.scrollY > 80);
  window.addEventListener('scroll', fade, { passive: true }); fade();
};
// Home, under everything: who climbed and who fell the most places on the overall board this week (FS.moveBadge's ▲ / ▼).
// Only the top 100 (the owner's call): drivers in it now or a week ago, since lower down a small OVR change moves hundreds of places
dash.draw('home-week', (el) => {
  el.replaceChildren(); FS.scrollCue(false);
  const P = FS.rows('players').filter((p) => typeof p.rankDelta7 === 'number' && p.rankDelta7 !== 0 && p.overallRank != null &&
    Math.min(p.overallRank, p.overallRank + p.rankDelta7) <= 100);
  if (!P.length) return;   // needs a week of saved days
  const known = new Set(FS.rows('players').map((p) => p.player)), open = { can: (n) => known.has(n), go: (n) => FS.openInRankings(n) };
  const S = FS.statSection(el, 'This week', 'Climbs, drops, upsets and close races at the top');
  const rows = (list) => list.map((p) => ({ names: [p.player], value: (p.rankDelta7 > 0 ? '▲' : '▼') + Math.abs(p.rankDelta7), unit: 'places', note: '#' + (p.overallRank + p.rankDelta7) + ' → #' + p.overallRank }));
  const up = P.filter((p) => p.rankDelta7 > 0).sort((a, b) => b.rankDelta7 - a.rankDelta7 || a.overallRank - b.overallRank).slice(0, 10);
  const down = P.filter((p) => p.rankDelta7 < 0).sort((a, b) => a.rankDelta7 - b.rankDelta7 || a.overallRank - b.overallRank).slice(0, 10);
  if (up.length) S.add(FS.statCard({ id: 'home-climbed', icon: 'up', title: 'Most places gained', desc: 'Biggest climbs in the top 100.', rows: rows(up), open, shown: 5, notes: 'all' }));
  if (down.length) S.add(FS.statCard({ id: 'home-fell', icon: 'down', title: 'Most places lost', desc: 'Biggest drops in the top 100.', rows: rows(down), open, shown: 5, notes: 'all' }));
  // Upsets of the week (from the last full update): the lower-OVR side beat a strong one; "1 in N" from the OVR gap
  const meta = FS.meta() || {};
  const ups = (Array.isArray(meta.upsets) ? meta.upsets : []).filter((u) => u.winners && u.losers);
  if (ups.length) S.add(FS.statCard({ id: 'home-upsets', icon: 'zap', title: 'Upsets of the week', desc: 'Underdogs who beat giants.',
    rows: ups.map((u) => ({ names: u.winners, value: '1 in ' + Math.max(2, Math.round(1 / u.chance)), unit: 'odds',
      note: 'beat ' + u.losers.join(' + ') + ' · OVR ' + u.winOvr + ' vs ' + u.loseOvr })), open, shown: 5, notes: 'all' }));
  // Neck and neck: the smallest Overall gaps between neighbours in the top 25, the next places to change hands
  const top = FS.rows('players').filter((p) => p.overallRank != null && p.overallRank <= 25 && p.overall != null).sort((a, b) => a.overallRank - b.overallRank);
  const close = top.slice(1).map((p, i) => [p, top[i], Math.round((top[i].overall - p.overall) * 10) / 10]).filter(([, , g]) => g >= 0).sort((a, b) => a[2] - b[2] || a[1].overallRank - b[1].overallRank).slice(0, 10);
  FS.scrollCue(true);
  if (close.length) S.add(FS.statCard({ id: 'home-close', icon: 'swords', title: 'Neck and neck', desc: 'Closest races in the top 25.',
    rows: close.map(([p, ahead, g]) => ({ names: [p.player], value: g < 0.1 ? '<0.1' : g.toFixed(1), unit: 'OVR behind', note: '#' + p.overallRank + ', chasing ' + ahead.player + ' for #' + ahead.overallRank })), open, shown: 5, notes: 'all' }));
});
dash.draw('leaders', (el) => {
  const P = FS.rows('players');
  el.replaceChildren();
  if (!P.length) { el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  // Three groups of cards; each card shows its top 3 and opens to the top 10
  const known = new Set(P.map((p) => p.player)), open = { can: (n) => known.has(n), go: (n) => FS.openInRankings(n) };
  const S = { win: FS.statSection(el, 'Winning'), rating: FS.statSection(el, 'Rating and form'), move: FS.statSection(el, 'This week'), team: FS.statSection(el, 'Games and teammates') };
  const card = (sec, icon, title, desc, rows, id) => S[sec].add(FS.statCard({ id: 'lead-' + id, icon, title, desc, rows, open, shown: 3, notes: 'all' }));
  const leader = ([sec, icon, title, desc, get, fmt], i) => {
    const top = P.map((p) => [p, get(p)]).filter(([, v]) => v != null && v !== 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
    card(sec, icon, title, desc, top.map(([p, v]) => Object.assign({ names: [p.player] }, fmt(p, v))), i);
  };
  FS.LEADERS.forEach(leader);
  const moved = P.filter((p) => p.ovrDelta7 != null && p.ovrDelta7 !== 0);
  const up = moved.filter((p) => p.ovrDelta7 > 0).sort((a, b) => b.ovrDelta7 - a.ovrDelta7).slice(0, 10);
  const down = moved.filter((p) => p.ovrDelta7 < 0).sort((a, b) => a.ovrDelta7 - b.ovrDelta7).slice(0, 10);
  const rowsMove = (list) => list.map((p) => ({ names: [p.player], value: (p.ovrDelta7 > 0 ? '+' : '−') + Math.abs(p.ovrDelta7), unit: 'OVR', note: 'now ' + p.overall }));
  // Movers need a week of daily updates; until then the cards stay off instead of showing an empty box
  if (up.length) card('move', 'up', 'Biggest risers', 'Most OVR gained in the last 7 days.', rowsMove(up), 'risers');
  if (down.length) card('move', 'down', 'Biggest fallers', 'Most OVR lost in the last 7 days.', rowsMove(down), 'fallers');
  const duos = FS.rows('teammates').filter((m) => m.games >= 30).sort((a, b) => b.winPct - a.winPct || b.games - a.games);
  const seen = new Set(); const best = [];
  for (const m of duos) { const key = [m.player, m.teammate].sort().join('|'); if (seen.has(key)) continue; seen.add(key); best.push(m); if (best.length === 10) break; }
  card('team', 'link', 'Best duos', 'Best win rate together, 30+ games.', best.map((m) => ({ names: [m.player, m.teammate], value: m.winPct + '%', unit: 'won', note: m.wins + '-' + m.losses + ' together' })), 'duos');
});

/* ===== Fun stats (Stats > Fun stats): just for fun, none of it feeds OVR. Cards come in titled sections and use the
   same stat card as Leaders (FS.statCard): a top 5 from everyone's numbers, the #1 a little bigger. Kept plain on
   purpose (the owner's call, Dec 3: "more readable, less flare"): no section colors, glows or bars. A driver's name opens
   them in Rankings; you show in yellow. ===== */
FS.funSum = (p, f) => (p['m1_' + f] || 0) + (p['m2_' + f] || 0) + (p['m3_' + f] || 0);
FS.funRec = (s) => { const m = /^(\d+)-(\d+)/.exec(s || ''); return m ? [+m[1], +m[2]] : null; };
FS.REGION_NAMES = { NA: 'North America', EU: 'Europe', AS: 'Asia', SA: 'South America', OCE: 'Oceania', OC: 'Oceania', AF: 'Africa', ME: 'Middle East' };
// Line icons (24 x 24, drawn with the text color)
FS.FUN_ICONS = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.7.8 2.7 2.6 3 5.2"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9.5 17h5"/>',
  equals: '<path d="M5 9h14M5 15h14"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  snow: '<path d="M12 2v20M4.2 6.5l15.6 11M19.8 6.5l-15.6 11M9 4l3 2.5L15 4M9 20l3-2.5 3 2.5"/>',
  cross: '<circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.8 2.5-5 .3 1.8 1 2.8 2.3 3.3C11.3 9 11 6 12 3z"/>',
  swords: '<path d="M4 4l9 9M4 4v4M4 4h4M20 4l-9 9M20 4v4M20 4h-4M9.5 14.5l-4 4M14.5 14.5l4 4M5 17l2 2M19 17l-2 2"/>',
  userplus: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M19 8v6M16 11h6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  robot: '<rect x="5" y="8" width="14" height="11" rx="2"/><path d="M12 4v4M9 16h6M9 12.5h.5M14.5 12.5h.5"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3z"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  ball: '<circle cx="12" cy="12" r="8"/><path d="M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16M4.5 9h15M4.5 15h15"/>',
  up: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  down: '<path d="M3 7l6 6 4-4 8 8"/><path d="M15 17h6v-6"/>',
  weight: '<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>',
  form: '<path d="M4 18V12M9 18V6M14 18v-8M19 18V9"/>'
};
FS.funIcon = (k) => { const s = document.createElement('span'); s.className = 'ic'; s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + FS.FUN_ICONS[k] + '</svg>'; return s; };
// Count a big number up from 0 the first time it shows (skipped when the system asks for less motion)
FS.countUp = (b, n, fmt) => {
  if (!(n > 0) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) { b.textContent = fmt(n); return; }
  const t0 = performance.now();
  const step = (now) => { const k = Math.min(1, (now - t0) / 900); b.textContent = fmt(Math.round(n * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(step); };
  b.textContent = fmt(0); requestAnimationFrame(step);
};
// Everyone added up, as four big numbers across the top of the page
dash.draw('fun-totals', (el) => {
  el.replaceChildren();
  const P = FS.rows('players'); if (!P.length) return;
  const hours = P.reduce((t, p) => t + (p.hoursPlayed || 0), 0);
  const robots = new Set(FS.rows('robots').map((r) => r.robot)).size, animate = FS.seen('fun-totals') && !FS.funCounted;
  if (animate) FS.funCounted = true;
  // Matches are counted once each (from the match feed at build time). Adding up every driver's own games would count a
  // 2v2 up to 4 times and a 3v3 up to 6 times.
  const M = window.FP_MATCHES, since = M && M.from ? new Date(M.from).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }) : null;
  const tiles = [[P.length, 'drivers tracked', 'users'], [Math.round(hours), 'hours played, all added up', 'clock']];
  if (M && M.ranked) tiles.push([M.ranked, 'ranked matches since ' + since + ', each counted once', 'target']);
  tiles.push([robots, 'different robots driven', 'robot']);
  for (const [v, k, ic] of tiles) {
    const t = document.createElement('div'); t.className = 'fp-fun-total';
    const b = document.createElement('b'); if (animate) FS.countUp(b, v, FS.fmt); else b.textContent = FS.fmt(v);
    const s = document.createElement('span'); s.textContent = k;
    t.append(FS.funIcon(ic), b, s); el.append(t);
  }
});
dash.draw('fun-stats', (el) => {
  el.replaceChildren();
  const P = FS.rows('players');
  if (!P.length) { el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  const known = new Set(P.map((p) => p.player)), fmt = (v) => FS.fmt(v);
  // Names: a driver on the board is a button that opens them; a robot or region is plain text
  const open = { can: (n) => known.has(n), go: (n) => FS.openInRankings(n) };
  // Sections; the match-feed ones say where their numbers come from
  const FEED_NOTE = 'Since ' + (window.FP_MATCHES && window.FP_MATCHES.from ? new Date(window.FP_MATCHES.from).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'Nov 17') + ', ranked games only.';
  const SECTIONS = { streaks: ['Streaks', FEED_NOTE], records: ['Single-game records', FEED_NOTE], grind: ['The grind'], skill: ['Skill'],
    rivals: ['Rivals'], team: ['Teammates'], robots: ['Robots'], world: ['Around the world'] };
  const S = {};
  for (const [k, [name, note]] of Object.entries(SECTIONS)) S[k] = FS.statSection(el, name, note);
  const card = (sec, icon, title, desc, items) => { if (items.length) S[sec].add(FS.statCard({ icon, title, desc, rows: items, open })); };
  // The 5 biggest (or most negative) values of one number per driver; n is the raw number for the bars
  const top5 = (get, keep = (x) => x > 0, low = false) => P.map((p) => [p, get(p)]).filter(([, x]) => x != null && Number.isFinite(x) && keep(x))
    .sort((a, b) => (low ? a[1] - b[1] : b[1] - a[1])).slice(0, 5);
  const each = (list, f) => list.map(([p, x]) => Object.assign({ names: [p.player], n: x }, f(x, p)));
  // How often each name shows up in one field across drivers (best win, toughest opponent, best partner)
  const tally = (fields) => {
    const n = new Map();
    for (const p of P) for (const name of new Set(fields.map((f) => p[f]).filter((x) => x && x !== p.player))) n.set(name, (n.get(name) || 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 5);
  };
  const pairs = (rows, a, b, score) => {
    const best = new Map();
    for (const r of rows) { const k = [r[a], r[b]].sort().join('|'), s = score(r); if (s != null && (!best.has(k) || s > score(best.get(k)))) best.set(k, r); }
    return [...best.values()].sort((x, y) => score(y) - score(x)).slice(0, 5);
  };

  // From the match feed (feed-stats.js at build time): every ranked game since Nov 17, each once, under current names
  const FF = (window.FP_FUN && window.FP_FUN.d) || {}, hasFeed = Object.keys(FF).length > 0;
  const dShort = (d) => (d ? new Date(d + 'T00:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '');
  // The 5 biggest (or smallest) of one feed number; ties go to the hotter current streak, then more games
  const ftop = (get, keep = (x) => x > 0, low = false) => Object.entries(FF).filter(([n]) => known.has(n)).map(([n, o]) => [n, o, get(o)])
    .filter(([, , x]) => x != null && Number.isFinite(x) && keep(x)).sort((a, b) => (low ? a[2] - b[2] : b[2] - a[2]) || b[1].cs - a[1].cs || b[1].g - a[1].g).slice(0, 5);
  const feach = (list, f) => list.map(([n, o, x]) => Object.assign({ names: [n], n: x }, f(x, o)));
  const wins20 = (o) => (o.f20.length >= 20 ? (o.f20.match(/W/g) || []).length : null);
  if (hasFeed) {
    // Streaks
    card('streaks', 'flame', 'On fire', 'Longest win streak going right now.', feach(ftop((o) => o.cs), (x) => ({ value: x, unit: x === 1 ? 'win in a row' : 'wins in a row', note: 'still going' })));
    card('streaks', 'snow', 'Cold streak', 'Longest losing streak going right now.', feach(ftop((o) => o.cs, (x) => x < 0, true), (x) => ({ n: -x, value: -x, unit: x === -1 ? 'loss in a row' : 'losses in a row', note: 'still going' })));
    card('streaks', 'zap', 'Unstoppable', 'Longest win streak since Nov 17.', feach(ftop((o) => o.ws), (x, o) => ({ value: x, unit: 'wins in a row', note: o.cs === x ? 'still going' : 'ended ' + dShort(o.wsD) })));
    card('streaks', 'down', 'Rough patch', 'Longest losing streak since Nov 17.', feach(ftop((o) => o.ls), (x, o) => ({ value: x, unit: 'losses in a row', note: -o.cs === x ? 'still going' : 'ended ' + dShort(o.lsD) })));
    card('streaks', 'form', 'In form', 'Most wins in their last 20 ranked games.', feach(ftop(wins20), (x, o) => ({ value: x + '-' + (o.f20.match(/L/g) || []).length, note: 'in their last 20 games' })));
  }
  // Single-game records
  card('records', 'star', 'High score', 'Best score in a single match, from their FRSim profile.', each(top5((p) => p.highScore), (x) => ({ value: fmt(x), unit: 'points' })));
  if (hasFeed) {
    card('records', 'target', 'Point explosion', 'Most points by one driver in a ranked game.', feach(ftop((o) => o.pts), (x, o) => ({ value: fmt(x), unit: 'points', note: o.ptsM + ' · ' + dShort(o.ptsD) })));
    card('records', 'shield', 'The wall', 'Most blocks in one ranked game.', feach(ftop((o) => o.blk), (x, o) => ({ value: x, unit: 'blocks', note: dShort(o.blkD) })));
    card('records', 'ball', 'Fuel line', 'Most fuel fed to teammates in one game. Passing is tracked since Dec 1.', feach(ftop((o) => o.fed), (x, o) => ({ value: x, unit: 'fuel fed', note: dShort(o.fedD) })));
    card('records', 'up', 'Blowout', 'Biggest winning margin in one ranked game.', feach(ftop((o) => o.bw), (x, o) => ({ value: '+' + fmt(x), unit: 'points', note: o.bwM + ' · ' + dShort(o.bwD) })));
    card('records', 'clock', 'Clutch gene', 'Most wins by under 3% of the points.', feach(ftop((o) => o.cl), (x, o) => ({ value: x, unit: 'close wins', note: 'of ' + fmt(o.w) + ' wins' })));
  }
  // The grind
  card('grind', 'clock', 'The grinder', 'Most hours played.', each(top5((p) => p.hoursPlayed), (x) => ({ value: fmt(x), unit: 'hours' })));
  card('grind', 'users', 'Social butterfly', 'Most different players met in games.', each(top5((p) => p.playersMet), (x) => ({ value: fmt(x), unit: 'players' })));
  card('grind', 'trophy', 'Win collector', 'Most ranked wins, every mode added up.', each(top5((p) => FS.funSum(p, 'wins')), (x, p) => ({ value: fmt(x), unit: 'wins', note: fmt(FS.funSum(p, 'games')) + ' games played' })));
  card('grind', 'equals', 'Draw magnet', 'Most games that ended in a draw.', each(top5((p) => FS.funSum(p, 'draws')), (x) => ({ value: x, unit: x === 1 ? 'draw' : 'draws' })));
  if (hasFeed) {
    card('grind', 'calendar', 'Marathon', 'Most ranked games in one day.', feach(ftop((o) => o.md), (x, o) => ({ value: x, unit: 'games', note: dShort(o.mdD) })));
    card('grind', 'calendar', 'Every day', 'Most days with a ranked game since Nov 17.', feach(ftop((o) => o.days), (x, o) => ({ value: x, unit: 'days', note: fmt(o.g) + ' games' })));
    card('grind', 'crown', 'Perfect day', 'Most wins in one day without a loss.', feach(ftop((o) => o.pd), (x, o) => ({ value: x + '-0', note: dShort(o.pdD) })));
  }
  // Skill
  card('skill', 'shield', 'Hard to beat', 'Best win rate with 100+ ranked games.', each(top5((p) => { const g = FS.funSum(p, 'games'); return g >= 100 ? Math.round(1000 * FS.funSum(p, 'wins') / g) / 10 : null; }), (x, p) => ({ value: x + '%', note: FS.funSum(p, 'wins') + '-' + FS.funSum(p, 'losses') + ' record' })));
  // The MVP rate comes from the games with full score details (marginGames), so it needs 20 of those to count
  card('skill', 'crown', 'MVP magnet', 'MVP most often in 3v3, 20+ 3v3 games with full scores.', each(top5((p) => (p.m3_marginGames >= 20 ? p.m3_mvpRate : null)), (x, p) => ({ value: x + '%', unit: 'of games', note: 'in ' + p.m3_marginGames + ' 3v3 games with full scores' })));
  card('skill', 'target', 'Point machine', 'Most points a game in 1v1, 20+ 1v1 games.', each(top5((p) => (p.m1_games >= 20 && p.m1_pointsAvg ? Math.round(p.m1_pointsAvg) : null)), (x) => ({ value: fmt(x), unit: 'a game' })));
  card('skill', 'zap', 'The specialist', 'Biggest gap between their best and worst mode.', each(top5((p) => (p.m1_rank != null && p.m2_rank != null && p.m3_rank != null ? Math.round(10 * (Math.max(p.m1_skill, p.m2_skill, p.m3_skill) - Math.min(p.m1_skill, p.m2_skill, p.m3_skill))) / 10 : null)), (x, p) => {
    const m = [['1v1', p.m1_skill], ['2v2', p.m2_skill], ['3v3', p.m3_skill]].sort((a, b) => b[1] - a[1]);
    return { value: x, unit: 'OVR apart', note: 'best in ' + m[0][0] + ' (' + m[0][1] + '), weakest in ' + m[2][0] + ' (' + m[2][1] + ')' };
  }));
  card('skill', 'down', 'Rating slide', 'Most 1v1 rating lost over their last 20 games.', each(top5((p) => p.m1_trend, (x) => x < 0, true), (x) => ({ value: '−' + Math.abs(x), unit: 'rating' })));
  if (hasFeed) card('skill', 'weight', 'Carry job', 'Biggest share of their team\'s points in 2v2 and 3v3, 30+ games.', feach(ftop((o) => (o.carryN >= 30 ? o.carry : null)), (x, o) => ({ value: '+' + Math.round(100 * (x - 1)) + '%', unit: 'over an even share', note: 'in ' + o.carryN + ' team games' })));
  // Rivals
  card('rivals', 'swords', 'Longest rivalry', 'Most games played against each other.', pairs(FS.rows('rivals'), 'player', 'opponent', (r) => (r.wins || 0) + (r.losses || 0)).map((r) => {
    const lead = r.wins === r.losses ? 'dead even at ' + r.wins + '-' + r.losses : (r.wins > r.losses ? r.player + ' leads ' + r.wins + '-' + r.losses : r.opponent + ' leads ' + r.losses + '-' + r.wins);
    return { names: [r.player, r.opponent], n: r.wins + r.losses, value: fmt(r.wins + r.losses), unit: 'games', note: lead };
  }));
  card('rivals', 'cross', 'Biggest scalp', 'Named most often as other drivers\' best win.', tally(['m1_bestWin', 'm2_bestWin', 'm3_bestWin']).map(([n, c]) => ({ names: [n], n: c, value: c, unit: 'drivers' })));
  card('rivals', 'flame', 'Most feared', 'Named most often as other drivers\' toughest opponent.', tally(['toughest']).map(([n, c]) => ({ names: [n], n: c, value: c, unit: 'drivers' })));
  // Teammates
  card('team', 'userplus', 'Favorite teammate', 'Named most often as other drivers\' best partner.', tally(['bestPartner']).map(([n, c]) => ({ names: [n], n: c, value: c, unit: 'drivers' })));
  card('team', 'link', 'Ride or die', 'Most games played together as teammates.', pairs(FS.rows('teammates'), 'player', 'teammate', (r) => r.games).map((r) => ({ names: [r.player, r.teammate], n: r.games, value: fmt(r.games), unit: 'games', note: r.wins + '-' + r.losses + ' together' })));
  { // Unbeaten partners: a best-partner record with no losses, most wins first (one line per pair)
    const rows = P.flatMap((p) => ['m1_', 'm2_', 'm3_'].map((k) => { const r = FS.funRec(p[k + 'bestWithRec']); return p[k + 'bestWith'] && r && !r[1] && r[0] >= 5 ? { player: p.player, mate: p[k + 'bestWith'], wins: r[0], mode: k[1] + 'v' + k[1] } : null; }).filter(Boolean));
    card('team', 'heart', 'Perfect together', 'Most wins as teammates without a single loss.', pairs(rows, 'player', 'mate', (r) => r.wins).map((r) => ({ names: [r.player, r.mate], n: r.wins, value: r.wins + '-0', note: 'in ' + r.mode })));
  }
  { // Robots: each driver's most-driven robot, and every driver's games added up per robot
    const R = FS.rows('robots'), main = new Map(), byRobot = new Map(), perDriver = new Map();
    for (const r of R) {
      byRobot.set(r.robot, (byRobot.get(r.robot) || 0) + (r.timesPlayed || 0));
      const d = perDriver.get(r.player) || { total: 0, top: null }; d.total += r.timesPlayed || 0; if (!d.top || (r.timesPlayed || 0) > (d.top.timesPlayed || 0)) d.top = r; perDriver.set(r.player, d);
    }
    for (const d of perDriver.values()) if (d.top) main.set(d.top.robot, (main.get(d.top.robot) || 0) + 1);
    card('robots', 'robot', 'Fan favorite robot', 'The robot most drivers play the most.', [...main].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, c]) => ({ names: [n], n: c, value: c, unit: 'drivers' })));
    card('robots', 'gauge', 'Most driven robot', 'Games in each robot, every driver added up.', [...byRobot].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, c]) => ({ names: [n], n: c, value: fmt(c), unit: 'games' })));
    card('robots', 'lock', 'One-robot wonder', 'Biggest share of games in one robot, 100+ games.', [...perDriver].filter(([n, d]) => d.total >= 100 && known.has(n)).map(([n, d]) => [n, d, Math.round(100 * d.top.timesPlayed / d.total)])
      .sort((a, b) => b[2] - a[2] || b[1].total - a[1].total).slice(0, 5).map(([n, d, s]) => ({ names: [n], n: s, value: s + '%', unit: 'in one robot', note: d.top.robot })));
    if (hasFeed) card('robots', 'robot', 'Robot collector', 'Most different robots driven since Nov 17.', feach(ftop((o) => o.rb), (x, o) => ({ value: x, unit: 'robots', note: fmt(o.g) + ' games' })));
  }
  { // Where the drivers play from
    const g = new Map(); for (const p of P) if (p.region) g.set(p.region, (g.get(p.region) || 0) + 1);
    card('world', 'globe', 'Where everyone plays', 'Drivers on the board by region.', [...g].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([r, c]) => ({ names: [FS.REGION_NAMES[r] || r], n: c, value: c, unit: c === 1 ? 'driver' : 'drivers' })));
  }
});

/* A driver's own fun stats, on their card in Rankings: tiles in the Fun stats colors (streaks orange, records gold, the
   grind bronze), each with where the driver ranks among everyone. Feed numbers count ranked games since Nov 17. */
FS.funRank = (id, get, v, low = false) => {
  FS._funRanks = FS._funRanks || new Map();
  if (!FS._funRanks.has(id)) FS._funRanks.set(id, get().filter((x) => x != null && Number.isFinite(x)));
  const vals = FS._funRanks.get(id); return { r: 1 + vals.filter((x) => (low ? x < v : x > v)).length, of: vals.length };
};
FS.funPanel = (p) => {
  const F = (window.FP_FUN && window.FP_FUN.d) || {}, o = F[p.player] || null;
  const P = FS.rows('players'), feedVals = (k, keep = () => true) => () => Object.values(F).map((x) => x[k]).filter((x) => x != null && keep(x));
  const profVals = (k) => () => P.map((x) => x[k]);
  const dShort = (d) => (d ? new Date(d + 'T00:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '');
  const tiles = [];
  const tile = (acc, icon, label, value, unit, sub, rank, extra, cls) => tiles.push({ acc, icon, label, value, unit, sub, rank, extra, cls });
  const STREAK = '#f06a12', COLD = '#3d84fa', REC = '#f0c13e', GRIND = '#cc8553';
  if (o) {
    if (o.cs > 0) tile(STREAK, 'flame', 'Hot streak', o.cs, o.cs === 1 ? 'win in a row' : 'wins in a row', 'still going', FS.funRank('csHot', feedVals('cs', (x) => x > 0), o.cs), null, o.cs >= 5 ? 'blaze' : '');
    else if (o.cs < 0) tile(COLD, 'snow', 'Cold streak', -o.cs, o.cs === -1 ? 'loss in a row' : 'losses in a row', 'still going', FS.funRank('csCold', feedVals('cs', (x) => x < 0), o.cs, true));
    else tile(STREAK, 'flame', 'Streak', '—', '', 'last game was a draw');
    tile(STREAK, 'zap', 'Best win run', o.ws, 'wins', o.cs === o.ws ? 'still going' : 'ended ' + dShort(o.wsD), FS.funRank('ws', feedVals('ws'), o.ws));
    // Ranked shortest first: #1 has the shortest worst run
    tile(STREAK, 'down', 'Worst losing run', o.ls, o.ls === 1 ? 'loss' : 'losses', o.ls ? 'ended ' + dShort(o.lsD) : 'never lost', FS.funRank('ls', feedVals('ls'), o.ls, true));
    if (o.f20) {
      const w = (o.f20.match(/W/g) || []).length, l = (o.f20.match(/L/g) || []).length;
      const strip = document.createElement('span'); strip.className = 'fp-form'; strip.setAttribute('aria-label', 'Last ' + o.f20.length + ' games, oldest first: ' + o.f20);
      for (const c of o.f20) { const i = document.createElement('i'); i.className = c === 'W' ? 'w' : c === 'L' ? 'l' : 'd'; strip.append(i); }
      tile(STREAK, 'form', 'Last ' + o.f20.length + ' games', w + '-' + l, '', 'oldest first', o.f20.length >= 20 ? FS.funRank('f20', () => Object.values(F).filter((x) => x.f20 && x.f20.length >= 20).map((x) => (x.f20.match(/W/g) || []).length), w) : null, strip);
    }
    if (o.pts != null) tile(REC, 'target', 'Points record', FS.fmt(o.pts), 'points', 'in one game · ' + o.ptsM + ' · ' + dShort(o.ptsD), FS.funRank('pts', feedVals('pts'), o.pts));
    if (o.blk != null) tile(REC, 'shield', 'Blocks record', o.blk, 'blocks', 'in one game · ' + dShort(o.blkD), FS.funRank('blk', feedVals('blk'), o.blk));
    if (o.fed != null) tile(REC, 'ball', 'Fuel record', o.fed, 'fuel fed', 'in one game · ' + dShort(o.fedD), FS.funRank('fed', feedVals('fed'), o.fed));
    if (o.bw != null) tile(REC, 'up', 'Biggest win', '+' + FS.fmt(o.bw), 'points', 'winning margin · ' + o.bwM + ' · ' + dShort(o.bwD), FS.funRank('bw', feedVals('bw'), o.bw));
    tile(REC, 'clock', 'Clutch wins', o.cl, o.cl === 1 ? 'win' : 'wins', 'by under 3% of the points', FS.funRank('cl', feedVals('cl'), o.cl));
  }
  if (p.highScore) tile(REC, 'star', 'High score', FS.fmt(p.highScore), 'points', 'best single match, from FRSim', FS.funRank('hs', profVals('highScore'), p.highScore));
  if (p.hoursPlayed) tile(GRIND, 'clock', 'Hours played', FS.fmt(p.hoursPlayed), 'hours', 'from FRSim', FS.funRank('hrs', profVals('hoursPlayed'), p.hoursPlayed));
  if (p.playersMet) tile(GRIND, 'users', 'Players met', FS.fmt(p.playersMet), 'players', 'from FRSim', FS.funRank('met', profVals('playersMet'), p.playersMet));
  if (o) {
    tile(GRIND, 'calendar', 'Days played', o.days, 'days', FS.fmt(o.g) + ' ranked games', FS.funRank('days', feedVals('days'), o.days));
    tile(GRIND, 'calendar', 'Busiest day', o.md, 'games', dShort(o.mdD), FS.funRank('md', feedVals('md'), o.md));
    if (o.pd) tile(GRIND, 'crown', 'Perfect day', o.pd + '-0', '', dShort(o.pdD), FS.funRank('pd', feedVals('pd'), o.pd));
    if (o.carryN >= 30) tile('#1bd4b7', 'weight', 'Carry', (o.carry >= 1 ? '+' : '−') + Math.abs(Math.round(100 * (o.carry - 1))) + '%', 'vs an even share', 'of team points, ' + o.carryN + ' team games', FS.funRank('carry', () => Object.values(F).filter((x) => x.carryN >= 30).map((x) => x.carry), o.carry));
    tile('#5fd37f', 'robot', 'Robots driven', o.rb, 'robots', 'since Nov 17', FS.funRank('rb', feedVals('rb'), o.rb));
  }
  if (!tiles.length) return null;
  const box = document.createElement('section'); box.className = 'fp-funp';
  const head = document.createElement('div'); head.className = 'fp-funp-head';
  const h = document.createElement('h3'); h.className = 'fp-subhead'; h.textContent = 'Fun stats';
  const note = document.createElement('p'); note.className = 'fs-muted'; note.textContent = 'Streaks and records from ranked games since Nov 17. Just for fun: none of this changes OVR.';
  const all = document.createElement('a'); all.href = '#stats'; all.className = 'fp-funp-all'; all.textContent = 'All fun stats →'; all.addEventListener('click', (e) => { e.preventDefault(); FS.go('stats'); });
  head.append(h, all); box.append(head, note);
  const grid = document.createElement('div'); grid.className = 'fp-funp-grid';
  for (const t of tiles) {
    const c = document.createElement('div'); c.className = 'fp-funp-tile' + (t.cls ? ' ' + t.cls : ''); c.style.setProperty('--acc', t.acc);
    const top = document.createElement('div'); top.className = 'top';
    const lbl = document.createElement('span'); lbl.className = 'lbl'; lbl.textContent = t.label;
    top.append(FS.funIcon(t.icon), lbl);
    if (t.rank && t.rank.of > 1) { const rk = FS.medal(document.createElement('span'), t.rank.r); rk.classList.add('rk'); rk.textContent = '#' + t.rank.r; const of = document.createElement('small'); of.textContent = ' of ' + FS.fmt(t.rank.of); rk.append(of); top.append(rk); }
    const v = document.createElement('b'); v.className = 'val'; v.textContent = t.value;
    if (t.unit) { const u = document.createElement('small'); u.textContent = t.unit; v.append(u); }
    c.append(top, v);
    if (t.extra) c.append(t.extra);
    if (t.sub) { const s = document.createElement('span'); s.className = 'sub'; s.textContent = t.sub; c.append(s); }
    grid.append(c);
  }
  box.append(grid);
  return box;
};

/* Accuracy check, recalculated on every update: ranked skill against the last 3 official tournaments (which it never sees). */
FS.accuracy = () => {
  const P = {}; for (const p of FS.rows('players')) P[p.player] = p;
  const sk = (p) => (p ? p.raw_rankedOverall ?? p.rankedOverall : null);
  const rt = (p) => (p ? p.m3_rating : null);
  const pairs = (f) => { const by = {}; let c = 0, n = 0;
    for (const q of FS.rows('eventQuals')) { const p = P[q.player], g = q.wins + q.losses + q.ties; if (!p || g < 4 || f(p) == null) continue; (by[q.eventId] = by[q.eventId] || []).push([f(p), (q.wins + 0.5 * q.ties) / g]); }
    for (const L of Object.values(by)) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const dy = L[i][1] - L[j][1], dv = L[i][0] - L[j][0]; if (!dy || !dv) continue; n++; if (Math.sign(dy) === Math.sign(dv)) c++; }
    return n ? [c / n, n] : null; };
  let pc = 0, pn = 0;
  for (const m of FS.rows('eventPlayoffs')) {
    const side = (s) => s.split(': ').slice(1).join(': ').split(', ').map((n) => sk(P[n])).filter((v) => v != null);
    const a = side(m.sideA), b = side(m.sideB); if (a.length < 2 || b.length < 2) continue;
    const d = a.reduce((s, x) => s + x, 0) / a.length - b.reduce((s, x) => s + x, 0) / b.length; if (!d) continue;
    pn++; if ((d > 0) === (m.winner === m.sideA.split(':')[0])) pc++;
  }
  return { ovr: pairs(sk), rating: pairs(rt), po: pn ? [pc / pn, pn] : null };
};
/* Prediction check: after every update, the games played since the previous update are checked against the OVRs the
   site showed at that update. Results come from build/cloud/predict.mjs (window.FP_PRED). */
dash.draw('datadate', (el) => { const m = FS.meta(); el.textContent = m && m.fullAt ? ', updated ' + new Date(m.fullAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''; });
/* Open a driver in Rankings, on the board of the given mode (Overall by default), with their row in the middle */
FS.openInRankings = (name, mode = 'overall') => {
  FS.show('rankings');
  // A search left in the box could hide the driver's row, so it is cleared
  const q = document.getElementById('fs-search'); if (q && q.value) { q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); }
  document.querySelectorAll('#fs-modes button[data-mode="' + mode + '"]').forEach((b) => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
  FS.sel = name;
  FS.linkTo(name);
  dash.draw('detail');
  FS.LBS.forEach(FS.drawIfSeen);
  requestAnimationFrame(() => { const row = document.querySelector('#lb-' + mode + ' tr[data-key="' + encodeURIComponent(name) + '"]'); if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
};
// Touch or mouse, for the card's share sheet
document.addEventListener('pointerdown', (e) => { FS.touch = e.pointerType === 'touch'; }, true);

/* ===== Home: one clean screen, after statbotics.io (a big headline, one line on the metric, two buttons) and
   match13.com (a big search box and a mountain of dots, here the real one: every ranked driver) ===== */
// The search opens a driver in Rankings: press Enter, or pick a name from the list. Leaving the box opens nothing.
document.querySelectorAll('#home-find').forEach((form) => {
  const q = form.querySelector('input');
  const go = () => { const v = q.value.trim(); if (!v) return; q.value = ''; FS.openLinked(v); };
  form.addEventListener('submit', (e) => { e.preventDefault(); go(); });
  // A picked suggestion sends a scripted change event; a real one only means the box lost focus
  q.addEventListener('change', (e) => { if (!e.isTrusted) go(); });
});
document.querySelectorAll('#view-home [data-go]').forEach((b) => b.addEventListener('click', () => FS.go(b.getAttribute('data-go'))));
/* The map (kept from the old Where am I? page, David's favorite part): every ranked driver as a dot, stacked by OVR over
   bands in the colors of the OVR badges, Overall or one mode. Hover or tap a dot to see who it is; click it, or tap it
   twice, to open them in Rankings. Your dot is yellow. FS.strip draws it at any size: the full map on Home, and a mini
   one under a driver's name in Rankings with that driver's dot ringed and named. */
FS.waMode = 'overall';
FS.WA_MODES = [['overall', 'Overall', null], ['1v1', '1v1', 'm1_'], ['2v2', '2v2', 'm2_'], ['3v3', '3v3', 'm3_']];
FS.mKey = (m) => (FS.WA_MODES.find(([x]) => x === m) || FS.WA_MODES[0])[2];
FS.mVal = (p, m) => { const k = FS.mKey(m); return k ? p[k + 'skill'] : p.overall; };
FS.mRank = (p, m) => { const k = FS.mKey(m); return k ? p[k + 'rank'] : p.overallRank; };
FS.mLabel = (m) => (m === 'overall' ? 'Overall' : m);
FS.mRows = (m) => FS.rows('players').filter((p) => FS.mRank(p, m) != null && FS.mVal(p, m) != null).sort((a, b) => FS.mRank(a, m) - FS.mRank(b, m));
// The Home map's chosen mode
FS.waVal = (p) => FS.mVal(p, FS.waMode);
FS.waRank = (p) => FS.mRank(p, FS.waMode);
FS.waLabel = () => FS.mLabel(FS.waMode);
FS.waRows = () => FS.mRows(FS.waMode);
// Built once: a click only moves the pressed state, so the highlight slides across like the Rankings switch (rebuilding
// the buttons also dropped the sliding highlight, which then jumped)
dash.draw('wa-modes', (el) => {
  if (!el.querySelector('button')) {
    for (const [m, label] of FS.WA_MODES) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.m = m;
      b.addEventListener('click', () => { if (FS.waMode === m) return; FS.waMode = m; dash.draw('wa-modes'); dash.draw('ovrscale'); });
      el.append(b);
    }
  }
  el.querySelectorAll('button[data-m]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === FS.waMode)));
});
/* One map, W pixels wide. o.mode: which OVR. o.maxH: the tallest it may get. o.focus: a driver to ring and name.
   o.mini: the small version (smaller ticks, no "average" tag). o.intro: the dots drop into place.
   It keeps about the same height however many drivers there are: it tries columns from a whole OVR point wide down to a
   tenth and takes the widest (so the biggest dots) that fits o.maxH. Every width divides the 5-point color bands evenly
   (5/n of a point), so no column straddles a color cutoff. */
FS.strip = (width, o = {}) => {
  const mode = o.mode || 'overall', P = FS.mRows(mode), val = (p) => FS.mVal(p, mode), label = FS.mLabel(mode);
  if (!P.length) return null;
  const vals = P.map(val);
  // The axis starts at the 5 below the lowest driver (55 at most), so the dots get the room
  const lo = Math.min(55, Math.floor(Math.min(...vals) / 5) * 5), hi = 99;
  const x = (v) => (Math.max(lo, Math.min(hi, v)) - lo) * 100 / (hi - lo);
  const W = Math.max(200, (width || 640) - 20), MAX_H = o.maxH || 450, WIDTHS = [1, 5 / 6, 5 / 7, 5 / 8, 5 / 9, 0.5, 5 / 12, 5 / 15, 0.25, 0.2, 0.1];
  const binsFor = (bw) => { const m = new Map(); for (const p of P) { const b = Math.floor(val(p) / bw + 1e-9) * bw + bw / 2; m.set(b, [...(m.get(b) || []), p]); } return m; };
  let bins, dot, step;
  for (const bw of WIDTHS) {
    bins = binsFor(bw);
    const colW = W / ((hi - lo) / bw), tall = Math.max(...[...bins.values()].map((l) => l.length));
    dot = Math.max(3, Math.min(16, colW - 1)); step = dot + 1.6;
    if (tall * step <= MAX_H) break;
    if (bw === WIDTHS[WIDTHS.length - 1]) { step = Math.max(3, MAX_H / tall); dot = Math.max(2.5, step - 1); }
  }
  const box = document.createElement('div'); box.className = 'fp-strip' + (o.mini ? ' mini' : '') + (o.intro ? ' intro' : '');
  box.dataset.mode = mode;
  box.style.setProperty('--rows', Math.max(...[...bins.values()].map((l) => l.length)) + 1);
  box.style.setProperty('--dot', dot.toFixed(1) + 'px'); box.style.setProperty('--step', step.toFixed(1) + 'px');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', P.length + ' ranked drivers, ' + label + ' OVR from ' + Math.min(...vals) + ' to ' + Math.max(...vals) + '. 75 is average.' + (o.focus ? ' ' + o.focus + ' is marked.' : ''));
  const bands = document.createElement('div'); bands.className = 'fp-strip-bands';
  for (const [a, b, h] of [[lo, 75, 'h1'], [75, 80, 'h2'], [80, 85, 'h3'], [85, 90, 'h4'], [90, 95, 'h5'], [95, hi, 'h6']]) {
    const s = document.createElement('span'); s.className = 'fp-heat ' + h; s.style.left = x(a) + '%'; s.style.width = (x(b) - x(a)) + '%'; bands.append(s);
  }
  const avg = document.createElement('b'); avg.className = 'fp-strip-avg'; avg.style.left = x(75) + '%';
  if (!o.mini) { const avgTag = document.createElement('small'); avgTag.textContent = 'average'; avg.append(avgTag); }
  box.append(bands, avg);
  // Built as one fragment: hundreds of dots go into the page in a single step. You and the marked driver sit on top of
  // their column, with a label over the dot.
  const dots = document.createDocumentFragment(), firstCol = Math.min(...bins.keys());
  const lift = (p) => (p.player === FS.me ? 2 : p.player === o.focus ? 1 : 0);
  // The mini map draws its ordinary dots on one canvas (FS.paintStrip): 600+ separate dots cost about 0.2 s of layout and
  // paint on a slow phone each time a driver opened. A single reusable dot (ghost) moves to the one under the pointer, so
  // the tip and click work as on the Home map.
  if (o.mini) {
    box._dots = [];
    const cv = document.createElement('canvas'); cv.className = 'fp-strip-cv'; cv.setAttribute('aria-hidden', 'true');
    const ghost = document.createElement('i'); ghost.className = 'ghost'; ghost.hidden = true;
    box.append(cv, ghost);
  }
  for (const [b, list] of bins) {
    list.sort((a, c) => lift(a) - lift(c) || val(a) - val(c)).forEach((p, i) => {
      if (o.mini && p.player !== FS.me && p.player !== o.focus) { box._dots.push({ l: x(b), i, c: FS.tierColor(val(p)), n: p.player }); return; }
      const d = document.createElement('i'); d.style.left = x(b) + '%'; d.style.setProperty('--i', i); d.style.setProperty('--c', b - firstCol); d.style.background = FS.tierColor(val(p));
      d.dataset.player = p.player;
      const isMe = p.player === FS.me, isFocus = p.player === o.focus;
      if (isMe || isFocus) {
        d.className = (isMe ? 'me' : '') + (isFocus ? ' focus' : '');
        const t = document.createElement('small'); t.className = 'fp-strip-me' + (isMe ? '' : ' focus'); t.textContent = isMe ? 'You' : p.player;
        t.style.left = x(b) + '%'; t.style.setProperty('--i', i + 1); dots.append(t);
      }
      dots.append(d);
    });
  }
  box.append(dots);
  const ticks = document.createElement('div'); ticks.className = 'fp-strip-ticks';
  for (let v = lo; v <= 95; v += 5) { const t = document.createElement('small'); t.style.left = x(v) + '%'; t.textContent = v; ticks.append(t); }
  { const t = document.createElement('small'); t.style.left = '100%'; t.textContent = hi; ticks.append(t); }
  const tip = document.createElement('div'); tip.className = 'fp-wa-tip'; tip.hidden = true; tip.setAttribute('role', 'status');
  box.append(ticks, tip);
  return box;
};
dash.draw('ovrscale', (el) => {
  el.replaceChildren();
  if (!FS.waRows().length) { el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  const intro = !FS.waIntroDone && FS.seen('ovrscale'); if (intro) FS.waIntroDone = true;
  el.append(FS.strip(el.clientWidth || 640, { mode: FS.waMode, maxH: 450, intro }));
});
/* The mini map on a driver's card in Rankings, in place of the old OVR bar: Overall OVR, that driver ringed and named.
   It needs its width, so it watches its own size: it draws as soon as it has one (also when its page was hidden at
   first) and again whenever the width changes. */
FS.miniMap = (p) => {
  const c = document.createElement('div'); c.className = 'fp-wa-chart fp-mini';
  c._draw = () => {
    if (!c.isConnected || !c.clientWidth) return;
    const s = FS.strip(c.clientWidth, { mode: 'overall', maxH: 170, focus: p.player, mini: true });
    c.replaceChildren(...(s ? [s] : [])); c._w = c.clientWidth;
    if (s) FS.paintStrip(s);
  };
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => { if (!c.isConnected && c._w) { ro.disconnect(); return; } if (c.clientWidth && c.clientWidth !== c._w) c._draw(); });
    ro.observe(c);
  }
  // Size watching waits for the page to be painted; a plain timer also tries once (it still runs in a background tab)
  setTimeout(() => { if (!c._w) c._draw(); }, 0);
  return c;
};
// Draws a mini map's canvas dots where the CSS would put them (bottom: base + 4px + i x step), and remembers each
// dot's spot for the pointer
FS.paintStrip = (box) => {
  const cv = box.querySelector('.fp-strip-cv'); if (!cv || !box._dots) return;
  const w = box.clientWidth, h = box.clientHeight, cs = getComputedStyle(box), r = window.devicePixelRatio || 1;
  const base = parseFloat(cs.getPropertyValue('--base')) || 30, dot = parseFloat(box.style.getPropertyValue('--dot')) || 6, step = parseFloat(box.style.getPropertyValue('--step')) || 7;
  cv.width = Math.round(w * r); cv.height = Math.round(h * r);
  const g = cv.getContext('2d'); g.scale(r, r); g.globalAlpha = 0.75;
  box._pts = box._dots.map((d) => ({ ...d, x: d.l / 100 * w, y: h - (base + 4 + d.i * step) - dot / 2 }));
  box._hit = dot / 2 + 1.5;
  for (const d of box._pts) { g.fillStyle = d.c; g.beginPath(); g.arc(d.x, d.y, dot / 2, 0, 6.2832); g.fill(); }
};
// The canvas dot under a point (or null), moved into the ghost so the usual dot code can use it
FS.stripHit = (box, e) => {
  if (!box._pts) return null;
  const rc = box.getBoundingClientRect(), px = e.clientX - rc.left, py = e.clientY - rc.top;
  let best = null, bd = box._hit * box._hit;
  for (const d of box._pts) { const dd = (d.x - px) ** 2 + (d.y - py) ** 2; if (dd <= bd) { bd = dd; best = d; } }
  if (!best) return null;
  const gh = box.querySelector('i.ghost');
  gh.style.left = best.l + '%'; gh.style.setProperty('--i', best.i); gh.style.background = best.c; gh.dataset.player = best.n; gh.hidden = false;
  return gh;
};
document.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || !e.target.classList || !e.target.classList.contains('fp-strip-cv')) return;
  const box = e.target.parentElement, gh = FS.stripHit(box, e);
  if (gh) FS.waTip(gh); else FS.waHide(box);
});
/* Hover a dot: name, rank and OVR in that map's mode. Click: open that driver in Rankings. On touch, the first tap shows
   who it is and a second tap on the same dot opens them. */
FS.waTip = (dot) => {
  const box = dot.closest('.fp-strip'), mode = box.dataset.mode || 'overall', tip = box.querySelector('.fp-wa-tip'), p = FS.find(dot.dataset.player);
  if (!p) return;
  tip.replaceChildren();
  const n = document.createElement('b'); n.textContent = p.player + (p.player === FS.me ? ' (you)' : '');
  const r = document.createElement('span'); const em = FS.medal(document.createElement('em'), FS.mRank(p, mode)); em.textContent = '#' + FS.mRank(p, mode);
  r.append(FS.mLabel(mode) + ' ', em, ' of ' + FS.mRows(mode).length + ' · ');
  const o = document.createElement('strong'); o.textContent = FS.mVal(p, mode) + ' OVR'; o.style.color = FS.tierText(FS.mVal(p, mode)); r.append(o);
  const h = document.createElement('small'); h.textContent = FS.touch ? 'Tap again to open in Rankings' : 'Click to open in Rankings';
  tip.append(n, r, h); tip.hidden = false; tip.dataset.player = p.player;
  const bw = box.clientWidth, dl = dot.offsetLeft, tw = tip.offsetWidth;
  tip.style.left = Math.max(0, Math.min(bw - tw, dl - tw / 2)) + 'px';
  tip.style.bottom = (box.clientHeight - dot.offsetTop + 10) + 'px';
  box.querySelectorAll('i.on').forEach((d) => d.classList.remove('on')); dot.classList.add('on');
};
/* Under the headline, in place of a paragraph: a card about you. With no username it asks for one and takes you to the
   box at the top right; with one it welcomes you back with your place, OVR and this week's change, and opens your card. */
dash.draw('hero-me', (el) => {
  el.replaceChildren();
  const P = FS.rows('players'); if (!P.length) return;
  const ranked = P.filter((p) => p.overallRank != null).length, me = FS.me ? FS.find(FS.me) : null;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-me-card';
  const dot = document.createElement('i'); dot.className = 'dot'; dot.setAttribute('aria-hidden', 'true');
  const txt = document.createElement('span'); txt.className = 'txt';
  const t1 = document.createElement('b'), t2 = document.createElement('span');
  const go = document.createElement('span'); go.className = 'go'; go.setAttribute('aria-hidden', 'true');
  if (!FS.me) {
    t1.textContent = 'Where do you rank?'; t2.textContent = 'Add your FRSim username at the top right to find out.'; go.textContent = '↗';
    b.addEventListener('click', () => { const i = document.getElementById('fs-me'); if (!i) return; window.scrollTo({ top: 0, behavior: 'smooth' }); i.focus(); const box = i.closest('.fp-you'); if (box) { box.classList.add('fp-nudge'); setTimeout(() => box.classList.remove('fp-nudge'), 1600); } });
  } else if (!me || me.overallRank == null) {
    b.classList.add('off'); t1.textContent = 'Welcome back, ' + (me ? me.player : FS.me);
    t2.textContent = me ? 'Not on the Overall board yet: ' + (FS.shortText(me) || 'not ranked') + '.' : 'No ranked driver called "' + FS.me + '". Check the spelling at the top right.'; go.textContent = '→';
    b.addEventListener('click', () => FS.openLinked(FS.me));
  } else {
    b.classList.add('on'); t1.textContent = 'Welcome back, ' + me.player;
    const rk = document.createElement('strong'); rk.textContent = '#' + me.overallRank;
    const ov = document.createElement('strong'); ov.textContent = me.overall + ' OVR';
    t2.append(rk, ' of ' + ranked + ' · ', ov);
    if (me.ovrDelta7) { const d = document.createElement('em'); d.className = me.ovrDelta7 > 0 ? 'up' : 'down'; d.textContent = (me.ovrDelta7 > 0 ? '▲ ' : '▼ ') + Math.abs(me.ovrDelta7) + ' this week'; t2.append(' · ', d); }
    go.textContent = '→';
    b.addEventListener('click', () => FS.openInRankings(me.player));
  }
  txt.append(t1, t2); b.append(dot, txt, go); el.append(b);
});
FS.waHide = (box) => { const tip = box.querySelector('.fp-wa-tip'); if (tip) tip.hidden = true; box.querySelectorAll('i.on').forEach((d) => d.classList.remove('on')); const gh = box.querySelector('i.ghost'); if (gh) gh.hidden = true; };
document.addEventListener('pointerover', (e) => { const d = e.target.closest && e.target.closest('.fp-wa-chart .fp-strip > i'); if (d && e.pointerType === 'mouse') FS.waTip(d); });
document.addEventListener('pointerout', (e) => { const d = e.target.closest && e.target.closest('.fp-wa-chart .fp-strip > i'); if (d && e.pointerType === 'mouse') FS.waHide(d.closest('.fp-strip')); });
document.addEventListener('click', (e) => {
  // A tap on a mini map's canvas: the dot under it, if any, through the ghost
  const cvHit = e.target.classList && e.target.classList.contains('fp-strip-cv') ? FS.stripHit(e.target.parentElement, e) : null;
  const d = cvHit || (e.target.closest && e.target.closest('.fp-wa-chart .fp-strip > i'));
  // A tap anywhere else closes any open tip (there can be two maps: Home's and a driver card's)
  if (!d) { if (FS.touch && !e.target.closest('.fp-wa-tip')) document.querySelectorAll('.fp-wa-chart .fp-strip').forEach(FS.waHide); return; }
  const box = d.closest('.fp-strip'), tip = box.querySelector('.fp-wa-tip');
  if (FS.touch && (tip.hidden || tip.dataset.player !== d.dataset.player)) { FS.waTip(d); return; }
  FS.openInRankings(d.dataset.player, box.dataset.mode || 'overall');
});
// The dot size follows the map's width, so a resized window redraws the Home map when its width really changed (the
// mini maps watch their own size)
{ let t = 0, w = 0; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => {
  const c = document.querySelector('#view-home .fp-wa-chart'); if (c && c.clientWidth && c.clientWidth !== w) { w = c.clientWidth; FS.drawIfSeen('ovrscale'); }
}, 150); }); }

/* ===== How it works, drawn: each idea is a picture with a short title instead of a paragraph ===== */
// What a mode OVR is made of: the shares, as recipe bars (60/40 is the owner's spec). Team modes mix in win strength (25%
// in models 38-44, 15% since model 45); with it off every mode has the same recipe, so one row shows it.
dash.draw('howmix', (el) => {
  el.replaceChildren();
  const O = window.FP_OVR, ws = O.WIN_WEIGHT['2v2'] || 0, inNote = O.inactiveSplit('1v1').feeds ? 'defense + feeding' : 'defense';
  const one = [['Active', 0.6, 'a', 'scoring'], ['Inactive', 0.4, 'b', inNote]];
  const sub = el.closest('.fp-how-row')?.querySelector('h3 small');
  if (sub) sub.textContent = ws ? '2v2 and 3v3 also count who wins.' : 'The same in 1v1, 2v2 and 3v3.';
  if (!ws) { el.append(FS.mix(one)); return; }
  for (const [label, parts] of [['1v1', one],
    ['2v2, 3v3', [['Active', 0.6 * (1 - ws), 'a', 'scoring'], ['Inactive', 0.4 * (1 - ws), 'b', inNote], ['Win strength', ws, 'c', 'who wins']]]]) {
    const r = document.createElement('div'); r.className = 'fp-mixrow';
    const l = document.createElement('span'); l.className = 'fp-mixrow-l'; l.textContent = label;
    r.append(l, FS.mix(parts)); el.append(r);
  }
});
// Who you play: a game moves OVR by how far the result is from what both sides' strength expected
dash.draw('howresults', (el) => {
  el.replaceChildren();
  const box = document.createElement('div'); box.className = 'fp-div'; box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'A win as the underdog adds the most. A loss as the favorite costs the most.');
  for (const [label, v] of [['Win as underdog', 0.75], ['Win as favorite', 0.25], ['Loss as underdog', -0.25], ['Loss as favorite', -0.75]]) {
    const r = document.createElement('div'); r.className = 'fp-div-row ' + (v > 0 ? 'up' : 'down');
    const l = document.createElement('span'); l.textContent = label;
    const t = document.createElement('span'); t.className = 'fp-div-t';
    const i = document.createElement('i'); i.style.width = Math.abs(v) / 0.75 * 48 + '%'; t.append(i);
    r.append(l, t); box.append(r);
  }
  const ax = document.createElement('div'); ax.className = 'fp-div-row axis'; ax.setAttribute('aria-hidden', 'true');
  const t = document.createElement('span'); t.className = 'fp-div-t';
  const lo = document.createElement('small'); lo.className = 'lo'; lo.textContent = 'OVR down';
  const hi = document.createElement('small'); hi.className = 'hi'; hi.textContent = 'OVR up';
  t.append(lo, hi); ax.append(document.createElement('span'), t); box.append(ax);
  el.append(box);
});
// Step by step: a real driver's 2v2 OVR as a waterfall (you, when you're ranked; otherwise the #1 driver)
dash.draw('howexample', (el) => {
  el.replaceChildren();
  const P = FS.rows('players');
  const me = P.find((p) => p.player === FS.me && p.overallRank != null);
  const top = P.filter((p) => p.overallRank != null).sort((a, b) => a.overallRank - b.overallRank)[0];
  const p = [me, top].find((d) => d && FS.buildSteps(d, 'm2_', '2v2'));
  if (!p) return;
  const cap = document.createElement('p'); cap.className = 'fp-cap';
  cap.textContent = (p === me ? 'Your' : p.player + '\'s') + ' 2v2 OVR';
  el.append(cap, FS.waterfall(p, 'm2_', '2v2', FS.color(p)));
});
// Overall: Ranked OVR and Tournament OVR (model 37: 70/30), and Ranked OVR is the three modes: a third each,
// with a quarter of the mix following how much the driver plays each (PLAY_MIX)
dash.draw('howoverall', (el) => {
  el.replaceChildren();
  const rw = window.FP_OVR.rankedWeight;
  const even = (1 - window.FP_OVR.PLAY_MIX) / 3;
  const rows = [['Ranked', [['1v1', even, 'm1'], ['2v2', even, 'm2'], ['3v3', even, 'm3'], ['Modes you play most', window.FP_OVR.PLAY_MIX, 'a']]]];
  if (rw < 1) rows.unshift(['Overall', [['Ranked', rw, 'a', 'the three modes'], ['Tournaments', 1 - rw, 'g', 'less with few games']]]);
  for (const [label, parts] of rows) {
    const r = document.createElement('div'); r.className = 'fp-mixrow';
    const l = document.createElement('span'); l.className = 'fp-mixrow-l'; l.textContent = label;
    r.append(l, FS.mix(parts)); el.append(r);
  }
});
// Newer games count more: a game's weight halves every RANKED_HALF_LIFE days; the windows are the last N games
dash.draw('howdecay', (el) => {
  el.replaceChildren();
  const H = window.FP_OVR.RANKED_HALF_LIFE, D = H * 3;
  const ago = (d) => d % 7 === 0 ? (d / 7) + ' weeks ago' : d + ' days ago';
  const { box, svg, tag } = FS.plot('fp-decay', 'A game counts half after ' + ago(H) + ' and a quarter after ' + ago(2 * H) + '.');
  const X = (d) => d * 100 / D, Y = (w) => 100 - w * 92;
  let line = '';
  for (let d = 0; d <= D + 1e-9; d += D / 60) line += (line ? 'L' : 'M') + X(d).toFixed(2) + ' ' + Y(Math.pow(0.5, d / H)).toFixed(2);
  FS.svgEl('path', { d: line + 'L100 100L0 100Z', class: 'area' }, svg);
  FS.svgEl('path', { d: line, class: 'line' }, svg);
  for (const [d, w] of [[0, 1], [H, 0.5], [2 * H, 0.25]]) {
    if (d) FS.svgEl('line', { x1: X(d), x2: X(d), y1: Y(w), y2: 100, class: 'grid' }, svg);
    const dot = document.createElement('i'); dot.className = 'dot'; dot.style.left = X(d) + '%'; dot.style.top = Y(w) + '%'; box.append(dot);
    tag(Math.round(w * 100) + '%', X(d), Y(w), 'val' + (d ? '' : ' first'));
    tag(d ? ago(d) : 'today', X(d), 100, 'x' + (d ? '' : ' first'));
  }
  const W = window.FP_OVR.RANKED_WINDOW;
  const chips = document.createElement('div'); chips.className = 'fp-chips';
  const lead = document.createElement('span'); lead.textContent = 'Counts your last'; chips.append(lead);
  for (const [n, m] of [[W['1v1'], 'in 1v1'], [W['2v2'], 'in 2v2 and 3v3']]) { const c = document.createElement('span'); c.className = 'fp-chip-n'; const b = document.createElement('b'); b.textContent = n; c.append(b, ' games ' + m); chips.append(c); }
  el.append(box, chips);
});
// To get a rank: the three game counts
dash.draw('howgates', (el) => {
  el.replaceChildren();
  const box = document.createElement('div'); box.className = 'fp-gates';
  for (const [n, text] of [[FS.MIN_GAMES, 'ranked games, to be ranked at all'], [window.FP_OVR.OVERALL_MIN_GAMES, 'of them in OVR, for the Overall board'], [window.FP_OVR.MODE_MIN_GAMES, 'in a mode, for that mode\'s board'], [window.FP_OVR.TOURNAMENT_MIN_GAMES ?? 8, 'recent tournament games, for the Tournament board']]) {
    const g = document.createElement('div'); g.className = 'fp-gate';
    const b = document.createElement('b'); b.textContent = n + '+';
    const s = document.createElement('span'); s.textContent = text;
    g.append(b, s); box.append(g);
  }
  el.append(box);
});
// Does it pick winners? The higher OVR against FRSim's rating and a coin flip, in ranked games and tournaments
dash.draw('howcheck', (el) => {
  el.replaceChildren();
  FS.prep();
  const rows = [];
  const P = window.FP_PRED;
  const G = FS.modern && P?.version !== window.FP_OVR.VERSION ? [] : (P?.games || []);
  const share = (L, f) => { const v = L.filter((g) => g[f] != null); return v.length ? v.reduce((s, g) => s + g[f], 0) / v.length : null; };
  if (G.length >= 20) {
    rows.push(['Ranked games won (' + FS.fmt(G.length) + ' since ' + new Date(P.since || G[0].at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ')']);
    rows.push(['Higher OVR', share(G, 'ok')]);
    if (share(G, 'okR') != null) rows.push(['Higher rating', share(G, 'okR'), null, 'dim']);
  }
  const a = FS.accuracy();
  if (a.ovr) {
    rows.push(['Better tournament record (' + FS.fmt(a.ovr[1]) + ' pairs)']);
    rows.push(['Higher OVR', a.ovr[0]]);
    if (a.rating) rows.push(['Higher 3v3 rating', a.rating[0], null, 'dim']);
  }
  if (a.po) rows.push(['Playoff matches won (' + a.po[1] + ')'], ['Higher OVR', a.po[0]]);
  if (rows.length) el.append(FS.pctBars(rows));
  const note = document.createElement('p'); note.className = 'fp-cap';
  // The tournament rows use Ranked OVR, which never sees tournament games (Overall does since model 37)
  note.textContent = 'Tournament rows use Ranked OVR, which never sees tournament games.' + (G.length >= 20 ? '' : ' Ranked results show here after enough new games.');
  el.append(note);
});

/* ===== Stat explanations: one plain-words entry per stat. Used by the click-to-explain popups and by "How it works". =====
   [section, name, explanation, other labels the same stat appears under] */
FS.HELP_LIST = [
  ['Overall', 'Overall OVR', 'The most complete driver: strong in 1v1, 2v2 and 3v3 together. For the best at one mode, see that mode\'s board. Ranked OVR 70%, Tournament OVR 30%. With few tournament games, tournaments count less. No tournaments: Overall is your Ranked OVR.', ['Overall', 'Overall OVR', 'Average skill']],
  ['Overall', 'Overall rank', 'Your place among ranked drivers. You need 100+ ranked games to get a rank.', ['#']],
  ['Overall', 'Ranked', 'Your three mode OVRs mixed. Three quarters is an even split, and a quarter follows how much you play each mode. A mode with few games counts closer to average: 10 games count about half. 70% of Overall.', ['Ranked OVR', 'Ranked skill']],
  ['Overall', 'Scoring OVR', 'Your scoring (Active) across the three modes, mixed like Ranked OVR.', ['Scoring overall']],
  ['Overall', 'Tournaments', 'OVR from official tournament games: 65% the points you add and stop, 35% who wins, with opponents and partners taken into account. With few games it leans on your Ranked OVR. Newer tournaments count more. 30% of Overall, less with few tournament games.', ['Tournament OVR', 'Event score']],
  ['Overall', '1v1 / 2v2 / 3v3', 'Your OVR in that mode, from your last 75 games in 1v1 or your last 150 in 2v2 and 3v3.', ['1v1', '2v2', '3v3', '1v1 OVR', '2v2 OVR', '3v3 OVR', 'Skill', 'Mode OVR', 'Average Mode OVR']],
  ['Overall', 'This week', 'How much your Overall OVR moved in the last 7 days.', ['7 days', 'Change in 7 days']],
  ['Overall', 'Last played', 'The date of your last ranked game.', ['Days since played']],

  ['Mode stats', 'Rating', 'Your FRSim ranked rating. It\'s shown for reference and isn\'t part of OVR.', ['Rating score', 'Average rating', 'FRSim rating']],
  ['Mode stats', 'Active', 'Scoring: the points you add, with your robot\'s help and the defense you faced taken out. 60% of the mode OVR.', ['Active contribution']],
  ['Mode stats', 'Inactive', 'Defense: the points you stop. 40% of the mode OVR. Blocks don\'t count. In 1v1, the part above 95 counts double.', ['Inactive contribution']],
  ['Mode stats', 'Defense', 'Points you stop: how far below their usual your opponents score against you. Blocks don\'t count. All of Inactive.', ['Defense OVR']],
  ['Mode stats', 'Feeding', 'Fuel you pass per game, with your robot\'s help taken out. Shown, but it doesn\'t count yet: FRSim has only tracked passing since Dec 1.', []],
  ['Mode stats', 'Average driver', 'Every mode OVR starts at 75, the average top-100 driver. Each step moves it up or down.', []],
  ['Mode stats', 'Capped', 'OVR stays between 40 and 99, so a little was cut off here.', []],
  ['Mode stats', 'Results', 'OVR gained or lost for winning more or less than expected. Beating a stronger side earns more. A few games count little.', ['Result adjustment']],
  ['Mode stats', 'Win strength', '2v2 and 3v3 only. Who wins, adjusted for teammates and opponents. On the same scale as the rest of the mode OVR. Winning with a strong teammate counts less. 15% of the mode OVR.', []],
  ['Mode stats', 'Age', 'OVR lost when your games in this mode are older than usual, or gained when they\'re newer: 0.4 a day, up to 30 days. Players keep improving, so old games say less.', []],
  ['Mode stats', 'In predictions', 'The OVR match predictions use for this mode: moved part way toward your level in the modes you play (40% in 1v1, 60% in 2v2 and 3v3). The mode OVR shown doesn\'t include this.', []],
  ['Mode stats', 'This mode alone', 'This mode\'s OVR from its own games. It is the mode OVR shown.', ['Own mode OVR']],
  ['Mode stats', 'Confidence', 'How sure the numbers are, from how many games you\'ve played: Low under 50, Medium 50-149, High 150+.', []],
  ['Mode stats', 'Points / game', 'Your average points per ranked game in this mode. Newer games count more. In 2v2 and 3v3 it\'s your own points, not your alliance\'s.', []],
  ['Mode stats', 'Average driver, same robot', 'What an average driver scores per game with the robots you used.', ['Robot baseline / game']],
  ['Mode stats', 'Scoring, robot taken out', 'Your points per game with your robot\'s help and the defense you faced taken out.', ['Robot-adjusted scoring']],
  ['Mode stats', 'Points stopped / game', 'How far below their usual your opponents score against you. Their usual already counts their robot. Below 0 means they score more than usual.', ['Points prevented / game']],
  ['Mode stats', 'Fuel fed / game', 'Fuel you passed per ranked game, from FRSim\'s match feed (since Dec 1). The number in brackets takes out your robot\'s help. Not part of OVR yet.', []],
  ['Mode stats', 'Seasons', 'How much of this mode\'s OVR comes from each season.', []],
  ['Mode stats', 'Starting OVR', 'Your actions mixed together, before results are added.', []],
  ['Mode stats', 'Scoring', 'All scored games are fitted together. In 2v2 and 3v3, FRSim\'s match feed gives each driver\'s own points, so no one gets credit for a partner\'s points.', []],
  ['Mode stats', 'Win %', 'Share of ranked games won. A draw counts as half.', ['Win % score', 'W', 'L', 'Record']],
  ['Mode stats', 'Best rating', 'Your highest current rating in any mode.', []],
  ['Mode stats', 'Peak rating', 'The highest rating you\'ve ever reached in that mode.', []],
  ['Mode stats', 'Rating trend', 'How much your FRSim rating moved over your last 20 games in that mode.', ['Form', 'Trend']],
  ['Mode stats', 'FRSim top 100', 'Your place on FRSim\'s own top-100 board for that mode.', ['Top-100 board', 'Board #']],
  ['Mode stats', 'Head-to-head', 'Wins and losses against other top drivers.', ['H2H', 'Head-to-head score', 'Head-to-head strength']],
  ['Mode stats', 'Win margin', 'How much you win or lose by on average, as a share of the points.', ['Margin']],
  ['Mode stats', 'Best win streak', 'Your longest run of wins in a row.', []],
  ['Mode stats', 'MVP rate', 'How often FRSim named you MVP.', ['MVP']],
  ['Mode stats', 'Games sampled', 'Ranked games with both lineups known.', []],
  ['Mode stats', 'Replay fuel / game', 'Your alliance\'s average score per driver.', []],
  ['Mode stats', 'Alliance points / driver', 'Your alliance\'s average score divided by its drivers.', []],
  ['Mode stats', 'Team-adjusted', 'An older score part (earlier seasons) based on teammate and opponent strength.', []],
  ['Mode stats', 'Carried check', 'An older team-mode adjustment (earlier seasons).', []],

  ['People and robots', 'Best robot', 'The robot you\'re best with compared with others who drive it (see Robots). Needs 10+ games with it.', ['Best 1v1 robot', 'Robot', 'Personal best', 'Picked']],
  ['People and robots', 'Best partner', 'The teammate you win the most with.', ['Best with', 'Best partners', 'As teammates']],
  ['People and robots', 'Best against', 'The top driver you have the best record against.', ['Matchups', 'Best win']],
  ['People and robots', 'Worst against', 'The top driver you have the worst record against.', []],
  ['People and robots', 'vs you', 'This driver\'s OVR minus yours.', []],
  ['People and robots', 'Head-to-head record', 'Wins and losses against other top drivers in recent ranked games.', []],

  ['Tournaments', 'Tournament power', 'Tournament OVR. Older seasons used a different formula.', []],
  ['Tournaments', 'Points', 'Tournament points. Wins earn points, more against stronger alliances and in stronger events. A top-4 finish adds a bonus. The captain gets the biggest share, then the 1st pick, then the 2nd.', []],
  ['Tournaments', 'Events', 'How many official tournaments you played.', []],
  ['Tournaments', 'Titles', 'Tournaments won. Winning the super finals of a split event counts as its own title, as on FRSim. Finals: lost in the final. Top 4: finished in the top 4. Role titles: won as captain, 1st pick or 2nd pick.', ['Finals', 'Top 4', 'Captain titles', '1st pick titles', '2nd pick titles']],
  ['Tournaments', 'Roles', 'How often you were captain, 1st pick or 2nd pick.', ['As captain', 'As 1st pick', 'As 2nd pick']],
  ['Tournaments', 'Qualifications', 'Qualification wins and losses. Partners and opponents are random.', ['Qual W', 'Qual L', 'W-L-T', 'Best qual rank', 'Rank', 'Avg RP', 'Avg score']],
  ['Tournaments', 'Playoffs', 'Playoff wins and losses.', ['Playoff W', 'Playoff L', 'Playoff record']],
  ['Tournaments', 'Own points / game', 'Your own points per qualification game, from the official standings.', []],
  ['Tournaments', 'SOS', 'Strength of schedule: the average rating of your opponents. Higher means tougher.', ['Qual SOS', 'Playoff SOS', 'Avg opponent', 'Opponents']],
  ['Tournaments', 'Partners', 'The average rating of your qualification partners. Higher means more help.', []],
  ['Tournaments', 'Difficulty', 'How much stronger your opponents were than your partners. A big plus means a tough draw.', []],
  ['Tournaments', 'Event rating', 'The rating used for a driver at an event: their rating in that mode, moved toward another mode if they rarely play it.', []],
  ['Tournaments', 'Comebacks', 'Playoff series won after losing the first game.', []],
  ['Tournaments', 'Clutch / upset wins', 'Clutch: won by under 3% of the points. Upset: beat a clearly stronger alliance.', ['Clutch W', 'Upset W']],
  ['Tournaments', 'Lower bracket', 'Wins and titles from the lower bracket, after losing once.', ['Lower bracket W', 'Lower bracket titles', 'From lower bracket']],
  ['Tournaments', 'Field strength', 'How strong an event was: the average rating of its best 8 teams.', ['Value']],

  ['Records', 'Total record', 'All your ranked games in 1v1, 2v2 and 3v3 added up: wins-losses, then draws if any.', ['Total games', '1v1 record', '2v2 record', '3v3 record']],
  ['Records', 'Total win %', 'Wins divided by games across all three modes. A draw counts as half.', ['1v1 win %', '2v2 win %', '3v3 win %']],

  ['Robots', 'Robot OVR', 'How good a driver is with one robot, on the same scale for every robot. It mixes their OVR (35%), their best score with it against others on it (30%), how much they play it (25%) and recent wins with it (10%). Needs 10+ games.', ['Best driver', 'Best driver with this robot']],
  ['Robots', 'Driver OVR', 'The driver\'s own OVR, so great drivers rank above lucky ones.', []],
  ['Robots', 'Games with it', 'Games played with this robot (all game types).', ['Drivers']],
  ['Robots', 'Recent record', 'Ranked wins and losses with this robot in the last 30 ranked games, all FRSim keeps. It counts very little.', ['Recent win %', 'Ranked record', 'Ranked win %']],
  ['Robots', 'Best score', 'The driver\'s highest score with this robot.', []],
  ['Robots', 'Score vs field', 'That best score compared with top drivers on the same robot. 100% is typical.', []],

  ['Tools', '1v1 win chance', 'Who would likely win a 1v1. 1v1 OVR counts 90% and FRSim rating 10%.', []],
  ['Tools', 'Alliance OVR', 'The average OVR of the three drivers, adjusted a little for how well each pair has done together.', ['Chemistry']],
  ['Overall', 'Seasons combined', 'All seasons count as one ranking. Records add up, and each mode uses your latest games from any season.', ['All seasons', 'Season', 'Season 1', 'Season 2']],
];FS.HELP = {};
for (const [sec, name, text, alt] of FS.HELP_LIST) for (const k of [name, ...(alt || [])]) FS.HELP[k.toLowerCase()] = { sec, name, text };
FS.helpFor = (label) => FS.HELP[(label || '').replace(/\s+/g, ' ').trim().replace(/[:?]$/, '').toLowerCase()] || null;
/* ===== "Go more in depth": a longer, plain explanation per stat, opened from the stat list in How it works and from
   every stat's popup. Each entry is [heading, text] parts. Numbers come from the model (window.FP_OVR) where it has
   them, so the text stays right when the model changes. ===== */
FS.deepText = () => {
  const O = window.FP_OVR || {}, W = O.RANKED_WINDOW || {}, B = O.BORROW || {}, E = (O.ELITE_DEF || {})['1v1'] || [95, 1];
  const half = O.RANKED_HALF_LIFE, tHalf = O.TOURNAMENT_HALF_LIFE, tPull = O.TOURNAMENT_PULL, rw = O.rankedWeight;
  const tPct = Math.round(100 * (1 - rw)), rPct = Math.round(100 * rw), win = Math.round(100 * ((O.WIN_WEIGHT || {})['2v2'] || 0));
  const tWin = Math.round(100 * (O.TOURNAMENT_WIN_WEIGHT ?? 0));
  const notOvr = 'It is not part of OVR.';
  return {
    'Overall OVR': [
      ['How it\'s worked out', 'Overall mixes your Ranked OVR (' + rPct + '%) and your Tournament OVR (' + tPct + '%). The tournament share shrinks when you have few tournament games: it is ' + tPct + '% x games / (games + ' + tPull + '), with newer tournaments counting more. With no tournaments, Overall is just your Ranked OVR.'],
      ['What it means', 'Overall shows the most complete driver. All three modes count, and the ones you play most count a bit more. A high Overall means you are strong in all three. A driver who is the best at one mode can sit lower here and still top that mode\'s board.'],
      ['Example', 'Ranked OVR 90 and Tournament OVR 80, with plenty of tournament games: 0.' + rPct + ' x 90 + 0.' + tPct + ' x 80 = ' + (rw * 90 + (1 - rw) * 80).toFixed(0) + '. With only ' + tPull + ' tournament games, tournaments count half as much (' + tPct / 2 + '%), so Overall is ' + ((1 - (1 - rw) / 2) * 90 + (1 - rw) / 2 * 80).toFixed(1) + '.']
    ],
    'Overall rank': [
      ['How it\'s worked out', 'Drivers are sorted by Overall OVR. To get a rank you need ' + O.DISCOVER_GAMES + '+ ranked games in total (every mode and season, old names joined to the current one). ' + O.OVERALL_MIN_GAMES + ' of them must be scored games: games inside your recent windows, the ones OVR is built from.'],
      ['Why', 'A few lucky games shouldn\'t put anyone on the board, and an OVR built on very few games can swing a lot. Drivers without a rank still have a card: search finds them.']
    ],
    'Ranked': [
      ['How it\'s worked out', 'Ranked OVR is your 1v1, 2v2 and 3v3 OVRs mixed. ' + Math.round(100 * (1 - O.PLAY_MIX)) + '% of the mix is a third per mode. The other ' + Math.round(100 * O.PLAY_MIX) + '% follows how much you play each mode, with newer games counting more. So a mode counts from ' + Math.round(100 * (1 - O.PLAY_MIX) / 3) + '% (never played) to ' + Math.round(100 * ((1 - O.PLAY_MIX) / 3 + O.PLAY_MIX)) + '% (the only one you play).'],
      ['Few games and missing modes', 'A mode with few games counts partly as a mode you don\'t play: ' + O.MODE_PULL + ' games count about half, and a full window (' + O.RANKED_WINDOW['1v1'] + ' games in 1v1, ' + O.RANKED_WINDOW['3v3'] + ' in 2v2 and 3v3) counts in full. Old games fade: a mode\'s game count halves for every ' + O.RANKED_HALF_LIFE + ' days its games are older than usual. A mode you don\'t play counts as 75 plus ' + Math.round(100 * O.MISSING_KEEP) + '% of the way from 75 to your average in the modes you do play.'],
      ['Example', 'You are 90 in 1v1 and 2v2 and never play 3v3. Your 3v3 counts as 75 + ' + O.MISSING_KEEP + ' x (90 - 75) = ' + (75 + O.MISSING_KEEP * 15) + ', at ' + Math.round(100 * (1 - O.PLAY_MIX) / 3) + '% of the mix, so Ranked OVR is ' + (90 - (15 - O.MISSING_KEEP * 15) * (1 - O.PLAY_MIX) / 3).toFixed(1) + '. Playing every mode well ranks above skipping one.'],
      ['Why not fully even', 'A driver who mostly plays one mode was pulled down a lot by the modes they rarely play. Most of the mix stays even, so being strong everywhere still ranks highest.']
    ],
    'Scoring OVR': [
      ['How it\'s worked out', 'Your Active part (scoring) from each mode, mixed like Ranked OVR, with a mode from few games counting less.'],
      ['What it shows', 'Who puts up the most points across all three modes, with robots and opponents taken out. Defense, results and win strength are left out.']
    ],
    'Tournaments': [
      ['How it\'s worked out', 'Two parts, from every official qualification and playoff game. Points (' + (100 - tWin) + '%): the points you add and stop, with robots and opponents taken out, then results against what was expected, as in ranked. Wins (' + tWin + '%): who wins, against those opponents with those alliance partners, so winning tournaments counts and not only scoring.'],
      ['Why wins count', 'Points alone rated drivers who score a lot and rarely win above title winners. Mixing in who wins predicts tournament games just as well and puts winners where they belong.'],
      ['Short records', 'A few tournament games say little on their own, so your Tournament OVR also counts your Ranked OVR as if it were ' + O.TOURNAMENT_RANKED_PULL + ' tournament games (' + O.TOURNAMENT_NO_RANKED + ' if you have no Ranked OVR). The more you play in tournaments, the less that matters. Tested on 1,341 tournament matches, this picks 72% of winners, up from 68%.'],
      ['Same scale as ranked', 'Every season\'s tournaments are rated together, and drivers who play both average the same in tournaments as in ranked. So a Tournament OVR and a Ranked OVR can be compared.'],
      ['Newer tournaments count more', 'Every tournament counts, but its weight halves every ' + tHalf + ' days. The clock starts at the latest tournament, not today, so a quiet week between events doesn\'t fade them.'],
      ['Share of Overall', tPct + '% when you have enough tournament games, less with few: ' + tPct + '% x games / (games + ' + tPull + '). The rest goes to Ranked OVR.'],
      ['Tournament board', 'A rank needs ' + (O.TOURNAMENT_MIN_GAMES ?? 8) + ' recent tournament games, counted with the same fading: a game ' + tHalf + ' days older than the latest tournament counts half. A driver whose only tournaments are old keeps their Tournament OVR but has no rank until they play another.']
    ],
    '1v1 / 2v2 / 3v3': [
      ['Which games', 'Each mode OVR is built from your recent games in that mode: the last ' + W['1v1'] + ' in 1v1 and the last ' + W['2v2'] + ' in 2v2 and 3v3, from any season. Newer games count more: a game\'s weight halves every ' + half + ' days.'],
      ['The steps', 'It starts at 75, the average top driver. Active (scoring) and Inactive (defense) make the starting OVR. Then Results, Win strength (2v2 and 3v3) and Age add or take away. It stays between 40 and 99.'],
      ['The scale', '10 points is one standard step between drivers. Roughly 1 in 6 drivers is 10 or more above average.'],
      ['Mode boards', 'A rank on a mode\'s board needs ' + O.MODE_MIN_GAMES + ' games in that mode.']
    ],
    'This week': [
      ['How it\'s worked out', 'Your Overall OVR now minus your Overall OVR 7 days ago, from the history saved every day.'],
      ['Good to know', 'When the scoring changes, the last 10 days are worked out again with the new model, so the change shows how you played, not a change in the formula.']
    ],
    'Last played': [
      ['Where it comes from', 'The date of your latest ranked game in any mode.'],
      ['Why it matters', 'If you stop playing, the Age step slowly lowers your mode OVRs: 0.4 a day older than usual, up to 30 days.']
    ],
    'Seasons combined': [
      ['How it works', 'Every season counts as one ranking. Records add up across seasons, and each mode uses your latest ' + W['1v1'] + ' / ' + W['2v2'] + ' games from any season. Renamed drivers are joined under their current name.']
    ],

    'Rating': [
      ['What it is', 'FRSim\'s own ranked rating, the number FRSim shows. It moves with every win and loss.'],
      ['Why OVR leaves it out', 'OVR is built from what you did in games: points scored and stopped, against whom, with which robot. The rating is shown for reference and isn\'t part of OVR anywhere. The 1v1 win chance tool uses it a little (10%).']
    ],
    'Active': [
      ['How it\'s worked out', 'Your scoring. All scored games in a mode are fit together: each side\'s points are explained by its drivers\' scoring, their robots, and the other side\'s defense. What is left is your own scoring, put on the OVR scale (75 = an average top driver).'],
      ['Few games', 'A part from few games sits near 75: it keeps games / (games + ' + O.PART_PULL + ') of its distance. After 5 games it counts half.'],
      ['Example', 'Two drivers both score 600 a game. One drives a robot that usually scores 650, the other one that usually scores 500. The second is far above their robot\'s usual, so they get the higher Active.'],
      ['Share', '60% of the starting OVR. In 2v2 and 3v3, win strength takes ' + win + '% of the mode OVR, so Active ends up ' + Math.round(60 * (1 - win / 100)) + '%.']
    ],
    'Inactive': [
      ['How it\'s worked out', 'Your defense: the points you stop (see Defense). Feeding will count here too, but its weight is 0 for now.'],
      ['Elite 1v1 defense', 'In 1v1, the part of Inactive above ' + E[0] + ' counts double. Elite 1v1 defense decides more games than a plain 60/40 split shows. Example: Inactive 105 in 1v1 counts as 115.'],
      ['Share', '40% of the starting OVR. In 2v2 and 3v3 that is ' + Math.round(40 * (1 - win / 100)) + '% of the mode OVR, after win strength.']
    ],
    'Defense': [
      ['How it\'s worked out', 'How far below their usual your opponents score when they play you. Their usual already counts their robot and their own skill.'],
      ['Team modes', 'In 2v2 and 3v3 there is no defense data per driver, only per side. So your team defense starts from ' + Math.round(100 * O.XDEF_RHO) + '% of your defense in your other modes, worth ' + O.XDEF_PULL + ' games, and team games move it from there.'],
      ['New players', 'Players with very few games are taken as weak defenders until their games say otherwise. Players with 1-3 games score far under average, so treating them as average defenders flattered everyone who beat them.'],
      ['Blocks', 'Blocks don\'t count. Points prevented do: a block that doesn\'t change the score doesn\'t help.']
    ],
    'Feeding': [
      ['What it is', 'Fuel you pass to teammates per game, with your robot\'s usual passing taken out.'],
      ['Why it doesn\'t count yet', 'FRSim only started recording passing on Dec 1, 2026. It is shown, but its weight in OVR is 0 for now. When it counts, it will gain weight as passing data builds up: ' + O.FEED_PULL + ' games count half.']
    ],
    'Average driver': [
      ['How it works', 'Every mode OVR starts at 75: an average top driver. Each step after it (Active, Inactive, Results, Win strength, Age) adds or takes away.'],
      ['The scale', 'All steps are on the same scale: 10 points is one standard step between drivers.']
    ],
    'Capped': [
      ['How it works', 'Mode OVRs stay between 40 and 99. If the steps add up past 99, or under 40, the extra is cut off here.'],
      ['Good to know', 'Parts like Active can read high on their own. The cap only applies to the final mode OVR.']
    ],
    'Top of scale': [
      ['How it works', 'Every OVR shown above 95 bends toward 99.9 and never reaches 100. The higher it goes, the less each extra point shows.'],
      ['Good to know', 'Nobody changes places: a higher OVR still shows higher. Match predictions use the numbers before this bend.']
    ],
    'Results': [
      ['How it\'s worked out', 'For every game in your window, the site works out how likely your side was to win from both sides\' starting OVRs. A win you weren\'t expected to get adds a lot; a loss you weren\'t expected to take costs a lot. The adjustment adds up result minus expected over your games, newer games counting more.'],
      ['Few games count little', 'It is divided by (games + ' + O.RESULT_PULL + '), so it takes about ' + O.RESULT_PULL + ' games to reach half size. A short lucky run can\'t lift a mode.'],
      ['Example', 'Beating a side 10 OVR stronger (you had about a 27% chance) adds far more than beating a side 10 weaker (about 73%).']
    ],
    'Win strength': [
      ['How it\'s worked out', '2v2 and 3v3 only. One strength number per driver, fit over every game from who won. A team\'s strength is its drivers\' average, so teammates and opponents are taken into account: winning with a strong teammate counts less, winning with weak teammates counts more.'],
      ['Share', 'It is put on the same scale as the rest of the mode OVR, so a big win streak can\'t outweigh points and defense. It makes up ' + win + '% of the 2v2 and 3v3 mode OVR. 1v1 doesn\'t use it.'],
      ['Why', 'Some drivers win more than their points and defense show: positioning, timing, calls. This catches that.']
    ],
    'Age': [
      ['How it\'s worked out', 'For each mode, the site takes the average age of your games and compares it with the typical age for that mode. Each day older than typical costs ' + O.AGE_PENALTY + '; each day newer earns ' + O.AGE_PENALTY + '. It counts up to ' + O.AGE_CAP + ' days.'],
      ['Example', 'Your 3v3 games are on average 4 days older than typical: -' + 4 * O.AGE_PENALTY + '.'],
      ['Why', 'Players keep improving, and an opponent is rated at their level today. Beating them weeks ago says less about you now.']
    ],
    'In predictions': [
      ['What it is', 'Your mode OVR comes only from that mode\'s games. When the site predicts a match, it moves that OVR part of the way toward your level in all the modes you play: ' + Math.round(100 * B['1v1']) + '% of the gap in 1v1, ' + Math.round(100 * B['2v2']) + '% in 2v2 and 3v3. Your level counts this mode in full and your other modes more the more games you have in them.'],
      ['Example', 'Your 2v2 games alone say 95, but your level across your modes is 90. The gap is 5, and ' + Math.round(100 * B['2v2']) + '% of 5 is ' + 5 * B['2v2'] + ', so predictions use ' + (95 - 5 * B['2v2']) + ' for your 2v2. Your 2v2 OVR stays 95.'],
      ['Why', 'Good drivers tend to be good in every mode, so your other modes say something extra about your next games, most of all in team modes. It made predictions better. It doesn\'t change any board, card or Overall.']
    ],
    'This mode alone': [
      ['What it is', 'Built only from this mode\'s own games. Since Dec 13 this is the mode OVR shown everywhere.'],
      ['Where it\'s used', 'Ranked OVR and Overall use this value, so your other modes are never counted twice.']
    ],
    'Confidence': [
      ['How it\'s worked out', 'From how many games the mode is built on: Low under 50, Medium 50-149, High 150+.'],
      ['What it means', 'With low confidence, a few more games can still move the OVR a lot.']
    ],
    'Points / game': [
      ['How it\'s worked out', 'Your average points per ranked game in this mode, newer games counting more. In 2v2 and 3v3 it is your own points from FRSim\'s match feed, not your alliance\'s.'],
      ['Good to know', 'Robots and opponents aren\'t taken out here. See Scoring, robot taken out for the number Active uses.']
    ],
    'Average driver, same robot': [
      ['What it is', 'What an average top driver scores per game with the same robots you used, weighted by how often you used each.'],
      ['How to read it', 'Compare it with your Points / game. Above it means you get more out of your robot than most.']
    ],
    'Scoring, robot taken out': [
      ['What it is', 'Your points per game with your robot\'s usual help and the defense you faced taken out.'],
      ['Where it\'s used', 'This is the number behind Active, before it is put on the 75 scale.']
    ],
    'Points stopped / game': [
      ['What it is', 'How many fewer points your opponents score against you than they usually do. Their usual already counts their robot and their skill.'],
      ['How to read it', 'Above 0: you hold them under their usual. Below 0: they score more than usual against you. This is the number behind Defense.']
    ],
    'Fuel fed / game': [
      ['What it is', 'Fuel you passed per ranked game, from FRSim\'s match feed (since Dec 1). The number in brackets takes out your robot\'s usual passing.'],
      ['Good to know', 'Not part of OVR yet. See Feeding.']
    ],
    'Seasons': [
      ['What it is', 'Which seasons this mode\'s games come from. Your window (the last ' + W['1v1'] + ' / ' + W['2v2'] + ' games) can reach into earlier seasons.']
    ],
    'Starting OVR': [
      ['What it is', 'Active and Inactive mixed (60/40), before Results, Win strength and Age are added.'],
      ['Where it\'s used', 'The Results step uses it to work out how likely each side was to win each game.']
    ],
    'Scoring': [
      ['How it works', 'All scored games in a mode are fit together at once: every driver\'s scoring and defense, and every robot\'s usual output. In 2v2 and 3v3, FRSim\'s match feed gives each driver\'s own points, so no one gets credit for a partner\'s points.'],
      ['Freak games', 'The fit runs twice. After the first pass, a side\'s points more than ' + O.CLIP + ' spreads from what was expected are pulled in, so one strange game can\'t make or break anyone.']
    ],
    'Win %': [
      ['How it\'s worked out', 'Wins divided by games, with a draw counting as half.'],
      ['Why OVR doesn\'t use it', 'Beating weak sides is easy. OVR uses Results instead: wins and losses against what was expected.']
    ],
    'Best rating': [['What it is', 'Your highest current FRSim rating across 1v1, 2v2 and 3v3. ' + notOvr]],
    'Peak rating': [['What it is', 'The highest FRSim rating you\'ve ever reached in that mode. ' + notOvr]],
    'Rating trend': [['What it is', 'How much your FRSim rating moved over your last 20 games in that mode. Above 0 means you\'re climbing. ' + notOvr]],
    'FRSim top 100': [
      ['What it is', 'Your place on FRSim\'s own top-100 board for that mode, which sorts by FRSim rating.'],
      ['Why it can differ', 'First Pick\'s boards sort by OVR instead, so the two orders can be different.']
    ],
    'Head-to-head': [['What it is', 'Your wins and losses against other drivers on the top boards, in recent ranked games. It shows how you do against strong opponents.']],
    'Win margin': [['What it is', 'How much you win or lose by on average, as a share of the points in the game. Above 0 means your side usually scores more.']],
    'Best win streak': [['What it is', 'Your longest run of ranked wins in a row in that mode, from the games on record.']],
    'MVP rate': [['What it is', 'How often FRSim named you MVP, out of the games with full score details. It means the most in 2v2 and 3v3.']],
    'Games sampled': [['What it is', 'Ranked games with both lineups known. Head-to-head and win margin come from these.']],
    'Replay fuel / game': [['What it is', 'Your alliance\'s average score per driver, from replays. Shown for reference.']],
    'Alliance points / driver': [['What it is', 'Your alliance\'s average score divided by its drivers. In team modes it shows the team, not you alone.']],
    'Team-adjusted': [['What it is', 'A score part from earlier seasons\' formula, based on teammate and opponent strength. Today\'s model uses Results and Win strength instead.']],
    'Carried check': [['What it is', 'An older team-mode adjustment from earlier seasons. Today the scoring fit and Win strength handle teammates.']],

    'Best robot': [['How it\'s picked', 'The robot with your highest Robot OVR: how you do with it compared with other drivers who use it. It needs 10+ games with that robot. See Robot OVR.']],
    'Best partner': [['How it\'s picked', 'The teammate you have the best record with in your recent team games.']],
    'Best against': [['How it\'s picked', 'The top driver you have the best record against in recent ranked games.']],
    'Worst against': [['How it\'s picked', 'The top driver you have the worst record against in recent ranked games.']],
    'vs you': [['How to read it', 'This driver\'s Overall OVR minus yours. +3 means they are 3 OVR above you.']],
    'Head-to-head record': [['What it is', 'Wins and losses against other top drivers in recent ranked games.']],

    'Tournament power': [['What it is', 'Tournament OVR. Earlier seasons used a different formula, so old seasons show that instead.']],
    'Points': [['How it works', 'Tournament points are a tally of results. Each win earns points, more against stronger alliances and in stronger events, and a top-4 finish adds a bonus. On an alliance, the captain gets the biggest share, then the 1st pick, then the 2nd. Tournament OVR is worked out from the games themselves: points added and stopped, and who wins.']],
    'Events': [['What it is', 'How many official tournaments you played.']],
    'Titles': [['What it is', 'Tournaments won. Winning the super finals of a split event counts as its own title, as on FRSim. Finals: lost in the final. Top 4: finished in the top 4. Role titles split your wins by role: captain, 1st pick or 2nd pick.']],
    'Roles': [['What it is', 'How often you were captain, 1st pick or 2nd pick. Being picked early means other captains rated you highly.']],
    'Qualifications': [['What it is', 'Qualification wins and losses. In quals, partners and opponents are random, so a strong record means you won with whoever you got.']],
    'Playoffs': [['What it is', 'Playoff wins and losses, where alliances are picked.']],
    'Own points / game': [['What it is', 'Your own points per qualification game, from the official standings, not your alliance\'s.']],
    'SOS': [['What it is', 'Strength of schedule: the average rating of your opponents. A high SOS makes a good record more impressive.']],
    'Partners': [['What it is', 'The average rating of your qualification partners. Higher means you had more help.']],
    'Difficulty': [['What it is', 'Opponents\' average rating minus partners\' average rating. A big plus means a tough draw.']],
    'Event rating': [['What it is', 'The rating used for a driver at an event: their rating in that mode, moved toward another mode if they rarely play it.']],
    'Comebacks': [['What it is', 'Playoff series won after losing the first game.']],
    'Clutch / upset wins': [['What it is', 'Clutch: won by under 3% of the points. Upset: beat a clearly stronger alliance.']],
    'Lower bracket': [['What it is', 'Wins and titles from the lower bracket, after losing once. A title from there means winning every series after a loss.']],
    'Field strength': [['What it is', 'How strong an event was: the average rating of its best 8 teams. Points from strong events count more.']],

    'Total record': [['What it is', 'All your ranked games in 1v1, 2v2 and 3v3 added up: wins-losses, then draws if any, from every season.']],
    'Total win %': [['What it is', 'Wins divided by games across all three modes, with a draw counting as half. OVR uses Results instead, which takes who you played into account.']],

    'Robot OVR': [
      ['How it\'s worked out', 'Robot OVR rates a driver with one robot, on one scale for every robot so robots can be compared. It mixes the driver\'s OVR (35%), their best score with the robot compared with other top drivers on it (30%), how much they play it (25%), and recent ranked wins with it (10%).'],
      ['Fair to small samples', 'Games played count on a log scale, so 1,000 games isn\'t ten times better than 100. Wins are pulled hard toward the driver\'s usual win rate, because FRSim keeps only the last 30 games.'],
      ['The scale', 'The second-best driver on the list sits near 99, and everyone else is placed below by how far behind they are. It needs 10+ games with the robot.']
    ],
    'Driver OVR': [['Why it\'s there', 'The driver\'s own OVR, so a great driver ranks above a lucky one on a robot\'s list. 35% of Robot OVR.']],
    'Games with it': [['What it is', 'Games played with this robot in every game type. In Robot OVR it counts on a log scale (25%).']],
    'Recent record': [['What it is', 'Ranked wins and losses with this robot in the last 30 ranked games, all FRSim keeps. Because it is so few games it counts only 10% of Robot OVR.']],
    'Best score': [['What it is', 'The driver\'s highest score with this robot.']],
    'Score vs field': [['What it is', 'That best score compared with top drivers on the same robot. 100% is typical. 30% of Robot OVR.']],

    '1v1 win chance': [
      ['How it\'s worked out', 'Both drivers\' 1v1 OVR counts 90% and FRSim rating 10%. The gap is turned into a chance: about 5 OVR apart makes the stronger driver a 3-in-4 favorite.'],
      ['Checked on real games', 'On recent archive games it picked the winner more often than the older mix of OVR, rating and head-to-head.']
    ],
    'Alliance OVR': [['How it\'s worked out', 'The average OVR of the three drivers, nudged a little for how well each pair has done together (chemistry).']]
  };
};
FS.deepFor = (name) => { if (!FS._deep) FS._deep = FS.deepText(); return FS._deep[name] || null; };
FS.deepId = (name) => 'stat-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// The in-depth panel for one stat: small headings over short paragraphs
FS.deepPanel = (name) => {
  const parts = FS.deepFor(name); if (!parts) return null;
  const box = document.createElement('div'); box.className = 'fp-deep'; box.hidden = true;
  for (const [h, t] of parts) { const s = document.createElement('section'); const b = document.createElement('h4'); b.textContent = h; const p = document.createElement('p'); p.textContent = t; s.append(b, p); box.append(s); }
  return box;
};
// Open How it works at one stat, with its in-depth part open (from a popup or a "Go more in depth" link)
FS.openDeep = (name) => {
  FS.closeHelp(); FS.go('about');
  setTimeout(() => {
    const card = document.getElementById(FS.deepId(name)); if (!card) return;
    const btn = card.querySelector('.fp-deepbtn'); if (btn && btn.getAttribute('aria-expanded') !== 'true') btn.click();
    card.scrollIntoView({ block: 'start', behavior: 'smooth' });
    card.classList.remove('fp-flash'); void card.offsetWidth; card.classList.add('fp-flash');
  }, 120);
};
document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-deep]'); if (!a) return; e.preventDefault(); FS.openDeep(a.dataset.deep); });


/* Tag every stat label on the page so it can be clicked (table headers get a small ? so sorting still works) */
FS.HELP_SEL = '.fs-big .k, .fs-part > span:first-child, .fs-kv dt, .fp-facts span, .fp-slot > .fs-muted:first-child, .fp-quick dt, th, .fp-wf-l';
// Tags help on everything under root (the whole page at start, then only what a draw just added: re-scanning the whole
// page after every draw cost about 0.4 s on a slow phone once the boards held 600+ drivers)
FS.tagHelp = (root = document) => {
  const els = root.querySelectorAll ? [...root.querySelectorAll(FS.HELP_SEL)] : [];
  if (root.matches && root.matches(FS.HELP_SEL)) els.push(root);
  els.forEach((el) => {
    if (el.dataset.helpDone) return; el.dataset.helpDone = '1';
    const label = el.tagName === 'TH' ? el.textContent : el.textContent;
    const h = FS.helpFor(label); if (!h) return;
    if (el.tagName === 'TH') {
      const q = document.createElement('button'); q.type = 'button'; q.className = 'fp-q'; q.textContent = '?'; q.setAttribute('aria-label', 'What is ' + label.trim() + '?'); q.dataset.help = label.trim();
      el.append(q);
    } else { el.classList.add('fp-help'); el.dataset.help = label.trim(); el.tabIndex = 0; el.setAttribute('role', 'button'); }
  });
};
FS.popHelp = (el) => {
  const h = FS.helpFor(el.dataset.help); if (!h) return;
  let pop = document.getElementById('fp-pop');
  if (!pop) { pop = document.createElement('div'); pop.id = 'fp-pop'; pop.className = 'fp-pop'; pop.setAttribute('role', 'dialog'); document.body.append(pop); }
  pop.replaceChildren();
  const b = document.createElement('b'); b.textContent = el.dataset.help.replace(/\s*\?$/, '');
  const p = document.createElement('p'); p.textContent = h.text;
  // The link opens this stat's longer explanation in How it works (every stat in the list has one)
  const more = document.createElement('a'); more.href = '#about'; more.className = 'fp-pop-more';
  if (FS.deepFor(h.name)) { more.textContent = 'Go more in depth →'; more.dataset.deep = h.name; }
  else { more.textContent = 'All stats explained'; more.addEventListener('click', (e) => { e.preventDefault(); FS.closeHelp(); FS.go('about'); }); }
  pop.append(b, p, more); pop.hidden = false;
  const r = el.getBoundingClientRect(); const w = Math.min(320, window.innerWidth - 24);
  pop.style.width = w + 'px';
  pop.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
  const below = r.bottom + 8, ph = pop.offsetHeight;
  pop.style.top = (below + ph < window.innerHeight - 8 ? below : Math.max(8, r.top - ph - 8)) + 'px';
  FS.helpEl = el;
};
FS.closeHelp = () => { const pop = document.getElementById('fp-pop'); if (pop) pop.hidden = true; FS.helpEl = null; };
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-help]');
  if (t) { e.stopPropagation(); e.preventDefault(); if (FS.helpEl === t) FS.closeHelp(); else FS.popHelp(t); return; }
  if (!e.target.closest('#fp-pop')) FS.closeHelp();
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') FS.closeHelp();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.fp-help')) { e.preventDefault(); FS.popHelp(e.target); }
});
window.addEventListener('scroll', () => FS.closeHelp(), { passive: true });
FS.helpQ = new Set();
new MutationObserver((recs) => {
  for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === 1) FS.helpQ.add(n);
  clearTimeout(FS.helpT); FS.helpT = setTimeout(() => { const q = [...FS.helpQ]; FS.helpQ.clear(); for (const n of q) if (n.isConnected) FS.tagHelp(n); }, 30);
}).observe(document.querySelector('.fs'), { childList: true, subtree: true });

/* "Every stat explained" in How it works: every group always open, a row of chips to jump to a group, and each stat on
   an even card (name, the short explanation, then "Go more in depth"). An opened card spans the full width so the longer
   text reads easily, and the other cards keep their places. */
dash.draw('glossary', (el) => {
  el.replaceChildren();
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const secs = [...new Set(FS.HELP_LIST.map((x) => x[0]))];
  const nav = document.createElement('nav'); nav.className = 'fp-gloss-nav'; nav.setAttribute('aria-label', 'Stat groups');
  el.append(nav);
  for (const s of secs) {
    const id = 'gloss-' + slug(s), list = FS.HELP_LIST.filter((x) => x[0] === s);
    const chip = document.createElement('a'); chip.href = '#about'; chip.textContent = s;
    chip.addEventListener('click', (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    nav.append(chip);
    const sec = document.createElement('section'); sec.className = 'fp-gloss-sec'; sec.id = id;
    const h = document.createElement('h3'); h.className = 'fp-gloss-h'; h.textContent = s;
    const n = document.createElement('small'); n.textContent = FS.plural(list.length, 'stat'); h.append(n);
    const grid = document.createElement('div'); grid.className = 'fp-gloss-grid';
    for (const [, name, text] of list) {
      const card = document.createElement('article'); card.className = 'fp-gloss-card'; card.id = FS.deepId(name);
      const t = document.createElement('h4'); t.textContent = name;
      const p = document.createElement('p'); p.textContent = text;
      card.append(t, p);
      const deep = FS.deepPanel(name);
      if (deep) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-deepbtn'; b.setAttribute('aria-expanded', 'false'); b.textContent = 'Go more in depth';
        b.addEventListener('click', () => { const open = deep.hidden; deep.hidden = !open; card.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open)); b.textContent = open ? 'Show less' : 'Go more in depth'; });
        card.append(b, deep);
      }
      grid.append(card);
    }
    sec.append(h, grid); el.append(sec);
  }
});
/* Best with each robot. Robot OVR = the driver's OVR (35%) + ranked wins with that robot, pulled toward the driver's
   usual win rate so small samples can't top the list (10%) + best score with it vs other drivers on the same robot (30%)
   + how much they play it (25%). Put on the same 99 scale for every robot, so robots can be compared. 10+ games to count. */
FS.rbMode = 'all';
FS.robotScores = (mode) => {
  FS.rbCache = FS.rbCache || {};
  if (FS.rbCache[mode]) return FS.rbCache[mode];
  const st = (a) => { const v = a.filter((x) => x != null && isFinite(x)); if (!v.length) return [0, 1]; const mu = v.reduce((s, x) => s + x, 0) / v.length; return [mu, Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / v.length) || 1]; };
  const P = {}; for (const p of FS.rows('players')) P[p.player] = p;
  const ks = mode === 'all' ? ['1v1', '2v2', '3v3'] : [mode + 'v' + mode];
  const pk = mode === 'all' ? ['m1_', 'm2_', 'm3_'] : ['m' + mode + '_'];
  const rows = [];
  for (const r of FS.rows('robots')) {
    const p = P[r.player]; if (!p || (r.timesPlayed || 0) < 10) continue;
    const skill = mode === 'all' ? p.overall : p['m' + mode + '_skill']; if (skill == null) continue;
    let w = 0, l = 0; for (const k of ks) { w += r['w' + k] || 0; l += r['l' + k] || 0; }
    const fw = pk.map((k) => p[k + 'fairWinPct']).filter((x) => x != null); const p0 = fw.length ? fw.reduce((a, b) => a + b, 0) / fw.length / 100 : 0.5;
    rows.push({ player: p.player, robot: r.robot, games: r.timesPlayed, w, l, rankedGames: w + l, winPct: w + l ? Math.round(1000 * w / (w + l)) / 10 : null,
      personalBest: r.personalBest, pbVsField: r.pbVsField, driverOvr: skill,
      f: { skill, win: (w + 30 * p0) / (w + l + 30), scoring: r.pbVsField, usage: Math.log1p(r.timesPlayed) } });
  }
  // FRSim keeps only each driver's last 30 games, so the win record with a robot is a tiny sample: it counts 10% and is
  // pulled hard toward the driver's usual win rate. Driver skill, scores with the robot and games with it carry the rest.
  const W = { skill: 0.35, win: 0.10, scoring: 0.30, usage: 0.25 };
  const Z = {}; for (const f in W) Z[f] = st(rows.map((x) => x.f[f]));
  for (const x of rows) { let s = 0, ws = 0; for (const f in W) { const v = x.f[f]; if (v == null) continue; s += W[f] * (v - Z[f][0]) / Z[f][1]; ws += W[f]; } x.raw = s / ws; }
  const v = rows.map((x) => x.raw).sort((a, b) => b - a); const [, sd] = st(v); const anchor = v[Math.min(1, v.length - 1)];
  for (const x of rows) x.robotOvr = Math.max(40, Math.min(99, Math.round(99 - 6.5 * (anchor - x.raw) / sd)));
  FS.rbCache[mode] = rows; return rows;
};
// Each driver's rows for a mode, best Robot OVR first, and one row by driver and robot: lookups for one driver were a scan
// of every robot row, done for every driver on the boards
FS.robotIndex = (mode) => {
  FS.rbIndex = FS.rbIndex || {};
  if (FS.rbIndex[mode]) return FS.rbIndex[mode];
  const byPlayer = new Map(), byPair = new Map();
  for (const x of FS.robotScores(mode)) {
    if (!byPlayer.has(x.player)) byPlayer.set(x.player, []);
    byPlayer.get(x.player).push(x);
    const key = x.player + '\u0001' + x.robot; if (!byPair.has(key)) byPair.set(key, x);
  }
  // Stable sort keeps the first of equal Robot OVRs, as the filter-then-sort did
  for (const L of byPlayer.values()) L.sort((a, b) => b.robotOvr - a.robotOvr);
  return (FS.rbIndex[mode] = { byPlayer, byPair });
};
FS.robotList = () => {
  const by = {}; for (const x of FS.robotScores('all')) (by[x.robot] = by[x.robot] || []).push(x);
  return Object.entries(by).map(([name, L]) => ({ name, drivers: L.length })).sort((a, b) => b.drivers - a.drivers || a.name.localeCompare(b.name));
};
/* One best robot everywhere: the robot with the driver's highest Robot OVR (the top of their list on the Robots page)
   for that mode ('m1_'/'m2_'/'m3_' or 'all'). Falls back to the saved pick when they have no robot with 10+ games. */
FS.bestRobotOf = (p, k) => {
  if (!p) return null; const mode = k === 'all' ? 'all' : String(k).charAt(1);
  const top = (FS.robotIndex(mode).byPlayer.get(p.player) || [])[0];
  return top ? top.robot : (k === 'all' ? null : p[k + 'bestRobot'] || null);
};
/* A driver's robots, best first by Robot OVR (all modes), each with its Robot OVR per mode. Robots under 10 games have
   no Robot OVR and follow in the collector's order. Used by the profile's robot table and "your robots". */
FS.robotsOf = (p) => {
  const ovr = (mode, robot) => (FS.robotIndex(mode).byPair.get(p.player + '\u0001' + robot) || {}).robotOvr ?? null;
  return FS.rows('robots').filter((r) => r.player === p.player)
    .map((r) => ({ ...r, ovr: ovr('all', r.robot), ovr1: ovr('1', r.robot), ovr2: ovr('2', r.robot), ovr3: ovr('3', r.robot) }))
    .sort((a, b) => (b.ovr ?? -1) - (a.ovr ?? -1) || a.pick - b.pick);
};
FS.fillRobots = () => {
  document.querySelectorAll('#rb-pick').forEach((sel) => {
    const list = FS.robotList(); if (!list.length) return;
    if (!FS.rbSel || !list.some((r) => r.name === FS.rbSel)) {
      const me = FS.find && FS.find(FS.me); const mine = me && FS.bestRobotOf(me, 'all');
      FS.rbSel = list.some((r) => r.name === mine) ? mine : list[0].name;
    }
    sel.replaceChildren(...list.map((r) => { const o = new Option(r.name + ' · ' + r.drivers + ' drivers', r.name); o.selected = r.name === FS.rbSel; return o; }));
  });
};
/* Your robots: every robot you've played 10+ games with, your Robot OVR on it and where you rank among its drivers */
dash.draw('rb-mine', (el) => {
  el.replaceChildren(); const me = FS.find && FS.find(FS.me);
  if (!me) { el.hidden = true; return; } el.hidden = false;
  const all = FS.robotScores(FS.rbMode);
  const mine = all.filter((x) => x.player === me.player).sort((a, b) => b.robotOvr - a.robotOvr);
  const h = document.createElement('h3'); h.textContent = 'Your robots' + (FS.rbMode === 'all' ? '' : ' · ' + FS.rbMode + 'v' + FS.rbMode);
  const best = FS.bestRobotOf(me, FS.rbMode === 'all' ? 'all' : 'm' + FS.rbMode + '_');
  const p = document.createElement('p'); p.className = 'fs-muted'; p.textContent = 'Best first, by your Robot OVR on each.' + ' Click a robot to see all its drivers.';
  el.append(h, p);
  if (!mine.length) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'You need 10+ games with a robot to be ranked on it.'; el.append(m); return; }
  const list = document.createElement('div'); list.className = 'fp-board fp-myrobots';
  for (const x of mine) {
    const drivers = all.filter((y) => y.robot === x.robot).sort((a, b) => b.robotOvr - a.robotOvr);
    const rank = drivers.findIndex((y) => y.player === me.player) + 1;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-dpick' + (x.robot === FS.rbSel ? ' team' : '');
    const n = document.createElement('span'); n.className = 'nm'; n.textContent = x.robot + (x.robot === best ? ' · Your best' : '');
    const s = document.createElement('span'); s.className = 'sm'; s.textContent = '#' + rank + ' of ' + drivers.length + ' · ' + FS.fmt(x.games) + ' games';
    const who = document.createElement('span'); who.className = 'who'; who.append(n, s);
    b.append(who, FS.heat(x.robotOvr, true));
    b.addEventListener('click', () => { FS.rbSel = x.robot; document.querySelectorAll('#rb-pick').forEach((sel) => { sel.value = x.robot; }); dash.draw('rb-mine'); dash.draw('rb-sum'); dash.draw('rb-body'); });
    list.append(b);
  }
  el.append(list);
});
dash.draw('rb-sum', (el) => {
  el.replaceChildren(); if (!FS.rows('players').length) return;
  const L = FS.robotScores(FS.rbMode).filter((x) => x.robot === FS.rbSel).sort((a, b) => b.robotOvr - a.robotOvr);
  const head = document.createElement('div'); head.className = 'fs-you-top';
  const nb = FS.nameBlock(FS.rbMode === 'all' ? 'Robot · all modes' : 'Robot · ' + FS.rbMode + 'v' + FS.rbMode, FS.rbSel || '—'); head.append(nb);
  if (!L.length) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'No ranked drivers with 10+ games on this robot in this mode.'; el.append(head, m); return; }
  const top = L[0]; const games = L.reduce((s, x) => s + (x.games || 0), 0);
  FS.big(head, 'Best driver with this robot', top.player, 'Robot OVR ' + top.robotOvr, 'player', top.player);
  FS.big(head, 'Drivers', String(L.length), FS.fmt(games) + ' games played on it', 'drivers', top.player);
  const me = L.findIndex((x) => x.player === FS.me);
  if (FS.me) FS.big(head, 'You', me >= 0 ? '#' + (me + 1) : '—', me >= 0 ? 'Robot OVR ' + L[me].robotOvr + ' of ' + L.length + ' drivers' : 'not enough games on this robot', 'player', FS.me);
  el.append(head);
});
dash.draw('rb-body', (tb) => {
  tb.replaceChildren(); if (!FS.rows('players').length) return;
  const L = FS.robotScores(FS.rbMode).filter((x) => x.robot === FS.rbSel).sort((a, b) => b.robotOvr - a.robotOvr || b.raw - a.raw);
  L.forEach((x, i) => { x.rank = i + 1; });
  for (const x of FS.sorted(L, 'rb-body', 'rank', 'asc')) {
    const tr = document.createElement('tr'); if (x.player === FS.me) tr.classList.add('me');
    const td = (v, n) => { const c = document.createElement('td'); if (n) c.className = 'n'; if (v instanceof Node) c.append(v); else c.textContent = v == null || v === '' ? '—' : v; tr.append(c); };
    td(x.rank, 1); td(x.player);
    { const c = document.createElement('td'); const w = document.createElement('span'); w.className = 'fs-sk'; w.append(FS.heat(x.robotOvr, true), FS.avgBar(x.robotOvr, FS.color({ player: x.player }))); c.append(w); tr.append(c); }
    td(FS.heat(x.driverOvr, true), 1); td(FS.fmt(x.games), 1); td(x.rankedGames ? x.w + '-' + x.l : null, 1);
    td(x.winPct == null ? null : x.winPct + '%', 1); td(x.personalBest == null ? null : FS.fmt(x.personalBest), 1); td(x.pbVsField == null ? null : x.pbVsField + '%', 1);
    tb.append(tr);
  }
});

/* Records: wins-losses(-draws) and win % per mode and in total, all seasons added together */
FS.recStr = (w, l, d) => (w || l || d ? (w || 0) + '-' + (l || 0) + (d ? '-' + d : '') : '—');
/* Live tournament (Dec 5, the owner): each division of an official tournament that is on now, ranked by Live OVR: the
   driver's OVR in the event's mode (Overall if they have none there, 75 if no OVR at all), moved a little by how they
   play at this event. Event form is own points (60%) and win rate (40%) above or below what the driver's OVR predicts in
   the division, capped at 2 spreads; it moves the OVR by up to 2 x FS.LIVE_SHIFT x games / (games + 3), about 4.6 after 10 qualification matches. The
   standings come with each collection (meta.live); FRSim doesn't let other sites read events from the browser. */
FS.LIVE_STALE = 90 * 60e3;
// How far event form can move Live OVR: SHIFT x form (capped at 2 spreads) x games / (games + 3). The owner asked for more
// than the first 2 / (games + 4), within reason: about 4.6 at most after 10 quals, 2 after 2 games for a standout.
FS.LIVE_SHIFT = 3 * FS.OVR_STRETCH;   // 3 on the saved scale, times the display stretch
/* Fast refresh (the owner: refresh only the event, faster): during an event the workflow live.yml reads just the event
   every 90 seconds and pushes live.json to the live-data branch; the page reads it from GitHub's raw file host (which
   other sites may read) every 2 minutes while an event is on, every 10 minutes otherwise. The newer of that file and
   the collection's meta.live wins. */
FS.LIVE_URL = 'https://raw.githubusercontent.com/DavidCui5829/firstpick/live-data/live.json';
FS.LIVE_API = 'https://api.github.com/repos/DavidCui5829/firstpick/contents/live.json?ref=live-data';
FS.liveEvent = () => {
  const ok = (L) => L && Array.isArray(L.divisions) && L.divisions.length && Date.now() - L.at < FS.LIVE_STALE;
  const a = FS.meta() && FS.meta().live, b = FS.liveData;
  // The live-data file carries the schedule and bracket, the collection's copy doesn't: it wins unless 15+ minutes older
  if (ok(b) && (!ok(a) || b.at > a.at - 15 * 60e3)) return b;
  return [a, b].filter(ok).sort((x, y) => y.at - x.at)[0] || null;
};
FS.liveFetch = async () => {
  try {
    // GitHub's API serves the branch's current file (the raw host keeps a copy up to 5 minutes and ignores ?t=); the raw
    // host is the fallback (the API allows 60 reads an hour per visitor)
    let r = await fetch(FS.LIVE_API, { cache: 'no-store', headers: { Accept: 'application/vnd.github.raw+json' } }).catch(() => null);
    if (!r || !r.ok) r = await fetch(FS.LIVE_URL + '?t=' + Math.floor(Date.now() / 60e3), { cache: 'no-store' });
    if (r.ok) { const j = await r.json(); const was = FS.liveData && FS.liveData.at; FS.liveData = (j && j.live) || null; if ((FS.liveData && FS.liveData.at) !== was) { FS.liveMark(); FS.drawIfSeen('live'); FS.drawIfSeen('home-live'); } }
  } catch (e) { /* no network or no file yet: the collection's copy still counts */ }
  setTimeout(FS.liveFetch, FS.liveEvent() ? 120e3 : 600e3);
};
FS.liveRank = (div, size) => {
  const k = 'm' + size + '_skill', rows = div.drivers.map((d) => {
    const p = FS.find(d.name), base = p ? (p[k] ?? p.overall ?? p.rankedOverall ?? null) : null;
    return { ...d, p, base, own: d.avgOwn != null ? d.avgOwn : d.avgScore };
  });
  /* Form is play above or below what each driver's OVR predicts, so a top driver scoring their usual high points isn't
     boosted twice: own points and win rate are each fit on OVR over the division (least squares), and form is the
     leftover in spreads, own points 60% and win rate 40%, capped at 2. Own points are FRSim's avgOwn; a driver without
     one (absent, a stand-in) gets no own-points part, and the rest keep theirs. A driver with no OVR counts as 75. */
  const ok = rows.filter((r) => r.played > 0), mB = 75;
  for (const r of rows) { r.own = r.avgOwn; r.winPct = r.played ? (r.wins + 0.5 * r.ties) / r.played : null; }
  const fit = (val) => {
    const pts = ok.filter((r) => val(r) != null).map((r) => [r.base ?? mB, val(r), r.played]);
    if (pts.length < 5) return null;
    const W = pts.reduce((a, p) => a + p[2], 0), mx = pts.reduce((a, p) => a + p[0] * p[2], 0) / W, my = pts.reduce((a, p) => a + p[1] * p[2], 0) / W;
    const sxx = pts.reduce((a, p) => a + p[2] * (p[0] - mx) ** 2, 0), b = sxx ? pts.reduce((a, p) => a + p[2] * (p[0] - mx) * (p[1] - my), 0) / sxx : 0;
    const res = (r) => val(r) - (my + b * ((r.base ?? mB) - mx)), sd = Math.sqrt(pts.reduce((a, p) => a + p[2] * (p[1] - (my + b * (p[0] - mx))) ** 2, 0) / W) || 1;
    return (r) => res(r) / sd;
  };
  const zOwnOf = fit((r) => r.own), zWinOf = fit((r) => r.winPct);
  for (const r of rows) {
    const zOwn = r.played && r.own != null && zOwnOf ? zOwnOf(r) : 0, zWin = r.played && zWinOf ? zWinOf(r) : 0;
    const form = Math.max(-2, Math.min(2, 0.6 * zOwn + 0.4 * zWin));
    r.adj = Math.round(10 * FS.LIVE_SHIFT * form * r.played / (r.played + 3)) / 10;
    r.live = Math.round(10 * ((r.base ?? 75) + r.adj)) / 10;
  }
  return rows.sort((a, b) => b.live - a.live || (a.rank ?? 999) - (b.rank ?? 999) || a.name.localeCompare(b.name));
};
/* Cross out (the owner): a box by each driver on the Live view, for scouting during alliance selection. Kept in this
   browser only, per event (localStorage), and read back on every refresh. */
FS.liveCrossKey = (id) => 'fp-live-cross-' + id;
FS.liveCrossed = (id) => { try { return new Set(JSON.parse(localStorage.getItem(FS.liveCrossKey(id)) || '[]')); } catch (e) { return new Set(); } };
FS.liveCrossSave = (id, set) => { try { localStorage.setItem(FS.liveCrossKey(id), JSON.stringify([...set])); } catch (e) { /* private window: crosses last until reload */ } };
/* Division pick (the owner, Dec 12: four divisions side by side was too crowded): one division at a time, or all.
   Kept per event in this browser; a first visit opens the viewer's own division (their username), else the first. */
FS.livePicks = {};
FS.livePick = (id) => { try { return localStorage.getItem('fp-live-div-' + id) || FS.livePicks[id] || null; } catch (e) { return FS.livePicks[id] || null; } };
FS.livePickSave = (id, v) => { FS.livePicks[id] = v; try { localStorage.setItem('fp-live-div-' + id, v); } catch (e) { /* private window: kept until reload */ } };
// How old the standings are, refreshed every 30 seconds while the Live view is open; past 8 minutes it says so
FS.liveAgeText = (at) => {
  const m = Math.max(0, Math.floor((Date.now() - at) / 60e3));
  return { stale: m >= 8, text: (m < 1 ? 'Standings from less than a minute ago' : 'Standings from ' + m + (m === 1 ? ' minute' : ' minutes') + ' ago') + (m >= 8 ? '. FRSim may be slow to report; this page keeps checking.' : '.') };
};
setInterval(() => {
  const el = document.getElementById('live-age'), L = FS.liveEvent && FS.liveEvent();
  if (!el || !L) return; const a = FS.liveAgeText(L.at); el.textContent = a.text; el.classList.toggle('fp-lv-stale', a.stale);
}, 30e3);
/* Shortlist (Dec 12, from FRC pick-list practice): a star by each driver, kept per event in this browser like the
   crosses; the list can be filtered to starred drivers and copied as text for Discord. */
FS.liveStarKey = (id) => 'fp-live-star-' + id;
FS.liveStarred = (id) => { try { return new Set(JSON.parse(localStorage.getItem(FS.liveStarKey(id)) || '[]')); } catch (e) { return new Set(FS.liveStarMem && FS.liveStarMem[id] || []); } };
FS.liveStarSave = (id, set) => { FS.liveStarMem = FS.liveStarMem || {}; FS.liveStarMem[id] = [...set]; try { localStorage.setItem(FS.liveStarKey(id), JSON.stringify([...set])); } catch (e) { /* private window */ } };
FS.liveShow = 'all';   // all | star | nocross
FS.liveTab = 'standings';   // standings | matches
/* Match chances (Dec 12, calibrated on 1,795 decided qualification matches of 7 official tournaments, each tournament
   predicted from a fit on the others). The plain OVR gap on the ranked predictor's scale was far too sure in tournaments:
   said 85% and right 67%, said 94% and right 79%; log loss 0.694, a coin flip's level. Now a logistic on three gaps
   between the alliances' averages: OVR in the event's mode (a driver with none counts as the division's average known OVR
   less 12; 38% of slots had none), alliance score so far in this event (in spreads of the division's scores so far), and
   win rate so far, both shrunk by games / (games + 16). Out of sample: log loss 0.538, Brier 0.182, 71.2% right; said
   85% right 86%, said 94% right 92%. Each finished match is predicted only from the matches before it, so the "Called"
   check can't use its own result; upcoming ones use every finished match. Weights from the fit on all 7 events; the OVR
   weight is per point on the 3v3 scale and is scaled by OVR_LOGIT for other sizes. 
   Since Dec 20 (the owner: is Overall more accurate?) the OVR part is each driver's Overall (ranked and tournament), not
   the event's mode: on 845 decided qualification matches of Subzero, Corgi Cup and Dolphin Deep Dive, each driver's OVRs
   from the day before the event and Tournament OVR as saved before it, each event predicted from a fit on the others,
   log loss 0.5054 -> 0.4941, right 74.2% -> 75.3% (lower log loss in all three events; better in 94% of 2,000 match
   resamples). Ranked OVR alone did about as well (0.4950); Tournament OVR alone worse (0.5485). Weights refit on all three
   events; the new-driver gap stays 12 (6-18 tried). */
FS.LIVE_W = { base: 0.2016, score: 5.8637, win: 2.3746, newGap: 12, K: 16 };
FS.liveModelCache = new Map();
FS.liveModel = (div, size) => {
  const ms = (div.matches || []).filter((m) => m.result && m.score).sort((a, b) => a.n - b.n);
  const key = div.id + ':' + size + ':' + ms.length + ':' + ms.map((m) => m.score.join('-')).join(',');
  if (FS.liveModelCache.has(key)) return FS.liveModelCache.get(key);
  const W = FS.LIVE_W, k = 'm' + size + '_', baseMap = new Map();
  // Overall OVR (Dec 20); the mode OVR only for a driver with no Overall
  const baseOf = (n) => { const l = n.toLowerCase(); if (!baseMap.has(l)) { const p = FS.find(n); baseMap.set(l, p ? (p.overallLin ?? FS.linear(p.overall) ?? p.rankedLin ?? p[k + 'predLin'] ?? FS.linear(p[k + 'predSkill'] ?? p[k + 'skill']) ?? null) : null); } return baseMap.get(l); };
  const known = (div.drivers || []).map((d) => baseOf(d.name)).filter((v) => v != null);
  const newBase = (known.length ? known.reduce((a, b) => a + b, 0) / known.length : 75) - W.newGap;
  const wb = W.base * FS.OVR_LOGIT[3] / (FS.OVR_LOGIT[size] || FS.OVR_LOGIT[3]);
  const st = new Map(); let sSum = 0, sSq = 0, sN = 0;
  const get = (n) => { const l = n.toLowerCase(); if (!st.has(l)) st.set(l, { g: 0, w: 0, s: 0 }); return st.get(l); };
  const p = (red, blue) => {
    if (!red.length || !blue.length) return 0.5;
    const mu = sN ? sSum / sN : 0, sd = sN > 5 ? Math.sqrt(Math.max(1, sSq / sN - mu * mu)) : 1;
    const side = (names) => {
      let b = 0, z = 0, w = 0;
      for (const n of names) {
        const x = get(n), bv = baseOf(n), sh = x.g / (x.g + W.K);
        b += bv != null ? bv : newBase;
        z += (x.g && sN > 5 ? (x.s / x.g - mu) / sd : 0) * sh;
        w += ((x.g ? x.w / x.g : 0.5) - 0.5) * sh;
      }
      return [b / names.length, z / names.length, w / names.length];
    };
    const a = side(red), c = side(blue);
    return 1 / (1 + Math.exp(-(wb * (a[0] - c[0]) + W.score * (a[1] - c[1]) + W.win * (a[2] - c[2]))));
  };
  const before = new Map();
  for (const m of ms) {
    before.set(m.n, p(m.red, m.blue));
    for (const [i, names] of [[0, m.red], [1, m.blue]]) for (const n of names) {
      const x = get(n); x.g++; x.s += m.score[i]; x.w += m.result === 'tie' ? 0.5 : (m.result === 'a') === (i === 0) ? 1 : 0;
    }
    for (const sc of m.score) { sSum += sc; sSq += sc * sc; sN++; }
  }
  const out = { p, before };
  FS.liveModelCache.set(key, out); if (FS.liveModelCache.size > 40) FS.liveModelCache.delete(FS.liveModelCache.keys().next().value);
  return out;
};
FS.liveMe = () => (FS.me || '').toLowerCase();
FS.liveIsMe = (name, rowsByName) => { const r = rowsByName.get(name.toLowerCase()); const me = FS.liveMe(); return !!me && (name.toLowerCase() === me || (r && r.p && r.p.player.toLowerCase() === me)); };
FS.liveMark = () => { const on = !!FS.liveEvent(); document.querySelectorAll('.fp-livebtn').forEach((b) => { b.hidden = !on; }); if (on) FS.thumbs(); };
// Home: a card at the top while a tournament is on, with the top drivers so far and a link to the Live view
/* Projected final event rank (Dec 12, the owner: the event's own ranking, not OVR, from the match predictions).
   FRSim ranks qualification by average ranking points, ties by average score; a match gives 3 RP for a win, 1 for a
   tie, plus 1 per bonus (auto, energized, supercharged), checked on all 544 finished Corgi Cup results. Every
   remaining qualification match is played out N times: the winner by First Pick's match chance (FS.liveModel), each of the three
   bonuses by the alliance's average bonus rate (a driver's bonus RP so far, pulled toward the division's rate by 3
   matches). Returns each driver's average final rank and chance of a top-8 (alliance captain) finish. A fixed seed per
   standings update keeps the numbers still between redraws. */
/* Playoffs (Dec 12, the owner: predictions through the playoffs once alliances form). FRSim's alliances (captain and
   picks) and bracket series (each side a seed, or the winner or loser of another series; best of 1, finals best of 3).
   Each series still to play is played out 4,000 times with the match chance from FS.liveModel on the alliances' drivers
   (form from the whole qualification), games already won kept. Before FRSim posts the bracket, an 8-alliance double
   elimination like the earlier official events' is assumed. Returns each alliance's title and final chances and each
   series' chance for side a when both sides are known. */
FS.LIVE_DE8 = [['w1-1', 'w', 'Upper quarterfinal', { seed: 1 }, { seed: 8 }], ['w1-2', 'w', 'Upper quarterfinal', { seed: 4 }, { seed: 5 }], ['w1-3', 'w', 'Upper quarterfinal', { seed: 2 }, { seed: 7 }], ['w1-4', 'w', 'Upper quarterfinal', { seed: 3 }, { seed: 6 }],
  ['l1-1', 'l', 'Lower round 1', { loserOf: 'w1-1' }, { loserOf: 'w1-2' }], ['l1-2', 'l', 'Lower round 1', { loserOf: 'w1-3' }, { loserOf: 'w1-4' }],
  ['w2-1', 'w', 'Upper semifinal', { winnerOf: 'w1-1' }, { winnerOf: 'w1-2' }], ['w2-2', 'w', 'Upper semifinal', { winnerOf: 'w1-3' }, { winnerOf: 'w1-4' }],
  ['l2-1', 'l', 'Lower round 2', { winnerOf: 'l1-1' }, { loserOf: 'w2-2' }], ['l2-2', 'l', 'Lower round 2', { winnerOf: 'l1-2' }, { loserOf: 'w2-1' }],
  ['l3-1', 'l', 'Lower round 3', { winnerOf: 'l2-1' }, { winnerOf: 'l2-2' }], ['w3-1', 'w', 'Upper final', { winnerOf: 'w2-1' }, { winnerOf: 'w2-2' }],
  ['l4-1', 'l', 'Lower final', { winnerOf: 'l3-1' }, { loserOf: 'w3-1' }], ['gf1', 'gf', 'Grand final', { winnerOf: 'w3-1' }, { winnerOf: 'l4-1' }, 3]]
  .map(([id, bracket, label, a, b, bestOf]) => ({ id, bracket, label, a, b, bestOf: bestOf || 1, games: [], result: null, assumed: true }));
FS.livePlayoffCache = new Map();
FS.livePlayoffs = (div, size) => {
  const sel = div.selection, als = sel && (sel.alliances || []).filter((a) => a && a.captain);
  if (!als || !als.length || (!sel.done && !div.bracket)) return null;
  const series = div.bracket && (div.bracket.series || []).length ? div.bracket.series : als.length === 8 ? FS.LIVE_DE8 : null;
  if (!series) return null;
  const key = div.id + ':' + JSON.stringify(als) + JSON.stringify(series.map((s) => [s.id, s.teamA, s.teamB, s.games, s.result])) + ':' + (div.matches || []).filter((m) => m.result).length;
  if (FS.livePlayoffCache.has(key)) return FS.livePlayoffCache.get(key);
  const model = FS.liveModel(div, size);
  const byN = new Map(als.map((a) => [a.n, { n: a.n, members: [a.captain, ...(a.picks || [])] }]));
  const teamN = (t) => { const m = /(\d+)$/.exec(t || ''); return m ? Number(m[1]) : null; };
  const pCache = new Map();
  const pOf = (x, y) => { const k = x + ':' + y; if (!pCache.has(k)) pCache.set(k, x && y && byN.has(x) && byN.has(y) ? model.p(byN.get(x).members, byN.get(y).members) : 0.5); return pCache.get(k); };
  const need = (s) => Math.floor((s.bestOf || 1) / 2) + 1;
  const fed = new Set(series.flatMap((s) => [s.a, s.b]).filter(Boolean).map((v) => v.winnerOf).filter(Boolean));
  const final = series.find((s) => !fed.has(s.id)) || series[series.length - 1];
  const finalSides = new Set([final.id]);
  const seat = (s, side, out) => { const t = side === 'a' ? s.teamA : s.teamB; if (t) return teamN(t); const src = s[side]; if (!src) return null; if (src.seed != null) return byN.has(src.seed) ? src.seed : null; if (src.winnerOf) return out.get(src.winnerOf) ? out.get(src.winnerOf).w : null; if (src.loserOf) return out.get(src.loserOf) ? out.get(src.loserOf).l : null; return null; };
  const ids = new Map(series.map((s) => [s.id, s]));
  // play order: a series after the series it takes winners or losers from
  const order = [], done = new Set();
  const visit = (s) => { if (done.has(s.id)) return; done.add(s.id); for (const v of [s.a, s.b]) { const d = v && (v.winnerOf || v.loserOf); if (d && ids.has(d)) visit(ids.get(d)); } order.push(s); };
  series.forEach(visit);
  let seed = 0; for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const N = 4000, title = new Map(), fin = new Map(), reach = new Map(series.map((s) => [s.id, new Map()]));
  for (let k = 0; k < N; k++) {
    const out = new Map();
    for (const s of order) {
      const a = seat(s, 'a', out), b = seat(s, 'b', out);
      let w;
      if (s.result === 'a' || s.result === 'b') w = s.result === 'a' ? a : b;
      else if (a == null || b == null) w = a ?? b;
      else {
        let wa = (s.games || []).filter((g) => g.winner === 'a').length, wb = (s.games || []).filter((g) => g.winner === 'b').length; const p = pOf(a, b), n = need(s);
        while (wa < n && wb < n) { if (rnd() < p) wa++; else wb++; }
        w = wa >= n ? a : b;
      }
      out.set(s.id, { w, l: w === a ? b : a });
      if (s === final) { if (w != null) title.set(w, (title.get(w) || 0) + 1); for (const x of [a, b]) if (x != null) fin.set(x, (fin.get(x) || 0) + 1); }
    }
  }
  const res = {
    final, ids,
    alliances: [...byN.values()].map((a) => ({ ...a, title: (title.get(a.n) || 0) / N, final: (fin.get(a.n) || 0) / N })),
    series: order.map((s) => { const a = seat(s, 'a', new Map()), b = seat(s, 'b', new Map()); return { s, a, b, p: a != null && b != null ? pOf(a, b) : null }; }),
    seatNow: (s) => { const out = new Map(); for (const x of order) { if (x === s) break; if (x.result === 'a' || x.result === 'b') { const a = seat(x, 'a', out), b = seat(x, 'b', out); out.set(x.id, x.result === 'a' ? { w: a, l: b } : { w: b, l: a }); } } return [seat(s, 'a', out), seat(s, 'b', out)]; },
    pOf, assumed: !div.bracket
  };
  FS.livePlayoffCache.set(key, res); if (FS.livePlayoffCache.size > 20) FS.livePlayoffCache.delete(FS.livePlayoffCache.keys().next().value);
  return res;
};
FS.livePlayoffView = (box, div, byName, size, stars) => {
  const swiss = /swiss/i.test(String(div.bracket?.format || ''));
  const P = swiss ? null : FS.livePlayoffs(div, size);
  const alliances = (div.selection?.alliances || []).filter(a => a && a.captain)
    .map(a => ({ n: a.n, members: [a.captain, ...(a.picks || [])] }));
  const series = swiss ? (div.bracket?.series || []) : P ? P.series.map(x => x.s) : [];
  const el = (tag, cls, text) => {
    const n = document.createElement(tag); n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  if (!series.length) {
    if (alliances.length) FS.livePlayoffAlliances(box, alliances, byName, stars, null);
    else box.append(el('p', 'fs-muted', 'Alliances have not been selected yet.'));
    return;
  }
  const byAlliance = new Map(alliances.map(a => [a.n, a.members]));
  const ids = new Map(series.map(s => [s.id, s]));
  const parse = s => {
    const m = /^([wl])(\d+)-(\d+)$/i.exec(String(s.id));
    return m ? { kind: m[1].toLowerCase(), round: +m[2], slot: +m[3] } : { kind: 'f', round: 1, slot: 1 };
  };
  const ordered = [...series].sort((a,b) => {
    const x = parse(a), y = parse(b);
    const rank = v => v.kind === 'f' ? 1e6 : 2 * (v.round - 1) + (v.kind === 'l' ? 1 : 0);
    return rank(x) - rank(y) || x.slot - y.slot;
  });
  const numbers = new Map(ordered.map((s,i) => [s.id, i + 1]));
  const matchName = id => numbers.has(id) ? 'M' + numbers.get(id) : String(id);
  const teamN = t => { const m = /(\d+)$/.exec(String(t || '')); return m ? Number(m[1]) : null; };
  const source = v => v?.seed != null ? 'Alliance ' + v.seed : v?.winnerOf ? 'Winner of ' + matchName(v.winnerOf) : v?.loserOf ? 'Loser of ' + matchName(v.loserOf) : 'To be decided';
  const seats = s => P ? P.seatNow(s) : [teamN(s.teamA) ?? s.a?.seed ?? null, teamN(s.teamB) ?? s.b?.seed ?? null];
  const cardFor = s => {
    const card = el('article', 'fp-br-match' + (s.playing ? ' playing' : '') + (s.result ? ' finished' : ''));
    const head = el('div', 'fp-br-head');
    head.append(el('strong', '', swiss ? String(s.id || s.label).toUpperCase() : parse(s).kind === 'f' ? 'Finals' : 'Match ' + numbers.get(s.id)), el('span', '', s.playing ? 'Live' : s.result ? 'Final' : 'Upcoming'));
    card.append(head);
    const ns = seats(s), games = (s.games || []).filter(g => Array.isArray(g.score));
    for (const i of [0, 1]) {
      const won = s.result === (i ? 'b' : 'a');
      const row = el('div', 'fp-br-side ' + (i ? 'blue' : 'red') + (won ? ' won' : ''));
      const n = ns[i], who = el('span', 'fp-br-name');
      who.append(el('strong', '', n != null ? 'Alliance ' + n : source(s[i ? 'b' : 'a'])));
      const members = byAlliance.get(n);
      if (members?.length) {
        const names = members.map(m => byName.get(String(m).toLowerCase())?.p?.player || m).join(' · ');
        who.append(el('small', 'fp-br-players', names)); who.title = names;
      }
      row.append(who);
      if (won) { const win = el('span', 'fp-br-win', 'W'); win.setAttribute('aria-label', 'Winner'); row.append(win); }
      if (games.length) {
        const score = games.length === 1 && !(s.bestOf > 1) ? games[0].score[i] : games.filter(g => g.winner === (i ? 'b' : 'a')).length;
        row.append(el('b', 'fp-br-score', score));
      } else if (P && !s.result && ns.every(x => x != null)) {
        const p = P.pOf(ns[0], ns[1]); row.append(el('span', 'fp-br-pct', Math.round(100 * (i ? 1 - p : p)) + '%'));
      } else row.append(el('span', 'fp-br-empty', '–'));
      card.append(row);
    }
    card.title = s.label || String(s.id || 'Match');
    card.setAttribute('aria-label', (s.label || s.id) + ', ' + (s.result ? 'final' : s.playing ? 'playing' : 'upcoming'));
    return card;
  };
  const section = el('section', 'fp-br-section');
  const toolbar = el('div', 'fp-br-toolbar');
  toolbar.append(el('h4', '', swiss ? 'Swiss playoffs' : 'Double-elimination bracket'));
  const viewport = el('div', 'fp-br-viewport'); viewport.tabIndex = 0; viewport.setAttribute('aria-label', 'Scrollable playoff diagram');
  const stops = [];
  let canvasEl = null, canvasWidth = 0;
  if (swiss) {
    const rounds = new Map();
    for (const s of series) {
      const r = Number(s.round?.n ?? s.round ?? /(?:round|^s)(\d+)/i.exec(String(s.id || ''))?.[1]) || 1;
      if (!rounds.has(r)) rounds.set(r, []); rounds.get(r).push(s);
    }
    const lanes = el('div', 'fp-br-swiss');
    for (const [r, matches] of [...rounds].sort((a,b) => a[0] - b[0])) {
      const lane = el('div', 'fp-br-swiss-lane');
      lane.append(el('h5', '', 'Round ' + r));
      for (const s of matches) lane.append(cardFor(s));
      lanes.append(lane); stops.push({ label: 'Round ' + r, node: lane });
    }
    viewport.append(lanes);
  } else {
    const W = 224, H = 184, GX = 42, GAP = 20, PAD = 14;
    const upper = series.filter(s => parse(s).kind === 'w');
    const lower = series.filter(s => parse(s).kind === 'l');
    const finals = series.filter(s => parse(s).kind === 'f');
    const group = list => {
      const groups = new Map();
      for (const s of list) {
        const r = parse(s).round;
        if (!groups.has(r)) groups.set(r, []);
        groups.get(r).push(s);
      }
      for (const col of groups.values()) col.sort((a,b) => parse(a).slot - parse(b).slot);
      return groups;
    };
    const ug = group(upper), lg = group(lower);
    const upperHeight = Math.max(1, ...[...ug.values()].map(c => c.length)) * (H + GAP);
    const lowerHeight = Math.max(1, ...[...lg.values()].map(c => c.length)) * (H + GAP);
    const top = 38, lowerTop = top + upperHeight + 30;
    const finalCol = Math.max(0, ...[...ug.keys()], ...[...lg.keys()]) + 1;
    const height = lowerTop + lowerHeight + PAD, width = PAD * 2 + (finalCol + 1) * W + finalCol * GX;
    const canvas = el('div', 'fp-br-canvas'); canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
    canvasEl = canvas; canvasWidth = width;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('width', width); svg.setAttribute('height', height);
    svg.setAttribute('aria-hidden', 'true'); svg.classList.add('fp-br-lines'); canvas.append(svg);
    const positions = new Map();
    const place = (s, col, y) => positions.set(s.id, { x: PAD + col * (W + GX), y });
    for (const [groups, y, h, offset] of [[ug, top, upperHeight, -1], [lg, lowerTop, lowerHeight, 0]]) {
      for (const [r, col] of groups) {
        col.forEach((s,i) => place(s, r + offset, y + (i + .5) * h / col.length - H / 2));
      }
    }
    finals.forEach(s => place(s, finalCol, (top + lowerTop + lowerHeight) / 2 - H / 2));
    for (let col = 0; col <= finalCol; col++) {
      const label = el('span', 'fp-br-column-label', col === finalCol ? 'Finals' : 'Round ' + (col + 1));
      label.style.left = (PAD + col * (W + GX)) + 'px'; canvas.append(label);
      stops.push({ label: label.textContent, x: PAD + col * (W + GX), y: 0 });
    }
    stops.push({ label: 'Upper bracket', x: 0, y: 0, track: true });
    if (lower.length) stops.push({ label: 'Lower bracket', x: 0, y: lowerTop - 20, track: true });
    if (finals.length) stops.push({ label: 'Finals', ...positions.get(finals[0].id), track: true });
    for (const s of series) {
      const to = positions.get(s.id); if (!to) continue;
      for (const [i, src] of [s.a, s.b].entries()) {
        if (src?.loserOf) continue;
        const from = src && positions.get(src.winnerOf);
        if (!from || from.x >= to.x) continue;
        const x1 = from.x + W, y1 = from.y + H / 2, x2 = to.x, y2 = to.y + 65 + i * 76;
        const mid = x2 - GX / 2;
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', 'M ' + x1 + ' ' + y1 + ' H ' + mid + ' V ' + y2 + ' H ' + x2);
        path.setAttribute('class', src.loserOf ? 'drop' : 'advance'); svg.append(path);
      }
    }
    for (const s of series) {
      const pos = positions.get(s.id); if (!pos) continue;
      const card = cardFor(s); card.style.left = pos.x + 'px'; card.style.top = pos.y + 'px'; canvas.append(card);
    }
    viewport.append(canvas);
    const legend = el('div', 'fp-br-legend');
    legend.append(el('span', 'advance', 'Advances')); section.append(legend);
  }
  FS.liveBracketViews ||= new Map();
  const key = String(div.id || 'division') + (swiss ? ':swiss' : ':normal');
  const saved = FS.liveBracketViews.get(key) || { x: 0, y: 0, zoom: 1, index: 0 };
  FS.liveBracketViews.set(key, saved);
  const nav = el('div', 'fp-br-nav');
  const button = (label, aria) => {
    const btn = el('button', 'fp-br-nav-btn', label); btn.type = 'button';
    if (aria) btn.setAttribute('aria-label', aria); return btn;
  };
  const roundStops = stops.filter(s => !s.track);
  const trackStops = stops.filter(s => s.track);
  const prev = button('‹', 'Previous round'), next = button('›', 'Next round');
  const select = el('select', 'fp-br-select'); select.setAttribute('aria-label', 'Jump to round');
  roundStops.forEach((s, i) => { const o = el('option', '', s.label); o.value = String(i); select.append(o); });
  const move = (s, smooth = true) => {
    if (!s) return;
    const z = saved.zoom || 1;
    const x = s.node ? s.node.getBoundingClientRect().left - viewport.getBoundingClientRect().left + viewport.scrollLeft - 12 : s.x * z;
    const y = s.node ? 0 : s.y * z;
    viewport.scrollTo({ left: Math.max(0, x), top: Math.max(0, y), behavior: smooth && !FS.calm() ? 'smooth' : 'instant' });
  };
  const updateNav = () => {
    let best = 0, distance = Infinity;
    roundStops.forEach((s, i) => {
      const x = s.node ? s.node.getBoundingClientRect().left - viewport.getBoundingClientRect().left + viewport.scrollLeft - 12 : s.x * saved.zoom;
      const d = Math.abs(x - viewport.scrollLeft);
      if (d < distance) { distance = d; best = i; }
    });
    saved.index = best; select.value = String(best);
    prev.disabled = best <= 0; next.disabled = best >= roundStops.length - 1;
    saved.x = viewport.scrollLeft; saved.y = viewport.scrollTop;
  };
  prev.addEventListener('click', () => move(roundStops[Math.max(0, saved.index - 1)]));
  next.addEventListener('click', () => move(roundStops[Math.min(roundStops.length - 1, saved.index + 1)]));
  select.addEventListener('change', () => move(roundStops[Number(select.value)]));
  const roundsGroup = el('div', 'fp-br-nav-group');
  roundsGroup.setAttribute('role', 'group'); roundsGroup.setAttribute('aria-label', 'Round navigation');
  roundsGroup.append(prev, select, next); nav.append(roundsGroup);
  const tracksGroup = el('div', 'fp-br-nav-group');
  tracksGroup.setAttribute('role', 'group'); tracksGroup.setAttribute('aria-label', 'Bracket sections');
  for (const s of trackStops) {
    const btn = button(s.label); btn.addEventListener('click', () => move(s)); tracksGroup.append(btn);
  }
  if (trackStops.length) nav.append(tracksGroup);
  if (canvasEl) {
    const out = button('−', 'Zoom out'), into = button('+', 'Zoom in'), fit = button('Fit width');
    const zoomTo = value => {
      const old = saved.zoom || 1, x = viewport.scrollLeft / old, y = viewport.scrollTop / old;
      saved.zoom = Math.max(.15, Math.min(1.5, value)); canvasEl.style.zoom = saved.zoom;
      viewport.scrollLeft = x * saved.zoom; viewport.scrollTop = y * saved.zoom;
      out.disabled = saved.zoom <= .15; into.disabled = saved.zoom >= 1.5;
    };
    out.addEventListener('click', () => zoomTo(saved.zoom - .15));
    into.addEventListener('click', () => zoomTo(saved.zoom + .15));
    fit.addEventListener('click', () => {
      zoomTo(Math.min(1, viewport.clientWidth / canvasWidth));
      viewport.scrollTo({ left: 0, top: 0, behavior: 'instant' });
    });
    const zoomGroup = el('div', 'fp-br-nav-group');
    zoomGroup.setAttribute('role', 'group'); zoomGroup.setAttribute('aria-label', 'Zoom controls');
    zoomGroup.append(out, into, fit); nav.append(zoomGroup);
    canvasEl.style.zoom = saved.zoom;
  }
  viewport.addEventListener('scroll', updateNav, { passive: true });
  // Drag empty space with a mouse. Touch devices retain native scrolling.
  let drag = null;
  viewport.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button, select, .fp-br-match')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.setPointerCapture(e.pointerId); viewport.classList.add('dragging');
  });
  viewport.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    viewport.scrollLeft = drag.left + drag.x - e.clientX; viewport.scrollTop = drag.top + drag.y - e.clientY;
  });
  const endDrag = () => { drag = null; viewport.classList.remove('dragging'); };
  viewport.addEventListener('pointerup', endDrag); viewport.addEventListener('pointercancel', endDrag);
  const restoreX = saved.x, restoreY = saved.y;
  requestAnimationFrame(() => { viewport.scrollLeft = restoreX; viewport.scrollTop = restoreY; updateNav(); });
  toolbar.append(nav); section.prepend(toolbar); section.append(viewport); box.append(section);
  if (P) FS.livePlayoffAlliances(box, P.alliances, byName, stars, P);
  else if (alliances.length) FS.livePlayoffAlliances(box, alliances, byName, stars, null);
};
FS.livePlayoffAlliances = (box, als, byName, stars, P) => {
  const t = document.createElement('table'); t.className = 'fs-table fp-lval';
  const hd = document.createElement('thead'); const htr = document.createElement('tr');
  const cols = [['Alliance', ''], ['Drivers', ''], ['Avg OVR', 'n']]; if (P) cols.push(['Final', 'n'], ['Title', 'n']);
  for (const [txt, cls] of cols) { const th = document.createElement('th'); th.textContent = txt; if (cls) th.className = cls; htr.append(th); }
  hd.append(htr); const tb = document.createElement('tbody'); t.append(hd, tb);
  const rowsOf = als.slice().sort((x, y) => (P ? y.title - x.title || y.final - x.final : 0) || x.n - y.n);
  for (const a of rowsOf) {
    const tr = document.createElement('tr');
    const c1 = document.createElement('td'); c1.textContent = 'A' + a.n; c1.className = 'fp-lval-n'; tr.append(c1);
    const c2 = document.createElement('td'); const vals = [];
    a.members.forEach((m, i) => {
      const r = byName.get(m.toLowerCase()); if (r && r.base != null) vals.push(r.base);
      const sp = document.createElement('span'); sp.textContent = r && r.p ? r.p.player : m; if (i === 0) sp.className = 'cap';
      if (FS.liveIsMe(m, byName)) sp.classList.add('me'); else if (stars.has(m.toLowerCase())) sp.classList.add('star');
      c2.append(i ? ', ' : '', sp);
    });
    tr.append(c2);
    const c3 = document.createElement('td'); c3.className = 'n'; c3.textContent = vals.length ? (vals.reduce((x, y) => x + y, 0) / vals.length).toFixed(1) : '—'; tr.append(c3);
    if (P) for (const v of [a.final, a.title]) { const c = document.createElement('td'); c.className = 'n'; c.textContent = v >= 0.995 ? '>99%' : v > 0 && v < 0.005 ? '<1%' : Math.round(100 * v) + '%'; if (v >= 0.3) c.classList.add('fp-lv-top'); tr.append(c); }
    tb.append(tr);
  }
  const wrap = document.createElement('div'); wrap.className = 'fs-scroll'; wrap.append(t); box.append(wrap);
};
FS.liveProjCache = new Map();
FS.liveProject = (div, rows, size, N) => {
  const left = (div.matches || []).filter((m) => !m.result);
  if (!left.length || div.phase === 'playoffs' || div.phase === 'signup' || !rows.some((r) => r.played)) return null;
  const key = div.id + ':' + (div.matches || []).filter((m) => m.result).length + ':' + rows.map((r) => r.name + r.rp + Math.round(10 * r.live)).join('|');
  if (FS.liveProjCache.has(key)) return FS.liveProjCache.get(key);
  N = N || 1000;
  const idx = new Map(rows.map((r, i) => [r.name.toLowerCase(), i]));
  const bonusOf = (r) => Math.max(0, (r.rp ?? 0) - 3 * r.wins - r.ties);
  const tot = rows.reduce((t, r) => t + (r.played ? bonusOf(r) : 0), 0), games = rows.reduce((t, r) => t + (r.played || 0), 0);
  const mean = games ? tot / games / 3 : 0.5;
  const rate = rows.map((r) => (bonusOf(r) + 3 * 3 * mean) / (3 * ((r.played || 0) + 3)));
  const model = FS.liveModel(div, size);
  const plan = left.map((m) => {
    const a = m.red.map((n) => idx.get(n.toLowerCase())).filter((i) => i != null), b = m.blue.map((n) => idx.get(n.toLowerCase())).filter((i) => i != null);
    const avg = (x) => (x.length ? x.reduce((t, i) => t + rate[i], 0) / x.length : mean);
    return { a, b, p: model.p(m.red, m.blue), ra: avg(a), rb: avg(b) };
  });
  let seed = 0; for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const n = rows.length, sumRank = new Float64Array(n), top8 = new Float64Array(n), rp = new Float64Array(n), pl = new Float64Array(n), order = rows.map((_, i) => i);
  const sc = rows.map((r) => r.avgScore ?? 0);
  for (let k = 0; k < N; k++) {
    for (let i = 0; i < n; i++) { rp[i] = rows[i].rp ?? 0; pl[i] = rows[i].played || 0; }
    for (const m of plan) {
      const redWins = rnd() < m.p;
      let ga = redWins ? 3 : 0, gb = redWins ? 0 : 3;
      for (let j = 0; j < 3; j++) { if (rnd() < m.ra) ga++; if (rnd() < m.rb) gb++; }
      for (const i of m.a) { rp[i] += ga; pl[i]++; }
      for (const i of m.b) { rp[i] += gb; pl[i]++; }
    }
    order.sort((x, y) => (pl[y] ? rp[y] / pl[y] : -1) - (pl[x] ? rp[x] / pl[x] : -1) || sc[y] - sc[x]);
    order.forEach((i, r) => { sumRank[i] += r + 1; if (r < 8) top8[i]++; });
  }
  // Proj. rank is a place, 1 to n with no gaps or repeats (the owner: rounded average ranks skipped and repeated
  // places): drivers in order of average simulated rank, ties by top-8 chance, then the current event rank
  const pos = rows.map((_, i) => i).sort((x, y) => sumRank[x] - sumRank[y] || top8[y] - top8[x] || (rows[x].rank ?? 999) - (rows[y].rank ?? 999));
  const place = new Array(n); pos.forEach((i, k) => { place[i] = k + 1; });
  const out = new Map(rows.map((r, i) => [r.name.toLowerCase(), { proj: place[i], avg: Math.round(10 * sumRank[i] / N) / 10, top8: Math.round(100 * top8[i] / N) }]));
  FS.liveProjCache.set(key, out); if (FS.liveProjCache.size > 40) FS.liveProjCache.delete(FS.liveProjCache.keys().next().value);
  return out;
};
/* Matches tab (Dec 12): playing now, up next (the current and next round) and results, each with First Pick's chance
   for each alliance; finished matches show whether the chance from before the match called it, and the event's hit rate */
FS.liveMatches = (box, div, byName, size, stars, evCalls) => {
  const ms = div.matches || [];
  if (!ms.length) { const e = document.createElement('p'); e.className = 'fs-muted'; e.textContent = 'No match schedule yet.'; box.append(e); return; }
  const model = FS.liveModel(div, size);
  const done = ms.filter((m) => m.result && m.score), now = ms.filter((m) => m.playing && !m.result);
  const next = ms.filter((m) => !m.result && !m.playing);
  // The hit rate is counted over the whole event (one division is too few matches to read)
  const acc = document.createElement('p'); acc.className = 'fp-lvhot';
  const { hit, called, newShare } = evCalls;
  acc.textContent = 'Chances use each alliance\'s OVR and how its drivers have scored and won so far in this event.' + (called ? ' Made before each match, they called ' + hit + ' of ' + called + ' finished matches (' + Math.round(100 * hit / called) + '%).' : '') + (newShare >= 0.2 ? ' ' + Math.round(10 * newShare) + ' in 10 drivers here have no OVR yet.' : '');
  box.append(acc);
  // One table row per match, laid out like an FRC results table: red and blue alliance cells, each alliance's chance,
  // the score with the winner in bold, and for results whether the chance made before the match called it
  const row = (m, fin) => {
    const tr = document.createElement('tr'); if (m.playing) tr.className = 'on';
    const p = fin ? model.before.get(m.n) ?? 0.5 : model.p(m.red, m.blue);
    const q = document.createElement('td'); q.className = 'q';
    const qb = document.createElement('b'); qb.textContent = 'Q' + m.n; q.append(qb);
    const qs = document.createElement('span'); qs.textContent = m.playing ? 'Playing' : m.round ? 'Round ' + m.round : ''; if (m.playing) qs.className = 'live'; q.append(qs);
    tr.append(q);
    for (const [side, names, pr, idx] of [['red', m.red, p, 0], ['blue', m.blue, 1 - p, 1]]) {
      const td = document.createElement('td'); td.className = 'al ' + side + (fin && ((m.result === 'a' && idx === 0) || (m.result === 'b' && idx === 1)) ? ' win' : '');
      const who = document.createElement('span'); who.className = 'who';
      names.forEach((n, i) => {
        const r = byName.get(n.toLowerCase()); const sp = document.createElement('span'); sp.textContent = r && r.p ? r.p.player : n;
        if (FS.liveIsMe(n, byName)) sp.className = 'me'; else if (stars.has(n.toLowerCase())) sp.className = 'star';
        who.append(i ? ', ' : '', sp);
      });
      const pc = document.createElement('span'); pc.className = 'pct'; pc.textContent = Math.round(100 * pr) + '%';
      td.append(who, pc); tr.append(td);
    }
    const sc = document.createElement('td'); sc.className = 'sc';
    if (fin && m.score) {
      const a1 = document.createElement('span'), a2 = document.createElement('span'); a1.textContent = m.score[0]; a2.textContent = m.score[1];
      if (m.result === 'a') a1.className = 'w'; else if (m.result === 'b') a2.className = 'w';
      sc.append(a1, '–', a2);
    }
    tr.append(sc);
    const ck = document.createElement('td'); ck.className = 'ck';
    if (fin && m.result !== 'tie') { const ok = (p >= 0.5) === (m.result === 'a'); ck.textContent = ok ? 'Called' : 'Upset'; ck.classList.add(ok ? 'ok' : 'miss'); }
    tr.append(ck);
    return tr;
  };
  const group = (label, list, fin, limit) => {
    if (!list.length) return;
    const h = document.createElement('h4'); h.className = 'fp-lvm-t'; h.textContent = label; box.append(h);
    const t = document.createElement('table'); t.className = 'fp-lvmt';
    const hd = document.createElement('thead'); const htr = document.createElement('tr');
    for (const [txt, cls] of [['Match', 'q'], ['Red alliance', 'al'], ['Blue alliance', 'al'], [fin ? 'Score' : '', 'sc'], ['', 'ck']]) { const th = document.createElement('th'); th.className = cls; th.textContent = txt; htr.append(th); }
    hd.append(htr); const tb = document.createElement('tbody'); t.append(hd, tb); box.append(t);
    const draw = (n) => { tb.replaceChildren(...list.slice(0, n).map((m) => row(m, fin))); };
    // An opened list stays open when the page updates itself, so the page doesn't shrink under the reader
    const k = div.id + ':' + label; FS.liveOpen = FS.liveOpen || new Set();
    const open = FS.liveOpen.has(k);
    draw(limit && !open ? limit : list.length);
    if (limit && list.length > limit) {
      const more = document.createElement('button'); more.type = 'button'; more.className = 'fp-crossclear'; more.textContent = open ? 'Show fewer' : 'Show all ' + list.length;
      more.addEventListener('click', () => { if (FS.liveOpen.has(k)) FS.liveOpen.delete(k); else FS.liveOpen.add(k); dash.draw('live'); }); box.append(more);
    }
  };
  group('Playing now', now, false);
  group(next.length ? 'Up next, to the last qualification match (Q' + Math.max(...next.map((m) => m.n)) + ')' : 'Up next', next.sort((a, b) => a.n - b.n), false, 10);
  group('Results', done.sort((a, b) => b.n - a.n), true, 9);
};
dash.draw('home-live', (el) => {
  const L = FS.liveEvent(); el.hidden = !L; el.textContent = ''; if (!L) return;
  const size = L.size || 3, all = L.divisions.flatMap((d) => FS.liveRank(d, size)).sort((a, b) => b.live - a.live).slice(0, 3);
  const dot = document.createElement('i'); dot.setAttribute('aria-hidden', 'true');
  const t = document.createElement('div'); t.className = 'fp-hl-text';
  const h = document.createElement('strong'); h.textContent = 'Live now: ' + L.name;
  const p = document.createElement('span');
  p.textContent = (L.phase === 'signup' ? L.divisions.reduce((n, d) => n + d.drivers.length, 0) + ' drivers signed up' + (L.divisions.length > 1 ? ', in ' + L.divisions.filter((d) => !/^Not in/.test(d.name)).map((d) => d.name).join(' and ') + '. ' : '. ') : L.divisions.length + (L.divisions.length === 1 ? ' division. ' : ' divisions. ')) + (L.phase === 'signup' ? 'Top by OVR: ' : 'Top so far: ') + all.map((r) => (r.p ? r.p.player : r.name)).join(', ') + '.';
  t.append(h, p);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-hl-go'; b.textContent = L.phase === 'signup' ? 'See who signed up' : 'See each division';
  b.addEventListener('click', () => FS.show('live'));
  el.append(dot, t, b);
});
// A button showing or hiding above the table (Clear crossed out, Copy shortlist) keeps the row being tapped in place
FS.liveKeep = (fn) => {
  const t = FS.liveClick && Date.now() - FS.liveClick.at < 1500 && FS.liveClick.t.isConnected ? FS.liveClick.t.closest('tr') || FS.liveClick.t : null;
  const y = t && t.getBoundingClientRect().top; fn();
  if (t) { const d = t.getBoundingClientRect().top - y; if (Math.abs(d) > 1) window.scrollBy(0, d); }
};
FS.livePath = (root, t) => { const p = []; for (let x = t; x && x !== root; x = x.parentElement) { if (x.matches('tr[data-name]')) return { name: x.dataset.name, p }; p.unshift([...x.parentElement.children].indexOf(x)); } return { p }; };
FS.liveFind = (root, k) => { let x = k.name ? root.querySelector('tr[data-name="' + CSS.escape(k.name) + '"]') : root; if (!x) return null; for (const i of k.p) { x = x.children[i]; if (!x) return null; } return x; };
FS.liveHold = (root) => {
  if (FS.liveClick && Date.now() - FS.liveClick.at < 1500 && root.contains(FS.liveClick.t)) { const t = FS.liveClick.t; FS.liveClick = null; return { k: FS.livePath(root, t.closest('tr[data-name]') || t), top: (t.closest('tr[data-name]') || t).getBoundingClientRect().top }; }
  if (!root.offsetParent || scrollY < 40) return null;
  const r = root.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return null;
  const t = document.elementFromPoint(Math.min(innerWidth - 1, r.left + 40), Math.max(r.top + 1, innerHeight * 0.3));
  if (!t || !root.contains(t)) return null;
  const a = t.closest('tr[data-name]') || t.closest('tr') || t; return { k: FS.livePath(root, a), top: a.getBoundingClientRect().top };
};
document.addEventListener('pointerdown', (e) => { const v = document.getElementById('view-live'); if (v && v.contains(e.target)) FS.liveClick = { t: e.target, at: Date.now() }; }, true);
document.addEventListener('keydown', (e) => { const v = document.getElementById('view-live'); if (v && v.contains(e.target)) FS.liveClick = { t: e.target, at: Date.now() }; }, true);
dash.draw('live', (el) => {
  const hold = FS.liveFocus ? null : FS.liveHold(el);
  try { FS.liveDraw(el); } finally {
    if (hold) { const x = FS.liveFind(el, hold.k); if (x) { const d = x.getBoundingClientRect().top - hold.top; if (Math.abs(d) > 1) window.scrollBy(0, d); } }
  }
});
FS.liveDraw = (el) => {
  FS.liveMark();
  el.classList.remove('dash-skeleton'); el.textContent = '';
  const L = FS.liveEvent(), title = document.getElementById('live-title'), note = document.getElementById('live-note');
  if (!L) {
    if (title) title.textContent = 'Live tournament';
    if (note) note.textContent = 'No official tournament is on right now. When one starts, its divisions show up here.';
    return;
  }
  const size = L.size || 3;
  if (title) title.textContent = L.name;
  const signup = L.phase === 'signup';
  if (note) note.textContent = (signup ? 'Everyone signed up, ranked by ' + size + 'v' + size + ' OVR in each division. Once matches start, play here moves drivers a little.'
    : 'Live OVR: each driver\'s ' + size + 'v' + size + ' OVR, moved by how they play here (up to about 5 after 10 matches).') +
    ' This page updates by itself about every 2 minutes, no need to reload.';
  const crossed = FS.liveCrossed(L.id);
  const clr = document.createElement('button'); clr.type = 'button'; clr.className = 'fp-crossclear'; clr.id = 'live-crossclear';
  clr.addEventListener('click', () => { FS.liveCrossSave(L.id, new Set()); dash.draw('live'); });
  FS.liveClearBtn = (id) => FS.liveKeep(() => { const n = FS.liveCrossed(id).size; clr.hidden = !n; clr.textContent = 'Clear ' + n + ' crossed out'; }); FS.liveClearBtn(L.id);
  /* Columns: label, field, first sort direction, and 1 for the detail columns that phones fold into a line under the
     name when a division is narrow (the owner: no sideways scrolling), sorted with the menu instead of hidden headers */
  const LIVE_COLS = [['', 'crossed', 1], ['☆', 'starred', -1], ['#', 'pos', 1], ['Driver', 'disp', 1], ['Event rank', 'rank', 1], ['Proj. rank', 'proj', 1, 1], ['Top 8', 'top8', -1, 1], ['Live OVR', 'live', -1], ['OVR', 'base', -1, 1], ['Here', 'adj', -1, 1], ['Record', 'winPct', -1, 1], ['RP', 'rp', -1, 1], ['Own pts', 'own', -1, 1]];
  const sortMenu = () => {
    const lab = document.createElement('label'); lab.className = 'fp-livesort'; lab.append('Sort by ');
    const sel = document.createElement('select');
    for (const [label, f, dflt] of LIVE_COLS.slice(2)) { const o = document.createElement('option'); o.value = f; o.dataset.d = dflt; o.textContent = f === 'pos' ? 'Live OVR order' : label; sel.append(o); }
    sel.value = FS.liveSort && LIVE_COLS.some((c) => c[1] === FS.liveSort.f) ? FS.liveSort.f : 'pos';
    sel.addEventListener('change', () => { FS.liveSort = { f: sel.value, d: Number(sel.selectedOptions[0].dataset.d) }; dash.draw('live'); });
    lab.append(sel); return lab;
  };
  const ranked = L.divisions.map((div, i) => ({ div, key: String(div.id || i), rows: FS.liveRank(div, size) }));
  const meIn = FS.me ? ranked.find((x) => x.rows.some((r) => r.p && r.p.player === FS.me)) : null;
  let pick = FS.livePick(L.id);
  if (pick !== 'all' && !ranked.some((x) => x.key === pick)) pick = meIn ? meIn.key : ranked.length > 1 ? ranked[0].key : 'all';
  const shown = pick === 'all' ? ranked : ranked.filter((x) => x.key === pick);
  el.classList.toggle('fp-live-one', shown.length === 1);
  const bar = document.createElement('div'); bar.className = 'fp-lvbar';
  if (ranked.length > 1) {
    const grp = document.createElement('div'); grp.className = 'fp-lvpick'; grp.setAttribute('role', 'group'); grp.setAttribute('aria-label', 'Division');
    for (const x of [...ranked, { key: 'all' }]) {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(x.key === pick));
      const nm = document.createElement('b'), sub = document.createElement('small');
      if (x.key === 'all') { nm.textContent = 'All divisions'; sub.textContent = ranked.reduce((n, y) => n + y.rows.length, 0) + ' drivers'; }
      else {
        const d = x.div; nm.textContent = d.name || 'Division';
        sub.textContent = (d.phase === 'signup' ? '' : d.phase === 'playoffs' ? 'Playoffs · ' : d.round ? 'Q' + d.round + '/' + (d.rounds || '?') + ' · ' : '') + x.rows.length + ' drivers';
        if (meIn === x) { const y = document.createElement('em'); y.textContent = 'You'; nm.append(' ', y); }
      }
      b.append(nm, sub);
      b.addEventListener('click', () => { FS.livePickSave(L.id, x.key); dash.draw('live'); });
      grp.append(b);
    }
    bar.append(grp);
  }
  // Find a driver: jumps to their division and flashes their row
  const find = document.createElement('form'); find.className = 'fp-lvfind'; find.setAttribute('role', 'search');
  const fl = document.createElement('label'); fl.className = 'fp-sr'; fl.htmlFor = 'live-find'; fl.textContent = 'Find a driver in this event';
  const fi = document.createElement('input'); fi.type = 'search'; fi.id = 'live-find'; fi.placeholder = 'Find a driver'; fi.autocomplete = 'off'; fi.setAttribute('list', 'live-names');
  const dl = document.createElement('datalist'); dl.id = 'live-names';
  for (const x of ranked) for (const r of x.rows) { const o = document.createElement('option'); o.value = r.p ? r.p.player : r.name; dl.append(o); }
  const fmsg = document.createElement('span'); fmsg.className = 'fs-muted fp-lvfind-msg'; fmsg.setAttribute('aria-live', 'polite');
  const go = () => {
    const q = fi.value.trim().toLowerCase(); if (!q) return;
    const hit = (r) => r.name.toLowerCase() === q || (r.p && r.p.player.toLowerCase() === q);
    const part = (r) => r.name.toLowerCase().includes(q) || (r.p && r.p.player.toLowerCase().includes(q));
    let x = ranked.find((y) => y.rows.some(hit)), r = x && x.rows.find(hit);
    if (!x) { x = ranked.find((y) => y.rows.some(part)); r = x && x.rows.find(part); }
    if (!x) { fmsg.textContent = 'Not in this event.'; return; }
    if (pick !== 'all') FS.livePickSave(L.id, x.key);
    FS.liveFocus = r.name.toLowerCase(); dash.draw('live');
  };
  find.addEventListener('submit', (e) => { e.preventDefault(); go(); });
  fi.addEventListener('change', go);
  find.append(fl, fi, dl, fmsg);
  const age = document.createElement('span'); age.id = 'live-age'; age.className = 'fp-lv-age';
  const a0 = FS.liveAgeText(L.at); age.textContent = a0.text; age.classList.toggle('fp-lv-stale', a0.stale);
  bar.append(find); el.append(bar);
  // Every driver in the event by lower-case name, for matches and the shortlist
  const byName = new Map(); for (const x of ranked) for (const r of x.rows) byName.set(r.name.toLowerCase(), r);
  const hasMatches = !signup && ranked.some((x) => (x.div.matches || []).length);
  const stars = FS.liveStarred(L.id);
  // Event-wide check of the match chances on finished matches, each made before its match (shown on the Matches tab)
  const evCalls = { hit: 0, called: 0, newShare: 0 };
  if (hasMatches) {
    for (const x of ranked) {
      const model = FS.liveModel(x.div, size);
      for (const m of x.div.matches || []) {
        if (!m.result || m.result === 'tie' || !m.score || !model.before.has(m.n)) continue;
        evCalls.called++; if ((model.before.get(m.n) >= 0.5) === (m.result === 'a')) evCalls.hit++;
      }
    }
    const all = [...byName.values()]; evCalls.newShare = all.length ? all.filter((r) => r.base == null).length / all.length : 0;
  }
  const tools = document.createElement('div'); tools.className = 'fp-lvtools';
  const hasPlayoffs = !signup && ranked.some((x) => x.div.selection && (x.div.selection.alliances || []).length || x.div.bracket);
  if (hasPlayoffs && !FS.liveTabPicked && FS.liveTab !== 'playoffs') FS.liveTab = 'playoffs';
  if (!hasPlayoffs && FS.liveTab === 'playoffs') FS.liveTab = 'standings';
  if (hasMatches || hasPlayoffs) {
    const tabs = document.createElement('div'); tabs.className = 'fp-lvtabs'; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Show');
    for (const [k, label] of [['standings', 'Standings'], ['matches', 'Matches'], ['playoffs', 'Playoffs']]) {
      if ((k === 'matches' && !hasMatches) || (k === 'playoffs' && !hasPlayoffs)) continue;
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(FS.liveTab === k));
      b.addEventListener('click', () => { FS.liveTab = k; FS.liveTabPicked = true; dash.draw('live'); }); tabs.append(b);
    }
    tools.append(tabs);
  }
  if ((FS.liveTab !== 'matches' || !hasMatches) && FS.liveTab !== 'playoffs') {
    const fl2 = document.createElement('label'); fl2.className = 'fp-livesort fp-lvshow'; fl2.append('Show ');
    const fs2 = document.createElement('select');
    for (const [k, label] of [['all', 'Everyone'], ['star', 'Starred only'], ['nocross', 'Hide crossed out']]) { const o = document.createElement('option'); o.value = k; o.textContent = label; fs2.append(o); }
    fs2.value = FS.liveShow; fs2.addEventListener('change', () => { FS.liveShow = fs2.value; dash.draw('live'); }); fl2.append(fs2); tools.append(fl2);
  }
  const cp = document.createElement('button'); cp.type = 'button'; cp.className = 'fp-crossclear fp-lvcopy';
  cp.textContent = 'Copy shortlist (' + stars.size + ')'; cp.hidden = !stars.size;
  cp.addEventListener('click', async () => {
    const list = [...byName.values()].filter((r) => stars.has(r.name.toLowerCase())).sort((a, b) => b.live - a.live);
    const txt = 'Shortlist: ' + L.name + '\n' + list.map((r, i) => (i + 1) + '. ' + (r.p ? r.p.player : r.name) + ': Live OVR ' + r.live.toFixed(1) + (r.rank ? ', rank ' + r.rank : '') + (r.played ? ', ' + r.wins + '-' + r.losses + (r.ties ? '-' + r.ties : '') : '')).join('\n');
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } ta.remove();
    }
    cp.textContent = ok ? 'Copied ' + list.length + ' drivers' : 'Copy failed'; setTimeout(() => { cp.textContent = 'Copy shortlist (' + stars.size + ')'; }, 2000);
  });
  FS.liveCopyBtn = () => FS.liveKeep(() => { cp.textContent = 'Copy shortlist (' + stars.size + ')'; cp.hidden = !stars.size; });
  tools.append(cp, clr, age); el.append(tools);
  // Your next match: the viewer's match being played now, else their next scheduled one, with the prediction
  if (hasMatches && FS.liveMe()) {
    let next = null;
    for (const x of ranked) for (const m of x.div.matches || []) {
      if (m.result || ![...m.red, ...m.blue].some((n) => FS.liveIsMe(n, byName))) continue;
      if (!next || (m.playing && !next.m.playing) || (m.playing === next.m.playing && m.n < next.m.n)) next = { m, x };
    }
    if (next) {
      const { m } = next, onRed = m.red.some((n) => FS.liveIsMe(n, byName)), mine = onRed ? m.red : m.blue, them = onRed ? m.blue : m.red;
      const pr = FS.liveModel(next.x.div, size).p(mine, them);
      const card = document.createElement('section'); card.className = 'fp-lvnext';
      const h = document.createElement('strong'); h.textContent = (m.playing ? 'Your match is on now: ' : 'Your next match: ') + 'Q' + m.n + (m.round ? ' (round ' + m.round + ')' : '');
      const disp = (n) => { const r = byName.get(n.toLowerCase()); return r && r.p ? r.p.player : n; };
      const tm = mine.filter((n) => !FS.liveIsMe(n, byName)).map(disp);
      const t = document.createElement('span'); t.textContent = (tm.length ? 'With ' + tm.join(' and ') + ', ' : '') + 'against ' + them.map(disp).join(', ') + '. First Pick gives your alliance ' + Math.round(100 * pr) + '%.';
      card.append(h, t); el.append(card);
    }
  }
  for (const { div, rows: ranks } of shown) {
    const box = document.createElement('section'); box.className = 'fs-head fp-livediv';
    const h = document.createElement('h3'); h.textContent = div.name || 'Division';
    const st = document.createElement('span'); st.className = 'fs-muted';
    const ins = div.drivers.filter((d) => d.checkedIn).length;
    st.textContent = div.phase === 'signup' ? div.drivers.length + ' drivers · ' + ins + ' checked in' : div.phase === 'playoffs' ? 'Playoffs' : div.round ? 'Qualification ' + div.round + ' of ' + (div.rounds || '?') : div.phase === 'selection' ? 'Alliance selection' : 'Starting';
    h.append(' ', st); box.append(h);
    if (div.round && div.rounds && div.phase !== 'playoffs') {
      const pr = document.createElement('div'); pr.className = 'fp-lvprog'; pr.setAttribute('role', 'progressbar');
      pr.setAttribute('aria-label', 'Qualification rounds played'); pr.setAttribute('aria-valuemin', '0'); pr.setAttribute('aria-valuemax', String(div.rounds)); pr.setAttribute('aria-valuenow', String(div.round));
      const fill = document.createElement('i'); fill.style.width = Math.min(100, 100 * div.round / div.rounds) + '%'; pr.append(fill); box.append(pr);
    }
    if (div.round && div.phase !== 'playoffs' && (div.matches || []).some((m) => !m.result)) {
      const ex = document.createElement('p'); ex.className = 'fp-lvhot'; ex.textContent = 'Proj. rank and Top 8: the event\'s own ranking (average ranking points), played out 1,000 times over the remaining qualification matches with First Pick\'s match chances.'; box.append(ex);
    }
    // Playing above their OVR here: the biggest event-form moves, 2+ matches played
    const hot = ranks.filter((r) => r.played >= 2 && r.adj >= 0.5).sort((a, b) => b.adj - a.adj).slice(0, 3);
    if (hot.length && div.phase !== 'signup') {
      const hp = document.createElement('p'); hp.className = 'fp-lvhot'; hp.append('Playing above their OVR: ');
      hot.forEach((r, i) => { const b = document.createElement('b'); b.textContent = (r.p ? r.p.player : r.name) + ' +' + r.adj.toFixed(1); hp.append(i ? ', ' : '', b); });
      box.append(hp);
    }
    if (FS.liveTab === 'matches' && hasMatches) { FS.liveMatches(box, div, byName, size, stars, evCalls); el.append(box); continue; }
    if (FS.liveTab === 'playoffs' && hasPlayoffs) { FS.livePlayoffView(box, div, byName, size, stars); el.append(box); continue; }
    if (div.phase !== 'signup') box.append(sortMenu());
    let rows = ranks.slice();
    if (FS.liveShow === 'star') rows = rows.filter((r) => stars.has(r.name.toLowerCase()));
    else if (FS.liveShow === 'nocross') rows = rows.filter((r) => !crossed.has(r.name.toLowerCase()));
    if (!rows.length) { const e = document.createElement('p'); e.className = 'fs-muted'; e.textContent = 'No drivers listed yet.'; box.append(e); el.append(box); continue; }
    const wrap = document.createElement('div'); wrap.className = 'fs-scroll';
    const t = document.createElement('table'); t.className = 'fs-table';
    const head = document.createElement('tr');
    const pre = div.phase === 'signup';
    /* Sort by any column (the owner): click a header, click again to flip. The choice stays across refreshes; '#' is the
       Live OVR order. Crossed-out drivers can be sorted to the bottom with the box column. */
    const proj = FS.liveProject(div, ranks, size);
    for (const r of ranks) { const q = proj && proj.get(r.name.toLowerCase()); r.proj = q ? q.proj : null; r.top8 = q ? q.top8 : null; }
    ranks.forEach((r, i) => { r.pos = i + 1; r.crossed = crossed.has(r.name.toLowerCase()) ? 1 : 0; r.starred = stars.has(r.name.toLowerCase()) ? 1 : 0; r.disp = (r.p ? r.p.player : r.name).toLowerCase(); });
    if (!rows.length) { const e = document.createElement('p'); e.className = 'fs-muted'; e.textContent = FS.liveShow === 'star' ? 'No starred drivers in this division. Tap the star by a driver to add them.' : 'Everyone here is crossed out.'; box.append(e); el.append(box); continue; }
    const cols = pre ? [['', 'crossed', 1], ['☆', 'starred', -1], ['#', 'pos', 1], ['Driver', 'disp', 1], ['OVR', 'base', -1], ['Checked in', 'checkedIn', -1]]
      : LIVE_COLS;
    const so = FS.liveSort && cols.some((c) => c[1] === FS.liveSort.f) ? FS.liveSort : { f: 'pos', d: 1 };
    rows.sort((a, b) => { const x = a[so.f], y = b[so.f]; if (x == null && y == null) return a.pos - b.pos; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * so.d || a.pos - b.pos; });
    for (const [label, f, dflt, fold] of cols) {
      const th = document.createElement('th'); if (f !== 'disp' && f !== 'crossed' && f !== 'starred') th.className = 'n'; if (fold) th.classList.add('fp-lv-x');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-sortbtn'; b.textContent = label || '✕';
      b.title = !label ? 'Crossed out last' : f === 'starred' ? 'Starred first' : f === 'rp' ? 'Sort by ranking points' : f === 'proj' ? 'Projected final event rank: where each driver finishes on average when the remaining matches are played out 1,000 times' : f === 'top8' ? 'Chance to finish in the top 8 and captain an alliance' : f === 'rank' ? "Sort by Event rank: the event's own live standings" : 'Sort by ' + label;
      if (so.f === f) { th.setAttribute('aria-sort', so.d === 1 ? 'ascending' : 'descending'); const ar = document.createElement('span'); ar.className = 'fp-sa'; ar.setAttribute('aria-hidden', 'true'); ar.textContent = so.d === 1 ? '▲' : '▼'; b.append(ar); }
      b.addEventListener('click', () => { FS.liveSort = { f, d: so.f === f ? -so.d : dflt }; dash.draw('live'); });
      th.append(b); head.append(th);
    }
    const thead = document.createElement('thead'); thead.append(head); const tb = document.createElement('tbody');
    rows.forEach((r, i) => {
      const tr = document.createElement('tr'); if (r.p && r.p.player === FS.me) tr.classList.add('me'); tr.dataset.name = r.name.toLowerCase();
      const td = (v, n) => { const c = document.createElement('td'); if (v instanceof Node) c.append(v); else c.textContent = v == null || v === '' ? '—' : v; if (n) c.className = 'n'; tr.append(c); return c; };
      const key = r.name.toLowerCase(), box = document.createElement('input'); box.type = 'checkbox'; box.className = 'fp-cross';
      box.checked = crossed.has(key); box.setAttribute('aria-label', 'Cross out ' + r.name); if (box.checked) tr.classList.add('fp-crossed');
      box.addEventListener('change', () => { if (box.checked) crossed.add(key); else crossed.delete(key); FS.liveCrossSave(L.id, crossed); tr.classList.toggle('fp-crossed', box.checked); FS.liveClearBtn(L.id); });
      td(box).className = 'fp-crosscell';
      const sb = document.createElement('button'); sb.type = 'button'; sb.className = 'fp-star'; const on0 = stars.has(key);
      sb.textContent = on0 ? '★' : '☆'; sb.setAttribute('aria-pressed', String(on0)); sb.setAttribute('aria-label', 'Star ' + r.name + ' for your shortlist');
      sb.addEventListener('click', () => { const on = !stars.has(key); if (on) stars.add(key); else stars.delete(key); FS.liveStarSave(L.id, stars); sb.textContent = on ? '★' : '☆'; sb.setAttribute('aria-pressed', String(on)); tr.classList.toggle('fp-starred', on); if (FS.liveCopyBtn) FS.liveCopyBtn(); });
      if (on0) tr.classList.add('fp-starred');
      td(sb).className = 'fp-starcell';
      td(r.pos, 1);
      const who = r.p ? document.createElement('button') : null;
      if (who) { who.type = 'button'; who.className = 'fp-linkbtn'; who.textContent = r.p.player; who.addEventListener('click', () => FS.openInRankings(r.p.player)); }
      const nameCell = td(who || r.name); nameCell.classList.add('fp-lv-who');
      if (!pre) {
        const sub = document.createElement('span'); sub.className = 'fp-lv-sub';
        // Breaks only between the parts (non-breaking spaces inside each), so "+1.0 here" stays together
        sub.textContent = [r.proj != null && 'proj. #' + r.proj + (r.top8 ? ' (' + r.top8 + '% top 8)' : ''), 'OVR ' + (r.base == null ? 'new' : r.base), r.played && (r.adj > 0 ? '+' : '') + r.adj.toFixed(1) + ' here', r.played && r.wins + '-' + r.losses + (r.ties ? '-' + r.ties : ''), r.played && r.rp != null && r.rp + ' RP', r.played && r.own != null && r.own + ' pts']
          .filter(Boolean).map((x) => x.replace(/ /g, '\u00a0')).join(' · ');
        nameCell.append(sub);
      }
      if (pre) { const o = td(r.base == null ? 'new' : r.base, 1); if (r.base != null) { o.style.color = FS.tierText(r.base); o.style.fontWeight = '700'; } td(r.checkedIn ? '✓' : '—', 1); tb.append(tr); return; }
      td(r.rank, 1);
      td(r.proj, 1).classList.add('fp-lv-x');
      const t8 = td(r.top8 == null ? null : r.top8 + '%', 1); t8.classList.add('fp-lv-x'); if (r.top8 >= 50) t8.classList.add('fp-lv-top');
      const lv = td(r.live.toFixed(1), 1); lv.style.color = FS.tierText(r.live); lv.style.fontWeight = '700';
      for (const v of [r.base == null ? 'new' : r.base, r.played ? (r.adj > 0 ? '+' : '') + r.adj.toFixed(1) : '—', r.played ? r.wins + '-' + r.losses + (r.ties ? '-' + r.ties : '') : '—', r.played && r.rp != null ? r.rp : null, r.played ? r.own : null]) td(v, 1).classList.add('fp-lv-x');
      tb.append(tr);
    });
    t.append(thead, tb); wrap.append(t); box.append(wrap); el.append(box);
  }
  if (FS.liveFocus) {
    const tr = [...el.querySelectorAll('tbody tr')].find((x) => x.dataset.name === FS.liveFocus); FS.liveFocus = null;
    if (tr) { tr.classList.add('fp-lv-flash'); tr.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); setTimeout(() => tr.classList.remove('fp-lv-flash'), 2600); }
  }
};
dash.draw('rec-body', (tb) => {
  tb.replaceChildren(); const P = FS.rows('players'); if (!P.length) return;
  const q = (FS.recQ || '').toLowerCase();
  const rows = FS.sorted(P.filter((p) => p.tot_games && (!q || p.player.toLowerCase().includes(q))), 'rec-body', 'tot_games', 'desc');
  // Cells: a rank in the current order, the driver (opens them in Rankings), then each mode's record and win % with a line
  // between modes; win % is the number to read, so it's brighter than the record
  rows.forEach((p, i) => {
    const tr = document.createElement('tr'); if (p.player === FS.me) tr.classList.add('me');
    const td = (v, cls) => { const c = document.createElement('td'); c.className = cls || ''; c.textContent = v == null || v === '' ? '—' : v; tr.append(c); return c; };
    td(i + 1, 'n r');
    const nm = td(null, 'who'); nm.textContent = ''; const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-rec-name'; b.textContent = p.player;
    b.addEventListener('click', () => FS.openInRankings(p.player)); nm.append(b);
    for (const k of ['m1_', 'm2_', 'm3_']) { td(p[k + 'games'] ? FS.recStr(p[k + 'wins'], p[k + 'losses'], p[k + 'draws']) : null, 'n gs rec'); td(p[k + 'games'] && p[k + 'winPct'] != null ? p[k + 'winPct'] + '%' : null, 'n pct'); }
    td(FS.recStr(p.tot_wins, p.tot_losses, p.tot_draws), 'n gs rec tot'); td(FS.fmt(p.tot_games), 'n tot'); td(p.tot_winPct != null ? p.tot_winPct + '%' : null, 'n pct tot');
    tb.append(tr);
  });
});

/* Quick stats strip on profile cards */
FS.quick = (el, p) => {
  if (!p) return;
  const MKs = ['m1_', 'm2_', 'm3_'];
  const most = MKs.filter((k) => p[k + 'games']).sort((a, b) => (p[b + 'games'] || 0) - (p[a + 'games'] || 0))[0];
  const t = FS.rows('tournament').find((x) => x.player === p.player);
  const h2hW = MKs.reduce((s, k) => s + (p[k + 'h2hWins'] || 0), 0), h2hL = MKs.reduce((s, k) => s + (p[k + 'h2hLosses'] || 0), 0);
  const streak = Math.max(0, ...MKs.map((k) => p[k + 'bestStreak'] || 0));
  const br = p.bestRating ? FS.rank(p.bestRating, p.bestRatingBoard, p.bestRatingSeason) : null;
  const items = [
    ['Best rating', p.bestRating ? FS.fmt(p.bestRating) + (br ? ' · ' + br[0] : '') + (p.bestRatingSeason && (window.FP_SEASON_SEL || {}).id === 'all' ? ' (Season ' + p.bestRatingSeason + ')' : '') : '—'],
    ['Peak rating', (() => { const v = Math.max(0, ...MKs.map((k) => p[k + 'peak'] || 0)); return v ? FS.fmt(v) : '—'; })()],
    ['Best win streak', streak ? streak + ' in a row' : '—'],
    ['Head-to-head', h2hW + h2hL ? h2hW + '-' + h2hL + ' vs top drivers' : '—'],
    ['Best robot', FS.bestRobotOf(p, 'all') || (most && p[most + 'bestRobot']) || '—'],
    ['Best partner', p.bestPartner || '—'],
    ['Titles', t ? t.titles + (t.titles === 1 ? ' title' : ' titles') + ' · ' + t.events + (t.events === 1 ? ' event' : ' events') : 'no recent events'],
  ];
  if (p.was && p.was.length) items.unshift(['Previously', p.was.join(', ')]);
  const dl = document.createElement('dl'); dl.className = 'fp-quick';
  for (const [k, v] of items) { const d = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; d.append(dt, dd); dl.append(d); }
  el.append(dl);
};

/* "Why is X ahead of you?" - plain-words explanation of the gap between two drivers' Overall OVR */
FS.PART_WORDS = { cRating: ['have a higher rating', 'rating score'], cWin: ['win a bigger share of their games', 'win score'], cAdj: ['win more than their partners and opponents would predict', 'team-adjusted score'], cH2H: ['beat stronger drivers more often', 'head-to-head score'], cForm: ['are in better recent form', 'form score'], cMvp: ['get MVP more often', 'MVP score'] };
FS.whyReasons = (a, b) => {
  const reasons = [], youAhead = [];
  if (FS.modern) {
    const OVR = window.FP_OVR, r1 = (v) => Math.round(v * 10) / 10;
    const ca = OVR.modeCounts(a), cb = OVR.modeCounts(b);
    if (ca && cb) {
      const gaps = OVR.modeGaps(ca, cb);
      // The parts of a Mode OVR, roughly what each adds: the two action parts at their shares (less win strength's
      // share while a mode mixes it in), then results, win strength, age
      const parts = (k, mode) => {
        const sh = (p) => p[k + 'shares'] || {}, ww = OVR.WIN_WEIGHT[mode] || 0;
        const act = (p) => (sh(p).points || 0), ina = (p) => (sh(p).stops || 0) + (sh(p).feeds || 0);
        const both = (f, w) => a[k + f] == null || b[k + f] == null ? null : w * (a[k + f] - b[k + f]);
        return [
          ['scoring (Active)', both('pointsScore', (1 - ww) * (act(a) + act(b)) / 2), 'pointsScore'],
          [(OVR.inactiveSplit(mode).feeds ? 'defense and feeding' : 'defense') + ' (Inactive)', both('inactiveScore', (1 - ww) * (ina(a) + ina(b)) / 2), 'inactiveScore'],
          ['results for the level of their opponents (Results)', both('resultAdjustment', 1), 'resultAdjustment'],
          ['win strength', ww ? both('winOvr', ww) : null, 'winOvr'],
          ['newer games (Age)', both('ageAdjustment', 1), 'ageAdjustment']
        ].filter(([, d]) => d != null && d >= 0.5).sort((x, y) => y[1] - x[1]).slice(0, 2);
      };
      ca.forEach((x, i) => {
        const y = cb[i], d = gaps[i], m = x.mode, k = x.k;
        if (Math.abs(d) < 0.3) return;
        if (d < 0) { youAhead.push(m + ' (you ' + r1(y.own ?? y.counted) + ', them ' + r1(x.own ?? x.counted) + ')'); return; }
        let text;
        const gb = OVR.modeGames(b, k);
        if (y.own == null) text = m + ': you have no ' + m + ' OVR, so it counts as ' + r1(y.counted) + ' (30% of the way from 75 to your average in your other modes). ' + a.player + ' counts ' + r1(x.counted) + '.';
        else {
          text = m + ': ' + a.player + ' is ' + r1(x.own) + ' and you are ' + r1(y.own) + '.';
          const why = x.own > y.own ? parts(k, m) : [];
          if (why.length) text += ' The biggest differences: ' + why.map(([w, v, f]) => w + ' (' + (v > 0 ? '+' : '') + r1(v) + ': ' + r1(a[k + f]) + ' vs your ' + r1(b[k + f]) + ')').join(' and ') + '.';
          if (gb < 30 && y.counted < y.own) text += ' You have only ' + gb + ' ' + m + ' games, so yours counts partly like a missing mode (' + r1(y.counted) + ').';
        }
        // Overall = Ranked + the tournament impact below (share x (Tournament - Ranked)), so a mode's part of the gap is d itself
        reasons.push({ impact: d, text: text + ' This is ' + r1(d) + ' of the gap in Ranked OVR.' });
      });
    } else {
      const match = (text, av, bv) => {
        if (av == null || bv == null || av === bv) return;
        if (av > bv) reasons.push({ impact: av - bv, text: a.player + ' has ' + av + ' ' + text + '. You have ' + bv + '.' });
        else youAhead.push(text + ' (you ' + bv + ', them ' + av + ')');
      };
      match('ranked OVR', a.rankedOverall, b.rankedOverall);
    }
    const impact = (p) => OVR.overall(p.rankedOverall, p.tourneyScore, p.tourneyGames) - p.rankedOverall;
    const d = impact(a) - impact(b);
    if (d > 0.05) reasons.push({ impact: d, text: 'Tournament OVR changes the gap by ' + OVR.round(d) + ' points. ' +
      a.player + ' has ' + (a.tourneyScore ?? 'no recorded') + ' tournament OVR. You have ' + (b.tourneyScore ?? 'no recorded') + '.' });
    if (d < -0.05) youAhead.push('tournament adjustment');
    if (!reasons.length && a.overall === b.overall) reasons.push({ impact: 0, text: 'The overall scores are tied. Ranked OVR and driver name break ties.' });
    return { reasons: reasons.sort((x, y) => y.impact - x.impact), youAhead };
  }
  const MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
  const word = { last: "your last-season level in it", unproven: 'as "unproven" (a below-average top driver)', mixLast: 'partly your last-season level', mixUnproven: 'partly "unproven"' };
  MODES.forEach(([m, k], i) => {
    const ea = a.modeEst && a.modeEst[i], eb = b.modeEst && b.modeEst[i]; if (ea == null || eb == null) return;
    const d = (ea - eb) * FS.MODE_W[i]; const sa = a[k + 'skill'], sb = b[k + 'skill'], gb = b[k + 'games'] || 0, srcB = b.modeSrc && b.modeSrc[i];
    if (d <= 0.3) { if (d < -0.3 && (sa == null || (sb != null && sb > sa))) youAhead.push(m + ' (you ' + (sb ?? '—') + ', them ' + (sa ?? '—') + ')'); return; }
    let text;
    if (sb == null) text = m + ": you haven't played enough " + m + ' (' + gb + ' games), so it counts ' + (word[srcB] || 'as unproven') + ' until you play about 30 games. ' + a.player + (sa != null ? ' is ' + sa + ' in ' + m + '.' : " hasn't either, but their starting point is higher.");
    else if (sa != null && sa > sb) {
      // Only parts that really count (10%+ of this mode's OVR), biggest effect first
      const diffs = Object.keys(FS.PART_WORDS).filter((f) => FS.partW(k, f) >= 0.1).map((f) => [f, (a[k + f] ?? null), (b[k + f] ?? null)]).filter(([, x, y]) => x != null && y != null && x > y).sort((p, q) => FS.partW(k, q[0]) * (q[1] - q[2]) - FS.partW(k, p[0]) * (p[1] - p[2])).slice(0, 2);
      text = m + ': ' + a.player + ' is ' + sa + ' and you are ' + sb + '.' + (diffs.length ? ' They ' + diffs.map(([f, x, y]) => FS.PART_WORDS[f][0] + ' (' + FS.PART_WORDS[f][1] + ' ' + Math.round(x) + ' vs your ' + Math.round(y) + ')').join(', and ') + '.' : '');
      if ((b[k + 'carry'] || 0) > (a[k + 'carry'] || 0)) text += ' A lot of your ' + m + ' wins came with strong partners, so ' + b[k + 'carry'] + ' points were taken off yours' + (a[k + 'carry'] ? ' (' + a[k + 'carry'] + ' off theirs)' : '') + '.';
      if ((srcB === 'mixLast' || srcB === 'mixUnproven') && gb < 30) text += ' You also only have ' + gb + ' ' + m + ' games, so yours still leans on ' + word[srcB] + '.';
    } else text = m + ': you\'re close (' + (sb ?? '—') + ' vs ' + (sa ?? '—') + '), but ' + (srcB && srcB !== 'season' ? 'with only ' + gb + ' games yours still counts ' + (word[srcB] || 'partly as unproven') : 'their score counts more games') + '.';
    reasons.push({ impact: d, text });
  });
  const ta = a.tourneyScore, tb = b.tourneyScore;
  if ((ta || 0) !== (tb || 0) && (ta != null || tb != null)) {
    const d = 0.25 * (Math.min(1, (a.tourneyEvents || 0) / 3) * (ta || 0) - Math.min(1, (b.tourneyEvents || 0) / 3) * (tb || 0)) / 3;
    const ev = (x) => (x || 0) + ' recent official event' + (x === 1 ? '' : 's');
    if (d > 0.3) reasons.push({ impact: d, text: tb == null ? 'Tournaments: ' + a.player + ' has a tournament score of ' + ta + ' from ' + ev(a.tourneyEvents) + ", and you haven't played any of them. Tournaments count for up to 25% of overall." : (ta >= tb ? 'Tournaments: ' + a.player + ' scores ' + ta + ' in tournaments and you score ' + tb + '. Tournaments count for up to 25% of overall.' : 'Tournaments: you score higher (' + tb + ' vs ' + ta + '), but ' + a.player + ' played ' + ev(a.tourneyEvents) + ' and you played ' + ev(b.tourneyEvents) + '. Tournaments count for up to 25% of overall with 3 events, and only about 8% with 1, so theirs counts for more.') });
    else if (d < -0.3) youAhead.push('tournaments (you ' + tb + ', them ' + (ta ?? 'none') + ')');
  }
  if ((b.inactivityPenalty || 0) > (a.inactivityPenalty || 0)) reasons.push({ impact: (b.inactivityPenalty - (a.inactivityPenalty || 0)) / 3, text: "You haven't played ranked in " + b.daysInactive + ' days, which costs ' + b.inactivityPenalty + ' points until you play again.' });
  reasons.sort((x, y) => y.impact - x.impact);
  return { reasons: reasons.slice(0, 3), youAhead };
};
/* The gap as one row per mode plus tournaments: how much each moves Overall (+ helps them, - helps you), in plain words */
FS.WHY_PARTS = { pointsScore: 'scores more points', inactiveScore: 'stops more points on defense', resultAdjustment: 'beats tougher opponents more often',
  winOvr: 'wins more often against similar opponents', ageAdjustment: 'has played more recently' };
FS.whyRows = (a, b) => {
  const OVR = window.FP_OVR; if (!FS.modern || !OVR || !OVR.modeCounts) return null;
  const ca = OVR.modeCounts(a), cb = OVR.modeCounts(b); if (!ca || !cb) return null;
  const gaps = OVR.modeGaps(ca, cb), r1 = (v) => Math.round(v * 10) / 10, show = (v) => v == null ? 'none' : String(r1(v));
  const rows = ca.map((x, i) => {
    const y = cb[i], k = x.k, m = x.mode, d = gaps[i], ww = OVR.WIN_WEIGHT[m] || 0, gb = OVR.modeGames(b, k), ga = OVR.modeGames(a, k);
    const vs = 'Them ' + show(a[k + 'skill'] ?? x.own) + ', you ' + show(b[k + 'skill'] ?? y.own);
    let note;
    if (y.own == null) note = 'You haven\'t played enough ' + m + ' yet, so it counts close to average.';
    else if (x.own == null) note = a.player + ' hasn\'t played enough ' + m + ', so theirs counts close to average.';
    else if (d >= 0.3) {
      // The one or two parts of this mode where they gain the most on you
      const sh = (p) => p[k + 'shares'] || {}, part = (f, w) => a[k + f] == null || b[k + f] == null ? -1 : w * (a[k + f] - b[k + f]);
      const w = { pointsScore: (1 - ww) * ((sh(a).points || 0) + (sh(b).points || 0)) / 2, inactiveScore: (1 - ww) * ((sh(a).stops || 0) + (sh(a).feeds || 0) + (sh(b).stops || 0) + (sh(b).feeds || 0)) / 2,
        resultAdjustment: 1, winOvr: ww, ageAdjustment: 1 };
      const top = Object.keys(FS.WHY_PARTS).map((f) => [f, part(f, w[f])]).filter(([, v]) => v >= 0.5).sort((p, q) => q[1] - p[1]).slice(0, 2).map(([f]) => FS.WHY_PARTS[f]);
      note = top.length ? a.player + ' ' + top.join(', and ') + '.' : 'Small edges add up here.';
      if (gb < 30 && y.counted < y.own) note += ' You have only ' + gb + ' games here, so yours counts closer to average.';
    } else if (d <= -0.3) note = 'You\'re stronger here.' + (ga < 30 && x.counted < x.own ? ' ' + a.player + ' has only ' + ga + ' games here.' : '');
    else note = 'About even.';
    return { label: m, d, vs, note };
  });
  const impact = (p) => OVR.overall(p.rankedOverall, p.tourneyScore, p.tourneyGames) - p.rankedOverall, td = impact(a) - impact(b);
  if (a.tourneyScore != null || b.tourneyScore != null)
    rows.push({ label: 'Tournaments', d: td, vs: 'Them ' + show(a.tourneyScore) + ', you ' + show(b.tourneyScore),
      note: Math.abs(td) < 0.3 ? 'About even.' : td > 0 ? 'Tournaments help ' + a.player + ' more than you.' : 'Tournaments help you more than ' + a.player + '.' });
  return rows;
};
FS.whyChart = (a, b, rows) => {
  const wrap = document.createElement('div'); wrap.className = 'fp-why-rows';
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.d)));
  for (const r of rows) {
    const row = document.createElement('div'); row.className = 'fp-why-row ' + (r.d >= 0.3 ? 'them' : r.d <= -0.3 ? 'you' : 'even');
    const lab = document.createElement('b'); lab.textContent = r.label;
    const bar = document.createElement('span'); bar.className = 'fp-why-bar'; bar.setAttribute('aria-hidden', 'true');
    const fill = document.createElement('i'); fill.style.width = (Math.min(1, Math.abs(r.d) / max) * 50) + '%'; fill.style[r.d >= 0 ? 'left' : 'right'] = '50%'; bar.append(fill);
    const val = document.createElement('strong'); val.textContent = (r.d > 0.05 ? '+' : r.d < -0.05 ? '−' : '') + Math.abs(Math.round(r.d * 10) / 10).toFixed(1);
    const note = document.createElement('small'); note.textContent = r.note + ' ' + r.vs + '.';
    row.append(lab, bar, val, note); wrap.append(row);
  }
  return wrap;
};
FS.showWhy = (name) => {
  const a = FS.find(name), b = FS.find(FS.me); if (!a || !b) return;
  let box = document.getElementById('fp-why');
  if (!box) { box = document.createElement('div'); box.id = 'fp-why'; box.className = 'fp-why'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); document.body.append(box); box.addEventListener('click', (e) => { if (e.target === box) box.hidden = true; }); }
  const card = document.createElement('div'); card.className = 'fp-why-card';
  const close = document.createElement('button'); close.type = 'button'; close.className = 'fp-why-x'; close.textContent = '×'; close.setAttribute('aria-label', 'Close'); close.addEventListener('click', () => { box.hidden = true; });
  const h = document.createElement('h3'); h.textContent = 'Why is ' + a.player + ' ahead of you?';
  const rows = FS.whyRows(a, b);
  if (rows) {
    // Both scores side by side, then one bar per mode: right of the line helps them, left helps you
    const score = document.createElement('div'); score.className = 'fp-why-score';
    const side = (who, p, cls) => { const d = document.createElement('div'); d.className = cls; const n = document.createElement('span'); n.textContent = who; const v = document.createElement('b'); v.textContent = p.overall; const r = document.createElement('small'); r.textContent = FS.rankText(p); d.append(n, v, r); return d; };
    const gap = document.createElement('div'); gap.className = 'fp-why-gap'; gap.textContent = (Math.round((a.overall - b.overall) * 10) / 10).toFixed(1) + ' ahead';
    score.append(side(a.player, a, 'them'), gap, side('You', b, 'you'));
    const lead = document.createElement('p'); lead.className = 'fp-why-sum'; lead.textContent = 'Where the gap comes from. Bars to the right help ' + a.player + '. Bars to the left help you.';
    const foot = document.createElement('p'); foot.className = 'fs-muted fp-why-foot'; foot.textContent = 'All three modes count in Ranked OVR, the ones each driver plays most a bit more. Tournaments count for up to 30% of Overall.';
    card.append(close, h, score, lead, FS.whyChart(a, b, rows), foot);
    box.replaceChildren(card); box.hidden = false; close.focus(); return;
  }
  const sum = document.createElement('p'); sum.className = 'fp-why-sum'; sum.textContent = a.player + ' is ' + a.overall + ' overall (' + FS.rankText(a) + '). You are ' + b.overall + ' (' + FS.rankText(b) + '). This season uses the archived ranking formula.';
  const { reasons, youAhead } = FS.whyReasons(a, b);
  const ul = document.createElement('ul');
  for (const r of reasons) { const li = document.createElement('li'); li.textContent = r.text; ul.append(li); }
  if (!reasons.length) { const li = document.createElement('li'); li.textContent = 'It\'s very close: you\'re within a point or two in every mode, so small differences in rating or wins decide it.'; ul.append(li); }
  card.append(close, h, sum, ul);
  if (youAhead.length) { const p = document.createElement('p'); p.className = 'fp-why-good'; p.textContent = 'Where you\'re ahead: ' + youAhead.join(', ') + '.'; card.append(p); }
  box.replaceChildren(card); box.hidden = false; close.focus();
};
FS.whyLink = (name, text) => { const a = document.createElement('button'); a.type = 'button'; a.className = 'fp-whylink'; a.textContent = text || 'why?'; a.title = 'Why is ' + name + ' ahead of you?'; a.addEventListener('click', (e) => { e.stopPropagation(); FS.showWhy(name); }); return a; };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const w = document.getElementById('fp-why'); if (w) w.hidden = true; } });

/* Shared lookups for Compare and Alliance builder */
/* Lookups by name are built once per data set and kept: the dots, boards and tools ask for drivers hundreds of times */
FS.ix = new Map();
FS.index = (id, build) => {
  const rows = FS.rows(id), hit = FS.ix.get(id);
  if (hit && hit.rows === rows && rows.length) return hit.map;
  const map = build(rows); FS.ix.set(id, { rows, map }); return map;
};
FS.find = (name) => {
  let lc = (name || '').trim().toLowerCase(); if (!lc) return null;
  // Old names (renamed drivers) find the current one
  if (!FS.aliasLc) { FS.aliasLc = new Map(); for (const [k, v] of Object.entries(window.FP_ALIASES || {})) FS.aliasLc.set(k.toLowerCase(), v.toLowerCase()); }
  lc = FS.aliasLc.get(lc) || lc;
  return FS.index('players', (rows) => new Map(rows.map((p) => [p.player.toLowerCase(), p]))).get(lc) || null;
};
FS.pairKey = (a, b) => a + '\u0000' + b;
FS.together = (a, b) => {
  const m = FS.index('teammates', (rows) => { const x = new Map(); for (const r of rows) if (!x.has(FS.pairKey(r.player, r.teammate))) x.set(FS.pairKey(r.player, r.teammate), r); return x; });
  return m.get(FS.pairKey(a, b)) || m.get(FS.pairKey(b, a)) || null;
};
FS.versus = (a, b) => {
  const m = FS.index('rivals', (rows) => { const x = new Map(); for (const r of rows) if (!x.has(FS.pairKey(r.player, r.opponent))) x.set(FS.pairKey(r.player, r.opponent), r); return x; });
  const r = m.get(FS.pairKey(a, b)); if (r) return [r.wins, r.losses];
  const t = m.get(FS.pairKey(b, a)); return t ? [t.losses, t.wins] : null;
};
/* The match predictor's blend: Mode OVR gap 90%, FRSim rating gap 10% (Elo: 400 points is 10 to 1). An OVR gap of
   5.25 in 1v1 or 3.5 in 2v2 and 3v3 is one unit of log-odds, fitted on the 10-day holdout (model 32). On 90 archive games
   after the scoring time this called 72 right; the old blend (rating 45%, head-to-head strength 35%, OVR 20%) 62. The
   head-to-head strength from sampled profile games added nothing (61 right on its own) and is left out. */
FS.PRED_W = { rating: 0.1, ovr: 0.9 };
// Fitted on the saved OVR scale; times the display stretch, since the page's OVRs are stretched (FS.OVR_STRETCH)
FS.OVR_LOGIT = { 1: 5.25 * FS.OVR_STRETCH, 2: 3.5 * FS.OVR_STRETCH, 3: 3.5 * FS.OVR_STRETCH };
// The OVR predictions use: the Mode OVR leaned toward the driver's other modes (predSkill, model 48), which predicts a
// mode's games better than the mode alone; the boards and cards show the mode alone
FS.predOvr = (p, k) => p[k + 'predLin'] ?? FS.linear(p[k + 'predSkill'] ?? p[k + 'skill']) ?? p.overallLin ?? FS.linear(p.overall) ?? 75;
FS.predictP = (dRating, dOvr, size) => 1 / (1 + Math.exp(-(FS.PRED_W.rating * dRating * Math.LN10 / 400 + FS.PRED_W.ovr * dOvr / FS.OVR_LOGIT[size])));
/* One driver against one driver in a mode: same blend as the match predictor */
FS.duel = (a, b, k) => {
  const ra = a[k + 'rating'], rb = b[k + 'rating']; if (ra == null || rb == null) return null;
  const dR = (ra - 8 * (a.inactivityPenalty || 0)) - (rb - 8 * (b.inactivityPenalty || 0));
  return FS.predictP(dR, FS.predOvr(a, k) - FS.predOvr(b, k), Number(k[1]));
};

dash.draw('compare', (el) => {
  el.replaceChildren();
  const P = FS.rows('players'); if (!P.length) return;
  const A = FS.find(FS.cmpA), B = FS.find(FS.cmpB);
  if (!A || !B) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'Pick two drivers from the list.'; el.append(m); return; }
  const T = {}; for (const t of FS.rows('tournament')) T[t.player] = t;
  const ta = T[A.player] || {}, tb = T[B.player] || {};
  const vs = document.createElement('div'); vs.className = 'fp-vs';
  const side = (p, cls) => {
    const c = document.createElement('div'); c.className = 'fp-vs-card ' + cls + (p.player === FS.me ? ' me' : '');
    const n = document.createElement('b'); n.textContent = p.player;
    const o = document.createElement('div'); o.className = 'fp-vs-ovr'; o.append(FS.heat(p.overall, true));
    const s = document.createElement('span'); s.className = 'fs-muted'; s.textContent = (p.overallRank ? '#' + p.overallRank + ' of ' + FS.count : 'not ranked') + ' · ' + p.region;
    c.append(n, o, s); return c;
  };
  const mid = document.createElement('div'); mid.className = 'fp-vs-mid'; mid.textContent = 'VS';
  vs.append(side(A, 'blue'), mid, side(B, 'red'));
  el.append(vs);
  /* Who wins a 1v1 / and head-to-head facts */
  const facts = document.createElement('div'); facts.className = 'fp-facts';
  const fact = (k, v) => { const d = document.createElement('div'); const a = document.createElement('span'); a.textContent = k; const b = document.createElement('b'); b.textContent = v; d.append(a, b); facts.append(d); };
  const odds = FS.duel(A, B, 'm1_');
  fact('1v1 win chance', odds == null ? 'Not enough 1v1 data' : A.player + ' ' + Math.round(odds * 100) + '% · ' + B.player + ' ' + (100 - Math.round(odds * 100)) + '%');
  const h = FS.versus(A.player, B.player);
  fact('Head-to-head', h ? A.player + ' ' + h[0] + '-' + h[1] : 'No recorded games against each other');
  const tg = FS.together(A.player, B.player);
  fact('As teammates', tg ? tg.wins + '-' + tg.losses + ' together (' + tg.winPct + '%)' : 'No recorded games together');
  el.append(facts);
  /* Stat table */
  const rows = [];
  const sec = (t) => rows.push({ sec: t });
  const row = (label, a, b, better, fmt) => rows.push({ label, a, b, better, fmt: fmt || ((v) => (v == null ? '—' : typeof v === 'number' ? FS.fmt(v) : v)) });
  sec('Overall');
  row('Overall OVR', A.overall, B.overall, 1);
  // Overall is Ranked OVR while tournaments don't count toward it: one row then, so the tally doesn't count it twice
  if (A.overall !== A.rankedOverall || B.overall !== B.rankedOverall) row('Ranked OVR', A.rankedOverall, B.rankedOverall, 1);
  row('Tournament OVR', A.tourneyScore, B.tourneyScore, 1);
  row('Change in 7 days', A.ovrDelta7, B.ovrDelta7, 1, (v) => (v == null ? '—' : (v > 0 ? '+' : '') + v));
  row('Days since played', A.daysInactive, B.daysInactive, -1);
  row('Total record', FS.recStr(A.tot_wins, A.tot_losses, A.tot_draws), FS.recStr(B.tot_wins, B.tot_losses, B.tot_draws), 0);
  row('Total win %', A.tot_winPct, B.tot_winPct, 1, (v) => (v == null ? '—' : v + '%'));
  for (const [m, k] of FS.MODES) {
    sec(m);
    row(m + ' OVR', A[k + 'skill'], B[k + 'skill'], 1);
    row('Rating', A[k + 'rating'], B[k + 'rating'], 1);
    row('Peak rating', A[k + 'peak'], B[k + 'peak'], 1);
    row('Win %', A[k + 'winPct'], B[k + 'winPct'], 1, (v) => (v == null ? '—' : v + '%'));
    row('Record', A[k + 'games'] ? A[k + 'wins'] + '-' + A[k + 'losses'] : null, B[k + 'games'] ? B[k + 'wins'] + '-' + B[k + 'losses'] : null, 0);
    if (!FS.modern) row('Head-to-head score', A[k + 'cH2H'], B[k + 'cH2H'], 1);   // a part of the archived formula only
    row('Best win streak', A[k + 'bestStreak'], B[k + 'bestStreak'], 1);
    row('Best robot', FS.bestRobotOf(A, k), FS.bestRobotOf(B, k), 0);
  }
  sec('Tournaments (official)');
  if (!FS.modern) row('Tournament power', ta.tournamentPower, tb.tournamentPower, 1);   // modern: the Tournament OVR row above
  row('Titles', ta.titles, tb.titles, 1);
  row('Points', ta.points, tb.points, 1);
  row('Playoff record', ta.events ? ta.playoffWins + '-' + ta.playoffLosses : null, tb.events ? tb.playoffWins + '-' + tb.playoffLosses : null, 0);
  sec('People');
  row('Best partner', A.bestPartner, B.bestPartner, 0);
  const wrap = document.createElement('div'); wrap.className = 'fs-wrap';
  const tbl = document.createElement('table'); tbl.className = 'fs-mini fp-cmp';
  const th = document.createElement('thead'); th.innerHTML = '<tr><th></th><th class="n blue"></th><th class="n red"></th></tr>';
  th.querySelectorAll('th')[1].textContent = A.player; th.querySelectorAll('th')[2].textContent = B.player;
  const tbody = document.createElement('tbody');
  let aw = 0, bw = 0;
  for (const r of rows) {
    const tr = document.createElement('tr');
    if (r.sec) { tr.className = 'sec'; const td = document.createElement('td'); td.colSpan = 3; td.textContent = r.sec; tr.append(td); tbody.append(tr); continue; }
    const l = document.createElement('td'); l.textContent = r.label;
    const ca = document.createElement('td'); ca.className = 'n'; ca.textContent = r.fmt(r.a);
    const cb = document.createElement('td'); cb.className = 'n'; cb.textContent = r.fmt(r.b);
    if (r.better && typeof r.a === 'number' && typeof r.b === 'number' && r.a !== r.b) {
      const aWins = (r.a - r.b) * r.better > 0;
      (aWins ? ca : cb).classList.add('win'); if (aWins) aw++; else bw++;
    }
    tr.append(l, ca, cb); tbody.append(tr);
  }
  tbl.append(th, tbody); wrap.append(tbl);
  const tally = document.createElement('p'); tally.className = 'fp-tally';
  tally.textContent = A.player + ' leads ' + aw + ' stats · ' + B.player + ' leads ' + bw;
  el.append(tally, wrap);
});

/* Alliance builder: 3v3 OVR plus chemistry (record together), with a small bonus or penalty per pair */
// No 3v3 OVR: their Overall, like the predictor (3v3 OVR averages within 0.1 of Overall for drivers with both);
// not on the site: average (75)
FS.ovr3 = (p) => (p.m3_skill != null ? p.m3_skill : p.overall ?? 75);
FS.chem = (a, b) => {
  const m = FS.together(a, b);
  if (!m || m.games < 5) return { bonus: 0, text: 'no games together' };
  const bonus = Math.max(-4, Math.min(4, ((m.winPct - 60) / 8) * Math.min(1, m.games / 20)));
  return { bonus, text: m.wins + '-' + m.losses + ' together' };
};
/* Event pool and crossed-out drivers, shared by the builder, the draft board and the past-picks review */
FS.ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
FS.evClean = (s) => String(s || '').replace(/Â/g, '').replace(/\s+/g, ' ').trim();
FS.alEvents = () => { const has = new Set(FS.rows('eventQuals').map((q) => q.eventId)); return FS.rows('events').filter((e) => has.has(e.eventId)).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(a.event).localeCompare(String(b.event))); };
FS.alPoolSet = () => (FS.alPool && FS.alPool !== 'all' ? new Set(FS.rows('eventQuals').filter((q) => q.eventId === FS.alPool).map((q) => q.player)) : null);
/* 8-alliance draft: FS.draft[i] = [captain, 1st pick, 2nd pick]; pick order = captains 1-8, round 1 (1-8), round 2 (8-1) */
FS.draft = FS.draft || Array.from({ length: 8 }, () => ['', '', '', '']);
FS.draftOrder = () => [...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i, 0]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i, 1]), ...[7, 6, 5, 4, 3, 2, 1, 0].map((i) => [i, 2])];
FS.draftNames = () => new Set(FS.draft.flat().map((s) => s.trim().toLowerCase()).filter(Boolean));
FS.draftNext = () => FS.draftOrder().find(([i, s]) => !FS.draft[i][s].trim() && (s === 0 || FS.draft[i][0].trim())) || null;
FS.eventAlliances = (id) => {
  const A = {};
  for (const r of FS.rows('eventPlayoffs').filter((x) => x.eventId === id)) for (const s of [r.sideA, r.sideB]) {
    const m = /Alliance (\d+):\s*(.*)/.exec(s || ''); if (m && !A[m[1]]) A[m[1]] = m[2].split(',').map((x) => x.trim()).filter(Boolean);
  }
  return A;
};
FS.redrawDraft = () => { dash.draw('al-draft'); dash.draw('alliance'); };
FS.boardClick = (name) => {
  const lc = name.toLowerCase();
  for (const row of FS.draft) for (let s = 0; s < 4; s++) if (row[s].trim().toLowerCase() === lc) { row[s] = ''; FS.redrawDraft(); return; }
  if (FS.takenSet(true).has(lc)) { FS.toggleTaken(name); return; }
  const nx = FS.draftNext(); if (nx) { FS.draft[nx[0]][nx[1]] = name; FS.redrawDraft(); return; }
  FS.toggleTaken(name);
};
// Best driver still free for a slot, with the alliance's current members as partners
FS.draftBest = (i, s, n) => {
  const pool = FS.alPoolSet(), taken = FS.takenSet();
  const partners = FS.draft[i].slice(0, s).map(FS.find).filter(Boolean);
  return FS.rows('players').filter((p) => p.overall != null && (!pool || pool.has(p.player)) && !taken.has(p.player.toLowerCase()))
    .map((p) => { const sc = FS.pickScore(p, partners); return { p, ovr: sc.ovr, score: sc.ovr + sc.bonus }; }).sort((a, b) => b.score - a.score).slice(0, n || 1);
};
FS.takenSet = (manualOnly) => { const t = new Set((FS.alTaken || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)); if (!manualOnly) for (const n of FS.draftNames()) t.add(n); return t; };
FS.toggleTaken = (name) => {
  const names = (FS.alTaken || '').split(',').map((s) => s.trim()).filter(Boolean);
  const i = names.findIndex((n) => n.toLowerCase() === name.toLowerCase());
  if (i >= 0) names.splice(i, 1); else names.push(name);
  FS.alTaken = names.join(', '); document.querySelectorAll('#al-taken').forEach((inp) => { inp.value = FS.alTaken; });
  dash.draw('alliance'); dash.draw('al-board');
};
FS.pickScore = (p, partners) => { const ch = partners.map((q) => FS.chem(q.player, p.player)); return { ovr: FS.ovr3(p), bonus: ch.length ? ch.reduce((s, c) => s + c.bonus, 0) / ch.length : 0, ch }; };
dash.draw('alliance', (el) => {
  el.replaceChildren();
  const pool = FS.alPoolSet();
  const P = FS.rows('players').filter((p) => p.overall != null && (!pool || pool.has(p.player))); if (!P.length) return;
  const cap = FS.find(FS.alCap);
  if (!cap) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'Type a captain from the list to see suggested picks.'; el.append(m); return; }
  const taken = FS.takenSet();
  const free = (p, used) => !used.includes(p.player) && !taken.has(p.player.toLowerCase());
  const rank = (used, partners) => P.filter((p) => free(p, used)).map((p) => {
    const ch = partners.map((q) => FS.chem(q.player, p.player));
    const bonus = ch.reduce((s, c) => s + c.bonus, 0) / ch.length;
    return { p, ovr: FS.ovr3(p), bonus, text: ch.map((c, i) => (partners.length > 1 ? partners[i].player + ': ' : '') + c.text).join(' · '), score: FS.ovr3(p) + bonus };
  }).sort((a, b) => b.score - a.score);
  const firstList = rank([cap.player], [cap]);
  const p1 = FS.find(FS.alP1) || (firstList[0] && firstList[0].p);
  const secondList = p1 ? rank([cap.player, p1.player], [cap, p1]) : [];
  const p2 = FS.find(FS.alP2) || (secondList[0] && secondList[0].p);
  FS.alTeam = [cap, p1, p2].filter(Boolean).map((p) => p.player);
  /* Alliance summary */
  const team = [cap, p1, p2].filter(Boolean);
  const pairs = []; for (let i = 0; i < team.length; i++) for (let j = i + 1; j < team.length; j++) pairs.push(FS.chem(team[i].player, team[j].player).bonus);
  const avg = team.reduce((s, p) => s + FS.ovr3(p), 0) / team.length;
  const chemAvg = pairs.length ? pairs.reduce((s, x) => s + x, 0) / pairs.length : 0;
  const allianceOvr = Math.min(99, Math.round(avg + chemAvg));
  const sum = document.createElement('div'); sum.className = 'fp-alliance';
  [['Captain', cap], ['1st pick', p1], ['2nd pick', p2]].forEach(([role, p]) => {
    const c = document.createElement('div'); c.className = 'fp-slot' + (p && p.player === FS.me ? ' me' : '');
    const r = document.createElement('span'); r.className = 'fs-muted'; r.textContent = role;
    const n = document.createElement('b'); n.textContent = p ? p.player : '—';
    c.append(r, n); if (p) c.append(FS.heat(FS.ovr3(p), true)); sum.append(c);
  });
  const tot = document.createElement('div'); tot.className = 'fp-slot total';
  const tl = document.createElement('span'); tl.className = 'fs-muted'; tl.textContent = 'Alliance OVR';
  const tv = document.createElement('b'); tv.className = 'big'; tv.textContent = allianceOvr;
  const tc = document.createElement('span'); tc.className = 'fs-muted'; tc.textContent = 'chemistry ' + (chemAvg >= 0 ? '+' : '') + chemAvg.toFixed(1);
  tot.append(tl, tv, tc); sum.append(tot);
  el.append(sum);
  /* Suggestion lists */
  const lists = document.createElement('div'); lists.className = 'fp-picklists';
  const list = (title, items, slot, chosen) => {
    const box = document.createElement('div'); box.className = 'fp-picks';
    const h = document.createElement('h3'); h.textContent = title; box.append(h);
    for (const it of items.slice(0, 6)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-pick' + (chosen && it.p.player === chosen.player ? ' on' : '');
      const n = document.createElement('b'); n.textContent = it.p.player + (it.p.player === FS.me ? ' (you)' : '');
      const t = document.createElement('span'); t.className = 'fs-muted'; t.textContent = it.text + (it.bonus ? ' · chemistry ' + (it.bonus > 0 ? '+' : '') + it.bonus.toFixed(1) : '');
      const w = document.createElement('span'); w.className = 'who'; w.append(n, t);
      b.append(w, FS.heat(it.ovr, true));
      b.addEventListener('click', () => {
        const inp = document.getElementById(slot); if (inp) inp.value = it.p.player;
        if (slot === 'al-p1') { FS.alP1 = it.p.player; FS.alP2 = ''; const i2 = document.getElementById('al-p2'); if (i2) i2.value = ''; } else FS.alP2 = it.p.player;
        dash.draw('alliance');
      });
      box.append(b);
    }
    lists.append(box);
  };
  list('Best 1st picks for ' + cap.player, firstList, 'al-p1', p1);
  if (p1) list('Best 2nd picks with ' + p1.player, secondList, 'al-p2', p2);
  el.append(lists);
  dash.draw('al-board');
});

/* Alliance cards (8 alliances: captain, pick 1, pick 2, sub), used for the custom draft and for real past events.
   rows[i] = [captain, pick1, pick2, sub]; opts.edit: slots are text boxes; opts.next: [i, slot] on the clock;
   opts.note(i, s): small text under a name (e.g. a pick verdict); opts.place(i): how the alliance finished. */
FS.SLOTS = ['Captain', 'Pick 1', 'Pick 2', 'Sub'];
FS.allianceOvr = (names) => {
  const team = names.map(FS.find).filter(Boolean); if (!team.length) return null;
  const pairs = []; for (let a = 0; a < team.length; a++) for (let c = a + 1; c < team.length; c++) pairs.push(FS.chem(team[a].player, team[c].player).bonus);
  return Math.min(99, Math.round(team.reduce((x, p) => x + FS.ovr3(p), 0) / team.length + (pairs.length ? pairs.reduce((x, y) => x + y, 0) / pairs.length : 0)));
};
FS.allianceGrid = (rows, opts) => {
  const o = opts || {};
  const grid = document.createElement('div'); grid.className = 'fp-draft';
  rows.forEach((row, i) => {
    const card = document.createElement('div'); card.className = 'fp-dcard' + (row.some((x) => (x || '').trim().toLowerCase() === (FS.me || '').toLowerCase()) ? ' me' : '') + (o.place && o.place(i) === 1 ? ' champ' : '');
    const h = document.createElement('div'); h.className = 'fp-dcard-h';
    const t = document.createElement('b'); t.textContent = 'Alliance ' + (i + 1); h.append(t);
    const pl = o.place ? o.place(i) : null; if (pl) { const s = document.createElement('span'); s.className = 'fp-dplace'; s.textContent = pl === 1 ? '🏆 Champions' : FS.ord(pl); h.append(s); }
    const ov = FS.allianceOvr(row.slice(0, 3)); if (ov != null) h.append(FS.heat(ov, true));
    card.append(h);
    FS.SLOTS.forEach((lab, s) => {
      const name = (row[s] || '').trim(); if (!o.edit && !name && s === 3) return;
      const r = document.createElement(o.edit ? 'label' : 'div'); r.className = 'fp-arow' + (o.next && o.next[0] === i && o.next[1] === s ? ' next' : '') + (s === 3 ? ' sub' : '');
      const sp = document.createElement('span'); sp.className = 'lab'; sp.textContent = lab; r.append(sp);
      const p = FS.find(name);
      if (o.edit) {
        const inp = document.createElement('input'); inp.type = 'text'; inp.value = name; inp.setAttribute('list', 'fs-names'); inp.autocomplete = 'off'; inp.spellcheck = false; inp.placeholder = o.next && o.next[0] === i && o.next[1] === s ? 'on the clock' : '';
        inp.setAttribute('aria-label', 'Alliance ' + (i + 1) + ' ' + lab);
        inp.addEventListener('change', () => { const q = FS.find(inp.value); FS.draft[i][s] = q ? q.player : inp.value.trim(); FS.redrawDraft(); });
        r.append(inp);
      } else {
        const n = document.createElement('span'); n.className = 'nm'; n.textContent = name || '—'; r.append(n);
      }
      if (p) { const v = document.createElement('span'); v.className = 'ov'; v.textContent = Math.round(FS.ovr3(p)); v.title = p.m3_skill != null ? '3v3 OVR' : 'Overall (no 3v3 OVR)'; r.append(v); }
      const note = o.note ? o.note(i, s) : null;
      if (note) { const nt = document.createElement('span'); nt.className = 'fp-verdict dot ' + note.cls; nt.textContent = note.text; nt.title = note.title || ''; r.append(nt); }
      card.append(r);
    });
    grid.append(card);
  });
  return grid;
};

/* Available: every driver in the pool not placed yet, best 3v3 OVR first; click to put them in the next open slot */
dash.draw('al-board', (el) => {
  el.replaceChildren();
  const pool = FS.alPoolSet(), taken = FS.takenSet(), placed = FS.draftNames(), manual = FS.takenSet(true);
  const q = (FS.alBoardQ || '').trim().toLowerCase();
  const all = FS.rows('players').filter((p) => p.overall != null && (!pool || pool.has(p.player))).sort((a, b) => FS.ovr3(b) - FS.ovr3(a) || (b.overall || 0) - (a.overall || 0));
  const rankOf = new Map(all.map((p, i) => [p.player, i + 1]));
  const free = all.filter((p) => !taken.has(p.player.toLowerCase()));
  document.querySelectorAll('#al-avail-n').forEach((x) => { x.textContent = free.length; });
  const list = document.createElement('div'); list.className = 'fp-board';
  const item = (p, out) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-dpick' + (out ? ' out' : '') + (p.player === FS.me ? ' me' : '');
    b.title = out ? 'Crossed out: click to put back' : 'Put ' + p.player + ' in the next open slot';
    const r = document.createElement('span'); r.className = 'rk'; r.textContent = rankOf.get(p.player);
    const n = document.createElement('span'); n.className = 'nm'; n.textContent = p.player;
    const s = document.createElement('span'); s.className = 'sm'; s.textContent = p.overall + ' overall';
    b.append(r, n, s, FS.heat(FS.ovr3(p), true));
    b.addEventListener('click', () => FS.boardClick(p.player));
    return b;
  };
  const shown = free.filter((p) => !q || p.player.toLowerCase().includes(q));
  shown.forEach((p) => list.append(item(p, false)));
  if (!shown.length) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = q ? 'No available driver matches.' : 'Nobody left.'; list.append(m); }
  const crossed = all.filter((p) => manual.has(p.player.toLowerCase()) && !placed.has(p.player.toLowerCase()) && (!q || p.player.toLowerCase().includes(q)));
  if (crossed.length) { const h = document.createElement('p'); h.className = 'fp-avail-sub'; h.textContent = 'Crossed out (' + crossed.length + ')'; list.append(h); crossed.forEach((p) => list.append(item(p, true))); }
  el.append(list);
  if (pool) { const miss = [...pool].filter((n) => !rankOf.has(n)).length; if (miss) { const m = document.createElement('p'); m.className = 'fs-muted sm'; m.textContent = miss + ' more drivers at this event have no ranked data, so they aren\'t listed.'; el.append(m); } }
});

/* Custom alliance selection: who's on the clock, then the 8 editable alliances */
dash.draw('al-draft', (el) => {
  el.replaceChildren();
  const nx = FS.draftNext();
  const clock = document.createElement('div'); clock.className = 'fp-clock';
  if (nx) {
    const [i, s] = nx; const lab = document.createElement('b'); lab.textContent = 'On the clock: Alliance ' + (i + 1) + ' · ' + FS.SLOTS[s].toLowerCase();
    clock.append(lab);
    const best = FS.draftBest(i, s, 4);
    if (best.length) { const t = document.createElement('span'); t.className = 'fs-muted'; t.textContent = 'Best available:'; clock.append(t); }
    for (const o of best) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-chip'; b.textContent = o.p.player + ' ' + Math.round(o.ovr); b.title = 'Put ' + o.p.player + ' here'; b.addEventListener('click', () => { FS.draft[i][s] = o.p.player; FS.redrawDraft(); }); clock.append(b); }
  } else { const lab = document.createElement('b'); lab.textContent = 'Every captain and pick is filled.'; clock.append(lab); }
  el.append(clock, FS.allianceGrid(FS.draft, { edit: true, next: nx }));
});
/* Past events: each alliance pick vs the best driver still available at that moment */
dash.draw('al-review', (el) => {
  el.replaceChildren();
  const ev = FS.rows('events').find((e) => e.eventId === FS.alEv);
  if (!ev) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'No past events with alliances yet.'; el.append(m); return; }
  const A = {};
  for (const r of FS.rows('eventPlayoffs').filter((x) => x.eventId === ev.eventId)) for (const s of [r.sideA, r.sideB]) {
    const m = /Alliance (\d+):\s*(.*)/.exec(s || ''); if (m && !A[m[1]]) A[m[1]] = m[2].split(',').map((x) => x.trim()).filter(Boolean);
  }
  const nums = Object.keys(A).map(Number).sort((a, b) => a - b);
  if (!nums.length) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'This event has no playoff alliances recorded.'; el.append(m); return; }
  const there = new Set(FS.rows('eventQuals').filter((q) => q.eventId === ev.eventId).map((q) => q.player));
  nums.forEach((n) => A[n].forEach((x) => there.add(x)));
  const used = new Set(nums.map((n) => A[n][0]));
  const place = {}; for (const r of FS.rows('playerEvents').filter((x) => x.eventId === ev.eventId)) place[r.player] = r.place;
  const steps = [...nums.map((n) => [n, 1]), ...nums.slice().reverse().map((n) => [n, 2])].filter(([n, s]) => A[n][s]);
  const rows = []; let best = 0, known = 0, miss = null;
  for (const [n, s] of steps) {
    const al = A[n], chosen = al[s], partners = al.slice(0, s).map(FS.find).filter(Boolean);
    const opts = [...there].filter((x) => !used.has(x)).map(FS.find).filter(Boolean).map((p) => { const sc = FS.pickScore(p, partners); return { p, ovr: sc.ovr, score: sc.ovr + sc.bonus }; }).sort((a, b) => b.score - a.score);
    const c = opts.find((o) => o.p.player === chosen); const top = opts[0];
    let verdict, cls, better = '';
    if (!c) { verdict = 'No data'; cls = ''; }
    else {
      known++; const gap = top.score - c.score;
      if (top.p.player === chosen || gap <= 1.5) { verdict = 'Best pick'; cls = 'good'; best++; }
      else if (gap <= 4) { verdict = 'Good pick'; cls = 'ok'; }
      else { verdict = 'Better available'; cls = 'bad'; if (!miss || gap > miss.gap) miss = { gap, n, chosen, alt: top.p.player }; }
      if (top.p.player !== chosen) better = top.p.player + ' (' + Math.round(top.ovr) + ')';
    }
    rows.push({ n, s, chosen, ovr: c ? Math.round(c.ovr) : null, verdict, cls, better, rank: c ? opts.indexOf(c) + 1 : null });
    used.add(chosen);
  }
  const champ = nums.find((n) => place[A[n][0]] === 1);
  const sum = document.createElement('p');
  sum.textContent = (known ? best + ' of ' + known + ' picks were the best driver still available.' : '') + (miss ? ' Biggest miss: alliance ' + miss.n + ' took ' + miss.chosen + ' while ' + miss.alt + ' was still there.' : '') + (champ ? ' Champions: alliance ' + champ + ' (' + A[champ].join(', ') + ').' : ev.champion ? ' Champions: ' + ev.champion + '.' : '');
  const redo = document.createElement('button'); redo.type = 'button'; redo.className = 'fs-plain-btn'; redo.textContent = 'Redo this draft with the real captains';
  redo.addEventListener('click', () => { const sel = document.getElementById('al-pool'); if (sel) { sel.value = ev.eventId; sel.dispatchEvent(new Event('change')); } const d = document.querySelector('[data-draw="al-draft"]'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  el.append(sum, redo);
  /* Alliances and how they finished */
  // Subs (backups) aren't in the playoff line-ups; match each to the alliance that finished in the same place, when that's unique
  const maxN = Math.max(8, ...nums);
  const real = Array.from({ length: maxN }, (_, i) => (A[i + 1] || []).slice(0, 3).concat(['', '', '']).slice(0, 3).concat(['']));
  for (const r of FS.rows('playerEvents').filter((x) => x.eventId === ev.eventId && x.role === 'backup' && x.place)) {
    const same = nums.filter((n) => place[A[n][0]] === r.place); if (same.length === 1) real[same[0] - 1][3] = r.player;
  }
  const verdictAt = {}; rows.forEach((r) => { verdictAt[(r.n - 1) + '|' + r.s] = r; });
  el.append(FS.allianceGrid(real, {
    place: (i) => (A[i + 1] ? place[A[i + 1][0]] || null : null),
    note: (i, s) => { const r = verdictAt[i + '|' + s]; if (!r || !r.cls) return null; return { cls: r.cls, text: r.cls === 'good' ? '✓' : r.cls === 'ok' ? '~' : '!', title: r.verdict + (r.better ? ' · best still available: ' + r.better : '') }; }
  }));
  const key = document.createElement('p'); key.className = 'fs-muted sm'; key.innerHTML = '<span class="fp-verdict dot good">✓</span> best pick &nbsp; <span class="fp-verdict dot ok">~</span> good pick &nbsp; <span class="fp-verdict dot bad">!</span> a better driver was still available (details in the table)';
  el.append(key);
  const wrap = document.createElement('div'); wrap.className = 'fs-wrap';
  const tbl = document.createElement('table'); tbl.className = 'fs-mini';
  tbl.innerHTML = '<thead><tr><th class="n">Pick</th><th>Alliance</th><th>Picked</th><th class="n">3v3 OVR</th><th>Verdict</th><th>Best still available</th></tr></thead>';
  const tb = document.createElement('tbody');
  rows.forEach((r, i) => {
    const tr = document.createElement('tr');
    const td = (v, c) => { const x = document.createElement('td'); if (c) x.className = c; if (v instanceof Node) x.append(v); else x.textContent = v == null ? '—' : v; tr.append(x); };
    td(i + 1, 'n'); td(r.n + ' · ' + (r.s === 1 ? '1st pick' : '2nd pick')); td(r.chosen); td(r.ovr, 'n');
    const v = document.createElement('span'); v.className = 'fp-verdict ' + r.cls; v.textContent = r.verdict + (r.rank && r.rank > 1 ? ' (#' + r.rank + ')' : ''); td(v);
    td(r.better || (r.cls === 'good' ? 'They were' : '—'));
    tb.append(tr);
  });
  tbl.append(tb); wrap.append(tbl); el.append(wrap);
});

/* Suggestions: sent to the form inbox set in js/config.js on the website. */
FS.SITE = window.FP_SITE || 'https://firstpickranking.vercel.app/';
FS.sg = FS.sg || { state: 'idle' };
dash.draw('suggest-status', (el) => {
  el.replaceChildren();
  const s = FS.sg.state;
  if (!window.FP_CONFIG) {
    el.append('Suggestions are sent from the First Pick website: ');
    const a = document.createElement('a'); a.href = FS.SITE + '#suggestions'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = FS.SITE.replace(/^https:\/\//, '').replace(/\/$/, '');
    el.append(a);
    return;
  }
  el.textContent = s === 'sending' ? 'Sending…'
    : s === 'sent' ? 'Thanks, your suggestion was sent.'
    : s === 'empty' ? 'Write a suggestion first.'
    : s === 'setup' ? 'Suggestions aren\'t switched on yet. Check back soon.'
    : s === 'error' ? 'That didn\'t send. Check your connection and try again.'
    : '';
});
FS.sendSuggestion = async (form) => {
  const val = (id) => ((form.querySelector('#' + id) || {}).value || '').trim();
  if (val('sg-trap')) { FS.sg.state = 'sent'; dash.draw('suggest-status'); return; }
  if (!window.FP_CONFIG) return;
  if (!val('sg-msg')) { FS.sg.state = 'empty'; dash.draw('suggest-status'); return; }
  const endpoint = (window.FP_CONFIG.suggestionsEndpoint || '').trim();
  const netlify = endpoint === 'netlify';
  if (!netlify && !/^https:\/\//.test(endpoint)) { FS.sg.state = 'setup'; dash.draw('suggest-status'); return; }
  FS.sg.state = 'sending'; dash.draw('suggest-status');
  form.querySelectorAll('#sg-send').forEach((b) => { b.disabled = true; });
  try {
    const fields = { username: val('sg-name'), type: val('sg-type'), message: val('sg-msg') };
    // Suggestions go to the Netlify Forms inbox. On a Netlify site that's "/"; from this site the form is
    // posted across to the Netlify site (the reply can't be read cross-site, so a sent request counts as sent).
    const onNetlify = /netlify\.app$/.test(location.hostname);
    const res = netlify
      ? await fetch(onNetlify ? '/' : 'https://firstpicks.netlify.app/', { method: 'POST', mode: onNetlify ? 'same-origin' : 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ 'form-name': 'suggestions', ...fields }).toString() }).then((r) => (r.type === 'opaque' ? { ok: true } : r))
      : await fetch(endpoint, { method: 'POST', headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, _subject: 'First Pick suggestion: ' + fields.type }) });
    FS.sg.state = res.ok ? 'sent' : 'error';
    if (res.ok) form.querySelectorAll('#sg-msg').forEach((t) => { t.value = ''; });
  } catch (e) { FS.sg.state = 'error'; }
  form.querySelectorAll('#sg-send').forEach((b) => { b.disabled = false; });
  dash.draw('suggest-status');
};

dash.draw('smurfs', (tb) => {
  tb.replaceChildren();
  for (const s of FS.rows('excluded')) {
    const tr = document.createElement('tr'); tr.setAttribute('data-key', encodeURIComponent(s.player));
    const td = (v, n) => { const c = document.createElement('td'); c.textContent = v == null ? '—' : v; if (n) c.className = 'n'; tr.append(c); };
    td(s.player); td(s.hoursPlayed, 1); td(s.accountAgeDays, 1); td(s.bestRating == null ? null : FS.fmt(s.bestRating), 1); td(s.rankedGames, 1); td(s.reason);
    tb.append(tr);
  }
});

/* Tournaments */
// Rank line under a Tournament OVR: the board rank, or why there is none (too few recent tournament games)
FS.tRankText = (t) => {
  if (t.tournamentRank != null) return '#' + t.tournamentRank;
  if (!FS.modern || t.tournamentPower == null) return '';
  const w = t.ovrWeight ?? t.ovrGames ?? 0, min = (window.FP_OVR || {}).TOURNAMENT_MIN_GAMES ?? 8;
  return w < min ? 'Not ranked · ' + w + ' of ' + min + ' recent games' : '';
};
dash.draw('t-you', (el) => {
  const t = FS.rows('tournament').find((r) => r.player === FS.me);
  el.replaceChildren();
  if (!t) { el.classList.toggle('dash-skeleton', dash.data('tournament').status === 'loading'); if (dash.data('tournament').status === 'ok') el.textContent = FS.me ? FS.me + ' has not played an official tournament.' : 'Type your FRSim username at the top to see your tournament card here.'; return; }
  el.classList.remove('dash-skeleton');
  el.append(FS.nameBlock('Your tournaments', t.player));
  FS.big(el, FS.modern ? 'Tournament OVR' : 'Tournament power', t.tournamentPower == null ? '—' : String(t.tournamentPower),
    FS.tRankText(t), 'tournamentPower', t.player, 'tournament');
  FS.big(el, 'Titles', String(t.titles), t.events + (t.events === 1 ? ' event' : ' events') + ' · ' + t.points + ' points', 'titles', t.player, 'tournament');
  FS.big(el, 'Playoffs', t.playoffWins + '-' + t.playoffLosses, 'quals ' + t.qualWins + '-' + t.qualLosses, 'playoffWins', t.player, 'tournament');
  const dl = document.createElement('dl'); dl.className = 'fs-kv';
  const row = (a, b) => { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; dl.append(dt, dd); };
  row('Roles', t.captain + ' captain · ' + t.firstPick + ' 1st pick · ' + t.secondPick + ' 2nd pick');
  row('Best win', t.bestWin || '—'); row('Clutch / upset wins', t.clutchWins + ' / ' + t.upsetWins); row('Comebacks', String(t.comebackSeries)); row('Best qual rank', t.bestQualRank || '—');
  const more = document.createElement('details'); more.className = 'fp-built fp-wide';
  const sum = document.createElement('summary'); sum.textContent = 'Roles and highlights';
  more.append(sum, dl); el.append(more);
});

// [section, field, icon, title, what it counts, how a row reads ({ value, unit, note })]
FS.AWARDS = [
  ['roles', 'titles', 'trophy', 'Most titles', 'Events won, super finals included.', (r) => ({ value: r.titles, unit: r.titles === 1 ? 'title' : 'titles', note: FS.plural(r.events, 'event') })],
  ['roles', 'captainTitles', 'crown', 'Best captains', 'Titles won as alliance captain.', (r) => ({ value: r.captainTitles, unit: 'as captain' })],
  ['roles', 'firstPickTitles', 'userplus', 'Best 1st picks', 'Titles won as the first pick.', (r) => ({ value: r.firstPickTitles, unit: 'as 1st pick' })],
  ['roles', 'secondPickTitles', 'users', 'Best 2nd picks', 'Titles won as the second pick.', (r) => ({ value: r.secondPickTitles, unit: 'as 2nd pick' })],
  ['playoffs', 'playoffWins', 'swords', 'Playoff machines', 'Most playoff match wins.', (r) => ({ value: r.playoffWins + '-' + r.playoffLosses, unit: 'in playoffs' })],
  ['playoffs', 'comebackSeries', 'up', 'Comeback kings', 'Series won after losing game 1.', (r) => ({ value: r.comebackSeries, unit: r.comebackSeries === 1 ? 'comeback' : 'comebacks' })],
  ['playoffs', 'lowerBracketWins', 'down', 'Lower bracket runs', 'Wins after dropping to the lower bracket.', (r) => ({ value: r.lowerBracketWins, unit: r.lowerBracketWins === 1 ? 'win' : 'wins', note: FS.plural(r.lowerBracketTitles, 'title') })],
  ['playoffs', 'clutchWins', 'clock', 'Clutch', 'Wins decided by under 3% of the score.', (r) => ({ value: r.clutchWins, unit: r.clutchWins === 1 ? 'clutch win' : 'clutch wins' })],
  ['events', 'upsetWins', 'zap', 'Giant slayers', 'Wins as the underdog.', (r) => ({ value: r.upsetWins, unit: r.upsetWins === 1 ? 'upset' : 'upsets' })],
  ['events', 'avgOppStrength', 'shield', 'Toughest schedule', 'Strongest average opponents (3+ events).', (r) => ({ value: FS.fmt(r.avgOppStrength), unit: 'avg opponent' })],
  ['events', 'pointsPerEvent', 'target', 'Best per event', 'Most points per event (3+ events).', (r) => ({ value: r.pointsPerEvent, unit: 'per event' })]
];
dash.draw('t-awards', (el) => {
  const T = FS.rows('tournament');
  el.replaceChildren();
  if (!T.length) { el.classList.toggle('dash-skeleton', dash.data('tournament').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  // Grouped like Leaders, four short cards to a row; titles and roles show, the rest open with one button and stay open
  const known = new Set(T.map((r) => r.player)), open = { can: (n) => known.has(n), go: (n) => FS.tpick(n) };
  const S = { roles: FS.statSection(el, 'Titles and roles'), playoffs: FS.statSection(el, 'Playoffs'), events: FS.statSection(el, 'Upsets and schedule') };
  for (const [sec, f, icon, title, desc, fmt] of FS.AWARDS) {
    const pool = (f === 'avgOppStrength' || f === 'pointsPerEvent') ? T.filter((r) => r.events >= 3) : T;
    const top = pool.filter((r) => r[f] != null && r[f] > 0).sort((a, b) => b[f] - a[f] || b.points - a.points).slice(0, 10);
    S[sec].add(FS.statCard({ id: 'award-' + f, icon, title, desc, rows: top.map((r) => Object.assign({ names: [r.player] }, fmt(r))), open, shown: 3, notes: 'all' }));
  }
  const extra = [S.playoffs.sec, S.events.sec].filter((s) => !s.hidden);
  if (extra.length) {
    const n = el.querySelectorAll('.fp-stat').length;
    const show = () => extra.forEach((s) => { s.hidden = !FS.allAwards; });
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fs-plain-btn fp-allawards';
    const label = () => { b.textContent = FS.allAwards ? 'Show fewer standouts' : 'Show all ' + n + ' standouts'; b.setAttribute('aria-expanded', String(!!FS.allAwards)); };
    b.addEventListener('click', () => { FS.allAwards = !FS.allAwards; show(); label(); });
    show(); label(); el.append(b);
  }
});

/* Tournament board columns, all shown, in labeled groups (Tournament OVR first; the rest don't count toward it).
   [field, label, kind]: kind 'text' is shown as is, 'fmt' with thousands. */
FS.TCOLS = () => [
  [null, [['tournamentRank', '#'], ['player', 'Driver', 'text'], ['tournamentPower', 'Tournament OVR', 'skill']]],
  ['Events', [...(FS.modern ? [] : [['eventScore', 'Event score']]), ['events', 'Events'], ['titles', 'Titles'], ['finals', 'Finals'], ['top4', 'Top 4'], ['points', 'Points']]],
  ['Qualifications', [['qualWins', 'Qual W'], ['qualLosses', 'Qual L'], ['qualSos', 'Qual SOS'], ['bestQualRank', 'Best qual rank', 'text']]],
  ['Playoffs', [['playoffWins', 'Playoff W'], ['playoffLosses', 'Playoff L'], ['playoffSos', 'Playoff SOS']]],
  ['Roles', [['captain', 'As captain'], ['firstPick', 'As 1st pick'], ['secondPick', 'As 2nd pick'], ['captainTitles', 'Captain titles'], ['firstPickTitles', '1st pick titles'], ['secondPickTitles', '2nd pick titles']]],
  ['Highlights', [['comebackSeries', 'Comebacks'], ['lowerBracketWins', 'Lower bracket W'], ['lowerBracketTitles', 'Lower bracket titles'], ['clutchWins', 'Clutch W'], ['upsetWins', 'Upset W'], ['avgOppStrength', 'Avg opponent', 'fmt']]],
  ['Ranked', [['overall', 'Ranked OVR']]]
];
FS.setupTournamentColumns = () => {
  const table = document.querySelector('table[data-sort-draw="t-body"]'); if (!table) return;
  const [groups, cols] = table.querySelectorAll('thead tr');
  FS.tcols = [];
  FS.TCOLS().forEach(([group, list], gi) => {
    const g = document.createElement('th'); g.colSpan = list.length; g.textContent = group || ''; g.dataset.helpDone = '1';
    if (gi) g.className = 'gs'; groups.append(g);
    list.forEach(([field, label, kind], i) => {
      const th = document.createElement('th'); th.scope = 'col'; th.dataset.field = field; th.textContent = label;
      th.className = [kind === 'text' || kind === 'skill' ? '' : 'n', gi ? 'x' : '', gi && !i ? 'gs' : ''].filter(Boolean).join(' ');
      if (field === 'tournamentRank') th.setAttribute('aria-sort', 'ascending');
      cols.append(th); FS.tcols.push([field, kind, gi && !i]);
    });
  });
};
FS.tpick = (name) => {
  FS.tsel = name; dash.draw('t-detail'); dash.draw('t-body');
  const s = document.getElementById('t-scout'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
dash.draw('t-body', (tb) => {
  const D = dash.data('tournament');
  tb.replaceChildren();
  if (D.status !== 'ok') return;
  const q = (FS.tq || '').toLowerCase();
  const rows = FS.sorted(D.data.filter((r) => !q || r.player.toLowerCase().includes(q)), 't-body', 'tournamentRank', 'asc');
  for (const r of rows) {
    const tr = document.createElement('tr');
    tr.setAttribute('data-key', encodeURIComponent(r.player));
    if (r.player === FS.me) tr.classList.add('me');
    if (r.player === FS.tsel) tr.classList.add('sel');
    for (const [f, kind, start] of FS.tcols) {
      const c = document.createElement('td'); const v = r[f];
      if (kind === 'skill') { const w = document.createElement('span'); w.className = 'fs-sk'; w.append(FS.heat(v, true), FS.avgBar(v, FS.color(r))); c.append(w); }
      else c.textContent = v == null || v === '' ? '—' : kind === 'fmt' ? FS.fmt(v) : v;
      c.className = [kind === 'text' || kind === 'skill' ? '' : 'n', start ? 'gs' : ''].filter(Boolean).join(' ');
      tr.append(c);
    }
    tr.addEventListener('click', () => FS.tpick(r.player));
    tb.append(tr);
  }
  FS.colmark(tb);
});

dash.draw('t-detail', (el) => {
  const t = FS.rows('tournament').find((r) => r.player === FS.tsel) || FS.rows('tournament').find((r) => r.tournamentRank === 1);
  el.replaceChildren();
  if (!t) { el.classList.toggle('dash-skeleton', dash.data('tournament').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  const head = document.createElement('div'); head.className = 'fs-you-top';
  head.append(FS.nameBlock(t.player === FS.me ? 'Tournament profile · you' : 'Tournament profile', t.player));
  const sample = FS.modern ? (t.ovrGames ? ' · ' + t.ovrGames + ' results' : '') +
    (t.ovrScoringGames ? ' · ' + t.ovrScoringGames + ' games with robot-adjusted scoring' : '') : ' · event score ' + t.eventScore;
  FS.big(head, FS.modern ? 'Tournament OVR' : 'Tournament power', t.tournamentPower == null ? '—' : String(t.tournamentPower),
    FS.tRankText(t) + (FS.tRankText(t) ? sample : ''), 'tournamentPower', t.player, 'tournament');
  FS.big(head, 'Titles', String(t.titles), t.finals + ' finals · ' + t.top4 + ' top 4', 'titles', t.player, 'tournament');
  FS.big(head, 'Playoffs', t.playoffWins + '-' + t.playoffLosses, 'quals ' + t.qualWins + '-' + t.qualLosses, 'playoffWins', t.player, 'tournament');
  const al = document.createElement('div'); al.className = 'fs-list';
  const bl = document.createElement('div'); bl.className = 'fs-list';
  const cl = document.createElement('div'); cl.className = 'fs-list';
  const evWrap = document.createElement('div'); evWrap.className = 'fs-head';
  const wrap = document.createElement('div'); wrap.className = 'fs-wrap';
  const tbl = document.createElement('table'); tbl.className = 'fs-mini';
  const events = FS.rows('playerEvents').filter((x) => x.player === t.player).sort((x, y) => String(y.date).localeCompare(String(x.date)));
  const stats = [
    ['playoffOwnPoints', 'Playoff points / game'],
    ['playoffScoringShare', 'Share of final alliance score']
  ].filter(([field]) => events.some((row) => row[field] != null));
  const hr = document.createElement('tr');
  const columns = [['Date'], ['Event'], ['Role'], ['Qual rank', 1], ['Quals', 1], ['Playoffs', 1], ['Place', 1], ['SOS', 1], ['Points', 1]];
  columns.push(...stats.map(([, label]) => [label, 1]));
  for (const [txt, n] of columns) { const th = document.createElement('th'); th.textContent = txt; if (n) th.className = 'n'; hr.append(th); }
  const thd = document.createElement('thead'); thd.append(hr);
  const tb = document.createElement('tbody');
  const ROLE = { captain: 'Captain', first: '1st pick', second: '2nd pick', backup: 'Backup', member: 'Member', 'super finals': 'Super finals' };
  for (const e of events) {
    const tr = document.createElement('tr');
    const cell = (v, n) => { const cc = document.createElement('td'); cc.textContent = v == null ? '—' : v; if (n) cc.className = 'n'; tr.append(cc); };
    cell(e.date); cell(e.event); cell(ROLE[e.role] || e.role); cell(e.qualRank ? '#' + e.qualRank : null, 1);
    cell(e.qualWins != null && (e.qualWins + e.qualLosses) ? e.qualWins + '-' + e.qualLosses : null, 1); cell(e.playoffWins != null && (e.playoffWins + e.playoffLosses) ? e.playoffWins + '-' + e.playoffLosses : null, 1);
    cell(e.place ? '#' + e.place + ' of ' + e.teams : null, 1); cell(e.sos ? FS.fmt(e.sos) : null, 1); cell(e.points, 1);
    for (const [field] of stats) cell(e[field] != null && field === 'playoffScoringShare' ? e[field] + '%' : e[field], 1);
    tb.append(tr);
  }
  tbl.append(thd, tb); wrap.append(tbl);
  const note = document.createElement('p'); note.className = 'fs-muted'; note.textContent = '★ marks an official event.';
  evWrap.append(wrap, note);
  // Events first; roles, highlights and people are one click away
  el.append(head, FS.tabs('t-scout', 'More about ' + t.player, [['Events', evWrap], ['Roles', al], ['Highlights', bl], ['People', cl]]));
  const role = (events, titles, wins) => FS.plural(events, 'event') + ' · ' + FS.plural(titles, 'title') + ' · ' + FS.plural(wins, 'win');
  FS.list(al, [['Captain', role(t.captain, t.captainTitles, t.captainWins)], ['1st pick', role(t.firstPick, t.firstPickTitles, t.firstPickWins)], ['2nd pick', role(t.secondPick, t.secondPickTitles, t.secondPickWins)], ['Backup', FS.plural(t.backup, 'event')]]);
  FS.list(bl, [['Best win', t.bestWin || '—'], ['Comebacks', String(t.comebackSeries)], ['Lower bracket', FS.plural(t.lowerBracketWins, 'win') + ' · ' + FS.plural(t.lowerBracketTitles, 'title')], ['Clutch wins', String(t.clutchWins)], ['Upset wins', String(t.upsetWins)], ['Avg opponent', t.avgOppStrength == null ? '—' : FS.fmt(t.avgOppStrength)], ['Best qual rank', t.bestQualRank || '—']]);
  FS.list(cl, [['Best teammate', t.bestEventTeammate ? t.bestEventTeammate + ' (' + t.bestEventTeammateRec + ')' : '—'], ['Best matchup', t.bestEventMatchup ? t.bestEventMatchup + ' (' + t.bestEventMatchupRec + ')' : '—'], ['Toughest matchup', t.toughestEventMatchup ? t.toughestEventMatchup + ' (' + t.toughestEventMatchupRec + ')' : '—']]);
});

/* Event results: pick an event, see its qualification standings and playoff series */
dash.draw('ev-pick', (sel) => {
  const E = FS.rows('events').slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(a.event).localeCompare(String(b.event)));
  sel.replaceChildren(...E.map((e) => new Option(e.event + ' (' + e.date + ')', e.eventId)));
  if (!FS.evSel || !E.some((e) => e.eventId === FS.evSel)) FS.evSel = (E.find((e) => e.quals > 0) || E[0] || {}).eventId;
  sel.value = FS.evSel || '';
  sel.onchange = () => { FS.evSel = sel.value; dash.draw('ev-quals'); dash.draw('ev-playoffs'); };
});
dash.draw('ev-quals', (tb) => {
  tb.replaceChildren();
  const rows = FS.rows('eventQuals').filter((r) => r.eventId === FS.evSel).sort((a, b) => a.rank - b.rank);
  if (!rows.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 10; td.className = 'fs-muted'; td.textContent = 'No qualification matches in this event.'; tr.append(td); tb.append(tr); return; }
  const dif = rows.map((r) => r.difficulty).filter((x) => x != null).sort((a, b) => a - b); const dhi = dif[Math.floor(dif.length * 0.75)], dlo = dif[Math.floor(dif.length * 0.25)];
  for (const r of rows) {
    const tr = document.createElement('tr'); tr.setAttribute('data-key', encodeURIComponent(r.player)); if (r.player === FS.me) tr.classList.add('me');
    const td = (v, n) => { const c = document.createElement('td'); c.textContent = v == null ? '—' : v; if (n) c.className = 'n'; tr.append(c); return c; };
    td(r.rank, 1); td(r.player); td(r.wins + '-' + r.losses + (r.ties ? '-' + r.ties : ''), 1); td(r.avgRp, 1); td(FS.fmt(r.avgScore), 1);
    td(r.ownPoints, 1); td(FS.fmt(r.strength), 1);
    td(r.sos == null ? null : FS.fmt(r.sos), 1); td(r.partners == null ? null : FS.fmt(r.partners), 1);
    const s = td(r.difficulty == null ? null : (r.difficulty > 0 ? '+' : '') + r.difficulty, 1);
    if (r.difficulty != null) s.classList.add(r.difficulty >= dhi ? 'fs-hard' : r.difficulty <= dlo ? 'fs-easy' : 'fs-mid');
    tb.append(tr);
  }
});
dash.draw('ev-playoffs', (tb) => {
  tb.replaceChildren();
  /* Bracket view: one column per bracket (upper, lower, finals), one card per series.
     The winning alliance's row is lit; blue/red edges follow FRC alliance colors. */
  const rows = FS.rows('eventPlayoffs').filter((r) => r.eventId === FS.evSel);
  if (!rows.length) { const p = document.createElement('p'); p.className = 'fs-muted'; p.textContent = 'No playoff results for this event.'; tb.append(p); return; }
  const cols = [['Upper', 'Upper bracket'], ['Lower', 'Lower bracket'], ['Finals', 'Finals']];
  for (const [key, title] of cols) {
    const list = rows.filter((r) => r.bracket === key); if (!list.length) continue;
    const col = document.createElement('div'); col.className = 'fp-bcol';
    const h = document.createElement('h4'); h.textContent = title; col.append(h);
    for (const r of list) {
      const card = document.createElement('article'); card.className = 'fp-match';
      const head = document.createElement('div'); head.className = 'fp-mhead';
      const rd = document.createElement('span'); rd.textContent = r.round; head.append(rd);
      if (r.upset) { const u = document.createElement('span'); u.className = 'fs-badge'; u.textContent = 'Upset'; head.append(u); }
      card.append(head);
      const games = String(r.score || '').split(' / ').map((g) => g.split('-').map(Number));
      const side = (txt, strength, idx, color) => {
        const [name, members] = txt.split(/:\s*/);
        const won = r.winner === name;
        const row = document.createElement('div'); row.className = 'fp-side ' + color + (won ? ' won' : '');
        if ((members || '').split(/,\s*/).includes(FS.me)) row.classList.add('me');
        const who = document.createElement('div'); who.className = 'fp-who';
        const nm = document.createElement('b'); nm.textContent = name;
        const mem = document.createElement('span'); mem.textContent = members || '';
        who.append(nm, mem);
        if (r.breakdownGames) {
          const phase = document.createElement('span');
          const [auto, tele] = idx === 0 ? [r.autoA, r.teleA] : [r.autoB, r.teleB];
          phase.textContent = 'Avg alliance points · ' + auto + ' auto · ' + tele + ' teleop';
          who.append(phase);
        }
        const sc = document.createElement('div'); sc.className = 'fp-score';
        sc.textContent = games.map((g) => (g[idx] == null || isNaN(g[idx]) ? '' : FS.fmt(g[idx]))).join('  ');
        const st = document.createElement('div'); st.className = 'fp-str'; st.textContent = FS.fmt(strength); st.title = 'Average rating';
        row.append(who, st, sc); return row;
      };
      card.append(side(r.sideA, r.strengthA, 0, 'blue'), side(r.sideB, r.strengthB, 1, 'red'));
      col.append(card);
    }
    tb.append(col);
  }
});
dash.draw('t-events-note', (el) => {
  const m = FS.meta();
  const ev = m && m.lastEvents ? m.lastEvents.map((e) => e.name.replace(/^FRS (PRESENTS|OFFICAL|OFFICIAL):\s*/i, '')).join(' · ') : '';
  el.textContent = ev ? 'Latest official events: ' + ev : 'Latest official events';
});

/* Update timer: last refresh and countdown to the next one */
dash.draw('update-timer', (el) => {
  const m = FS.meta();
  const si = FS.seasonInfo(), selId = (window.FP_SEASON_SEL || {}).id;
  if (si.status === 'ended' && selId !== 'all') { el.replaceChildren(); el.append('Final standings · ' + (si.name || 'This season') + ' ended' + (si.ended ? ' ' + d3.utcFormat('%b %-d')(new Date(si.ended + 'T00:00:00Z')) : '')); return; }
  if (!m || !m.lightAt) { el.textContent = 'Stats snapshot'; return; }
  const last = new Date(m.lightAt), every = (m.lightEveryMinutes || 60) * 6e4;
  const next = new Date(last.getTime() + every), now = Date.now();
  const ago = Math.max(0, Math.round((now - last) / 6e4));
  const left = next - now;
  const pad = (n) => String(n).padStart(2, '0');
  el.replaceChildren();
  const dot = document.createElement('span'); dot.className = 'fs-live' + (left < -15 * 6e4 ? ' late' : ''); el.append(dot);
  el.append('Updated ' + (ago < 1 ? 'just now' : ago < 60 ? ago + ' min ago' : Math.round(ago / 60) + ' h ago'));
  const n = document.createElement('b');
  const mins = Math.floor(left / 6e4);
  n.textContent = left <= 0 ? ' · update due now' : ' · next update in ' + (mins >= 60 ? Math.floor(mins / 60) + ' h ' + pad(mins % 60) + ' min' : mins + ':' + pad(Math.floor((left % 6e4) / 1000)));
  el.append(n);
  if (si.ends && si.status === 'live') el.append(' · ' + (si.name || 'season') + ' ends ' + d3.utcFormat('%b %-d')(new Date(si.ends + 'T00:00:00Z')));
});
if (!FS.timer) FS.timer = setInterval(() => dash.draw('update-timer'), 1000);

dash.draw('ev-body', (tb) => {
  const D = dash.data('events');
  tb.replaceChildren();
  if (D.status !== 'ok') return;
  for (const e of FS.sorted(D.data, 'ev-body', 'date', 'desc')) {
    const tr = document.createElement('tr');
    tr.setAttribute('data-key', encodeURIComponent(e.eventId));
    const td = (v, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = v == null || v === '' ? '—' : v; tr.append(c); };
    td(e.date); td(e.event); td(e.game); td(e.mode); td(e.official ? 'Yes' : 'No'); td(e.teams, 'n'); td(FS.fmt(e.fieldStrength), 'n'); td(e.weight + 'x', 'n'); td(e.champion); td(e.championFromLower ? 'Yes' : 'No');
    tb.append(tr);
  }
  FS.colmark(tb);
});

/* Predictor */
FS.lookup = (name, manual) => {
  const P = FS.rows('players'), T = FS.rows('tournament');
  const k = 'm' + FS.pmode + '_';
  const lc = name.trim().toLowerCase();
  const p = P.find((x) => x.player.toLowerCase() === lc);
  const t = T.find((x) => x.player.toLowerCase() === lc);
  let rating = null, src = '', skill = 75, strength = null, pen = 0;
  if (p) {
    pen = p.inactivityPenalty || 0;
    if (p[k + 'rating'] != null && p[k + 'games'] >= 5) { rating = p[k + 'rating']; src = FS.pmode + 'v' + FS.pmode + ' rating'; }
    else { rating = Math.max(p.m1_rating || 0, p.m2_rating || 0, p.m3_rating || 0); src = 'best rating in another mode'; }
    skill = FS.predOvr(p, k);
    strength = p[k + 'strength'];
  }
  if (manual) { rating = manual; src = 'your rating'; }
  if (rating == null) { rating = 1000; src = t ? 'tournament driver, assumed 1,000' : 'not found, assumed 1,000'; }
  rating -= 8 * pen;
  if (strength == null) strength = (rating - 1350) / 300;
  return { name: p ? p.player : (t ? t.player : name.trim()), found: !!(p || t), rating, skill, strength, src, pen };
};
// What the predictor mixes: OVR and FRSim rating, as a recipe bar
dash.draw('predmix', (el) => { el.replaceChildren(FS.mix([['Mode OVR', FS.PRED_W.ovr, 'a'], ['FRSim rating', FS.PRED_W.rating, 'g']])); });
dash.draw('predict', (el) => {
  el.replaceChildren();
  if (dash.data('players').status !== 'ok') { el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  const side = (s) => { const out = []; for (let i = 1; i <= FS.pmode; i++) { const n = (document.getElementById('p' + s + i) || {}).value || ''; const r = Number((document.getElementById('r' + s + i) || {}).value) || null; if (n.trim() || r) out.push(FS.lookup(n || 'Unnamed', r)); } return out; };
  const A = side('a'), B = side('b');
  const pc = document.getElementById('pred-curve');
  if (A.length < FS.pmode || B.length < FS.pmode) { if (pc) FS.predCurve(pc, 0, null, FS.pmode); const p = document.createElement('p'); p.className = 'fs-muted'; p.textContent = 'Fill in ' + FS.pmode + (FS.pmode === 1 ? ' driver' : ' drivers') + ' on each side to see a prediction.'; el.append(p); return; }
  const avg = (a, f) => a.reduce((s, x) => s + x[f], 0) / a.length;
  const dR = avg(A, 'rating') - avg(B, 'rating');
  const dK = avg(A, 'skill') - avg(B, 'skill');
  const pa = FS.predictP(dR, dK, FS.pmode);
  const pct = Math.round(pa * 100);
  if (pc) FS.predCurve(pc, dR, dK, FS.pmode);
  const names = (a) => a.map((x) => x.name).join(' + ');
  const odds = document.createElement('div'); odds.className = 'fs-odds';
  const mk = (label, v, color, align) => { const d = document.createElement('div'); d.className = 'fs-big'; d.style.textAlign = align; const k = document.createElement('span'); k.className = 'k'; k.textContent = label; const vv = document.createElement('span'); vv.className = 'v'; vv.textContent = v + '%'; vv.style.color = color; const s = document.createElement('span'); s.className = 's'; s.textContent = label === 'Blue' ? names(A) : names(B); d.append(k, vv, s); return d; };
  odds.append(mk('Blue', pct, 'var(--ei-blue)', 'left'), mk('Red', 100 - pct, 'var(--ei-red)', 'right'));
  const split = document.createElement('div'); split.className = 'fs-split'; split.setAttribute('role', 'img'); split.setAttribute('aria-label', 'Blue ' + pct + '%, Red ' + (100 - pct) + '%');
  const ba = document.createElement('div'); ba.style.width = pct + '%'; ba.style.background = 'var(--ei-blue)'; ba.textContent = pct >= 12 ? 'Blue ' + pct + '%' : '';
  const bb = document.createElement('div'); bb.style.width = (100 - pct) + '%'; bb.style.background = 'var(--ei-red)'; bb.style.justifyContent = 'flex-end'; bb.textContent = 100 - pct >= 12 ? 'Red ' + (100 - pct) + '%' : '';
  split.append(ba, bb);
  const verdict = document.createElement('p'); verdict.className = 'fs-verdict';
  const fav = pa >= 0.5 ? names(A) : names(B), fp = Math.max(pct, 100 - pct);
  const one = FS.pmode === 1;
  verdict.textContent = fp < 55 ? 'Coin flip. Either side can take it.' : fp < 65 ? fav + (one ? ' is a slight favorite.' : ' are slight favorites.') : fp < 80 ? fav + (one ? ' is a clear favorite.' : ' are clear favorites.') : fav + ' should win this most of the time.';
  const dl = document.createElement('dl'); dl.className = 'fs-kv';
  const row = (a, b) => { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; dl.append(dt, dd); };
  const r1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  row(one ? 'Mode OVR, with other modes' : 'Average Mode OVR, with other modes', 'Blue ' + r1(avg(A, 'skill')) + ', Red ' + r1(avg(B, 'skill')));
  row(one ? 'Rating' : 'Average rating', 'Blue ' + FS.fmt(Math.round(avg(A, 'rating'))) + ', Red ' + FS.fmt(Math.round(avg(B, 'rating'))));
  const who = document.createElement('div'); who.className = 'fs-list';
  const plain = FS.pmode + 'v' + FS.pmode + ' rating';
  const line = (x) => 'OVR ' + r1(x.skill) + ', rating ' + FS.fmt(Math.round(x.rating)) + (x.src && x.src !== plain ? ' (' + x.src + ')' : '') + (x.pen ? ', lowered for time off' : '');
  FS.list(who, [...A.map((x) => ['Blue · ' + x.name, line(x)]), ...B.map((x) => ['Red · ' + x.name, line(x)])]);
  // In 1v1 the two rows above already say it all, unless a driver's rating needs a note
  const noted = [...A, ...B].some((x) => (x.src && x.src !== plain) || x.pen);
  el.append(odds, split, verdict, dl, ...(one && !noted ? [] : [who]));
});

/* Controls */
/* Top bar: plain buttons switch views; dropdown buttons open their menu; menu items jump to a view or sub-view */
document.querySelectorAll('#fs-nav [data-view]:not(.fp-ddbtn)').forEach((btn) => btn.addEventListener('click', () => FS.go(btn.getAttribute('data-view'))));
document.querySelectorAll('#fs-nav .fp-ddbtn').forEach((btn) => btn.addEventListener('click', (e) => {
  e.stopPropagation();
  const dd = btn.closest('.fp-dd'); const open = !dd.classList.contains('open');
  FS.closeMenus(); dd.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open));
  if (open) { const first = dd.querySelector('[data-go]'); if (first) first.focus(); }
}));
document.querySelectorAll('#fs-nav [data-go]').forEach((b) => b.addEventListener('click', () => FS.go(b.getAttribute('data-go'))));
/* API page (Dec 8): a copy button on each code sample, and a box that shows one driver's file from api/v1 */
document.querySelectorAll('#view-api .fp-copy').forEach((b) => b.addEventListener('click', async () => {
  const text = b.parentElement.querySelector('code').textContent;
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch (e) { b.textContent = 'Select and copy'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 1500);
}));
document.getElementById('api-try')?.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const name = document.getElementById('api-name').value.trim(), out = document.getElementById('api-out'), box = document.getElementById('api-outbox'), url = document.getElementById('api-url');
  if (!name) return;
  const path = 'api/v1/players/' + encodeURIComponent(name.toLowerCase()) + '.json';
  url.textContent = 'GET https://firstpickranking.vercel.app/' + path;
  try {
    const res = await fetch(path, { cache: 'no-cache' });
    out.textContent = res.ok ? JSON.stringify(await res.json(), null, 2) : res.status + ': no driver called ' + name + '. Use their FRSim name.';
  } catch (e) { out.textContent = 'Could not load it. Try again.'; }
  box.hidden = false;
});
document.addEventListener('click', (e) => { if (!e.target.closest('.fp-dd')) FS.closeMenus(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') FS.closeMenus(); });
document.querySelectorAll('#fs-tsub button').forEach((b) => b.addEventListener('click', () => FS.tshow(b.getAttribute('data-tsub'))));
for (const [id, key, num] of [['fs-region', 'region'], ['fs-tier', 'tier'], ['fs-ming', 'ming', true]]) {
  document.querySelectorAll('#' + id).forEach((sel) => sel.addEventListener('change', () => {
    FS[key] = num ? Number(sel.value) : sel.value;
    FS.LBS.forEach(FS.drawIfSeen);
  }));
}
document.querySelectorAll('#fs-modes button').forEach((btn) => btn.addEventListener('click', () => {
  FS.mode = btn.getAttribute('data-mode');
  document.querySelectorAll('#fs-modes button').forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
  document.querySelectorAll('[data-lb]').forEach((s) => { s.hidden = s.getAttribute('data-lb') !== FS.mode; });
  dash.draw('lb-note');
  FS.catchUp();
}));
document.querySelectorAll('#fs-pmode button').forEach((btn) => btn.addEventListener('click', () => {
  FS.pmode = Number(btn.getAttribute('data-pmode'));
  document.querySelectorAll('#fs-pmode button').forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
  document.querySelectorAll('[data-slot]').forEach((s) => { s.hidden = Number(s.getAttribute('data-slot').slice(1)) > FS.pmode; });
  dash.draw('predict');
}));
document.querySelectorAll('#fs-swap').forEach((btn) => btn.addEventListener('click', () => {
  for (let i = 1; i <= 3; i++) for (const f of ['p', 'r']) { const a = document.getElementById(f + 'a' + i), b = document.getElementById(f + 'b' + i); if (a && b) { const t = a.value; a.value = b.value; b.value = t; } }
  dash.draw('predict');
}));
document.querySelectorAll('#predictor input').forEach((inp) => inp.addEventListener('input', () => dash.draw('predict')));
document.querySelectorAll('#fs-search').forEach((inp) => inp.addEventListener('input', () => { FS.q = inp.value; FS.LBS.forEach(FS.drawIfSeen); }));
document.querySelectorAll('#fs-tsearch').forEach((inp) => inp.addEventListener('input', () => { FS.tq = inp.value; dash.draw('t-body'); }));
FS.setupRankingColumns();
FS.setupTournamentColumns();
document.querySelectorAll('table[data-sort-draw] th[data-field]').forEach((th) => {
  th.tabIndex = 0;
  const go = () => {
    const table = th.closest('table'); const draw = table.getAttribute('data-sort-draw'); const f = th.getAttribute('data-field');
    const cur = FS.sort[draw];
    const numeric = th.classList.contains('n') || /skill|Power|Score|overall|points/.test(f);
    const dir = cur && cur.f === f ? (cur.dir === 'asc' ? 'desc' : 'asc') : (/rank|Rank|^date$/.test(f) || !numeric ? 'asc' : 'desc');
    FS.sort[draw] = { f, dir };
    table.querySelectorAll('th').forEach((x) => x.removeAttribute('aria-sort'));
    th.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : 'descending');
    dash.draw(draw);
  };
  th.addEventListener('click', (e) => { if (e.target === th) go(); });
  th.addEventListener('keydown', (e) => { if (e.target === th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(); } });
});
document.querySelectorAll('table th[data-field]').forEach((th) => {
  const f = th.getAttribute('data-field');
  const src = th.closest('table').getAttribute('data-source');
  if (FS.HIDE.has(f) && !(f === 'overall' && src === 'players')) th.classList.add('x');
});
/* Name suggestions: our own list under every name box, in place of the browser's plain one. Matches sort as exact,
   then starts with, then a word inside the name starts with, then contains; ranked drivers first. Each row shows the
   overall rank and OVR in its band color. Old names find the renamed driver. Works with the keyboard, mouse and touch. */
FS.sg = { box: null, input: null, items: [], active: -1 };
FS.sgIndex = () => {
  const players = FS.rows('players'), byLc = new Map();
  for (const p of players) byLc.set(p.player.toLowerCase(), { name: p.player, p });
  for (const t of FS.rows('tournament')) if (!byLc.has(t.player.toLowerCase())) byLc.set(t.player.toLowerCase(), { name: t.player, p: null, tour: true });
  const list = [...byLc.values()];
  for (const [old, now] of Object.entries(window.FP_ALIASES || {})) { const hit = byLc.get(String(now).toLowerCase()); if (hit && old.toLowerCase() !== hit.name.toLowerCase()) list.push({ ...hit, was: old }); }
  return list;
};
FS.sgMatch = (q) => {
  const lc = q.trim().toLowerCase(); if (!lc) return [];
  if (!FS.sgList || FS.sgList.n !== FS.rows('players').length) { FS.sgList = FS.sgIndex(); FS.sgList.n = FS.rows('players').length; }
  const score = (s) => { const x = s.toLowerCase(); if (x === lc) return 0; if (x.startsWith(lc)) return 1; if (x.split(/[\s_\-.]+|(?<=\D)(?=\d)/).some((w) => w.startsWith(lc))) return 2; return x.includes(lc) ? 3 : 9; };
  const seen = new Set(), out = [];
  const scored = FS.sgList.map((e) => [e, score(e.was || e.name)]).filter(([, sc]) => sc < 9)
    .sort((a, b) => a[1] - b[1] || (a[0].p?.overallRank ?? 1e4) - (b[0].p?.overallRank ?? 1e4) || a[0].name.localeCompare(b[0].name));
  for (const [e] of scored) { if (seen.has(e.name)) continue; seen.add(e.name); out.push(e); if (out.length === 8) break; }
  return out;
};
FS.sgOpen = (input) => {
  const g = FS.sg;
  if (!g.box) {
    g.box = document.createElement('ul'); g.box.className = 'fp-suggest'; g.box.id = 'fp-suggest'; g.box.setAttribute('role', 'listbox'); g.box.hidden = true;
    // Choosing with a press, not a click, so the box keeps focus and the list does not close first
    g.box.addEventListener('pointerdown', (e) => { const li = e.target.closest('li[data-i]'); if (!li) return; e.preventDefault(); FS.sgPick(+li.dataset.i); });
    document.body.append(g.box);
  }
  g.input = input; g.items = FS.sgMatch(input.value); g.active = -1;
  g.box.replaceChildren();
  g.items.forEach((e, i) => {
    const li = document.createElement('li'); li.setAttribute('role', 'option'); li.id = 'fp-sg-' + i; li.dataset.i = i;
    const n = document.createElement('span'); n.className = 'nm';
    // The typed part in bold, so it is clear why a name matched
    const name = e.name, at = name.toLowerCase().indexOf(input.value.trim().toLowerCase());
    if (at >= 0 && input.value.trim()) { const b = document.createElement('b'); b.textContent = name.slice(at, at + input.value.trim().length); n.append(name.slice(0, at), b, name.slice(at + input.value.trim().length)); } else n.textContent = name;
    if (e.was) { const w = document.createElement('small'); w.textContent = 'was ' + e.was; n.append(' ', w); }
    const m = document.createElement('span'); m.className = 'mt';
    if (e.p && e.p.overallRank) { const r = document.createElement('span'); r.textContent = '#' + e.p.overallRank; const o = document.createElement('b'); o.textContent = e.p.overall; o.style.color = FS.tierText(e.p.overall); m.append(r, o); }
    else m.textContent = e.p ? 'not ranked' : 'tournaments';
    li.append(n, m); g.box.append(li);
  });
  const open = g.items.length > 0;
  g.box.hidden = !open; input.setAttribute('aria-expanded', String(open));
  if (open) FS.sgPlace();
};
FS.sgPlace = () => {
  const g = FS.sg; if (!g.box || g.box.hidden || !g.input) return;
  // A box inside a styled frame (the Home search pill) lines the list up with the frame
  const r = (g.input.closest('[data-suggest-anchor]') || g.input).getBoundingClientRect(), w = Math.max(r.width, 260), left = Math.min(r.left, innerWidth - w - 8);
  g.box.style.left = Math.max(8, left) + 'px'; g.box.style.width = Math.min(w, innerWidth - 16) + 'px';
  // Above the box when there is no room below it
  const below = innerHeight - r.bottom, h = Math.min(g.box.scrollHeight, 340);
  if (below < h + 12 && r.top > below) { g.box.style.top = ''; g.box.style.bottom = (innerHeight - r.top + 6) + 'px'; } else { g.box.style.bottom = ''; g.box.style.top = (r.bottom + 6) + 'px'; }
};
FS.sgClose = () => { const g = FS.sg; if (g.box) g.box.hidden = true; if (g.input) { g.input.setAttribute('aria-expanded', 'false'); g.input.removeAttribute('aria-activedescendant'); } g.active = -1; };
FS.sgMove = (d) => {
  const g = FS.sg; if (!g.items.length) return;
  // Steps through the suggestions and back to the typed text (-1), wrapping at both ends
  const n = g.items.length + 1; g.active = ((g.active + 1 + d) % n + n) % n - 1;
  g.box.querySelectorAll('li').forEach((li, i) => li.setAttribute('aria-selected', String(i === g.active)));
  if (g.active >= 0) { g.input.setAttribute('aria-activedescendant', 'fp-sg-' + g.active); g.box.children[g.active].scrollIntoView({ block: 'nearest' }); } else g.input.removeAttribute('aria-activedescendant');
};
FS.sgPick = (i) => {
  const g = FS.sg, e = g.items[i], inp = g.input; if (!e || !inp) return;
  inp.value = e.name; FS.sgClose();
  // The same events typing and leaving the box would send, so every tool reacts as before
  inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
  FS.sgPicked = inp;
};
FS.sgFor = (t) => t && t.matches && t.matches('input[list="fs-names"], input[data-suggest]');
document.addEventListener('focusin', (e) => {
  const t = e.target; if (!FS.sgFor(t)) return;
  // Our list replaces the browser's own
  if (t.getAttribute('list') === 'fs-names') { t.removeAttribute('list'); t.dataset.suggest = '1'; t.setAttribute('role', 'combobox'); t.setAttribute('aria-autocomplete', 'list'); t.setAttribute('aria-controls', 'fp-suggest'); t.setAttribute('aria-expanded', 'false'); t.autocomplete = 'off'; }
});
document.addEventListener('input', (e) => { if (FS.sgFor(e.target) && e.isTrusted) FS.sgOpen(e.target); });
document.addEventListener('focusout', (e) => { if (FS.sgFor(e.target)) setTimeout(() => { if (document.activeElement !== FS.sg.input) FS.sgClose(); }, 0); });
// Keys run before the box's own handlers (capture), so Enter on a suggestion fills it in first and then works as usual
document.addEventListener('keydown', (e) => {
  const g = FS.sg; if (!FS.sgFor(e.target) || e.target !== g.input) return;
  const open = g.box && !g.box.hidden;
  if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) FS.sgOpen(e.target); else FS.sgMove(1); }
  else if (e.key === 'ArrowUp' && open) { e.preventDefault(); FS.sgMove(-1); }
  else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); FS.sgClose(); }
  else if (e.key === 'Tab') FS.sgClose();
  else if (e.key === 'Enter' && open) { if (g.active >= 0) { const e2 = g.items[g.active]; e.target.value = e2.name; e.target.dispatchEvent(new Event('input', { bubbles: true })); } FS.sgClose(); }
}, true);
addEventListener('resize', FS.sgPlace); addEventListener('scroll', FS.sgPlace, true);
/* Press / to jump to the search box of the page you are on (as on most sites); Escape leaves it */
FS.SEARCH_FOR = { home: '#home-q', rankings: '#fs-search', records: '#rec-search', tournaments: '#fs-tsearch', alliance: '#al-board-q' };
document.addEventListener('keydown', (e) => {
  const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
  if (e.key === 'Escape' && typing && typing.type === 'search') { typing.blur(); return; }
  if (e.key !== '/' || typing || e.ctrlKey || e.metaKey || e.altKey) return;
  const view = document.querySelector('[data-view-panel]:not([hidden])')?.getAttribute('data-view-panel');
  const box = [...document.querySelectorAll(FS.SEARCH_FOR[view] || '#fs-me')].find((x) => x.offsetParent) || document.getElementById('fs-me');
  if (box) { e.preventDefault(); box.focus(); box.select(); }
});
document.querySelectorAll('#fs-me').forEach((inp) => {
  inp.value = FS.me || '';
  inp.addEventListener('change', () => FS.setMe(inp.value));
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') FS.setMe(inp.value); });
  inp.addEventListener('search', () => { if (!inp.value) FS.setMe(''); });
});
{
  /* Compare and Alliance builder inputs */
  const P = FS.rows('players');
  const top = P.slice().sort((a, b) => (a.overallRank || 999) - (b.overallRank || 999));
  FS.cmpA = FS.me && FS.find(FS.me) ? FS.find(FS.me).player : (top[1] || {}).player || '';
  FS.cmpB = (top[0] || {}).player === FS.cmpA ? (top[1] || {}).player : (top[0] || {}).player || '';
  FS.alCap = FS.me && FS.find(FS.me) ? FS.find(FS.me).player : (top[0] || {}).player || '';
  FS.alP1 = ''; FS.alP2 = ''; FS.alTaken = '';
  const bind = (id, key, draw, after) => document.querySelectorAll('#' + id).forEach((inp) => {
    inp.value = FS[key] || '';
    inp.addEventListener('input', () => { FS[key] = inp.value; if (after) after(); dash.draw(draw); });
  });
  bind('cmp-a', 'cmpA', 'compare'); bind('cmp-b', 'cmpB', 'compare');
  bind('al-cap', 'alCap', 'alliance', () => { FS.alP1 = ''; FS.alP2 = ''; document.querySelectorAll('#al-p1, #al-p2').forEach((i) => { i.value = ''; }); });
  bind('al-p1', 'alP1', 'alliance', () => { FS.alP2 = ''; document.querySelectorAll('#al-p2').forEach((i) => { i.value = ''; }); });
  bind('al-p2', 'alP2', 'alliance'); bind('al-taken', 'alTaken', 'alliance');
  bind('al-board-q', 'alBoardQ', 'al-board');
  /* Event pool (everyone for now; a linked event can be picked here) and the past-event review */
  const EV = FS.alEvents(); FS.alPool = 'all'; FS.alEv = (EV.find((e) => FS.rows('eventPlayoffs').some((r) => r.eventId === e.eventId)) || {}).eventId;
  document.querySelectorAll('#al-pool').forEach((sel) => {
    sel.replaceChildren(new Option('Everyone', 'all'), ...EV.map((e) => new Option(FS.evClean(e.event) + ' (' + e.date + ')', e.eventId)));
    sel.value = 'all';
    sel.addEventListener('change', () => {
      FS.alPool = sel.value;
      // A past event: its real captains go in the 8 alliances (picks left open to redo); Everyone: keep what's there
      if (FS.alPool !== 'all') { const A = FS.eventAlliances(FS.alPool); FS.draft = Array.from({ length: 8 }, (_, i) => [A[i + 1] ? A[i + 1][0] : '', '', '', '']); }
      FS.redrawDraft();
    });
  });
  const poolTop = () => { const pool = FS.alPoolSet(); return FS.rows('players').filter((p) => p.overall != null && (!pool || pool.has(p.player))).sort((a, b) => FS.ovr3(b) - FS.ovr3(a)); };
  document.querySelectorAll('#al-auto-cap').forEach((b) => b.addEventListener('click', () => {
    // Empty captain slots get the best drivers not already placed
    const used = FS.takenSet(); const free = poolTop().filter((p) => !used.has(p.player.toLowerCase()));
    FS.draft.forEach((row) => { if (!row[0].trim() && free.length) row[0] = free.shift().player; }); FS.redrawDraft();
  }));
  document.querySelectorAll('#al-auto').forEach((b) => b.addEventListener('click', () => {
    let nx; while ((nx = FS.draftNext())) { const best = FS.draftBest(nx[0], nx[1], 1)[0]; if (!best) break; FS.draft[nx[0]][nx[1]] = best.p.player; }
    FS.redrawDraft();
  }));
  document.querySelectorAll('#al-clear').forEach((b) => b.addEventListener('click', () => { FS.draft.forEach((row) => { row[1] = ''; row[2] = ''; row[3] = ''; }); FS.redrawDraft(); }));
  dash.draw('al-draft');
  document.querySelectorAll('#al-ev').forEach((sel) => {
    const withAl = EV.filter((e) => FS.rows('eventPlayoffs').some((r) => r.eventId === e.eventId));
    sel.replaceChildren(...withAl.map((e) => new Option(FS.evClean(e.event) + ' (' + e.date + ')', e.eventId)));
    if (FS.alEv) sel.value = FS.alEv; sel.addEventListener('change', () => { FS.alEv = sel.value; dash.draw('al-review'); });
  });
  document.querySelectorAll('#al-reset').forEach((b) => b.addEventListener('click', () => { FS.alTaken = ''; document.querySelectorAll('#al-taken').forEach((i) => { i.value = ''; }); dash.draw('alliance'); }));
  dash.draw('al-review');
  document.querySelectorAll('#cmp-swap').forEach((b) => b.addEventListener('click', () => {
    [FS.cmpA, FS.cmpB] = [FS.cmpB, FS.cmpA];
    document.querySelectorAll('#cmp-a').forEach((i) => { i.value = FS.cmpA; }); document.querySelectorAll('#cmp-b').forEach((i) => { i.value = FS.cmpB; });
    dash.draw('compare');
  }));
  dash.draw('compare'); dash.draw('alliance');
}
document.querySelectorAll('#pa1').forEach((i) => { i.value = FS.me || ''; });
document.querySelectorAll('#sg-name').forEach((i) => { i.value = FS.me || ''; });
document.querySelectorAll('#fs-suggest-form').forEach((f) => {
  f.addEventListener('submit', (e) => { e.preventDefault(); FS.sendSuggestion(f); });
  if (!window.FP_CONFIG) f.querySelectorAll('#sg-send').forEach((b) => { b.disabled = true; });
});
setTimeout(FS.tagHelp, 0);
/* Rank filter options follow the season's rank names */
document.querySelectorAll('#fs-tier').forEach((sel) => { const set = FS.rankSet(); for (const [name] of set.tiers) sel.append(new Option(name, name)); sel.append(new Option(set.low, 'low')); });
/* Records search */
document.querySelectorAll('#rec-search').forEach((inp) => inp.addEventListener('input', () => { FS.recQ = inp.value; dash.draw('rec-body'); }));
/* Robots tab controls */
FS.fillRobots();
document.querySelectorAll('#rb-pick').forEach((sel) => sel.addEventListener('change', () => { FS.rbSel = sel.value; dash.draw('rb-mine'); dash.draw('rb-sum'); dash.draw('rb-body'); }));
document.querySelectorAll('#rb-mode button').forEach((b) => b.addEventListener('click', () => {
  FS.rbMode = b.getAttribute('data-rbmode');
  document.querySelectorAll('#rb-mode button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  dash.draw('rb-mine'); dash.draw('rb-sum'); dash.draw('rb-body');
}));
/* ===== Themed dropdowns (the owner's ask, Dec 3: filters "more in theme"). The list a browser draws for a <select> can't
   be styled, so each select below gets a pill button and a menu like the site's own menus. The select stays in the page,
   hidden, and keeps the value: picking an option sets it and fires "change", and setting .value in code (or new options
   from a draw) updates the button, so everything that reads or listens to the selects works as before. A filter that
   isn't on its first option ("All", "Any") is marked, so it's clear a filter is on. ===== */
FS.PICKS = '#fs-region, #fs-tier, #fs-ming, #rb-pick, #fs-evpick';
FS.pickMenu = () => {
  let m = document.getElementById('fp-choosemenu');
  if (!m) {
    m = document.createElement('div'); m.id = 'fp-choosemenu'; m.setAttribute('role', 'listbox'); m.hidden = true;
    m.addEventListener('keydown', (e) => {
      const items = [...m.querySelectorAll('[role="option"]')], i = items.indexOf(document.activeElement);
      const to = (k) => { e.preventDefault(); const x = items[Math.max(0, Math.min(items.length - 1, k))]; if (x) x.focus(); };
      if (e.key === 'ArrowDown') to(i + 1); else if (e.key === 'ArrowUp') to(i - 1); else if (e.key === 'Home') to(0); else if (e.key === 'End') to(items.length - 1);
      else if (e.key === 'Escape') { e.preventDefault(); FS.pickClose(true); } else if (e.key === 'Tab') FS.pickClose(false);
    });
    (document.querySelector('.fs') || document.body).append(m);
  }
  return m;
};
FS.pickClose = (refocus) => {
  const o = FS._pickOpen; if (!o) return; FS._pickOpen = null;
  o.m.hidden = true; o.wrap.classList.remove('open'); o.btn.setAttribute('aria-expanded', 'false');
  if (refocus) o.btn.focus();
};
FS.pickUp = (sel) => {
  if (sel._pick) return;
  const chip = sel.closest('label.fp-chip');
  const key = chip ? [...chip.childNodes].filter((n) => n !== sel).map((n) => n.textContent).join('').trim() : '';
  const name = sel.getAttribute('aria-label') || key || 'Pick one';
  const wrap = document.createElement('div'); wrap.className = 'fp-choose' + (chip ? ' chip' : ' solo');
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'fp-choosebtn';
  btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
  if (key) { const k = document.createElement('span'); k.className = 'k'; k.textContent = key; btn.append(k); }
  const v = document.createElement('b'), arrow = document.createElement('i'); arrow.setAttribute('aria-hidden', 'true'); btn.append(v, arrow);
  (chip || sel).replaceWith(wrap); wrap.append(btn, sel);
  sel.classList.add('fp-choose-native'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
  const sync = () => {
    const o = sel.options[sel.selectedIndex]; v.textContent = o ? o.textContent : '—';
    btn.setAttribute('aria-label', name + ': ' + v.textContent);
    // Marked only for a filter (first option "All" or "Any", value '' or 0), not for a picker like the robot list
    const filter = sel.options.length > 0 && (sel.options[0].value === '' || sel.options[0].value === '0');
    wrap.classList.toggle('set', filter && sel.selectedIndex > 0);
  };
  const real = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(sel, 'value', { configurable: true, get() { return real.get.call(this); }, set(x) { real.set.call(this, x); sync(); } });
  new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['selected'] });
  sel.addEventListener('change', sync);
  const open = (kb) => {
    FS.pickClose(false);
    const m = FS.pickMenu(); m.replaceChildren(); m.setAttribute('aria-label', name);
    [...sel.options].forEach((o, idx) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option'); b.textContent = o.textContent;
      const on = idx === sel.selectedIndex; b.setAttribute('aria-selected', String(on)); if (on) b.className = 'on';
      // Focus goes back to the button only after a keyboard pick (detail 0), so a mouse pick leaves no focus ring
      b.addEventListener('click', (e) => {
        if (sel.selectedIndex !== idx) { sel.selectedIndex = idx; sync(); sel.dispatchEvent(new Event('change', { bubbles: true })); }
        FS.pickClose(e.detail === 0);
      });
      m.append(b);
    });
    // Under the button (above it when there's no room below), kept inside the window; fixed, so a sideways-scrolling
    // filter row can't clip it
    m.hidden = false; m.style.minWidth = Math.max(180, btn.offsetWidth) + 'px'; m.style.maxHeight = '';
    const r = btn.getBoundingClientRect(), below = innerHeight - r.bottom - 12, above = r.top - 12;
    const h = Math.min(m.scrollHeight, 340), up = h > below && above > below;
    m.style.maxHeight = Math.max(120, Math.min(340, up ? above : below)) + 'px';
    m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px';
    m.style.top = (up ? r.top - 8 - Math.min(h, m.offsetHeight) : r.bottom + 8) + 'px';
    m.classList.toggle('up', up);
    wrap.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); FS._pickOpen = { m, wrap, btn };
    // The picked option is scrolled into view; with the keyboard it also takes focus, so the arrows move from there
    const cur = m.querySelector('.on') || m.firstElementChild; if (cur) { cur.scrollIntoView({ block: 'nearest' }); if (kb) cur.focus({ preventScroll: true }); }
  };
  btn.addEventListener('click', (e) => { if (FS._pickOpen && FS._pickOpen.btn === btn) FS.pickClose(false); else open(e.detail === 0); });
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(true); } });
  sel._pick = { sync }; sync();
};
document.querySelectorAll(FS.PICKS).forEach(FS.pickUp);
// Close on a click outside, a scroll of the page or a resize (a scroll inside the menu itself is fine)
document.addEventListener('pointerdown', (e) => { const o = FS._pickOpen; if (o && !o.m.contains(e.target) && !o.btn.contains(e.target)) FS.pickClose(false); }, true);
document.addEventListener('scroll', (e) => { const o = FS._pickOpen; if (o && !o.m.contains(e.target)) FS.pickClose(false); }, true);
addEventListener('resize', () => FS.pickClose(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && FS._pickOpen) FS.pickClose(true); });
/* Seasons are combined into one ranking; with no data at all yet, say so */
if (window.FP_SEASON_EMPTY) {
  document.querySelectorAll('.fs').forEach((r) => r.classList.add('fp-empty'));
  const note = document.getElementById('fp-empty-note');
  if (note) note.hidden = false;
}
{
  const views = [...document.querySelectorAll('[data-view-panel]')].map((s) => s.getAttribute('data-view-panel'));
  const fromLink = (location.hash || '').slice(1);
  // Old links to the earlier first pages (profile, Where am I?) land on Home
  const route = (v) => (v === 'profile' || v === 'whereami' ? 'home' : v.startsWith('driver/') ? 'rankings' : v);
  const linked = (v) => { if (!v.startsWith('driver/')) return null; try { return decodeURIComponent(v.slice(7)); } catch (e) { return null; } };
  FS.show(views.includes(route(fromLink)) ? route(fromLink) : 'home');
  // A shared driver link: open their card once the first draw is done
  if (linked(fromLink)) { const p = FS.find(linked(fromLink)); if (p) FS.sel = p.player; FS.linkedDriver = linked(fromLink); }
  window.addEventListener('hashchange', () => {
    const h = (location.hash || '').slice(1), v = route(h), d = linked(h);
    if (d) { FS.openLinked(d); return; }
    if (views.includes(v)) FS.show(v);
  });
  let keep = null; try { keep = JSON.parse(sessionStorage.getItem('fp-keep') || 'null'); sessionStorage.removeItem('fp-keep'); } catch (e) { /* ignore */ }
  if (keep) {
    if (keep.mode) { const b = document.querySelector('#fs-modes button[data-mode="' + keep.mode + '"]'); if (b) b.click(); }
    if (keep.y) setTimeout(() => window.scrollTo(0, keep.y), 50);
  }
}
