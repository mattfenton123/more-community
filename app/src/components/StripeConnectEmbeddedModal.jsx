"use client";
import React, { useEffect, useRef, useState } from 'react';
import { loadConnectAndInitialize } from '@stripe/connect-js';
import { Bank as Landmark, ShieldCheck, WarningCircle as AlertCircle, Wallet, GearSix as Settings } from '@phosphor-icons/react';
import BaseModal from './ui/BaseModal';

/**
 * In-app Stripe Connect Embedded Components modal built on native <dialog> (<BaseModal>).
 * Supports onboarding ('account-onboarding'), payouts ('payouts'), and account management ('account-management')
 * completely inside the More Community Leader Dashboard.
 */
export default function StripeConnectEmbeddedModal({
  isOpen,
  communityId,
  communityName = 'Your Community',
  initialClientSecret = null,
  initialMode = 'onboarding', // 'onboarding' | 'manage'
  fetchFreshClientSecret,
  onClose,
  onExit,
  onFallbackHosted,
}) {
  const containerRef = useRef(null);
  const onExitRef = useRef(onExit);
  const [activeView, setActiveView] = useState(
    initialMode === 'manage' ? 'payouts' : 'account-onboarding'
  );
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    onExitRef.current = onExit;
  }, [onExit]);

  useEffect(() => {
    setActiveView(initialMode === 'manage' ? 'payouts' : 'account-onboarding');
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    let mountedEl = null;
    let usedInitialSecret = false;
    setStatus('loading');
    setErrorMessage('');

    try {
      const publishableKey = (process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '').trim();
      if (!publishableKey) {
        throw new Error('Stripe publishable key is not configured.');
      }

      const connectInstance = loadConnectAndInitialize({
        publishableKey,
        fetchClientSecret: async () => {
          if (!usedInitialSecret && initialClientSecret) {
            usedInitialSecret = true;
            return initialClientSecret;
          }
          if (typeof fetchFreshClientSecret === 'function') {
            return await fetchFreshClientSecret();
          }
          throw new Error('Could not refresh Stripe Connect session.');
        },
        appearance: {
          overlays: 'dialog',
          variables: {
            colorPrimary: '#EB5738',
            colorBackground: '#FFFFFF',
            colorText: '#0F172A',
            colorSecondaryText: '#475569',
            borderRadius: '12px',
          },
        },
      });

      const el = connectInstance.create(activeView);
      if (typeof el.setOnLoaderStart === 'function') {
        el.setOnLoaderStart(() => {
          if (!cancelled) setStatus('ready');
        });
      }
      if (typeof el.setOnLoadError === 'function') {
        el.setOnLoadError(({ error }) => {
          if (cancelled) return;
          console.error('Stripe Connect embedded load error:', error);
          setErrorMessage(error?.message || 'Could not load in-app Stripe Connect setup.');
          setStatus('error');
        });
      }
      if (activeView === 'account-onboarding' && typeof el.setOnExit === 'function') {
        el.setOnExit(() => {
          if (cancelled) return;
          if (typeof onExitRef.current === 'function') {
            onExitRef.current();
          } else if (onClose) {
            onClose();
          }
        });
      }

      mountedEl = el;
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
        containerRef.current.appendChild(el);
      }

      const readyTimer = setTimeout(() => {
        if (!cancelled) setStatus((prev) => (prev === 'loading' ? 'ready' : prev));
      }, 1800);

      return () => {
        cancelled = true;
        clearTimeout(readyTimer);
        if (mountedEl && mountedEl.parentNode) {
          mountedEl.parentNode.removeChild(mountedEl);
        }
      };
    } catch (err) {
      if (!cancelled) {
        console.error('Stripe Connect embedded init error:', err);
        setErrorMessage(err?.message || 'Could not start in-app Stripe Connect.');
        setStatus('error');
      }
      return () => {
        cancelled = true;
      };
    }
  }, [isOpen, communityId, activeView, initialClientSecret, fetchFreshClientSecret, onClose]);

  if (!isOpen) return null;

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      closedby="closerequest"
      title={
        initialMode === 'manage'
          ? `Payouts & Bank Account — ${communityName}`
          : `Set Up Payouts — ${communityName}`
      }
      subtitle="Powered by Stripe Connect — stays completely inside More Community"
      icon={<Landmark size={18} />}
      noBodyPadding
      footer={
        <div
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            fontSize: '0.78rem',
            color: 'var(--ink-muted)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
            <ShieldCheck size={14} color="#10b981" />
            Secured by Stripe Connect · 256-bit TLS
          </span>
          <span>Automated UK Faster Payments</span>
        </div>
      }
    >
      {/* Sub-tabs for connected leaders */}
      {initialMode === 'manage' && (
        <div
          style={{
            display: 'flex',
            gap: '6px',
            padding: '10px 20px',
            background: 'var(--surface-elevated)',
            borderBottom: '1px solid var(--hairline-border)',
            flexWrap: 'wrap',
          }}
        >
          {[
            { id: 'payouts', label: 'Payouts & Balance', icon: Wallet },
            { id: 'account-management', label: 'Bank & Account', icon: Settings },
            { id: 'account-onboarding', label: 'Verification', icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: isActive ? '1px solid rgba(235, 87, 56, 0.45)' : '1px solid transparent',
                  background: isActive ? 'var(--brand-accent-soft)' : 'transparent',
                  color: isActive ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Icon size={14} /> {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Embedded Stripe Connect Surface */}
      <div
        style={{
          padding: '20px',
          background: '#ffffff',
          minHeight: '420px',
          position: 'relative',
        }}
      >
        {status === 'loading' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              background: '#ffffff',
              zIndex: 2,
            }}
          >
            <div
              style={{
                width: '34px',
                height: '34px',
                border: '3px solid rgba(235, 87, 56, 0.2)',
                borderTopColor: '#EB5738',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
              }}
            />
            <span style={{ color: '#475569', fontSize: '0.88rem', fontWeight: 600 }}>
              Loading Stripe payout dashboard...
            </span>
          </div>
        )}

        {status === 'error' && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: '32px 16px',
              gap: '12px',
            }}
          >
            <AlertCircle size={32} color="#ef4444" />
            <div style={{ color: '#0f172a', fontWeight: 700, fontSize: '0.98rem' }}>
              In-app Stripe view unavailable
            </div>
            <p style={{ color: '#475569', fontSize: '0.85rem', margin: 0, maxWidth: '420px', lineHeight: 1.5 }}>
              {errorMessage}
            </p>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
              {typeof onFallbackHosted === 'function' && (
                <button
                  type="button"
                  onClick={onFallbackHosted}
                  className="btn btn-primary"
                  style={{ padding: '10px 18px', borderRadius: '10px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Continue via Stripe Hosted Setup
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '10px 18px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  color: '#0f172a',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        )}

        <div ref={containerRef} style={{ width: '100%' }} />
      </div>
    </BaseModal>
  );
}
