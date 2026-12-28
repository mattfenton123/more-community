"use client";
import { useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Prohibit as Ban,
  Bell,
  CalendarBlank as Calendar,
  Camera,
  CaretDown as ChevronDown,
  CaretUp as ChevronUp,
  Clock,
  Copy,
  CurrencyDollar as DollarSign,
  PencilSimple as Edit3,
  Eye,
  Globe,
  Lightbulb,
  ListChecks,
  MapTrifold as Map,
  MapPin,
  ChatCircle as MessageCircle,
  Plus,
  Printer,
  QrCode,
  Scan as ScanLine,
  MagnifyingGlass as Search,
  Shield,
  Star,
  Trash as Trash2,
  UploadSimple as Upload,
  UserCheck,
  UserPlus,
  Users,
} from '@phosphor-icons/react';
import { isEventUpcoming, isEventPast, parseEventDateTime } from '../../lib/calendar';
import { getEventPath } from '../../lib/eventLinks';
import { cleanLocationName, getUkRegionForEntity, haversineMiles } from '../../lib/location';
import { isCommunityPubliclyListed } from '../../lib/communityVisibility';
import { isAffiliateExperience } from '../../lib/experiencePricing';
import { resolveUserAvatar } from '../../lib/avatar';
import {
  resolveAttendeeFullName,
  annotateAttendeeDisambiguation,
} from '../../lib/attendeeDisplay';
import { parseDateParts, formatDisplayDate } from './DashboardShared';
import { parseEventExtras, hasCommunityModule, getEventCrewPlan } from '../../lib/communityExtras';
import ConfirmDialog, { useConfirmDialog } from '../ui/ConfirmDialog';
import BaseModal from '../ui/BaseModal';
import EventCoHostModal from '../EventCoHostModal';

const LeaderEventsCalendar = dynamic(() => import('../LeaderEventsCalendar'), { ssr: false });

export default function EventsTab({
  activeCommunityId,
  bulkUpdateEventSeries,
  cancelConfirmId,
  cancelEvent,
  checkInMember,
  communities,
  community,
  communityEvents,
  communityIdLed,
  dashboardEventFilter,
  deleteEvent,
  sendVenueWeatherAlert,
  eventPhotoInputRef,
  eventRsvps,
  events,
  eventsSubTab,
  expandedEventId,
  experiences,
  getEventRevenue,
  handleCancelEvent,
  handleCoHostNetworkEvent,
  handleDashboardEventPhotoChange,
  handleDuplicateEvent,
  handleEditEvent,
  handleOpenReminderModal,
  isCoHostingNetworkEvent,
  networkSearchQuery,
  openEventMenuId,
  openEventWizard,
  pendingCoHostSignoffs,
  pendingProposedEvents,
  publishedEvents,
  respondCoHostInvite,
  router,
  setCancelConfirmId,
  setDashboardEventFilter,
  setEventsSubTab,
  setExpandedEventId,
  setExperiences,
  setFlyerEvent,
  onOpenCrewForEvent,
  setIsDiscoveryModalOpen,
  setNetworkSearchQuery,
  setOpenEventMenuId,
  setPhotoTargetEventId,
  setRollCallEvent,
  setSelectedNetworkEvent,
  setShowEventImporter,
  setShowScanner,
  toast,
  updateAttendeeStatus,
  updateEvent,
  uploadingPhotoEventId,
  user,
  users
}) {
  const { confirm, confirmDialogProps } = useConfirmDialog();
  const [weatherAlertEvent, setWeatherAlertEvent] = useState(null);
  const [weatherAlertText, setWeatherAlertText] = useState('');
  const [weatherNewLoc, setWeatherNewLoc] = useState('');
  const [isSendingWeatherAlert, setIsSendingWeatherAlert] = useState(false);
  const [coHostModalEvent, setCoHostModalEvent] = useState(null);
  const [expandedSeriesKeys, setExpandedSeriesKeys] = useState({});

  const openWeatherAlertModal = (ev) => {
    const ex = parseEventExtras(ev.description);
    setWeatherAlertEvent(ev);
    setWeatherAlertText(
      ex.venueAlert ||
        (ex.backupVenue
          ? `Weather / conditions update: moving today's session to our backup spot (${ex.backupVenue}).`
          : '')
    );
    setWeatherNewLoc(ex.backupVenue || '');
  };

  const getFutureSeriesCount = (ev) => {
    const normTitle = String(ev?.title || '').trim().toLowerCase();
    const normTime = String(ev?.time || '').trim().toLowerCase();
    const baseTs = parseEventDateTime(ev?.date, ev?.time)?.getTime() ?? 0;
    return (communityEvents || []).filter((e) => {
      if (e.status === 'cancelled' || e.status === 'proposed') return false;
      if (String(e.title || '').trim().toLowerCase() !== normTitle) return false;
      if (normTime && String(e.time || '').trim().toLowerCase() !== normTime) return false;
      const ts = parseEventDateTime(e.date, e.time)?.getTime() ?? 0;
      return ts >= baseTs;
    }).length;
  };

  const handlePermanentDeleteEvent = async (ev) => {
    if (typeof deleteEvent !== 'function') return;
    const ok = await confirm({
      title: `Permanently delete "${ev.title}"?`,
      description: 'This permanently deletes the event and its free RSVPs. Events with paid Stripe tickets cannot be deleted (cancel & refund them instead).',
      confirmLabel: 'Delete Permanently',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await deleteEvent(ev.id);
      toast.success('Event Deleted', `"${ev.title}" has been permanently removed.`);
    } catch (err) {
      toast.error('Cannot Delete Event', err?.message || 'Could not delete this event.');
    }
  };

  const handleBulkSeriesAction = async (ev, mode, count) => {
    if (typeof bulkUpdateEventSeries !== 'function') return;
    const isDelete = mode === 'delete_future';
    const ok = await confirm({
      title: isDelete ? `Delete all ${count} future dates?` : `Cancel all ${count} future dates?`,
      description: isDelete
        ? `Permanently deletes this date and ${count - 1} future occurrence(s) of "${ev.title}". Any dates with paid tickets will be kept untouched.`
        : `Marks this date and ${count - 1} future occurrence(s) of "${ev.title}" as cancelled and hides them from upcoming schedules.`,
      confirmLabel: isDelete ? `Delete ${count} Dates` : `Cancel ${count} Dates`,
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const res = await bulkUpdateEventSeries(ev.id, {}, mode);
      const affected = res?.affectedCount ?? count;
      const skipped = res?.skippedPaidCount ?? 0;
      toast.success(
        isDelete ? `Deleted ${affected} Future Date${affected === 1 ? '' : 's'}` : `Cancelled ${affected} Future Date${affected === 1 ? '' : 's'}`,
        skipped > 0
          ? `${skipped} date(s) with paid tickets were kept safe — cancel & refund them individually.`
          : `Updated your recurring series for "${ev.title}".`
      );
    } catch (err) {
      toast.error('Series Action Failed', err?.message || 'Could not update recurring series.');
    }
  };

  return (
            <div style={{ padding: '0 20px', marginBottom: '24px' }}>
              {/* Structured Tab Header */}
              <div style={{ marginBottom: '14px', paddingTop: '4px' }}>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                  Events &amp; Schedule
                </h2>
                <p style={{ margin: '4px 0 0', fontFamily: 'var(--font-body)', fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                  Create sessions, manage recurring dates, send weather alerts, and review attendee lists.
                </p>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '12px', padding: '4px', gap: '3px', flexWrap: 'wrap' }}>
                  {[
                    { id: 'my-events', label: 'My Events', icon: ListChecks, badge: pendingProposedEvents.length + pendingCoHostSignoffs.length },
                    { id: 'calendar', label: 'Calendar', icon: Calendar },
                    { id: 'network', label: 'Co-Host', icon: Map }
                  ].map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setEventsSubTab(t.id)}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px',
                        borderRadius: '9px', border: 'none', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700,
                        background: eventsSubTab === t.id ? 'var(--brand-accent)' : 'transparent',
                        color: eventsSubTab === t.id ? '#FFFFFF' : 'var(--ink-secondary)'
                      }}
                    >
                      <t.icon size={14} /> {t.label}
                      {t.badge > 0 && (
                        <span style={{
                          fontSize: '0.66rem', fontWeight: 800, padding: '1px 6px', borderRadius: '99px',
                          background: eventsSubTab === t.id ? 'rgba(255,255,255,0.22)' : 'var(--brand-accent)',
                          color: '#FFFFFF'
                        }}>
                          {t.badge}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {setShowEventImporter && (
                    <button
                      type="button"
                      onClick={() => setShowEventImporter(true)}
                      className="btn btn-outline interactive-press"
                      style={{ padding: '8px 13px', fontSize: '0.82rem', borderRadius: '10px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Upload size={15} /> Import
                    </button>
                  )}
                  <button onClick={() => openEventWizard()} className="btn btn-primary interactive-press" style={{ padding: '8px 14px', fontSize: '0.82rem', borderRadius: '10px', color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Plus size={16} /> New Event
                  </button>
                </div>
              </div>
              {eventsSubTab === 'calendar' && (
                <LeaderEventsCalendar
                  community={community}
                  events={communityEvents}
                  allEvents={events}
                  experiences={experiences}
                  eventRsvps={eventRsvps}
                  onCreateOnDate={(dateKey) => openEventWizard(false, null, dateKey)}
                  onEditEvent={(ev) => handleEditEvent(ev)}
                  onCheckInEvent={(ev) => setRollCallEvent(ev)}
                  onDuplicateEvent={(ev) => handleDuplicateEvent(ev)}
                  onOpenEvent={(path) => router.push(path)}
                  onOpenExperience={(exp) => router.push(`/experiences/${encodeURIComponent(exp.id)}`)}
                />
              )}

              {eventsSubTab === 'my-events' && (<>

              {/* Pending Co-Host Sign-Off Requests (both incoming invites & partner requests) */}
              {pendingCoHostSignoffs.length > 0 && (
                <div style={{ marginBottom: '20px', padding: '16px', borderRadius: '16px', background: 'var(--surface-card)', border: '1.5px solid rgba(235, 87, 56, 0.42)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '0.98rem', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '7px' }}>
                      <span>🤝</span> Co-Host Sign-Off Needed ({pendingCoHostSignoffs.length})
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', fontWeight: 600 }}>Not shown on both calendars until approved</span>
                  </div>
                  {pendingCoHostSignoffs.map((item) => {
                    const ev = item.event;
                    const otherName = item.otherCommunity?.name || 'Partner Community';
                    const ticketPrice = Number(ev.ticketPrice || ev.ticket_price || 0);
                    const primaryHostName = communities.find(c => c.id === ev.communityId)?.name || 'the primary host';
                    const notifyLabel = item.direction === 'host_invite'
                      ? 'Accept & Notify Members'
                      : `Accept & Notify ${otherName}`;
                    return (
                      <div key={item.key} style={{ padding: '14px', background: 'var(--surface-elevated)', borderRadius: '12px', border: '1px solid var(--hairline-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                        <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>{ev.title}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '3px' }}>
                            {item.direction === 'host_invite'
                              ? <><strong>{otherName}</strong> invited <strong>{community?.name}</strong> to co-host</>
                              : <><strong>{otherName}</strong> requested to co-host with <strong>{community?.name}</strong></>}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginTop: '3px' }}>
                            📅 {ev.date}{ev.time ? ` at ${ev.time}` : ''}{ev.location ? ` • 📍 ${cleanLocationName(ev.location)}` : ''}
                          </div>
                          {ticketPrice > 0 && (
                            <div style={{ fontSize: '0.73rem', color: '#d97706', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.28)', borderRadius: '8px', padding: '5px 9px', marginTop: '7px', fontWeight: 600, display: 'inline-block' }}>
                              💷 Paid event (£{ticketPrice.toFixed(2)}): Ticket payouts go to {primaryHostName}&apos;s Stripe account.
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await respondCoHostInvite(ev.id, item.partnerCommunityId, true, { notifyPartnerMembers: true });
                                const notified = Number(res?.notifiedMembersCount || 0);
                                toast.success(
                                  'Co-Host Approved! 🤝',
                                  notified > 0
                                    ? `"${ev.title}" is live on both calendars and ${notified} ${notified === 1 ? 'member was' : 'members were'} notified.`
                                    : `"${ev.title}" is now live on both calendars.`
                                );
                              } catch (err) {
                                toast.error('Error', err?.message || 'Could not approve co-host.');
                              }
                            }}
                            className="btn btn-primary interactive-press"
                            style={{ padding: '7px 14px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF' }}
                          >
                            ✓ {notifyLabel}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await respondCoHostInvite(ev.id, item.partnerCommunityId, true, { notifyPartnerMembers: false });
                                toast.success('Co-Host Approved! 🤝', `"${ev.title}" is now live on both calendars (members not notified).`);
                              } catch (err) {
                                toast.error('Error', err?.message || 'Could not approve co-host.');
                              }
                            }}
                            className="btn btn-outline interactive-press"
                            style={{ padding: '7px 12px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 600 }}
                          >
                            Accept Quietly
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await respondCoHostInvite(ev.id, item.partnerCommunityId, false);
                                toast.info('Declined', `Declined co-hosting for "${ev.title}".`);
                              } catch (err) {
                                toast.error('Error', err?.message || 'Could not decline co-host.');
                              }
                            }}
                            className="btn btn-outline interactive-press"
                            style={{ padding: '7px 12px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 600 }}
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Member Event Proposals Queue (hidden from public until leader approves) */}
              {pendingProposedEvents.length > 0 && (
                <div style={{ marginBottom: '20px', padding: '16px', borderRadius: '16px', background: 'var(--surface-card)', border: '1.5px solid rgba(235, 87, 56, 0.35)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '0.98rem', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '7px' }}>
                      <Lightbulb size={16} color="var(--brand-accent)" /> Member Event Proposals ({pendingProposedEvents.length})
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', fontWeight: 600 }}>Hidden from public until approved</span>
                  </div>
                  {pendingProposedEvents.map(pe => {
                    const cleanTitle = (pe.title || '').replace(/^\[Proposal\]\s*/i, '').trim();
                    const cleanDesc = (pe.description || '').replace(/\s*\[ProposedByUid:[^\]]+\]/g, '').trim();
                    return (
                      <div key={pe.id} style={{ padding: '14px', background: 'var(--surface-elevated)', borderRadius: '12px', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                          <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                            <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.96rem' }}>{cleanTitle}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '3px' }}>
                              {formatDisplayDate(pe.date) || pe.date} at {pe.time || '10:00'} • {cleanLocationName(pe.location) || 'Local Area'}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={async () => {
                                await updateEvent(pe.id, { status: 'published', title: cleanTitle, description: cleanDesc });
                                toast.success('Event Published!', 'The proposed event is now live and the member has been notified.');
                              }}
                              className="btn btn-primary interactive-press"
                              style={{ padding: '7px 12px', fontSize: '0.78rem', borderRadius: '8px', fontWeight: 700, color: '#FFFFFF' }}
                            >
                              Approve &amp; Publish ✓
                            </button>
                            <button
                              type="button"
                              onClick={() => openEventWizard(true, { ...pe, title: cleanTitle, description: cleanDesc })}
                              className="interactive-press"
                              style={{ padding: '7px 12px', fontSize: '0.78rem', borderRadius: '8px', fontWeight: 600, background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-primary)', cursor: 'pointer' }}
                            >
                              Edit First
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await cancelEvent(pe.id);
                                toast.info('Proposal Declined', 'The proposed event has been dismissed.');
                              }}
                              className="interactive-press"
                              style={{ padding: '7px 11px', fontSize: '0.78rem', borderRadius: '8px', fontWeight: 600, background: 'rgba(220, 38, 38, 0.1)', border: '1px solid rgba(220, 38, 38, 0.3)', color: '#DC2626', cursor: 'pointer' }}
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                        {cleanDesc && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.45, background: 'var(--surface-card)', padding: '9px 11px', borderRadius: '8px', border: '1px solid var(--hairline-border)', whiteSpace: 'pre-line' }}>
                            {cleanDesc}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {communityEvents.length === 0 ? (
                <div 
                  onClick={() => openEventWizard()}
                  className="interactive-press"
                  style={{ padding: '40px 24px', textAlign: 'center', background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.06) 0%, rgba(235, 87, 56, 0.03) 100%)', borderRadius: '20px', border: '1px dashed rgba(235, 87, 56,0.25)', cursor: 'pointer' }}
                >
                  <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.15) 0%, rgba(235, 87, 56, 0.03) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', border: '2px dashed rgba(235, 87, 56,0.3)' }}>
                    <Calendar size={28} color="var(--teal-400)" />
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: '0 0 8px', fontSize: '1.15rem' }}>Create Your First Event</h3>
                  <p style={{ color: 'var(--ink-secondary)', margin: '0 0 20px', fontSize: '0.85rem', lineHeight: 1.5 }}>
                    Events are the heartbeat of your community. Set one up in under a minute with our guided wizard.
                  </p>
                  <div className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 24px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 600 }}>
                    <Plus size={18} /> Get Started
                  </div>
                </div>
              ) : (
                <>
                  {/* Event Filter Tabs */}
                  {(() => {
                    const upcomingCount = publishedEvents.filter(e => isEventUpcoming(e)).length;
                    const pastCount = publishedEvents.filter(e => isEventPast(e)).length;
                    return (
                      <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', overflowX: 'auto', paddingBottom: '2px' }}>
                        {[
                          { id: 'upcoming', label: `Upcoming (${upcomingCount})` },
                          { id: 'past', label: `Past & Archived (${pastCount})` },
                          { id: 'all', label: `All Events (${communityEvents.length})` }
                        ].map(tab => (
                          <button
                            key={tab.id}
                            onClick={() => setDashboardEventFilter(tab.id)}
                            className="interactive-press"
                            style={{
                              padding: '6px 14px',
                              borderRadius: '20px',
                              border: '1px solid',
                              borderColor: dashboardEventFilter === tab.id ? 'var(--teal-500)' : 'var(--hairline-border)',
                              background: dashboardEventFilter === tab.id ? 'rgba(235, 87, 56,0.15)' : 'rgba(255,255,255,0.02)',
                              color: dashboardEventFilter === tab.id ? 'var(--teal-300)' : 'var(--ink-secondary)',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    );
                  })()}

                  <input
                    type="file"
                    accept="image/*"
                    ref={eventPhotoInputRef}
                    onChange={handleDashboardEventPhotoChange}
                    style={{ display: 'none' }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {(() => {
                      let filteredEvents = communityEvents;
                      if (dashboardEventFilter === 'upcoming') {
                        filteredEvents = communityEvents.filter(e => isEventUpcoming(e) && e.status !== 'cancelled' && e.status !== 'proposed')
                          .sort((a, b) => (parseEventDateTime(a.date, a.time) || 0) - (parseEventDateTime(b.date, b.time) || 0));
                      } else if (dashboardEventFilter === 'past') {
                        filteredEvents = communityEvents.filter(e => isEventPast(e) && e.status !== 'cancelled' && e.status !== 'proposed')
                          .sort((a, b) => (parseEventDateTime(b.date, b.time) || 0) - (parseEventDateTime(a.date, a.time) || 0));
                      }

                      if (filteredEvents.length === 0) {
                        return (
                          <div style={{ padding: '36px 20px', textAlign: 'center', background: 'var(--surface-elevated)', borderRadius: '16px', border: '1px dashed var(--hairline-border-strong)' }}>
                            <p style={{ color: 'var(--ink-secondary)', margin: 0, fontSize: '0.9rem' }}>
                              {dashboardEventFilter === 'upcoming' 
                                ? 'No upcoming events scheduled. Create one to gather your members!' 
                                : dashboardEventFilter === 'past'
                                  ? 'No past events archived yet.'
                                  : 'No events found.'}
                            </p>
                          </div>
                        );
                      }

                      // For upcoming events, collapse long recurring weekly series (>2 future dates)
                      // so clubs with 25 weekly sessions see a clean schedule with 1-tap expand.
                      const seriesTotals = {};
                      const seriesSeen = {};
                      const collapsedHiddenCounts = {};
                      const visibleEvents = [];
                      if (dashboardEventFilter === 'upcoming') {
                        filteredEvents.forEach((ev) => {
                          const sKey = `${String(ev.title || '').trim().toLowerCase()}|${String(ev.time || '').trim().toLowerCase()}`;
                          seriesTotals[sKey] = (seriesTotals[sKey] || 0) + 1;
                        });
                        filteredEvents.forEach((ev) => {
                          const sKey = `${String(ev.title || '').trim().toLowerCase()}|${String(ev.time || '').trim().toLowerCase()}`;
                          const seen = seriesSeen[sKey] || 0;
                          seriesSeen[sKey] = seen + 1;
                          if (seriesTotals[sKey] > 2 && !expandedSeriesKeys[sKey] && seen >= 2) {
                            collapsedHiddenCounts[sKey] = (collapsedHiddenCounts[sKey] || 0) + 1;
                            return;
                          }
                          visibleEvents.push({ event: ev, seriesKey: sKey, seriesTotal: seriesTotals[sKey], seriesIndex: seen });
                        });
                      } else {
                        filteredEvents.forEach((ev) => visibleEvents.push({ event: ev, seriesKey: null, seriesTotal: 1, seriesIndex: 0 }));
                      }

                      return visibleEvents.map(({ event, seriesKey, seriesTotal, seriesIndex }) => {
                        const { day, month } = parseDateParts(event.date);
                        const ev = getEventRevenue(event);
                        const isCancelled = event.status === 'cancelled';
                        const isPast = isEventPast(event);
                        const isExpanded = expandedEventId === event.id;
                        const attendees = (eventRsvps[event.id] || []).filter(r => r.status === 'going');
                        const pendingRequests = (eventRsvps[event.id] || []).filter(r => r.status === 'pending_approval');
                        const hiddenInSeries = seriesKey ? (collapsedHiddenCounts[seriesKey] || 0) : 0;
                        const showSeriesToggleAfter =
                          dashboardEventFilter === 'upcoming' &&
                          seriesKey &&
                          seriesTotal > 2 &&
                          ((!expandedSeriesKeys[seriesKey] && seriesIndex === 1 && hiddenInSeries > 0) ||
                            (expandedSeriesKeys[seriesKey] && seriesIndex === seriesTotal - 1));
                        
                        return (
                          <div key={event.id} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div className="stagger-item" style={{ 
                            background: 'var(--surface-card)', 
                            border: '1px solid var(--hairline-border)', 
                            borderRadius: '14px', 
                            overflow: 'visible', 
                            position: 'relative', 
                            zIndex: openEventMenuId === event.id ? 35 : 1, 
                            opacity: isCancelled ? 0.5 : isPast ? 0.88 : 1 
                          }}>
                            <div style={{ display: 'flex', gap: '14px', padding: '14px' }}>
                              {/* Date block */}
                              <div style={{ width: '48px', height: '54px', background: isPast ? 'var(--surface-elevated)' : 'rgba(235, 87, 56,0.1)', borderRadius: '10px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                <div style={{ fontSize: '1.2rem', fontWeight: 700, color: isPast ? 'var(--ink-secondary)' : 'var(--ink-primary)', lineHeight: 1 }}>{day}</div>
                                <div style={{ fontSize: '0.65rem', color: isPast ? 'var(--ink-secondary)' : 'var(--teal-400)', fontWeight: 600, textTransform: 'uppercase' }}>{month}</div>
                              </div>
                              
                              {/* Info */}
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                                  <h4
                                    onClick={() => router.push(getEventPath(event, events))}
                                    style={{ margin: 0, flex: 1, fontSize: '0.95rem', fontWeight: 600, color: isPast ? 'var(--ink-primary)' : 'var(--ink-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer' }}
                                    title="Open event page & memories"
                                  >
                                    {event.title}
                                  </h4>
                                  {isPast ? (
                                    <span style={{ fontSize: '0.65rem', background: 'var(--surface-elevated)', color: 'var(--ink-secondary)', padding: '2px 8px', borderRadius: '99px', fontWeight: 600, textTransform: 'uppercase' }}>Archived</span>
                                  ) : (
                                    <span className={`status-badge ${event.status || 'published'}`}>{event.status || 'live'}</span>
                                  )}
                                  {pendingRequests.length > 0 && (
                                    <span style={{ fontSize: '0.68rem', background: 'rgba(245, 158, 11, 0.2)', color: '#fbbf24', border: '1px solid rgba(245, 158, 11, 0.4)', padding: '2px 8px', borderRadius: '99px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                      <Clock size={10} /> {pendingRequests.length} Pending Approval
                                    </span>
                                  )}
                                </div>
                                
                                {/* Meta row */}
                                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '0.75rem', color: 'var(--ink-secondary)', marginBottom: '6px' }}>
                                  <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><Clock size={11} /> {event.time}</span>
                                  <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><MapPin size={11} /> {cleanLocationName(event.location)}</span>
                                </div>

                                {/* Co-Host Visibility Badge */}
                                {(() => {
                                  const isPrimaryHost = event.communityId === community?.id;
                                  const coHostPartners = (event.collabCommunityIds || [])
                                    .map(cid => communities.find(c => c.id === cid))
                                    .filter(Boolean);
                                  const pendingOutgoing = isPrimaryHost
                                    ? (event.pendingCollabCommunityIds || [])
                                        .filter(entry => typeof entry === 'string' && !entry.startsWith('req:'))
                                        .map(cid => communities.find(c => c.id === cid))
                                        .filter(Boolean)
                                    : [];
                                  const primaryHostComm = !isPrimaryHost
                                    ? communities.find(c => c.id === event.communityId)
                                    : null;
                                  if (isPrimaryHost && coHostPartners.length === 0 && pendingOutgoing.length === 0) return null;
                                  return (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '7px' }}>
                                      {(coHostPartners.length > 0 || !isPrimaryHost) && (
                                        <span style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          padding: '3px 9px',
                                          borderRadius: '99px',
                                          fontSize: '0.7rem',
                                          fontWeight: 700,
                                          background: 'var(--brand-accent-soft)',
                                          border: '1px solid rgba(235, 87, 56, 0.3)',
                                          color: 'var(--brand-accent)',
                                        }}>
                                          🤝 {isPrimaryHost
                                            ? `Co-hosted with ${coHostPartners.map(c => c.name).join(' & ')}`
                                            : `Co-hosting with ${primaryHostComm?.name || 'Partner Community'}`}
                                        </span>
                                      )}
                                      {pendingOutgoing.length > 0 && (
                                        <span style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          padding: '3px 9px',
                                          borderRadius: '99px',
                                          fontSize: '0.7rem',
                                          fontWeight: 700,
                                          background: 'rgba(245, 158, 11, 0.12)',
                                          border: '1px solid rgba(245, 158, 11, 0.35)',
                                          color: '#d97706',
                                        }}>
                                          ⏳ Pending sign-off: {pendingOutgoing.map(c => c.name).join(' & ')}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}

                                {/* Pending Join Requests (Lu.ma Host Approval) */}
                                {pendingRequests.length > 0 && (
                                  <div style={{ marginTop: '8px', marginBottom: '8px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '10px', padding: '10px 12px' }}>
                                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                      <span>⏳ Pending Join Requests ({pendingRequests.length})</span>
                                      <span style={{ fontSize: '0.68rem', color: 'var(--ink-secondary)', textTransform: 'none' }}>Location hidden until approved</span>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                      {pendingRequests.map(att => {
                                        const u = users.find(x => x.id === att.userId);
                                        return (
                                          <div key={att.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: 'var(--surface-elevated)', padding: '6px 10px', borderRadius: '8px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                              <img src={resolveUserAvatar(u)} alt={u?.name} style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }} />
                                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u?.name || 'Community Member'}</span>
                                            </div>
                                            <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                                              <button
                                                type="button"
                                                onClick={async () => {
                                                  try {
                                                    await updateAttendeeStatus(event.id, att.userId, 'going');
                                                    toast.success('Approved!', `${u?.name || 'Member'} approved.`);
                                                  } catch (e) {
                                                    toast.error('Error', 'Could not approve.');
                                                  }
                                                }}
                                                style={{ padding: '3px 10px', borderRadius: '99px', background: '#10b981', color: '#fff', border: 'none', fontWeight: 600, fontSize: '0.72rem', cursor: 'pointer' }}
                                              >
                                                Approve
                                              </button>
                                              <button
                                                type="button"
                                                onClick={async () => {
                                                  try {
                                                    await updateAttendeeStatus(event.id, att.userId, 'declined');
                                                    toast.info('Declined', 'Request declined.');
                                                  } catch (e) {
                                                    toast.error('Error', 'Could not decline.');
                                                  }
                                                }}
                                                style={{ padding: '3px 8px', borderRadius: '99px', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)', fontWeight: 600, fontSize: '0.72rem', cursor: 'pointer' }}
                                              >
                                                Decline
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                                
                                {/* Stats row */}
                                <div style={{ display: 'flex', gap: '12px', fontSize: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                  <span style={{ color: isPast ? 'var(--ink-secondary)' : 'var(--teal-400)', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                    <UserCheck size={12} /> {ev.rsvpCount}{event.maxCapacity ? `/${event.maxCapacity}` : ''} {isPast ? 'attended' : 'going'}
                                  </span>
                                  {ev.price > 0 && (
                                    <span style={{ color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                      <DollarSign size={12} /> £{ev.revenue} revenue
                                    </span>
                                  )}
                                  <span style={{ color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                    <ScanLine size={12} /> {ev.checkedIn} checked in
                                  </span>
                                  {hasCommunityModule(community, 'crew_roster') && (() => {
                                    const crewPlan = getEventCrewPlan(community, event.id);
                                    const totalSlots = (crewPlan?.roles || []).reduce((s, r) => s + Number(r.slots || 0), 0);
                                    const filledSlots = (crewPlan?.roles || []).reduce((s, r) => s + (r.volunteers?.length || 0), 0);
                                    if (totalSlots === 0) return null;
                                    const openSlots = Math.max(0, totalSlots - filledSlots);
                                    return (
                                      <span
                                        style={{
                                          padding: '2px 8px',
                                          borderRadius: '99px',
                                          fontSize: '0.7rem',
                                          fontWeight: 800,
                                          background: openSlots === 0 ? 'rgba(16, 185, 129, 0.14)' : 'rgba(249, 115, 22, 0.14)',
                                          color: openSlots === 0 ? '#10b981' : '#f97316',
                                          border: openSlots === 0 ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(249, 115, 22, 0.35)',
                                        }}
                                      >
                                        🦺 {filledSlots}/{totalSlots} crew{openSlots > 0 ? ` · ${openSlots} open` : ' ✓'}
                                      </span>
                                    );
                                  })()}
                                </div>
                              </div>
                            </div>
                            
                            {/* Action buttons */}
                            {!isCancelled && (
                              <div style={{ display: 'flex', gap: '6px', padding: '0 14px 10px', flexWrap: 'wrap', alignItems: 'center' }}>
                                {!isPast ? (
                                  <>
                                    <button 
                                      onClick={() => setRollCallEvent(event)} 
                                      className="btn btn-outline interactive-press" 
                                      style={{ padding: '6px 12px', fontSize: '0.76rem', color: '#15803D', borderColor: 'rgba(21,128,61,0.35)', fontWeight: 600 }}
                                      title="Open event registration"
                                    >
                                      <UserCheck size={12} style={{ marginRight: '4px' }} /> Registration
                                    </button>
                                    <button onClick={() => setExpandedEventId(isExpanded ? null : event.id)} className="btn btn-outline interactive-press" style={{ padding: '6px 12px', fontSize: '0.76rem' }}>
                                      {isExpanded ? <ChevronUp size={12} style={{ marginRight: '4px' }} /> : <ChevronDown size={12} style={{ marginRight: '4px' }} />}
                                      {isExpanded ? 'Hide' : `Attendees (${attendees.length})`}
                                    </button>
                                    <button onClick={() => handleEditEvent(event)} className="btn btn-outline interactive-press" style={{ padding: '6px 12px', fontSize: '0.76rem' }}>
                                      <Edit3 size={12} style={{ marginRight: '4px' }} /> Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setFlyerEvent(event)}
                                      className="btn btn-outline interactive-press"
                                      style={{ padding: '6px 12px', fontSize: '0.76rem', color: 'var(--brand-accent)', borderColor: 'rgba(235,87,56,0.35)', fontWeight: 700 }}
                                      title="Create 1-tap Instagram Story (9:16) or WhatsApp promo card"
                                    >
                                      <Printer size={12} style={{ marginRight: '4px' }} /> Story Card
                                    </button>
                                    {event.communityId === community?.id && (() => {
                                      const approvedCount = event.collabCommunityIds?.length || 0;
                                      const pendingOutCount = (event.pendingCollabCommunityIds || []).filter(
                                        (entry) => typeof entry === 'string' && !entry.startsWith('req:')
                                      ).length;
                                      const totalActive = approvedCount + pendingOutCount;
                                      const label = approvedCount > 0 && pendingOutCount > 0
                                        ? `Co-Hosts (${approvedCount} + ${pendingOutCount} pending)`
                                        : approvedCount > 0
                                          ? `Co-Hosts (${approvedCount})`
                                          : pendingOutCount > 0
                                            ? `Co-Host (${pendingOutCount} pending)`
                                            : 'Co-Host';
                                      return (
                                        <button
                                          type="button"
                                          onClick={() => setCoHostModalEvent(event)}
                                          className="btn btn-outline interactive-press"
                                          style={{
                                            padding: '6px 12px',
                                            fontSize: '0.76rem',
                                            color: totalActive > 0 ? 'var(--brand-accent)' : 'var(--ink-primary)',
                                            borderColor: totalActive > 0 ? 'rgba(235,87,56,0.4)' : 'var(--hairline-border-strong)',
                                            fontWeight: 600,
                                          }}
                                          title="Add or manage co-hosting partner communities"
                                        >
                                          🤝 {label}
                                        </button>
                                      );
                                    })()}
                                    {hasCommunityModule(community, 'crew_roster') && typeof onOpenCrewForEvent === 'function' && (() => {
                                      const plan = getEventCrewPlan(community, event.id);
                                      const total = (plan?.roles || []).reduce((s, r) => s + Math.max(1, Number(r.slots) || 1), 0);
                                      const filled = (plan?.roles || []).reduce((s, r) => s + (r.volunteers?.length || 0), 0);
                                      const hasCrew = total > 0;
                                      return (
                                        <button
                                          type="button"
                                          onClick={() => onOpenCrewForEvent(event)}
                                          className="btn btn-outline interactive-press"
                                          style={{
                                            padding: '6px 12px',
                                            fontSize: '0.76rem',
                                            color: hasCrew ? (filled >= total ? '#10b981' : '#f97316') : '#f97316',
                                            borderColor: hasCrew ? (filled >= total ? 'rgba(16,185,129,0.4)' : 'rgba(249,115,22,0.45)') : 'rgba(249,115,22,0.45)',
                                            fontWeight: 700,
                                          }}
                                          title="Set up volunteer marshal shifts, tasks & crew briefings"
                                        >
                                          🦺 {hasCrew ? `Crew ${filled}/${total}` : 'Set Up Crew'}
                                        </button>
                                      );
                                    })()}
                                    <div style={{ position: 'relative' }}>
                                      <button
                                        type="button"
                                        onClick={() => setOpenEventMenuId(openEventMenuId === event.id ? null : event.id)}
                                        className="btn btn-outline interactive-press"
                                        style={{ padding: '6px 11px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                      >
                                        More <ChevronDown size={12} />
                                      </button>
                                      {openEventMenuId === event.id && (
                                        <div style={{
                                          position: 'absolute', left: 0, top: 'calc(100% + 6px)', zIndex: 40,
                                          minWidth: '205px', background: 'var(--surface-card)',
                                          border: '1px solid var(--hairline-border-strong)', borderRadius: '12px',
                                          padding: '6px', boxShadow: '0 12px 28px rgba(0,0,0,0.28)',
                                          display: 'flex', flexDirection: 'column', gap: '2px'
                                        }}>
                                          {[
                                            { label: 'Open Event Chat', icon: MessageCircle, onClick: () => { setOpenEventMenuId(null); router.push(`/chat/event/${encodeURIComponent(event.id)}`); } },
                                            { label: 'Scan QR Ticket', icon: QrCode, onClick: () => { setOpenEventMenuId(null); setShowScanner(true); } },
                                            { label: 'Send Reminder', icon: Bell, onClick: () => { setOpenEventMenuId(null); handleOpenReminderModal(event); } },
                                            ...(typeof sendVenueWeatherAlert === 'function'
                                              ? [{ label: 'Weather / Venue Alert', icon: Globe, onClick: () => { setOpenEventMenuId(null); openWeatherAlertModal(event); } }]
                                              : []),
                                            { label: 'Flyer & Poster', icon: Printer, onClick: () => { setOpenEventMenuId(null); setFlyerEvent(event); } },
                                            { label: uploadingPhotoEventId === event.id ? 'Uploading...' : `Add Photo${event.galleryImages?.length ? ` (${event.galleryImages.length})` : ''}`, icon: Camera, onClick: () => { setOpenEventMenuId(null); if (uploadingPhotoEventId) return; setPhotoTargetEventId(event.id); setTimeout(() => eventPhotoInputRef.current?.click(), 0); } },
                                            { label: 'Risk Assessment (PDF)', icon: Shield, onClick: async () => { setOpenEventMenuId(null); const { generateRamsPdf } = await import('../../lib/insurance'); generateRamsPdf({ community, event, leaderName: user?.name, policyNumber: community.insurance_policy_number }); } },
                                            { label: 'Duplicate Event', icon: Copy, onClick: () => { setOpenEventMenuId(null); handleDuplicateEvent(event); } },
                                            { label: 'Cancel Event', icon: Ban, danger: true, onClick: () => { setOpenEventMenuId(null); setCancelConfirmId(event.id); } },
                                            ...(typeof deleteEvent === 'function'
                                              ? [{ label: 'Delete Permanently', icon: Trash2, danger: true, onClick: () => { setOpenEventMenuId(null); handlePermanentDeleteEvent(event); } }]
                                              : []),
                                            ...(() => {
                                              const seriesCount = getFutureSeriesCount(event);
                                              if (seriesCount < 2 || typeof bulkUpdateEventSeries !== 'function') return [];
                                              return [
                                                { label: `Cancel All Future (${seriesCount})`, icon: Ban, danger: true, onClick: () => { setOpenEventMenuId(null); handleBulkSeriesAction(event, 'cancel_future', seriesCount); } },
                                                { label: `Delete All Future (${seriesCount})`, icon: Trash2, danger: true, onClick: () => { setOpenEventMenuId(null); handleBulkSeriesAction(event, 'delete_future', seriesCount); } },
                                              ];
                                            })(),
                                          ].map(act => (
                                            <button
                                              key={act.label}
                                              type="button"
                                              onClick={act.onClick}
                                              style={{
                                                width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '8px',
                                                border: 'none', background: 'transparent', cursor: 'pointer',
                                                color: act.danger ? '#dc2626' : 'var(--ink-primary)',
                                                fontSize: '0.8rem', fontWeight: act.danger ? 700 : 500,
                                                display: 'flex', alignItems: 'center', gap: '8px'
                                              }}
                                            >
                                              <act.icon size={13} color={act.danger ? '#dc2626' : 'var(--brand-accent)'} />
                                              <span>{act.label}</span>
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <button 
                                      onClick={() => setRollCallEvent(event)} 
                                      className="btn btn-outline interactive-press" 
                                      style={{ padding: '6px 12px', fontSize: '0.76rem', color: '#15803D', borderColor: 'rgba(21,128,61,0.35)', fontWeight: 700 }}
                                      title="Open registration or log walk-ins after the event"
                                    >
                                      <UserCheck size={12} style={{ marginRight: '4px' }} /> Registration
                                    </button>
                                    <button
                                      onClick={() => {
                                        if (uploadingPhotoEventId) return;
                                        setPhotoTargetEventId(event.id);
                                        setTimeout(() => eventPhotoInputRef.current?.click(), 0);
                                      }}
                                      disabled={uploadingPhotoEventId === event.id}
                                      className="btn btn-outline interactive-press"
                                      style={{ padding: '6px 12px', fontSize: '0.76rem', color: 'var(--brand-accent)', borderColor: 'rgba(235, 87, 56, 0.35)' }}
                                      title="Add a memory photo to this past event"
                                    >
                                      <Camera size={12} style={{ marginRight: '4px' }} />
                                      {uploadingPhotoEventId === event.id
                                        ? 'Uploading...'
                                        : `Add Photo${event.galleryImages?.length ? ` (${event.galleryImages.length})` : ''}`}
                                    </button>
                                    <button 
                                      onClick={() => handleDuplicateEvent(event)} 
                                      className="btn btn-outline interactive-press" 
                                      style={{ padding: '6px 12px', fontSize: '0.76rem' }}
                                      title="Duplicate this past event and schedule a repeat"
                                    >
                                      <Copy size={12} style={{ marginRight: '4px' }} /> Duplicate
                                    </button>
                                    <div style={{ position: 'relative' }}>
                                      <button
                                        type="button"
                                        onClick={() => setOpenEventMenuId(openEventMenuId === event.id ? null : event.id)}
                                        className="btn btn-outline interactive-press"
                                        style={{ padding: '6px 11px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                      >
                                        More <ChevronDown size={12} />
                                      </button>
                                      {openEventMenuId === event.id && (
                                        <div style={{
                                          position: 'absolute', left: 0, top: 'calc(100% + 6px)', zIndex: 40,
                                          minWidth: '195px', background: 'var(--surface-card)',
                                          border: '1px solid var(--hairline-border-strong)', borderRadius: '12px',
                                          padding: '6px', boxShadow: '0 12px 28px rgba(0,0,0,0.28)',
                                          display: 'flex', flexDirection: 'column', gap: '2px'
                                        }}>
                                          {[
                                            { label: isExpanded ? 'Hide Attendees' : `Attendees (${attendees.length})`, icon: Users, onClick: () => { setOpenEventMenuId(null); setExpandedEventId(isExpanded ? null : event.id); } },
                                            { label: 'Open Event Chat', icon: MessageCircle, onClick: () => { setOpenEventMenuId(null); router.push(`/chat/event/${encodeURIComponent(event.id)}`); } },
                                            { label: 'Edit Event', icon: Edit3, onClick: () => { setOpenEventMenuId(null); handleEditEvent(event); } },
                                            { label: 'Flyer & Poster', icon: Printer, onClick: () => { setOpenEventMenuId(null); setFlyerEvent(event); } },
                                            ...(typeof deleteEvent === 'function'
                                              ? [{ label: 'Delete Permanently', icon: Trash2, danger: true, onClick: () => { setOpenEventMenuId(null); handlePermanentDeleteEvent(event); } }]
                                              : []),
                                          ].map(act => (
                                            <button
                                              key={act.label}
                                              type="button"
                                              onClick={act.onClick}
                                              style={{
                                                width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '8px',
                                                border: 'none', background: 'transparent', cursor: 'pointer',
                                                color: act.danger ? '#dc2626' : 'var(--ink-primary)',
                                                fontSize: '0.8rem', fontWeight: act.danger ? 700 : 500,
                                                display: 'flex', alignItems: 'center', gap: '8px'
                                              }}
                                            >
                                              <act.icon size={13} color={act.danger ? '#dc2626' : 'var(--brand-accent)'} />
                                              <span>{act.label}</span>
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </>
                                )}
                              </div>
                            )}
                            
                            {/* Expandable Attendee List */}
                            {isExpanded && attendees.length === 0 && (
                              <div style={{ borderTop: '1px solid var(--hairline-border)', padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                                  No RSVPs yet — share your event or log walk-ins in Registration.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setRollCallEvent(event)}
                                  className="btn btn-outline interactive-press"
                                  style={{ padding: '5px 11px', fontSize: '0.74rem', color: '#15803D', borderColor: 'rgba(21,128,61,0.35)', fontWeight: 700 }}
                                >
                                  <UserPlus size={12} style={{ marginRight: '4px' }} /> Add Walk-In
                                </button>
                              </div>
                            )}
                            {isExpanded && attendees.length > 0 && (() => {
                              const annotatedAttendees = annotateAttendeeDisambiguation(
                                attendees.map((rsvp) => {
                                  const u = users.find((x) => x.id === rsvp.userId) || null;
                                  const fullName = resolveAttendeeFullName(u, rsvp);
                                  return {
                                    ...rsvp,
                                    userObj: u,
                                    name: fullName,
                                    avatar: resolveUserAvatar(u || { name: fullName }, fullName),
                                  };
                                })
                              );
                              return (
                              <div style={{ borderTop: '1px solid var(--hairline-border)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', marginBottom: '2px' }}>Attendees ({annotatedAttendees.length})</div>
                                {annotatedAttendees.map((att, idx) => (
                                    <div key={att.userId || idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 0' }}>
                                      <img src={att.avatar} alt={att.name} style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                                      <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.25, whiteSpace: 'normal', overflowWrap: 'anywhere', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                                          <span>
                                            {att.surname && (att.hasDuplicateInitials || att.hasDuplicateFirstName) ? (
                                              <>
                                                {att.firstName}{' '}
                                                <span style={{ color: 'var(--brand-accent)' }}>{att.surname}</span>
                                              </>
                                            ) : (
                                              att.name
                                            )}
                                          </span>
                                          {att.guestName && (
                                            <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(56,189,248,0.2)', color: 'var(--teal-300)', fontWeight: 600 }}>
                                              +1 {att.guestName}
                                            </span>
                                          )}
                                        </div>
                                        {(att.disambiguationNote || att.hasDuplicateInitials) && (
                                          <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', marginTop: '1px' }}>
                                            {att.disambiguationNote || `Shared initials (${att.initials})`}
                                          </div>
                                        )}
                                        {att.answer && (
                                          <div style={{ fontSize: '0.72rem', color: '#fbbf24', marginTop: '2px' }}>
                                            &ldquo;{att.answer}&rdquo;
                                          </div>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={async (e) => {
                                          e.stopPropagation();
                                          try {
                                            await checkInMember(event.id, att.userId);
                                            toast.success(att.checkedIn ? 'Status updated' : 'Checked in!', `${att.name} marked ${att.checkedIn ? 'pending' : 'present'}.`);
                                          } catch (err) {
                                            toast.error('Check-in error', err.message);
                                          }
                                        }}
                                        className="interactive-press"
                                        style={{
                                          cursor: 'pointer',
                                          fontSize: '0.74rem',
                                          padding: '6px 11px',
                                          borderRadius: '99px',
                                          fontWeight: 700,
                                          flexShrink: 0,
                                          whiteSpace: 'nowrap',
                                          border: 'none',
                                          ...(att.checkedIn
                                            ? { background: 'rgba(34,197,94,0.2)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.4)' }
                                            : { background: 'rgba(235, 87, 56,0.15)', color: 'var(--teal-300)', border: '1px solid rgba(235, 87, 56,0.3)' }
                                          )
                                        }}
                                        title="Click to toggle attendee check-in status"
                                      >
                                        {att.checkedIn ? '✓ Present' : 'Check In'}
                                      </button>
                                    </div>
                                ))}
                              </div>
                              );
                            })()}
                            {isExpanded && attendees.length === 0 && (
                              <div style={{ borderTop: '1px solid var(--hairline-border)', padding: '16px 14px', textAlign: 'center', color: 'var(--ink-muted)', fontSize: '0.8rem' }}>No attendees yet</div>
                            )}
                          </div>
                          {showSeriesToggleAfter && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSeriesKeys((prev) => ({
                                  ...prev,
                                  [seriesKey]: !prev[seriesKey],
                                }))
                              }
                              className="interactive-press"
                              style={{
                                width: '100%',
                                padding: '9px 14px',
                                borderRadius: '11px',
                                border: '1px dashed var(--hairline-border-strong)',
                                background: 'var(--surface-elevated)',
                                color: 'var(--brand-accent)',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                              }}
                            >
                              {expandedSeriesKeys[seriesKey]
                                ? `Hide extra recurring dates for "${event.title}" ↑`
                                : `🔁 + Show ${hiddenInSeries} more upcoming "${event.title}" date${hiddenInSeries === 1 ? '' : 's'}`}
                            </button>
                          )}
                          </div>
                        );
                      });
                    })()}
                  </div>
                </>
              )}
              </>)}

              {eventsSubTab === 'network' && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ marginBottom: '18px' }}>
                <h2 style={{ margin: '0 0 8px 0', fontFamily: 'var(--font-heading)', fontSize: '1.2rem', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Map size={20} color="var(--teal-400)" /> Collabs &amp; Co-Hosting Hub
                </h2>
                <p style={{ color: 'var(--ink-secondary)', fontSize: '0.88rem', lineHeight: 1.5, margin: '0 0 12px 0' }}>
                  Team up with complementary local clubs to double turnout, share one RSVP list &amp; carpool, and automatically cross-introduce your members after each session.
                </p>

                {/* Live Collab Impact Strip */}
                {(() => {
                  const collabEventsList = (communityEvents || []).filter(
                    (e) => e.status !== 'cancelled' && (e.communityId !== community?.id || (e.collabCommunityIds?.length || 0) > 0)
                  );
                  const totalCollabRsvps = collabEventsList.reduce(
                    (sum, ev) => sum + (eventRsvps[ev.id] || []).filter((r) => r.status === 'going').length,
                    0
                  );
                  const partnerIdSet = new Set();
                  collabEventsList.forEach((ev) => {
                    if (ev.communityId && ev.communityId !== community?.id) partnerIdSet.add(ev.communityId);
                    (ev.collabCommunityIds || []).forEach((cid) => {
                      if (cid && cid !== community?.id) partnerIdSet.add(cid);
                    });
                  });
                  const partnerReach = [...partnerIdSet].reduce((sum, cid) => {
                    const pc = (communities || []).find((c) => c.id === cid);
                    return sum + Number(pc?.members ?? pc?.member_count ?? 0);
                  }, 0);
                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px', marginBottom: '16px' }}>
                      <div style={{ padding: '11px 12px', borderRadius: '12px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }}>
                        <div style={{ fontSize: '1.18rem', fontWeight: 800, color: 'var(--brand-accent)' }}>{collabEventsList.length}</div>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase' }}>Joint Events</div>
                      </div>
                      <div style={{ padding: '11px 12px', borderRadius: '12px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }}>
                        <div style={{ fontSize: '1.18rem', fontWeight: 800, color: '#10b981' }}>{totalCollabRsvps}</div>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase' }}>Joint RSVPs</div>
                      </div>
                      <div style={{ padding: '11px 12px', borderRadius: '12px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }}>
                        <div style={{ fontSize: '1.18rem', fontWeight: 800, color: '#3b82f6' }}>{partnerReach > 0 ? `${partnerReach}+` : partnerIdSet.size}</div>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase' }}>{partnerReach > 0 ? 'Partner Reach' : 'Partner Clubs'}</div>
                      </div>
                    </div>
                  );
                })()}

                {/* Smart Nearby Collab Matchmaking */}
                {(() => {
                  const myRegion = getUkRegionForEntity(community);
                  const myLat = community?.lat != null ? Number(community.lat) : null;
                  const myLng = community?.lng != null ? Number(community.lng) : null;
                  const myRoot = community?.parent_community_id || community?.id;
                  const myCorpus = `${community?.name || ''} ${community?.category || ''} ${(community?.tags || []).join(' ')}`.toLowerCase();

                  const COMPLEMENTARY_PAIRS = [
                    { a: /cold|dip|swim|sauna/, b: /breath|run|walk|coffee|men|wellness|yoga/, why: 'Cold dip + warm-up / breathwork match' },
                    { a: /breath|yoga|wellness|mindful/, b: /cold|dip|walk|run|nature|coffee/, why: 'Wellbeing & movement synergy' },
                    { a: /dog|retriever|pet/, b: /walk|trail|coffee|pub|social/, why: 'Dog-friendly walk & social match' },
                    { a: /walk|hike|trail|run/, b: /coffee|pub|cold|breath|music|social|dog/, why: 'Active meetup + social post-walk fit' },
                    { a: /men|support|mental/, b: /cold|walk|run|breath|coffee|sport/, why: 'High-trust wellbeing collab' },
                  ];

                  const candidates = (communities || [])
                    .filter((c) => {
                      if (!c?.id || c.id === community?.id) return false;
                      if ((user?.ledCommunities || []).includes(c.id)) return false;
                      if (c.id === 'more-leaders-network') return false;
                      if (!isCommunityPubliclyListed(c)) return false;
                      const cRoot = c.parent_community_id || c.id;
                      if (cRoot === myRoot) return false;
                      return true;
                    })
                    .map((c) => {
                      const cLat = c.lat != null ? Number(c.lat) : null;
                      const cLng = c.lng != null ? Number(c.lng) : null;
                      const miles =
                        Number.isFinite(myLat) && Number.isFinite(myLng) && Number.isFinite(cLat) && Number.isFinite(cLng)
                          ? haversineMiles(myLat, myLng, cLat, cLng)
                          : null;
                      const sameRegion = myRegion && getUkRegionForEntity(c) === myRegion;
                      const cCorpus = `${c.name || ''} ${c.category || ''} ${(c.tags || []).join(' ')}`.toLowerCase();
                      let score = 0;
                      let reason = 'Local community collab';

                      if (typeof miles === 'number') {
                        if (miles <= 10) { score += 50; reason = `${Math.round(miles)} mi away`; }
                        else if (miles <= 25) { score += 35; reason = `${Math.round(miles)} mi away`; }
                        else if (miles <= 45) { score += 15; }
                      } else if (sameRegion) {
                        score += 25;
                        reason = `Same region (${myRegion})`;
                      }

                      for (const pair of COMPLEMENTARY_PAIRS) {
                        if ((pair.a.test(myCorpus) && pair.b.test(cCorpus)) || (pair.b.test(myCorpus) && pair.a.test(cCorpus))) {
                          score += 30;
                          reason = typeof miles === 'number' && miles <= 25 ? `${pair.why} · ${Math.round(miles)} mi` : pair.why;
                          break;
                        }
                      }

                      const members = Number(c.members ?? c.member_count ?? 0);
                      score += Math.min(20, Math.round(members / 5));
                      return { club: c, score, reason, members };
                    })
                    .sort((a, b) => b.score - a.score)
                    .slice(0, 4);

                  if (candidates.length === 0) return null;
                  return (
                    <div
                      style={{
                        marginBottom: '20px',
                        padding: '15px 16px',
                        borderRadius: '16px',
                        background: 'var(--surface-card)',
                        border: '1.5px solid rgba(235, 87, 56, 0.3)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '11px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                        <div>
                          <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: '0.96rem', color: 'var(--ink-primary)' }}>
                            ✨ Suggested Collab Matches Near You
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                            Pitch a joint meetup in 1 tap — both clubs share RSVPs, and attendees get a post-event prompt to join each other&apos;s club.
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '10px' }}>
                        {candidates.map(({ club, reason, members }) => (
                          <div
                            key={club.id}
                            style={{
                              padding: '12px',
                              borderRadius: '13px',
                              background: 'var(--surface-elevated)',
                              border: '1px solid var(--hairline-border)',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              gap: '10px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                              {(club.logo_url || club.image || club.cover_image) && (
                                <img
                                  src={club.logo_url || club.image || club.cover_image}
                                  alt={club.name}
                                  style={{ width: '40px', height: '40px', borderRadius: '10px', objectFit: club.logo_url ? 'contain' : 'cover', background: club.logo_url ? '#ffffff' : 'var(--surface-card)', padding: club.logo_url ? '3px' : 0, flexShrink: 0 }}
                                />
                              )}
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--ink-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {club.name}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--brand-accent)', fontWeight: 700, marginTop: '1px' }}>
                                  {reason}
                                </div>
                                <div style={{ fontSize: '0.71rem', color: 'var(--ink-muted)', marginTop: '1px' }}>
                                  {members > 0 ? `${members} members` : 'Growing club'}{club.location_name ? ` · ${cleanLocationName(club.location_name)}` : ''}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openEventWizard(false, null, null, club.id)}
                              className="btn btn-primary interactive-press"
                              style={{ width: '100%', padding: '7px 12px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 800, color: '#FFFFFF' }}
                            >
                              🤝 Propose Joint Event
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '10px', padding: '9px 12px' }}>
                  💡 <strong>Or jump onto an existing event below:</strong> Request to co-host any partner club&apos;s published session to put it straight onto your calendar too.
                </div>
              </div>

              {/* Network Events Search Bar */}
              <div style={{ position: 'relative', marginBottom: '18px' }}>
                <Search size={16} color="var(--ink-secondary)" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  placeholder="Search network events by title, community, location, or description..."
                  value={networkSearchQuery}
                  onChange={(e) => setNetworkSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px 14px 12px 42px',
                    borderRadius: '12px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.9rem'
                  }}
                />
                {networkSearchQuery && (
                  <button
                    onClick={() => setNetworkSearchQuery('')}
                    style={{
                      position: 'absolute',
                      right: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: 'var(--ink-secondary)',
                      cursor: 'pointer',
                      fontSize: '1rem',
                      padding: '4px'
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {events.filter(e => e.status === 'published' && !user?.ledCommunities?.includes(e.communityId)).filter(event => {
                  if (!networkSearchQuery.trim()) return true;
                  const q = networkSearchQuery.toLowerCase();
                  const sourceComm = communities.find(c => c.id === event.communityId);
                  return (
                    (event.title && event.title.toLowerCase().includes(q)) ||
                    (event.description && event.description.toLowerCase().includes(q)) ||
                    (event.location && event.location.toLowerCase().includes(q)) ||
                    (sourceComm && sourceComm.name && sourceComm.name.toLowerCase().includes(q))
                  );
                }).map(event => {
                  const sourceCommunity = communities.find(c => c.id === event.communityId);
                  const attendeeCount = (eventRsvps[event.id] || []).length;
                  const priceLabel = (event.ticketPrice || event.ticket_price) > 0 ? `£${event.ticketPrice || event.ticket_price}` : 'Free';

                  return (
                    <div 
                      key={event.id} 
                      className="stagger-item interactive-hover" 
                      style={{ 
                        background: 'var(--surface-elevated)', 
                        border: '1px solid var(--hairline-border)', 
                        borderRadius: '16px', 
                        padding: '18px',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                        {/* Clickable Image / Icon */}
                        <div 
                          onClick={() => setSelectedNetworkEvent(event)}
                          title="Click to view event details"
                          style={{ cursor: 'pointer', flexShrink: 0, position: 'relative' }}
                        >
                          {event.image ? (
                            <img 
                              src={event.image} 
                              alt={event.title} 
                              style={{ width: '80px', height: '80px', borderRadius: '14px', objectFit: 'cover' }} 
                            />
                          ) : (
                            <div style={{ width: '80px', height: '80px', borderRadius: '14px', background: 'rgba(235, 87, 56,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Calendar size={28} color="var(--teal-400)" />
                            </div>
                          )}
                          <div style={{
                            position: 'absolute',
                            bottom: '4px',
                            right: '4px',
                            background: 'rgba(0,0,0,0.65)',
                            backdropFilter: 'blur(4px)',
                            borderRadius: '6px',
                            padding: '2px 4px',
                            display: 'flex',
                            alignItems: 'center'
                          }}>
                            <Eye size={10} color="#fff" />
                          </div>
                        </div>

                        {/* Event Info */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
                            <h4 
                              onClick={() => setSelectedNetworkEvent(event)}
                              style={{ 
                                margin: '0 0 6px 0', 
                                fontSize: '1.1rem', 
                                color: 'var(--ink-primary)', 
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'color 0.15s ease'
                              }}
                              onMouseEnter={(e) => e.currentTarget.style.color = 'var(--teal-300)'}
                              onMouseLeave={(e) => e.currentTarget.style.color = 'var(--ink-primary)'}
                            >
                              {event.title}
                            </h4>
                            <span style={{
                              background: (event.ticketPrice || event.ticket_price) > 0 ? 'rgba(168, 85, 247, 0.12)' : 'rgba(34, 197, 94, 0.12)',
                              color: (event.ticketPrice || event.ticket_price) > 0 ? '#c084fc' : '#4ade80',
                              border: `1px solid ${(event.ticketPrice || event.ticket_price) > 0 ? 'rgba(168, 85, 247, 0.3)' : 'rgba(34, 197, 94, 0.3)'}`,
                              padding: '2px 8px',
                              borderRadius: '99px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              flexShrink: 0
                            }}>
                              {priceLabel}
                            </span>
                          </div>

                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', fontSize: '0.8rem', color: 'var(--ink-secondary)', marginBottom: '8px' }}>
                            <span style={{ color: 'var(--teal-300)', fontWeight: 500 }}>
                              {sourceCommunity?.name || 'Partner Community'}
                            </span>
                            <span>•</span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Clock size={12} /> {event.date} at {event.time || 'TBD'}
                            </span>
                            {event.location && (
                              <>
                                <span>•</span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <MapPin size={12} /> {cleanLocationName(event.location)}
                                </span>
                              </>
                            )}
                            {attendeeCount > 0 && (
                              <>
                                <span>•</span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <Users size={12} /> {attendeeCount} going
                                </span>
                              </>
                            )}
                          </div>

                          <div style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.5, marginBottom: (event.ticketPrice || event.ticket_price) > 0 ? '8px' : '14px' }}>
                            {event.description}
                          </div>
                          {(event.ticketPrice || event.ticket_price) > 0 && (
                            <div style={{ fontSize: '0.74rem', color: '#d97706', fontWeight: 600, marginBottom: '12px' }}>
                              💷 Paid event ({priceLabel}): Ticket payouts go to {sourceCommunity?.name || 'the primary host'}&apos;s Stripe account.
                            </div>
                          )}
                          
                          {/* Action Buttons */}
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                            <button
                              type="button"
                              onClick={() => setSelectedNetworkEvent(event)}
                              className="btn btn-outline interactive-press"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                fontSize: '0.8rem',
                                padding: '7px 14px',
                                borderRadius: '8px',
                                color: 'var(--ink-primary)',
                                borderColor: 'rgba(255,255,255,0.12)',
                                background: 'var(--surface-elevated)'
                              }}
                            >
                              <Eye size={14} color="var(--teal-400)" /> View Full Details
                            </button>

                            {(() => {
                              const targetCommunityId = activeCommunityId || communityIdLed;
                              const isAlreadyCoHosting = Boolean(
                                targetCommunityId &&
                                Array.isArray(event.collabCommunityIds) &&
                                event.collabCommunityIds.includes(targetCommunityId)
                              );
                              const isRequestPending = Boolean(
                                targetCommunityId &&
                                Array.isArray(event.pendingCollabCommunityIds) &&
                                event.pendingCollabCommunityIds.includes(`req:${targetCommunityId}`)
                              );
                              return (
                                <button
                                  type="button"
                                  onClick={() => handleCoHostNetworkEvent(event)}
                                  disabled={isCoHostingNetworkEvent}
                                  className="btn interactive-press"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    fontSize: '0.8rem',
                                    padding: '7px 16px',
                                    borderRadius: '8px',
                                    color: isAlreadyCoHosting ? 'var(--brand-accent)' : isRequestPending ? '#d97706' : '#FFFFFF',
                                    background: isAlreadyCoHosting
                                      ? 'var(--brand-accent-soft)'
                                      : isRequestPending
                                        ? 'rgba(245, 158, 11, 0.14)'
                                        : 'linear-gradient(135deg, #D94628 0%, #B83D22 100%)',
                                    border: isRequestPending ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid #EB5738',
                                    fontWeight: 700,
                                  }}
                                >
                                  {isAlreadyCoHosting ? (
                                    <>✓ Co-Hosting (Remove)</>
                                  ) : isRequestPending ? (
                                    <>⏳ Request Sent (Cancel)</>
                                  ) : (
                                    <>🤝 Request to Co-Host</>
                                  )}
                                </button>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {events.filter(e => e.status === 'published' && !user?.ledCommunities?.includes(e.communityId)).filter(event => {
                  if (!networkSearchQuery.trim()) return true;
                  const q = networkSearchQuery.toLowerCase();
                  const sourceComm = communities.find(c => c.id === event.communityId);
                  return (
                    (event.title && event.title.toLowerCase().includes(q)) ||
                    (event.description && event.description.toLowerCase().includes(q)) ||
                    (event.location && event.location.toLowerCase().includes(q)) ||
                    (sourceComm && sourceComm.name && sourceComm.name.toLowerCase().includes(q))
                  );
                }).length === 0 && (
                  <div style={{ padding: '40px', textAlign: 'center', color: 'var(--ink-secondary)', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px' }}>
                    {networkSearchQuery ? `No network events matching "${networkSearchQuery}".` : 'No network events found. Check back later!'}
                  </div>
                )}
              </div>
            </div>
              )}

              {eventsSubTab === 'trips' && (
                <div className="glass-panel" style={{ padding: '20px', borderRadius: '20px', marginBottom: '24px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                      <h3 style={{ fontSize: '1.15rem', color: 'var(--ink-primary)', fontFamily: 'var(--font-heading)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Globe size={18} color="var(--brand-accent)" /> Trips &amp; Retreats Marketplace
                      </h3>
                      <p style={{ color: 'var(--ink-secondary)', margin: 0, fontSize: '0.84rem' }}>
                        Promote curated group trips &amp; local experiences to your members.
                      </p>
                    </div>
                    <button onClick={() => setIsDiscoveryModalOpen(true)} className="btn btn-primary interactive-press" style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '9px 14px', borderRadius: '10px', fontSize: '0.82rem', color: '#FFFFFF' }}>
                      <Search size={15} /> Discover Trips
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                    {experiences.map(exp => {
                      const isPromoted = exp.promotedBy === community?.id;
                      const isAff = isAffiliateExperience(exp);
                      const hostPassFee = exp.hostPassFee ?? 15;
                      const finalPrice = exp.basePrice + Math.round(exp.basePrice * ((exp.leaderMarkup || 0) / 100));
                      return (
                        <div key={exp.id} style={{ background: 'var(--surface-elevated)', border: isPromoted ? '2px solid var(--brand-accent)' : '1px solid var(--hairline-border)', borderRadius: '16px', overflow: 'hidden' }}>
                          <div 
                            onClick={() => window.open(`/experiences/${exp.id || exp.productCode}`, '_blank')}
                            style={{ position: 'relative', height: '132px', cursor: 'pointer' }}
                            title="Click to view full experience page"
                          >
                            <img src={exp.image} alt={exp.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            <div style={{ position: 'absolute', top: '10px', left: '10px', background: isAff ? 'rgba(235, 87, 56, 0.92)' : 'rgba(20, 18, 15, 0.84)', padding: '3px 9px', borderRadius: '20px', fontSize: '0.68rem', fontWeight: 700, color: '#FFFFFF' }}>
                              {isAff ? `${exp.provider || 'Viator'} • Host Pass` : 'Direct Venue'}
                            </div>
                            <div style={{ position: 'absolute', top: '10px', right: '10px', background: 'rgba(18, 18, 18, 0.72)', padding: '3px 9px', borderRadius: '20px', fontSize: '0.72rem', fontWeight: 600, color: '#FFFFFF', backdropFilter: 'blur(4px)' }}>
                              {isAff ? `~£${exp.basePrice}` : `£${exp.basePrice} base`}
                            </div>
                          </div>
                          <div style={{ padding: '14px' }}>
                            <div style={{ fontSize: '0.72rem', color: 'var(--brand-accent)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>{exp.category}</div>
                            <h4 
                              onClick={() => window.open(`/experiences/${exp.id || exp.productCode}`, '_blank')}
                              style={{ color: 'var(--ink-primary)', margin: '0 0 8px 0', fontSize: '0.98rem', lineHeight: 1.3, cursor: 'pointer' }}
                            >
                              {exp.title}
                            </h4>
                            <div style={{ display: 'flex', gap: '10px', fontSize: '0.78rem', color: 'var(--ink-secondary)', marginBottom: '12px' }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Clock size={13} /> {exp.duration}</span>
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Star size={13} color="#f59e0b" /> {exp.rating}</span>
                            </div>
                            {!isPromoted ? (
                              <button 
                                onClick={() => { 
                                  setExperiences(prev => prev.map(item => item.id === exp.id ? { ...item, promotedBy: community?.id } : item));
                                  toast.success(`${exp.title} added!`); 
                                }}
                                className="btn btn-primary interactive-press"
                                style={{ width: '100%', padding: '9px', fontSize: '0.84rem', color: '#FFFFFF', borderRadius: '10px' }}
                              >
                                Promote to Club
                              </button>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--brand-accent-soft)', padding: '8px 10px', borderRadius: '8px', fontSize: '0.78rem', color: 'var(--ink-primary)', fontWeight: 600 }}>
                                  <span>{isAff ? `Host Pass: £${hostPassFee}` : `Selling: £${finalPrice}`}</span>
                                  <span style={{ color: 'var(--brand-accent)' }}>Promoted ✓</span>
                                </div>
                                <button 
                                  onClick={() => { 
                                    setExperiences(prev => prev.map(item => item.id === exp.id ? { ...item, promotedBy: null } : item));
                                    toast.info(`${exp.title} removed.`); 
                                  }}
                                  className="btn btn-outline interactive-press"
                                  style={{ width: '100%', padding: '8px', fontSize: '0.82rem', borderRadius: '10px' }}
                                >
                                  Remove
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <ConfirmDialog {...confirmDialogProps} />
              <BaseModal
                isOpen={Boolean(weatherAlertEvent)}
                onClose={() => !isSendingWeatherAlert && setWeatherAlertEvent(null)}
                size="sm"
                title="🧭 Weather / Venue Swap Alert"
                subtitle={weatherAlertEvent ? `${weatherAlertEvent.title} · ${weatherAlertEvent.date}` : ''}
              >
                {weatherAlertEvent && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                      Post a live amber alert banner on the event page and notify all confirmed attendees immediately.
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '5px' }}>
                        Alert Message *
                      </label>
                      <textarea
                        rows={3}
                        value={weatherAlertText}
                        onChange={(e) => setWeatherAlertText(e.target.value)}
                        placeholder="e.g. Rough sea forecast — relocating Sunday dip to Kingston Beach, Shoreham Harbour at 8am!"
                        style={{ width: '100%', padding: '9px 11px', borderRadius: '10px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.84rem', fontFamily: 'inherit', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '5px' }}>
                        Swap Event Location (Optional)
                      </label>
                      <input
                        type="text"
                        value={weatherNewLoc}
                        onChange={(e) => setWeatherNewLoc(e.target.value)}
                        placeholder="Leave blank to keep current venue, or enter backup venue"
                        style={{ width: '100%', padding: '9px 11px', borderRadius: '10px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={isSendingWeatherAlert || !weatherAlertText.trim()}
                        onClick={async () => {
                          setIsSendingWeatherAlert(true);
                          try {
                            const res = await sendVenueWeatherAlert(weatherAlertEvent.id, {
                              alertText: weatherAlertText.trim(),
                              newLocation: weatherNewLoc.trim(),
                            });
                            toast.success(
                              'Alert Posted! 🧭',
                              `Live on event page and notified ${res?.notifiedCount || 0} confirmed attendee(s).`
                            );
                            setWeatherAlertEvent(null);
                          } catch (err) {
                            toast.error('Alert Failed', err?.message || 'Could not post alert.');
                          } finally {
                            setIsSendingWeatherAlert(false);
                          }
                        }}
                        className="btn btn-primary interactive-press"
                        style={{ flex: 1, padding: '10px 14px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 800, color: '#FFFFFF' }}
                      >
                        {isSendingWeatherAlert ? 'Sending Alert...' : 'Post Alert & Notify Attendees'}
                      </button>
                      {parseEventExtras(weatherAlertEvent.description).venueAlert && (
                        <button
                          type="button"
                          disabled={isSendingWeatherAlert}
                          onClick={async () => {
                            setIsSendingWeatherAlert(true);
                            try {
                              await sendVenueWeatherAlert(weatherAlertEvent.id, { clearAlert: true });
                              toast.info('Alert Cleared', 'Live alert banner removed from event page.');
                              setWeatherAlertEvent(null);
                            } catch (err) {
                              toast.error('Clear Failed', err?.message || 'Could not clear alert.');
                            } finally {
                              setIsSendingWeatherAlert(false);
                            }
                          }}
                          className="btn btn-outline interactive-press"
                          style={{ padding: '10px 12px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700 }}
                        >
                          Clear Alert
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </BaseModal>

              <EventCoHostModal
                isOpen={Boolean(coHostModalEvent)}
                event={coHostModalEvent ? (events.find((e) => e.id === coHostModalEvent.id) || coHostModalEvent) : null}
                community={community}
                communities={communities}
                user={user}
                onClose={() => setCoHostModalEvent(null)}
                onOpenFullEdit={(ev) => handleEditEvent(ev)}
                onSave={async (targetEvent, nextCollabIds) => {
                  await updateEvent(targetEvent.id, { collabCommunityIds: nextCollabIds }, { throwOnError: true });
                  if (nextCollabIds.length === 0) {
                    toast.info('Co-Hosts Updated', `Removed partner co-hosts from ${targetEvent.title}.`);
                  } else {
                    const userLed = new Set(Array.isArray(user?.ledCommunities) ? user.ledCommunities : []);
                    const hasExternalInvite = !user?.isAdmin && nextCollabIds.some(
                      (cid) => !userLed.has(cid) && !(targetEvent.collabCommunityIds || []).includes(cid)
                    );
                    toast.success(
                      hasExternalInvite ? 'Co-Host Invite Sent! 🤝' : 'Co-Hosts Updated! 🤝',
                      hasExternalInvite
                        ? `Partner club leader(s) will receive a quick Accept / Decline notification for ${targetEvent.title}.`
                        : `${targetEvent.title} is now shared across ${nextCollabIds.length + 1} community calendars.`
                    );
                  }
                }}
              />
            </div>
  );
}
