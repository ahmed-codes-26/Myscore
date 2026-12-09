import React from 'react';

export default function BackButton({ onClick, children }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex min-h-11 items-center gap-0.5 rounded-md px-2 text-sm font-black text-slate-900 hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-600">
      <svg aria-hidden="true" className="size-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m14 6-6 6 6 6" /></svg>
      {children}
    </button>
  );
}
