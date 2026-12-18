"use client";
import React, { useState, useEffect, useMemo, useId } from 'react';
import { EnvelopeSimple as Mail, FloppyDisk as Save, PaperPlaneRight as Send, ArrowCounterClockwise as RotateCcw, Eye, Ticket, Clock, CaretDown as ChevronDown, CaretUp as ChevronUp, SlidersHorizontal } from '@phosphor-icons/react';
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
  const [showPreview, setShowPreview] = useState(false);
  const [showAdvancedWording, setShowAdvancedWording] = useState(false);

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Sub-tabs + Sunday Auto-Send Switch */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'inline-flex', gap: '4px', background: 'var(--surface-elevated)', padding: '3px', borderRadius: '11px', border: '1px solid var(--hairline-border)' }}>
          <button
            type="button"
            onClick={() => { setSubTab('roundup'); setConfirmSendNow(false); }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 11px',
              borderRadius: '8px',
              border: 'none',
              background: subTab === 'roundup' ? 'var(--brand-accent)' : 'transparent',
              color: subTab === 'roundup' ? '#FFFFFF' : 'var(--ink-secondary)',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Mail size={13} /> Sunday Roundup
          </button>
          <button
            type="button"
            onClick={() => { setSubTab('rsvp'); setConfirmSendNow(false); }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 11px',
              borderRadius: '8px',
              border: 'none',
              background: subTab === 'rsvp' ? 'var(--brand-accent)' : 'transparent',
              color: subTab === 'rsvp' ? '#FFFFFF' : 'var(--ink-secondary)',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Ticket size={13} /> RSVP Note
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
            gap: '6px',
            padding: '5px 11px',
            borderRadius: '999px',
            border: config.weeklyEnabled ? '1px solid rgba(22, 163, 74, 0.35)' : '1px solid var(--hairline-border-strong)',
            background: config.weeklyEnabled ? 'rgba(22, 163, 74, 0.12)' : 'var(--surface-elevated)',
            color: config.weeklyEnabled ? '#16a34a' : 'var(--ink-secondary)',
            fontSize: '0.74rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <span>{config.weeklyEnabled ? '● Sunday Auto-Send: ON' : '○ Sunday Auto-Send: OFF'}</span>
        </button>
      </div>

      {/* Main Clean Editor */}
      {subTab === 'roundup' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.48 }}>
            More automatically emails opted-in members every Sunday with your upcoming sessions.
            {lastWeeklySentAt && (
              <span style={{ color: 'var(--ink-muted)' }}> · Last sent {new Date(lastWeeklySentAt).toLocaleDateString('en-GB')}</span>
            )}
          </div>

          <div>
            <label htmlFor={`${idPrefix}-leader-note-body`} style={labelStyle}>
              This Week&apos;s Leader Note (Optional)
            </label>
            <textarea
              id={`${idPrefix}-leader-note-body`}
              name="leaderNoteBody"
              rows={3}
              placeholder="Add an optional personal note, shout-out, or reminder to include in Sunday's roundup — leave blank for the standard email..."
              value={config.leaderNoteBody}
              onChange={(e) => setConfig((p) => ({
                ...p,
                leaderNoteBody: e.target.value,
                leaderNoteTitle: p.leaderNoteTitle || (e.target.value.trim() ? 'A Note From Your Host' : ''),
              }))}
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </div>

          {/* Primary Action Row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="btn btn-primary interactive-press"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 15px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF' }}
            >
              <Save size={14} /> {saving ? 'Saving...' : 'Save'}
            </button>

            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="btn btn-outline interactive-press"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '9px 12px', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 700 }}
            >
              <Eye size={14} /> {showPreview ? 'Hide Preview' : 'Preview Email'}
            </button>

            {!cooldownInfo.active && !confirmSendNow && (
              <button
                type="button"
                onClick={() => setConfirmSendNow(true)}
                className="interactive-press"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: '1px solid rgba(235, 87, 56, 0.38)',
                  background: 'rgba(235, 87, 56, 0.09)',
                  color: 'var(--brand-accent)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Send size={13} /> Send Now
              </button>
            )}

            {cooldownInfo.active && (
              <span style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={12} /> Sent recently ({cooldownInfo.hoursLeft}h cooldown)
              </span>
            )}
          </div>

          {/* 2-Step Send Confirmation Bar */}
          {confirmSendNow && !cooldownInfo.active && (
            <div style={{ padding: '10px 12px', borderRadius: '11px', background: 'rgba(235, 87, 56, 0.08)', border: '1px solid rgba(235, 87, 56, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-primary)', fontWeight: 600 }}>
                Email all opted-in members of {community?.name} now? (Max 1 send per 24h)
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={handleSendNow}
                  disabled={sendingNow}
                  className="btn btn-primary interactive-press"
                  style={{ padding: '6px 13px', borderRadius: '8px', fontSize: '0.76rem', fontWeight: 700, color: '#FFFFFF' }}
                >
                  {sendingNow ? 'Sending...' : 'Confirm & Send'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSendNow(false)}
                  disabled={sendingNow}
                  style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--hairline-border)', background: 'transparent', color: 'var(--ink-secondary)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Collapsed Advanced Template Wording Toggle */}
          <div style={{ borderTop: '1px solid var(--hairline-border)', paddingTop: '8px' }}>
            <button
              type="button"
              onClick={() => setShowAdvancedWording((v) => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'none',
                border: 'none',
                padding: '2px 0',
                color: 'var(--ink-secondary)',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <SlidersHorizontal size={13} />
              Customise Email Wording &amp; Test (Advanced)
              {showAdvancedWording ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>

            {showAdvancedWording && (
              <div style={{ marginTop: '10px', padding: '12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                  Available placeholders: <code>{'{name}'}</code>, <code>{'{community}'}</code>, <code>{'{count}'}</code>, <code>{'{meetup_word}'}</code>
                </div>
                <div>
                  <label htmlFor={`${idPrefix}-subject`} style={labelStyle}>Subject Line</label>
                  <input
                    id={`${idPrefix}-subject`}
                    name="subjectTemplate"
                    type="text"
                    value={config.subjectTemplate}
                    onChange={(e) => setConfig((p) => ({ ...p, subjectTemplate: e.target.value }))}
                    style={inputStyle}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '8px' }}>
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
                    <label htmlFor={`${idPrefix}-leader-note-title`} style={labelStyle}>Leader Note Heading</label>
                    <input
                      id={`${idPrefix}-leader-note-title`}
                      name="leaderNoteTitle"
                      type="text"
                      placeholder="A Note From Your Host"
                      value={config.leaderNoteTitle}
                      onChange={(e) => setConfig((p) => ({ ...p, leaderNoteTitle: e.target.value }))}
                      style={inputStyle}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor={`${idPrefix}-intro`} style={labelStyle}>Intro Line</label>
                  <textarea
                    id={`${idPrefix}-intro`}
                    name="introText"
                    rows={2}
                    value={config.introText}
                    onChange={(e) => setConfig((p) => ({ ...p, introText: e.target.value }))}
                    style={{ ...inputStyle, resize: 'vertical' }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '8px' }}>
                  <div>
                    <label htmlFor={`${idPrefix}-cta`} style={labelStyle}>Button Label</label>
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
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '2px' }}>
                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={sendingTest}
                    className="btn btn-outline interactive-press"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 11px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 700 }}
                  >
                    <Send size={12} /> {sendingTest ? 'Sending...' : 'Send Test to Me'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...DEFAULT_COMMUNITY_EMAIL_CONFIG, rsvpNoteTitle: prev.rsvpNoteTitle, rsvpNoteBody: prev.rsvpNoteBody }))}
                    className="interactive-press"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '7px 10px', borderRadius: '8px', background: 'transparent', border: '1px solid var(--hairline-border)', color: 'var(--ink-secondary)', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    <RotateCcw size={12} /> Reset Defaults
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.48 }}>
            Optional note included automatically in every <strong>booking / RSVP confirmation email</strong> (e.g. parking, where to meet, or what to bring).
          </div>
          <div>
            <label htmlFor={`${idPrefix}-rsvp-body`} style={labelStyle}>Booking Confirmation Note (Optional)</label>
            <textarea
              id={`${idPrefix}-rsvp-body`}
              name="rsvpNoteBody"
              rows={4}
              placeholder="e.g. Free parking by the main gate — arrive 5 mins early for a quick welcome chat!"
              value={config.rsvpNoteBody}
              onChange={(e) => setConfig((p) => ({
                ...p,
                rsvpNoteBody: e.target.value,
                rsvpNoteTitle: p.rsvpNoteTitle || 'A Note From Your Host',
              }))}
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="btn btn-primary interactive-press"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 15px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF' }}
            >
              <Save size={14} /> {saving ? 'Saving...' : 'Save Note'}
            </button>
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="btn btn-outline interactive-press"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '9px 12px', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 700 }}
            >
              <Eye size={14} /> {showPreview ? 'Hide Preview' : 'Preview Ticket Email'}
            </button>
          </div>
        </div>
      )}

      {/* On-Demand Native Email Preview (zero iframe/CSP issues, works cleanly on mobile & desktop) */}
      {showPreview && (() => {
        const commName = String(community?.name || 'Your Community').trim();
        const firstName = String(userName || 'Alex').trim().split(/\s+/)[0] || 'Alex';
        const evList = previewEvents.slice(0, 4);
        const interpolate = (tpl) =>
          String(tpl || '')
            .replace(/\{name\}/gi, firstName)
            .replace(/\{community\}/gi, commName)
            .replace(/\{count\}/gi, String(evList.length))
            .replace(/\{meetup_word\}/gi, evList.length === 1 ? 'meetup' : 'meetups');

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '4px' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Eye size={12} /> Preview ({subTab === 'roundup' ? (usingLiveData ? 'Your Upcoming Events' : 'Sample Events') : 'RSVP Confirmation'})
            </span>

            {subTab === 'roundup' && (
              <div style={{ padding: '7px 11px', borderRadius: '9px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                <strong style={{ color: 'var(--ink-primary)' }}>Subject:</strong> {roundupPreview.subject}
              </div>
            )}

            <div
              style={{
                borderRadius: '14px',
                border: '1px solid var(--hairline-border-strong)',
                background: '#111111',
                color: '#F4F1EA',
                padding: '20px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                fontFamily: 'var(--font-body)',
              }}
            >
              {/* Branded Email Top */}
              <div style={{ borderBottom: '1px solid rgba(255,255,255,0.09)', paddingBottom: '12px' }}>
                <div style={{ fontSize: '0.66rem', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#EB5738', marginBottom: '4px' }}>
                  {subTab === 'roundup' ? (config.headerEyebrow || 'WEEKLY GROUP UPDATE') : 'BOOKING CONFIRMED'}
                </div>
                <div style={{ fontSize: '1.08rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.3 }}>
                  {subTab === 'roundup'
                    ? interpolate(config.greetingTemplate || DEFAULT_COMMUNITY_EMAIL_CONFIG.greetingTemplate)
                    : `You're in for ${evList[0]?.title || 'Community Meetup'}!`}
                </div>
                {subTab === 'roundup' && (
                  <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: '#CBD5E1', lineHeight: 1.5 }}>
                    {config.introText || DEFAULT_COMMUNITY_EMAIL_CONFIG.introText}
                  </p>
                )}
              </div>

              {subTab === 'roundup' ? (
                <>
                  {config.leaderNoteBody?.trim() && (
                    <div style={{ padding: '12px 14px', borderRadius: '11px', background: 'rgba(235, 87, 56, 0.14)', border: '1px solid rgba(235, 87, 56, 0.35)' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#F79984', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
                        {config.leaderNoteTitle || 'A Note From Your Host'}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: '#F4F1EA', lineHeight: 1.5, whiteSpace: 'pre-line' }}>
                        {config.leaderNoteBody}
                      </div>
                    </div>
                  )}

                  <div>
                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#EB5738', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '8px' }}>
                      {config.eventsSectionTitle || 'Upcoming Meetups'}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {evList.map((ev, idx) => {
                        const priceNum = Number(ev.ticket_price ?? ev.ticketPrice ?? 0);
                        const priceLabel = Number.isFinite(priceNum) && priceNum > 0 ? `£${priceNum}` : 'Free';
                        return (
                          <div key={ev.id || idx} style={{ padding: '11px 13px', borderRadius: '11px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)' }}>
                            <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#F79984', textTransform: 'uppercase', marginBottom: '2px' }}>
                              {commName} · {priceLabel}
                            </div>
                            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '3px' }}>
                              {ev.title || 'Community Meetup'}
                            </div>
                            <div style={{ fontSize: '0.76rem', color: '#CBD5E1', lineHeight: 1.45 }}>
                              📅 {[ev.date, ev.time].filter(Boolean).join(' · ')}
                              {ev.location ? ` · 📍 ${String(ev.location).replace(/\s*\[[^\]]+\]/g, '').trim()}` : ''}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ textAlign: 'center', paddingTop: '4px' }}>
                    <span style={{ display: 'inline-block', padding: '9px 18px', borderRadius: '999px', background: '#EB5738', color: '#FFFFFF', fontSize: '0.8rem', fontWeight: 800 }}>
                      {interpolate(config.ctaButtonText || DEFAULT_COMMUNITY_EMAIL_CONFIG.ctaButtonText)}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.7rem', color: '#94A3B8', textAlign: 'center', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '10px' }}>
                    {interpolate(config.footerNote || DEFAULT_COMMUNITY_EMAIL_CONFIG.footerNote)}
                  </div>
                </>
              ) : (
                <>
                  <div style={{ padding: '12px 14px', borderRadius: '11px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', fontSize: '0.8rem', color: '#CBD5E1', lineHeight: 1.5 }}>
                    <div style={{ fontWeight: 800, color: '#FFFFFF', marginBottom: '3px' }}>{evList[0]?.title || 'Community Meetup'}</div>
                    <div>📅 {[evList[0]?.date, evList[0]?.time].filter(Boolean).join(' · ') || 'Upcoming session'}</div>
                    <div>📍 {String(evList[0]?.location || community?.location_name || 'See event page').replace(/\s*\[[^\]]+\]/g, '').trim()}</div>
                  </div>

                  {config.rsvpNoteBody?.trim() ? (
                    <div style={{ padding: '12px 14px', borderRadius: '11px', background: 'rgba(235, 87, 56, 0.14)', border: '1px solid rgba(235, 87, 56, 0.35)' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#F79984', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
                        {config.rsvpNoteTitle || 'A Note From Your Host'}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: '#F4F1EA', lineHeight: 1.5, whiteSpace: 'pre-line' }}>
                        {config.rsvpNoteBody}
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.76rem', color: '#94A3B8', fontStyle: 'italic' }}>
                      Type a host note above to preview how it appears inside booking confirmation emails.
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
