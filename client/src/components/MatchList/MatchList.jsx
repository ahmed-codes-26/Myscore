import React, { useState, useEffect, useRef } from 'react';
import { getMatchHistory, deleteMatch, getAllPlayers } from '../../db/operations.js';
import DeleteButton from '../common/DeleteButton.jsx';
import ScoreTotal from '../common/ScoreTotal.jsx';
import BackupDialog from './BackupDialog.jsx';

export default function MatchList({ onSelectMatch, onBackupImported, onReuseTeams, onNewMatch, onMatchDeleted, showToast }) {
  const reuseDialog = useRef(null);
  const [reuse, setReuse] = useState(null);
  const [reuseLoading, setReuseLoading] = useState(false);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const cards = await getMatchHistory();
        if (!cancelled) setMatches(cards);
      } catch (err) {
        console.error(err);
        if (!cancelled) { setError(true); showToast('Could not load match history', 'danger'); }
      } finally { if (!cancelled) setLoading(false); }
    };
    load();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (reuse) reuseDialog.current.showModal();
  }, [reuse]);

  const reviewTeams = async match => {
    setReuseLoading(true);
    try {
      const playersById = new Map((await getAllPlayers()).map(player => [player._id, player]));
      const availableTeam = (team, fallbackName) => {
        const ids = team?.playerIds ?? team?.players?.map(player => player._id) ?? [];
        const playerIds = ids.filter(id => playersById.has(id));
        return {
          name: team?.name || fallbackName,
          playerIds,
          players: playerIds.map(id => playersById.get(id)),
          missing: ids.length - playerIds.length
        };
      };
      setReuse({ ...match, team1: availableTeam(match.team1, 'Team 1'), team2: availableTeam(match.team2, 'Team 2') });
    } catch (error) {
      showToast('Could not load teams. Try again.', 'danger');
    } finally {
      setReuseLoading(false);
    }
  };

  const confirmTeams = editTeams => {
    reuseDialog.current.close();
    onReuseTeams(reuse, editTeams);
  };

  const removeMatch = async match => {
    await deleteMatch(match._id);
    setMatches(current => current.filter(card => card.match._id !== match._id));
    onMatchDeleted?.(match._id);
    showToast('Match deleted. Player statistics will be recalculated.', 'success');
  };
  const deleteControl = match => <DeleteButton label="Delete match" confirmation={`Delete ${match.team1?.name || 'Team 1'} vs ${match.team2?.name || 'Team 2'} and all its ball records? This cannot be undone. Player career statistics will exclude this match.`} onDelete={() => removeMatch(match)} showToast={showToast} />;
  const live = matches.filter(({ match }) => ['innings1', 'innings2'].includes(match.status));
  const history = matches.filter(({ match }) => !['innings1', 'innings2'].includes(match.status));
  return <div className="mx-auto md:max-w-4xl">
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2">
      <h2 className="text-xl font-black tracking-tight text-slate-900">Matches</h2>
      <div className="flex flex-wrap gap-2">
        <BackupDialog matches={matches} onImported={onBackupImported} showToast={showToast} />
        <button type="button" onClick={onNewMatch} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent-600 px-3 text-sm font-bold text-white hover:bg-accent-700 active:bg-accent-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600">
          <span aria-hidden="true" className="text-lg leading-none">+</span>
          New match
        </button>
      </div>
    </div>
    <div className="space-y-3">
      {live.map(({ match, error: scoreError }) => <section key={match._id} className="space-y-2 border-y border-slate-700 bg-white px-3 py-3">
        <p className="text-xs font-black text-accent-600">Match is live</p>
        <h3 className="break-words text-base font-black">{match.team1?.name || 'Team 1'} vs {match.team2?.name || 'Team 2'}</h3>
        <p className="text-sm text-slate-600">Do you want to continue?</p>
        <div className="flex flex-wrap items-center gap-3">
          {scoreError ? <p role="alert" className="text-sm text-red-700">Score unavailable: {scoreError}</p> : <button type="button" onClick={() => onSelectMatch(match)} className="min-h-11 rounded-md bg-accent-600 px-4 py-2 text-sm font-black text-white hover:bg-accent-700">Continue match</button>}
          {deleteControl(match)}
        </div>
      </section>)}
      {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading matches...</p> : error ? <p role="alert" className="py-8 text-center text-sm text-red-700">Match history could not be loaded. Please reload to try again.</p> : history.length === 0 ? <p className="border-y border-slate-700 bg-white px-3 py-3 text-sm text-slate-600">No completed matches yet. Start a new match above.</p> : <div className="grid gap-4 md:grid-cols-2">
        {history.map(({ match, first, second, firstTeam, secondTeam, error: scoreError }) => <article key={match._id} className="min-w-0 space-y-3 border-y border-slate-700 bg-white px-3 py-3">
          <h4 className="break-words text-base font-black text-slate-900">{match.team1?.name || 'Team 1'} vs {match.team2?.name || 'Team 2'}</h4>
          <p className="break-words text-sm font-black text-accent-600">{match.result?.summary?.replace(/[!]+$/, '') || match.status}</p>
          {scoreError ? <p role="alert" className="text-sm text-red-700">Score unavailable: {scoreError}</p> : <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-lg bg-slate-50"><ScoreTotal name={firstTeam.name} state={first} /><ScoreTotal name={secondTeam.name} state={second} /></div>}
          <button type="button" disabled={reuseLoading} onClick={() => reviewTeams(match)} className="min-h-11 w-full rounded-md border border-slate-300 px-3 text-sm font-black text-slate-900 active:bg-slate-100 disabled:opacity-50">Reuse teams</button>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!scoreError && <button type="button" onClick={() => onSelectMatch(match)} className="min-h-11 rounded-md px-3 text-sm font-black text-accent-600 hover:bg-accent-50">View scorecard</button>}
            {deleteControl(match)}
          </div>
        </article>)}
      </div>}
    </div>
    <dialog ref={reuseDialog} onClose={() => setReuse(null)} aria-labelledby="reuse-title"
      className="dialog-enter fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none rounded-t-xl bg-white p-0 text-slate-900 backdrop:bg-slate-900/60 sm:inset-0 sm:m-auto sm:max-w-md sm:rounded-xl">
      {reuse && <>
        <div className="space-y-3 px-4 pb-3 pt-4">
          <h2 id="reuse-title" className="text-lg font-black">Reuse these teams?</h2>
          {[reuse.team1, reuse.team2].map((team, index) => <section key={index} className="rounded-md bg-slate-50 p-3">
            <h3 className="break-words text-sm font-black">{team.name} · {team.playerIds.length}</h3>
            <p className="mt-1 break-words text-sm text-slate-700">{team.players.map(player => player.name).join(', ') || 'No available players'}</p>
            {team.missing > 0 && <p className="mt-1 text-sm text-slate-600">{team.missing} removed from the player pool</p>}
          </section>)}
          {(!reuse.team1.playerIds.length || !reuse.team2.playerIds.length) && <p className="text-sm text-slate-700">Add at least one player to each team to continue.</p>}
        </div>
        <div className="sticky bottom-0 grid grid-cols-2 gap-2 border-t border-slate-700 bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <button type="button" onClick={() => confirmTeams(true)} className="min-h-12 rounded-md border border-slate-300 px-2 text-sm font-bold active:bg-slate-100">Change teams</button>
          <button type="button" autoFocus disabled={!reuse.team1.playerIds.length || !reuse.team2.playerIds.length} onClick={() => confirmTeams(false)} className="min-h-12 rounded-md bg-accent-600 px-2 text-sm font-black text-white active:bg-accent-700 disabled:opacity-50">Keep teams</button>
          <button type="button" onClick={() => reuseDialog.current.close()} className="col-span-2 min-h-11 rounded-md text-sm font-bold text-slate-600">Cancel</button>
        </div>
      </>}
    </dialog>
  </div>;
}
