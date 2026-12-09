import React from 'react';

export default function Header({ setActiveTab }) {
  return <header className="app-header border-t-2 border-t-accent-600 border-b border-b-slate-700 bg-white px-3 py-1.5">
    <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
      <button type="button" onClick={() => setActiveTab('matches')} className="inline-flex min-h-11 items-center gap-2 rounded-md text-xl font-black tracking-tight text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-600">
        <img src="/icons/header-96.png" alt="" width="32" height="32" className="size-8 rounded-md" />
        MyScore
      </button>
      <p className="text-right text-xs font-medium text-slate-600">Every ball counts.</p>
    </div>
  </header>;
}
