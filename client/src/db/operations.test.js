import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { db } from './db.js';
import { createMatch, getMatch, getMatchScorecards, getMatchHistory, deleteMatch, deletePlayer, addEvent, getInningsEvents, getPlayerCareerStats, resetAllData, updateMatch, softDeleteLastEvent } from './operations.js';
import { computeInningsState, createDeliveryEvent, createSwapEvent } from '../engine/engine.js';
import { buildMatchScorecardCSV, buildPlayerStatsCSV } from '../utils/csv.js';

const fixture = () => ({
  team1: { name: 'Home', playerIds: ['ahmed', 'hasan', 'ali'], players: [{ _id: 'hasan', name: 'Hasan' }, { _id: 'ahmed', name: 'Ahmed' }] },
  team2: { name: 'Away', playerIds: ['bilal', 'umar', 'zain'] },
  rules: { playersPerSide: 3, oversPerInnings: 5, lastManBatsAlone: true },
  battingFirstTeamKey: 'team1',
  openers: { innings1: { openingStrikerId: 'hasan', openingNonStrikerId: 'ali', openingBowlerId: 'umar' } }
});

after(async () => { await db.delete(); });

test('version 1 upgrade retains all records and removes only obsolete sync metadata', async () => {
  const legacy = new Dexie('CricketScorerDB');
  legacy.version(1).stores({
    players: '_id, name, isGuest, updatedAt, synced',
    matches: '_id, status, updatedAt, synced',
    events: '_id, matchId, innings, sequence, isDeleted, synced'
  });
  await legacy.players.add({ _id: 'hasan', name: 'Hasan', synced: 1 });
  await legacy.matches.add({ _id: 'old', ...fixture(), synced: 0 });
  await legacy.events.add({ _id: 'old-ball', matchId: 'old', innings: 1, sequence: 1, batsmanId: 'hasan', runsOffBat: 6, isDeleted: false, synced: 1 });
  legacy.close();
  await db.open();
  assert.equal((await db.players.get('hasan')).name, 'Hasan');
  assert.equal((await getMatch('old')).team1.name, 'Home');
  assert.equal((await getInningsEvents('old', 1))[0].runsOffBat, 6);
  assert.equal(await db.events.count(), 1);
  assert.equal('synced' in await db.players.get('hasan'), false);
  assert.equal(db.events.schema.indexes.some(index => index.name === 'synced'), false);
});

test('selected openers for both innings survive closing and reopening storage', async () => {
  await resetAllData();
  const match = await createMatch(fixture());
  const openers = { ...match.openers, innings2: { openingStrikerId: 'zain', openingNonStrikerId: 'umar', openingBowlerId: 'ali' } };
  await updateMatch(match._id, { status: 'innings2', openers });
  db.close();
  await db.open();
  const saved = await getMatch(match._id);
  assert.deepEqual(saved.openers, openers);
  const first = computeInningsState(saved.rules, [], saved.team1.playerIds, saved.team2.playerIds, saved.openers.innings1);
  assert.equal(first.strikerId, 'hasan');
  assert.equal(first.nonStrikerId, 'ali');
  assert.equal(first.currentBowlerId, 'umar');
  const second = computeInningsState(saved.rules, [], saved.team2.playerIds, saved.team1.playerIds, saved.openers.innings2);
  assert.equal(second.strikerId, 'zain');
  assert.equal(second.nonStrikerId, 'umar');
  assert.equal(second.currentBowlerId, 'ali');
});

test('legacy Hasan 62 remains his after reload, a new match, career replay and CSV export', async () => {
  await resetAllData();
  const data = fixture();
  delete data.openers;
  const match = await createMatch(data);
  let sequence = 0;
  for (let i = 0; i < 11; i++) {
    if (i === 6) await addEvent(createSwapEvent({ matchId: match._id, sequence: ++sequence, batsmanId: 'ahmed', nonStrikerId: 'hasan' }));
    await addEvent(createDeliveryEvent({ matchId: match._id, sequence: ++sequence, batsmanId: 'hasan', nonStrikerId: 'ahmed', bowlerId: 'umar', runsOffBat: i === 10 ? 2 : 6 }));
  }
  assert.equal((await getPlayerCareerStats('hasan')).batting.runs, 62);
  await updateMatch(match._id, { status: 'completed' });
  const next = fixture();
  next.team1.playerIds.reverse();
  await createMatch(next);
  db.close();
  await db.open();
  const stats = await getPlayerCareerStats('hasan');
  assert.equal(stats.batting.runs, 62);
  assert.equal(stats.batting.highestScore, 62);
  assert.equal((await getPlayerCareerStats('ahmed')).batting.runs, 0);
  const saved = await getMatch(match._id);
  const events = await getInningsEvents(match._id, 1);
  const state = computeInningsState(saved.rules, events, saved.team1.playerIds, saved.team2.playerIds);
  const csv = buildMatchScorecardCSV(saved, state, null);
  assert.match(csv, /"Hasan","Not Out","62","11","0","10","563.64"/);
  assert.doesNotMatch(csv, /undefined|NaN/);
  const careerCSV = buildPlayerStatsCSV({ name: 'Hasan' }, stats);
  assert.match(careerCSV, /"Runs","62"/);
  assert.match(careerCSV, /"62 \(11\)","0","10","563.64"/);
  await softDeleteLastEvent(match._id, 1);
  assert.equal((await getPlayerCareerStats('hasan')).batting.runs, 60);
  assert.equal(await db.events.count(), 12);
});

test('career stats use saved openers when old events have no recorded batter ID', async () => {
  await resetAllData();
  const match = await createMatch(fixture());
  await addEvent({ matchId: match._id, innings: 1, sequence: 1, type: 'delivery', runsOffBat: 4 });
  assert.equal((await getPlayerCareerStats('hasan')).batting.runs, 4);
  assert.equal((await getPlayerCareerStats('ahmed')).batting.runs, 0);
  assert.equal((await getPlayerCareerStats('umar')).bowling.runs, 4);
});

test('home summaries use the batting order and recorded scores without treating an unstarted chase as zero', async () => {
  await resetAllData();
  const data = fixture();
  data.battingFirstTeamKey = 'team2';
  data.openers = { innings1: { openingStrikerId: 'zain', openingNonStrikerId: 'umar', openingBowlerId: 'hasan' } };
  const match = await createMatch(data);
  await addEvent({ matchId: match._id, sequence: 1, type: 'delivery', runsOffBat: 6 });
  const cards = await getMatchScorecards(match);
  assert.equal(cards.firstTeam.name, 'Away');
  assert.equal(cards.first.runs, 6);
  assert.equal(cards.first.batsmanStats.get('zain').runs, 6);
  assert.equal(cards.second, null);
  assert.equal(cards.secondTeam.name, 'Home');
});

test('null legacy settings and string innings replay without breaking summaries or career stats', async () => {
  await resetAllData();
  const match = await createMatch({ ...fixture(), rules: null, openers: { innings1: null } });
  await addEvent({ matchId: match._id, innings: '1', sequence: 1, type: 'delivery', batsmanId: 'hasan', nonStrikerId: 'ahmed', bowlerId: 'umar', runsOffBat: 4 });
  await updateMatch(match._id, { status: 'completed' });
  assert.equal((await getMatchHistory())[0].first.runs, 4);
  assert.equal((await getPlayerCareerStats('hasan')).batting.runs, 4);
});

test('an invalid old match cannot hide a newly completed match or erase its career statistics', async () => {
  await resetAllData();
  const bad = await createMatch(fixture());
  await updateMatch(bad._id, { status: 'completed', team2: null });
  const good = await createMatch(fixture());
  await addEvent({ matchId: good._id, sequence: 1, type: 'delivery', batsmanId: 'hasan', runsOffBat: 6 });
  await updateMatch(good._id, { status: 'completed' });
  const history = await getMatchHistory();
  assert.match(history.find(card => card.match._id === bad._id).error, /roster/);
  assert.equal(history.find(card => card.match._id === good._id).first.runs, 6);
  const career = await getPlayerCareerStats('hasan');
  assert.equal(career.batting.runs, 6);
  assert.equal(career.totalMatches, 1);
  assert.equal(career.failedMatches[0].matchId, bad._id);
});

test('deleting a match removes its active and undone events and recalculates career totals', async () => {
  await resetAllData();
  const removed = await createMatch(fixture());
  const kept = await createMatch(fixture());
  await db.players.add({ _id: 'hasan', name: 'Hasan' });
  await addEvent({ matchId: removed._id, sequence: 1, type: 'delivery', batsmanId: 'hasan', runsOffBat: 6 });
  await addEvent({ matchId: removed._id, sequence: 2, type: 'delivery', isDeleted: 1, runsOffBat: 4 });
  await addEvent({ matchId: kept._id, sequence: 1, type: 'delivery', batsmanId: 'hasan', runsOffBat: 2 });
  await deleteMatch(removed._id);
  assert.equal(await getMatch(removed._id), undefined);
  assert.equal(await db.events.where('matchId').equals(removed._id).count(), 0);
  assert.equal((await getPlayerCareerStats('hasan')).batting.runs, 2);
  assert.equal(await db.players.count(), 1);
});

test('player deletion preserves historical identity and refuses removal from a live match', async () => {
  await resetAllData();
  await db.players.add({ _id: 'hasan', name: 'Hasan' });
  const data = fixture();
  data.team1.players = [];
  const match = await createMatch(data);
  await addEvent({ matchId: match._id, sequence: 1, type: 'delivery', batsmanId: 'hasan', runsOffBat: 6 });
  await assert.rejects(deletePlayer('hasan'), /live match/);
  assert.equal(await db.players.count(), 1);
  await updateMatch(match._id, { status: 'completed' });
  await deletePlayer('hasan');
  assert.equal(await db.players.count(), 0);
  const saved = await getMatch(match._id);
  assert.equal(saved.team1.players[0].name, 'Hasan');
  assert.equal((await getMatchScorecards(saved)).first.batsmanStats.get('hasan').runs, 6);
  assert.equal(await db.events.count(), 1);
});

