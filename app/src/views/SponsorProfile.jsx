"use client";
import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ArrowSquareOut as ExternalLink, MapPin, Target, Users, ShieldCheck, CheckCircle as CheckCircle2, Gift } from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';

export default function SponsorProfile() {
  const router = useRouter();
  const { id } = useParams();
  const { sponsors, sponsorshipAssignments, communities } = useAppContext();

  const sponsor = (sponsors || []).find((s) => s.id === id);

  useEffect(() => {
    if (!sponsor?.id) return;
    fetch('/api/public/sponsor-track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sponsorId: sponsor.id,
        eventType: 'profile_view',
        sourcePath: `/sponsors/${sponsor.id}`,
      }),
    }).catch(() => {});
  }, [sponsor?.id]);

  if (!sponsor) {
    return (
      <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--ink-primary)', minHeight: '60vh' }}>
        <p style={{ marginBottom: '14px', fontSize: '1rem', fontWeight: 700 }}>Sponsor not found</p>
        <button
          type="button"
          onClick={() => router.back()}
          className="btn btn-outline"
          style={{ padding: '8px 16px', borderRadius: '10px' }}
        >
          Go Back
        </button>
      </div>
    );
  }

  const heroImage =
    sponsor.hero_image ||
    sponsor.heroImage ||
    'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80';
  const industry = sponsor.category || sponsor.industry || '';
  const supportStatement =
    sponsor.community_support_statement ||
    sponsor.communitySupportStatement ||
    `${sponsor.name} proudly backs local grassroots communities on More Community.`;
  const ctaUrl = sponsor.cta_url || sponsor.url || '';
  const ctaText = sponsor.cta_text || 'Visit Website';

  const sponsoredCommunities = (sponsorshipAssignments || [])
    .filter((a) => a.sponsor_id === id && a.target_type === 'community')
    .map((a) => (communities || []).find((c) => c.id === a.target_id))
    .filter(Boolean);

  const isRegionalSponsor = (sponsorshipAssignments || []).some(
    (a) => a.sponsor_id === id && (a.target_type === 'region' || a.target_type === 'global')
  );

  const trackClick = (eventType) => {
    fetch('/api/public/sponsor-track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sponsorId: sponsor.id,
        eventType,
        sourcePath: `/sponsors/${sponsor.id}`,
      }),
    }).catch(() => {});
  };

  return (
    <div style={{ paddingBottom: '88px', minHeight: '100dvh', background: 'var(--surface-canvas)', color: 'var(--ink-primary)' }}>
      {/* Hero */}
      <div style={{ position: 'relative', height: '250px' }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url(${heroImage})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(18, 18, 18, 0.25) 0%, rgba(18, 18, 18, 0.9) 100%)' }} />
        </div>

        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Go back"
          className="interactive-press"
          style={{
            position: 'absolute',
            top: '20px',
            left: '20px',
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            background: 'rgba(0,0,0,0.55)',
            backdropFilter: 'blur(10px)',
            border: '1px solid rgba(255,255,255,0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#FFFFFF',
            cursor: 'pointer',
            zIndex: 10,
          }}
        >
          <ArrowLeft size={20} />
        </button>

        {sponsor.tier === 'Headline' && (
          <div
            style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              padding: '6px 14px',
              borderRadius: '99px',
              background: 'rgba(234,179,8,0.22)',
              border: '1px solid rgba(234,179,8,0.55)',
              color: '#fef08a',
              fontSize: '0.73rem',
              fontWeight: 800,
              backdropFilter: 'blur(10px)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Target size={14} /> HEADLINE PARTNER
          </div>
        )}

        <div style={{ position: 'absolute', bottom: '20px', left: '20px', right: '20px', maxWidth: '720px', margin: '0 auto', display: 'flex', gap: '16px', alignItems: 'flex-end' }}>
          <div style={{ width: '78px', height: '78px', borderRadius: '18px', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', border: '3px solid rgba(255,255,255,0.2)', boxShadow: '0 8px 24px rgba(0,0,0,0.4)', flexShrink: 0 }}>
            <img src={sponsor.logo} alt={sponsor.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
          <div style={{ flex: 1, paddingBottom: '4px', minWidth: 0 }}>
            <h1 style={{ margin: '0 0 4px 0', fontSize: '1.55rem', fontWeight: 800, color: '#FFFFFF', fontFamily: 'var(--font-heading)' }}>
              {sponsor.name}
            </h1>
            <div style={{ display: 'flex', gap: '12px', fontSize: '0.84rem', color: 'rgba(255,255,255,0.85)', flexWrap: 'wrap' }}>
              {industry && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Target size={13} /> {industry}
                </span>
              )}
              {sponsor.location && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <MapPin size={13} /> {sponsor.location}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: '720px', margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Exclusive Member Offer / Perk Card */}
        {sponsor.perk && (
          <div
            style={{
              background: 'rgba(245, 158, 11, 0.1)',
              border: '1.5px solid rgba(245, 158, 11, 0.35)',
              borderRadius: '18px',
              padding: '18px 20px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', color: '#d97706', fontWeight: 800, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              <Gift size={16} /> Member Offer
            </div>
            <p style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.5 }}>
              {sponsor.perk}
            </p>
            {ctaUrl && (
              <a
                href={ctaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackClick('perk_click')}
                className="btn btn-primary interactive-press"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginTop: '12px',
                  padding: '9px 16px',
                  borderRadius: '10px',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                {ctaText} <ExternalLink size={14} />
              </a>
            )}
          </div>
        )}

        {/* About */}
        <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '18px', padding: '20px' }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 800, margin: '0 0 10px 0', color: 'var(--ink-primary)', fontFamily: 'var(--font-heading)' }}>
            About {sponsor.name}
          </h2>
          {sponsor.tagline && (
            <p style={{ color: 'var(--brand-accent)', fontSize: '0.9rem', fontWeight: 700, margin: '0 0 8px 0' }}>
              {sponsor.tagline}
            </p>
          )}
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.94rem', lineHeight: 1.6, margin: 0 }}>
            {sponsor.bio || supportStatement}
          </p>
          {ctaUrl && !sponsor.perk && (
            <a
              href={ctaUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackClick('website_click')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--brand-accent)', textDecoration: 'none', fontWeight: 700, fontSize: '0.9rem', marginTop: '14px' }}
            >
              {ctaText} <ExternalLink size={15} />
            </a>
          )}
        </div>

        {/* Community Commitment */}
        <div style={{ background: 'var(--brand-accent-soft)', border: '1px solid var(--hairline-border-strong)', borderRadius: '18px', padding: '18px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--brand-accent)' }}>
            <ShieldCheck size={19} />
            <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0 }}>Community Commitment</h3>
          </div>
          <p style={{ color: 'var(--ink-primary)', fontSize: '0.92rem', lineHeight: 1.55, margin: 0 }}>
            {supportStatement}
          </p>
        </div>

        {/* Supported Communities */}
        {sponsoredCommunities.length > 0 && (
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 12px 0', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'var(--font-heading)' }}>
              <Users size={18} color="var(--brand-accent)" /> Clubs Backed by {sponsor.name}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {sponsoredCommunities.map((c) => (
                <div
                  key={c.id}
                  onClick={() => router.push(`/community/${c.id}`)}
                  className="interactive-press"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    padding: '14px',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border)',
                    borderRadius: '16px',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ width: '48px', height: '48px', borderRadius: '12px', overflow: 'hidden', flexShrink: 0 }}>
                    <img src={c.image} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h4 style={{ margin: '0 0 2px 0', fontSize: '0.96rem', color: 'var(--ink-primary)' }}>{c.name}</h4>
                    <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{c.members ?? c.metrics?.members ?? 1} members</span>
                  </div>
                  <div style={{ padding: '6px 12px', background: 'var(--surface-elevated)', borderRadius: '99px', fontSize: '0.75rem', fontWeight: 700, color: 'var(--brand-accent)' }}>
                    View Club
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {isRegionalSponsor && (
          <div style={{ textAlign: 'center', padding: '22px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.28)', borderRadius: '18px' }}>
            <CheckCircle2 size={30} color="#d97706" style={{ margin: '0 auto 10px' }} />
            <h4 style={{ margin: '0 0 6px 0', color: 'var(--ink-primary)', fontSize: '1.05rem', fontWeight: 800 }}>
              Town-Wide Community Supporter
            </h4>
            <p style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: '0.88rem', lineHeight: 1.5 }}>
              {sponsor.name} helps keep local clubs across the area open, free, and welcoming for everyone.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
