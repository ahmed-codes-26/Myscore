import React, { useId, useRef, useState } from 'react';

export default function DeleteButton({ label, confirmation, onDelete, showToast }) {
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const dialog = useRef(null);
  const cancelButton = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  const openConfirmation = event => {
    event.stopPropagation();
    if (pending.current || dialog.current.open) return;
    dialog.current.showModal();
    cancelButton.current.focus();
  };

  const remove = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    dialog.current.close();

    try {
      await onDelete();
    } catch (error) {
      showToast(error.message || 'Could not delete the record.', 'danger');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return <>
    <button type="button" onClick={openConfirmation} disabled={busy}
      className="min-h-11 rounded-md border border-current px-3 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50">
      {busy ? 'Deleting...' : label}
    </button>
    <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
      onClick={event => event.stopPropagation()}
      className="dialog-enter fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-xl border border-slate-400 bg-white p-4 text-slate-900 backdrop:bg-slate-900/55">
      <h2 id={titleId} className="text-lg font-black">{label}?</h2>
      <p id={descriptionId} className="mt-2 break-words text-sm leading-relaxed text-slate-700">{confirmation}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button ref={cancelButton} type="button" onClick={() => dialog.current.close()}
          className="min-h-11 rounded-md border border-slate-300 px-2 text-sm font-bold hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600">
          Cancel
        </button>
        <button type="button" onClick={remove}
          className="min-h-11 rounded-md bg-red-600 px-2 text-sm font-bold text-white hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600">
          {label}
        </button>
      </div>
    </dialog>
  </>;
}
