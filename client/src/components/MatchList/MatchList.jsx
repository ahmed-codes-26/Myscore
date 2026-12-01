import React, { useState, useEffect } from 'react';
import { getMatchHistory, deleteMatch } from '../../db/operations.js';
import DeleteButton from '../common/DeleteButton.jsx';
import ScoreTotal from '../common/ScoreTotal.jsx';

export default function MatchList({ onSelectMatch, onNewMatch, onMatchDeleted, showToast }) {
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
  const removeMatch = async match => {
    await deleteMatch(match._id);
    setMatches(current => current.filter(card => card.match._id !== match._id));
    onMatchDeleted?.(match._id);
    showToast('Match deleted. Player statistics will be recalculated.', 'success');
  };
  const deleteControl = match => <DeleteButton label="Delete match" confirmation={`Delete ${match.team1?.name || 'Team 1'} vs ${match.team2?.name || 'Team 2'} and all its ball records? This cannot be undone. Player career statistics will exclude this match.`} onDelete={() => removeMatch(match)} showToast={showToast} />;
  const live = matches.filter(({ match }) => ['innings1', 'innings2'].includes(match.status));
  const history = matches.filter(({ match }) => !['innings1', 'innings2'].includes(match.status));
  return <div className="mx-auto max-w-4xl space-y-3 p-0 sm:p-2">
    <h2 className="text-left text-lg font-black text-slate-900">Match summaries</h2>
    <button type="button" onClick={onNewMatch} className="min-h-11 w-full rounded-md bg-red-600 px-4 py-3 text-sm font-black text-white hover:bg-red-700 active:bg-red-800">Start a New Match</button>
    {live.map(({ match, error: scoreError }) => <section key={match._id} className="space-y-2 rounded-md border-2 border-red-200 bg-white p-2">
      <p className="text-xs font-black text-red-600">Match is live</p>
      <h3 className="break-words text-base font-black">{match.team1?.name || 'Team 1'} vs {match.team2?.name || 'Team 2'}</h3>
      <p className="text-sm text-slate-600">Do you want to continue?</p>
      {scoreError ? <p role="alert" className="text-sm text-red-700">Score unavailable: {scoreError}</p> : <button type="button" onClick={() => onSelectMatch(match)} className="min-h-11 rounded-md bg-red-600 px-4 py-2 text-sm font-black text-white hover:bg-red-700">Continue match</button>}
      {deleteControl(match)}
    </section>)}
    {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading matches...</p> : error ? <p role="alert" className="py-8 text-center text-sm text-red-700">Match history could not be loaded. Please reload to try again.</p> : history.length === 0 ? <p className="rounded-md border-2 border-slate-200 bg-white p-3 text-sm text-slate-600">No completed matches yet. Start a new match above.</p> : <div className="grid gap-4 md:grid-cols-2">
      {history.map(({ match, first, second, firstTeam, secondTeam, error: scoreError }) => <article key={match._id} className="min-w-0 space-y-3 rounded-md border-2 border-slate-200 bg-white p-2">
        <h4 className="break-words text-base font-black text-slate-900">{match.team1?.name || 'Team 1'} vs {match.team2?.name || 'Team 2'}</h4>
        <p className="break-words text-sm font-black text-red-600">{match.result?.summary?.replace(/[!]+$/, '') || match.status}</p>
        {scoreError ? <p role="alert" className="text-sm text-red-700">Score unavailable: {scoreError}</p> : <div className="grid grid-cols-2 gap-2"><ScoreTotal name={firstTeam.name} state={first} /><ScoreTotal name={secondTeam.name} state={second} /></div>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500">{new Date(match.createdAt).toLocaleDateString()}</span>
          {!scoreError && <button type="button" onClick={() => onSelectMatch(match)} className="min-h-11 rounded-md px-3 text-sm font-black text-red-600 hover:bg-red-50">View scorecard</button>}
          {deleteControl(match)}
        </div>
      </article>)}
    </div>}
  </div>;
}
