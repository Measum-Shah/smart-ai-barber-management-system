import React from 'react';

export function BarberPoleIcon({ className = 'w-6 h-6' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="4" width="10" height="16" rx="2" stroke="currentColor" strokeWidth="1.75" />
      <path d="M8 2h8M8 22h8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <path d="M7 9l10-3M7 14l10-3M7 19l10-3" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export function StraightRazorIcon({ className = 'w-6 h-6' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 18l9-9 4 4-9 9H4v-4z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M13 9l4.5-4.5a2.12 2.12 0 013 3L16 12"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ClippersIcon({ className = 'w-6 h-6' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="7" width="10" height="14" rx="3" stroke="currentColor" strokeWidth="1.75" />
      <path d="M8 7V4m2.5 3V3m3 4V3M16 7V4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx="12" cy="13" r="1.5" fill="currentColor" />
      <path d="M12 16v2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export function BeardCombIcon({ className = 'w-6 h-6' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 7c0-1.1.9-2 2-2h10a2 2 0 012 2v2H5V7z"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path d="M7 9v7m3-7v7m4-7v7m3-7v7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}
