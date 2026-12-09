import React, { useRef, useState } from 'react';

export default function PDFExportButton({ report, data, disabled = false, showToast }) {
  const [busy, setBusy] = useState(false);
  const exporting = useRef(false);

  const handleExport = async () => {
    if (exporting.current || disabled) return;
    exporting.current = true;
    setBusy(true);
    try {
      const pdf = await import('../../utils/pdf.js');
      if (report === 'match') {
        await pdf.exportMatchScorecardPDF(data.match, data.inn1State, data.inn2State, data.players);
      } else {
        await pdf.exportPlayerStatsPDF(data.player, data.stats);
      }
    } catch (error) {
      console.error('PDF export failed:', error);
      showToast?.('Could not export PDF. Please try again.', 'danger');
    } finally {
      exporting.current = false;
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={handleExport} disabled={disabled || busy} aria-busy={busy}
      className="text-[11px] font-bold border border-slate-400 hover:border-accent-600 hover:text-accent-600 px-2.5 py-1 rounded-md transition text-slate-700 active:opacity-90 disabled:opacity-50 disabled:cursor-wait"
      title="Download A4 PDF report">
      {busy ? 'Creating PDF...' : 'Export PDF'}
    </button>
  );
}
