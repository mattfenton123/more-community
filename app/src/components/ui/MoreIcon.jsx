"use client";
import React from 'react';

/**
 * More Community — Campfire Duotone Signature Icon System
 *
 * Uses CSS semantic brand tokens (`--brand-accent`, `--brand-secondary`, `--amber-400`)
 * so every icon adapts automatically across Gallery Dark, Campfire & Spruce Light,
 * and any future palette refinements.
 */

const TONE_MAP = {
  accent: {
    wash: 'var(--brand-accent-soft)',
    dot: 'var(--amber-400)',
    solid: 'var(--brand-accent)',
  },
  spruce: {
    wash: 'var(--brand-secondary-soft)',
    dot: 'var(--amber-400)',
    solid: 'var(--brand-secondary)',
  },
  amber: {
    wash: 'var(--amber-soft)',
    dot: 'var(--brand-accent)',
    solid: 'var(--amber-400)',
  },
  neutral: {
    wash: 'var(--hairline-border)',
    dot: 'var(--brand-accent)',
    solid: 'currentColor',
  },
};

function renderGlyph(name, { active = false, tone = 'accent' }) {
  const t = TONE_MAP[tone] || TONE_MAP.accent;
  const sw = active ? 2.15 : 1.85;
  const wash = active ? 'var(--brand-accent-soft)' : t.wash;
  const accentDot = active ? t.solid : t.dot;

  switch (name) {
    /* ===== PRIMARY NAVIGATION ===== */
    case 'home':
      return (
        <>
          <path
            d="M4 11.2 12 4.2l8 7V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7.8Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="12" cy="14" r="2.2" fill={accentDot} stroke="none" />
        </>
      );

    case 'discover':
    case 'compass':
      return (
        <>
          <circle cx="12" cy="12" r="8.8" fill={wash} strokeWidth={sw} />
          <polygon
            points="15.8,8.2 13.6,13.6 8.2,15.8 10.4,10.4"
            fill={accentDot}
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </>
      );

    case 'events':
    case 'calendar':
      return (
        <>
          <rect x="3.5" y="5" width="17" height="15.5" rx="3.2" fill={wash} strokeWidth={sw} />
          <path d="M3.5 9.8h17M8 3.2v3M16 3.2v3" strokeWidth={sw} />
          <circle cx="12" cy="14.8" r="2.1" fill={accentDot} stroke="none" />
        </>
      );

    case 'chat':
      return (
        <>
          <path
            d="M4.5 6.8a2.8 2.8 0 0 1 2.8-2.8h9.4a2.8 2.8 0 0 1 2.8 2.8v6.6a2.8 2.8 0 0 1-2.8 2.8H10.2L5.5 19.8v-3.6h-.2a2.8 2.8 0 0 1-.8-2.8V6.8Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="9.2" cy="10.2" r="1.2" fill={accentDot} stroke="none" />
          <circle cx="12" cy="10.2" r="1.2" fill={accentDot} stroke="none" />
          <circle cx="14.8" cy="10.2" r="1.2" fill={accentDot} stroke="none" />
        </>
      );

    case 'leader':
    case 'crown':
      return (
        <>
          <path
            d="M4.5 17.5 3.2 8.2l4.8 3.3L12 5.2l4 6.3 4.8-3.3-1.3 9.3a1.5 1.5 0 0 1-1.5 1.3H6a1.5 1.5 0 0 1-1.5-1.3Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="12" cy="4.2" r="1.4" fill={t.dot} stroke="none" />
        </>
      );

    case 'admin':
    case 'shield':
      return (
        <>
          <path
            d="M12 3.2 19.2 6v5.7c0 4.6-3 8.1-7.2 9.1-4.2-1-7.2-4.5-7.2-9.1V6L12 3.2Z"
            fill={active ? 'var(--brand-secondary-soft)' : 'var(--brand-secondary-soft)'}
            strokeWidth={sw}
          />
          <path d="m9 12.2 2.1 2.1 4.2-4.3" stroke={t.dot} strokeWidth="2.15" />
        </>
      );

    case 'profile':
    case 'user':
      return (
        <>
          <circle cx="12" cy="8.4" r="3.6" fill={wash} strokeWidth={sw} />
          <path d="M5 19.6c.4-3.3 3.2-5.1 7-5.1s6.6 1.8 7 5.1" strokeWidth={sw} />
          <circle cx="16.2" cy="6" r="1.3" fill={accentDot} stroke="none" />
        </>
      );

    /* ===== DISCOVER, PITCH & PARTNER CATEGORIES ===== */
    case 'all':
    case 'grid':
      return (
        <>
          <rect x="3.5" y="3.5" width="7" height="7" rx="2" fill={wash} strokeWidth={sw} />
          <rect x="13.5" y="3.5" width="7" height="7" rx="2" fill={wash} strokeWidth={sw} />
          <rect x="3.5" y="13.5" width="7" height="7" rx="2" fill={wash} strokeWidth={sw} />
          <rect x="13.5" y="13.5" width="7" height="7" rx="2" fill={accentDot} stroke="none" />
        </>
      );

    case 'sparkles':
      return (
        <>
          <path
            d="M12 3.5 14 9l5.5 2-5.5 2-2 5.5-2-5.5L4.5 11 10 9l2-5.5Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="18.2" cy="6.2" r="1.5" fill={t.dot} stroke="none" />
          <circle cx="6.2" cy="17.8" r="1.2" fill={t.dot} stroke="none" />
        </>
      );

    case 'heart':
      return (
        <>
          <path
            d="M12 20s-7.2-4.6-7.2-9.6A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.2 3.2C19.2 15.4 12 20 12 20Z"
            fill={active ? 'currentColor' : wash}
            strokeWidth={sw}
          />
          {!active && <circle cx="12" cy="11.8" r="1.7" fill={t.dot} stroke="none" />}
        </>
      );

    case 'pin':
      return (
        <>
          <path
            d="M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 1 1 13 0c0 5.6-6.5 11-6.5 11Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="12" cy="10" r="2.3" fill={accentDot} stroke="none" />
        </>
      );

    case 'walk':
      return (
        <>
          <circle cx="13.5" cy="5.2" r="2" fill={t.dot} stroke="currentColor" strokeWidth="1.6" />
          <path d="M9 20l2-5.4 2.5 2V20M11 10.6l-2 3.8M11 10.6l3 2 3-1" strokeWidth={sw} />
          <path d="M4.5 20h15" stroke="var(--brand-secondary)" strokeOpacity="0.5" strokeWidth="1.6" />
        </>
      );

    case 'paw':
      return (
        <>
          <ellipse cx="12" cy="15.2" rx="4.2" ry="3.2" fill={wash} strokeWidth={sw} />
          <circle cx="7" cy="10.2" r="1.45" fill={t.dot} stroke="currentColor" strokeWidth="1.35" />
          <circle cx="10.4" cy="8" r="1.45" fill={t.dot} stroke="currentColor" strokeWidth="1.35" />
          <circle cx="13.8" cy="8" r="1.45" fill={t.dot} stroke="currentColor" strokeWidth="1.35" />
          <circle cx="17" cy="10.2" r="1.45" fill={t.dot} stroke="currentColor" strokeWidth="1.35" />
        </>
      );

    case 'run':
      return (
        <>
          <circle cx="15" cy="5.4" r="2" fill={t.dot} stroke="currentColor" strokeWidth="1.6" />
          <path d="M7.2 19.2 10.4 14.6l2.6 1.6-1.8 3.8M9.6 11.4l3.5-2.4 3.2 2.2 2.4-.8" strokeWidth={sw} />
          <path d="M4 13h3.2M3.2 16h2.4" stroke={t.dot} strokeWidth="1.8" />
        </>
      );

    case 'wellness':
    case 'breath':
      return (
        <>
          <path
            d="M4.2 14.5c3.5-5 12.1-5 15.6 0-3.5 4.4-12.1 4.4-15.6 0Z"
            fill="var(--brand-secondary-soft)"
            strokeWidth={sw}
          />
          <path d="M12 4.5c2 2.2 2 4.3 0 6-2-1.7-2-3.8 0-6Z" fill={wash} strokeWidth={sw} />
          <circle cx="12" cy="14.5" r="2" fill={t.dot} stroke="none" />
        </>
      );

    case 'trail':
    case 'adventure':
      return (
        <>
          <path
            d="M3.2 19 8.6 9.6l4 5.8 3.4-4.8 4.8 8.4H3.2Z"
            fill="var(--brand-secondary-soft)"
            strokeWidth={sw}
          />
          <circle cx="17.2" cy="6.2" r="2.1" fill={t.dot} stroke="none" />
        </>
      );

    case 'volunteering':
    case 'heartHand':
      return (
        <>
          <path
            d="M12 18.8s-6.4-4.1-6.4-8.4A3.8 3.8 0 0 1 12 7.6a3.8 3.8 0 0 1 6.4 2.8c0 4.3-6.4 8.4-6.4 8.4Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="12" cy="11.4" r="1.7" fill={t.dot} stroke="none" />
          <path d="M6.5 20.5h11" stroke="var(--brand-secondary)" strokeWidth="1.7" />
        </>
      );

    case 'palette':
    case 'creative':
      return (
        <>
          <circle cx="12" cy="12" r="8.6" fill={wash} strokeWidth={sw} />
          <circle cx="9" cy="10" r="1.4" fill="var(--brand-accent)" stroke="none" />
          <circle cx="13.8" cy="8.8" r="1.4" fill="var(--amber-400)" stroke="none" />
          <circle cx="15.2" cy="13.5" r="1.4" fill="var(--brand-secondary)" stroke="none" />
        </>
      );

    case 'briefcase':
    case 'business':
      return (
        <>
          <rect x="3.5" y="7.5" width="17" height="12" rx="2.8" fill={wash} strokeWidth={sw} />
          <path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5" strokeWidth={sw} />
          <circle cx="12" cy="13.5" r="1.7" fill={t.dot} stroke="none" />
        </>
      );

    case 'coffee':
      return (
        <>
          <path
            d="M4.2 9.2h10.8v5.8a4.8 4.8 0 0 1-4.8 4.8H9a4.8 4.8 0 0 1-4.8-4.8V9.2Z"
            fill={wash}
            strokeWidth={sw}
          />
          <path d="M15 10.4h2.1a2.3 2.3 0 0 1 0 4.6H15" strokeWidth={sw} />
          <path d="M7.8 4.6c0 1 .9 1.4.9 2.4M11.4 4.6c0 1 .9 1.4.9 2.4" stroke={t.dot} strokeWidth="1.8" />
        </>
      );

    case 'pub':
    case 'utensils':
      return (
        <>
          <path
            d="M5.5 7.5h9.5v9.5a3 3 0 0 1-3 3H8.5a3 3 0 0 1-3-3V7.5Z"
            fill={wash}
            strokeWidth={sw}
          />
          <path d="M15 9.5h2.2a2.2 2.2 0 0 1 0 4.4H15" strokeWidth={sw} />
          <path d="M6 7.5a2.5 2.5 0 0 1 4.2-1.8A2.8 2.8 0 0 1 15 7.5" stroke={t.dot} strokeWidth="1.8" />
        </>
      );

    case 'book':
      return (
        <>
          <path
            d="M4 6.5a2.5 2.5 0 0 1 2.5-2.5H12v15.5H6.5A2.5 2.5 0 0 0 4 21V6.5Z"
            fill={wash}
            strokeWidth={sw}
          />
          <path
            d="M20 6.5A2.5 2.5 0 0 0 17.5 4H12v15.5h5.5A2.5 2.5 0 0 1 20 21V6.5Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="16" cy="9.5" r="1.4" fill={t.dot} stroke="none" />
        </>
      );

    case 'dice':
    case 'games':
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="3.5" fill={wash} strokeWidth={sw} />
          <circle cx="9" cy="9" r="1.35" fill={t.dot} stroke="none" />
          <circle cx="15" cy="9" r="1.35" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.35" fill="currentColor" stroke="none" />
          <circle cx="9" cy="15" r="1.35" fill="currentColor" stroke="none" />
          <circle cx="15" cy="15" r="1.35" fill={t.dot} stroke="none" />
        </>
      );

    case 'music':
      return (
        <>
          <circle cx="8" cy="17.2" r="2.8" fill={wash} strokeWidth={sw} />
          <circle cx="17" cy="15.4" r="2.6" fill={t.dot} stroke="currentColor" strokeWidth="1.5" />
          <path d="M10.8 17.2V6.5l8.8-2v10.9" strokeWidth={sw} />
        </>
      );

    case 'dumbbell':
    case 'fitness':
      return (
        <>
          <rect x="3.5" y="8" width="3.5" height="8" rx="1.2" fill={wash} strokeWidth={sw} />
          <rect x="17" y="8" width="3.5" height="8" rx="1.2" fill={wash} strokeWidth={sw} />
          <path d="M7 12h10" strokeWidth={sw} />
          <circle cx="12" cy="12" r="1.5" fill={t.dot} stroke="none" />
        </>
      );

    case 'shop':
    case 'bag':
      return (
        <>
          <path
            d="M5.5 8.5h13l-1 11.2a2 2 0 0 1-2 1.8h-7a2 2 0 0 1-2-1.8l-1-11.2Z"
            fill={wash}
            strokeWidth={sw}
          />
          <path d="M9 8.5V6.8a3 3 0 0 1 6 0v1.7" strokeWidth={sw} />
          <circle cx="12" cy="14" r="1.6" fill={t.dot} stroke="none" />
        </>
      );

    case 'building':
      return (
        <>
          <rect x="4.5" y="4" width="15" height="16.5" rx="2.5" fill={wash} strokeWidth={sw} />
          <path d="M9 9h2M13 9h2M9 13h2M13 13h2" strokeWidth={sw} />
          <rect x="10.2" y="16.5" width="3.6" height="4" rx="0.8" fill={t.dot} stroke="none" />
        </>
      );

    /* ===== TRUST, EVENTS & LEADER TOOLS ===== */
    case 'clock':
      return (
        <>
          <circle cx="12" cy="12" r="8.8" fill={wash} strokeWidth={sw} />
          <path d="M12 7.5V12l3.2 2" strokeWidth={sw} />
          <circle cx="12" cy="12" r="1.5" fill={t.dot} stroke="none" />
        </>
      );

    case 'users':
      return (
        <>
          <circle cx="9.2" cy="8.5" r="3.2" fill={wash} strokeWidth={sw} />
          <path d="M3.8 19.2c.2-2.9 2.5-4.6 5.4-4.6s5.2 1.7 5.4 4.6" strokeWidth={sw} />
          <circle cx="16.6" cy="9.6" r="2.4" fill="var(--amber-soft)" strokeWidth="1.7" />
          <path d="M16.6 14.8c2.1 0 3.7 1.2 3.9 3.4" strokeWidth="1.7" />
        </>
      );

    case 'car':
      return (
        <>
          <path d="M4.8 13 6.6 8h10.8l1.8 5" fill={wash} strokeWidth={sw} />
          <rect x="3.5" y="12.5" width="17" height="5.5" rx="2.2" fill={wash} strokeWidth={sw} />
          <circle cx="7.5" cy="18" r="1.6" fill={t.dot} stroke="currentColor" strokeWidth="1.5" />
          <circle cx="16.5" cy="18" r="1.6" fill={t.dot} stroke="currentColor" strokeWidth="1.5" />
        </>
      );

    case 'ticket':
      return (
        <>
          <path
            d="M3.5 8.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v1.8a1.7 1.7 0 0 0 0 3.4v1.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-1.8a1.7 1.7 0 0 0 0-3.4V8.5Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="12" cy="12" r="1.6" fill={t.dot} stroke="none" />
        </>
      );

    case 'qr':
      return (
        <>
          <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.6" fill={wash} strokeWidth={sw} />
          <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.6" fill={wash} strokeWidth={sw} />
          <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.6" fill={wash} strokeWidth={sw} />
          <circle cx="17.2" cy="17.2" r="2.4" fill={t.dot} stroke="none" />
        </>
      );

    case 'store':
      return (
        <>
          <path d="M4 9.5 5.8 5h12.4L20 9.5" fill={wash} strokeWidth={sw} />
          <path
            d="M5.2 9.5v9.5a1.5 1.5 0 0 0 1.5 1.5h10.6a1.5 1.5 0 0 0 1.5-1.5V9.5"
            fill={wash}
            strokeWidth={sw}
          />
          <path d="M3.5 9.5h17" strokeWidth={sw} />
          <circle cx="12" cy="15" r="2" fill={t.dot} stroke="none" />
        </>
      );

    case 'workshop':
    case 'award':
      return (
        <>
          <circle cx="12" cy="9.2" r="5.5" fill={wash} strokeWidth={sw} />
          <path d="M8.8 14.2 7.5 20.5 12 18.2l4.5 2.3-1.3-6.3" strokeWidth={sw} />
          <circle cx="12" cy="9.2" r="1.8" fill={t.dot} stroke="none" />
        </>
      );

    case 'bell':
      return (
        <>
          <path
            d="M6.5 15.5V10a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5l1.5-2Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="12" cy="19.6" r="1.5" fill={t.dot} stroke="none" />
        </>
      );

    case 'flame':
      return (
        <>
          <path
            d="M12 3c2.5 3.2 6 6.2 6 10.2A6 6 0 1 1 6 13.2c0-2.2 1-4.3 2.5-6 .2 1.8 1.4 2.8 2.5 2.8C12 8.2 11.4 5 12 3Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="12" cy="14.5" r="2" fill={t.dot} stroke="none" />
        </>
      );

    case 'bulb':
      return (
        <>
          <path
            d="M8.5 13.8A5.5 5.5 0 1 1 15.5 13.8c-.7.7-1.1 1.6-1.2 2.7H9.7c-.1-1.1-.5-2-1.2-2.7Z"
            fill={wash}
            strokeWidth={sw}
          />
          <path d="M9.5 17h5M10 19.6h4" strokeWidth={sw} />
          <circle cx="12" cy="10" r="1.6" fill={t.dot} stroke="none" />
        </>
      );

    case 'chart':
      return (
        <>
          <rect x="4" y="13" width="3.6" height="7" rx="1.1" fill={wash} strokeWidth={sw} />
          <rect x="10.2" y="9" width="3.6" height="11" rx="1.1" fill={wash} strokeWidth={sw} />
          <rect x="16.4" y="5" width="3.6" height="15" rx="1.1" fill="var(--amber-soft)" strokeWidth={sw} />
        </>
      );

    case 'trophy':
      return (
        <>
          <path d="M7 4.5h10v5a5 5 0 0 1-10 0v-5Z" fill={wash} strokeWidth={sw} />
          <path d="M7 6.5H4.5a2 2 0 0 0 0 4H7M17 6.5h2.5a2 2 0 0 1 0 4H17M12 14.5v4.5M8.5 19.5h7" strokeWidth={sw} />
          <circle cx="12" cy="9.2" r="1.5" fill={t.dot} stroke="none" />
        </>
      );

    default:
      return (
        <>
          <path
            d="M12 3.5 14 9l5.5 2-5.5 2-2 5.5-2-5.5L4.5 11 10 9l2-5.5Z"
            fill={wash}
            strokeWidth={sw}
          />
          <circle cx="18.2" cy="6.2" r="1.4" fill={t.dot} stroke="none" />
        </>
      );
  }
}

export default function MoreIcon({
  name = 'sparkles',
  size = 20,
  active = false,
  tone = 'accent',
  color,
  className = '',
  style,
  ...rest
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke={color || 'currentColor'}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={['more-icon', className].filter(Boolean).join(' ')}
      style={{ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle', ...style }}
      {...rest}
    >
      {renderGlyph(name, { active, tone })}
    </svg>
  );
}

/**
 * Tactile squircle emblem container for category cards, modal headers, and feature badges.
 */
export function MoreBadgeIcon({
  name = 'sparkles',
  size = 20,
  boxSize = 40,
  tone = 'accent',
  className = '',
  style,
}) {
  return (
    <span
      className={['more-badge-icon', `more-badge-icon--${tone}`, className].filter(Boolean).join(' ')}
      style={{ width: `${boxSize}px`, height: `${boxSize}px`, ...style }}
      aria-hidden="true"
    >
      <MoreIcon name={name} size={size} tone={tone} />
    </span>
  );
}
