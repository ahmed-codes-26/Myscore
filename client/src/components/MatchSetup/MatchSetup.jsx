import React, { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import {
  getAllPlayers,
  quickAddGuest,
  createMatch
} from '../../db/operations.js';
import { DEFAULT_RULES } from '../../engine/constants.js';
import BackButton from '../common/BackButton.jsx';
import CustomSelect from '../common/CustomSelect.jsx';

export default function MatchSetup({ reusedSetup, onMatchStarted, onPlayerAdded, showToast }) {
  const source = reusedSetup?.match;
  const canMovePlayers = Boolean(reusedSetup?.editTeams);
  const steps = canMovePlayers ? [3, 4, 2, 5] : source ? [2, 5] : [1, 2, 3, 4, 5];
  const [currentStep, setCurrentStep] = useState(steps[0]);
  const stepIndex = steps.indexOf(currentStep);
  const [players, setPlayers] = useState([]);
  const [team1Name, setTeam1Name] = useState(source?.team1.name || 'Team 1');
  const [team2Name, setTeam2Name] = useState(source?.team2.name || 'Team 2');
  const [oversPerInnings, setOversPerInnings] = useState(source?.rules?.oversPerInnings || 5);

  // Selected player IDs (teams formed directly by selection)
  const [team1PlayerIds, setTeam1PlayerIds] = useState(source?.team1.playerIds || []);
  const [team2PlayerIds, setTeam2PlayerIds] = useState(source?.team2.playerIds || []);
  const [battingFirstTeamKey, setBattingFirstTeamKey] = useState(source?.battingFirstTeamKey === 'team2' ? 'team2' : 'team1');

  // Hardcoded default rules: 1 run wide, 1 run no-ball, both re-bowled, last man bats alone
  const defaultRules = {
    ...DEFAULT_RULES,
    wide: { runs: 1, reBowled: true },
    noBall: { runs: 1, reBowled: true },
    lastManBatsAlone: true
  };

  // Quick guest input per team
  const [quickGuestName, setQuickGuestName] = useState('');

  // Openers State
  const [openingStrikerId, setOpeningStrikerId] = useState('');
  const [openingNonStrikerId, setOpeningNonStrikerId] = useState('');
  const [openingBowlerId, setOpeningBowlerId] = useState('');

  const stepContentRef = useRef(null);

  const loadPlayers = async () => {
    const list = await getAllPlayers();
    setPlayers(list);
  };

  useEffect(() => {
    loadPlayers();
  }, []);

  // GSAP animation on step change
  useEffect(() => {
    if (!stepContentRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const stepMotion = gsap.fromTo(
      stepContentRef.current,
      { opacity: 0.6, y: 3 },
      { opacity: 1, y: 0, duration: 0.16, ease: 'power2.out', clearProps: 'opacity,transform' }
    );
    return () => stepMotion.revert();
  }, [currentStep]);

  const handleTogglePlayerSelection = (teamKey, playerId) => {
    if (teamKey === 'team1') {
      if (canMovePlayers) setTeam2PlayerIds(ids => ids.filter(id => id !== playerId));
      if (team1PlayerIds.includes(playerId)) {
        setTeam1PlayerIds(team1PlayerIds.filter(id => id !== playerId));
      } else {
        setTeam1PlayerIds([...team1PlayerIds, playerId]);
      }
    } else {
      if (canMovePlayers) setTeam1PlayerIds(ids => ids.filter(id => id !== playerId));
      if (team2PlayerIds.includes(playerId)) {
        setTeam2PlayerIds(team2PlayerIds.filter(id => id !== playerId));
      } else {
        setTeam2PlayerIds([...team2PlayerIds, playerId]);
      }
    }
  };

  const handleQuickAddGuest = async (teamKey) => {
    const trimmed = quickGuestName.trim();
    if (!trimmed) return;

    try {
      const guest = await quickAddGuest(trimmed);
      await loadPlayers();
      onPlayerAdded?.(guest);
      setQuickGuestName('');
      if (teamKey === 'team1') {
        setTeam1PlayerIds(prev => [...prev, guest._id]);
      } else {
        setTeam2PlayerIds(prev => [...prev, guest._id]);
      }
      showToast(`Added guest ${trimmed}`, 'success');
    } catch (err) {
      showToast(err.message, 'danger');
    }
  };

  const getPlayerName = (id) => {
    const p = players.find(x => x._id === id);
    return p ? p.name : 'Player';
  };

  const battingPlayerIds = battingFirstTeamKey === 'team1' ? team1PlayerIds : team2PlayerIds;
  const bowlingPlayerIds = battingFirstTeamKey === 'team1' ? team2PlayerIds : team1PlayerIds;
  const battingTeamName = battingFirstTeamKey === 'team1' ? team1Name : team2Name;
  const bowlingTeamName = battingFirstTeamKey === 'team1' ? team2Name : team1Name;

  // Step progression & validation
  const validateStep = (step) => {
    if (step === 1) {
      if (!team1Name.trim() || !team2Name.trim()) {
        showToast('Please enter both team names', 'warning');
        return false;
      }
      if (team1Name.trim().toLowerCase() === team2Name.trim().toLowerCase()) {
        showToast('Team names must be different', 'warning');
        return false;
      }
      return true;
    }
    if (step === 2) {
      if (!oversPerInnings || oversPerInnings < 1) {
        showToast('Overs must be at least 1', 'warning');
        return false;
      }
      return true;
    }
    if (step === 3) {
      if (team1PlayerIds.length === 0) {
        showToast(`Select at least 1 player for ${team1Name}`, 'warning');
        return false;
      }
      return true;
    }
    if (step === 4) {
      if (team2PlayerIds.length === 0) {
        showToast(`Select at least 1 player for ${team2Name}`, 'warning');
        return false;
      }
      if (canMovePlayers && !team1PlayerIds.length) {
        showToast(`Select at least 1 player for ${team1Name}`, 'warning');
        return false;
      }
      return true;
    }
    return true;
  };

  const handleNextStep = () => {
    if (!validateStep(currentStep)) return;
    const nextStep = steps[stepIndex + 1];
    if (nextStep === 5) {
      const striker = battingPlayerIds.includes(openingStrikerId) ? openingStrikerId : battingPlayerIds[0] || '';
      const nonStrikers = battingPlayerIds.filter(id => id !== striker);
      setOpeningStrikerId(striker);
      setOpeningNonStrikerId(nonStrikers.includes(openingNonStrikerId) ? openingNonStrikerId : nonStrikers[0] || '');
      if (!bowlingPlayerIds.includes(openingBowlerId)) {
        setOpeningBowlerId(bowlingPlayerIds[0] || '');
      }
    }
    setCurrentStep(nextStep);
  };

  const handlePrevStep = () => setCurrentStep(steps[stepIndex - 1]);

  const handleConfirmOpenersAndStart = async () => {
    const isSoloBatting = battingPlayerIds.length === 1;

    if (!battingPlayerIds.includes(openingStrikerId)) {
      showToast('Select opening striker', 'warning');
      return;
    }
    if (!isSoloBatting && !battingPlayerIds.includes(openingNonStrikerId)) {
      showToast('Select opening non-striker', 'warning');
      return;
    }
    if (!isSoloBatting && openingStrikerId === openingNonStrikerId) {
      showToast('Striker and non-striker must be different', 'warning');
      return;
    }
    if (!bowlingPlayerIds.includes(openingBowlerId)) {
      showToast('Select opening bowler', 'warning');
      return;
    }

    const calculatedPlayersPerSide = Math.max(team1PlayerIds.length, team2PlayerIds.length, 1);

    try {
      const matchDoc = {
        team1: {
          name: team1Name.trim(),
          playerIds: team1PlayerIds,
          players: team1PlayerIds.map(id => {
            const p = players.find(x => x._id === id);
            return { _id: id, name: p ? p.name : 'Player', isGuest: p?.isGuest || 0 };
          })
        },
        team2: {
          name: team2Name.trim(),
          playerIds: team2PlayerIds,
          players: team2PlayerIds.map(id => {
            const p = players.find(x => x._id === id);
            return { _id: id, name: p ? p.name : 'Player', isGuest: p?.isGuest || 0 };
          })
        },
        rules: {
          ...defaultRules,
          playersPerSide: calculatedPlayersPerSide,
          oversPerInnings: Number(oversPerInnings)
        },
        battingFirstTeamKey,
        openers: {
          innings1: {
            openingStrikerId,
            openingNonStrikerId: !isSoloBatting ? openingNonStrikerId : null,
            openingBowlerId
          }
        }
      };

      const match = await createMatch(matchDoc);

      onMatchStarted(match);
    } catch (err) {
      showToast(err.message, 'danger');
    }
  };

  return (
    <div className="md:max-w-md lg:max-w-4xl mx-auto pt-1 space-y-3 font-sans text-slate-900 pb-20">
      <div className="px-3 pb-1">
        <p className="flex min-h-11 items-center text-sm font-semibold text-slate-700">
          Step {stepIndex + 1} of {steps.length}
        </p>
        <div role="progressbar" aria-label="Match setup progress" aria-valuemin={0}
          aria-valuemax={steps.length} aria-valuenow={stepIndex + 1}
          className="h-1 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-accent-600 motion-safe:transition-[width] motion-safe:duration-200"
            style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }} />
        </div>
      </div>

      {/* Main Step Card */}
      <div className="border-y border-slate-700 bg-white px-3 py-3 space-y-5">
        <div ref={stepContentRef} className="space-y-5 min-h-[300px] flex flex-col justify-between">
          <div>
            {/* STEP 1: TEAM NAMES */}
            {currentStep === 1 && (
              <div className="space-y-4">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Enter Team Names</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 pt-1">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Team 1 Name</label>
                    <input
                      type="text"
                      value={team1Name}
                      onChange={(e) => setTeam1Name(e.target.value)}
                      placeholder="e.g. Gladiators"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-3 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-accent-500 transition"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Team 2 Name</label>
                    <input
                      type="text"
                      value={team2Name}
                      onChange={(e) => setTeam2Name(e.target.value)}
                      placeholder="e.g. Warriors"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-3 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-accent-500 transition"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: OVERS & TOSS */}
            {currentStep === 2 && (
              <div className="space-y-5">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Overs & Toss</h2>

                {/* Overs Slider & Stepper */}
                <div className="bg-slate-50 border border-slate-700 rounded-2xl p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-slate-700">Overs per Innings</label>
                    <span className="text-sm font-black font-mono text-accent-600 bg-accent-100 px-3 py-0.5 rounded-md border border-accent-200">
                      {oversPerInnings} {oversPerInnings === 1 ? 'Over' : 'Overs'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setOversPerInnings(prev => Math.max(1, prev - 1))}
                      className="w-10 h-10 rounded-md bg-white hover:bg-slate-100 active:opacity-90 text-slate-800 font-black text-lg flex items-center justify-center transition border border-slate-300 shrink-0"
                    >
                      −
                    </button>
                    <input
                      type="range"
                      min="1"
                      max="20"
                      step="1"
                      value={oversPerInnings}
                      onChange={(e) => setOversPerInnings(Number(e.target.value))}
                      className="flex-1 h-2 bg-slate-200 rounded-md appearance-none cursor-pointer accent-accent-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-600 focus-visible:ring-offset-2"
                    />
                    <button
                      type="button"
                      onClick={() => setOversPerInnings(prev => Math.min(20, prev + 1))}
                      className="w-10 h-10 rounded-md bg-white hover:bg-slate-100 active:opacity-90 text-slate-800 font-black text-lg flex items-center justify-center transition border border-slate-300 shrink-0"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Toss / Batting First */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700">Who Bats First?</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setBattingFirstTeamKey('team1')}
                      className={`py-3 px-3 text-xs sm:text-sm font-bold rounded-md border-2 text-center transition truncate ${
                        battingFirstTeamKey === 'team1'
                          ? 'bg-accent-600 text-white border-accent-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {team1Name}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBattingFirstTeamKey('team2')}
                      className={`py-3 px-3 text-xs sm:text-sm font-bold rounded-md border-2 text-center transition truncate ${
                        battingFirstTeamKey === 'team2'
                          ? 'bg-accent-600 text-white border-accent-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {team2Name}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: TEAM 1 SQUAD */}
            {currentStep === 3 && (
              <div className="space-y-4">
                <div className="flex justify-between items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Select {team1Name} Squad
                  </h2>
                  <span className="text-xs font-black px-3 py-1 rounded-md bg-accent-100 text-accent-700 shrink-0">
                    {team1PlayerIds.length} Selected
                  </span>
                </div>

                {/* Quick Add Guest for Team 1 (Zero overflow) */}
                <div className="bg-slate-50 border border-slate-700 rounded-2xl p-2.5 sm:p-3 flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Guest name..."
                    value={quickGuestName}
                    onChange={(e) => setQuickGuestName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickAddGuest('team1');
                      }
                    }}
                    className="min-w-0 flex-1 bg-white border border-slate-300 rounded-2xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-accent-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleQuickAddGuest('team1')}
                    className="shrink-0 whitespace-nowrap px-3.5 sm:px-4 py-2 bg-accent-600 hover:bg-accent-700 active:opacity-90 text-white text-xs font-bold rounded-md transition"
                  >
                    Add Guest
                  </button>
                </div>

                {/* Player List for Team 1 */}
                <div className="-mx-3 border-y border-slate-700 py-2 max-h-80 overflow-y-auto no-scrollbar space-y-1.5">
                  {players.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-8">No players in pool yet.</p>
                  ) : (
                    players.map(p => {
                      const isSelected = team1PlayerIds.includes(p._id);
                      const isTakenOther = team2PlayerIds.includes(p._id);
                      return (
                        <button
                          type="button"
                          key={p._id}
                          disabled={isTakenOther && !canMovePlayers}
                          aria-pressed={isSelected}
                          onClick={() => handleTogglePlayerSelection('team1', p._id)}
                          className={`w-full text-left px-3 py-3 text-xs sm:text-sm min-h-[48px] font-bold gap-2 flex justify-between items-center transition border-y ${
                            isSelected
                              ? 'bg-accent-50 text-accent-700 border-accent-500'
                              : isTakenOther && !canMovePlayers
                              ? 'opacity-30 cursor-not-allowed text-slate-400 border-transparent bg-slate-100'
                              : 'text-slate-800 bg-white border-slate-300 hover:border-slate-400'
                          }`}
                        >
                          <span className="truncate">{p.name} {p.isGuest ? '(Guest)' : ''}</span>
                          {isTakenOther && canMovePlayers ? <span className="shrink-0 text-xs text-accent-700">Move here</span> : (
                            <svg
                              aria-hidden="true" className={`w-5 h-5 text-accent-600 shrink-0 ${isSelected ? "opacity-100" : "opacity-0"}`}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3.5"
                              strokeLinecap="square"
                              strokeLinejoin="miter"
                            >
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* STEP 4: TEAM 2 SQUAD */}
            {currentStep === 4 && (
              <div className="space-y-4">
                <div className="flex justify-between items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Select {team2Name} Squad
                  </h2>
                  <span className="text-xs font-black px-3 py-1 rounded-md bg-accent-100 text-accent-700 shrink-0">
                    {team2PlayerIds.length} Selected
                  </span>
                </div>

                {/* Quick Add Guest for Team 2 (Zero overflow) */}
                <div className="bg-slate-50 border border-slate-700 rounded-2xl p-2.5 sm:p-3 flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Guest name..."
                    value={quickGuestName}
                    onChange={(e) => setQuickGuestName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickAddGuest('team2');
                      }
                    }}
                    className="min-w-0 flex-1 bg-white border border-slate-300 rounded-2xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-accent-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleQuickAddGuest('team2')}
                    className="shrink-0 whitespace-nowrap px-3.5 sm:px-4 py-2 bg-accent-600 hover:bg-accent-700 active:opacity-90 text-white text-xs font-bold rounded-md transition"
                  >
                    Add Guest
                  </button>
                </div>

                {/* Player List for Team 2 */}
                <div className="-mx-3 border-y border-slate-700 py-2 max-h-80 overflow-y-auto no-scrollbar space-y-1.5">
                  {players.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-8">No players in pool yet.</p>
                  ) : (
                    players.map(p => {
                      const isSelected = team2PlayerIds.includes(p._id);
                      const isTakenOther = team1PlayerIds.includes(p._id);
                      return (
                        <button
                          type="button"
                          key={p._id}
                          disabled={isTakenOther && !canMovePlayers}
                          aria-pressed={isSelected}
                          onClick={() => handleTogglePlayerSelection('team2', p._id)}
                          className={`w-full text-left px-3 py-3 text-xs sm:text-sm min-h-[48px] font-bold gap-2 flex justify-between items-center transition border-y ${
                            isSelected
                              ? 'bg-accent-50 text-accent-700 border-accent-500'
                              : isTakenOther && !canMovePlayers
                              ? 'opacity-30 cursor-not-allowed text-slate-400 border-transparent bg-slate-100'
                              : 'text-slate-800 bg-white border-slate-300 hover:border-slate-400'
                          }`}
                        >
                          <span className="truncate">{p.name} {p.isGuest ? '(Guest)' : ''}</span>
                          {isTakenOther && canMovePlayers ? <span className="shrink-0 text-xs text-accent-700">Move here</span> : (
                            <svg
                              aria-hidden="true" className={`w-5 h-5 text-accent-600 shrink-0 ${isSelected ? "opacity-100" : "opacity-0"}`}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3.5"
                              strokeLinecap="square"
                              strokeLinejoin="miter"
                            >
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* STEP 5: OPENERS */}
            {currentStep === 5 && (
              <div className="space-y-5">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Select Openers</h2>

                {/* Openers Selection Dropdowns */}
                <div className="space-y-3.5 pt-1">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">
                      Opening Striker ({battingTeamName}) *
                    </label>
                    <CustomSelect
                      value={openingStrikerId}
                      onChange={setOpeningStrikerId}
                      options={battingPlayerIds.map(id => ({
                        value: id,
                        label: getPlayerName(id)
                      }))}
                    />
                  </div>

                  {battingPlayerIds.length > 1 && (
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">
                        Opening Non-Striker ({battingTeamName}) *
                      </label>
                      <CustomSelect
                        value={openingNonStrikerId}
                        onChange={setOpeningNonStrikerId}
                        options={battingPlayerIds.map(id => ({
                          value: id,
                          label: getPlayerName(id)
                        }))}
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">
                      Opening Bowler ({bowlingTeamName}) *
                    </label>
                    <CustomSelect
                      value={openingBowlerId}
                      onChange={setOpeningBowlerId}
                      options={bowlingPlayerIds.map(id => ({
                        value: id,
                        label: getPlayerName(id)
                      }))}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Navigation Buttons (Back & Next / Start) */}
          <div className="flex items-center justify-between gap-3 pt-5 border-t-2 border-slate-200 mt-4">
            {stepIndex > 0 ? (
              <BackButton onClick={handlePrevStep}>Back</BackButton>
            ) : (
              <div />
            )}

            {currentStep < 5 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex min-h-11 items-center gap-0.5 px-5 sm:px-7 py-2.5 bg-accent-600 hover:bg-accent-700 active:opacity-90 text-white font-black text-xs sm:text-sm rounded-md transition"
              >
                Next
                <svg aria-hidden="true" className="size-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m10 6 6 6-6 6" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConfirmOpenersAndStart}
                className="px-6 sm:px-8 py-3 bg-accent-600 hover:bg-accent-700 active:opacity-90 text-white font-black text-sm sm:text-base rounded-md transition"
              >
                Start Match
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
