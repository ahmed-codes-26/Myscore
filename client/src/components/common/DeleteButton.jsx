import React, { useRef, useState } from 'react';

export default function DeleteButton({ label, confirmation, onDelete, showToast }) {
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const remove = async event => {
    event.stopPropagation();
    if (pending.current || !window.confirm(confirmation)) return;
    pending.current = true;
    setBusy(true);
    try { await onDelete(); }
    catch (error) { showToast(error.message || 'Could not delete the record.', 'danger'); }
    finally { pending.current = false; setBusy(false); }
  };
  return <button type="button" onClick={remove} disabled={busy} className="min-h-11 rounded-md border border-red-200 px-3 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">{busy ? 'Deleting...' : label}</button>;
}
