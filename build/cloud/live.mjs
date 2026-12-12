// live.mjs <out.json> [--loop <minutes>] : the live tournament only, for fast refreshes during an event (Dec 5, the owner).
// Reads FRSim's public event list; if an official Rebuilt tournament has started and not ended, saves each division's
// qualification standings in the same shape as the collector's meta.live ({ live: null } when none is on). The workflow
// live.yml pushes the file to the live-data branch, and the page reads it from raw.githubusercontent.com every 2 minutes
// while an event is on (FRSim doesn't let other sites read events from the browser). With --loop it keeps refreshing
// every 90 seconds for that many minutes, calling the push step after each change (FP_LIVE_PUSH: a shell command).
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const GAME = 'https://reefscape-ws.frsim.com', UA = 'FirstPick (https://firstpickranking.vercel.app)';
const get = async (route) => {
  const r = await fetch(GAME + route, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(route + ' answered ' + r.status);
  return r.json();
};
const r1 = (x) => (Number.isFinite(x) ? Math.round(x) : null);

// An official tournament starting within SOON minutes keeps the run going, so it is already reading when the event starts
const SOON = 30;
let soon = false;
async function readLive() {
  const list = (await get('/events')).events || [];
  const now = Date.now();
  soon = list.some((x) => x.official && x.game === 'rebuilt' && !['done', 'cancelled'].includes(x.status) && x.startsAt && x.startsAt > now && x.startsAt <= now + SOON * 60e3);
  for (const e of list.filter((x) => x.official && x.game === 'rebuilt' && !['done', 'cancelled'].includes(x.status) && x.startsAt && (x.status === 'checkin' || x.startsAt <= now + SOON * 60e3)).sort((x, y) => y.startsAt - x.startsAt)) {
    const d = (await get('/events/' + encodeURIComponent(e.id))).event;
    if (!d || d.ended) continue;
    // Before it starts (check-in): everyone signed up, as one list, until FRSim makes the divisions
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
      return { id: e.id, name: e.name, size: e.size || 3, startsAt: e.startsAt, at: Date.now(), phase: 'signup', status: d.status || e.status, divisions };
    }
    const divs = (d.divisions || []).length ? d.divisions : [{ id: e.id }], divisions = [];
    for (const dv of divs) {
      const x = dv.id === e.id ? d : (await get('/events/' + encodeURIComponent(dv.id)).catch(() => ({}))).event;
      if (!x) continue;
      const drivers = (x.rankings || []).filter((r) => r && r.name && !r.bot).map((r) => ({ name: r.name, rank: r.rank ?? null, played: r.played || 0, wins: r.wins || 0, losses: r.losses || 0, ties: r.ties || 0, avgScore: r1(r.avgScore), avgOwn: r1(r.avgOwn), rp: r.rp ?? null, avgRp: Number.isFinite(r.avgRp) ? Math.round(10 * r.avgRp) / 10 : null }));
      const seen = new Set(drivers.map((r) => r.name.toLowerCase()));
      for (const t of x.teams || []) for (const m of t.members || []) if (m && !m.bot && m.name && !seen.has(m.name.toLowerCase())) { seen.add(m.name.toLowerCase()); drivers.push({ name: m.name, rank: null, played: 0, wins: 0, losses: 0, ties: 0, avgScore: null, avgOwn: null }); }
      // The qualification schedule (Dec 12, for match predictions on the page): each match's alliances, score and result,
      // and whether it is being played now (FRSim's calls); about 15 KB a division
      const nm = (a) => (a || []).filter((m) => m && m.name && !m.bot).map((m) => m.name);
      const playing = new Set((x.calls || []).filter((c) => c && c.started).map((c) => String(c.series)));
      const matches = (x.quals || []).filter((m) => m && Number.isFinite(m.n)).map((m) => ({ n: m.n, round: m.round ?? null, red: nm(m.red), blue: nm(m.blue), score: Array.isArray(m.score) ? m.score : null, result: m.result || null, playing: !m.result && playing.has(String(m.id)) }));
      // Alliances and the playoff bracket (Dec 12, for playoff predictions on the page): each alliance's captain and picks
      // (FRSim's selection; picks fill in as selection runs), and each bracket series with where its alliances come from
      // (a seed, or the winner or loser of another series), games won and whether it is being played now
      const one = (v) => (typeof v === 'string' ? v : v && v.name) || null;
      const sel = x.selection && Array.isArray(x.selection.alliances) ? { done: !!x.selection.done, alliances: x.selection.alliances.map((a) => ({ n: a.n, captain: one(a.captain), picks: (a.picks || []).map(one).filter(Boolean) })) } : null;
      const src = (v) => (v && typeof v === 'object' ? { seed: v.seed ?? undefined, winnerOf: v.winnerOf ?? undefined, loserOf: v.loserOf ?? undefined } : null);
      const bracket = x.bracket && Array.isArray(x.bracket.series) ? { format: x.bracket.format || null, series: x.bracket.series.map((s) => ({ id: s.id, label: s.label || null, bracket: s.bracket || null, round: s.round ?? null, a: src(s.a), b: src(s.b), teamA: s.teamA || null, teamB: s.teamB || null, bestOf: s.bestOf || 1, games: (s.games || []).map((g) => ({ score: Array.isArray(g.score) ? g.score : null, winner: g.winner || null })), result: s.result || null, playing: !s.result && playing.has(String(s.id)) })) } : null;
      divisions.push({ id: dv.id, name: dv.name || (x.parent && x.parent.division) || null, phase: x.phase || null, round: (x.qualRound && x.qualRound.n) ?? null, rounds: (x.qualRound && x.qualRound.of) ?? null, drivers, matches, selection: sel, bracket });
    }
    return { id: e.id, name: e.name, size: e.size || 3, startsAt: e.startsAt, at: Date.now(), phase: d.phase || null, divisions };
  }
  return null;
}

const out = process.argv[2] || 'live.json';
const li = process.argv.indexOf('--loop'), until = Date.now() + (li > 0 ? Number(process.argv[li + 1]) || 0 : 0) * 60e3;
let last = null, pushedAt = Date.now();
for (;;) {
  let live = null;
  try { live = await readLive(); } catch (e) { console.log('FRSim read failed: ' + e.message); live = undefined; }
  if (live !== undefined) {
    // "at" changes every read; compare the standings only, so an unchanged event isn't pushed again
    const key = JSON.stringify(live && { ...live, at: 0 });
    // Pushed when the standings change, and every 10 minutes anyway so the page knows the event is still on
    if (key !== last || Date.now() - pushedAt > 10 * 60e3) {
      fs.writeFileSync(out, JSON.stringify({ live }));
      console.log(live ? `${live.name}: ${live.divisions.length} divisions, ${live.divisions.reduce((a, d) => a + d.drivers.length, 0)} drivers` : 'No tournament on.');
      // During an event every new read is pushed straight away (the workflow pushes the last one too if it is new)
      if (live && process.env.FP_LIVE_PUSH) { try { execSync(process.env.FP_LIVE_PUSH, { stdio: 'inherit' }); } catch (e) { console.log('push failed: ' + e.message); } }
      last = key; pushedAt = Date.now();
    }
  }
  if ((live === null && !soon) || Date.now() + 90e3 > until) break;   // a failed read (undefined) keeps trying
  await new Promise((r) => setTimeout(r, 90e3));
}
// GitHub starts scheduled runs late, sometimes by many minutes. While an event is on or about to start, the workflow
// starts the next run itself as this one ends (live-continue), so the reads don't wait for the timer.
fs.writeFileSync('live-continue', last !== null && (JSON.parse(fs.readFileSync(out, 'utf8')).live || soon) ? '1' : '0');
