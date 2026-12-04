"use client";
import AppHeader from '../../../src/components/AppHeader';

export default function AboutPage() {
  return (
    <div className="view-legal" style={{ minHeight: '100dvh', paddingBottom: '100px', background: 'var(--surface-canvas)', color: 'var(--ink-secondary)' }}>
      <AppHeader title="About More Community" showBack={true} />

      <div style={{ padding: '24px 20px', maxWidth: '800px', margin: '0 auto', lineHeight: 1.7, fontSize: '0.94rem' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '24px' }}>
          <div style={{ padding: '18px 28px', background: 'rgba(235, 87, 56, 0.1)', borderRadius: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <img src="/logo.png" alt="More Community" className="theme-invert" style={{ height: '32px', display: 'block' }} />
          </div>
        </div>

        <h1 style={{ fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', fontSize: '1.6rem', fontWeight: 800, marginBottom: '16px', textAlign: 'center' }}>
          Welcome to More Community.
        </h1>

        <p style={{ marginBottom: '16px' }}>
          <strong>More Community</strong> is an independent UK community platform designed to bring people together in real life. We believe that local clubs, shared interests, and face-to-face connection are the foundation of a healthy, happy town.
        </p>

        <p style={{ marginBottom: '16px' }}>
          Built in Tunbridge Wells, we give local community leaders simple tools to run, grow, and monetise their groups — without relying on social media algorithms or intrusive ads.
        </p>

        <h2 style={{ color: 'var(--ink-primary)', fontSize: '1.15rem', fontWeight: 700, marginTop: '28px', marginBottom: '10px' }}>Our Mission</h2>
        <p style={{ marginBottom: '16px' }}>
          To empower local organisers and help people find their crowd. Whether it’s a dog walk, a running club, a craft night, or a sea swim, we want to make showing up in real life effortless.
        </p>

        <h2 style={{ color: 'var(--ink-primary)', fontSize: '1.15rem', fontWeight: 700, marginTop: '28px', marginBottom: '10px' }}>Get in Touch</h2>
        <p style={{ marginBottom: '16px' }}>
          Thinking about starting a community, or have feedback on the app? Reach out to us at <strong>hello@morecommunity.co.uk</strong>.
        </p>

        <div style={{ marginTop: '40px', paddingTop: '20px', borderTop: '1px solid var(--hairline-border)', textAlign: 'center', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
          <p style={{ margin: '0 0 4px' }}>© 2026 More Community Ltd · Company No. 17609084 (England &amp; Wales)</p>
          <p style={{ margin: 0 }}>morecommunity.app</p>
        </div>
      </div>
    </div>
  );
}
