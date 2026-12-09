import { db } from './db.js';
import { getInningsEvents, rosterIds } from './operations.js';
import { computeInningsState } from '../engine/engine.js';
import { EVENT_TYPES, EXTRA_TYPES, INNINGS_STATUS, WICKET_TYPES } from '../engine/constants.js';

export const isDelivery = event => !event.type || event.type === EVENT_TYPES.DELIVERY;

export function replayInnings(match, innings, events, target, validateFromSequence) {
  const team1Bats = (match.battingFirstTeamKey !== 'team2') === (innings === 1);
  const batting = team1Bats ? match.team1 : match.team2;
  const bowling = team1Bats ? match.team2 : match.team1;
  const battingIds = rosterIds(batting);
  const bowlingIds = rosterIds(bowling);
  return computeInningsState(
    { ...match.rules, playersPerSide: match.rules?.playersPerSide || battingIds.length },
    events, battingIds, bowlingIds,
    { ...match.openers?.[`innings${innings}`], target, validateFromSequence }
  );
}

export function getDeliveryContext(match, innings, events, eventId, target) {
  const index = events.findIndex(event => event._id === eventId && isDelivery(event));
  if (index < 0) throw new Error('That delivery is no longer available.');
  const delivery = events[index];
  const before = replayInnings(match, innings, events.slice(0, index), target);
  const strikerId = delivery.batsmanId || delivery.strikerId || before.strikerId;
  const nonStrikerId = before.isLastManMode ? null : (delivery.nonStrikerId || before.nonStrikerId);
  const available = [...before.batsmanStats.values()]
    .filter(player => !player.isOut && player.id !== strikerId && player.id !== nonStrikerId)
    .map(player => player.id);
  return { delivery, before, strikerId, nonStrikerId, available };
}

function correctEvents(match, innings, events, eventId, change, target) {
  const { delivery, before, strikerId, nonStrikerId } = getDeliveryContext(match, innings, events, eventId, target);
  const { runsOffBat, extraType, extraRuns, wicket, nextBatsmanId } = change;
  const validRuns = value => Number.isSafeInteger(value) && value >= 0;
  if (!validRuns(runsOffBat) || !validRuns(extraRuns) || !Object.values(EXTRA_TYPES).includes(extraType)
    || (extraType === EXTRA_TYPES.WIDE && runsOffBat > 0)
    || (extraType === EXTRA_TYPES.NONE && extraRuns > 0)) {
    throw new Error('Enter whole, non-negative runs for the selected delivery type.');
  }
  if (wicket && (!Object.values(WICKET_TYPES).includes(wicket.type)
    || ![strikerId, nonStrikerId].filter(Boolean).includes(wicket.playerOutId))) {
    throw new Error('Choose a valid dismissal and batter.');
  }

  const corrected = {
    ...delivery,
    runsOffBat, extraType, extraRuns, wicket,
    nextBatsmanId: wicket && before.needsReplacementOnWicket ? nextBatsmanId : null,
    isFreeHit: before.isFreeHitNext
  };
  const nextEvents = events.map(event => event._id === eventId ? corrected : event);
  const replayed = replayInnings(match, innings, nextEvents, target, delivery.sequence);
  return { corrected, freeHits: replayed.deliveryFreeHits };
}

export async function correctDelivery(matchId, innings, expectedEvents, eventId, change) {
  return db.transaction('rw', [db.matches, db.events], async () => {
    const [match, events] = await Promise.all([db.matches.get(matchId), getInningsEvents(matchId, innings)]);
    if (match?.status !== `innings${innings}` || JSON.stringify(events) !== JSON.stringify(expectedEvents)) {
      throw new Error('The innings changed while you were editing. Reload this match before trying again.');
    }

    const target = innings === 2
      ? replayInnings(match, 1, await getInningsEvents(matchId, 1), null).runs + 1
      : null;
    if (replayInnings(match, innings, events, target).inningsStatus !== INNINGS_STATUS.LIVE && innings === 2) {
      throw new Error('This match has finished.');
    }

    const { corrected, freeHits } = correctEvents(match, innings, events, eventId, change, target);
    const now = new Date().toISOString();
    const updates = events.flatMap(event => {
      if (!freeHits.has(event._id)) return [];
      const isFreeHit = freeHits.get(event._id);
      if (event._id === eventId) return [{ ...corrected, isFreeHit, updatedAt: now }];
      return Boolean(event.isFreeHit) === isFreeHit ? [] : [{ ...event, isFreeHit, updatedAt: now }];
    });
    await db.events.bulkPut(updates);
    await db.matches.update(matchId, { updatedAt: now });
    return getInningsEvents(matchId, innings);
  });
}
