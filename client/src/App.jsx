import React, { useState, useEffect } from 'react';
import Header from './components/common/Header.jsx';
import BottomNavigation from './components/common/BottomNavigation.jsx';
import Toast from './components/common/Toast.jsx';
import PlayerList from './components/PlayerPool/PlayerList.jsx';
import MatchSetup from './components/MatchSetup/MatchSetup.jsx';
import ScoringScreen from './components/Scoring/ScoringScreen.jsx';
import MatchSummary from './components/MatchSummary/MatchSummary.jsx';
import MatchList from './components/MatchList/MatchList.jsx';
import { getActiveMatch, getAllPlayers } from './db/operations.js';

const VALID_TABS = ['scoring', 'setup', 'players', 'matches', 'summary'];

function getTabFromHash() {
  if (typeof window === 'undefined') return 'matches';
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  return VALID_TABS.includes(raw) ? raw : null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState(() => ['players', 'setup'].includes(getTabFromHash()) ? getTabFromHash() : 'matches');
  const [activeMatch, setActiveMatch] = useState(null);
  const [viewingSummaryMatch, setViewingSummaryMatch] = useState(null);
  const [players, setPlayers] = useState([]);
  const [reusedSetup, setReusedSetup] = useState(null);
  const [backupRevision, setBackupRevision] = useState(0);
  const [toast, setToast] = useState(null);

  const navigateTab = (newTab, options = {}) => {
    if (!VALID_TABS.includes(newTab)) return;
    const targetHash = `#/${newTab}`;
    if (window.location.hash !== targetHash) {
      if (options.replace) {
        window.history.replaceState(null, '', targetHash);
      } else {
        window.history.pushState(null, '', targetHash);
      }
    }
    if (newTab !== 'setup') setReusedSetup(null);
    setActiveTab(newTab);
  };

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 2800);
  };

  const refreshPlayers = async () => {
    try {
      const list = await getAllPlayers();
      setPlayers(list);
    } catch (err) {
      console.error(err);
    }
  };

  const checkActiveMatch = async () => {
    try {
      const current = await getActiveMatch();
      if (current && (current.status === 'innings1' || current.status === 'innings2')) {
        setActiveMatch(current);
      } else {
        setActiveMatch(null);
      }
    } catch (err) {
      console.error(err);
      setActiveMatch(null);
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const tab = getTabFromHash();
      if (tab !== 'setup') setReusedSetup(null);
      if (tab) {
        setActiveTab(tab);
      } else {
        setActiveTab('matches');
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);

    const initial = ['players', 'setup'].includes(getTabFromHash()) ? getTabFromHash() : 'matches';
    window.history.replaceState(null, '', `#/${initial}`);

    refreshPlayers();
    checkActiveMatch();

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);

  // Redirect to match history if user reloads while on summary tab without in-memory match
  useEffect(() => {
    if (activeTab === 'summary' && !viewingSummaryMatch) {
      navigateTab('matches', { replace: true });
    }
  }, [activeTab, viewingSummaryMatch]);

  const handleMatchStarted = (match) => {
    refreshPlayers();
    setActiveMatch(match);
    navigateTab('scoring');
    showToast('Match started', 'success');
  };

  const handleMatchCompleted = async (completedMatch, summary) => {
    await refreshPlayers();
    setActiveMatch(null);
    setViewingSummaryMatch(completedMatch);
    navigateTab('summary');
    showToast(summary || 'Match completed', 'success');
  };

  const handleBackupImported = () => {
    setBackupRevision(revision => revision + 1);
    refreshPlayers();
    checkActiveMatch();
  };

  const handleReuseTeams = (match, editTeams) => {
    setReusedSetup({ match, editTeams });
    navigateTab('setup');
  };

  const handleSelectMatch = (m) => {
    refreshPlayers();
    if (m.status === 'innings1' || m.status === 'innings2') {
      setActiveMatch(m);
      navigateTab('scoring');
    } else {
      setViewingSummaryMatch(m);
      navigateTab('summary');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      <Header setActiveTab={navigateTab} />
      <BottomNavigation activeTab={activeTab} onNavigate={navigateTab} />

        <main className="flex-1 w-full max-w-6xl mx-auto md:px-3 md:pt-3 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:pb-24 md:pb-24">
          {/* SCORING / LIVE MATCH TAB */}
          {activeTab === 'scoring' && (
            activeMatch ? (
              <ScoringScreen
                key={activeMatch._id}
                match={activeMatch}
                players={players}
                onMatchUpdated={setActiveMatch}
                onMatchCompleted={handleMatchCompleted}
                showToast={showToast}
              />
            ) : (
              <MatchList key={backupRevision} onBackupImported={handleBackupImported} onSelectMatch={handleSelectMatch} onReuseTeams={handleReuseTeams}
              onMatchDeleted={id => { if (activeMatch?._id === id) setActiveMatch(null); }} onNewMatch={() => navigateTab('setup')} showToast={showToast} />
            )
          )}

          {/* NEW MATCH SETUP TAB */}
          {activeTab === 'setup' && (
            <MatchSetup
              reusedSetup={reusedSetup}
              onMatchStarted={handleMatchStarted}
              onPlayerAdded={refreshPlayers}
              showToast={showToast}
            />
          )}

          {/* PLAYERS TAB */}
          {activeTab === 'players' && (
            <PlayerList
              onPlayerAdded={refreshPlayers}
              showToast={showToast}
            />
          )}

          {/* MATCHES LIST TAB */}
          {activeTab === 'matches' && (
            <MatchList
              key={backupRevision}
              onBackupImported={handleBackupImported}
              onSelectMatch={handleSelectMatch} onReuseTeams={handleReuseTeams}
              onMatchDeleted={id => { if (activeMatch?._id === id) setActiveMatch(null); }}
              onNewMatch={() => navigateTab('setup')}
              showToast={showToast}
            />
          )}

          {/* MATCH SUMMARY / SCORECARD TAB */}
          {activeTab === 'summary' && viewingSummaryMatch && (
            <MatchSummary
              match={viewingSummaryMatch}
              players={players}
              onBack={() => navigateTab('matches')}
              onNewMatch={() => navigateTab('setup')}
              showToast={showToast}
            />
          )}
        </main>

        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}
    </div>
  );
}
