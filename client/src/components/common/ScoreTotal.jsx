import React from 'react';

export default function ScoreTotal({ name, state, innings }) {
  return (
    <div className="min-w-0 rounded-md border-2 border-slate-200 bg-slate-50 p-2">
      <p className="break-words text-xs font-bold text-slate-600">{name}{innings ? ` (${innings})` : ''}</p>
      <p className="mt-1 break-words text-xl font-black tabular-nums text-slate-900">{state ? `${state.runs}/${state.wickets}` : 'Yet to bat'}</p>
      {state && <p className="mt-0.5 whitespace-nowrap text-xs font-semibold tabular-nums text-slate-500">({state.oversText} ov)</p>}
    </div>
  );
}
