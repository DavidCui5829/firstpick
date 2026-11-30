/* First Pick scoreboard reader. Runs inside a signed-in rebuilt.frsim.com tab on the Ranked page.
   Ranked scoreboards (each player's own points, shots, blocks, fouls) only load for a signed-in user, so this opens each
   top driver's profile and clicks their recent games, the same way a person would, and keeps what the site loads.
   Read only: it never changes anything on the account. Games already saved (on GitHub) are skipped.
     FP_SCOREBOARDS({ max: 300, gap: 2000, since: '2026-11-28' })   then   FP_SB_COPY_BUTTON()
   Progress: window.__SB.progress; result JSON: window.__SB.out */
window.FP_SCOREBOARDS = async function (opt) {
  opt = opt || {};
  const MAX = opt.max || 300, GAP = opt.gap || 2000;
  const API = 'https://reefscape-ws.frsim.com';
  const RAW = 'https://raw.githubusercontent.com/firstpicks/firstpicks.github.io/main/build/archive/scoreboards/';
  window.__SBstop = false;   // set window.__SBstop = true to finish early (keeps what was read)
  const S = window.__SB = { progress: { step: 'starting', done: false, error: null, got: 0, drivers: 0 }, games: {} };
  const sl = (ms) => new Promise((r) => setTimeout(r, ms));
  const wait = async (f, t) => { const s = Date.now(); while (Date.now() - s < (t || 8000)) { const v = f(); if (v) return v; await sl(120); } return null; };
  if (!window.__SBp) {
    window.__SBp = 1; window.__SBcap = {};
    const f0 = window.fetch;
    window.fetch = async function (i) { const r = await f0.apply(this, arguments); try { const u = typeof i === 'string' ? i : i.url; const m = u && u.match(/ranked-game\?id=([^&]+)/); if (m) r.clone().json().then((j) => { window.__SBcap[m[1]] = j.game || j; }).catch(() => {}); } catch (e) { } return r; };
  }
  try {
    // Games already saved: every day file since the season started
    const done = new Set();
    const since = new Date((opt.since || new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)) + 'T00:00:00Z');
    for (let d = new Date(since); d <= new Date(); d = new Date(d.getTime() + 864e5)) {
      try { const r = await fetch(RAW + d.toISOString().slice(0, 10) + '.json?t=' + Date.now()); if (r.ok) for (const g of await r.json()) done.add(g.id); } catch (e) { }
    }
    S.progress.alreadySaved = done.size;
    const boardBtns = () => [...document.querySelectorAll("button[title$=\"'s profile\"]")].filter((b) => !b.closest('[role=dialog]'));
    if (!boardBtns().length) throw new Error('Open the Ranked page first (and make sure you are signed in).');
    const tabBtn = (m) => [...document.querySelectorAll('[role=tab]')].find((t) => t.innerText.includes(m) && !t.closest('[role=dialog]'));
    const closeDlg = async () => { const c = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Close'); if (c) { c.click(); await sl(500); } };
    const slim = (g, id) => ({ id, at: g.at, m: g.mode, score: g.score, p: (g.players || []).map((p) => { const o = Object.assign({}, p); delete o.rank; return o; }) });
    const visited = new Set(); let got = 0;
    outer: for (const m of ['1v1', '2v2', '3v3']) {
      const tb = tabBtn(m); if (tb) { tb.click(); await sl(1800); }
      for (const n of boardBtns().map((b) => b.title.replace(/'s profile$/, ''))) {
        if (got >= MAX || window.__SBstop) break outer;
        if (visited.has(n)) continue; visited.add(n); S.progress.drivers = visited.size;
        S.progress.step = m + ' board: ' + n + ' (' + got + ' new games so far)';
        // Which of this driver's recent games still need a scoreboard (public profile, no sign-in needed)
        let prof = null; try { prof = (await (await fetch(API + '/account/profile?name=' + encodeURIComponent(n))).json()).profile; } catch (e) { }
        const todo = ((prof && prof.rebuiltRanked && prof.rebuiltRanked.recent) || []).filter((g) => g.game && !g.forfeit && Array.isArray(g.score) && !done.has(g.game));
        await sl(400);
        if (!todo.length) continue;
        const b = boardBtns().find((x) => x.title === n + "'s profile"); if (!b) continue;
        b.click();
        const dlg = await wait(() => document.querySelector('[role=dialog]'), 5000); if (!dlg) continue;
        const rt = [...dlg.querySelectorAll('[role=tab],button')].find((x) => x.innerText.trim().toUpperCase() === 'RANKED'); if (rt) { rt.click(); await sl(1500); }
        // The list shows 10 games at first; "Show more" reveals the rest of the last 30
        for (let k = 0; k < 3; k++) { const more = [...dlg.querySelectorAll('button')].find((x) => /^Show more/i.test(x.innerText.trim())); if (!more) break; more.click(); await sl(900); }
        const used = new Set();
        const btns = () => [...dlg.querySelectorAll('button')].filter((x) => /^[WLD]\s*[123]V[123]/i.test(x.innerText.replace(/\s+/g, ' ').trim()));
        for (const g of todo) {
          if (got >= MAX || window.__SBstop) break;
          const sc = g.score[0] + '-' + g.score[1], md = g.mode.toUpperCase();
          const btn = btns().find((x) => !used.has(x) && x.innerText.replace(/,/g, '').includes(sc) && x.innerText.toUpperCase().includes(md));
          if (!btn) continue; used.add(btn);
          btn.scrollIntoView({ block: 'center' }); btn.click();
          const j = await wait(() => window.__SBcap[g.game], 7000);
          if (j) { S.games[g.game] = slim(j, g.game); done.add(g.game); got++; S.progress.got = got; }
          await sl(GAP);
        }
        await closeDlg();
      }
    }
    S.out = JSON.stringify(Object.values(S.games));
    S.progress.step = 'done'; S.progress.size = S.out.length; S.progress.done = true;
    return { ok: true, games: got };
  } catch (err) { S.progress.error = String((err && err.message) || err); S.progress.done = true; return { ok: false, error: S.progress.error }; }
};

/* A real click on this button copies the scoreboards to the clipboard (browsers only allow that from a real click). */
window.FP_SB_COPY_BUTTON = function () {
  document.getElementById('__fpsbcopy')?.remove();
  const b = document.createElement('button'); b.id = '__fpsbcopy'; b.textContent = 'Copy First Pick scoreboards';
  b.style.cssText = 'position:fixed;top:80px;left:20px;z-index:2147483647;padding:12px 18px;background:#e8b100;color:#000;font:600 15px system-ui;border:0;border-radius:6px';
  b.onclick = async () => { try { await navigator.clipboard.writeText(window.__SB.out); window.__SB.copied = window.__SB.out.length; b.remove(); } catch (e) { b.textContent = 'Copy failed: ' + e.message; } };
  document.body.append(b); return 'button ready';
};
