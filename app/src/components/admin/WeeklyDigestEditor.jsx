"use client";
import React, { useState, useEffect, useMemo, useId } from 'react';
import { EnvelopeSimple as Mail, FloppyDisk as Save, PaperPlaneRight as Send, ArrowCounterClockwise as RotateCcw, Eye } from '@phosphor-icons/react';
import { supabase } from '../../lib/supabaseClient';
import {
  getWeeklyDigestConfigAction,
  saveWeeklyDigestConfigAction,
  sendTestWeeklyDigestAction,
} from '../../lib/actions';
import {
  DEFAULT_WEEKLY_DIGEST_CONFIG,
  SAMPLE_WEEKLY_DIGEST_JOINED,
  SAMPLE_WEEKLY_DIGEST_LOCAL,
  buildWeeklyDigestEmailContent,
} from '../../lib/weeklyDigestTemplate';
import { isEventUpcoming } from '../../lib/calendar';
import InfoExplainer from '../InfoExplainer';

export default function WeeklyDigestEditor({ events = [], communities = [], userName = 'Matt', toast }) {
  const idPrefix = useId();
  const [config, setConfig] = useState(DEFAULT_WEEKLY_DIGEST_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token || !active) return;
        const res = await getWeeklyDigestConfigAction(session.access_token);
        if (active && res?.config) {
          setConfig(res.config);
        }
      } catch (err) {
        console.warn('Could not load weekly digest template:', err?.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Populate live preview with real upcoming public events (fallback to crisp sample events)
  const { previewJoined, previewLocal, usingLiveData } = useMemo(() => {
    const commById = new Map((communities || []).map((c) => [c.id, c]));
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const liveUpcoming = (events || [])
      .filter((e) => {
        if (!e?.title || e.status === 'cancelled' || e.status === 'draft' || e.status === 'proposed') return false;
        if (!isEventUpcoming(e)) return false;
        const c = commById.get(e.communityId || e.community_id);
        if (c && (c.is_private || c.visibility === 'private' || c.visibility === 'invite-only')) return false;
        const d = e.date ? new Date(`${e.date}T12:00:00`).getTime() : 0;
        return d && d <= now + sevenDaysMs + 86400000;
      })
      .slice(0, 5)
      .map((e) => ({
        ...e,
        communityName: commById.get(e.communityId || e.community_id)?.name || 'More Community',
      }));

    if (liveUpcoming.length > 0) {
      return {
        previewJoined: liveUpcoming.slice(0, 2),
        previewLocal: liveUpcoming.slice(2, 5),
        usingLiveData: true,
      };
    }
    return {
      previewJoined: SAMPLE_WEEKLY_DIGEST_JOINED,
      previewLocal: SAMPLE_WEEKLY_DIGEST_LOCAL,
      usingLiveData: false,
    };
  }, [events, communities]);

  const preview = useMemo(
    () =>
      buildWeeklyDigestEmailContent({
        name: userName || 'Matt',
        joinedEvents: previewJoined,
        localPicks: previewLocal,
        unsubscribeUrl: 'https://www.morecommunity.app/settings',
        config,
      }),
    [userName, previewJoined, previewLocal, config]
  );

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      const res = await saveWeeklyDigestConfigAction(config, session.access_token);
      if (res?.config) setConfig(res.config);
      toast?.success?.('Weekly Digest Template Saved', 'Sunday evening emails will use your updated copy.');
    } catch (err) {
      toast?.error?.('Save failed', err?.message || 'Could not save template.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (sendingTest) return;
    setSendingTest(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      const res = await sendTestWeeklyDigestAction(config, session.access_token);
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

  const inputStyle = {
    width: '100%',
    padding: '9px 12px',
    borderRadius: '10px',
    background: 'var(--surface-elevated)',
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

  return (
    <div className="glass-panel" style={{ padding: '22px', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Mail size={18} color="var(--brand-accent)" />
          <div>
            <h3 style={{ margin: 0, fontWeight: 700, color: 'var(--ink-primary)', fontSize: '1rem', display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span>Weekly &ldquo;What&apos;s On&rdquo; Email Studio</span>
              <InfoExplainer explainerKey="admin_announcements" size={14} label="What's this?" />
            </h3>
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
              Auto-sends every Sunday at 5:00 PM UK time · Personalises each member&apos;s name (<code>{'{name}'}</code>) and nearby event count (<code>{'{count}'}</code>)
            </div>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={config.enabled}
          aria-label="Enable Sunday Weekly Digest emails"
          onClick={() => setConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
          className="interactive-press"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 12px',
            borderRadius: '999px',
            border: config.enabled ? '1px solid rgba(22, 163, 74, 0.35)' : '1px solid var(--hairline-border-strong)',
            background: config.enabled ? 'rgba(22, 163, 74, 0.12)' : 'var(--surface-elevated)',
            color: config.enabled ? '#16a34a' : 'var(--ink-secondary)',
            fontSize: '0.76rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <span>{config.enabled ? '● Active (Sundays 17:00)' : '○ Paused'}</span>
        </button>
      </div>

      {loading ? (
        <div style={{ padding: '24px', textAlign: 'center', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
          Loading saved digest template...
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '20px', alignItems: 'start' }}>
          {/* Left: Editable Fields */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label htmlFor={`${idPrefix}-subject`} style={labelStyle}>Email Subject Line</label>
              <input
                id={`${idPrefix}-subject`}
                name="subjectTemplate"
                type="text"
                value={config.subjectTemplate}
                onChange={(e) => setConfig((p) => ({ ...p, subjectTemplate: e.target.value }))}
                placeholder="e.g. What's on this week nearby"
                style={inputStyle}
              />
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: '4px' }}>
                Keep it short and friendly — write it just like an email to a friend.
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '10px' }}>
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
              <label htmlFor={`${idPrefix}-note-title`} style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--brand-accent)' }}>
                Optional Weekly Highlight / Founder&apos;s Note
              </label>
              <input
                id={`${idPrefix}-note-title`}
                name="editorsNoteTitle"
                type="text"
                placeholder="Banner title (e.g. Weekend Spotlight — leave blank to hide)"
                value={config.editorsNoteTitle}
                onChange={(e) => setConfig((p) => ({ ...p, editorsNoteTitle: e.target.value }))}
                style={inputStyle}
              />
              <textarea
                id={`${idPrefix}-note-body`}
                name="editorsNoteBody"
                aria-label="Optional weekly highlight or founder's note message"
                rows={2}
                placeholder="Add an optional personal note for this Sunday's email (leave empty to hide banner)..."
                value={config.editorsNoteBody}
                onChange={(e) => setConfig((p) => ({ ...p, editorsNoteBody: e.target.value }))}
                style={{ ...inputStyle, resize: 'vertical' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '10px' }}>
              <div>
                <label htmlFor={`${idPrefix}-joined-heading`} style={labelStyle}>Joined Groups Heading</label>
                <input
                  id={`${idPrefix}-joined-heading`}
                  name="joinedSectionTitle"
                  type="text"
                  value={config.joinedSectionTitle}
                  onChange={(e) => setConfig((p) => ({ ...p, joinedSectionTitle: e.target.value }))}
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor={`${idPrefix}-local-heading`} style={labelStyle}>Nearby Picks Heading</label>
                <input
                  id={`${idPrefix}-local-heading`}
                  name="localPicksSectionTitle"
                  type="text"
                  value={config.localPicksSectionTitle}
                  onChange={(e) => setConfig((p) => ({ ...p, localPicksSectionTitle: e.target.value }))}
                  style={inputStyle}
                />
              </div>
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

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '4px' }}>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="btn btn-primary interactive-press"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 16px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF' }}
              >
                <Save size={14} /> {saving ? 'Saving...' : 'Save Template'}
              </button>

              <button
                type="button"
                onClick={handleSendTest}
                disabled={sendingTest}
                className="btn btn-outline interactive-press"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 14px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 700 }}
              >
                <Send size={14} /> {sendingTest ? 'Sending...' : 'Send Test to Me'}
              </button>

              <button
                type="button"
                onClick={() => setConfig(DEFAULT_WEEKLY_DIGEST_CONFIG)}
                className="interactive-press"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'transparent',
                  border: '1px solid var(--hairline-border)',
                  color: 'var(--ink-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={13} /> Reset Defaults
              </button>
            </div>
          </div>

          {/* Right: Live Rendered Email Preview */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <Eye size={13} /> Live Email Preview ({usingLiveData ? 'Real Upcoming Events' : 'Sample Events'})
              </span>
            </div>
            <div style={{ padding: '9px 12px', borderRadius: '10px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
              <strong style={{ color: 'var(--ink-primary)' }}>Subject:</strong> {preview.subject}
            </div>
            <iframe
              title="Weekly Digest Email Preview"
              sandbox=""
              srcDoc={preview.html}
              style={{
                width: '100%',
                height: '580px',
                borderRadius: '14px',
                border: '1px solid var(--hairline-border-strong)',
                background: '#0e0e0e',
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
