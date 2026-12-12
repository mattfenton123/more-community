"use client";
import React, { useState, useEffect, useMemo, useId } from 'react';
import { EnvelopeSimple as Mail, FloppyDisk as Save, PaperPlaneRight as Send, ArrowCounterClockwise as RotateCcw, Eye, Ticket, Users, Clock } from '@phosphor-icons/react';
import { supabase } from '../../lib/supabaseClient';
import {
  getCommunityEmailSettingsAction,
  saveCommunityEmailSettingsAction,
  sendTestCommunityEmailAction,
  sendCommunityRoundupNowAction,
} from '../../lib/actions';
import {
  DEFAULT_COMMUNITY_EMAIL_CONFIG,
  SAMPLE_COMMUNITY_EVENTS,
  buildCommunityRoundupEmailContent,
  buildRsvpConfirmationPreviewHtml,
} from '../../lib/communityEmailTemplate';
import { isEventUpcoming } from '../../lib/calendar';

async function getAccessTokenSafe() {
  try {
    const sessionRes = await Promise.race([
      supabase.auth.getSession(),
      new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    let token = sessionRes?.data?.session?.access_token || null;
    if (!token && typeof window !== 'undefined') {
      const storageKey = Object.keys(window.localStorage).find(
        (k) => k.startsWith('sb-') && k.endsWith('-auth-token')
      );
      if (storageKey) {
        const parsed = JSON.parse(window.localStorage.getItem(storageKey) || '{}');
        token = parsed?.access_token || parsed?.currentSession?.access_token || null;
      }
    }
    return token;
  } catch {
    return null;
  }
}

export default function LeaderEmailStudio({
  community,
  events = [],
  userName = 'Leader',
  toast,
}) {
  const idPrefix = useId();
  const [subTab, setSubTab] = useState('roundup'); // 'roundup' | 'rsvp'
  const [config, setConfig] = useState(DEFAULT_COMMUNITY_EMAIL_CONFIG);
  const [lastManualSentAt, setLastManualSentAt] = useState(null);
  const [lastWeeklySentAt, setLastWeeklySentAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingNow, setSendingNow] = useState(false);
  const [confirmSendNow, setConfirmSendNow] = useState(false);

  const communityId = community?.id;

  useEffect(() => {
    if (!communityId) return;
    let active = true;
    setLoading(true);
    (async () => {
      try {
        const token = await getAccessTokenSafe();
        if (!token || !active) return;
        const res = await getCommunityEmailSettingsAction(communityId, token);
        if (active && res?.config) {
          setConfig(res.config);
          setLastManualSentAt(res.lastManualSentAt || null);
          setLastWeeklySentAt(res.lastWeeklySentAt || null);
        }
      } catch (err) {
        console.warn('Could not load community email settings:', err?.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [communityId]);

  const { previewEvents, usingLiveData } = useMemo(() => {
    const upcoming = (events || [])
      .filter((e) => {
        if (!e?.title || e.status === 'cancelled' || e.status === 'draft' || e.status === 'proposed') return false;
        return isEventUpcoming(e);
      })
      .slice(0, 5);
    if (upcoming.length > 0) {
      return { previewEvents: upcoming, usingLiveData: true };
    }
    return { previewEvents: SAMPLE_COMMUNITY_EVENTS, usingLiveData: false };
  }, [events]);

  const roundupPreview = useMemo(
    () =>
      buildCommunityRoundupEmailContent({
        name: userName || 'Alex',
        community: community || {},
        events: previewEvents,
        unsubscribeUrl: 'https://www.morecommunity.app/settings',
        config,
      }),
    [userName, community, previewEvents, config]
  );

  const rsvpPreviewHtml = useMemo(
    () =>
      buildRsvpConfirmationPreviewHtml({
        name: userName || 'Alex',
        community: community || {},
        event: previewEvents[0] || SAMPLE_COMMUNITY_EVENTS[0],
        config,
      }),
    [userName, community, previewEvents, config]
  );

  const cooldownInfo = useMemo(() => {
    if (!lastManualSentAt) return { active: false, hoursLeft: 0 };
    const ts = new Date(lastManualSentAt).getTime();
    if (Number.isNaN(ts)) return { active: false, hoursLeft: 0 };
    const diff = Date.now() - ts;
    const dayMs = 24 * 60 * 60 * 1000;
    if (diff < dayMs) {
      return { active: true, hoursLeft: Math.max(1, Math.ceil((dayMs - diff) / (60 * 60 * 1000))) };
    }
    return { active: false, hoursLeft: 0 };
  }, [lastManualSentAt]);

  const handleSave = async () => {
    if (saving || !communityId) return;
    setSaving(true);
    try {
      const token = await getAccessTokenSafe();
      if (!token) throw new Error('Please sign in again.');
      const res = await saveCommunityEmailSettingsAction(communityId, config, token);
      if (res?.config) setConfig(res.config);
      toast?.success?.(
        'Email Settings Saved',
        config.weeklyEnabled
          ? 'Your template & RSVP note are saved. Sunday roundups are active.'
          : 'Your template & custom RSVP confirmation note are saved.'
      );
    } catch (err) {
      toast?.error?.('Save failed', err?.message || 'Could not save email settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (sendingTest || !communityId) return;
    setSendingTest(true);
    try {
      const token = await getAccessTokenSafe();
      if (!token) throw new Error('Please sign in again.');
      const res = await sendTestCommunityEmailAction(communityId, config, token);
      toast?.success?.(
        res?.simulated ? 'Test Logged (Simulated Mode)' : 'Test Email Sent!',
        `Sent preview (${res?.eventCount || 0} events) to ${res?.sentTo || 'your inbox'}.`
      );
    } catch (err) {
      toast?.error?.('Could not send test', err?.message || 'Please try again.');
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendNow = async () => {
    if (sendingNow || !communityId) return;
    setSendingNow(true);
    try {
      const token = await getAccessTokenSafe();
      if (!token) throw new Error('Please sign in again.');
      const res = await sendCommunityRoundupNowAction(communityId, config, token);
      setLastManualSentAt(res?.lastManualSentAt || new Date().toISOString());
      setConfirmSendNow(false);
      toast?.success?.(
        res?.simulated ? 'Email Logged (Simulated Mode)' : 'Community Email Sent!',
        `Delivered to ${res?.sentCount || 0} member${res?.sentCount === 1 ? '' : 's'}${res?.skippedOptOut ? ` (${res.skippedOptOut} opted out)` : ''}.`
      );
    } catch (err) {
      toast?.error?.('Could not send email', err?.message || 'Please try again.');
    } finally {
      setSendingNow(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '9px 12px',
    borderRadius: '10px',
    background: 'var(--surface-card)',
    border: '1px solid var(--hairline-border-strong)',
    color: 'var(--ink-primary)',
    fontSize: '0.84rem',
    fontFamily: 'inherit',
    boxSizing: 'border-box',
  };

  const labelStyle = {
    display: 'block',
    fontSize: '0.72rem',
    fontWeight: 700,
    color: 'var(--ink-muted)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    marginBottom: '5px',
  };

  if (loading) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
        Loading your community email settings...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Sub-tabs + Sunday Auto-Send Switch */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'inline-flex', gap: '6px', background: 'var(--surface-elevated)', padding: '4px', borderRadius: '12px', border: '1px solid var(--hairline-border)' }}>
          <button
            type="button"
            onClick={() => setSubTab('roundup')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              borderRadius: '9px',
              border: 'none',
              background: subTab === 'roundup' ? 'var(--brand-accent)' : 'transparent',
              color: subTab === 'roundup' ? '#FFFFFF' : 'var(--ink-secondary)',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Mail size={14} /> Weekly Roundup
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rsvp')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              borderRadius: '9px',
              border: 'none',
              background: subTab === 'rsvp' ? 'var(--brand-accent)' : 'transparent',
              color: subTab === 'rsvp' ? '#FFFFFF' : 'var(--ink-secondary)',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Ticket size={14} /> RSVP Confirmation Note
          </button>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={config.weeklyEnabled}
          aria-label="Enable automatic Sunday Weekly Roundup emails"
          onClick={() => setConfig((prev) => ({ ...prev, weeklyEnabled: !prev.weeklyEnabled }))}
          className="interactive-press"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 12px',
            borderRadius: '999px',
            border: config.weeklyEnabled ? '1px solid rgba(22, 163, 74, 0.35)' : '1px solid var(--hairline-border-strong)',
            background: config.weeklyEnabled ? 'rgba(22, 163, 74, 0.12)' : 'var(--surface-elevated)',
            color: config.weeklyEnabled ? '#16a34a' : 'var(--ink-secondary)',
            fontSize: '0.75rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <span>{config.weeklyEnabled ? '● Sunday Auto-Send: ON' : '○ Sunday Auto-Send: OFF'}</span>
        </button>
      </div>

      {/* Main 2-column Studio */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '18px', alignItems: 'start' }}>
        {/* Left Column: Editor */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
          {subTab === 'roundup' ? (
            <>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                Placeholders: <code>{'{name}'}</code>, <code>{'{community}'}</code>, <code>{'{count}'}</code>, <code>{'{meetup_word}'}</code>
                {lastWeeklySentAt && (
                  <span> · Last Sunday send: {new Date(lastWeeklySentAt).toLocaleDateString('en-GB')}</span>
                )}
              </div>

              <div>
                <label htmlFor={`${idPrefix}-subject`} style={labelStyle}>Email Subject Line</label>
                <input
                  id={`${idPrefix}-subject`}
                  name="subjectTemplate"
                  type="text"
                  value={config.subjectTemplate}
                  onChange={(e) => setConfig((p) => ({ ...p, subjectTemplate: e.target.value }))}
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))', gap: '10px' }}>
                <div>
                  <label htmlFor={`${idPrefix}-eyebrow`} style={labelStyle}>Header Label</label>
                  <input
                    id={`${idPrefix}-eyebrow`}
                    name="headerEyebrow"
                    type="text"
                    value={config.headerEyebrow}
                    onChange={(e) => setConfig((p) => ({ ...p, headerEyebrow: e.target.value }))}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor={`${idPrefix}-events-heading`} style={labelStyle}>Events Section Heading</label>
                  <input
                    id={`${idPrefix}-events-heading`}
                    name="eventsSectionTitle"
                    type="text"
                    value={config.eventsSectionTitle}
                    onChange={(e) => setConfig((p) => ({ ...p, eventsSectionTitle: e.target.value }))}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label htmlFor={`${idPrefix}-greeting`} style={labelStyle}>Greeting Headline</label>
                <input
                  id={`${idPrefix}-greeting`}
                  name="greetingTemplate"
                  type="text"
                  value={config.greetingTemplate}
                  onChange={(e) => setConfig((p) => ({ ...p, greetingTemplate: e.target.value }))}
                  style={inputStyle}
                />
              </div>

              <div>
                <label htmlFor={`${idPrefix}-intro`} style={labelStyle}>Intro Paragraph</label>
                <textarea
                  id={`${idPrefix}-intro`}
                  name="introText"
                  rows={2}
                  value={config.introText}
                  onChange={(e) => setConfig((p) => ({ ...p, introText: e.target.value }))}
                  style={{ ...inputStyle, resize: 'vertical' }}
                />
              </div>

              <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label htmlFor={`${idPrefix}-leader-note-title`} style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--brand-accent)' }}>
                  Optional Leader&apos;s Note / Weekly Spotlight
                </label>
                <input
                  id={`${idPrefix}-leader-note-title`}
                  name="leaderNoteTitle"
                  type="text"
                  placeholder="Banner title (e.g. This Week's Spotlight — leave blank to hide)"
                  value={config.leaderNoteTitle}
                  onChange={(e) => setConfig((p) => ({ ...p, leaderNoteTitle: e.target.value }))}
                  style={inputStyle}
                />
                <textarea
                  id={`${idPrefix}-leader-note-body`}
                  name="leaderNoteBody"
                  aria-label="Optional leader's note or weekly spotlight message"
                  rows={3}
                  placeholder="Write a personal note, shout-out, or announcement for your members..."
                  value={config.leaderNoteBody}
                  onChange={(e) => setConfig((p) => ({ ...p, leaderNoteBody: e.target.value }))}
                  style={{ ...inputStyle, resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))', gap: '10px' }}>
                <div>
                  <label htmlFor={`${idPrefix}-cta`} style={labelStyle}>Bottom Button Label</label>
                  <input
                    id={`${idPrefix}-cta`}
                    name="ctaButtonText"
                    type="text"
                    value={config.ctaButtonText}
                    onChange={(e) => setConfig((p) => ({ ...p, ctaButtonText: e.target.value }))}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor={`${idPrefix}-footer`} style={labelStyle}>Footer Note</label>
                  <input
                    id={`${idPrefix}-footer`}
                    name="footerNote"
                    type="text"
                    value={config.footerNote}
                    onChange={(e) => setConfig((p) => ({ ...p, footerNote: e.target.value }))}
                    style={inputStyle}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                Add an optional host note that appears automatically inside every <strong>Ticket / RSVP Confirmation email</strong> when someone books an event in <strong>{community?.name}</strong>.
              </div>

              <div>
                <label htmlFor={`${idPrefix}-rsvp-title`} style={labelStyle}>Host Note Heading</label>
                <input
                  id={`${idPrefix}-rsvp-title`}
                  name="rsvpNoteTitle"
                  type="text"
                  placeholder="A Note From Your Host"
                  value={config.rsvpNoteTitle}
                  onChange={(e) => setConfig((p) => ({ ...p, rsvpNoteTitle: e.target.value }))}
                  style={inputStyle}
                />
              </div>

              <div>
                <label htmlFor={`${idPrefix}-rsvp-body`} style={labelStyle}>Custom RSVP Confirmation Message</label>
                <textarea
                  id={`${idPrefix}-rsvp-body`}
                  name="rsvpNoteBody"
                  rows={5}
                  placeholder="e.g. Free parking is available by the main gate. Wear comfy trainers and look for the orange banner — message our group chat if you're running late!"
                  value={config.rsvpNoteBody}
                  onChange={(e) => setConfig((p) => ({ ...p, rsvpNoteBody: e.target.value }))}
                  style={{ ...inputStyle, resize: 'vertical' }}
                />
                <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: '4px' }}>
                  Leave blank to hide this box on confirmation emails.
                </div>
              </div>
            </>
          )}

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '6px' }}>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="btn btn-primary interactive-press"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 15px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF' }}
            >
              <Save size={14} /> {saving ? 'Saving...' : 'Save Settings'}
            </button>

            {subTab === 'roundup' && (
              <>
                <button
                  type="button"
                  onClick={handleSendTest}
                  disabled={sendingTest}
                  className="btn btn-outline interactive-press"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 13px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700 }}
                >
                  <Send size={14} /> {sendingTest ? 'Sending...' : 'Send Test to Me'}
                </button>

                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...DEFAULT_COMMUNITY_EMAIL_CONFIG, rsvpNoteTitle: prev.rsvpNoteTitle, rsvpNoteBody: prev.rsvpNoteBody }))}
                  className="interactive-press"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '10px 11px',
                    borderRadius: '10px',
                    background: 'transparent',
                    border: '1px solid var(--hairline-border)',
                    color: 'var(--ink-secondary)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <RotateCcw size={13} /> Reset
                </button>
              </>
            )}
          </div>

          {/* Send Now to Members (2-step confirm + 24h cooldown) */}
          {subTab === 'roundup' && (
            <div style={{ marginTop: '4px', padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                  <Users size={14} color="var(--brand-accent)" /> Send Now to Members
                </div>
                <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={12} /> Max 1 send per 24h · respects unsubscribes
                </span>
              </div>

              {cooldownInfo.active ? (
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                  Already sent recently — you can send another manual email in about <strong>{cooldownInfo.hoursLeft} hour{cooldownInfo.hoursLeft === 1 ? '' : 's'}</strong>.
                </div>
              ) : !confirmSendNow ? (
                <button
                  type="button"
                  onClick={() => setConfirmSendNow(true)}
                  className="interactive-press"
                  style={{
                    alignSelf: 'flex-start',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '10px',
                    border: '1px solid rgba(235, 87, 56, 0.4)',
                    background: 'rgba(235, 87, 56, 0.1)',
                    color: 'var(--brand-accent)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Send size={13} /> Send This Email to Members Now
                </button>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--ink-primary)', fontWeight: 600 }}>
                    Ready to email all opted-in members of {community?.name}?
                  </span>
                  <button
                    type="button"
                    onClick={handleSendNow}
                    disabled={sendingNow}
                    className="btn btn-primary interactive-press"
                    style={{ padding: '7px 14px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF' }}
                  >
                    {sendingNow ? 'Sending...' : 'Confirm & Send'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSendNow(false)}
                    disabled={sendingNow}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '9px',
                      border: '1px solid var(--hairline-border)',
                      background: 'transparent',
                      color: 'var(--ink-secondary)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Live HTML Preview */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Eye size={13} /> Live Preview ({subTab === 'roundup' ? (usingLiveData ? 'Your Upcoming Events' : 'Sample Events') : 'RSVP Ticket Email'})
          </span>
          {subTab === 'roundup' && (
            <div style={{ padding: '8px 12px', borderRadius: '10px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
              <strong style={{ color: 'var(--ink-primary)' }}>Subject:</strong> {roundupPreview.subject}
            </div>
          )}
          <iframe
            title={subTab === 'roundup' ? 'Community Weekly Roundup Preview' : 'RSVP Confirmation Preview'}
            sandbox=""
            srcDoc={subTab === 'roundup' ? roundupPreview.html : rsvpPreviewHtml}
            style={{
              width: '100%',
              height: '540px',
              borderRadius: '14px',
              border: '1px solid var(--hairline-border-strong)',
              background: '#0e0e0e',
            }}
          />
        </div>
      </div>
    </div>
  );
}
