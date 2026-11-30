const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const OVR = require('./ovr');
const events = require('./event-ovr');
const replays = require('./replay-stats');
const rankedStats = require('./ranked-stats');

test('overall and action weights use available sources only', () => {
  assert.equal(OVR.overall(80, 100), 86);
  assert.equal(OVR.overall(80, null), 80);
  assert.equal(OVR.rankedOverall({ m1_skill: 90, m2_skill: 80, m3_skill: 70 }), 81);
  assert.equal(OVR.rankedOverall({ m1_skill: 80, m2_skill: 93 }), 85.6);
  assert.deepEqual(OVR.actionWeights('1v1'), { points: 0.45, blocks: 0.35, feeds: 0.20 });
  assert.deepEqual(OVR.actionWeights('3v3'), { points: 0.50, blocks: 0.30, feeds: 0.20 });
  const drivers = [
    { name: 'A', actions: { points: { avg: 800, n: 15 }, blocks: { avg: 0, n: 15 } } },
    { name: 'B', actions: { points: { avg: 600, n: 15 }, blocks: { avg: 4, n: 15 } } }
  ];
  const a = OVR.rateMode('1v1', drivers, []).get('a');
  assert.equal(a.actions.blocks.avg, 0);
  assert.equal(a.actions.feeds, null);
  assert.equal(a.action, OVR.round((0.45 * a.actions.points.score + 0.35 * a.actions.blocks.score) / 0.8));
});

test('All Seasons combines displayed archived OVR with current mode OVR', () => {
  const archive = [
    { player: 'A', m1_skill: 90, m1_games: 50, m1_rating: 1200 },
    { player: 'B', m1_skill: 80, m1_games: 50, m1_rating: 1250 },
    { player: 'David', m1_skill: 75, m1_games: 104, m1_rating: 1577 },
    { player: 'NV_', m1_skill: 65, m1_games: 383, m1_rating: 1625 }
  ];
  const active = [
    { player: 'David', m1_skill: 92.3, m1_games: 28, wv: OVR.VERSION },
    { player: 'NV_', m1_skill: 85.7, m1_games: 44, wv: OVR.VERSION }
  ];
  const dates = ['2026-11-28T20:00:00Z', '2026-11-30T04:00:00Z'];
  const window = { FP_OVR: OVR, FP_SEASON_SEL: { id: 'all', ids: ['1', '2'] }, FP_S: {
    1: { players: archive, meta: { fullAt: dates[0] } },
    2: { players: active, meta: { fullAt: dates[1] } }
  } };
  const seasons = fs.readFileSync(path.join(__dirname, '..', 'seasons.js'), 'utf8');
  vm.runInNewContext(seasons, { window });
  const displayed = window.FP_ARCHIVED_SCORES.scale(archive.map((p) => p.m1_skill));
  const decay = OVR.recency(Date.parse(dates[0]), Date.parse(dates[1]), OVR.RANKED_HALF_LIFE);
  const scores = new Map(window.FP_DATA.players.map((p) => [p.player, p]));
  assert.equal(scores.get('David').m1_skill, OVR.round(OVR.weighted([[displayed(75), 104 * decay], [92.3, 28]])));
  assert.equal(scores.get('NV_').m1_skill, OVR.round(OVR.weighted([[displayed(65), 383 * decay], [85.7, 44]])));
  assert.ok(scores.get('David').m1_skill > scores.get('NV_').m1_skill);
  assert.equal(scores.get('David').m1_season1, displayed(75));
  assert.equal(scores.get('David').m1_season1Share, 104 * decay / (104 * decay + 28));
  assert.equal(scores.get('David').m1_season2, 92.3);
  assert.equal(scores.get('A').m1_season1Share, 1);
});

test('missing ranked defense and feeding retain their weights in the rating baseline', () => {
  const drivers = [
    { name: 'A', rating: 1600, actions: { points: { avg: 600, n: 15 } } },
    { name: 'B', rating: 1000, actions: { points: { avg: 800, n: 15 } } }
  ];
  const a = OVR.rateMode('1v1', drivers, [], { fillMissingRankedActions: true }).get('a');
  assert.equal(a.actions.blocks, null);
  assert.equal(a.actions.feeds, null);
  assert.equal(a.priorShare, 0.55);
  assert.equal(a.startingOvr, OVR.round(a.actions.points.score * 0.45 + a.prior * 0.55));
  const tournament = OVR.rateMode('1v1', drivers, []).get('a');
  assert.equal(tournament.startingOvr, tournament.actions.points.score);
});

test('official ranked block counts are matched to their drivers and retain zeroes', async () => {
  const match = { id: 'game', at: 5000, mode: '1v1', A: ['A'], B: ['B'], y: 1, score: [874, 770] };
  const detail = {
    id: 'game', at: 4998, mode: '1v1', score: { blue: { total: 874 }, red: { total: 770 } },
    players: [{ name: 'B', alliance: 'red', blocked: 2 }, { name: 'A', alliance: 'blue', blocked: 0 }]
  };
  assert.equal(rankedStats.officialBlocks(match, { ...detail, id: 'different' }), null);
  assert.equal(rankedStats.officialBlocks(match, { ...detail, at: 2000 }), null);
  assert.equal(rankedStats.officialBlocks(match, { ...detail, players: [{ ...detail.players[0], name: 'C' }, detail.players[1]] }), null);
  assert.deepEqual(rankedStats.officialBlocks(match, { ...detail, players: [{ ...detail.players[0], blocked: null }, detail.players[1]] }).counts, [['A', 0]]);
  await rankedStats.collect([match], async () => detail);
  assert.deepEqual(match.playerBlocks, [['B', 2], ['A', 0]]);
  const players = [{ player: 'A', m1_games: 5, m1_rating: 1200 }, { player: 'B', m1_games: 5, m1_rating: 1200 }];
  OVR.applyRanked(players, [match, match], 5000);
  assert.equal(players[0].m1_blocksAvg, 0);
  assert.equal(players[0].m1_blocksN, 1);
  assert.equal(players[1].m1_blocksAvg, 2);
  assert.equal(players[1].m1_blocksScoreShare, 0.35);
  assert.ok(players[1].m1_blocksScore > players[0].m1_blocksScore);
  const swapped = { ...match, A: match.B, B: match.A, y: 0, score: [770, 874], playerBlocks: undefined };
  await rankedStats.collect([swapped], async () => null, [match], 0);
  assert.deepEqual(swapped.playerBlocks, match.playerBlocks);
});
test('wins over stronger opponents and with weaker teammates earn more', () => {
  const drivers = [{ name: 'Driver', rating: 1000 }, { name: 'High', rating: 1500 }, { name: 'Low', rating: 500 }];
  const adjust = (mode, A, B, y) => OVR.rateMode(mode, drivers, [{ id: 'game', A, B, y }]).get('driver').adjustment;
  assert.ok(adjust('1v1', ['Driver'], ['High'], 1) > adjust('1v1', ['Driver'], ['Low'], 1));
  assert.ok(adjust('1v1', ['Driver'], ['High'], 0) > adjust('1v1', ['Driver'], ['Low'], 0));
  assert.ok(adjust('2v2', ['Driver', 'Low'], ['High', 'Other'], 1) > adjust('2v2', ['Driver', 'High'], ['Low', 'Other'], 1));
  assert.ok(adjust('3v3', ['Driver', 'Low', 'Mate'], ['High', 'Other', 'Third'], 1) >
    adjust('3v3', ['Driver', 'High', 'Mate'], ['Low', 'Other', 'Third'], 1));
});

test('ranked scoring deduplicates games and uses only individual 1v1 side totals', () => {
  const players = [
    { player: 'A', m1_games: 5, m2_games: 5, m1_rating: 1100, m2_rating: 1150 },
    { player: 'B', m1_games: 5, m2_games: 5, m1_rating: 1000, m2_rating: 1050 }
  ];
  const game = { mode: '1v1', id: 'solo', A: ['A'], B: ['B'], y: 1, score: [700, 640] };
  OVR.applyRanked(players, [
    game, { ...game, A: ['b'], B: ['a'], y: 0, score: [640, 700] },
    { mode: '2v2', id: 'team', A: ['A', 'C'], B: ['B', 'D'], y: 0.5, score: [1200, 1200] },
    { mode: '2v2', id: 'partial', A: ['A'], B: ['B', 'D'], y: 1 }
  ]);
  assert.equal(players[0].m1_pointsAvg, 700);
  assert.equal(players[0].m1_pointsN, 1);
  assert.equal(players[0].m1_pointsAdjustedAvg, null);
  assert.equal(players[0].m2_pointsAvg, null);
  assert.equal(players[0].m2_resultGames, 1);
  assert.equal(players[0].m3_skill, null);
  assert.equal(players[0].m1_resultGames, 1);
});

test('recent scores and results count more than older games', () => {
  const day = 864e5;
  const now = Date.UTC(2026, 10, 29);
  assert.equal(OVR.recency(now - 7 * day, now, OVR.RANKED_HALF_LIFE), 0.5);
  assert.equal(OVR.recency(now - 30 * day, now, OVR.TOURNAMENT_HALF_LIFE), 0.5);
  const players = [{ player: 'A', m1_games: 5, m1_rating: 1000 }, { player: 'B', m1_games: 5, m1_rating: 1000 }];
  const games = [
    { id: 'win', at: now, mode: '1v1', A: ['A'], B: ['B'], y: 1, score: [800, 600] },
    { id: 'loss', at: now - 7 * day, mode: '1v1', A: ['A'], B: ['B'], y: 0, score: [500, 600] }
  ];
  OVR.applyRanked(players, games, now);
  assert.equal(players[0].m1_pointsAvg, 700);
  const freshWin = players[0].m1_resultAdjustment;
  [games[0].at, games[1].at] = [games[1].at, games[0].at];
  OVR.applyRanked(players, games, now);
  assert.equal(players[0].m1_pointsAvg, 600);
  assert.ok(freshWin > players[0].m1_resultAdjustment);
});

test('robot baselines account for driver strength and exclude unsupported robots', () => {
  const rows = [];
  const add = (driver, robot, points, count) => {
    for (let i = 0; i < count; i++) rows.push({ driver, robot, points, weight: 1 });
  };
  add('bridge1', 'slow', 500, 40);
  add('bridge1', 'fast', 620, 40);
  add('bridge2', 'slow', 650, 40);
  add('bridge2', 'fast', 770, 40);
  add('slowDriver', 'slow', 650, 10);
  add('fastDriver', 'fast', 650, 10);
  add('sparse', 'untested', 800, 3);
  add('unknown', null, 800, 2);
  const scores = OVR.robotAdjustedScoring(rows);
  assert.equal(scores.get('slowDriver').rawAvg, scores.get('fastDriver').rawAvg);
  assert.ok(scores.get('fastDriver').baseline > scores.get('slowDriver').baseline + 80);
  assert.ok(scores.get('slowDriver').points.avg > scores.get('fastDriver').points.avg + 80);
  assert.equal(scores.get('bridge1').points.n, 80);
  assert.equal(scores.get('sparse').points, null);
  assert.equal(scores.get('unknown').points, null);
});

test('ranked team replay stats require matching rosters and scores', async () => {
  const game = { id: 'g', at: 5000, mode: '2v2', A: ['C', 'D'], B: ['A', 'B'], y: 0, score: [900, 1000] };
  const profiles = { A: {
    rebuiltRanked: { recent: [{ game: 'g', at: 5000, mode: '2v2', outcome: 'win', alliance: 'red',
      score: [1000, 900], mates: [{ name: 'B' }], opponents: [{ name: 'C' }, { name: 'D' }] }] },
    matches: { rebuilt: [{ ranked: true, at: 4990, replay: 'r1', alliance: 'red', scored: 1000, against: 900, mates: ['B'], foes: ['C', 'D'] }] }
  } };
  const header = {
    meta: { id: 'r1', kind: 'room', at: 4980, robots: [['A', 'red'], ['B', 'red'], ['C', 'blue'], ['D', 'blue']]
      .map(([name, alliance], i) => ({ id: i + 1, team: 100 + i, name, alliance })) },
    metas: [[1, { phase: 'done', score: { red: { total: 1000 }, blue: { total: 900 } },
      drivers: [700, 300, 850, 0].map((fuel, i) => ({ robot: i + 1, fuel })) }]]
  };
  await replays.collect([game], profiles, async () => header);
  assert.deepEqual(game.teamPoints, [['C', 850], ['D', 0], ['A', 700], ['B', 300]]);
  assert.deepEqual(game.robots, [['C', '102'], ['D', '103'], ['A', '100'], ['B', '101']]);
  const p = { player: 'A', m2_games: 5, m2_rating: 1200 };
  OVR.applyRanked([p], [game], 5000);
  assert.equal(p.m2_pointsAvg, 700);
  assert.equal(p.m2_pointsN, 1);
  assert.equal(p.m2_pointsAdjustedN, 0);
  const swapped = { ...game, A: game.B, B: game.A, score: [1000, 900], teamPoints: undefined };
  await replays.collect([swapped], {}, async () => { throw new Error('cache should be reused'); }, [game]);
  assert.deepEqual(swapped.teamPoints, game.teamPoints);
  const rejected = { ...game, teamPoints: undefined };
  header.meta.robots[0].name = 'Substitute';
  await replays.collect([rejected], profiles, async () => header);
  assert.equal(rejected.teamPoints, undefined);
  header.meta.robots[0].name = 'A';
  header.metas[0][1].score.red.total++;
  await replays.collect([rejected], profiles, async () => header);
  assert.equal(rejected.teamPoints, undefined);

  const tournament = { ...game, eventId: 'event', seriesId: 'q1' };
  header.meta.kind = 'event';
  header.meta.official = true;
  header.meta.event = { id: 'event', sid: 'q1' };
  header.metas[0][1].score.red.total = 1000;
  const index = [{ ...header.meta, score: { red: 1000, blue: 900 } }];
  const replay = await replays.tournamentGame(tournament, async () => index, async () => header);
  assert.deepEqual(replay.robots, game.robots);
  assert.deepEqual(replay.points, game.teamPoints);
});

test('replay decoder stops reading after the public metadata header', async () => {
  const metadata = { meta: { id: 'fixture' } };
  const json = Buffer.from(JSON.stringify(metadata));
  const prefix = Buffer.alloc(9);
  prefix.write('RBRP');
  prefix[4] = 2;
  prefix.writeUInt32LE(json.length, 5);
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(prefix.subarray(0, 7));
      controller.enqueue(Buffer.concat([prefix.subarray(7), json]));
    },
    cancel() { cancelled = true; }
  });
  assert.deepEqual(await replays.readHeader(new Response(stream)), metadata);
  assert.equal(cancelled, true);
  assert.equal(await replays.readHeader(new Response(prefix)), null);
});

test('tournaments use verified rosters and keep opaque stat keys unattributed', async () => {
  const game = { at: 123, score: [500, 450], winner: 'a', points: { 'opaque:1': 999, 'player-b': 250 }, blocked: { 'player-b': 0 } };
  const event = {
    rankings: [{ name: 'A', played: 2, avgOwn: 450, avgBlocked: 0 }],
    quals: [{ id: 'q1', result: 'b', red: [{ name: 'Absent' }], blue: [{ name: 'B' }],
      absent: ['Absent'], subs: [{ out: 'Absent', in: 'A' }] }],
    bracket: { series: [{ id: 'gf1', games: [game, game] }] }
  };
  const match = { id: 'gf1', a: { members: ['A'] }, b: { members: [{ name: 'B', playerKey: 'player-b' }] }, games: [{
    ...game, n: 1, breakdown: [
      { autoFuel: 45, towerAuto: 15, teleFuel: 420, towerTele: 10, total: 500 },
      { autoFuel: 35, towerAuto: 0, teleFuel: 400, towerTele: 0, total: 450 }
    ]
  }] };
  const entries = [{ id: 'event', mode: '1v1', event }];
  const data = await events.collect(entries, async () => match, 123);
  assert.equal(data.ratings.has('absent'), false);
  assert.equal(data.ratings.get('a').ovrGames, 2);
  assert.deepEqual(data.qualifications.get('event/a'), { ownPoints: 450, frsimBlocks: 0 });
  assert.equal(data.playerEvents.get('event/a').playoffOwnPoints, null);
  assert.equal(data.playerEvents.get('event/b').playoffPointGames, 1);
  assert.equal(data.playerEvents.get('event/b').playoffBlocks, 0);
  assert.equal(data.playerEvents.get('event/b').playoffScoringShare, 55.6);
  assert.deepEqual(data.playoffs.get('event/gf1'), { autoA: 60, teleA: 430, autoB: 35, teleB: 400, breakdownGames: 1 });
  const degraded = await events.collect(entries, async () => { throw new Error('match details unavailable'); });
  assert.equal(degraded.ratings.get('a').ovrGames, 1);
  assert.equal(degraded.playoffs.size, 0);
});

test('tournament qualification point averages without robot IDs stay out of OVR', async () => {
  const now = Date.UTC(2026, 10, 29);
  const entry = (id, ended, records) => ({ id, mode: '3v3', event: {
    ended, rankings: records.map(([name, avgOwn]) => ({ name, avgOwn, avgBlocked: 1, played: 8 }))
  } });
  const earlier = entry('older', now - 30 * 864e5, [['A', 700], ['B', 500]]);
  const recent = entry('recent', now, [['A', 500], ['B', 700]]);
  const data = await events.collect([earlier, recent], async () => null, now);
  assert.equal(data.ratings.get('b').ovr, data.ratings.get('a').ovr);
  assert.equal(data.qualifications.get('older/a').ownPoints, 700);
});
