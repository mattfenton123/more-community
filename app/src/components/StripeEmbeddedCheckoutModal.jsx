"use client";
import React, { useEffect, useRef, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { LockSimple as Lock, WarningCircle as AlertCircle, ShieldCheck } from '@phosphor-icons/react';
import BaseModal from './ui/BaseModal';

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
 * In-app Stripe Embedded Checkout modal built on native <dialog> (<BaseModal>).
 * Uses closedby="closerequest" so stray backdrop clicks never interrupt active card entry,
 * while keeping the explicit 44x44 close button and Escape key available.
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
          try {
            checkout.destroy();
          } catch {}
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
      if (embeddedInstance) {
        try {
          embeddedInstance.destroy();
        } catch {}
      }
    };
  }, [isOpen, clientSecret, stripeAccount, sessionId, returnUrl]);

  if (!isOpen || !clientSecret) return null;

  return (
    <BaseModal
      isOpen={Boolean(isOpen && clientSecret)}
      onClose={onClose}
      size="lg"
      closedby="closerequest"
      title={title}
      subtitle={subtitle}
      icon={<Lock size={18} color="#10b981" />}
      noBodyPadding
      dialogStyle={{ width: 'min(640px, calc(100vw - 24px))' }}
      bodyStyle={{ background: '#ffffff', minHeight: '360px', position: 'relative' }}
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
            Secured by Stripe · 256-bit TLS encryption
          </span>
          <span>Card · Apple Pay · Google Pay</span>
        </div>
      }
    >
      <div style={{ padding: '16px', minHeight: '360px', position: 'relative', background: '#ffffff' }}>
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
    </BaseModal>
  );
}
