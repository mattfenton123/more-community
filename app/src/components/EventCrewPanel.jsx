"use client";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  CheckCircle as CheckCircle2,
  Clock,
  Copy,
  Megaphone,
  Minus,
  Plus,
  Trash as Trash2,
  Users,
  Warning as AlertTriangle,
} from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';
import { getEventUrl } from '../lib/eventLinks';
import {
  CREW_EVENT_PRESETS,
  getEventCrewPlan,
  hasCommunityModule,
} from '../lib/communityExtras';

export default function EventCrewPanel({ community, event, isLeader = false }) {
  const router = useRouter();
  const {
    user,
    saveEventCrewPlan,
    toggleCrewShiftSignup,
    toggleCrewTaskDone,
    sendCrewBroadcast,
  } = useAppContext();
  const { toast } = useToast();

  const isEnabled = hasCommunityModule(community, 'crew_roster');
  const savedPlan = getEventCrewPlan(community, event?.id);

  const [isEditing, setIsEditing] = useState(false);
  const [draftRoles, setDraftRoles] = useState(savedPlan.roles);
  const [draftTasks, setDraftTasks] = useState(savedPlan.tasks);
  const [newRoleTitle, setNewRoleTitle] = useState('');
  const [newRoleShift, setNewRoleShift] = useState('');
  const [newRoleSlots, setNewRoleSlots] = useState(4);
  const [newRoleBrief, setNewRoleBrief] = useState('');
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskOwner, setNewTaskOwner] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyRoleId, setBusyRoleId] = useState(null);
  const [busyTaskId, setBusyTaskId] = useState(null);
  const [crewPingText, setCrewPingText] = useState('');
  const [sendingPing, setSendingPing] = useState(false);

  useEffect(() => {
    setDraftRoles(savedPlan.roles);
    setDraftTasks(savedPlan.tasks);
  }, [community?.id, event?.id, savedPlan.roles, savedPlan.tasks]);

  if (!community || !event || !isEnabled) return null;

  const roles = isEditing ? draftRoles : savedPlan.roles;
  const tasks = isEditing ? draftTasks : savedPlan.tasks;

  if (!isLeader && roles.length === 0 && tasks.length === 0) return null;

  const totalSlots = roles.reduce((sum, r) => sum + Math.max(1, Number(r.slots) || 1), 0);
  const filledSlots = roles.reduce((sum, r) => sum + (Array.isArray(r.volunteers) ? r.volunteers.length : 0), 0);
  const openSlots = Math.max(0, totalSlots - filledSlots);
  const doneTasks = tasks.filter((t) => t.done).length;
  const userIsCrew = Boolean(
    user?.id && roles.some((r) => (r.volunteers || []).some((v) => v.userId === user.id))
  );

  const applyPreset = (preset) => {
    setDraftRoles(
      preset.roles.map((r) => ({ ...r, volunteers: [] }))
    );
    setDraftTasks(preset.tasks.map((t) => ({ ...t })));
    setIsEditing(true);
    toast.info(`${preset.label} loaded`, 'Customise shift numbers or tasks below, then click Save Crew Plan.');
  };

  const handleSavePlan = async () => {
    setSaving(true);
    try {
      await saveEventCrewPlan(community.id, event.id, {
        roles: draftRoles,
        tasks: draftTasks,
      });
      setIsEditing(false);
      toast.success('Event Crew Plan Saved ✓', 'Members can now sign up for shifts in 1 tap.');
    } catch (err) {
      toast.error('Save Failed', err?.message || 'Could not save event crew plan.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleShift = async (roleId) => {
    if (!user?.id) {
      router.push(`/login?redirect=${encodeURIComponent(`/events/${event.id}`)}`);
      return;
    }
    setBusyRoleId(roleId);
    try {
      const res = await toggleCrewShiftSignup(community.id, event.id, roleId);
      toast.success(
        res?.action === 'joined' ? 'Shift Claimed! 🦺' : 'Shift Released',
        res?.action === 'joined'
          ? 'You are on the crew roster for this session — thank you for stepping up!'
          : 'Your spot has been reopened for another volunteer.'
      );
    } catch (err) {
      toast.error('Could Not Update Shift', err?.message || 'Please try again.');
    } finally {
      setBusyRoleId(null);
    }
  };

  const handleToggleTask = async (taskId) => {
    if (!user?.id) return;
    setBusyTaskId(taskId);
    try {
      await toggleCrewTaskDone(community.id, event.id, taskId);
    } catch (err) {
      toast.error('Task Update Failed', err?.message || 'Only organisers or signed-up crew can tick tasks.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleSendCrewPing = async () => {
    if (!crewPingText.trim()) return;
    setSendingPing(true);
    try {
      const res = await sendCrewBroadcast(community.id, event.id, crewPingText.trim());
      setCrewPingText('');
      toast.success(
        res?.sent > 0 ? `Crew Briefing Sent (${res.sent}) 🦺` : 'No Other Crew Signed Up Yet',
        res?.sent > 0
          ? 'Notified signed-up shift volunteers only (general attendees were not pinged).'
          : 'Once volunteers claim shifts, you can ping crew directly here.'
      );
    } catch (err) {
      toast.error('Briefing Failed', err?.message || 'Could not send crew briefing.');
    } finally {
      setSendingPing(false);
    }
  };

  return (
    <div
      style={{
        marginBottom: '24px',
        padding: '18px',
        borderRadius: '18px',
        background: 'var(--surface-card)',
        border: openSlots > 0 && roles.length > 0 ? '1.5px solid rgba(245, 158, 11, 0.38)' : '1px solid var(--hairline-border-strong)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '1.1rem' }}>🦺</span>
            <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.05rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
              Event Crew &amp; Volunteer Shifts
            </h3>
            {roles.length > 0 && (
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '99px',
                  background: openSlots === 0 ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.15)',
                  color: openSlots === 0 ? '#10b981' : '#d97706',
                }}
              >
                {filledSlots}/{totalSlots} Filled {openSlots > 0 ? `· ${openSlots} Needed` : '✓'}
              </span>
            )}
          </div>
          <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
            {roles.length > 0
              ? 'Step up for a shift in 1 tap — see who else is on crew and view your zone briefing.'
              : 'Pick a starter template below or add your own roles — members can then claim shifts in 1 tap.'}
          </p>
        </div>

        {isLeader && (
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {!isEditing && roles.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.morecommunity.app';
                    const crewUrl = `${getEventUrl(event, { origin })}#crew`;
                    await navigator.clipboard.writeText(crewUrl);
                    toast.success('Crew Link Copied! 🔗', 'Paste into WhatsApp or email so volunteers can claim shifts in 1 tap.');
                  } catch {
                    toast.info('Share Event Link', 'Share the event page and volunteers can tap the Crew tab.');
                  }
                }}
                className="btn btn-outline interactive-press"
                style={{ padding: '6px 11px', borderRadius: '9px', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <Copy size={13} /> Copy Shift Link
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isEditing) {
                  setDraftRoles(savedPlan.roles);
                  setDraftTasks(savedPlan.tasks);
                  setIsEditing(false);
                } else {
                  setIsEditing(true);
                }
              }}
              className="btn btn-outline interactive-press"
              style={{ padding: '6px 12px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 700 }}
            >
              {isEditing ? 'Cancel Edit' : roles.length > 0 ? 'Edit Crew & Tasks' : 'Customise Manually'}
            </button>
          </div>
        )}
      </div>

      {/* Crystal-Clear 3-Step Visual Guide when empty */}
      {isLeader && roles.length === 0 && tasks.length === 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
            gap: '8px',
            padding: '10px 12px',
            borderRadius: '12px',
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border)',
          }}
        >
          {[
            { step: '1', title: 'Add Shift Roles', desc: 'Tap a starter template below or add your own marshal/helper roles.' },
            { step: '2', title: 'Volunteers Sign Up', desc: 'Members see open spots on the event page & grab a shift in 1 tap.' },
            { step: '3', title: 'Ping Crew Only', desc: 'Send radio checks & briefings to signed-up crew without spamming guests.' },
          ].map((item) => (
            <div key={item.step} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
              <span
                style={{
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  background: 'rgba(235, 87, 56, 0.16)',
                  color: 'var(--brand-accent)',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: '1px',
                }}
              >
                {item.step}
              </span>
              <div>
                <div style={{ fontSize: '0.77rem', fontWeight: 800, color: 'var(--ink-primary)' }}>{item.title}</div>
                <div style={{ fontSize: '0.71rem', color: 'var(--ink-secondary)', lineHeight: 1.35, marginTop: '2px' }}>{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Prominent Top Save Banner while editing so leaders NEVER wonder if a preset is live yet */}
      {isLeader && isEditing && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            padding: '10px 13px',
            borderRadius: '12px',
            background: 'rgba(235, 87, 56, 0.1)',
            border: '1.5px solid rgba(235, 87, 56, 0.42)',
          }}
        >
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-primary)', fontWeight: 700 }}>
            Editing draft ({draftRoles.length} role{draftRoles.length === 1 ? '' : 's'} · {draftTasks.length} checklist task{draftTasks.length === 1 ? '' : 's'}) — click Save to publish shifts to members.
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSavePlan}
            className="btn btn-primary interactive-press"
            style={{ padding: '7px 14px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 800, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}
          >
            <Check size={14} /> {saving ? 'Saving...' : 'Save & Publish Shifts'}
          </button>
        </div>
      )}

      {/* 1-Tap UK Presets (Leaders in Edit or Empty State) */}
      {isLeader && (isEditing || (roles.length === 0 && tasks.length === 0)) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
          <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>Start from template:</span>
          {CREW_EVENT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="btn btn-outline interactive-press"
              style={{ padding: '5px 10px', borderRadius: '99px', fontSize: '0.73rem', fontWeight: 700 }}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      {/* Roles / Shift Cards */}
      {roles.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Volunteer Shifts (Visible on Event Page)
          </div>
          {roles.map((role) => {
            const vols = Array.isArray(role.volunteers) ? role.volunteers : [];
            const cap = Math.max(1, Number(role.slots) || 1);
            const isFull = vols.length >= cap;
            const iSignedUp = Boolean(user?.id && vols.some((v) => v.userId === user.id));
            return (
              <div
                key={role.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: '13px',
                  background: iSignedUp ? 'rgba(16, 185, 129, 0.08)' : 'var(--surface-elevated)',
                  border: iSignedUp ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--hairline-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--ink-primary)' }}>{role.title}</span>
                      {role.shift && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.72rem', color: 'var(--ink-secondary)' }}>
                          <Clock size={11} /> {role.shift}
                        </span>
                      )}
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          padding: '1px 7px',
                          borderRadius: '99px',
                          background: isFull ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                          color: isFull ? '#10b981' : '#d97706',
                        }}
                      >
                        {vols.length}/{cap} spots
                      </span>
                    </div>
                    {role.brief && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '3px', lineHeight: 1.45 }}>
                        {role.brief}
                      </div>
                    )}
                    {vols.length > 0 && (
                      <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                        <Users size={11} /> Crew: {vols.map((v) => v.name).join(', ')}
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '2px 5px',
                          borderRadius: '8px',
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border-strong)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setDraftRoles((prev) =>
                              prev.map((r) => (r.id === role.id ? { ...r, slots: Math.max(1, (Number(r.slots) || 1) - 1) } : r))
                            )
                          }
                          aria-label="Decrease spots"
                          style={{ width: '22px', height: '22px', border: 'none', background: 'transparent', color: 'var(--ink-primary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Minus size={12} />
                        </button>
                        <span style={{ fontSize: '0.74rem', fontWeight: 800, minWidth: '20px', textAlign: 'center', color: 'var(--ink-primary)' }}>
                          {cap}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftRoles((prev) =>
                              prev.map((r) => (r.id === role.id ? { ...r, slots: Math.min(200, (Number(r.slots) || 1) + 1) } : r))
                            )
                          }
                          aria-label="Increase spots"
                          style={{ width: '22px', height: '22px', border: 'none', background: 'transparent', color: 'var(--ink-primary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftRoles((prev) => prev.filter((r) => r.id !== role.id))}
                        style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', padding: '4px' }}
                        title="Remove shift role"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyRoleId === role.id || (!iSignedUp && isFull)}
                      onClick={() => handleToggleShift(role.id)}
                      className={iSignedUp ? 'btn btn-outline interactive-press' : 'btn btn-primary interactive-press'}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '9px',
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        color: iSignedUp ? '#10b981' : '#FFFFFF',
                        borderColor: iSignedUp ? 'rgba(16, 185, 129, 0.45)' : undefined,
                        opacity: !iSignedUp && isFull ? 0.5 : 1,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {busyRoleId === role.id
                        ? '...'
                        : iSignedUp
                          ? '✓ Signed Up (Leave)'
                          : isFull
                            ? 'Filled'
                            : 'Sign Up for Shift'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Leader Inline Add Role Form */}
      {isLeader && isEditing && (
        <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px dashed var(--hairline-border-strong)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--ink-primary)' }}>+ Add Volunteer Shift Role</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
            <input
              type="text"
              value={newRoleTitle}
              onChange={(e) => setNewRoleTitle(e.target.value)}
              placeholder="Role (e.g. Road Marshal)"
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem' }}
            />
            <input
              type="text"
              value={newRoleShift}
              onChange={(e) => setNewRoleShift(e.target.value)}
              placeholder="Shift (e.g. 18:00–21:00)"
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem' }}
            />
            <input
              type="number"
              min={1}
              max={200}
              value={newRoleSlots}
              onChange={(e) => setNewRoleSlots(Math.max(1, Number(e.target.value) || 1))}
              aria-label="Spots needed"
              placeholder="Spots"
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem' }}
            />
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={newRoleBrief}
              onChange={(e) => setNewRoleBrief(e.target.value)}
              placeholder="Zone / kit briefing (optional)"
              style={{ flex: 1, minWidth: '180px', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem' }}
            />
            <button
              type="button"
              disabled={!newRoleTitle.trim()}
              onClick={() => {
                setDraftRoles((prev) => [
                  ...prev,
                  {
                    id: `role-${Date.now().toString(36)}`,
                    title: newRoleTitle.trim(),
                    shift: newRoleShift.trim(),
                    slots: Math.max(1, Number(newRoleSlots) || 1),
                    brief: newRoleBrief.trim(),
                    volunteers: [],
                  },
                ]);
                setNewRoleTitle('');
                setNewRoleShift('');
                setNewRoleBrief('');
              }}
              className="btn btn-outline interactive-press"
              style={{ padding: '8px 12px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <Plus size={13} /> Add Role
            </button>
          </div>
        </div>
      )}

      {/* Committee Task Checklist (Visible to Leaders & Signed-Up Crew) */}
      {(isLeader || userIsCrew) && (tasks.length > 0 || isEditing) && (
        <div style={{ borderTop: '1px solid var(--hairline-border)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--ink-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Private Committee Checklist ({doneTasks}/{tasks.length})
            </span>
            <span style={{ fontSize: '0.68rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
              Visible to leaders &amp; signed-up crew only
            </span>
          </div>

          {tasks.map((task) => (
            <div
              key={task.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                padding: '8px 10px',
                borderRadius: '10px',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border)',
              }}
            >
              <button
                type="button"
                disabled={isEditing || busyTaskId === task.id}
                onClick={() => handleToggleTask(task.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  textAlign: 'left',
                  cursor: isEditing ? 'default' : 'pointer',
                  flex: 1,
                  color: task.done ? 'var(--ink-muted)' : 'var(--ink-primary)',
                  textDecoration: task.done ? 'line-through' : 'none',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                }}
              >
                {task.done ? (
                  <CheckCircle2 size={16} color="#10b981" weight="fill" style={{ flexShrink: 0 }} />
                ) : (
                  <span style={{ width: '15px', height: '15px', borderRadius: '4px', border: '1.5px solid var(--ink-muted)', flexShrink: 0 }} />
                )}
                <span>{task.text}</span>
              </button>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                {task.owner && (
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '99px', background: 'var(--surface-card)', color: 'var(--ink-secondary)', border: '1px solid var(--hairline-border)' }}>
                    {task.owner}
                  </span>
                )}
                {isEditing && (
                  <button
                    type="button"
                    onClick={() => setDraftTasks((prev) => prev.filter((t) => t.id !== task.id))}
                    style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', padding: '2px' }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
          ))}

          {isLeader && isEditing && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="Add committee task (e.g. Collect hi-vis & torches)"
                style={{ flex: 2, minWidth: '180px', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem' }}
              />
              <input
                type="text"
                value={newTaskOwner}
                onChange={(e) => setNewTaskOwner(e.target.value)}
                placeholder="Owner (e.g. Dave)"
                style={{ flex: 1, minWidth: '110px', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem' }}
              />
              <button
                type="button"
                disabled={!newTaskText.trim()}
                onClick={() => {
                  setDraftTasks((prev) => [
                    ...prev,
                    { id: `task-${Date.now().toString(36)}`, text: newTaskText.trim(), owner: newTaskOwner.trim(), done: false },
                  ]);
                  setNewTaskText('');
                  setNewTaskOwner('');
                }}
                className="btn btn-outline interactive-press"
                style={{ padding: '8px 11px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={13} /> Add Task
              </button>
            </div>
          )}
        </div>
      )}

      {/* Save Crew Plan Bar */}
      {isLeader && isEditing && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--hairline-border)' }}>
          <button
            type="button"
            disabled={saving}
            onClick={handleSavePlan}
            className="btn btn-primary interactive-press"
            style={{ padding: '9px 16px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 800, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Check size={14} /> {saving ? 'Saving...' : 'Save Crew Plan'}
          </button>
        </div>
      )}

      {/* Leader Crew-Only Broadcast Bar */}
      {isLeader && !isEditing && filledSlots > 0 && (
        <div style={{ borderTop: '1px solid var(--hairline-border)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Megaphone size={13} color="var(--brand-accent)" /> Ping Crew Volunteers Only ({filledSlots} signed up)
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={crewPingText}
              onChange={(e) => setCrewPingText(e.target.value)}
              placeholder="e.g. All marshals report to HQ tent at 17:30 for radio check"
              style={{ flex: 1, minWidth: '200px', padding: '8px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.8rem' }}
            />
            <button
              type="button"
              disabled={sendingPing || crewPingText.trim().length < 4}
              onClick={handleSendCrewPing}
              className="btn btn-primary interactive-press"
              style={{ padding: '8px 13px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 800, color: '#FFFFFF' }}
            >
              {sendingPing ? 'Sending...' : 'Ping Crew'}
            </button>
          </div>
        </div>
      )}

      {isLeader && !isEditing && openSlots > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', color: '#d97706', fontWeight: 600 }}>
          <AlertTriangle size={13} /> {openSlots} crew shift spot{openSlots === 1 ? '' : 's'} still open — share this event link with your committee or members to fill them.
        </div>
      )}
    </div>
  );
}
