import { db } from './db.js';
import { EVENT_TYPES } from '../engine/constants.js';
import { rosterIds } from './operations.js';
import { replayInnings } from './deliveryCorrections.js';

const FORMAT = 'myscore-backup';
const VERSION = 1;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isId = value => typeof value === 'string' && value.trim().length > 0;
const byId = records => new Map(records.map(record => [record._id, record]));

const compareEvents = (a, b) => a.matchId.localeCompare(b.matchId)
  || Number(a.innings ?? 1) - Number(b.innings ?? 1)
  || a.sequence - b.sequence
  || a._id.localeCompare(b._id);

function groupEvents(events) {
  const groups = new Map();
  for (const event of events) {
    if (!groups.has(event.matchId)) groups.set(event.matchId, []);
    groups.get(event.matchId).push(event);
  }
  return groups;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
}

function matchVersion(match, events) {
  const sorted = [...events].sort((a, b) => a._id.localeCompare(b._id));
  return JSON.stringify(canonical([match, sorted]));
}

function validateBackup(backup) {
  if (backup?.format !== FORMAT || backup.version !== VERSION) {
    throw new Error('Choose a MyScore backup file in a supported format.');
  }

  for (const key of ['players', 'matches', 'events']) {
    const records = backup[key];
    if (!Array.isArray(records) || records.some(record => !isRecord(record) || !isId(record._id))
      || byId(records).size !== records.length) {
      throw new Error(`The backup contains invalid or duplicate ${key}.`);
    }
  }

  if (backup.players.some(player => !isId(player.name))) {
    throw new Error('The backup contains a player without a name.');
  }

  const validTeam = team => isRecord(team) && isId(team.name)
    && (team.playerIds === undefined || Array.isArray(team.playerIds))
    && (team.players === undefined || (Array.isArray(team.players) && team.players.every(
      player => isRecord(player) && isId(player._id) && isId(player.name)
    )))
    && Array.isArray(rosterIds(team)) && rosterIds(team).length > 0
    && rosterIds(team).every(isId) && new Set(rosterIds(team)).size === rosterIds(team).length;
  if (backup.matches.some(match => !validTeam(match.team1) || !validTeam(match.team2)
    || rosterIds(match.team1).some(id => rosterIds(match.team2).includes(id))
    || !isId(match.status) || (match.rules !== undefined && !isRecord(match.rules)))) {
    throw new Error('The backup contains a match with invalid teams or rules.');
  }

  const matches = byId(backup.matches);
  const activeSequences = new Set();
  const activeEvents = [];
  for (const event of backup.events) {
    const innings = Number(event.innings ?? 1);
    if (!matches.has(event.matchId) || ![1, 2].includes(innings)
      || !Number.isSafeInteger(event.sequence) || event.sequence < 1
      || (event.type && !Object.values(EVENT_TYPES).includes(event.type))
      || (event.wicket != null && !isRecord(event.wicket))) {
      throw new Error('The backup contains an invalid ball or a ball without its match.');
    }
    if (event.isDeleted === 1 || event.isDeleted === true) continue;
    const key = JSON.stringify([event.matchId, innings, event.sequence]);
    if (activeSequences.has(key)) throw new Error('The backup contains overlapping ball records.');
    activeSequences.add(key);
    activeEvents.push(event);
  }

  const eventsByMatch = groupEvents(activeEvents.sort(compareEvents));
  for (const match of backup.matches) {
    const events = eventsByMatch.get(match._id) || [];
    try {
      const first = replayInnings(match, 1, events.filter(event => Number(event.innings ?? 1) === 1), null);
      replayInnings(match, 2, events.filter(event => Number(event.innings ?? 1) === 2), first.runs + 1);
    } catch (error) {
      throw new Error(`Could not read ${match.team1.name} vs ${match.team2.name}: ${error.message}`);
    }
  }
}

export async function exportBackup(matchIds = null) {
  return db.transaction('r', [db.players, db.matches, db.events], async () => {
    const ids = matchIds ? [...new Set(matchIds)] : null;
    const matches = ids ? await db.matches.bulkGet(ids) : await db.matches.toArray();
    if (ids && (!ids.length || matches.some(match => !match))) {
      throw new Error('Choose matches that are still saved on this phone.');
    }

    const playerIds = new Set(matches.flatMap(match => [...rosterIds(match.team1), ...rosterIds(match.team2)]));
    const players = ids ? (await db.players.bulkGet([...playerIds])).filter(Boolean) : await db.players.toArray();
    const events = ids ? await db.events.where('matchId').anyOf(ids).toArray() : await db.events.toArray();
    return { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), players, matches, events: events.sort(compareEvents) };
  });
}

async function buildImportPlan(backup) {
  const [localPlayers, localMatches, localEvents] = await Promise.all([
    db.players.bulkGet(backup.players.map(player => player._id)),
    db.matches.bulkGet(backup.matches.map(match => match._id)),
    db.events.where('matchId').anyOf(backup.matches.map(match => match._id)).toArray()
  ]);
  const fileEvents = groupEvents(backup.events);
  const deviceEvents = groupEvents(localEvents);
  const matches = backup.matches.map((match, index) => {
    const deviceMatch = localMatches[index];
    if (!deviceMatch) return { match, status: 'new' };
    const localVersion = matchVersion(deviceMatch, deviceEvents.get(match._id) || []);
    if (localVersion === matchVersion(match, fileEvents.get(match._id) || [])) {
      return { match, status: 'same' };
    }
    const details = (record, events) => ({
      status: record.status,
      deliveries: events.filter(event => (!event.type || event.type === EVENT_TYPES.DELIVERY) && event.isDeleted !== 1 && event.isDeleted !== true).length,
      updatedAt: events.reduce((latest, event) => {
        const date = event.updatedAt || event.timestamp;
        return date && date > latest ? date : latest;
      }, record.updatedAt || record.createdAt || '')
    });
    return {
      match, status: 'conflict', localVersion,
      phone: details(deviceMatch, deviceEvents.get(match._id) || []),
      file: details(match, fileEvents.get(match._id) || [])
    };
  });
  return { newPlayers: backup.players.filter((_, index) => !localPlayers[index]), matches };
}

export async function inspectBackup(backup) {
  validateBackup(backup);
  return db.transaction('r', [db.players, db.matches, db.events], () => buildImportPlan(backup));
}

export async function importBackup(backup, replacements = new Map()) {
  validateBackup(backup);
  return db.transaction('rw', [db.players, db.matches, db.events], async () => {
    const plan = await buildImportPlan(backup);
    const fileEvents = groupEvents(backup.events);
    for (const [id, expectedVersion] of replacements) {
      const conflict = plan.matches.find(item => item.match._id === id);
      if (conflict?.status !== 'conflict' || conflict.localVersion !== expectedVersion) {
        throw new Error('A match changed since the preview. Open the file again before importing.');
      }
    }

    let added = 0;
    let replaced = 0;
    let kept = 0;
    await db.players.bulkAdd(plan.newPlayers);
    for (const { match, status } of plan.matches) {
      if (status === 'new') {
        await db.matches.add(match);
        added += 1;
      } else if (replacements.has(match._id)) {
        await db.events.where('matchId').equals(match._id).delete();
        await db.matches.put(match);
        replaced += 1;
      } else {
        if (status === 'conflict') kept += 1;
        continue;
      }
      await db.events.bulkAdd(fileEvents.get(match._id) || []);
    }
    return { added, replaced, kept, playersAdded: plan.newPlayers.length };
  });
}
