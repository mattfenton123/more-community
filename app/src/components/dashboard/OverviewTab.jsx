"use client";
import { useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Pulse as Activity,
  ChartBar as BarChart3,
  Bell,
  CalendarBlank as Calendar,
  Camera,
  CaretDown as ChevronDown,
  CaretRight as ChevronRight,
  CaretUp as ChevronUp,
  Clock,
  Crop,
  CrownSimple as Crown,
  CurrencyDollar as DollarSign,
  DownloadSimple as Download,
  PencilSimple as Edit3,
  Globe,
  Heart,
  MapPin,
  Megaphone,
  ChatCircle as MessageCircle,
  Plus,
  CurrencyGbp as PoundSterling,
  QrCode,
  Broadcast as Radio,
  Scan as ScanLine,
  ShareNetwork as Share2,
  Shield,
  UserCheck,
  Users,
} from '@phosphor-icons/react';
import InfoExplainer from '../InfoExplainer';
import LeaderSetupChecklist from '../LeaderSetupChecklist';
import { SITE_ORIGIN } from '../../lib/eventLinks';
import { getWhatsAppShareUrl } from '../../lib/calendar';
import { getCommunityPath, getCommunitySlug } from '../../lib/communityLinks';
import { getProfilePath } from '../../lib/profileLinks';
import { cleanLocationName } from '../../lib/location';
import { resolveUserAvatar } from '../../lib/avatar';
import { hasCommunityModule } from '../../lib/communityExtras';
import { parseDateParts, getEngagementScore } from './DashboardShared';

const LeaderGrowthChart = dynamic(() => import('../LeaderGrowthChart'), { ssr: false });

export default function OverviewTab({
  bannerFileInputRef,
  communities,
  community,
  communityEvents,
  communityMessages,
  emptyEventForm,
  eventRsvps,
  events,
  getEventRevenue,
  growthData,
  handleCoverImageSelect,
  handleEditClick,
  isShieldActive,
  isUploading,
  leaderDrillDown,
  linkCopied,
  memberList,
  openEventWizard,
  pendingChapterApplications,
  pendingCoHostSignoffs,
  pendingPitchesCount,
  pendingProposedEvents,
  publishedEvents,
  recentActivity,
  router,
  setActiveTab,
  setCoverCropDraft,
  setEditingEventId,
  setEventForm,
  setEventsSubTab,
  setIsGuidelinesExpanded,
  setLeaderDrillDown,
  setLinkCopied,
  setModalType,
  setOpenSettingsGroup,
  setPeopleSubTab,
  setRollCallEvent,
  setShowClubQRModal,
  setShowScanner,
  setShowShieldModal,
  stats,
  toast,
  user,
  users
}) {
  const [showGrowthAnalytics, setShowGrowthAnalytics] = useState(false);

  const isChecklistIncomplete = !(
    Boolean(community?.image || community?.cover_image) &&
    Boolean(community?.description && community.description.trim().length >= 20) &&
    (communityEvents || []).length > 0 &&
    Boolean(community?.guidelines && community.guidelines.length > 0) &&
    Boolean(community?.whatsapp_group || community?.whatsapp || community?.instagram || (community?.members || 0) > 1)
  );

  const setupChecklistBlock = (
    <LeaderSetupChecklist
      community={community}
      events={communityEvents}
      onOpenEventModal={() => {
        setEditingEventId(null);
        setEventForm(emptyEventForm);
        setModalType('event');
      }}
      onOpenSettings={(section) => {
        setActiveTab('settings');
        if (section === 'guidelines') {
          setOpenSettingsGroup('branding');
          setIsGuidelinesExpanded(true);
        }
      }}
    />
  );

  return (
            <>
              {/* Compact Club Identity Strip — keeps Needs Attention & Next Event immediately above the fold on mobile */}
              <div style={{ padding: '0 20px', marginBottom: '14px' }}>
                <input
                  type="file"
                  ref={bannerFileInputRef}
                  onChange={(e) => handleCoverImageSelect(e, true)}
                  accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp"
                  style={{ display: 'none' }}
                />
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: '16px',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: '1 1 200px' }}>
                    <button
                      type="button"
                      onClick={() => bannerFileInputRef.current?.click()}
                      disabled={isUploading}
                      title="Change club cover photo"
                      style={{
                        position: 'relative',
                        width: '56px',
                        height: '56px',
                        borderRadius: '13px',
                        overflow: 'hidden',
                        border: '1px solid var(--hairline-border-strong)',
                        background: 'var(--surface-elevated)',
                        padding: 0,
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      {(community.cover_image || community.image) ? (
                        <img
                          src={community.cover_image || community.image}
                          alt={community.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      ) : (
                        <Camera size={20} color="var(--ink-muted)" />
                      )}
                    </button>
                    <div style={{ minWidth: 0 }}>
                      <h3 style={{ margin: 0, color: 'var(--ink-primary)', fontSize: '1.08rem', fontWeight: 800, fontFamily: 'var(--font-heading)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {community.name}
                      </h3>
                      <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {stats.totalMembers || 0} member{(stats.totalMembers || 0) === 1 ? '' : 's'} · {cleanLocationName(community.location_name) || 'Local Community'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    {(community.cover_image || community.image) && (
                      <button
                        type="button"
                        onClick={() =>
                          setCoverCropDraft({
                            src: community.cover_image || community.image,
                            fileName: 'club-cover.jpg',
                            directSave: true,
                            revokeOnClose: false,
                          })
                        }
                        disabled={isUploading}
                        title="Crop or reposition cover photo"
                        className="btn btn-outline interactive-press"
                        style={{ padding: '6px 9px', borderRadius: '9px', fontSize: '0.73rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Crop size={13} /> Crop
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => bannerFileInputRef.current?.click()}
                      disabled={isUploading}
                      className="btn btn-outline interactive-press"
                      style={{ padding: '6px 9px', borderRadius: '9px', fontSize: '0.73rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <Camera size={13} /> {isUploading ? '...' : 'Cover'}
                    </button>
                    <button
                      type="button"
                      onClick={handleEditClick}
                      className="btn btn-primary interactive-press"
                      style={{ padding: '6px 12px', borderRadius: '9px', fontSize: '0.74rem', fontWeight: 700, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      <Edit3 size={13} /> Edit
                    </button>
                  </div>
                </div>
              </div>

              {/* Unified "Needs Attention" Queue (combines Join Approvals, Co-Host Sign-Offs, Event Proposals, Partner Pitches & Chapter Applications) */}
              {((stats.pendingJoinRequestsCount || 0) > 0 || pendingCoHostSignoffs.length > 0 || pendingProposedEvents.length > 0 || pendingPitchesCount > 0 || pendingChapterApplications.length > 0) && (
                <div style={{ padding: '0 20px', marginBottom: '16px' }}>
                  <div style={{
                    background: 'var(--surface-card)',
                    border: '1.5px solid rgba(235, 87, 56, 0.38)',
                    borderRadius: '16px',
                    padding: '14px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--brand-accent)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Bell size={13} /> Needs Your Attention
                      </span>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, background: 'var(--brand-accent)', color: '#FFFFFF', padding: '2px 8px', borderRadius: '99px' }}>
                        {(stats.pendingJoinRequestsCount || 0) + pendingCoHostSignoffs.length + pendingProposedEvents.length + pendingPitchesCount + pendingChapterApplications.length} pending
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {pendingCoHostSignoffs.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                          <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                              {pendingCoHostSignoffs.length} Co-Host Sign-Off{pendingCoHostSignoffs.length > 1 ? 's' : ''}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>Partner events waiting for your 1-tap approval to appear on both calendars</div>
                          </div>
                          <button type="button" onClick={() => { setActiveTab('events'); setEventsSubTab('my-events'); }} className="btn btn-primary interactive-press" style={{ padding: '7px 12px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 700, color: '#FFFFFF' }}>
                            Review →
                          </button>
                        </div>
                      )}
                      {(stats.pendingJoinRequestsCount || 0) > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                          <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                              {stats.pendingJoinRequestsCount} Event Join Request{stats.pendingJoinRequestsCount > 1 ? 's' : ''}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>Attendees waiting for host approval to unlock exact location</div>
                          </div>
                          <button type="button" onClick={() => { setActiveTab('events'); setEventsSubTab('my-events'); }} className="btn btn-primary interactive-press" style={{ padding: '7px 12px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 700, color: '#FFFFFF' }}>
                            Review →
                          </button>
                        </div>
                      )}

                      {pendingProposedEvents.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                          <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                              {pendingProposedEvents.length} Member Event Proposal{pendingProposedEvents.length > 1 ? 's' : ''}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>Hidden from public calendar until you approve or edit</div>
                          </div>
                          <button type="button" onClick={() => { setActiveTab('events'); setEventsSubTab('my-events'); }} className="btn btn-primary interactive-press" style={{ padding: '7px 12px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 700, color: '#FFFFFF' }}>
                            Review →
                          </button>
                        </div>
                      )}

                      {pendingPitchesCount > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                          <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                              {pendingPitchesCount} Local Partner / Sponsor Pitch{pendingPitchesCount > 1 ? 'es' : ''}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>Guest workshops or local perks pitched to {community?.name}</div>
                          </div>
                          <button type="button" onClick={() => setModalType('pitches-review')} className="btn btn-primary interactive-press" style={{ padding: '7px 12px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 700, color: '#FFFFFF' }}>
                            Review →
                          </button>
                        </div>
                      )}

                      {pendingChapterApplications.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                          <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                              {pendingChapterApplications.length} Chapter Application{pendingChapterApplications.length > 1 ? 's' : ''}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>New local chapters waiting for your sign-off</div>
                          </div>
                          <button type="button" onClick={() => setModalType('chapter-info')} className="btn btn-primary interactive-press" style={{ padding: '7px 12px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 700, color: '#FFFFFF' }}>
                            Review →
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Brand-New Group Launch Checklist pinned at top until all 4 steps are done */}
              {isChecklistIncomplete && (
                <div style={{ padding: '0 20px', marginBottom: '16px' }}>
                  {setupChecklistBlock}
                </div>
              )}

              {/* Section 1: Up Next & Priority */}
              <div style={{ padding: '0 20px', marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--ink-muted)' }}>
                  Up Next &amp; Priority
                </span>
                {stats.nextEvent && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('events')}
                    style={{ background: 'none', border: 'none', padding: 0, fontSize: '0.73rem', fontWeight: 700, color: 'var(--brand-accent)', cursor: 'pointer' }}
                  >
                    Full schedule →
                  </button>
                )}
              </div>

              {/* Priority Action #1: Next Upcoming Event Hero Card (with Meetup Day Mode shortcuts) */}
              {stats.nextEvent ? (() => {
                const nextEventGoingCount = (eventRsvps?.[stats.nextEvent.id] || []).filter(
                  (r) => r.status === 'going' || r.status === 'checked_in'
                ).length;
                const isToday = stats.daysToNext === 0;
                const showLowRsvpNudge = !isToday && stats.daysToNext >= 0 && stats.daysToNext <= 2 && nextEventGoingCount < 4;
                return (
                <div style={{ padding: '0 20px', marginBottom: '16px' }}>
                  <div 
                    onClick={() => setActiveTab(isToday ? 'event-day' : 'events')}
                    className="interactive-press stagger-item"
                    style={{
                      background: 'var(--surface-card)',
                      border: isToday ? '1.5px solid rgba(22, 163, 74, 0.5)' : '1.5px solid rgba(235, 87, 56, 0.35)',
                      borderRadius: '16px', padding: '16px 18px', cursor: 'pointer',
                      display: 'flex', flexDirection: 'column', gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <div style={{ width: '54px', height: '58px', background: isToday ? 'rgba(22, 163, 74, 0.14)' : 'var(--brand-accent-soft)', border: isToday ? '1px solid rgba(22, 163, 74, 0.35)' : '1px solid rgba(235, 87, 56, 0.25)', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--ink-primary)', lineHeight: 1 }}>{parseDateParts(stats.nextEvent.date).day}</div>
                        <div style={{ fontSize: '0.64rem', color: isToday ? '#16a34a' : 'var(--brand-accent)', fontWeight: 700, textTransform: 'uppercase', marginTop: '2px' }}>{parseDateParts(stats.nextEvent.date).month}</div>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: isToday ? '#16a34a' : 'var(--brand-accent)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '2px' }}>
                          {isToday ? '● Today · Event Day Live' : stats.daysToNext === 1 ? '⏰ Tomorrow' : `Next Event · In ${stats.daysToNext} days`}
                        </div>
                        <div style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '1.02rem', fontFamily: 'var(--font-heading)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{stats.nextEvent.title}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '3px' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Clock size={12} /> {stats.nextEvent.time}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Users size={12} /> {nextEventGoingCount} going</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><MapPin size={12} /> {cleanLocationName(stats.nextEvent.location)}</span>
                        </div>
                      </div>
                      <ChevronRight size={18} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                    </div>

                    {/* 48h Low-RSVP WhatsApp Nudge */}
                    {showLowRsvpNudge && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '11px',
                          background: 'rgba(245, 158, 11, 0.1)',
                          border: '1px solid rgba(245, 158, 11, 0.32)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ fontSize: '0.76rem', color: 'var(--ink-primary)', fontWeight: 600 }}>
                          📣 {nextEventGoingCount === 0 ? 'No RSVPs yet' : `Only ${nextEventGoingCount} going so far`} — drop a quick WhatsApp nudge to fill spots!
                        </div>
                        <a
                          href={getWhatsAppShareUrl(stats.nextEvent, community?.name, events)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="interactive-press"
                          style={{
                            padding: '6px 11px',
                            borderRadius: '999px',
                            background: '#16a34a',
                            color: '#FFFFFF',
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            flexShrink: 0,
                          }}
                        >
                          <Share2 size={12} /> Share on WhatsApp
                        </a>
                      </div>
                    )}

                    {/* 1-tap Meetup Day actions */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px', borderTop: '1px solid var(--hairline-border)', paddingTop: '12px' }}
                    >
                      <button
                        type="button"
                        onClick={() => isToday ? setActiveTab('event-day') : setRollCallEvent(stats.nextEvent)}
                        className="interactive-press"
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: 'rgba(22, 163, 74, 0.14)',
                          border: '1px solid rgba(22, 163, 74, 0.35)',
                          color: '#16a34a',
                          fontSize: '0.8rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {isToday ? <><Radio size={15} /> Event Day Hub</> : <><UserCheck size={15} /> Registration &amp; QR</>}
                      </button>
                      <button
                        type="button"
                        onClick={() => router.push(`/chat/event/${encodeURIComponent(stats.nextEvent.id)}`)}
                        className="interactive-press"
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border-strong)',
                          color: 'var(--ink-primary)',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <MessageCircle size={15} color="var(--teal-300)" /> Event Chat
                      </button>
                    </div>
                  </div>
                </div>
                );
              })() : (
                <div style={{ padding: '0 20px', marginBottom: '16px' }}>
                  <div 
                    onClick={() => openEventWizard()}
                    className="interactive-press"
                    style={{
                      background: 'var(--surface-card)',
                      border: '1.5px dashed rgba(235, 87, 56, 0.4)',
                      borderRadius: '16px', padding: '22px 20px', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'linear-gradient(135deg, var(--brand-accent), var(--brand-accent-pressed))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Plus size={22} color="#FFFFFF" />
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '1.02rem', fontFamily: 'var(--font-heading)' }}>Schedule Your Next Meetup</div>
                        <div style={{ color: 'var(--ink-secondary)', fontSize: '0.8rem', marginTop: '2px' }}>No upcoming events yet — launch one in under a minute or draft 4 weeks with AI Co-Pilot.</div>
                      </div>
                    </div>
                    <span className="btn btn-primary" style={{ padding: '8px 14px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF' }}>
                      Create Event →
                    </span>
                  </div>
                </div>
              )}

              {/* Section 2: Quick Actions */}
              <div style={{ padding: '0 20px', marginBottom: '20px' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--ink-muted)', marginBottom: '8px' }}>
                  Quick Actions
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
                  {[
                    { label: 'New Event', icon: Plus, color: '#EB5738', action: () => openEventWizard() },
                    {
                      label: 'Copy Link',
                      icon: Share2,
                      color: '#16a34a',
                      action: () => {
                        const url = `${SITE_ORIGIN}/community/${getCommunitySlug(community, communities)}`;
                        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                          navigator.clipboard.writeText(url);
                          toast.success('Community Link Copied!', 'Ready to paste into WhatsApp, Instagram, or email.');
                        } else {
                          setShowClubQRModal(true);
                        }
                      }
                    },
                    { label: 'Announce', icon: Megaphone, color: '#2563eb', action: () => setActiveTab('social hub') },
                    { label: 'Invite QR', icon: QrCode, color: '#7c3aed', action: () => setShowClubQRModal(true) },
                  ].map(a => (
                    <button key={a.label} onClick={a.action} className="interactive-press" style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', padding: '12px 4px',
                      background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px',
                      color: 'var(--ink-primary)', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 700, minWidth: 0
                    }}>
                      <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: `${a.color}16`, color: a.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <a.icon size={17} />
                      </div>
                      <span style={{ whiteSpace: 'nowrap' }}>{a.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Section 3: Club Health & Numbers */}
              <div style={{ padding: '0 20px', marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--ink-muted)' }}>
                  Club Snapshot
                </span>
                <span style={{ fontSize: '0.71rem', color: 'var(--ink-muted)' }}>
                  Tap any card for details
                </span>
              </div>

              {/* Stats Grid - Free-club-smart KPIs (replaces £0 Revenue with Waivers or Upcoming Sessions for free clubs) */}
              <div style={{ padding: '0 20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: leaderDrillDown ? '0' : '22px' }}>
                {(() => {
                  const isFreeClubZeroRev =
                    (stats.totalRevenue || 0) === 0 &&
                    (String(community?.cost || 'Free').toLowerCase() === 'free' || !(Number(community?.subscription_price) > 0));
                  const hasWaiverMod = hasCommunityModule(community, 'waiver');
                  const waiversSignedCount = Object.keys(community?.waiver_signatures || {}).length;
                  const thirdKpi = isFreeClubZeroRev
                    ? hasWaiverMod
                      ? { key: 'waivers', value: waiversSignedCount, label: 'Waivers Signed', icon: Shield, color: '#10b981', accent: '#10b981', jumpTab: 'modules', hint: 'Open waiver log' }
                      : { key: 'upcoming_all', value: (publishedEvents || []).length, label: 'Scheduled Events', icon: Calendar, color: '#38bdf8', accent: '#38bdf8', jumpTab: 'events', hint: 'Open schedule' }
                    : { key: 'revenue', value: `£${stats.totalRevenue || 0}`, label: 'Total Revenue', icon: PoundSterling, color: '#f59e0b', accent: '#f59e0b' };
                  return [
                    { key: 'members', value: stats.totalMembers || 0, label: 'Total Members', icon: Users, color: 'var(--ink-primary)' },
                    { key: 'active', value: stats.activeMembers || 0, label: 'Active Members', icon: Activity, color: '#22c55e', accent: '#22c55e' },
                    thirdKpi,
                    { key: 'events', value: stats.eventsThisMonth || 0, label: 'Events This Month', icon: Calendar, color: 'var(--teal-400)' },
                    { key: 'checkin', value: `${stats.checkinRate || 0}%`, label: 'Check-in Rate', icon: ScanLine, color: '#3b82f6', accent: '#3b82f6' },
                    { key: 'repeat', value: stats.repeatAttendeesCount || 0, label: 'Repeat Regulars', icon: Heart, color: '#a78bfa', accent: '#a78bfa' },
                  ];
                })().map(s => (
                  <button
                    key={s.key}
                    onClick={() => {
                      if (s.jumpTab) {
                        setActiveTab(s.jumpTab);
                      } else {
                        setLeaderDrillDown(leaderDrillDown === s.key ? null : s.key);
                      }
                    }}
                    className="interactive-press"
                    style={{
                      all: 'unset', display: 'block', cursor: 'pointer', borderRadius: '14px',
                      outline: leaderDrillDown === s.key ? `2px solid ${s.accent || s.color || 'white'}` : '2px solid transparent',
                      transition: 'outline 0.2s'
                    }}
                  >
                    <div className="glass-panel stagger-item" style={{
                      padding: '16px', borderRadius: '14px',
                      ...(s.accent ? { border: `1px solid ${s.accent}30`, background: `linear-gradient(135deg, ${s.accent}10 0%, ${s.accent}02 100%)` } : {})
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <div style={{ fontSize: '1.8rem', fontFamily: 'var(--font-heading)', fontWeight: 700, color: s.color || 'white' }}>{s.value}</div>
                        <s.icon size={18} color={s.color || 'var(--ink-muted)'} />
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--ink-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{s.label}</div>
                      <div style={{ fontSize: '0.68rem', color: leaderDrillDown === s.key ? (s.accent || s.color || 'var(--ink-primary)') : 'var(--ink-muted)', marginTop: '6px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        {s.hint ? (
                          <>{s.hint} <ChevronRight size={12} /></>
                        ) : leaderDrillDown === s.key ? (
                          <>Hide details <ChevronUp size={12} /></>
                        ) : (
                          <>View breakdown <ChevronRight size={12} /></>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Drill-down panel */}
              {leaderDrillDown && (
                <div style={{ margin: '12px 20px 24px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '16px', padding: '20px' }}>

                  {/* Members */}
                  {leaderDrillDown === 'members' && (
                    <>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-primary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Users size={14} /> Member Breakdown
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginBottom: '16px' }}>
                        {[
                          { label: 'Total',    value: stats.totalMembers || 0,                                             color: 'var(--ink-primary)' },
                          { label: 'Active',   value: stats.activeMembers || 0,                                            color: '#22c55e' },
                          { label: 'Inactive', value: (stats.totalMembers || 0) - (stats.activeMembers || 0),              color: '#6b7280' },
                        ].map(r => (
                          <div key={r.label} style={{ padding: '12px', background: 'var(--surface-elevated)', borderRadius: '10px', textAlign: 'center' }}>
                            <div style={{ fontSize: '1.4rem', fontWeight: 700, color: r.color, fontFamily: 'var(--font-heading)' }}>{r.value}</div>
                            <div style={{ fontSize: '0.65rem', color: 'var(--ink-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>{r.label}</div>
                          </div>
                        ))}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginBottom: '10px', fontWeight: 600 }}>Top engaged members</div>
                      {memberList.map(m => {
                        const u = users.find(x => x.id === m.userId);
                        if (!u) return null;
                        return { u, score: getEngagementScore(m, events, eventRsvps, communityMessages, community.id) };
                      }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 5).map(({ u, score }) => (
                        <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 0', borderBottom: '1px solid var(--hairline-border)' }}>
                          <img src={resolveUserAvatar(u)} alt={u.name} style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }} />
                          <span style={{ flex: 1, fontSize: '0.85rem', color: 'var(--ink-primary)' }}>{u.name}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <div style={{ width: '40px', height: '4px', background: 'var(--surface-elevated)', borderRadius: '99px', overflow: 'hidden' }}>
                              <div style={{ width: `${score}%`, height: '100%', background: score >= 60 ? '#22c55e' : score >= 30 ? '#f59e0b' : '#6b7280', borderRadius: '99px' }} />
                            </div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--ink-secondary)', minWidth: '32px', textAlign: 'right' }}>{score}%</span>
                          </div>
                        </div>
                      ))}
                      <button onClick={() => { setActiveTab('people'); setLeaderDrillDown(null); }} style={{ marginTop: '14px', background: 'none', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', borderRadius: '8px', padding: '8px 16px', fontSize: '0.8rem', cursor: 'pointer', width: '100%', fontWeight: 600 }}>Manage Members →</button>
                    </>
                  )}

                  {/* Active Members */}
                  {leaderDrillDown === 'active' && (
                    <>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-primary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Activity size={14} /> Active Member Insights
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '16px' }}>
                        <div style={{ padding: '14px', background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', borderRadius: '12px', textAlign: 'center' }}>
                          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#22c55e', fontFamily: 'var(--font-heading)' }}>{stats.activeMembers || 0}</div>
                          <div style={{ fontSize: '0.65rem', color: 'var(--ink-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>Active (30%+ eng.)</div>
                        </div>
                        <div style={{ padding: '14px', background: 'rgba(107,114,128,0.08)', border: '1px solid rgba(107,114,128,0.2)', borderRadius: '12px', textAlign: 'center' }}>
                          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#6b7280', fontFamily: 'var(--font-heading)' }}>{(stats.totalMembers || 0) - (stats.activeMembers || 0)}</div>
                          <div style={{ fontSize: '0.65rem', color: 'var(--ink-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>Need Re-engaging</div>
                        </div>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.6, marginBottom: '14px' }}>
                        Members are marked active if they have come to a meetup or posted in chat. Use Member Insights to send a friendly check-in to anyone you haven&rsquo;t seen in a while.
                      </div>
                      <button onClick={() => { setActiveTab('people'); setPeopleSubTab('crm'); setLeaderDrillDown(null); }} style={{ background: 'none', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', borderRadius: '8px', padding: '8px 16px', fontSize: '0.8rem', cursor: 'pointer', width: '100%', fontWeight: 600 }}>Open Member Insights →</button>
                    </>
                  )}

                  {/* Revenue */}
                  {leaderDrillDown === 'revenue' && (
                    <>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-primary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <DollarSign size={14} /> Revenue Breakdown
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '16px' }}>
                        <div style={{ padding: '14px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: '12px' }}>
                          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#f59e0b', fontFamily: 'var(--font-heading)' }}>£{stats.totalRevenue || 0}</div>
                          <div style={{ fontSize: '0.65rem', color: 'var(--ink-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>All Time</div>
                        </div>
                        <div style={{ padding: '14px', background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', borderRadius: '12px' }}>
                          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#22c55e', fontFamily: 'var(--font-heading)' }}>£{stats.monthRevenue || 0}</div>
                          <div style={{ fontSize: '0.65rem', color: 'var(--ink-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>This Month</div>
                        </div>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginBottom: '10px', fontWeight: 600 }}>Revenue by event</div>
                      {communityEvents.filter(e => (e.ticketPrice || 0) > 0).map(e => {
                        const r = getEventRevenue(e);
                        return (
                          <div key={e.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--hairline-border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <span style={{ fontSize: '0.85rem', color: 'var(--ink-primary)' }}>{e.title}</span>
                              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#f59e0b' }}>£{r.revenue}</span>
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>{r.rsvpCount} tickets × £{r.price}</div>
                          </div>
                        );
                      })}
                      {communityEvents.filter(e => (e.ticketPrice || 0) > 0).length === 0 && (
                        <div style={{ color: 'var(--ink-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '16px' }}>No paid events yet. Add a ticket price when creating your next event.</div>
                      )}
                      <button onClick={() => { setActiveTab('monetisation'); setLeaderDrillDown(null); }} style={{ marginTop: '14px', background: 'none', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', borderRadius: '8px', padding: '8px 16px', fontSize: '0.8rem', cursor: 'pointer', width: '100%', fontWeight: 600 }}>Club Finances →</button>
                    </>
                  )}

                  {/* Events This Month */}
                  {leaderDrillDown === 'events' && (
                    <>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-primary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Calendar size={14} /> Events This Month
                      </div>
                      {(() => {
                        const now = new Date();
                        const thisMonthEvents = publishedEvents.filter(e => {
                          if (!e.date) return false;
                          const d = new Date(e.date + 'T00:00:00');
                          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
                        });
                        if (thisMonthEvents.length === 0) return (
                          <div style={{ color: 'var(--ink-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '16px' }}>No events this month. Create one!</div>
                        );
                        return thisMonthEvents.map(e => {
                          const r = getEventRevenue(e);
                          const isPast = new Date(e.date + 'T00:00:00') < now;
                          return (
                            <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 0', borderBottom: '1px solid var(--hairline-border)' }}>
                              <div style={{ width: '36px', height: '40px', background: isPast ? 'rgba(107,114,128,0.15)' : 'rgba(235, 87, 56,0.12)', borderRadius: '8px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                <div style={{ fontSize: '1rem', fontWeight: 700, color: isPast ? 'var(--ink-secondary)' : 'var(--teal-300)', lineHeight: 1 }}>{new Date(e.date + 'T00:00:00').getDate()}</div>
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '0.85rem', color: 'var(--ink-primary)', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.title}</div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>{r.rsvpCount} going{r.revenue > 0 ? ` · £${r.revenue}` : ''}</div>
                              </div>
                              <span style={{ fontSize: '0.65rem', fontWeight: 600, color: isPast ? 'var(--ink-muted)' : '#22c55e', background: isPast ? 'rgba(107,114,128,0.1)' : 'rgba(34,197,94,0.1)', padding: '3px 7px', borderRadius: '6px' }}>{isPast ? 'Past' : 'Upcoming'}</span>
                            </div>
                          );
                        });
                      })()}
                      <button onClick={() => { setActiveTab('events'); setLeaderDrillDown(null); }} style={{ marginTop: '14px', background: 'none', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', borderRadius: '8px', padding: '8px 16px', fontSize: '0.8rem', cursor: 'pointer', width: '100%', fontWeight: 600 }}>View All Events →</button>
                    </>
                  )}

                  {/* Check-in & Member Retention Analytics */}
                  {leaderDrillDown === 'checkin' && (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-primary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <ScanLine size={15} color="var(--teal-400)" /> Attendance &amp; Regular Faces
                        </div>
                        <button
                          onClick={() => {
                            if (!communityEvents || communityEvents.length === 0) {
                              toast.info('No events', 'No attendance data to export.');
                              return;
                            }
                            const rows = [
                              ['Event Title', 'Event Date', 'Member Name', 'Member Email', 'RSVP Status', 'Checked In', 'Referred By']
                            ];
                            communityEvents.forEach(e => {
                              const rsvps = eventRsvps[e.id] || [];
                              rsvps.forEach(r => {
                                const u = users.find(x => x.id === r.userId);
                                rows.push([
                                  `"${(e.title || '').replace(/"/g, '""')}"`,
                                  `"${e.date || ''}"`,
                                  `"${(u?.name || 'Member').replace(/"/g, '""')}"`,
                                  `"${(u?.email || '').replace(/"/g, '""')}"`,
                                  `"${r.status || 'going'}"`,
                                  r.checkedIn || r.status === 'checked_in' ? 'Yes' : 'No',
                                  `"${r.referred_by || r.referredBy || 'Direct'}"`
                                ]);
                              });
                            });
                            const csvContent = 'data:text/csv;charset=utf-8,' + rows.map(r => r.join(',')).join('\n');
                            const encodedUri = encodeURI(csvContent);
                            const link = document.createElement('a');
                            link.setAttribute('href', encodedUri);
                            link.setAttribute('download', `${community?.name?.toLowerCase().replace(/[^a-z0-9]/g, '_') || 'community'}_attendance_roster.csv`);
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);
                            toast.success('Roster Exported!', 'Attendance CSV downloaded successfully.');
                          }}
                          className="interactive-press"
                          style={{
                            padding: '6px 12px', borderRadius: '8px',
                            background: 'rgba(235, 87, 56,0.12)', border: '1px solid rgba(235, 87, 56,0.25)',
                            color: 'var(--teal-300)', fontSize: '0.75rem', fontWeight: 600,
                            display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer'
                          }}
                        >
                          <Download size={13} /> Export Roster (.CSV)
                        </button>
                      </div>

                      {(() => {
                        let totalR = 0, totalC = 0, referralCount = 0;
                        const attendeeCounts = {};
                        communityEvents.forEach(e => {
                          const rsvps = eventRsvps[e.id] || [];
                          rsvps.forEach(r => {
                            if (r.status === 'going' || r.status === 'checked_in') {
                              totalR++;
                              if (r.referred_by || r.referredBy) referralCount++;
                              if (r.checkedIn || r.status === 'checked_in') {
                                totalC++;
                                attendeeCounts[r.userId] = (attendeeCounts[r.userId] || 0) + 1;
                              }
                            }
                          });
                        });
                        const uniqueAttendees = Object.keys(attendeeCounts).length;
                        const repeatAttendees = Object.values(attendeeCounts).filter(c => c >= 2).length;
                        const retentionRate = uniqueAttendees > 0 ? Math.round((repeatAttendees / uniqueAttendees) * 100) : 0;
                        const checkinRate = totalR > 0 ? Math.round((totalC / totalR) * 100) : 0;

                        return (
                          <>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px', marginBottom: '16px' }}>
                              {[
                                { label: 'Total RSVPs',   value: totalR,              color: '#a78bfa' },
                                { label: 'Checked In',    value: totalC,              color: '#22c55e' },
                                { label: 'Check-in Rate', value: `${checkinRate}%`,   color: '#3b82f6' },
                                { label: 'Returning',value: `${retentionRate}%`, color: '#f59e0b', sub: `${repeatAttendees} regulars` },
                              ].map(r => (
                                <div key={r.label} style={{ padding: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px', textAlign: 'center' }}>
                                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: r.color, fontFamily: 'var(--font-heading)' }}>{r.value}</div>
                                  <div style={{ fontSize: '0.65rem', color: 'var(--ink-secondary)', textTransform: 'uppercase', fontWeight: 600, marginTop: '2px' }}>{r.label}</div>
                                  {r.sub && <div style={{ fontSize: '0.62rem', color: 'var(--ink-muted)', marginTop: '2px' }}>{r.sub}</div>}
                                </div>
                              ))}
                            </div>

                            {/* Retention & Referral summary cards */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '16px' }}>
                              <div style={{ padding: '12px', background: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: '12px' }}>
                                <div style={{ fontSize: '0.72rem', color: '#15803D', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
                                  Regular Faces
                                </div>
                                <div style={{ fontSize: '0.82rem', color: 'var(--ink-primary)', lineHeight: 1.4 }}>
                                  <strong>{repeatAttendees}</strong> members have come along to 2+ meetups — <strong>{retentionRate}%</strong> come back again!
                                </div>
                              </div>
                              <div style={{ padding: '12px', background: 'rgba(56,189,248,0.06)', border: '1px solid rgba(56,189,248,0.15)', borderRadius: '12px' }}>
                                <div style={{ fontSize: '0.72rem', color: 'var(--teal-300)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
                                  Word of Mouth
                                </div>
                                <div style={{ fontSize: '0.82rem', color: 'var(--ink-primary)', lineHeight: 1.4 }}>
                                  <strong>{referralCount}</strong> bookings originated from member referral share links.
                                </div>
                              </div>
                            </div>
                          </>
                        );
                      })()}

                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginBottom: '10px', fontWeight: 600 }}>Check-in Performance by Event</div>
                      {communityEvents.filter(e => (eventRsvps[e.id] || []).some(r => r.status === 'going')).map(e => {
                        const rsvps = eventRsvps[e.id] || [];
                        const going = rsvps.filter(r => r.status === 'going' || r.status === 'checked_in').length;
                        const checkedIn = rsvps.filter(r => r.checkedIn || r.status === 'checked_in').length;
                        const pct = going > 0 ? Math.round((checkedIn / going) * 100) : 0;
                        return (
                          <div key={e.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--hairline-border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                              <span style={{ fontSize: '0.85rem', color: 'var(--ink-primary)', fontWeight: 600 }}>{e.title}</span>
                              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: pct >= 75 ? '#22c55e' : pct >= 40 ? '#f59e0b' : 'var(--ink-secondary)' }}>
                                {checkedIn}/{going} checked in ({pct}%)
                              </span>
                            </div>
                            <div style={{ height: '5px', background: 'var(--surface-elevated)', borderRadius: '99px', overflow: 'hidden' }}>
                              <div style={{ width: `${pct}%`, height: '100%', background: pct >= 75 ? '#22c55e' : pct >= 40 ? '#f59e0b' : '#6b7280', borderRadius: '99px', transition: 'width 0.4s ease' }} />
                            </div>
                          </div>
                        );
                      })}
                    </>
                  )}

                  {/* Repeat Regulars */}
                  {leaderDrillDown === 'repeat' && (
                    <>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-primary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Heart size={14} color="#a78bfa" /> Repeat Regulars (2+ Meetups Attended)
                      </div>
                      {(stats.repeatAttendeesList || []).slice(0, 8).map((entry) => {
                        const u = users.find((x) => x.id === entry.userId);
                        if (!u) return null;
                        return (
                          <div key={entry.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '9px 0', borderBottom: '1px solid var(--hairline-border)' }}>
                            <div
                              onClick={() => router.push(getProfilePath(u, users))}
                              style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, cursor: 'pointer' }}
                            >
                              <img src={resolveUserAvatar(u)} alt={u.name} style={{ width: '30px', height: '30px', borderRadius: '50%', objectFit: 'cover' }} />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.name}</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)' }}>{entry.count} meetups attended</div>
                              </div>
                            </div>
                            {u.id !== user?.id && (
                              <button
                                type="button"
                                onClick={() => router.push(`/chat/dm/${u.id}`)}
                                className="btn btn-outline interactive-press"
                                style={{ padding: '5px 10px', fontSize: '0.74rem', borderRadius: '8px' }}
                              >
                                Message
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {(stats.repeatAttendeesList || []).length === 0 && (
                        <div style={{ color: 'var(--ink-muted)', fontSize: '0.84rem', textAlign: 'center', padding: '16px' }}>
                          No repeat regulars yet — check attendees in at your next meetup to track loyalty!
                        </div>
                      )}
                      <button onClick={() => { setActiveTab('people'); setLeaderDrillDown(null); }} style={{ marginTop: '14px', background: 'none', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', borderRadius: '8px', padding: '8px 16px', fontSize: '0.8rem', cursor: 'pointer', width: '100%', fontWeight: 600 }}>View All Members →</button>
                    </>
                  )}

                </div>
              )}

              {/* Collapsible Member Growth & Analytics Drawer (keeps Overview crisp above the fold) */}
              <div style={{ padding: '0 20px', marginBottom: '18px' }}>
                <div className="glass-panel stagger-item" style={{ padding: '14px 18px' }}>
                  <button
                    type="button"
                    onClick={() => setShowGrowthAnalytics((v) => !v)}
                    style={{
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: 'pointer',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem', fontWeight: 700 }}>
                      <BarChart3 size={16} color="var(--brand-accent)" />
                      Member Growth &amp; 7-Week Trend
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                      {showGrowthAnalytics ? 'Hide' : 'Show'}
                      {showGrowthAnalytics ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </span>
                  </button>
                  {showGrowthAnalytics && (
                    <div style={{ marginTop: '14px' }}>
                      <LeaderGrowthChart weeks={growthData.weeks} />
                    </div>
                  )}
                </div>
              </div>

              {/* Section 4: Safety & Compliance */}
              <div style={{ padding: '0 20px', marginBottom: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--ink-muted)' }}>
                  Safety &amp; Club Vault
                </div>
                {!isChecklistIncomplete && setupChecklistBlock}

                {(() => {
                  const expiryLabel = community?.insurance_expires_at
                    ? new Date(community.insurance_expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                    : '';

                  return isShieldActive ? (
                    <div style={{
                      background: 'var(--surface-card)',
                      border: '1px solid rgba(16, 185, 129, 0.35)',
                      borderRadius: '16px',
                      padding: '16px 18px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      flexWrap: 'wrap'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '11px', background: 'rgba(16, 185, 129, 0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Shield size={20} color="#10b981" />
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.94rem' }}>Club Safety &amp; Insurance Vault</span>
                            <span style={{ fontSize: '0.66rem', background: '#15803D', color: '#FFFFFF', padding: '2px 7px', borderRadius: '99px', fontWeight: 700 }}>PLI RECORDED</span>
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                            {community.insurance_tier || 'Independent Insurer'}{expiryLabel ? ` · Renews ${expiryLabel}` : ''} · Free Venue RAMS PDFs
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => setShowShieldModal(true)} className="btn btn-outline interactive-press" style={{ padding: '8px 12px', fontSize: '0.76rem' }}>
                          Manage Vault
                        </button>
                        <button onClick={async () => { const { generateRamsPdf } = await import('../../lib/insurance'); generateRamsPdf({ community, event: { title: `${community.name} Meetup`, date: new Date().toISOString().split('T')[0], time: '10:00', location: community.location_name || 'Local Meeting Point' }, leaderName: user?.name }); }} className="btn btn-primary interactive-press" style={{ padding: '8px 12px', fontSize: '0.76rem', color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Download size={13} /> RAMS Pack
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{
                      background: 'var(--surface-card)',
                      border: '1px solid rgba(217, 119, 6, 0.32)',
                      borderRadius: '16px',
                      padding: '16px 18px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      flexWrap: 'wrap'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '11px', background: 'rgba(217, 119, 6, 0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Shield size={20} color="#D97706" />
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.96rem', fontFamily: 'var(--font-heading)' }}>Club Safety &amp; Insurance Vault</span>
                            <span style={{ fontSize: '0.66rem', background: 'rgba(16, 185, 129, 0.16)', color: '#10b981', padding: '2px 7px', borderRadius: '99px', fontWeight: 800, letterSpacing: '0.04em' }}>FREE</span>
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', lineHeight: 1.35 }}>
                            <span><strong>✓ Free RAMS templates</strong></span>
                            <span><strong>✓ Track PLI expiry</strong></span>
                            <span><strong>✓ Independent UK insurers</strong></span>
                          </div>
                        </div>
                      </div>
                      <button 
                        onClick={() => setShowShieldModal(true)} 
                        className="btn btn-primary interactive-press"
                        style={{ padding: '8px 14px', fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '10px' }}
                      >
                        <Shield size={14} /> Open Safety Vault
                      </button>
                    </div>
                  );
                })()}
              </div>

              {/* Growth Kit & Recent Activity (Side-by-side on desktop) */}
              <div style={{ padding: '0 20px', marginBottom: '24px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '18px', alignItems: 'start' }}>
                <div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '10px', paddingLeft: '4px' }}>🚀 Growth Kit</div>
                  <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', padding: '18px' }}>
                    <div style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '4px', fontFamily: 'var(--font-heading)' }}>Invite your community</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginBottom: '14px', lineHeight: 1.5 }}>Share your community page link to grow your membership.</div>
                    
                    {/* Share link bar */}
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                      <div style={{ flex: 1, padding: '10px 12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '10px', fontSize: '0.78rem', color: 'var(--ink-secondary)', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                        www.morecommunity.app{getCommunityPath(community, communities)}
                      </div>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(`${SITE_ORIGIN}${getCommunityPath(community, communities)}`);
                          setLinkCopied(true);
                          setTimeout(() => setLinkCopied(false), 2000);
                          toast.success('Link copied!', 'Share it anywhere to grow your community');
                        }}
                        className="interactive-press"
                        style={{ padding: '10px 14px', background: linkCopied ? 'rgba(22, 163, 74, 0.16)' : 'var(--brand-accent-soft)', border: `1px solid ${linkCopied ? 'rgba(22, 163, 74, 0.4)' : 'rgba(235, 87, 56, 0.35)'}`, borderRadius: '10px', color: linkCopied ? '#16a34a' : 'var(--brand-accent)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s' }}
                      >
                        {linkCopied ? '✓ Copied!' : 'Copy Link'}
                      </button>
                    </div>

                    {/* Share channels */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <button
                        onClick={() => {
                          const url = `${SITE_ORIGIN}${getCommunityPath(community, communities)}`;
                          const text = `Join ${community.name} on MoreCommunity! 🌟 ${url}`;
                          window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
                        }}
                        className="interactive-press"
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '11px 12px', background: 'rgba(22, 163, 74, 0.1)', border: '1px solid rgba(22, 163, 74, 0.25)', borderRadius: '11px', color: '#16a34a', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 700 }}
                      >
                        <span>💬</span>
                        WhatsApp
                      </button>
                      <button
                        onClick={async () => {
                          const url = `${SITE_ORIGIN}${getCommunityPath(community, communities)}`;
                          const text = `Join ${community.name} on More Community!`;
                          if (typeof navigator !== 'undefined' && navigator.share) {
                            try {
                              await navigator.share({ title: community.name, text, url });
                              return;
                            } catch (err) {
                              if (err?.name === 'AbortError') return;
                            }
                          }
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            navigator.clipboard.writeText(`${text} ${url}`);
                            toast.success('Invite Copied!', 'Paste it into Instagram, Facebook, SMS, or email.');
                          }
                        }}
                        className="interactive-press"
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '11px 12px', background: 'rgba(37, 99, 235, 0.1)', border: '1px solid rgba(37, 99, 235, 0.25)', borderRadius: '11px', color: '#2563eb', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 700 }}
                      >
                        <Share2 size={15} />
                        Share Invite
                      </button>
                      <button
                        onClick={() => router.push(`/community/${getCommunitySlug(community, communities)}`)}
                        className="interactive-press"
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '11px 12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', borderRadius: '11px', color: 'var(--ink-primary)', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}
                      >
                        <Globe size={15} color="var(--brand-accent)" />
                        Public Page
                      </button>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => { setActiveTab('people'); setPeopleSubTab('crm'); }}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('people'); setPeopleSubTab('crm'); } }}
                        className="interactive-press"
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '11px 12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', borderRadius: '11px', color: 'var(--ink-primary)', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}
                      >
                        <BarChart3 size={15} color="#7c3aed" />
                        Member Insights
                        <InfoExplainer explainerKey="leader_crm_card" size={12} style={{ marginLeft: 'auto' }} />
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '10px', paddingLeft: '4px' }}>Recent Activity</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                    {recentActivity.length > 0 ? recentActivity.map((a, i) => (
                      <div key={i} className="stagger-item" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 14px', background: 'var(--surface-card)', borderRadius: '12px', border: '1px solid var(--hairline-border)' }}>
                        <div style={{ width: '32px', height: '32px', borderRadius: '9px', background: `${a.color}16`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <a.icon size={14} color={a.color} />
                        </div>
                        <div style={{ flex: 1, fontSize: '0.84rem', color: 'var(--ink-primary)' }}>{a.text}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>{a.time}</div>
                      </div>
                    )) : (
                      <div style={{ padding: '28px 20px', textAlign: 'center', color: 'var(--ink-muted)', fontSize: '0.84rem', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
                        No recent activity yet — create your first event!
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
  );
}
