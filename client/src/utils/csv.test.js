import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMatchScorecardCSV, buildPlayerStatsCSV } from './csv.js';
import { computeInningsState } from '../engine/engine.js';

test('scorecard exports real maps, wickets, rules, and escaped player names', () => {
  const match = { team1: { name: 'Home' }, team2: { name: 'Away' }, battingFirstTeamKey: 'team1', rules: { oversPerInnings: 2, playersPerSide: 2, lastManBatsAlone: true } };
  const events = [
    { type: 'delivery', batsmanId: 'h', nonStrikerId: 'a', bowlerId: 'b', runsOffBat: 4 },
    { type: 'delivery', batsmanId: 'h', nonStrikerId: 'a', bowlerId: 'b', runsOffBat: 0, wicket: { type: 'bowled', playerOutId: 'h' } }
  ];
  const state = computeInningsState(match.rules, events, ['a', 'h'], ['b']);
  const csv = buildMatchScorecardCSV(match, state, null, [{ _id: 'h', name: 'Hasan, "H"' }, { _id: 'b', name: 'Bilal' }]);
  assert.match(csv, /"Hasan, ""H""","bowled","4","2","1","0","200.00"/);
  assert.match(csv, /"Bilal","0.2","0","4","1","12","0","0"/);
  assert.match(csv, /"Wicket 1","4\/1","0.2","Hasan, ""H"""/);
  assert.match(csv, /Overs: 2, Last-Man-Batting: Yes/);
  assert.doesNotMatch(csv, /undefined|NaN/);
});

test('empty career and zero-ball batting export without undefined or invalid rates', () => {
  const csv = buildPlayerStatsCSV({ name: 'Hasan' }, { matchLogs: [{ batting: { batted: true, runs: 0, balls: 0, fours: 0, sixes: 0 } }] });
  assert.match(csv, /"0 \(0\)","0","0","0.00"/);
  assert.doesNotMatch(csv, /undefined|NaN|Infinity/);
});
