import React from 'react';

export default function BottomNavigation({ activeTab, onNavigate }) {
  return (
    <nav aria-label="Main navigation" className="app-navigation fixed inset-x-0 bottom-0 z-40 border-t border-slate-700 bg-white" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <div className="mx-auto grid max-w-lg grid-cols-2">
        {[['matches', 'Home', 'M3 10l9-7 9 7v10H3V10zm6 10v-7h6v7'], ['players', 'Players', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m14-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0m6 14v-2a4 4 0 0 0-3-3.87']].map(([tab, label, path]) => {
          const selected = tab === 'players' ? activeTab === 'players' : activeTab !== 'players';
          return <button key={tab} type="button" onClick={() => onNavigate(tab)} aria-current={selected ? 'page' : undefined} className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-600 ${selected ? 'text-accent-600 bg-accent-50' : 'text-slate-600 hover:bg-slate-100'}`}>
            <svg aria-hidden="true" className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>{label}
          </button>;
        })}
      </div>
    </nav>
  );
}
