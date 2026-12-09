import React, { useRef, useState } from 'react';
import { exportBackup, importBackup, inspectBackup } from '../../db/backup.js';

const fieldClass = 'min-h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900';
const outlineButton = 'min-h-11 rounded-md border border-slate-300 px-3 text-sm font-bold disabled:opacity-50';
const primaryButton = 'min-h-11 rounded-md bg-accent-600 px-3 text-sm font-bold text-white hover:bg-accent-700 disabled:opacity-50';

const countLabel = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const matchName = match => `${match.team1.name} vs ${match.team2.name}`;
const statusLabel = match => ({ innings1: '1st innings', innings2: '2nd innings', completed: 'Completed' })[match.status] || match.status;
const savedLabel = match => {
  const date = new Date(match.updatedAt || match.createdAt);
  return Number.isNaN(date.getTime()) ? '' : ` · ${date.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}`;
};

export default function BackupDialog({ matches, onImported, showToast }) {
  const dialog = useRef(null);
  const fileInput = useRef(null);
  const pending = useRef(false);
  const [exportAll, setExportAll] = useState(true);
  const [selectedMatches, setSelectedMatches] = useState(new Set());
  const [preview, setPreview] = useState(null);
  const [replacements, setReplacements] = useState(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const resetPreview = () => {
    setPreview(null);
    setReplacements(new Map());
    setError('');
  };

  const runOperation = async operation => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (err) {
      setError(err.message || 'Could not finish the backup operation.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const download = () => runOperation(async () => {
    const backup = await exportBackup(exportAll ? null : [...selectedMatches]);
    const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const date = new Date(backup.exportedAt).toLocaleDateString('sv-SE');
    const teams = exportAll ? 'all-matches' : backup.matches.length === 1
      ? matchName(backup.matches[0]).replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 60)
      : `${backup.matches.length}-matches`;
    link.href = url;
    link.download = `myscore-${teams}-${date}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Backup downloaded', 'success');
  });

  const readFile = event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    resetPreview();
    runOperation(async () => {
      let backup;
      try {
        backup = JSON.parse(await file.text());
      } catch {
        throw new Error('This file could not be read. Choose a MyScore JSON backup.');
      }
      const plan = await inspectBackup(backup);
      setPreview({ backup, plan });
    });
  };

  const applyImport = () => runOperation(async () => {
    const result = await importBackup(preview.backup, replacements);
    dialog.current.close();
    onImported();
    const summary = [
      result.added && `${countLabel(result.added, 'match')} added`,
      result.replaced && `${countLabel(result.replaced, 'match')} replaced`,
      result.kept && `${countLabel(result.kept, 'match')} kept on this phone`,
      result.playersAdded && `${countLabel(result.playersAdded, 'player')} added`
    ].filter(Boolean).join(' · ');
    showToast(summary || 'This backup is already on this phone.', 'success');
  });

  const conflicts = preview?.plan.matches.filter(item => item.status === 'conflict') || [];
  const newMatches = preview?.plan.matches.filter(item => item.status === 'new').length || 0;
  const sameMatches = preview?.plan.matches.filter(item => item.status === 'same').length || 0;
  const newPlayers = preview?.plan.newPlayers.length || 0;

  return <>
    <button type="button" onClick={() => dialog.current.showModal()} className={outlineButton}>Backup</button>
    <dialog ref={dialog} onClose={resetPreview} onCancel={event => { if (pending.current) event.preventDefault(); }}
      aria-labelledby="backup-title"
      className="dialog-enter fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl border border-slate-400 bg-white p-4 text-slate-900 backdrop:bg-slate-900/55">
      <h2 id="backup-title" className="text-lg font-black">Match backup</h2>
      {preview ? <>
        <p className="mt-2 text-sm text-slate-700">{countLabel(newMatches, 'new match')} · {sameMatches} already on this phone · {countLabel(newPlayers, 'new player')}</p>
        {conflicts.length > 0 && (
          <div className="mt-4 space-y-3">
            <h3 className="text-sm font-black">Choose which copies to keep</h3>
            <p className="text-sm text-slate-700">Importing the file’s copy replaces that match and its ball records on this phone.</p>
            {conflicts.map(({ match, phone, file, localVersion }) => (
              <label key={match._id} className="block space-y-1.5 border-t border-slate-200 pt-2">
                <span className="block break-words text-sm font-bold">{matchName(match)}</span>
                <select className={fieldClass} disabled={busy} value={replacements.has(match._id) ? 'file' : 'device'}
                  onChange={event => {
                    const useFile = event.target.value === 'file';
                    setReplacements(current => {
                      const next = new Map(current);
                      if (useFile) next.set(match._id, localVersion);
                      else next.delete(match._id);
                      return next;
                    });
                  }}>
                  <option value="device">Keep phone · {statusLabel(phone)} · {phone.deliveries} balls{savedLabel(phone)}</option>
                  <option value="file">Use file · {statusLabel(file)} · {file.deliveries} balls{savedLabel(file)}</option>
                </select>
              </label>
            ))}
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div className="mt-4 flex flex-wrap justify-between gap-2">
          <button type="button" disabled={busy} onClick={resetPreview} className={outlineButton}>Back</button>
          <button type="button" disabled={busy} onClick={applyImport} className={primaryButton}>
            {busy ? 'Importing…' : 'Import backup'}
          </button>
        </div>
      </> : <>
        <p className="mt-2 text-sm text-slate-700">Move selected matches to another phone, or save all players and matches in one file.</p>
        <fieldset className="mt-4 space-y-1" disabled={busy}>
          <legend className="text-sm font-bold">What to export</legend>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="radio" name="backup-scope" checked={exportAll} onChange={() => setExportAll(true)} className="size-4 accent-accent-600" />
            All matches and players
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="radio" name="backup-scope" checked={!exportAll} onChange={() => setExportAll(false)}
              disabled={!matches.length} className="size-4 accent-accent-600" />
            Choose matches
          </label>
          {!exportAll && (
            <div className="max-h-52 divide-y divide-slate-200 overflow-y-auto border-y border-slate-200">
              {matches.map(({ match }) => (
                <label key={match._id} className="flex min-h-11 items-center gap-2 py-2 text-sm">
                  <input type="checkbox" checked={selectedMatches.has(match._id)} className="size-4 shrink-0 accent-accent-600"
                    onChange={event => {
                      const checked = event.target.checked;
                      setSelectedMatches(current => {
                        const next = new Set(current);
                        if (checked) next.add(match._id);
                        else next.delete(match._id);
                        return next;
                      });
                    }} />
                  <span className="min-w-0 break-words">
                    <span className="block font-bold">{matchName(match)}</span>
                    <span className="block text-xs text-slate-600">{statusLabel(match)}{savedLabel(match)}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy || (!exportAll && !selectedMatches.size)} onClick={download} className={primaryButton}>Export file</button>
          <button type="button" disabled={busy} onClick={() => fileInput.current.click()} className={outlineButton}>Open backup file</button>
          <input ref={fileInput} type="file" accept=".json,application/json" onChange={readFile} hidden />
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div className="mt-4 flex justify-end border-t border-slate-200 pt-3">
          <button type="button" disabled={busy} onClick={() => dialog.current.close()} className={outlineButton}>Close</button>
        </div>
      </>}
    </dialog>
  </>;
}
