"use client";
import { useState, useEffect, useMemo } from 'react';
import {
  MagnifyingGlass as Search,
  Sparkle as Sparkles,
  ArrowRight,
  Question as HelpCircle,
  CheckCircle as CheckCircle2,
  Lightning as Zap,
} from '@phosphor-icons/react';
import BaseModal from '../ui/BaseModal';
import { getEnabledModules } from '../../lib/communityExtras';

const LEADER_GUIDES = [
  {
    id: 'waiver',
    icon: '🛡️',
    title: 'Set up a Digital Member Waiver & ICE Contact',
    keywords: ['waiver', 'safety', 'liability', 'cold water', 'ice', 'emergency', 'photo', 'opt out', 'sign', 'legal', 'form'],
    answer:
      'Turn on the Digital Member Waiver module to capture a 1-time UK participation waiver with typed legal name, private emergency contact (ICE), and optional "No Photos" flag — all shown automatically on Roll Call.',
    actions: [
      { label: 'Activate & Open Waiver', primary: true, type: 'activate_module', moduleId: 'waiver' },
    ],
  },
  {
    id: 'outdoor',
    icon: '🧭',
    title: 'Add what3words, Parking & 1-Tap Weather Swap Alerts',
    keywords: ['outdoor', 'what3words', 'w3w', 'parking', 'weather', 'backup', 'venue', 'swap', 'rain', 'tide', 'swim', 'walk'],
    answer:
      'Activate Outdoor Logistics to unlock what3words (///), parking notes, and bad-weather backup spots on every event, plus a 1-Tap Weather Swap Alert button that notifies all RSVPs immediately.',
    actions: [
      { label: 'Activate Outdoor Module', primary: true, type: 'activate_module', moduleId: 'outdoor' },
      { label: 'Open Events', type: 'tab', tab: 'events' },
    ],
  },
  {
    id: 'create_event',
    icon: '📅',
    title: 'Create a Meetup or Weekly Recurring Series',
    keywords: ['event', 'meetup', 'create', 'new', 'recurring', 'weekly', 'monthly', 'session', 'schedule', 'dip', 'run'],
    answer:
      'Open Event Studio to publish a one-off or recurring weekly/monthly session. You can add a cover photo, capacity limit, ticket price, RSVP questions, and outdoor logistics.',
    actions: [
      { label: 'Create Event Now', primary: true, type: 'create_event' },
      { label: 'View All Events', type: 'tab', tab: 'events' },
    ],
  },
  {
    id: 'fundraising',
    icon: '💛',
    title: 'Accept Club Donations, JustGiving, Merch or Sponsors',
    keywords: ['donate', 'donation', 'fundraising', 'justgiving', 'merch', 'shop', 'stripe', 'money', 'fund', 'sponsor', 'bank', 'payout', 'free'],
    answer:
      'Connect Stripe in Club Fund for 0%-fee direct club donations (optional 10% donor tip to More) and 80/20 local sponsorships — and activate the Support & Merch module to link JustGiving or a club shop.',
    actions: [
      { label: 'Activate Donations & Merch', primary: true, type: 'activate_module', moduleId: 'fundraising' },
      { label: 'Open Club Fund & Stripe', type: 'tab', tab: 'monetisation' },
    ],
  },
  {
    id: 'first_timer',
    icon: '👋',
    title: 'Add a First-Timer Guide & What to Bring Kit List',
    keywords: ['first timer', 'newcomer', 'kit', 'bring', 'expect', 'rhythm', 'welcome', 'nervous', 'checklist'],
    answer:
      'Help nervous newcomers know exactly how a session runs and what to pack by activating the First-Timer Guide & Kit List module.',
    actions: [
      { label: 'Activate & Edit Guide', primary: true, type: 'activate_module', moduleId: 'first_timer' },
    ],
  },
  {
    id: 'safeguarding',
    icon: '💚',
    title: 'Add Safeguarding Commitment & 24/7 UK Helplines',
    keywords: ['safeguarding', 'helpline', 'samaritans', 'mind', 'calm', 'mental health', 'wellbeing', 'crisis'],
    answer:
      'Display a clear Safeguarding commitment (Notice · Respond · Record · Escalate) plus 1-tap Samaritans, Mind, and CALM helplines at the bottom of your club page.',
    actions: [
      { label: 'Activate Safeguarding', primary: true, type: 'activate_module', moduleId: 'safeguarding' },
    ],
  },
  {
    id: 'event_day',
    icon: '📡',
    title: 'Run Event Day Roll Call, QR Check-In & ICE Contacts',
    keywords: ['roll call', 'check in', 'qr', 'scanner', 'today', 'attendance', 'event day', 'walk in', 'eta'],
    answer:
      'Use Event Day Hub to check people in with 1 tap or QR scan, see ✓ Waiver, 📷 No Photos, and private Emergency Contacts (ICE), and ping anyone who has not arrived yet.',
    actions: [
      { label: 'Open Event Day Hub', primary: true, type: 'tab', tab: 'event-day' },
    ],
  },
  {
    id: 'people',
    icon: '👥',
    title: 'Promote Co-Leaders, Approve Members & Team Grid',
    keywords: ['co-leader', 'coleader', 'member', 'people', 'approve', 'remove', 'promote', 'volunteer', 'team', 'rota', 'lead on duty'],
    answer:
      'Manage members and promote trusted volunteers to Co-Leader in People. Turn on the Volunteer Team module to showcase your leads on your public page and tag Lead on Duty per session.',
    actions: [
      { label: 'Open People & Co-Leaders', primary: true, type: 'tab', tab: 'people' },
      { label: 'Activate Team Grid', type: 'activate_module', moduleId: 'team_rota' },
    ],
  },
  {
    id: 'comms',
    icon: '💬',
    title: 'Connect WhatsApp, Member Emails & Announcements',
    keywords: ['whatsapp', 'email', 'roundup', 'announce', 'broadcast', 'message', 'chat', 'notify', 'rsvp note'],
    answer:
      'Link your official WhatsApp group and configure automatic weekly member roundup emails under Settings → Comms & Member Emails, or send a live broadcast from Announcements.',
    actions: [
      { label: 'Open Comms & Emails', primary: true, type: 'settings_group', group: 'messaging' },
      { label: 'Open Announcements', type: 'tab', tab: 'social hub' },
    ],
  },
  {
    id: 'handover',
    icon: '🤝',
    title: 'Hand Over Ownership or Switch Draft / Directory Mode',
    keywords: ['handover', 'hand over', 'transfer', 'ownership', 'pass on', 'draft', 'directory', 'listing', 'preview', 'claim', 'csv', 'export', 'delete'],
    answer:
      'Generate a secure 1-click handover link to pass this club to a new leader (optionally staying on as Co-Leader), switch between Hosted / Directory / Private Draft mode, or export CSVs in Settings → Listing Mode, Handover & Data.',
    actions: [
      { label: 'Open Handover & Listing Mode', primary: true, type: 'settings_group', group: 'advanced' },
    ],
  },
  {
    id: 'chapters',
    icon: '🗺️',
    title: 'Run Multi-Town Chapters, Royalty Splits & PLI Insurance',
    keywords: ['chapter', 'branch', 'town', 'network', 'royalty', 'umbrella', 'pli', 'insurance', 'franchise', 'multi'],
    answer:
      'Approve local town chapters, set your 0%–25% network royalty split, and toggle Umbrella PLI coverage in Settings → Privacy, Access & Chapters — or manage your Public Liability certificate in the Safety Vault.',
    actions: [
      { label: 'Open Chapters & Network', primary: true, type: 'settings_group', group: 'chapters' },
      { label: 'Open Safety Vault (PLI)', type: 'open_shield' },
    ],
  },
  {
    id: 'branding',
    icon: '🎨',
    title: 'Edit Club Name, Cover Photo, Bio & Group Rules',
    keywords: ['edit', 'name', 'photo', 'cover', 'bio', 'description', 'rules', 'guidelines', 'profile', 'branding', 'town', 'location'],
    answer:
      'Update your club name, cover photo, bio, meeting town, and community guidelines in Settings → Club Identity & Rules.',
    actions: [
      { label: 'Edit Club Profile Now', primary: true, type: 'edit_profile' },
      { label: 'Open Group Guidelines', type: 'settings_group', group: 'branding' },
    ],
  },
];

const QUICK_CHIPS = [
  'Set up a waiver',
  'Create weekly meetup',
  'Take donations',
  'Weather swap alert',
  'Hand over club',
  'Add co-leader',
];

export default function LeaderGuideHelperModal({
  isOpen,
  onClose,
  initialPrompt = '',
  community,
  onExecuteAction,
  onOpenFullCoPilot,
}) {
  const [query, setQuery] = useState(initialPrompt || '');

  useEffect(() => {
    if (isOpen) {
      setQuery(initialPrompt || '');
    }
  }, [isOpen, initialPrompt]);

  const activeModules = getEnabledModules(community);

  const rankedGuides = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LEADER_GUIDES.slice(0, 6);
    const tokens = q.split(/\s+/).filter((t) => t.length > 1);
    const scored = LEADER_GUIDES.map((g) => {
      const hay = `${g.title} ${g.answer} ${g.keywords.join(' ')}`.toLowerCase();
      let score = 0;
      if (hay.includes(q)) score += 12;
      for (const tok of tokens) {
        if (g.keywords.some((kw) => kw.includes(tok) || tok.includes(kw))) score += 5;
        else if (hay.includes(tok)) score += 2;
      }
      return { ...g, score };
    })
      .filter((g) => g.score > 0)
      .sort((a, b) => b.score - a.score);
    return scored.length > 0 ? scored.slice(0, 5) : LEADER_GUIDES.slice(0, 4);
  }, [query]);

  if (!isOpen) return null;

  return (
    <BaseModal isOpen={isOpen} onClose={onClose} maxWidth="600px" title="✨ Leader Help & Quick Actions">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
          Tell me what you want to do — I&apos;ll take you straight to the right screen or turn the tool on for you in one click.
        </p>

        {/* Search / Ask Box */}
        <div style={{ position: 'relative' }}>
          <Search
            size={16}
            color="var(--ink-muted)"
            style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask e.g. 'How do I add a waiver?' or 'How do I hand over my club?'"
            autoFocus
            style={{
              width: '100%',
              padding: '11px 14px 11px 38px',
              borderRadius: '12px',
              border: '1.5px solid var(--brand-accent)',
              background: 'var(--surface-elevated)',
              color: 'var(--ink-primary)',
              fontSize: '0.9rem',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Quick Chips */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setQuery(chip)}
              style={{
                padding: '5px 10px',
                borderRadius: '99px',
                fontSize: '0.73rem',
                fontWeight: 700,
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border-strong)',
                color: 'var(--ink-secondary)',
                cursor: 'pointer',
              }}
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Matched Guides with 1-Click Executable Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '9px', maxHeight: '380px', overflowY: 'auto', paddingRight: '2px' }}>
          {rankedGuides.map((g) => (
            <div
              key={g.id}
              style={{
                padding: '13px 14px',
                borderRadius: '14px',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.88rem', color: 'var(--ink-primary)' }}>
                  <span style={{ fontSize: '1.1rem' }}>{g.icon}</span>
                  <span>{g.title}</span>
                </div>
                {g.actions.some((a) => a.moduleId && activeModules.includes(a.moduleId)) && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.67rem', fontWeight: 800, padding: '2px 7px', borderRadius: '99px', background: 'rgba(16, 185, 129, 0.14)', color: '#10b981', whiteSpace: 'nowrap' }}>
                    <CheckCircle2 size={11} /> Active
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.48 }}>
                {g.answer}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px', paddingTop: '2px' }}>
                {g.actions.map((act, idx) => {
                  const isModActive = act.moduleId && activeModules.includes(act.moduleId);
                  const label = isModActive ? act.label.replace(/^Activate\s*&?\s*/i, 'Open ') : act.label;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        onExecuteAction?.(act);
                        onClose?.();
                      }}
                      className={act.primary ? 'btn btn-primary interactive-press' : 'btn btn-outline interactive-press'}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '9px',
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        color: act.primary ? '#FFFFFF' : 'var(--ink-primary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <Zap size={12} /> {label} <ArrowRight size={12} />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Escalation to Full AI Co-Pilot Studio */}
        {typeof onOpenFullCoPilot === 'function' && (
          <div style={{ paddingTop: '10px', borderTop: '1px solid var(--hairline-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
              <HelpCircle size={14} /> Want AI to write an event, announcement, or safety doc for you?
            </div>
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onOpenFullCoPilot();
              }}
              className="btn btn-outline interactive-press"
              style={{ padding: '6px 12px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#a78bfa', borderColor: 'rgba(139, 92, 246, 0.35)' }}
            >
              <Sparkles size={13} /> Open Full AI Studio
            </button>
          </div>
        )}
      </div>
    </BaseModal>
  );
}
