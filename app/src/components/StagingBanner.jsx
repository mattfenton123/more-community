"use client";
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Flask as FlaskConical, LockSimple as Lock, X } from '@phosphor-icons/react';

const IS_STAGING = process.env.NEXT_PUBLIC_APP_ENV === 'staging';

export default function StagingBanner() {
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(false);
  const [locking, setLocking] = useState(false);

  if (!IS_STAGING || dismissed || pathname === '/dev-login') return null;

  const handleLock = async () => {
    if (locking) return;
    setLocking(true);
    try {
      await fetch('/api/dev-gate', { method: 'DELETE' });
    } finally {
      window.location.assign('/dev-login');
    }
  };

  return (
    <div
      role="status"
      aria-label="Staging environment banner"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 9999,
        background: 'linear-gradient(90deg, #92400e 0%, #b45309 50%, #92400e 100%)',
        color: '#fffbeb',
        fontSize: '0.76rem',
        fontWeight: 700,
        padding: '6px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px',
        flexWrap: 'wrap',
        borderBottom: '1px solid rgba(251, 191, 36, 0.4)',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        <FlaskConical size={14} />
        DEV / STAGING SERVER
      </span>
      <span style={{ opacity: 0.9, fontWeight: 500 }}>
        Isolated Dev database &amp; Stripe Test Mode — changes here do not affect live production.
      </span>
      <button
        type="button"
        onClick={handleLock}
        disabled={locking}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          background: 'rgba(0, 0, 0, 0.25)',
          border: '1px solid rgba(255, 251, 235, 0.3)',
          color: '#fffbeb',
          borderRadius: '999px',
          padding: '2px 9px',
          fontSize: '0.7rem',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        <Lock size={11} /> {locking ? 'Locking...' : 'Lock'}
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss staging banner"
        style={{
          background: 'none',
          border: 'none',
          color: '#fffbeb',
          cursor: 'pointer',
          padding: '2px',
          display: 'inline-flex',
          alignItems: 'center',
          opacity: 0.85,
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
}
