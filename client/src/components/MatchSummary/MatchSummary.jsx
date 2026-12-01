import React, { useState, useEffect } from 'react';
import { getMatchScorecards } from '../../db/operations.js';
import ScoreTotal from '../common/ScoreTotal.jsx';
import BackButton from '../common/BackButton.jsx';
import PDFExportButton from '../common/PDFExportButton.jsx';

export default function MatchSummary({ match, players, onBack, onNewMatch, showToast }) {
  const [inn1State, setInn1State] = useState(null);
  const [inn2State, setInn2State] = useState(null);
  const [activeTab, setActiveTab] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const getPlayerName = (id) => {
    const p = [...players, ...(match.team1?.players || []), ...(match.team2?.players || [])].find(x => x._id === id);
    return p ? p.name : `Player ${id?.slice(0, 4) || ''}`;
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const loadScorecards = async () => {
      if (!match) return;
      try {
        const { first, second } = await getMatchScorecards(match);
        if (cancelled) return;
        setInn1State(first);
        setInn2State(second);
      } catch (err) {
        console.error('Error loading scorecards:', err);
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadScorecards();
    return () => { cancelled = true; };
  }, [match]);

  if (error) return <div className="space-y-2 p-2"><BackButton onClick={onBack}>Back to Matches</BackButton><p role="alert" className="text-sm text-red-700">Score unavailable: {error}</p></div>;
  if (loading || !inn1State) {
    return (
      <div className="p-12 text-center text-xs text-slate-500 font-bold">Loading scorecard...</div>
    );
  }

  const team1BatsFirst = match.battingFirstTeamKey === 'team1';
  const inn1BattingTeam = team1BatsFirst ? match.team1.name : match.team2.name;
  const inn2BattingTeam = team1BatsFirst ? match.team2.name : match.team1.name;

  const currentState = activeTab === 1 ? inn1State : inn2State;
  const currentBattingTeam = activeTab === 1 ? inn1BattingTeam : inn2BattingTeam;

  return (
    <div className="max-w-md lg:max-w-4xl mx-auto p-1 sm:p-2 space-y-4 font-sans text-slate-900 pb-20">
      {/* Top Banner */}
      <div className="bg-white border-2 border-slate-300 rounded-lg p-2 sm:p-3 shadow-sm space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2">
<BackButton onClick={onBack}>Back to Matches</BackButton>
          <div className="flex flex-wrap items-center gap-2">
            <PDFExportButton report="match" data={{ match, inn1State, inn2State, players }} showToast={showToast} />

            <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              {match.status}
            </span>
          </div>
        </div>

        <div>
          <h2 className="break-words text-xl sm:text-2xl font-black text-slate-900">
            {match.team1.name} <span className="text-red-600 font-bold">vs</span> {match.team2.name}
          </h2>
          {match.result?.summary && (
            <p className="break-words text-sm font-black text-red-600 mt-1">
              {match.result.summary.replace(/[!]+$/, '')}
            </p>
          )}
        </div>

        <button type="button" onClick={onNewMatch} className="min-h-11 w-full rounded-md bg-red-600 px-4 py-3 text-sm font-black text-white hover:bg-red-700 active:bg-red-800">Start a New Match</button>
        <div className="grid grid-cols-2 gap-2 pt-3 border-t-2 border-slate-100">
          <ScoreTotal name={inn1BattingTeam} state={inn1State} innings="1st" />
          <ScoreTotal name={inn2BattingTeam} state={inn2State} innings="2nd" />
        </div>
      </div>

      {/* Innings Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setActiveTab(1)}
          className={`flex-1 py-2 px-3 rounded-md border-2 transition text-center ${
            activeTab === 1
              ? 'bg-red-600 text-white border-red-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
          }`}
        >
          <span className="block text-xs font-black truncate">1st Innings</span>
          <span className={`block text-[11px] font-semibold truncate ${activeTab === 1 ? 'text-red-100' : 'text-slate-500'}`}>
            {inn1BattingTeam}
          </span>
        </button>
        {inn2State && (
          <button
            onClick={() => setActiveTab(2)}
            className={`flex-1 py-2 px-3 rounded-md border-2 transition text-center ${
              activeTab === 2
                ? 'bg-red-600 text-white border-red-600 shadow-sm'
                : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
            }`}
          >
            <span className="block text-xs font-black truncate">2nd Innings</span>
            <span className={`block text-[11px] font-semibold truncate ${activeTab === 2 ? 'text-red-100' : 'text-slate-500'}`}>
              {inn2BattingTeam}
            </span>
          </button>
        )}
      </div>

      {/* Scorecard Table (Responsive & Spacious on Desktop) */}
      {currentState && (
        <div className="bg-white border-2 border-slate-300 rounded-lg p-2 sm:p-3 shadow-sm space-y-6">
          {/* Batting Section */}
          <div className="space-y-3">
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-800">
              Batting: {currentBattingTeam}
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-200 text-[10px] sm:text-xs font-bold text-slate-500 uppercase">
                    <th className="py-2 pr-2 font-bold">Batter</th>
                    <th className="py-2 px-1 text-right font-mono w-10 sm:w-12">R</th>
                    <th className="py-2 px-1 text-right font-mono w-10 sm:w-12">B</th>
                    <th className="py-2 px-1 text-right font-mono w-8 sm:w-10">4s</th>
                    <th className="py-2 pl-1 text-right font-mono w-8 sm:w-10">6s</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Array.from(currentState.batsmanStats.values()).map(b => {
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/60 transition">
                        <td className="py-2.5 pr-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900">{getPlayerName(b.id)}</span>

                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {b.isOut ? (b.dismissal?.description || 'out') : b.balls > 0 ? (b.isDeclared ? 'declared (not out)' : 'not out') : 'did not bat'}
                          </p>
                        </td>
                        <td className="py-2.5 px-1 text-right font-mono font-black text-slate-900">{b.runs}</td>
                        <td className="py-2.5 px-1 text-right font-mono text-slate-500">{b.balls}</td>
                        <td className="py-2.5 px-1 text-right font-mono text-slate-500">{b.fours}</td>
                        <td className="py-2.5 pl-1 text-right font-mono text-slate-500">{b.sixes}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Extras line */}
            <div className="pt-2 border-t-2 border-slate-100 flex justify-between text-xs sm:text-sm font-semibold text-slate-600">
              <span>Extras (wd {currentState.extras.wides}, nb {currentState.extras.noBalls})</span>
              <span className="font-mono font-black text-slate-900">{currentState.extras.total}</span>
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-xs sm:text-sm font-black text-slate-900">
              <span>Total Score</span>
              <span className="whitespace-nowrap font-mono">{currentState.runs}/{currentState.wickets} ({currentState.oversText} ov)</span>
            </div>
          </div>

          {/* Bowling Section */}
          <div className="pt-4 border-t-2 border-slate-100 space-y-3">
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-800">
              Bowling
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-200 text-[10px] sm:text-xs font-bold text-slate-400 uppercase">
                    <th className="py-2 pr-2 font-bold">Bowler</th>
                    <th className="py-2 px-1 text-right font-mono w-10 sm:w-12">O</th>
                    <th className="py-2 px-1 text-right font-mono w-8 sm:w-10">M</th>
                    <th className="py-2 px-1 text-right font-mono w-9 sm:w-11">R</th>
                    <th className="py-2 px-1 text-right font-mono w-8 sm:w-10">W</th>
                    <th className="py-2 pl-1 text-right font-mono w-12 sm:w-14">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Array.from(currentState.bowlerStats.values())
                    .filter(bw => bw.legalBalls > 0 || bw.runs > 0)
                    .map(bw => (
                      <tr key={bw.id} className="hover:bg-slate-50/60 transition">
                        <td className="py-2.5 pr-2 font-bold text-slate-900 truncate max-w-[120px] sm:max-w-none">
                          {getPlayerName(bw.id)}
                        </td>
                        <td className="py-2.5 px-1 text-right font-mono text-slate-500">{bw.oversText}</td>
                        <td className="py-2.5 px-1 text-right font-mono text-slate-500">{bw.maidens}</td>
                        <td className="py-2.5 px-1 text-right font-mono text-slate-500">{bw.runs}</td>
                        <td className="py-2.5 px-1 text-right font-mono font-black text-slate-900">{bw.wickets}</td>
                        <td className="py-2.5 pl-1 text-right font-mono text-slate-500">{bw.economy}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
