import React, { useEffect, useRef, useState } from 'react';
import { correctDelivery, getDeliveryContext, isDelivery } from '../../db/deliveryCorrections.js';
import { formatBallChip } from '../../engine/engine.js';
import { EXTRA_TYPES, WICKET_TYPES } from '../../engine/constants.js';

const inputClass = 'min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900';
const secondary = 'min-h-11 rounded-md border border-slate-300 px-3 text-sm font-bold';
const primary = 'min-h-11 rounded-md bg-accent-600 px-3 text-sm font-bold text-white hover:bg-accent-700 disabled:opacity-50';

const wicketNames = { [WICKET_TYPES.BOWLED]: 'Bowled', [WICKET_TYPES.CAUGHT]: 'Caught', [WICKET_TYPES.RUN_OUT]: 'Run out' };

function draftFor(delivery) {
  return {
    runs: String(delivery.runsOffBat ?? 0),
    extraType: delivery.extraType || EXTRA_TYPES.NONE,
    extraRuns: String(delivery.extraRuns ?? 0),
    wicketType: delivery.wicket?.type || '',
    playerOutId: delivery.wicket?.playerOutId || '',
    fielderId: delivery.wicket?.fielderId || '',
    nextBatsmanId: delivery.nextBatsmanId || ''
  };
}

function deliverySummary(event) {
  const chip = formatBallChip(event.runsOffBat || 0, event.extraType, event.extraRuns || 0, Boolean(event.wicket));
  return chip.text === '•' ? '0' : chip.text;
}

export default function DeliveryEditor({ match, innings, events, target, initialEventId, bowlingRoster, getPlayerName, onClose, onSaved }) {
  const dialog = useRef(null);
  const pending = useRef(false);
  const deliveries = events.filter(isDelivery);
  const [selection, setSelection] = useState(() => {
    const delivery = deliveries.find(event => event._id === initialEventId);
    return delivery ? { id: delivery._id, draft: draftFor(delivery) } : null;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  const selectDelivery = delivery => {
    setError('');
    setSelection(delivery ? { id: delivery._id, draft: draftFor(delivery) } : null);
  };

  let context;
  let contextError;
  if (selection) {
    try {
      context = getDeliveryContext(match, innings, events, selection.id, target);
    } catch (err) {
      contextError = err.message;
    }
  }

  const draft = selection?.draft;
  const update = values => {
    setError('');
    setSelection(current => ({ ...current, draft: { ...current.draft, ...values } }));
  };

  const submit = async event => {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    const playerOutId = draft.wicketType === WICKET_TYPES.RUN_OUT
      ? (draft.playerOutId || context.strikerId) : context.strikerId;
    const wicket = draft.wicketType ? {
      type: draft.wicketType,
      playerOutId,
      fielderId: draft.wicketType === WICKET_TYPES.BOWLED ? null : (draft.fielderId || null)
    } : null;

    try {
      const corrected = await correctDelivery(match._id, innings, events, selection.id, {
        runsOffBat: draft.extraType === EXTRA_TYPES.WIDE ? 0 : Number(draft.runs),
        extraType: draft.extraType,
        extraRuns: draft.extraType === EXTRA_TYPES.NONE ? 0 : Number(draft.extraRuns),
        wicket,
        nextBatsmanId: draft.nextBatsmanId || null
      });
      onSaved(corrected);
      dialog.current.close();
    } catch (err) {
      setError(err.message || 'Could not save the correction.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return (
    <dialog ref={dialog} onClose={onClose} onCancel={event => { if (pending.current) event.preventDefault(); }}
      aria-labelledby="delivery-editor-title"
      className="dialog-enter fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-xl border border-slate-400 bg-white p-4 text-slate-900 backdrop:bg-slate-900/55">
      <h2 id="delivery-editor-title" className="text-lg font-black">{selection ? 'Correct delivery' : 'Recent balls'}</h2>
      {!selection ? <>
        <ol className="mt-3 divide-y divide-slate-200">
          {deliveries.slice(-12).reverse().map((delivery, index) => (
            <li key={delivery._id}>
              <button type="button" onClick={() => selectDelivery(delivery)}
                className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-sm hover:bg-accent-50">
                <span className="min-w-0 break-words">
                  Ball {deliveries.length - index} · {getPlayerName(delivery.batsmanId || delivery.strikerId)}
                </span>
                <span className="shrink-0 font-mono font-bold">{deliverySummary(delivery)}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={() => dialog.current.close()} className={secondary}>Close</button>
        </div>
      </> : <>
        <p className="mt-1 text-sm text-slate-600">
          Ball {deliveries.findIndex(delivery => delivery._id === selection.id) + 1}
          {context && ` · ${getPlayerName(context.strikerId)}`}
        </p>
        {contextError ? <p role="alert" className="mt-3 text-sm text-red-700">{contextError}</p> : (
          <form onSubmit={submit}>
            <fieldset disabled={busy} className="mt-3 space-y-3 text-sm">
              <label className="block space-y-1">
                <span className="font-bold">Delivery type</span>
                <select className={inputClass} value={draft.extraType}
                  onChange={event => update({ extraType: event.target.value, extraRuns: '0' })}>
                  <option value={EXTRA_TYPES.NONE}>Regular ball</option>
                  <option value={EXTRA_TYPES.WIDE}>Wide</option>
                  <option value={EXTRA_TYPES.NO_BALL}>No ball</option>
                </select>
              </label>
              {draft.extraType !== EXTRA_TYPES.WIDE && (
                <label className="block space-y-1">
                  <span className="font-bold">Runs off bat</span>
                  <input className={inputClass} type="number" inputMode="numeric" min="0" step="1" required
                    value={draft.runs} onChange={event => update({ runs: event.target.value })} />
                </label>
              )}
              {draft.extraType !== EXTRA_TYPES.NONE && (
                <label className="block space-y-1">
                  <span className="font-bold">Additional extra runs</span>
                  <input className={inputClass} type="number" inputMode="numeric" min="0" step="1" required
                    value={draft.extraRuns} onChange={event => update({ extraRuns: event.target.value })} />
                </label>
              )}
              <label className="block space-y-1">
                <span className="font-bold">Wicket</span>
                <select className={inputClass} value={draft.wicketType}
                  onChange={event => update({ wicketType: event.target.value, playerOutId: context.strikerId })}>
                  <option value="">No wicket</option>
                  {Object.entries(wicketNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              {draft.wicketType === WICKET_TYPES.RUN_OUT && context.nonStrikerId && (
                <label className="block space-y-1">
                  <span className="font-bold">Batter out</span>
                  <select className={inputClass} value={draft.playerOutId || context.strikerId}
                    onChange={event => update({ playerOutId: event.target.value })}>
                    {[context.strikerId, context.nonStrikerId].map(id => <option key={id} value={id}>{getPlayerName(id)}</option>)}
                  </select>
                </label>
              )}
              {draft.wicketType && draft.wicketType !== WICKET_TYPES.BOWLED && (
                <label className="block space-y-1">
                  <span className="font-bold">Fielder</span>
                  <select className={inputClass} value={draft.fielderId} onChange={event => update({ fielderId: event.target.value })}>
                    <option value="">Not recorded</option>
                    {bowlingRoster.map(id => <option key={id} value={id}>{getPlayerName(id)}</option>)}
                  </select>
                </label>
              )}
              {draft.wicketType && context.before.needsReplacementOnWicket && (
                <label className="block space-y-1">
                  <span className="font-bold">Next batter</span>
                  <select className={inputClass} required value={draft.nextBatsmanId}
                    onChange={event => update({ nextBatsmanId: event.target.value })}>
                    <option value="">Choose a batter</option>
                    {context.available.map(id => <option key={id} value={id}>{getPlayerName(id)}</option>)}
                  </select>
                </label>
              )}
            </fieldset>
            {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
            <div className="mt-4 flex flex-wrap justify-between gap-2">
              <button type="button" disabled={busy} onClick={() => selectDelivery(null)} className={secondary}>Recent balls</button>
              <button type="submit" disabled={busy} className={primary}>{busy ? 'Saving…' : 'Save correction'}</button>
            </div>
          </form>
        )}
        <button type="button" disabled={busy} onClick={() => dialog.current.close()} className="mt-2 min-h-11 text-sm font-bold text-slate-600">Cancel</button>
      </>}
    </dialog>
  );
}
