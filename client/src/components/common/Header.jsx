import React from 'react';

export default function Header({ setActiveTab }) {
  return <header className="border-t-2 border-t-red-600 border-b border-b-slate-200 bg-white px-4 py-3">
    <div className="mx-auto max-w-6xl">
      <button type="button" onClick={() => setActiveTab('matches')} className="rounded-md text-xl font-black tracking-tight text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600">MyScore</button>
      <p className="mt-0.5 text-xs font-medium tracking-wide text-slate-500">Every ball counts.</p>
    </div>
  </header>;
}
