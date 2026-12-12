"use client";
import Link from 'next/link';
import AppHeader from '../../../src/components/AppHeader';
import { MoreBadgeIcon } from '../../../src/components/ui/MoreIcon';

const VALUES = [
  {
    icon: 'users',
    tone: 'accent',
    title: 'Real Life First',
    body: 'The screen is only the starting point. Everything we build is designed to help you close the app and meet real neighbours outdoors, over coffee, or around a shared passion.',
  },
  {
    icon: 'shield',
    tone: 'spruce',
    title: 'Protect Leaders from Burnout',
    body: 'Co-leadership tools, 1-tap registration, and calm design mean local organisers can run thriving clubs without drowning in spreadsheets or late-night admin.',
  },
  {
    icon: 'sparkles',
    tone: 'amber',
    title: 'Free Forever for Leaders',
    body: 'Community champions should never have to pay to bring their town together. Events, RSVPs, chat, and member tools are 100% free for leaders.',
  },
  {
    icon: 'heart',
    tone: 'accent',
    title: 'Belonging Over Performance',
    body: 'Solo-friendly, beginner-friendly, zero ego. Whether it is a slow Sunday walk, a dog ramble, a craft night, or a sea swim, there is a seat at the table.',
  },
];

export default function AboutPage() {
  return (
    <div
      className="view-legal"
      style={{
        minHeight: '100dvh',
        paddingBottom: '100px',
        background: 'var(--surface-canvas)',
        color: 'var(--ink-secondary)',
      }}
    >
      <AppHeader title="Our Story" showBack={true} />

      <div style={{ maxWidth: '860px', margin: '0 auto', padding: '20px 18px 40px' }}>
        {/* Editorial Hero Banner */}
        <div
          style={{
            position: 'relative',
            borderRadius: '24px',
            overflow: 'hidden',
            minHeight: '240px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            padding: '28px 24px',
            marginBottom: '28px',
            background:
              'linear-gradient(180deg, rgba(18, 18, 18, 0.20) 0%, rgba(18, 18, 18, 0.88) 100%), url(/images/hero-home.jpg) center/cover no-repeat',
            border: '1px solid var(--hairline-border-strong)',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '12px',
            }}
          >
            <img
              src="/images/more-logo-white.webp"
              alt="More Community"
              style={{ height: '24px', display: 'block' }}
            />
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: '#E5B263',
                background: 'rgba(18, 18, 18, 0.65)',
                border: '1px solid rgba(229, 178, 99, 0.35)',
                padding: '4px 10px',
                borderRadius: '999px',
              }}
            >
              Our Story
            </span>
          </div>
          <h1
            style={{
              margin: 0,
              fontFamily: 'var(--font-heading)',
              color: '#F4F1EA',
              fontSize: 'clamp(1.75rem, 4.5vw, 2.5rem)',
              fontWeight: 700,
              lineHeight: 1.12,
            }}
          >
            From burnout to <em style={{ color: '#F27257', fontStyle: 'italic' }}>belonging.</em>
          </h1>
          <p
            style={{
              margin: '10px 0 0',
              color: 'rgba(244, 241, 234, 0.86)',
              fontSize: '0.94rem',
              maxWidth: '560px',
              lineHeight: 1.55,
            }}
          >
            Independent UK community infrastructure built in Tunbridge Wells to make showing up in real life effortless.
          </p>
        </div>

        {/* Founder's Story Card */}
        <section
          style={{
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            borderRadius: '22px',
            padding: '24px',
            marginBottom: '26px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '24px',
            alignItems: 'center',
          }}
        >
          <div>
            <div
              style={{
                borderRadius: '18px',
                overflow: 'hidden',
                background: 'linear-gradient(160deg, #F7F3EC 0%, #E7DFD2 100%)',
                border: '1px solid var(--hairline-border-strong)',
                aspectRatio: '4 / 5',
                maxHeight: '340px',
                margin: '0 auto',
              }}
            >
              <img
                src="/images/founder-alex.webp"
                alt="Alex Cole, Founder of More Community"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: 'center 14%',
                  display: 'block',
                }}
              />
            </div>
            <div style={{ marginTop: '10px', textAlign: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--ink-primary)' }}>
                Alex Cole
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--brand-accent)', fontWeight: 600 }}>
                Founder &middot; From burnout to belonging
              </div>
            </div>
          </div>

          <div style={{ lineHeight: 1.72, fontSize: '0.94rem' }}>
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.09em',
                color: 'var(--brand-secondary)',
                marginBottom: '8px',
              }}
            >
              Why More Exists
            </div>
            <p style={{ margin: '0 0 14px' }}>
              For years, I hid behind achievement, unhealthy patterns, and the noise of a life that looked functional on the outside but felt deeply disconnected underneath.
            </p>
            <p style={{ margin: '0 0 14px' }}>
              Everything changed when I stopped pushing through alone and started showing up alongside other people. Through shared outdoor challenges, honest conversation, and simple weekly walks, I found clarity, calm, and a completely different way of living.
            </p>
            <blockquote
              style={{
                margin: '18px 0',
                padding: '12px 16px',
                borderLeft: '3px solid var(--brand-accent)',
                background: 'var(--brand-accent-soft)',
                borderRadius: '0 12px 12px 0',
                fontFamily: 'var(--font-heading)',
                fontSize: '1.08rem',
                fontStyle: 'italic',
                color: 'var(--ink-primary)',
              }}
            >
              &ldquo;Life is meant to be experienced together.&rdquo;
            </blockquote>
            <p style={{ margin: 0 }}>
              <strong>More Community</strong> was built from that journey — so anyone can step outside their comfort zone, find their people locally, and belong without the noise of social media algorithms.
            </p>
          </div>
        </section>

        {/* Core Values Grid */}
        <section style={{ marginBottom: '28px' }}>
          <h2
            style={{
              fontFamily: 'var(--font-heading)',
              color: 'var(--ink-primary)',
              fontSize: '1.35rem',
              fontWeight: 700,
              margin: '0 0 14px',
            }}
          >
            What we stand for
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))',
              gap: '14px',
            }}
          >
            {VALUES.map((val) => (
              <div
                key={val.title}
                style={{
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  borderRadius: '18px',
                  padding: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <MoreBadgeIcon name={val.icon} size={20} boxSize={40} tone={val.tone} />
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--ink-primary)' }}>
                  {val.title}
                </div>
                <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.55, color: 'var(--ink-secondary)' }}>
                  {val.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* The Team & Contact */}
        <section
          style={{
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border)',
            borderRadius: '20px',
            padding: '22px',
            marginBottom: '26px',
          }}
        >
          <h2
            style={{
              fontFamily: 'var(--font-heading)',
              color: 'var(--ink-primary)',
              fontSize: '1.25rem',
              fontWeight: 700,
              margin: '0 0 14px',
            }}
          >
            The people building More
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))',
              gap: '14px',
            }}
          >
            <div
              style={{
                display: 'flex',
                gap: '12px',
                alignItems: 'flex-start',
                padding: '14px',
                borderRadius: '14px',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border)',
              }}
            >
              <img
                src="/images/founder-alex.webp"
                alt="Alex Cole"
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  objectPosition: 'center 14%',
                  background: '#EFE9DE',
                  border: '2px solid var(--brand-accent)',
                  flexShrink: 0,
                }}
              />
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--ink-primary)' }}>
                  Alex Cole
                </div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--brand-accent)', marginBottom: '4px' }}>
                  Founder &amp; CPO
                </div>
                <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: 1.5, color: 'var(--ink-secondary)' }}>
                  Mental Health First Aider, breathwork practitioner, and active group facilitator championing real-world connection.
                </p>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                gap: '12px',
                alignItems: 'flex-start',
                padding: '14px',
                borderRadius: '14px',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border)',
              }}
            >
              <img
                src="/images/founder-matt-cap.jpg"
                alt="Matt Fenton"
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  objectPosition: 'center 30%',
                  border: '2px solid var(--amber-400)',
                  flexShrink: 0,
                }}
              />
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--ink-primary)' }}>
                  Matt Fenton
                </div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--amber-400)', marginBottom: '4px' }}>
                  Technical Lead
                </div>
                <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: 1.5, color: 'var(--ink-secondary)' }}>
                  Founder of Inspired Ventures (former top-10% B Corp) and Impact Marathon Series — with 20+ years partnering with community leaders, wellness coaches, and charities to bring people together in real life, channelling £2m+ into communities worldwide. Leads the More platform so organisers spend less time on admin and more time with people.
                </p>
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: '18px',
              paddingTop: '16px',
              borderTop: '1px solid var(--hairline-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
              Want to start a local group or say hello? Email{' '}
              <a href="mailto:hello@morecommunity.co.uk" style={{ color: 'var(--brand-accent)', fontWeight: 700 }}>
                hello@morecommunity.co.uk
              </a>
            </div>
            <Link
              href="/discover"
              className="btn btn-primary interactive-press"
              style={{ padding: '9px 16px', borderRadius: '11px', fontSize: '0.84rem', fontWeight: 700, textDecoration: 'none' }}
            >
              Explore Local Clubs
            </Link>
          </div>
        </section>

        <div
          style={{
            marginTop: '24px',
            paddingTop: '18px',
            borderTop: '1px solid var(--hairline-border)',
            textAlign: 'center',
            fontSize: '0.8rem',
            color: 'var(--ink-muted)',
          }}
        >
          <p style={{ margin: '0 0 4px' }}>© 2026 More Community Ltd · Company No. 17609084 (England &amp; Wales)</p>
          <p style={{ margin: 0 }}>morecommunity.app</p>
        </div>
      </div>
    </div>
  );
}
