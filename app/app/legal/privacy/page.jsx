"use client";
import React from 'react';
import AppHeader from '../../../src/components/AppHeader';

export default function PrivacyPolicy() {
  return (
    <div className="view-legal" style={{ minHeight: '100dvh', paddingBottom: '100px', background: 'var(--surface-canvas)', color: 'var(--ink-secondary)' }}>
      <AppHeader title="Privacy Policy" showBack={true} />
      <div style={{ padding: '24px 20px', maxWidth: '800px', margin: '0 auto', lineHeight: '1.7', fontSize: '0.92rem' }}>
        <h1 style={{ color: 'var(--ink-primary)', fontSize: '1.75rem', fontFamily: 'var(--font-heading)', fontWeight: 800, marginBottom: '6px' }}>Privacy Policy</h1>
        <p style={{ color: 'var(--ink-muted)', fontSize: '0.82rem', marginBottom: '24px' }}>
          Last updated: April 2026 · Data Controller: <strong>More Community Ltd</strong> (Company No. 17609084, England &amp; Wales)
        </p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '24px', marginBottom: '8px', fontWeight: 700 }}>1. Who We Are</h2>
        <p><strong>More Community Ltd</strong> (Company No. 17609084) is the data controller responsible for your personal data when you use <strong>morecommunity.app</strong>. If you have any questions about this policy or your privacy rights, contact us at <strong>hello@morecommunity.co.uk</strong>.</p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '24px', marginBottom: '8px', fontWeight: 700 }}>2. Data We Collect</h2>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <li><strong>Identity &amp; Profile Data:</strong> Your display name, profile photo, bio, home town/region, interests, and communities joined.</li>
          <li><strong>Contact Data:</strong> Your email address (used for account authentication, ticket confirmations, and essential event updates).</li>
          <li><strong>Activity &amp; Event Data:</strong> Event RSVPs, check-ins, community posts, event discussions, and direct messages you choose to send.</li>
          <li><strong>Payment Metadata:</strong> Ticket payment status and Stripe transaction IDs. We never see or store your card numbers — Stripe processes all card payments securely.</li>
          <li><strong>Optional Location Data:</strong> Only used when you explicitly tap GPS check-in at a venue or filter nearby communities.</li>
        </ul>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '24px', marginBottom: '8px', fontWeight: 700 }}>3. How &amp; Why We Use Your Data</h2>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <li><strong>Contract:</strong> To provide your account, process RSVPs, deliver event tickets, and enable community chat.</li>
          <li><strong>Legitimate Interests:</strong> To recommend relevant local communities and events, prevent spam/abuse, and keep meetups safe.</li>
          <li><strong>Legal Obligation:</strong> To comply with UK statutory, tax, or law-enforcement requirements.</li>
        </ul>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '24px', marginBottom: '8px', fontWeight: 700 }}>4. Trusted Sub-Processors</h2>
        <p>We only share data with essential infrastructure partners under strict data-processing agreements:</p>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
          <li><strong>Supabase (EU-West / Ireland):</strong> Authentication, database, and file storage.</li>
          <li><strong>Stripe:</strong> Payment processing and Stripe Connect payouts for Community Leaders.</li>
          <li><strong>Vercel:</strong> Application hosting and edge delivery.</li>
          <li><strong>Google Gemini:</strong> Optional AI search and leader event-drafting assistance (no personal payment data is shared).</li>
        </ul>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '24px', marginBottom: '8px', fontWeight: 700 }}>5. Retention &amp; Your UK GDPR Rights</h2>
        <p>We keep your account data while your account is active. You can export your profile data or permanently delete your account at any time in <strong>Settings → Privacy &amp; Security</strong>, or by emailing <strong>hello@morecommunity.co.uk</strong>. Under UK GDPR, you have the right to access, rectify, erase, restrict, or port your personal data, and the right to lodge a complaint with the Information Commissioner’s Office (<strong>ico.org.uk</strong>).</p>
      </div>
    </div>
  );
}
