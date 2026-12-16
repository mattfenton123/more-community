"use client";
import React, { useState, useEffect, useMemo, useId } from 'react';
import { Sparkle as Sparkles, Eye, CursorClick as MousePointerClick, PaperPlaneRight as Send, Robot as Bot, CheckCircle as CheckCircle2, ArrowsClockwise as RefreshCw, Copy, Check } from '@phosphor-icons/react';
import { supabase } from '../../lib/supabaseClient';
import { buildSponsorImpactEmail } from '../../lib/sponsorReportTemplate';
import InfoExplainer from '../InfoExplainer';

export default function AiSponsorImpactPanel({
  sponsors = [],
  sponsorshipAssignments = [],
  communities = [],
  events = [],
  platformStats = {},
  toast,
}) {
  const idPrefix = useId();
  const [impact, setImpact] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [copiedMcp, setCopiedMcp] = useState(false);

  const [selectedSponsorName, setSelectedSponsorName] = useState(
    sponsors[0]?.name || 'Tunbridge Wells Local Partner'
  );
  const [recipientEmail, setRecipientEmail] = useState('');
  const [founderNote, setFounderNote] = useState('');

  const loadImpact = async () => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch('/api/admin/ai-sponsor-impact', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setImpact(json);
      }
    } catch (err) {
      console.warn('Could not load AI/sponsor impact:', err?.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadImpact();
  }, []);

  const ai = impact?.ai || {
    searches: 0,
    eventDetails: 0,
    communityLookups: 0,
    rsvpsPrepared: 0,
    rsvpsConfirmed: 0,
    byTown: {},
    byCommunity: {},
  };
  const spStats = impact?.sponsors || { totalViews: 0, totalClicks: 0, bySponsor: {} };
  const totalAiRecs = (ai.searches || 0) + (ai.eventDetails || 0) + (ai.communityLookups || 0);
  const totalAiBookings = (ai.rsvpsPrepared || 0) + (ai.rsvpsConfirmed || 0);

  const topTowns = useMemo(() => {
    return Object.entries(ai.byTown || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [ai.byTown]);

  const commById = useMemo(() => new Map((communities || []).map((c) => [c.id, c.name])), [communities]);

  const selectedSponsorObj = useMemo(
    () => (sponsors || []).find((s) => s.name === selectedSponsorName) || null,
    [sponsors, selectedSponsorName]
  );

  const previewReport = useMemo(() => {
    const spMetrics = selectedSponsorObj?.id ? spStats.bySponsor?.[selectedSponsorObj.id] : null;
    const spAssigns = selectedSponsorObj?.id
      ? (sponsorshipAssignments || []).filter((a) => a.sponsor_id === selectedSponsorObj.id)
      : [];
    const clubNames = spAssigns
      .map((a) => commById.get(a.target_id))
      .filter(Boolean);

    return buildSponsorImpactEmail({
      sponsorName: selectedSponsorName || 'Local Partner',
      communityNames: clubNames.length > 0 ? clubNames : ['Tunbridge Wells & Kent Communities'],
      totalMemberReach: platformStats?.totalMembers || platformStats?.totalUsers || communities.length * 6,
      eventsHosted: (events || []).length,
      profileViews: spMetrics?.views ?? spStats.totalViews,
      websiteClicks: spMetrics?.clicks ?? spStats.totalClicks,
      aiRecommendations: totalAiRecs,
      aiBookings: totalAiBookings,
      founderNote,
    });
  }, [
    selectedSponsorName,
    selectedSponsorObj,
    sponsorshipAssignments,
    commById,
    platformStats,
    communities.length,
    events,
    spStats,
    totalAiRecs,
    totalAiBookings,
    founderNote,
  ]);

  const handleSendReport = async (isTest) => {
    if (sending) return;
    setSending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      const res = await fetch('/api/admin/ai-sponsor-impact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          isTest,
          toEmail: isTest ? undefined : recipientEmail.trim(),
          sponsorName: selectedSponsorName || 'Local Partner',
          communityNames: ['Tunbridge Wells & Kent Communities'],
          totalMemberReach: platformStats?.totalMembers || platformStats?.totalUsers || communities.length * 6,
          eventsHosted: (events || []).length,
          profileViews: spStats.totalViews,
          websiteClicks: spStats.totalClicks,
          aiRecommendations: totalAiRecs,
          aiBookings: totalAiBookings,
          founderNote,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not send report.');
      toast?.success?.(
        isTest ? 'Preview Sent to Your Inbox!' : 'Sponsor Impact Report Sent!',
        `Delivered to ${json.sentTo}.`
      );
    } catch (err) {
      toast?.error?.('Send Failed', err?.message || 'Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleCopyMcp = () => {
    navigator.clipboard?.writeText('https://www.morecommunity.app/api/mcp');
    setCopiedMcp(true);
    toast?.success?.('Copied AI Connector Link!', 'Paste into Claude or ChatGPT connectors to let AI look up live local events.');
    setTimeout(() => setCopiedMcp(false), 2500);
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
    <div
      className="glass-panel"
      style={{
        padding: '22px',
        borderRadius: '18px',
        marginBottom: '22px',
        display: 'flex',
        flexDirection: 'column',
        gap: '18px',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(20, 184, 166, 0.14)', color: '#14b8a6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Bot size={18} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: 'var(--ink-primary)', display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span>AI Discovery &amp; Sponsor Impact Reports (Last 30 Days)</span>
              <InfoExplainer explainerKey="admin_ai_connector" size={14} label="What's this?" />
            </h3>
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
              Tracks when AI assistants recommend local meetups, sponsor profile clicks, and monthly sponsor thank-you emails (1st of each month, 9:00 AM UK)
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleCopyMcp}
            title="Copy the public AI Connector link (MCP) so AI assistants like Claude can recommend live More Community events"
            className="btn btn-outline interactive-press"
            style={{ padding: '7px 12px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            {copiedMcp ? <><Check size={13} /> Copied AI Connector Link</> : <><Copy size={13} /> Copy AI Connector Link</>}
          </button>
          <button
            type="button"
            onClick={loadImpact}
            disabled={loading}
            className="btn btn-outline interactive-press"
            style={{ padding: '7px 10px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {/* Live KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
        {[
          { label: 'AI Event Recommendations', value: totalAiRecs, sub: `${ai.searches || 0} searches · ${ai.eventDetails || 0} event lookups`, icon: Sparkles, color: '#14b8a6' },
          { label: 'AI Booking Links Created', value: ai.rsvpsPrepared || 0, sub: `${ai.rsvpsConfirmed || 0} confirmed bookings`, icon: CheckCircle2, color: '#22c55e' },
          { label: 'Sponsor Profile Views', value: spStats.totalViews || 0, sub: 'Live 30-day badge & profile views', icon: Eye, color: '#f59e0b' },
          { label: 'Sponsor Website Clicks', value: spStats.totalClicks || 0, sub: 'Outbound clicks & member perks', icon: MousePointerClick, color: '#eb5738' },
        ].map((kpi) => (
          <div key={kpi.label} style={{ padding: '14px', borderRadius: '14px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
              <kpi.icon size={13} color={kpi.color} /> {kpi.label}
            </div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--ink-primary)', marginTop: '4px' }}>
              {loading ? '—' : kpi.value.toLocaleString()}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>{kpi.sub}</div>
          </div>
        ))}
      </div>

      {topTowns.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
          <strong style={{ color: 'var(--ink-primary)' }}>Top AI-searched areas:</strong>
          {topTowns.map(([town, count]) => (
            <span key={town} style={{ padding: '3px 10px', borderRadius: '999px', background: 'rgba(20, 184, 166, 0.12)', color: '#2dd4bf', fontWeight: 700 }}>
              {town} ({count})
            </span>
          ))}
        </div>
      )}

      {/* Monthly Sponsor ROI Email Preview & 1-Click Send */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '18px', alignItems: 'start', borderTop: '1px solid var(--hairline-border)', paddingTop: '16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
          <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
            Monthly Sponsor Impact Email — Preview &amp; Send
          </div>

          <div>
            <label htmlFor={`${idPrefix}-sponsor-name`} style={labelStyle}>Sponsor / Partner Name</label>
            <input
              id={`${idPrefix}-sponsor-name`}
              name="sponsorName"
              type="text"
              value={selectedSponsorName}
              onChange={(e) => setSelectedSponsorName(e.target.value)}
              placeholder="e.g. Pantiles Coffee Roasters"
              style={inputStyle}
            />
          </div>

          <div>
            <label htmlFor={`${idPrefix}-sponsor-email`} style={labelStyle}>Sponsor Contact Email (optional for live send)</label>
            <input
              id={`${idPrefix}-sponsor-email`}
              name="recipientEmail"
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="partner@localbusiness.co.uk"
              style={inputStyle}
            />
          </div>

          <div>
            <label htmlFor={`${idPrefix}-founder-note`} style={labelStyle}>Optional Founder Note</label>
            <textarea
              id={`${idPrefix}-founder-note`}
              name="founderNote"
              rows={3}
              value={founderNote}
              onChange={(e) => setFounderNote(e.target.value)}
              placeholder="e.g. Huge turnout at this month's Dunorlan walk — members loved the coffee voucher!"
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '4px' }}>
            <button
              type="button"
              onClick={() => handleSendReport(true)}
              disabled={sending}
              className="btn btn-outline interactive-press"
              style={{ padding: '9px 14px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Send size={14} /> {sending ? 'Sending...' : 'Send Preview to Me'}
            </button>
            <button
              type="button"
              onClick={() => handleSendReport(false)}
              disabled={sending || !recipientEmail.trim()}
              className="btn btn-primary interactive-press"
              style={{ padding: '9px 15px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF', opacity: !recipientEmail.trim() ? 0.5 : 1, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Send size={14} /> Send to Sponsor
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Live Monthly Report Preview
          </div>
          <iframe
            title="Monthly Sponsor ROI Report Preview"
            sandbox=""
            srcDoc={previewReport.html}
            style={{
              width: '100%',
              height: '440px',
              borderRadius: '14px',
              border: '1px solid var(--hairline-border-strong)',
              background: '#121212',
            }}
          />
        </div>
      </div>
    </div>
  );
}
