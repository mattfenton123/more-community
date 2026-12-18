"use client";
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { CaretRight as ChevronRight, Sparkle as Sparkles } from '@phosphor-icons/react';

function fireSponsorTrack({ sponsorId, eventType, communityId, sourcePath }) {
  if (!sponsorId || !eventType || typeof window === 'undefined') return;
  try {
    fetch('/api/public/sponsor-track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        sponsorId,
        eventType,
        communityId: communityId || null,
        sourcePath: sourcePath || window.location.pathname,
      }),
    }).catch(() => {});
  } catch {}
}

/**
 * Clean, editorial sponsor exposure card used on Event Detail pages (/events/[id])
 * and Multi-Chapter Network Hubs (/network/[id]), with automatic impression & click tracking.
 */
export default function SponsorExposureStrip({
  sponsorsList = [],
  communityId = null,
  sourcePath = '',
  variant = 'event', // 'event' | 'network'
  headingLabel = '',
}) {
  const router = useRouter();
  const trackedImpressionsRef = useRef(new Set());

  useEffect(() => {
    (sponsorsList || []).forEach((sp) => {
      if (!sp?.id || trackedImpressionsRef.current.has(sp.id)) return;
      trackedImpressionsRef.current.add(sp.id);
      fireSponsorTrack({
        sponsorId: sp.id,
        eventType: 'badge_impression',
        communityId,
        sourcePath,
      });
    });
  }, [sponsorsList, communityId, sourcePath]);

  if (!Array.isArray(sponsorsList) || sponsorsList.length === 0) return null;

  const isNetwork = variant === 'network';
  const titleText =
    headingLabel ||
    (isNetwork
      ? sponsorsList.length > 1
        ? 'Official Network Partners'
        : 'Official Network Partner'
      : sponsorsList.length > 1
        ? 'Supported by Local Partners'
        : 'Supported by');

  return (
    <section
      aria-label={titleText}
      style={{
        marginTop: isNetwork ? '0' : '18px',
        marginBottom: isNetwork ? '24px' : '18px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          marginBottom: '10px',
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: isNetwork ? '0.76rem' : '0.72rem',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: '#d97706',
          }}
        >
          <Sparkles size={13} weight="fill" />
          <span>{titleText}</span>
        </div>
        <span
          style={{
            fontSize: '0.66rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            color: 'var(--ink-muted)',
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border)',
            padding: '2px 8px',
            borderRadius: '999px',
          }}
        >
          Paid Partner
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            isNetwork && sponsorsList.length > 1 ? 'repeat(auto-fit, minmax(280px, 1fr))' : '1fr',
          gap: '10px',
        }}
      >
        {sponsorsList.map((sponsor) => {
          const roleLabel =
            sponsor._roleLabel ||
            (isNetwork
              ? 'Official Network Partner'
              : sponsor._targetType === 'region' || sponsor._targetType === 'global'
                ? 'Town Spotlight'
                : sponsor.tier === 'Headline'
                  ? 'Club Headline Partner'
                  : 'Club Supporter');
          const perkText = sponsor.perk || sponsor.offer || '';

          return (
            <button
              key={sponsor.id}
              type="button"
              onClick={() => {
                fireSponsorTrack({
                  sponsorId: sponsor.id,
                  eventType: perkText ? 'perk_click' : 'profile_view',
                  communityId,
                  sourcePath,
                });
                router.push(`/sponsors/${sponsor.id}`);
              }}
              className="interactive-press"
              style={{
                width: '100%',
                textAlign: 'left',
                background: isNetwork
                  ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, var(--surface-card) 65%)'
                  : 'var(--surface-card)',
                border: isNetwork
                  ? '1px solid rgba(245, 158, 11, 0.34)'
                  : '1px solid var(--hairline-border-strong)',
                borderRadius: '16px',
                padding: isNetwork ? '16px 18px' : '13px 15px',
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: isNetwork ? '58px' : '48px',
                  height: isNetwork ? '58px' : '48px',
                  borderRadius: '12px',
                  background: '#FFFFFF',
                  border: '1px solid var(--hairline-border)',
                  overflow: 'hidden',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '4px',
                }}
              >
                {sponsor.logo ? (
                  <img
                    src={sponsor.logo}
                    alt={sponsor.name}
                    loading="lazy"
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <span style={{ fontWeight: 800, fontSize: '1rem', color: '#1C1915' }}>
                    {String(sponsor.name || 'P').charAt(0).toUpperCase()}
                  </span>
                )}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: 'var(--brand-accent)',
                    marginBottom: '2px',
                  }}
                >
                  {roleLabel}
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: isNetwork ? '1.05rem' : '0.96rem',
                    fontWeight: 800,
                    color: 'var(--ink-primary)',
                    lineHeight: 1.25,
                  }}
                >
                  {sponsor.name}
                </div>
                {perkText ? (
                  <div
                    style={{
                      fontSize: '0.8rem',
                      color: '#d97706',
                      fontWeight: 700,
                      marginTop: '3px',
                      lineHeight: 1.35,
                    }}
                  >
                    🎁 {perkText}
                  </div>
                ) : sponsor.tagline || sponsor.bio ? (
                  <div
                    style={{
                      fontSize: '0.79rem',
                      color: 'var(--ink-secondary)',
                      marginTop: '2px',
                      lineHeight: 1.35,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {sponsor.tagline || sponsor.bio}
                  </div>
                ) : null}
              </div>

              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  color: 'var(--brand-accent)',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                <span>{perkText ? 'Claim perk' : 'View'}</span>
                <ChevronRight size={14} />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
