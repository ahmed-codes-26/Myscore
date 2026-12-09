import React from 'react';

export default function Toast({ message, type = 'info', onClose }) {
  if (!message) return null;

  const bgColors = {
    info: 'bg-slate-900 border-slate-300 text-white',
    success: 'bg-accent-600 border-accent-700 text-white',
    warning: 'bg-amber-50 border-amber-200 text-amber-900',
    danger: 'bg-red-50 border-red-200 text-[#9f4146]'
  };

  return (
    <div className="fixed top-5 right-5 z-50 pointer-events-none">
      <div
        key={message}
        className={`panel-enter px-4 py-2.5 rounded-md border flex items-center gap-2.5 text-xs font-bold pointer-events-auto ${
          bgColors[type] || bgColors.info
        }`}
      >
        <span>{message}</span>
        {onClose && (
          <button
            onClick={onClose}
            className="ml-2 text-xs opacity-75 hover:opacity-100 p-0.5"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}
