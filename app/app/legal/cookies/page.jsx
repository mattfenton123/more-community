"use client";
import React from 'react';
import AppHeader from '../../../src/components/AppHeader';

export default function CookiesPolicy() {
  return (
    <div className="view-legal" style={{ minHeight: '100dvh', paddingBottom: '100px', background: 'var(--surface-canvas)', color: 'var(--ink-secondary)' }}>
      <AppHeader title="Cookies Policy" showBack={true} />
      <div style={{ padding: '24px 20px', maxWidth: '800px', margin: '0 auto', lineHeight: '1.7', fontSize: '0.92rem' }}>
        <h1 style={{ color: 'var(--ink-primary)', fontSize: '1.75rem', fontFamily: 'var(--font-heading)', fontWeight: 800, marginBottom: '6px' }}>Cookies Policy</h1>
        <p style={{ color: 'var(--ink-muted)', fontSize: '0.82rem', marginBottom: '24px' }}>
          Last updated: April 2026 · <strong>More Community Ltd</strong> (Company No. 17609084)
        </p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '24px', marginBottom: '8px', fontWeight: 700 }}>1. What Are Cookies &amp; Local Storage?</h2>
        <p>Cookies and browser local storage are small files stored on your device to keep you signed in, remember your display preferences, and protect payment sessions. We do <strong>not</strong> run third-party advertising trackers or sell your browsing history.</p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '24px', marginBottom: '8px', fontWeight: 700 }}>2. What We Use</h2>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <li><strong>Strictly Necessary Authentication (Supabase):</strong> Keeps your session securely authenticated across page loads.</li>
          <li><strong>Payment Security (Stripe):</strong> Used by Stripe during ticket checkout and leader onboarding to prevent card fraud and verify sessions.</li>
          <li><strong>Display Preferences (Local Storage):</strong> Remembers your chosen Dark/Light theme, text size, and reduced-motion accessibility preferences.</li>
        </ul>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '24px', marginBottom: '8px', fontWeight: 700 }}>3. Managing Cookies</h2>
        <p>You can clear or block cookies at any time in your browser settings. Please note that disabling strictly necessary cookies will prevent you from staying signed in or completing Stripe ticket checkouts.</p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '24px', marginBottom: '8px', fontWeight: 700 }}>4. Contact</h2>
        <p>Questions about how we use cookies? Email <strong>hello@morecommunity.co.uk</strong>.</p>
      </div>
    </div>
  );
}
