"use client";
import React, { useState, useEffect, useCallback } from 'react';
import {
  Storefront as Store,
  Medal as Award,
  CheckCircle as CheckCircle2,
  CalendarBlank as Calendar,
  Clock,
  Users,
  Check,
  X,
  ArrowSquareOut as ExternalLink,
  ShieldCheck,
  CircleNotch as Loader2,
  Sparkle as Sparkles,
  CreditCard,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { supabase } from '../lib/supabaseClient';
import { useAppContext } from '../context/AppContext';
import { cleanLocationName } from '../lib/location';
import { useToast } from './Toast';

export default function LeaderProposalsInbox({
  community,
  onEventCreated,
  onProposalUpdated,
}) {
  const { refreshData, refreshPartnerProposals } = useAppContext();
  const { toast } = useToast();

  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'business_sponsor' | 'guest_session'
  const [statusTab, setStatusTab] = useState('pending'); // 'pending' | 'approved' | 'declined'
  const [busyId, setBusyId] = useState(null);

  // Inline workshop scheduler state (no nested modal!)
  const [schedulingId, setSchedulingId] = useState(null);
  const [scheduleDate, setScheduleDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().split('T')[0];
  });
  const [scheduleTime, setScheduleTime] = useState('10:00');
  const [scheduleLocation, setScheduleLocation] = useState(
    cleanLocationName(community?.location_name || community?.location) || 'Local Meeting Point'
  );

  const loadProposals = useCallback(async () => {
    if (!community?.id) return;
    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) return;
      const res = await fetch(
        `/api/partner-proposals?communityId=${encodeURIComponent(community.id)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const json = await res.json();
        setProposals(Array.isArray(json?.proposals) ? json.proposals : []);
      }
    } catch (err) {
      console.warn('Could not load community proposals:', err?.message || err);
    } finally {
      setLoading(false);
    }
  }, [community?.id]);

  useEffect(() => {
    loadProposals();
  }, [loadProposals]);

  useEffect(() => {
    setScheduleLocation(
      cleanLocationName(community?.location_name || community?.location) || 'Local Meeting Point'
    );
  }, [community?.location_name, community?.location]);

  const handleReview = async (proposal, action, extra = {}) => {
    setBusyId(proposal.id);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Please sign in again');

      const res = await fetch('/api/partner-proposals', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          proposalId: proposal.id,
          action,
          ...extra,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Action failed');

      if (json?.proposal) {
        setProposals((prev) => prev.map((p) => (p.id === proposal.id ? json.proposal : p)));
      }
      setSchedulingId(null);

      if (action === 'approve') {
        if (proposal.type === 'business_sponsor') {
          toast.success(
            'Sponsor Approved! 🎉',
            `${proposal.title} has been sent their 1-tap Stripe payment link and will go live as soon as they activate.`
          );
        } else if (json?.event) {
          toast.success(
            'Workshop Published! 🎉',
            `"${proposal.title}" is now live on your community calendar.`
          );
          await refreshData?.();
          onEventCreated?.(json.event);
        } else {
          toast.success('Workshop Approved!', `${proposal.title} has been accepted.`);
        }
      } else if (action === 'decline') {
        toast.info('Proposal declined quietly.');
      }

      refreshPartnerProposals?.();
      onProposalUpdated?.(json?.proposal);
    } catch (err) {
      toast.error('Could not update proposal', err?.message || 'Please try again');
    } finally {
      setBusyId(null);
    }
  };

  const byType = proposals.filter((p) => typeFilter === 'all' || p.type === typeFilter);
  const pendingList = byType.filter((p) => p.status === 'pending');
  const approvedList = byType.filter(
    (p) => p.status === 'approved_awaiting_payment' || p.status === 'active'
  );
  const declinedList = byType.filter((p) => p.status === 'declined');

  const visibleList =
    statusTab === 'pending'
      ? pendingList
      : statusTab === 'approved'
        ? approvedList
        : declinedList;

  const sponsorPendingCount = proposals.filter(
    (p) => p.type === 'business_sponsor' && p.status === 'pending'
  ).length;
  const workshopPendingCount = proposals.filter(
    (p) => p.type === 'guest_session' && p.status === 'pending'
  ).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Type filter pills */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {[
          { id: 'all', label: `All (${proposals.length})` },
          {
            id: 'business_sponsor',
            label: `🏪 Sponsor Offers${sponsorPendingCount > 0 ? ` · ${sponsorPendingCount} new` : ''}`,
          },
          {
            id: 'guest_session',
            label: `🎓 Workshop Pitches${workshopPendingCount > 0 ? ` · ${workshopPendingCount} new` : ''}`,
          },
        ].map((t) => {
          const active = typeFilter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              style={{
                padding: '6px 12px',
                borderRadius: '99px',
                fontSize: '0.77rem',
                fontWeight: active ? 800 : 600,
                cursor: 'pointer',
                background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                border: active ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                color: active ? 'var(--brand-accent)' : 'var(--ink-secondary)',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Status filter tabs */}
      <div
        style={{
          display: 'flex',
          gap: '6px',
          borderBottom: '1px solid var(--hairline-border)',
          paddingBottom: '10px',
          flexWrap: 'wrap',
        }}
      >
        {[
          { id: 'pending', label: `Pending Review (${pendingList.length})` },
          { id: 'approved', label: `Approved & Live (${approvedList.length})` },
          { id: 'declined', label: `Declined (${declinedList.length})` },
        ].map((tab) => {
          const active = statusTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id)}
              style={{
                padding: '7px 12px',
                borderRadius: '9px',
                border: 'none',
                background: active ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div style={{ padding: '28px', textAlign: 'center', color: 'var(--ink-muted)', fontSize: '0.85rem' }}>
          <Loader2 size={20} className="spin" style={{ margin: '0 auto 8px' }} />
          Loading incoming offers...
        </div>
      ) : visibleList.length === 0 ? (
        <div
          style={{
            padding: '28px 18px',
            textAlign: 'center',
            background: 'var(--surface-elevated)',
            borderRadius: '14px',
            border: '1px dashed var(--hairline-border-strong)',
            color: 'var(--ink-secondary)',
            fontSize: '0.84rem',
          }}
        >
          <Sparkles size={24} color="var(--brand-accent)" style={{ margin: '0 auto 8px' }} />
          <div style={{ fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '4px' }}>
            No {statusTab} offers right now
          </div>
          <div>
            When local cafés, businesses, or instructors pitch {community?.name || 'your club'}, they appear right here for 1-tap approval.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {visibleList.map((prop) => {
            const isSponsor = prop.type === 'business_sponsor';
            const isBusy = busyId === prop.id;
            const isScheduling = schedulingId === prop.id;

            return (
              <div
                key={prop.id}
                style={{
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '16px',
                  padding: '15px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  {prop.bannerUrl && (
                    <img
                      src={prop.bannerUrl}
                      alt={prop.title}
                      style={{
                        width: '54px',
                        height: '54px',
                        borderRadius: '12px',
                        objectFit: 'cover',
                        flexShrink: 0,
                        border: '1px solid var(--hairline-border)',
                      }}
                    />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: '99px',
                          background: isSponsor ? 'rgba(245, 158, 11, 0.16)' : 'var(--brand-accent-soft)',
                          color: isSponsor ? '#d97706' : 'var(--brand-accent)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        {isSponsor ? <Store size={11} /> : <Award size={11} />}
                        {isSponsor
                          ? prop.tier === 'town_supporter'
                            ? 'Town Spotlight (£49/mo)'
                            : prop.tier === 'club_headline'
                              ? 'Club Headline Partner (£49/mo · £39.20/mo to club)'
                              : 'Club Supporter (£15/mo · £12/mo to club)'
                          : 'Guest Workshop (£0 upfront)'}
                      </span>

                      {prop.status === 'approved_awaiting_payment' && (
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '2px 8px', borderRadius: '99px', background: 'rgba(245, 158, 11, 0.15)', color: '#d97706', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <CreditCard size={11} /> Awaiting business Stripe payment
                        </span>
                      )}
                      {prop.status === 'active' && (
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '2px 8px', borderRadius: '99px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <CheckCircle2 size={11} /> Live
                        </span>
                      )}
                    </div>

                    <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--ink-primary)' }}>{prop.title}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                      From <strong>{prop.proposerName || prop.hostName || 'Local Partner'}</strong>
                      {prop.category ? ` · ${prop.category}` : ''}
                      {prop.website && (
                        <>
                          {' · '}
                          <a href={prop.website} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--brand-accent)', fontWeight: 600 }}>
                            Website <ExternalLink size={11} style={{ verticalAlign: 'middle' }} />
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {prop.description && (
                  <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                    {prop.description}
                  </p>
                )}

                {isSponsor && prop.perk && (
                  <div style={{ padding: '9px 12px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.25)', fontSize: '0.8rem', color: '#d97706', fontWeight: 600 }}>
                    🎁 Member Offer: {prop.perk}
                  </div>
                )}

                {!isSponsor && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      background: 'var(--surface-card)',
                      border: '1px solid var(--hairline-border)',
                      fontSize: '0.78rem',
                    }}
                  >
                    <div>
                      <div style={{ color: 'var(--ink-muted)', fontSize: '0.7rem' }}>Ticket Price</div>
                      <div style={{ fontWeight: 800, color: 'var(--ink-primary)' }}>
                        {prop.ticketPrice > 0 ? `£${prop.ticketPrice}` : 'Free Taster'}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--ink-muted)', fontSize: '0.7rem' }}>Your Club Fund</div>
                      <div style={{ fontWeight: 800, color: '#10b981' }}>+£{prop.clubCut || 0} / ticket</div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--ink-muted)', fontSize: '0.7rem' }}>Length &amp; Size</div>
                      <div style={{ fontWeight: 700, color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} /> {prop.duration || '90 mins'} · <Users size={12} /> {prop.minCapacity}–{prop.maxCapacity}
                      </div>
                    </div>
                    {prop.hasInsurance && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#10b981', fontWeight: 700 }}>
                        <ShieldCheck size={14} /> Insured Host
                      </div>
                    )}
                  </div>
                )}

                {!isSponsor && prop.qualifications && (
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                    🏅 Credentials: <strong>{prop.qualifications}</strong>
                  </div>
                )}

                {/* Inline Workshop Scheduler */}
                {isScheduling && !isSponsor && (
                  <div
                    style={{
                      padding: '14px',
                      borderRadius: '12px',
                      background: 'var(--surface-card)',
                      border: '1.5px solid var(--brand-accent)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                      Pick date &amp; publish directly to {community?.name}&apos;s calendar
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ink-muted)', marginBottom: '4px' }}>Date</label>
                        <input
                          type="date"
                          value={scheduleDate}
                          onChange={(e) => setScheduleDate(e.target.value)}
                          style={{
                            width: '100%',
                            padding: '8px 10px',
                            borderRadius: '9px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border-strong)',
                            color: 'var(--ink-primary)',
                            boxSizing: 'border-box',
                          }}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ink-muted)', marginBottom: '4px' }}>Start Time</label>
                        <input
                          type="time"
                          value={scheduleTime}
                          onChange={(e) => setScheduleTime(e.target.value)}
                          style={{
                            width: '100%',
                            padding: '8px 10px',
                            borderRadius: '9px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border-strong)',
                            color: 'var(--ink-primary)',
                            boxSizing: 'border-box',
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ink-muted)', marginBottom: '4px' }}>Meeting Point / Venue</label>
                      <input
                        type="text"
                        value={scheduleLocation}
                        onChange={(e) => setScheduleLocation(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '9px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border-strong)',
                          color: 'var(--ink-primary)',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        onClick={() => setSchedulingId(null)}
                        className="btn btn-outline"
                        style={{ padding: '7px 12px', borderRadius: '9px', fontSize: '0.78rem' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleReview(prop, 'approve', {
                            scheduleDate,
                            scheduleTime,
                            scheduleLocation,
                          })
                        }
                        className="btn btn-primary"
                        style={{ padding: '7px 14px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 800 }}
                      >
                        {isBusy ? 'Publishing...' : 'Confirm & Publish Event ✓'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Action buttons */}
                {prop.status === 'pending' && !isScheduling && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {isSponsor ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(prop, 'approve')}
                        className="btn btn-primary interactive-press"
                        style={{
                          flex: 1,
                          padding: '9px 14px',
                          borderRadius: '10px',
                          fontSize: '0.82rem',
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        {isBusy ? <Loader2 size={14} className="spin" /> : <Check size={15} />}
                        {prop.tier === 'town_supporter'
                          ? 'Approve Town Spotlight'
                          : prop.tier === 'club_headline'
                            ? 'Approve Headline Sponsor (£39.20/mo to club)'
                            : 'Approve Sponsor (£12/mo to club)'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setSchedulingId(prop.id)}
                        className="btn btn-primary interactive-press"
                        style={{
                          flex: 1,
                          padding: '9px 14px',
                          borderRadius: '10px',
                          fontSize: '0.82rem',
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        <Calendar size={15} /> Approve &amp; Pick Date
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReview(prop, 'decline')}
                      className="btn btn-outline interactive-press"
                      style={{
                        padding: '9px 14px',
                        borderRadius: '10px',
                        fontSize: '0.82rem',
                        color: 'var(--ink-secondary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <X size={15} /> Decline
                    </button>
                  </div>
                )}

                {prop.status === 'active' && (prop.sponsorId || prop.scheduledEventId) && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Link
                      href={prop.sponsorId ? `/sponsors/${prop.sponsorId}` : `/events/${prop.scheduledEventId}`}
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        color: 'var(--brand-accent)',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      {prop.sponsorId ? 'View Live Sponsor Profile' : 'View Live Workshop Event'} <ExternalLink size={13} />
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
