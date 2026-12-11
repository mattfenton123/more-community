"use client";
import React, { useEffect, useRef, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { X, Lock, AlertCircle } from 'lucide-react';

const stripeInstanceCache = new Map();

function getStripePromise(stripeAccount) {
  const publishableKey = (process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '').trim();
  if (!publishableKey) return Promise.resolve(null);
  const cacheKey = `${publishableKey}::${stripeAccount || 'platform'}`;
  if (!stripeInstanceCache.has(cacheKey)) {
    stripeInstanceCache.set(
      cacheKey,
      loadStripe(publishableKey, stripeAccount ? { stripeAccount } : undefined)
    );
  }
  return stripeInstanceCache.get(cacheKey);
}

/**
 * In-app Stripe Embedded Checkout modal.
 * Keeps the entire payment journey inside More Community without redirecting away to stripe.com.
 */
export default function StripeEmbeddedCheckoutModal({
  isOpen,
  clientSecret,
  stripeAccount = null,
  sessionId = null,
  returnUrl = null,
  title = 'Secure Checkout',
  subtitle = 'Complete your payment safely inside More Community',
  onClose,
  onComplete,
}) {
  const mountRef = useRef(null);
  const onCompleteRef = useRef(onComplete);
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (!isOpen || !clientSecret) return;

    let cancelled = false;
    let embeddedInstance = null;
    setStatus('loading');
    setErrorMessage('');

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    (async () => {
      try {
        const stripe = await getStripePromise(stripeAccount);
        if (cancelled) return;
        if (!stripe) {
          throw new Error('Stripe publishable key is not configured.');
        }

        const createEmbedded =
          typeof stripe.initEmbeddedCheckout === 'function'
            ? stripe.initEmbeddedCheckout.bind(stripe)
            : typeof stripe.createEmbeddedCheckoutPage === 'function'
              ? stripe.createEmbeddedCheckoutPage.bind(stripe)
              : null;

        if (!createEmbedded) {
          throw new Error('Embedded checkout is unavailable in this browser.');
        }

        const checkout = await createEmbedded({
          clientSecret,
          onComplete: () => {
            if (cancelled) return;
            if (typeof onCompleteRef.current === 'function') {
              onCompleteRef.current({ sessionId, returnUrl });
            } else if (returnUrl && typeof window !== 'undefined') {
              window.location.assign(returnUrl);
            }
          },
        });

        if (cancelled) {
          try { checkout.destroy(); } catch {}
          return;
        }

        embeddedInstance = checkout;
        if (mountRef.current) {
          mountRef.current.innerHTML = '';
          checkout.mount(mountRef.current);
          setStatus('ready');
        }
      } catch (err) {
        if (cancelled) return;
        console.error('Stripe Embedded Checkout mount error:', err);
        setErrorMessage(err?.message || 'Could not load secure checkout. Please check your connection and try again.');
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKeyDown);
      if (embeddedInstance) {
        try { embeddedInstance.destroy(); } catch {}
      }
    };
  }, [isOpen, clientSecret, stripeAccount, sessionId, returnUrl, onClose]);

  if (!isOpen || !clientSecret) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100020,
        background: 'rgba(12, 12, 14, 0.78)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '640px',
          maxHeight: '92dvh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '22px',
          background: 'var(--surface-card, #18181b)',
          border: '1px solid var(--hairline-border-strong, rgba(255,255,255,0.12))',
          boxShadow: '0 24px 64px rgba(0,0,0,0.55)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '16px 20px',
            borderBottom: '1px solid var(--hairline-border, rgba(255,255,255,0.08))',
            flexShrink: 0,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Lock size={15} color="#10b981" />
              <h3
                style={{
                  margin: 0,
                  fontSize: '1.05rem',
                  fontWeight: 800,
                  fontFamily: 'var(--font-heading)',
                  color: 'var(--ink-primary, #fff)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {title}
              </h3>
            </div>
            {subtitle && (
              <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted, #94a3b8)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="interactive-press"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              border: '1px solid var(--hairline-border, rgba(255,255,255,0.12))',
              background: 'var(--surface-elevated, rgba(255,255,255,0.06))',
              color: 'var(--ink-primary, #fff)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Embedded Stripe Checkout Body */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px',
            background: '#ffffff',
            minHeight: '360px',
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
                Loading secure Stripe checkout...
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
                Could not load checkout
              </div>
              <p style={{ color: '#475569', fontSize: '0.85rem', margin: 0, maxWidth: '380px', lineHeight: 1.5 }}>
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="btn btn-primary"
                style={{ padding: '10px 18px', borderRadius: '10px', fontWeight: 700, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          )}

          <div ref={mountRef} style={{ width: '100%' }} />
        </div>
      </div>
    </div>
  );
}
