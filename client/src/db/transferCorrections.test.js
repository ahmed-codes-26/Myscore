import 'fake-indexeddb/auto';
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { db } from './db.js';
import { addEvent, createMatch, getInningsEvents, getMatch, resetAllData } from './operations.js';
import { exportBackup, importBackup, inspectBackup } from './backup.js';
import { correctDelivery, replayInnings } from './deliveryCorrections.js';
import { EXTRA_TYPES, WICKET_TYPES } from '../engine/constants.js';

const makeMatch = (name = 'Home', rules = {}) => createMatch({
  team1: { name, playerIds: ['a', 'b', 'c'] },
  team2: { name: 'Away', playerIds: ['d', 'e'] },
  rules: { playersPerSide: 3, oversPerInnings: 5, lastManBatsAlone: true, ...rules },
  battingFirstTeamKey: 'team1'
});
const ball = (match, id, sequence, options = {}) => addEvent({
  _id: id, matchId: match._id, innings: 1, sequence, type: 'delivery',
  batsmanId: 'a', nonStrikerId: 'b', bowlerId: 'd', runsOffBat: 0, ...options
});
const runs = runsOffBat => ({
  runsOffBat, extraType: EXTRA_TYPES.NONE, extraRuns: 0, wicket: null, nextBatsmanId: null
});

beforeEach(resetAllData);
after(() => db.delete());

test('editing an earlier ball keeps later delivery IDs, runs and recorded batters', async () => {
  const match = await makeMatch();
  await ball(match, 'one', 1, { runsOffBat: 1 });
  await ball(match, 'two', 2, { batsmanId: 'b', nonStrikerId: 'a', runsOffBat: 4 });
  const original = await getInningsEvents(match._id);
  const corrected = await correctDelivery(match._id, 1, original, 'one', runs(2));
  assert.equal(corrected[0].runsOffBat, 2);
  assert.deepEqual(corrected[1], original[1]);
  const state = replayInnings(match, 1, corrected, null);
  assert.equal(state.runs, 6);
  assert.equal(state.batsmanStats.get('a').runs, 2);
  assert.equal(state.batsmanStats.get('b').runs, 4);
  await assert.rejects(correctDelivery(match._id, 1, original, 'one', runs(3)), /innings changed/);
});

test('correcting to a no-ball updates free-hit metadata without re-entering later balls', async () => {
  const match = await makeMatch('Home', { noBall: { runs: 1, reBowled: true, freeHit: true } });
  await ball(match, 'one', 1);
  await ball(match, 'two', 2);
  const original = await getInningsEvents(match._id);
  const corrected = await correctDelivery(match._id, 1, original, 'one', {
    ...runs(2), extraType: EXTRA_TYPES.NO_BALL
  });
  assert.equal(corrected[1]._id, 'two');
  assert.equal(corrected[1].isFreeHit, true);
  const state = replayInnings(match, 1, corrected, null);
  assert.equal(state.runs, 3);
  assert.equal(state.legalBalls, 1);
});

test('a wicket correction that conflicts with later batting is rejected without changing the score', async () => {
  const match = await makeMatch();
  await ball(match, 'one', 1);
  await ball(match, 'two', 2);
  const original = await getInningsEvents(match._id);
  await assert.rejects(correctDelivery(match._id, 1, original, 'one', {
    ...runs(0),
    wicket: { type: WICKET_TYPES.BOWLED, playerOutId: 'a' },
    nextBatsmanId: 'c'
  }), /changes which batters/);
  assert.deepEqual(await getInningsEvents(match._id), original);

  const corrected = await correctDelivery(match._id, 1, original, 'two', {
    ...runs(0),
    wicket: { type: WICKET_TYPES.BOWLED, playerOutId: 'a' },
    nextBatsmanId: 'c'
  });
  assert.equal(replayInnings(match, 1, corrected, null).strikerId, 'c');
});

test('single-match export transfers its players and preserves matches already on the other phone', async () => {
  const first = await makeMatch('First phone');
  const other = await makeMatch('Other match');
  await db.players.bulkAdd([{ _id: 'a', name: 'Alex' }, { _id: 'unused', name: 'Unused' }]);
  await ball(first, 'first-ball', 1, { runsOffBat: 4 });
  await ball(other, 'other-ball', 1);
  const backup = JSON.parse(JSON.stringify(await exportBackup([first._id])));
  assert.deepEqual(backup.matches.map(match => match._id), [first._id]);
  assert.deepEqual(backup.players.map(player => player._id), ['a']);
  assert.deepEqual(backup.events.map(event => event._id), ['first-ball']);

  await db.transaction('rw', [db.matches, db.events, db.players], async () => {
    await db.matches.delete(first._id);
    await db.events.delete('first-ball');
    await db.players.clear();
  });
  assert.equal((await importBackup(backup)).added, 1);
  assert.equal((await inspectBackup(backup)).matches[0].status, 'same');
  assert.equal((await importBackup(backup)).added, 0);
  assert.equal((await getMatch(other._id)).team1.name, 'Other match');
  assert.equal((await getInningsEvents(first._id))[0].runsOffBat, 4);
});

test('different copies of one match are kept or replaced as a whole, with stale choices rejected', async () => {
  const match = await makeMatch();
  await ball(match, 'one', 1, { runsOffBat: 1 });
  const backup = await exportBackup();
  await ball(match, 'two', 2, { runsOffBat: 2 });
  const { matches: [conflict] } = await inspectBackup(backup);
  assert.equal(conflict.status, 'conflict');
  assert.equal(conflict.phone.deliveries, 2);
  assert.equal(conflict.file.deliveries, 1);
  assert.equal((await importBackup(backup)).kept, 1);
  assert.equal(await db.events.count(), 2);

  await ball(match, 'three', 3, { runsOffBat: 3 });
  await assert.rejects(importBackup(backup, new Map([[match._id, conflict.localVersion]])), /changed since the preview/);
  const { matches: [updated] } = await inspectBackup(backup);
  assert.equal((await importBackup(backup, new Map([[match._id, updated.localVersion]]))).replaced, 1);
  assert.deepEqual((await getInningsEvents(match._id)).map(event => event._id), ['one']);
});

test('a backup with a conflicting event ID cannot leave a partial import', async () => {
  const match = await makeMatch();
  await ball(match, 'same-event-id', 1);
  const backup = await exportBackup();
  backup.matches[0]._id = 'other-match-id';
  backup.events[0].matchId = 'other-match-id';
  backup.players.push({ _id: 'new-player', name: 'New' });

  await assert.rejects(importBackup(backup), /ConstraintError/);
  assert.equal(await getMatch('other-match-id'), undefined);
  assert.equal(await db.players.get('new-player'), undefined);
  assert.equal(await db.events.count(), 1);
});
