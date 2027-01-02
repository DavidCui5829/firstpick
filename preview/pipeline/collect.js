/* Adds a temporary "Copy First Pick data" button; a real click on it copies window.__FP.out to the clipboard, then the button removes itself. */
window.FP_COPY_BUTTON = function () {
  document.getElementById('__fpcopy')?.remove();
  const b = document.createElement('button'); b.id = '__fpcopy'; b.textContent = 'Copy First Pick data';
  b.style.cssText = 'position:fixed;top:80px;left:20px;z-index:2147483647;padding:12px 18px;background:#e8b100;color:#000;font:600 15px system-ui;border:0;border-radius:6px';
  b.onclick = async () => { try { await navigator.clipboard.writeText(window.__FP.out); window.__FP.copied = window.__FP.out.length; b.remove(); } catch (e) { b.textContent = 'Copy failed: ' + e.message; } };
  document.body.append(b); return 'button ready';
};

/* First Pick collector. Runs inside a signed-in rebuilt.frsim.com tab.
   Usage (as the last line of the pasted script):  FP_COLLECT('light')  or  FP_COLLECT('full')
   - light: reads the 1v1/2v2/3v3 top-100 boards and the public tournament data (about a minute).
   - full:  also opens every top-100 driver's profile and People tab and recomputes every score (5-10 minutes).
   archive: this season's games from build/archive/ranked (the cloud collector passes them), so scoring sees the whole season.
   src: where the boards, profiles and event list come from. Without it (pasted into a tab) they are read from the page.
     The cloud collector (build/cloud/collect.mjs) runs this in Node and passes { boards, loadProfile, loadPeople, eventList }:
     boards from FRSim's official API, profiles and People records read directly.
   Progress is in window.__FP.progress; the finished JSON string is in window.__FP.out. */
window.FP_COLLECT = async function (MODE, replayCache = [], eventReplayCache = [], archive = [], src = {}) {
  const API = 'https://reefscape-ws.frsim.com';
  const ME_MODES = [['1v1', 'm1_', 1], ['2v2', 'm2_', 2], ['3v3', 'm3_', 3]];
  // A rank name's middle rating, for players in a tournament with no rating of their own. The seasons share names on
  // different scales (Season 2's Aluminum I is about 950, Season 1's 650), so a tournament from the current season
  // (on or after FP_SEASON_START) reads Season 2's ladder: 100 points a step from Wood I, Einstein 1,800+.
  const S2_LADDER = ['Wood', 'Polycarb', 'Copper', 'Aluminum', 'Gold', 'Champion'];
  const RANKS_S2 = Object.fromEntries([...S2_LADDER.flatMap((t, i) => ['I', 'II', 'III'].map((n, j) => [t + ' ' + n, 50 + 100 * (3 * i + j)])), ['Einstein', 1850]]);
  const RANKS_S1 = { 'Wood I': 50, 'Wood II': 150, 'Wood III': 250, 'Polycarb I': 350, 'Polycarb II': 450, 'Polycarb III': 550, 'Aluminum I': 650, 'Aluminum II': 750, 'Aluminum III': 850, 'Titanium I': 950, 'Titanium II': 1050, 'Titanium III': 1150, 'Champion I': 1250, 'Champion II': 1350, 'Champion III': 1450, 'Einstein I': 1550, 'Einstein II': 1650, 'Einstein III': 1750 };
  const sl = (ms) => new Promise((r) => setTimeout(r, ms));
  const wait = async (f, t = 8000) => { const s = Date.now(); while (Date.now() - s < t) { if (f()) return true; await sl(120); } return false; };
  const FP = window.__FP = window.__FP || { profiles: {}, people: {} };
  FP.progress = { mode: MODE, step: 'starting', done: false, error: null };
  const step = (s) => { FP.progress.step = s; };

  // Capture profile/people responses the site itself loads (it adds the sign-in header). Not needed when they're passed in.
  if (!FP.patched && !src.loadProfile) {
    FP.patched = true;
    const grab = (u, t) => {
      const m = (u || '').match(/account\/(profile|people)\?name=([^&]+)/); if (!m) return;
      try { const j = JSON.parse(t); const n = decodeURIComponent(m[2]); if (m[1] === 'profile') FP.profiles[n] = j.profile; else FP.people[n] = j.people; } catch (e) { /* ignore */ }
    };
    const f0 = window.fetch;
    window.fetch = async function (i, o) { const r = await f0.apply(this, arguments); try { const u = typeof i === 'string' ? i : i.url; if (/account\/(profile|people)/.test(u)) r.clone().text().then((t) => grab(u, t)); } catch (e) { } return r; };
    const o0 = XMLHttpRequest.prototype.open, s0 = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return o0.apply(this, arguments); };
    XMLHttpRequest.prototype.send = function () { this.addEventListener('load', () => grab(this.__u, this.responseText)); return s0.apply(this, arguments); };
  }

  try {
    // ---------- 1. Leaderboards ----------
    step('opening ranked boards');
    const boardBtns = () => [...document.querySelectorAll("button[title$=\"'s profile\"]")].filter((b) => !b.closest('[role=dialog]'));
    const tabBtn = (m) => [...document.querySelectorAll('[role=tab]')].find((t) => t.innerText.includes(m) && !t.closest('[role=dialog]'));
    const boards = src.boards ? await src.boards() : {};
    if (!src.boards && !boardBtns().length) {
      const r = [...document.querySelectorAll('button,a')].find((e) => /^Ranked/.test((e.innerText || '').trim()));
      if (r) r.click();
      if (!(await wait(() => boardBtns().length, 15000))) throw new Error('Could not open the Ranked page. Make sure this tab is rebuilt.frsim.com and you are signed in.');
    }
    if (!src.boards) for (const [m] of ME_MODES) {
      step('reading ' + m + ' board');
      const tb = tabBtn(m); if (tb) tb.click(); await sl(1800);
      boards[m] = boardBtns().map((b, i) => {
        const name = b.title.replace(/'s profile$/, '');
        const li = b.closest('li') || b.parentElement;
        const lines = (li ? li.innerText : '').split('\n').map((s) => s.trim()).filter(Boolean);
        const rec = lines.find((l) => /\d+-\d+.*games/.test(l)) || '';
        const mm = rec.match(/(\d+)-(\d+)(?:-(\d+))?\s*·\s*(\d+)\s*games(?:\s*·\s*(.+))?/) || [];
        const rating = Number((lines[lines.length - 1] || '').replace(/,/g, ''));
        const rank = lines.find((l) => /^(Wood|Polycarb|Aluminum|Titanium|Champion|Einstein) I{1,3}$/.test(l)) || null;
        const region = lines.find((l) => /^[A-Z]{2}$/.test(l)) || null;
        return { place: i + 1, player: name, region, wins: Number(mm[1] || 0), losses: Number(mm[2] || 0), draws: Number(mm[3] || 0), games: Number(mm[4] || 0), robot: mm[5] || null, rank, rating: isFinite(rating) ? rating : null };
      });
    }

    // ---------- 2. Profiles (full only) ----------
    const names = [...new Set(Object.values(boards).flat().map((r) => r.player))];
    // Model 40: players under the boards with 100+ ranked games in hand (archive and feed) are read too, profile only (no
    // People tab): a few hundred targeted reads, not a sweep of everyone. Asking for an old name returns the current
    // profile, so renames resolve here. Earlier seasons' saved drivers keep their saved rows (carriedDrivers).
    const found = [], foundCount = new Map();
    // Earlier seasons' drivers who aren't on a board now are read the same way, so their rows get this season's record,
    // rating, hours and robots; they stay `carried` (their place in the OVR scale is unchanged)
    const earlierNames = new Set();
    // Every name a profile read this run answered for (the name asked, the current name and its old names): last run's
    // row under any of them is stale (Jester -> NotJEster -> Jester kept both rows)
    const claimed = new Map();   // name -> until when that driver had it (Infinity: has it now)
    let inHand = [];
    if (MODE === 'full' && src.loadProfile && window.FP_OVR.discoveredDrivers) {
      inHand = window.FP_OVR.gamesInHand(archive, src.feed || [], window.FP_NAMES || {});
      const skip = [...names, ...(window.FP_EARLIER || []).map((r) => r.player)].map((n) => ({ player: n }));
      for (const r of window.FP_OVR.discoveredDrivers(skip, inHand, 0, [])) foundCount.set(r.player, r.gamesInHand);
      const onBoard = new Set(names.map((n) => n.toLowerCase())), count = new Map();
      for (const g of inHand) for (const n of [...g.A, ...g.B]) count.set(String(n).toLowerCase(), (count.get(String(n).toLowerCase()) || 0) + 1);
      for (const r of window.FP_EARLIER || []) {
        const lc = r.player.toLowerCase(); if (onBoard.has(lc) || foundCount.has(r.player)) continue;
        earlierNames.add(lc); foundCount.set(r.player, count.get(lc) || 0);
      }
    }
    if (MODE === 'full' && src.loadProfile) {
      // Read directly, a few drivers at a time
      FP.profiles = {}; FP.people = {};
      let next = 0, done = 0;
      await Promise.all(Array.from({ length: 2 }, async () => {
        while (next < names.length) {
          const n = names[next++];
          const [pr, pe] = await Promise.all([src.loadProfile(n).catch(() => null), src.loadPeople(n).catch(() => null)]);
          if (pr) FP.profiles[n] = pr;
          if (pe) FP.people[n] = pe;
          step('profile ' + (++done) + ' of ' + names.length + ': ' + n);
        }
      }));
      // Each profile is read again at most every FOUND_EVERY hours (up to FOUND_PER_RUN a run, oldest first); in between,
      // the row saved last time (window.FP_PREV_FOUND, from last-full.json) is kept and scored again. About 1,800 reads a
      // day on the live updates (every 30 minutes) instead of 22,000.
      const FOUND_EVERY = 6, FOUND_PER_RUN = 200, nowMs = Date.now();
      const prevAt = new Map((window.FP_PREV_FOUND || []).map((r) => [r.player.toLowerCase(), r.profileAt || 0]));
      // Players who played since their profile was last read go first and are read again after ACTIVE_EVERY hours, so a
      // climbing player's rating and rank don't sit up to 6 hours stale (zibbles showed Copper II, 798, after reaching
      // Aluminum I); everyone else waits FOUND_EVERY hours, oldest first.
      const ACTIVE_EVERY = 1, lastGame = new Map();
      for (const g of inHand) for (const n of [...g.A, ...g.B]) { const lc = String(n).toLowerCase(); if (g.at > (lastGame.get(lc) || 0)) lastGame.set(lc, g.at); }
      const readAt = (n) => prevAt.get(n.toLowerCase()) || 0, active = (n) => (lastGame.get(n.toLowerCase()) || 0) > readAt(n);
      // A row whose old names have no dates (read before Dec 28) is read first: without them a reused name's games can go to
      // the wrong driver (caseworth_1833: playboi_carti's until 01:51, then Firebolt13's)
      const undated = new Set((window.FP_PREV_FOUND || []).filter((r) => r.was && r.was.length && !r.oldNames).map((r) => r.player.toLowerCase())), noDate = (n) => undated.has(n.toLowerCase());
      const want = [...foundCount.keys()].filter((n) => !n.endsWith(window.FP_OVR.LOST)).filter((n) => noDate(n) || nowMs - readAt(n) >= (active(n) ? ACTIVE_EVERY : FOUND_EVERY) * 3600e3)
        .sort((a, b) => (noDate(b) - noDate(a)) || (active(b) - active(a)) || readAt(a) - readAt(b)).slice(0, FOUND_PER_RUN);
      const have = new Set(names.map((n) => n.toLowerCase())); let i = 0, read = 0;
      await Promise.all(Array.from({ length: 2 }, async () => {
        while (i < want.length) {
          const asked = want[i++];
          const pr = await src.loadProfile(asked).catch(() => null);
          step('profile of a player under the boards ' + (++read) + ' of ' + want.length + ': ' + asked);
          if (!pr || !pr.name || !pr.rebuiltRanked) continue;
          const olds = [].concat(pr.was || []).map((x) => (typeof x === 'string' ? [x, Infinity] : x && x.name ? [x.name, x.until ?? Infinity] : null)).filter(Boolean);
          for (const [w, until] of [...olds, [pr.name, Infinity], ...(olds.some(([w]) => w.toLowerCase() === asked.toLowerCase()) ? [] : [[asked, Infinity]])]) {
            const k = String(w).toLowerCase(); claimed.set(k, Math.max(claimed.get(k) ?? 0, until)); }
          // Renamed (asked under an old name): the games in hand under the old name belong to the current one
          const n = pr.name, lc = n.toLowerCase(), extra = n === asked ? 0 : foundCount.get(asked) || 0;
          if (have.has(lc)) { const f = found.find((x) => x.toLowerCase() === lc); if (f && extra) foundCount.set(f, (foundCount.get(f) || 0) + extra); continue; }
          have.add(lc); found.push(n); FP.profiles[n] = pr;
          if (earlierNames.has(asked.toLowerCase())) earlierNames.add(lc);
          if (extra) foundCount.set(n, (foundCount.get(n) || 0) + extra);
        }
      }));
      // A name someone took whose earlier owner isn't known: that driver plays under a new name now, so names first seen
      // since then are asked, a few a run, until one of them says they had it
      if (window.FP_NAMES) {
        const B = window.FP_NAMES, dated = (pr) => [].concat(pr.was || []).filter((w) => w && w.name).map((w) => [w.name, w.until]);
        for (const pr of Object.values(FP.profiles)) if (pr && pr.name) B.add(pr.name, dated(pr));
        const fromArchive = (archive || []).map((g) => [g.at, [...(g.a || []), ...(g.b || [])]]), fromFeed = (src.feed || []).filter((g) => g.k === 'ranked').map((g) => [g.at, (g.d || []).map((x) => x[0])]);
        const raw = [...fromArchive, ...fromFeed], byName = new Map(Object.values(FP.profiles).filter((pr) => pr && pr.name).map((pr) => [pr.name.toLowerCase(), pr]));
        B.markTaken([fromArchive, fromFeed], (n) => { const pr = byName.get(n.toLowerCase()); return pr ? Object.values((pr.rebuiltRanked || {}).modes || {}).reduce((t, x) => t + ((x && x.games) || 0), 0) : null; });
        const lost = new Map();   // name -> when the driver who has it now took it
        for (const [at, list] of raw) for (const n of list) if (typeof n === 'string' && at < B.since(n) && B.resolve(n, at).endsWith(window.FP_OVR.LOST)) lost.set(n.toLowerCase(), B.since(n));
        if (lost.size) {
          const from = Math.min(...lost.values()) - 864e5, seen = new Map(), known = new Set([...have, ...(window.FP_EARLIER || []).map((r) => r.player.toLowerCase()), ...(window.FP_PREV_FOUND || []).map((r) => r.player.toLowerCase())]);
          for (const [at, list] of raw) for (const n of list) { const lc = String(n).toLowerCase(); if (known.has(lc)) continue; const s = seen.get(lc) || { n, first: at, games: 0 }; s.first = Math.min(s.first, at); s.games++; seen.set(lc, s); }
          const ask = [...seen.values()].filter((s) => s.first >= from).sort((a, b) => b.games - a.games).slice(0, 10);
          step('looking for ' + lost.size + ' renamed player(s) among ' + ask.length + ' new names');
          for (const s of ask) {
            const pr = await src.loadProfile(s.n).catch(() => null); if (!pr || !pr.name || !pr.rebuiltRanked) continue;
            const mine = dated(pr).filter(([w]) => lost.has(w.toLowerCase())); if (!mine.length || have.has(pr.name.toLowerCase())) continue;
            B.add(pr.name, dated(pr)); have.add(pr.name.toLowerCase()); found.push(pr.name); FP.profiles[pr.name] = pr; foundCount.set(pr.name, foundCount.get(mine[0][0]) || s.games);
            for (const [w, u] of mine) claimed.set(w.toLowerCase(), Math.max(claimed.get(w.toLowerCase()) ?? 0, u));
          }
        }
      }
    } else if (MODE === 'full') {
      FP.profiles = {}; FP.people = {};
      for (const [m] of ME_MODES) {
        const tb = tabBtn(m); if (tb) tb.click(); await sl(1500);
        for (const n of boards[m].map((r) => r.player)) {
          if (FP.profiles[n] && FP.people[n]) continue;
          step('profile ' + (Object.keys(FP.people).length + 1) + ' of ' + names.length + ': ' + n);
          const b = boardBtns().find((x) => x.title === n + "'s profile"); if (!b) continue;
          b.click(); await wait(() => FP.profiles[n]); await sl(250);
          const pt = [...document.querySelectorAll('[role=dialog] [role=tab]')].find((t) => t.innerText.trim().toUpperCase() === 'PEOPLE'); if (pt) pt.click();
          await wait(() => FP.people[n]); await sl(200);
          const c = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Close'); if (c) c.click(); await sl(400);
        }
      }
    }

    // ---------- 3. Tournaments (public) ----------
    step('reading tournaments');
    const EV = {};
    const getEv = async (id) => EV[id] || (EV[id] = (await (await fetch(API + '/events/' + encodeURIComponent(id))).json()).event);
    const list = src.eventList ? await src.eventList() : (await (await fetch(API + '/events')).json()).events;
    const official = [];
    for (const e of list.filter((e) => e.status === 'done' && e.official && !/test/i.test(e.name) && e.teams >= 4)) {
      const d = await getEv(e.id); official.push({ id: e.id, name: e.name, game: e.game, size: e.size, date: new Date(d.started || d.ended).toISOString().slice(0, 10), ended: d.ended || d.started });
    }
    official.sort((a, b) => b.date.localeCompare(a.date));
    // Only this season's events count (set window.FP_SEASON_START = 'YYYY-MM-DD' before collecting; FP_EVENTS_BEFORE
    // 'YYYY-MM-DD' stops at a date, for re-reading an ended season). Every official Rebuilt tournament in that span counts
    // (until Dec 4 only the latest 3 did, so drivers lost older tournaments: Kaiju_Jones showed 3 of FRSim's 5).
    const since = window.FP_SEASON_START || null, before = window.FP_EVENTS_BEFORE || null;
    const picked = official.filter((e) => e.game === 'rebuilt' && (!since || e.date >= since) && (!before || e.date < before));
    for (const e of picked) for (const dv of EV[e.id].divisions || []) await getEv(dv.id);
    const upcoming = list.filter((e) => e.official && e.status === 'open').map((e) => ({ name: e.name, startsAt: e.startsAt })).sort((a, b) => a.startsAt - b.startsAt);
    // A live tournament (Dec 5): an official Rebuilt event that has started and not ended. Each division's qualification
    // standings so far (record, average alliance score, own points) are saved as they are; the page ranks the drivers
    // with their current OVR and moves them a little by how they are playing (FS.liveRank). FRSim doesn't let other
    // sites read events from the browser, so this updates with each collection (every 30 minutes on the live site).
    let live = null;
    for (const e of list.filter((x) => x.official && x.game === 'rebuilt' && !['done', 'cancelled'].includes(x.status) && x.startsAt && (x.status === 'checkin' || x.startsAt <= Date.now() + 30 * 60e3)).sort((x, y) => y.startsAt - x.startsAt)) {
      const d = await getEv(e.id).catch(() => null); if (!d || d.ended) continue;
      // Before it starts (check-in): everyone signed up, as one list, until FRSim makes the divisions (as live.mjs)
      if (!d.started) {
        // Divisions come out before the start as a number on each sign-up (config.divisions names them); split by it,
        // with anyone not placed yet in a list of their own
        const names = (d.config && d.config.divisions) || [], groups = new Map();
        for (const t of d.teams || []) for (const m of t.members || []) if (m && !m.bot && m.name) {
          const k = Number.isInteger(t.division) ? t.division : -1;
          if (!groups.has(k)) groups.set(k, []);
          groups.get(k).push({ name: m.name, rank: null, played: 0, wins: 0, losses: 0, ties: 0, avgScore: null, avgOwn: null, checkedIn: !!t.checkedIn });
        }
        const split = [...groups.keys()].some((k) => k >= 0);
        const divisions = [...groups].sort((a, b) => (a[0] < 0) - (b[0] < 0) || a[0] - b[0]).map(([k, drivers]) => ({ id: e.id + (k >= 0 ? ':' + k : ''), name: !split ? 'Signed up' : k >= 0 ? names[k] || 'Division ' + (k + 1) : 'Not in a division yet', phase: 'signup', round: null, rounds: null, drivers }));
        live = { id: e.id, name: e.name, size: e.size || 3, startsAt: e.startsAt, at: Date.now(), phase: 'signup', status: d.status || e.status, divisions };
        break;
      }
      const divs = (d.divisions || []).length ? d.divisions : [{ id: e.id }], divisions = [];
      const r1 = (x) => (Number.isFinite(x) ? Math.round(x) : null);
      for (const dv of divs) {
        const x = dv.id === e.id ? d : await getEv(dv.id).catch(() => null); if (!x) continue;
        const drivers = (x.rankings || []).filter((r) => r && r.name && !r.bot).map((r) => ({ name: r.name, rank: r.rank ?? null, played: r.played || 0, wins: r.wins || 0, losses: r.losses || 0, ties: r.ties || 0, avgScore: r1(r.avgScore), avgOwn: r1(r.avgOwn) }));
        const seen = new Set(drivers.map((r) => r.name.toLowerCase()));
        for (const t of x.teams || []) for (const m of t.members || []) if (m && !m.bot && m.name && !seen.has(m.name.toLowerCase())) { seen.add(m.name.toLowerCase()); drivers.push({ name: m.name, rank: null, played: 0, wins: 0, losses: 0, ties: 0, avgScore: null, avgOwn: null }); }
        divisions.push({ id: dv.id, name: dv.name || (x.parent && x.parent.division) || null, phase: x.phase || null, round: (x.qualRound && x.qualRound.n) ?? null, rounds: (x.qualRound && x.qualRound.of) ?? null, drivers });
      }
      live = { id: e.id, name: e.name, size: e.size || 3, startsAt: e.startsAt, at: Date.now(), phase: d.phase || null, divisions };
      break;
    }

    // ---------- 4. Ratings used as strength ----------
    const peak = {};
    const seasonFrom = window.FP_SEASON_START ? Date.parse(window.FP_SEASON_START + 'T00:00:00Z') : Infinity;
    for (const e of Object.values(EV)) {
      const RANKS = new Date(e.started || e.ended || 0).getTime() >= seasonFrom ? RANKS_S2 : RANKS_S1;
      for (const r of e.rankings || []) if (r.peak && RANKS[r.peak]) peak[r.name.toLowerCase()] = RANKS[r.peak];
      for (const k in e.reps || {}) { const p = e.reps[k] && e.reps[k].peak; if (p && RANKS[p]) peak[k.toLowerCase()] = Math.max(peak[k.toLowerCase()] || 0, RANKS[p]); }
    }
    const boardRating = {};
    for (const [m, , s] of ME_MODES) for (const r of boards[m]) (boardRating[r.player] = boardRating[r.player] || {})[s] = r;
    const profRating = (n, s) => { const pr = FP.profiles[n]; if (!pr) return null; const md = pr.rebuiltRanked && pr.rebuiltRanked.modes; const x = md && md[s + 'v' + s]; return x && x.games >= 5 ? x.rating : null; };
    const maxRating = (n) => { const pr = FP.profiles[n]; if (pr && pr.rebuiltRanked) return Math.max(0, ...Object.values(pr.rebuiltRanked.modes || {}).map((x) => x.rating || 0)); const b = boardRating[n]; return b ? Math.max(...Object.values(b).map((r) => r.rating || 0)) : 0; };
    // A driver's event strength: their rating in the event's mode. If they rarely play that mode, it is blended toward
    // their rating in another mode (converted to this mode's scale), so a star who mostly plays 2v2 isn't treated as weak in 3v3.
    const MS = {};
    for (const [m, , s] of ME_MODES) { const v = boards[m].map((r) => r.rating).filter((x) => x); const mu = v.reduce((a, b) => a + b, 0) / Math.max(1, v.length); MS[s] = [mu, Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, v.length)) || 150]; }
    const modeInfo = (n, s) => {
      const pr = FP.profiles[n]; const x = pr && pr.rebuiltRanked && pr.rebuiltRanked.modes && pr.rebuiltRanked.modes[s + 'v' + s];
      if (x && x.rating) return [x.rating, x.games || 0];
      const b = boardRating[n] && boardRating[n][s]; return b && b.rating ? [b.rating, b.games || 0] : null;
    };
    const strength = (n, size) => {
      const own = modeInfo(n, size); let best = null;
      for (const s of [1, 2, 3]) { if (s === size) continue; const o = modeInfo(n, s); if (!o || o[1] < 20) continue; const c = MS[size][0] + (o[0] - MS[s][0]) / MS[s][1] * MS[size][1]; if (best == null || c > best) best = c; }
      if (own && own[1] >= 5) { const w = best != null && best > own[0] ? Math.max(0, 1 - own[1] / 100) * 0.5 : 0; return own[0] * (1 - w) + (best || 0) * w; }
      if (best != null) return best;
      return maxRating(n) || peak[n.toLowerCase()] || 900;
    };

    // ---------- 5. Tournament scoring ----------
    step('scoring tournaments');
    const E = (a, b) => 1 / (1 + Math.pow(10, (b - a) / 400));
    const S = {}; const evRows = [], peRows = [], qualRows = [], poRows = [];
    const pl = (n) => S[n] = S[n] || { player: n, events: 0, titles: 0, finals: 0, top4: 0, points: 0, playoffW: 0, playoffL: 0, qualW: 0, qualL: 0, qualOpp: 0, qualOppN: 0, poOpp: 0, poOppN: 0, comebackSeries: 0, lowerWins: 0, lowerTitles: 0, clutchWins: 0, upsetWins: 0, bestWin: null, bestWinStr: 0, captain: 0, first: 0, second: 0, backup: 0, member: 0, capTitles: 0, firstTitles: 0, secondTitles: 0, capW: 0, firstW: 0, secondW: 0, bestQual: null, with: {}, vs: {} };
    const proc = (e, meta, isParent) => {
      const size = meta.size, label = meta.name + (meta.div ? ' · ' + meta.div : '');
      const teams = {}; for (const t of e.teams || []) teams[t.id] = { ...t, names: t.members.map((m) => m.name).filter((n) => n !== t.bench || t.members.length <= size) };
      const role = {};
      if (e.selection && e.selection.alliances && e.selection.alliances.length) { for (const a of e.selection.alliances) { role[a.captain] = 'captain'; (a.picks || []).forEach((p, i) => role[p] = i === 0 ? 'first' : i === 1 ? 'second' : 'backup'); } }
      else for (const t of Object.values(teams)) t.names.forEach((n) => role[n] = n === t.captain ? 'captain' : 'member');
      const avgStr = (arr) => arr.length ? arr.reduce((s, n) => s + strength(n, size), 0) / arr.length : 900;
      const tstr = (id) => avgStr((teams[id] || { names: [] }).names);
      const field = Object.keys(teams).map(tstr).sort((a, b) => b - a).slice(0, 8);
      const fieldStr = field.length ? field.reduce((a, b) => a + b, 0) / field.length : 900;
      // Event value: stronger fields count more, and older events fade (newest 100%, then 85%, then 70%).
      const w = 1.5 * Math.max(0.4, fieldStr / 1300) * (meta.recency || 1);
      const per = {}; const P = (n) => per[n] = per[n] || { w: 0, l: 0, pts: 0, qw: 0, ql: 0, pw: 0, pl: 0, opp: 0, oppN: 0 };
      // Draft role share of playoff and placement credit: captain 45%, 1st pick 35%, 2nd pick 20% (picks are often carried
      // by their captain, so they get less). Saved seasons were re-weighted the same way with rescore-roles.ps1.
      const roleMul = (n) => ({ captain: 1, first: 0.78, second: 0.44, backup: 0.35 })[role[n]] ?? 1;
      const award = (win, lose, ws, ls, mult, margin, lower, kind) => {
        const ex = E(ws, ls);
        for (const n of win) { const s = pl(n), p = P(n); const g = 20 * (1 - ex) * w * mult * (kind === 'p' ? roleMul(n) : 1); s.points += g; p.pts += g; p.w++; p.opp += ls; p.oppN++;
          if (kind === 'q') { s.qualW++; p.qw++; s.qualOpp += ls; s.qualOppN++; } else { s.playoffW++; p.pw++; s.poOpp += ls; s.poOppN++; }
          if (ls > s.bestWinStr) { s.bestWinStr = ls; s.bestWin = lose.join(', ') + ' (' + meta.name + ')'; }
          if (ex < 0.4) s.upsetWins++; if (margin < 0.03) s.clutchWins++; if (lower) s.lowerWins++;
          for (const m of win) if (m !== n) { s.with[m] = s.with[m] || [0, 0]; s.with[m][0]++; } for (const o of lose) { s.vs[o] = s.vs[o] || [0, 0]; s.vs[o][0]++; } }
        for (const n of lose) { const s = pl(n), p = P(n); const g = -8 * (1 - ex) * w * mult; s.points += g; p.pts += g; p.l++; p.opp += ws; p.oppN++;
          if (kind === 'q') { s.qualL++; p.ql++; s.qualOpp += ws; s.qualOppN++; } else { s.playoffL++; p.pl++; s.poOpp += ws; s.poOppN++; }
          for (const m of lose) if (m !== n) { s.with[m] = s.with[m] || [0, 0]; s.with[m][1]++; } for (const o of win) { s.vs[o] = s.vs[o] || [0, 0]; s.vs[o][1]++; } }
      };
      for (const se of (e.bracket && e.bracket.series) || []) {
        const A = teams[se.teamA], B = teams[se.teamB]; if (!A || !B) continue;
        const sa = tstr(se.teamA), sb = tstr(se.teamB); let first = null; const scores = [];
        for (const g of se.games || []) {
          if (!g.winner || g.by) continue; const [x, y] = g.score || [0, 0]; scores.push(x + '-' + y);
          const margin = Math.abs(x - y) / Math.max(1, x + y), aw = g.winner === 'a'; if (first == null) first = g.winner;
          award(aw ? A.names : B.names, aw ? B.names : A.names, aw ? sa : sb, aw ? sb : sa, 1, margin, se.bracket === 'l', 'p');
          for (const n of aw ? A.names : B.names) { const r = role[n]; if (r === 'captain') pl(n).capW++; else if (r === 'first') pl(n).firstW++; else if (r === 'second') pl(n).secondW++; }
        }
        if (se.result && first && first !== se.result && (se.games || []).length > 1) (se.result === 'a' ? A : B).names.forEach((n) => pl(n).comebackSeries++);
        if (se.result) poRows.push({ eventId: meta.id, seriesId: se.id, event: label, date: meta.date, round: se.label || se.id, bracket: se.bracket === 'l' ? 'Lower' : se.bracket === 'w' ? 'Upper' : 'Finals',
          sideA: (A.name || '') + ': ' + A.names.join(', '), sideB: (B.name || '') + ': ' + B.names.join(', '), strengthA: Math.round(sa), strengthB: Math.round(sb),
          score: scores.join(' / '), winner: se.result === 'a' ? (A.name || 'A') : (B.name || 'B'), upset: (se.result === 'a' ? sa : sb) < (se.result === 'a' ? sb : sa) - 50 });
      }
      const qualSeen = {}, qualMates = {};
      for (const q of e.quals || []) {
        if (!q.result || q.forfeit) continue;
        const R = q.red.map((x) => x.name), Bl = q.blue.map((x) => x.name), sr = avgStr(R), sbl = avgStr(Bl);
        const [x, y] = q.score || [0, 0]; const margin = Math.abs(x - y) / Math.max(1, x + y);
        for (const n of R) { (qualSeen[n] = qualSeen[n] || []).push(sbl); } for (const n of Bl) { (qualSeen[n] = qualSeen[n] || []).push(sr); }
        const mates = (side, n) => { const o = side.filter((x) => x !== n); return o.length ? avgStr(o) : null; };
        for (const n of R) { const v = mates(R, n); if (v != null) (qualMates[n] = qualMates[n] || []).push(v); }
        for (const n of Bl) { const v = mates(Bl, n); if (v != null) (qualMates[n] = qualMates[n] || []).push(v); }
        if (q.result === 'a') award(R, Bl, sr, sbl, 0.5, margin, false, 'q'); else if (q.result === 'b') award(Bl, R, sbl, sr, 0.5, margin, false, 'q');
      }
      for (const r of e.rankings || []) {
        const s = pl(r.name); if (s.bestQual == null || r.rank < s.bestQual.rank) s.bestQual = { rank: r.rank, of: e.rankings.length };
        const opp = qualSeen[r.name] || [], mt = qualMates[r.name] || [];
        const avgOf = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
        const sos = avgOf(opp), partners = avgOf(mt);
        qualRows.push({ eventId: meta.id, event: label, date: meta.date, rank: r.rank, of: e.rankings.length, player: r.name, wins: r.wins, losses: r.losses, ties: r.ties || 0,
          avgRp: Math.round((r.avgRp || 0) * 100) / 100, avgScore: Math.round(r.avgScore || 0), strength: Math.round(strength(r.name, size)), sos, partners,
          difficulty: sos != null && partners != null ? sos - partners : null });
      }
      const placeOf = {}; for (const p of e.placings || []) for (const id of p.teams) placeOf[id] = p.place;
      const lowerTeams = new Set(((e.bracket && e.bracket.series) || []).filter((s) => s.bracket === 'l').flatMap((s) => [s.teamA, s.teamB]));
      const champId = Object.keys(placeOf).find((id) => placeOf[id] === 1);
      for (const t of Object.values(teams)) {
        const place = placeOf[t.id] ?? null; const bonus = place === 1 ? 40 : place === 2 ? 25 : place === 3 ? 15 : place === 4 ? 10 : 0;
        for (const n of t.names.concat(t.bench && !t.names.includes(t.bench) ? [t.bench] : [])) {
          const s = pl(n), p = P(n), r = role[n] || 'member';
          if (!isParent) { s.events++; s[r] = (s[r] || 0) + 1; divRole[n] = r; }
          const b = bonus * w * (isParent ? 0.75 : 1) * roleMul(n); s.points += b; p.pts += b;
          // Winning the super finals of a split event is a title of its own, beside the division title: FRSim lists it as
          // Champion next to the division's Winner award (the owner: yippe_ showed 2 titles, FRSim 3). Role titles use the
          // role the driver had in their division.
          const tr = isParent ? divRole[n] || r : r;
          if (place === 1) { s.titles++; if (tr === 'captain') s.capTitles++; else if (tr === 'first') s.firstTitles++; else if (tr === 'second') s.secondTitles++; if (lowerTeams.has(t.id)) s.lowerTitles++; }
          if (place === 2 && !isParent) s.finals++; if (place && place <= 4 && !isParent) s.top4++;
          const qr = (e.rankings || []).find((x) => x.name === n);
          peRows.push({ player: n, event: label, eventId: meta.id, date: meta.date, game: meta.game, mode: size + 'v' + size, official: true, role: isParent ? 'super finals' : r, place, teams: Object.keys(teams).length,
            qualRank: qr ? qr.rank : null, qualWins: p.qw, qualLosses: p.ql, playoffWins: p.pw, playoffLosses: p.pl, wins: p.w, losses: p.l, sos: p.oppN ? Math.round(p.opp / p.oppN) : null, points: Math.round(p.pts * 10) / 10 });
        }
      }
      const champ = champId && teams[champId];
      evRows.push({ event: label, eventId: meta.id, date: meta.date, game: meta.game, mode: size + 'v' + size, official: true, teams: Object.keys(teams).length, quals: (e.quals || []).length,
        fieldStrength: Math.round(fieldStr), weight: Math.round(w * 100) / 100, champion: champ ? champ.names.join(', ') : null, championFromLower: champId ? lowerTeams.has(champId) : false });
    };
    let divRole = {};   // each driver's role in their division of the event being scored, for a super finals title
    for (const [i, m0] of picked.entries()) { divRole = {}; const m = { ...m0, recency: [1, 0.85, 0.7][i] || 0.7 }; const e = EV[m.id]; if (e.divisions && e.divisions.length) { for (const dv of e.divisions) { const de = EV[dv.id]; if (de) proc(de, { ...m, id: dv.id, div: dv.name }, false); } proc(e, { ...m, div: 'Super finals' }, true); } else proc(e, m, false); }

    const top = (o, best) => { const c = Object.entries(o).filter(([, r]) => r[0] + r[1] >= 2).map(([x, r]) => [x, r, (r[0] + 1) / (r[0] + r[1] + 2)]).sort((a, b) => best ? b[2] - a[2] || b[1][0] - a[1][0] : a[2] - b[2] || b[1][1] - a[1][1]); return c[0]; };
    const tournament = Object.values(S).filter((s) => s.events > 0).map((s) => {
      const bw = top(s.with, true), bv = top(s.vs, true), wv0 = top(s.vs, false), wv = wv0 && wv0[1][1] > 0 ? wv0 : null;
      return { player: s.player, events: s.events, titles: s.titles, finals: s.finals, top4: s.top4, points: Math.round(s.points), pointsPerEvent: Math.round(s.points / s.events),
        qualWins: s.qualW, qualLosses: s.qualL, qualSos: s.qualOppN ? Math.round(s.qualOpp / s.qualOppN) : null,
        playoffWins: s.playoffW, playoffLosses: s.playoffL, playoffSos: s.poOppN ? Math.round(s.poOpp / s.poOppN) : null,
        avgOppStrength: (s.qualOppN + s.poOppN) ? Math.round((s.qualOpp + s.poOpp) / (s.qualOppN + s.poOppN)) : null,
        captain: s.captain || 0, firstPick: s.first || 0, secondPick: s.second || 0, backup: s.backup || 0, captainTitles: s.capTitles, firstPickTitles: s.firstTitles, secondPickTitles: s.secondTitles,
        captainWins: s.capW, firstPickWins: s.firstW, secondPickWins: s.secondW, comebackSeries: s.comebackSeries, lowerBracketWins: s.lowerWins, lowerBracketTitles: s.lowerTitles,
        clutchWins: s.clutchWins, upsetWins: s.upsetWins, bestWin: s.bestWin, bestQualRank: s.bestQual ? s.bestQual.rank + ' of ' + s.bestQual.of : null,
        bestEventTeammate: bw ? bw[0] : null, bestEventTeammateRec: bw ? bw[1].join('-') : null, bestEventMatchup: bv ? bv[0] : null, bestEventMatchupRec: bv ? bv[1].join('-') : null,
        toughestEventMatchup: wv && wv[0] !== (bv && bv[0]) ? wv[0] : null, toughestEventMatchupRec: wv && wv[0] !== (bv && bv[0]) ? wv[1].join('-') : null };
    });
    const out = { mode: MODE, generatedAt: new Date().toISOString(), boards, upcoming, live, lastEvents: picked.slice(0, 3).map((e) => ({ name: e.name, date: e.date })), tournament, events: evRows, playerEvents: peRows, eventQuals: qualRows, eventPlayoffs: poRows };
    const asOf = Date.parse(out.generatedAt);
    const loadReplay = async (id) => {
      const response = await fetch(API + '/rebuilt-replays/' + encodeURIComponent(id), { signal: AbortSignal.timeout(8000) });
      return window.FP_REPLAY_STATS.readHeader(response);
    };

    // ---------- 6. Ranked scoring (full only) ----------
    if (MODE === 'full') {
      step('scoring ranked');
      Object.assign(out, window.FP_SCORE_RANKED([...names, ...found], FP.profiles, FP.people, boards, asOf, archive, src.feed || []));
      // Players under the boards: marked (they don't set the OVR scale) and their game counts kept for the 100-game rule,
      // the larger of the games in hand and FRSim's lifetime total over every mode
      const isFound = new Set(found);
      for (const p of out.players) {
        const pr = FP.profiles[p.player]; if (!pr) continue;
        const modes = (pr.rebuiltRanked || {}).modes || {};
        // FRSim's lifetime totals over every mode and season, for every profile read: found players have no earlier-season
        // row, so their record would otherwise show this season only (radubanciu: 4-24 here, 28-86 in all)
        const life = (f) => Object.values(modes).reduce((t, x) => t + ((x && x[f]) || 0), 0);
        p.lifetimeGames = life('games'); p.lifeWins = life('wins'); p.lifeLosses = life('losses'); p.lifeDraws = life('draws');
        if (!isFound.has(p.player)) continue;
        // Earlier seasons' drivers stay carried (they set the OVR scale as before); players found under the boards don't
        if (earlierNames.has(p.player.toLowerCase())) p.carried = true; else p.found = true;
        p.gamesInHand = foundCount.get(p.player) || 0; p.profileAt = asOf;
      }
      // Found players not read this run keep last run's row (still under the boards and with 100+ games in hand)
      const inOut = new Set([...out.players.map((p) => p.player), ...(out.excluded || []).map((x) => x.player)].map((n) => n.toLowerCase()));
      const stillFound = new Map([...foundCount.keys()].map((n) => [n.toLowerCase(), n]));
      // Their robot lists come from the profile too, so last run's are kept with the row (they were dropped before, which
      // left most found players with no robots)
      const prevRobots = new Map();
      for (const r of window.FP_PREV_ROBOTS || []) { const lc = r.player.toLowerCase(); if (!prevRobots.has(lc)) prevRobots.set(lc, []); prevRobots.get(lc).push(r); }
      for (const r of window.FP_PREV_FOUND || []) {
        const lc = r.player.toLowerCase(); if (inOut.has(lc) || !stillFound.has(lc) || (claimed.get(lc) ?? -1) >= (r.profileAt || 0)) continue;
        inOut.add(lc);
        out.players.push({ ...r, ...(r.carried ? {} : { found: true }), gamesInHand: foundCount.get(stillFound.get(lc)) || r.gamesInHand || 0 });
        out.robots = [...(out.robots || []), ...(prevRobots.get(lc) || [])];
      }
      // A driver who renamed has one row: an older row under one of their names goes (and its robots with it)
      { const st = window.FP_OVR.dropStaleRenames(out.players);
        if (st.dropped.length) { const gone = new Set(st.dropped); out.players = st.players; out.robots = (out.robots || []).filter((r) => !gone.has(r.player)); } }
      step('reading ranked match-history blocks');
      // Block counts only matter for rated drivers, so only games with a top-board driver are looked up (newest first)
      const top = new Set(names.map((n) => n.toLowerCase()));
      await window.FP_RANKED_STATS.collect(out.games.filter((g) => [...g.A, ...g.B].some((n) => top.has(n.toLowerCase()))), async (id) => {
        const response = await fetch(API + '/account/ranked-game?id=' + encodeURIComponent(id), { signal: AbortSignal.timeout(8000) });
        return response.ok ? (await response.json()).game : null;
      }, replayCache);
      step('scoring drivers');
      // Drivers from earlier seasons who are not on a top board now are scored from their archived games too
      // (named again first: a profile read this run can say who an old name belonged to)
      if (window.FP_NAMES) for (const r of window.FP_EARLIER || []) if (r.savedName) r.player = window.FP_NAMES.resolve(r.savedName, r.savedAt);
      out.players.push(...window.FP_OVR.carriedDrivers(out.players, window.FP_EARLIER || []));
      // Model 39: everyone else with 100+ ranked games in hand (archive and feed) too
      out.players.push(...window.FP_OVR.discoveredDrivers(out.players, out.games, window.FP_SEASON_START ? Date.parse(window.FP_SEASON_START + 'T00:00:00Z') : 0, out.excluded || []));
      // Earlier seasons' drivers who were only ever found under the boards don't set the scale (model 50)
      if (window.FP_OVR.markUnder) window.FP_OVR.markUnder(out.players, window.FP_EARLIER || [], { seasonStart: window.FP_SEASON_START ? Date.parse(window.FP_SEASON_START + 'T00:00:00Z') : null, asOf });
      window.FP_OVR.applyRanked(out.players, out.games, asOf);
      window.FP_OVR.handRecords(out.players, out.games);
      out.upsets = window.FP_OVR.weeklyUpsets(out.players, out.games, asOf);
      // Partners and matchups from the games for drivers without a People tab read (found, discovered, earlier seasons)
      // (each list on its own: a driver with matchups from FRSim but no partners gets partners from the games)
      { const hasT = new Set((out.teammates || []).map((r) => r.player)), hasR = new Set((out.rivals || []).map((r) => r.player));
        const fg = window.FP_OVR.peopleFromGames(out.players.map((p) => p.player).filter((n) => !hasT.has(n) || !hasR.has(n)), out.games);
        out.teammates = [...(out.teammates || []), ...fg.teammates.filter((r) => !hasT.has(r.player))];
        out.rivals = [...(out.rivals || []), ...fg.rivals.filter((r) => !hasR.has(r.player))]; }
      // The archive and the match feed keep every game; only the games read from profiles are saved with the output
      out.games = out.games.filter((g) => !g.archived && !g.fromFeed);
    }

    step('reading official playoff match details');
    const entries = evRows.filter((e) => e.game === 'rebuilt').map((e) => ({ id: e.eventId, mode: e.mode, event: EV[e.eventId] }));
    const indexes = new Map();
    const loadIndex = (id, sid) => {
      const key = id + '/' + sid;
      if (!indexes.has(key)) indexes.set(key, (async () => {
        const query = new URLSearchParams({ event: id, sid });
        const response = await fetch(API + '/rebuilt-replays?' + query, { signal: AbortSignal.timeout(8000) });
        return response.ok ? (await response.json()).replays : [];
      })());
      return indexes.get(key);
    };
    // Ranked OVRs set the tournament scale and pull short tournament records (model 54): this run's, or the last full
    // collection's in a light one
    const rankedRows = new Map((out.players || window.FP_PREV_PLAYERS || []).filter((p) => p.rankedOverall != null && window.FP_OVR.scoredGames(p) >= window.FP_OVR.OVERALL_MIN_GAMES)
      .map((p) => [p.player.toLowerCase(), p.rankedOverall]));
    const earlierGames = window.FP_EVENT_OVR.savedGames(window.FP_EVENT_GAMES || [], window.FP_NAMES && window.FP_NAMES.resolve);
    const data = await window.FP_EVENT_OVR.collect(entries, async (id, sid) => {
      const response = await fetch(API + '/events/' + encodeURIComponent(id) + '/match/' + encodeURIComponent(sid), {
        signal: AbortSignal.timeout(10000)
      });
      return response.ok ? (await response.json()).match : null;
    }, asOf, { cache: eventReplayCache, load: (game) => window.FP_REPLAY_STATS.tournamentGame(game, loadIndex, loadReplay), earlierGames },
    (name) => rankedRows.get(name.toLowerCase()) ?? null);
    out.eventGames = { savedAt: asOf, games: data.games };
    out.eventScoreSamples = data.scoreSamples;
    Object.assign(out, window.FP_EVENT_OVR.enrich(out, data));
    FP.out = JSON.stringify(out);
    step('done'); FP.progress.done = true; FP.progress.size = FP.out.length;
    return { ok: true, size: FP.out.length, drivers: names.length, events: evRows.length };
  } catch (err) { FP.progress.error = String(err && err.message || err); FP.progress.done = true; return { ok: false, error: FP.progress.error }; }
};
