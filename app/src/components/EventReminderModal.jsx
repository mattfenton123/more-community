"use client";
import React, { useState } from 'react';
import { Bell, CalendarBlank as Calendar, Clock, MapPin, Warning as AlertTriangle } from '@phosphor-icons/react';
import { formatShareLocation } from '../lib/location';
import { getEventCommGuards } from '../lib/calendar';
import BaseModal from './ui/BaseModal';

export default function EventReminderModal({
  event,
  eventRsvps = {},
  onClose,
  sendEventReminder,
  toast,
}) {
  const [customMessage, setCustomMessage] = useState(() => {
    if (!event) return '';
    const dateFormatted = event.date
      ? new Date(event.date + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
      : 'soon';
    return `Looking forward to seeing you at ${event.title} on ${dateFormatted}${event.time ? ' at ' + event.time : ''}! Please reach out in the group if you have any questions.`;
  });
  const [isSending, setIsSending] = useState(false);

  if (!event) return null;

  const commGuards = getEventCommGuards(event);
  const confirmedAttendees = (eventRsvps[event.id] || []).filter((r) => r.status === 'going' || !r.status);

  const handleSend = async () => {
    if (!commGuards.canSendReminder) {
      toast?.info?.('Reminder unavailable', commGuards.sendReminderReason || 'This event is no longer active.');
      return;
    }
    try {
      setIsSending(true);
      const res = await sendEventReminder(event.id, customMessage);
      const count = Number(res?.count || 0);
      if (typeof toast?.success === 'function') {
        toast.success(
          'Reminder Sent! ⏰',
          count > 0
            ? `Delivered to ${count} confirmed attendee${count === 1 ? '' : 's'}.`
            : 'No registered attendees to notify yet.'
        );
      }
      onClose();
    } catch (err) {
      console.error('Failed to send reminder:', err);
      if (typeof toast?.error === 'function') {
        toast.error('Failed to Send Reminder', err.message || 'Please try again later.');
      }
    } finally {
      setIsSending(false);
    }
  };

  const quickPresets = [
    {
      label: '⏰ See you tomorrow',
      text: `Looking forward to seeing you at ${event.title} on ${event.date || 'soon'}${event.time ? ' at ' + event.time : ''}! Please arrive a few minutes early.`,
    },
    {
      label: '🌦️ Weather / kit',
      text: `Quick kit check for ${event.title}: dress for the weather, bring water, and comfy footwear. See you at ${formatShareLocation(event.location, 'the meeting point')}!`,
    },
    {
      label: '🅿️ Parking & arrival',
      text: `Arrival note for ${event.title}: Meeting point is ${formatShareLocation(event.location, 'the venue')}. Allow a few extra minutes for parking and look out for the group!`,
    },
    {
      label: '🔄 RSVP check',
      text: `Can't make it to ${event.title}? Please update your RSVP in the app so waitlisted members can take your spot. Thank you!`,
    },
  ];

  return (
    <BaseModal
      isOpen={Boolean(event)}
      onClose={onClose}
      size="md"
      closedby={isSending ? 'none' : 'any'}
      preventClose={isSending}
      title="Send Event Reminder"
      subtitle="Broadcast via in-app notification & push alert"
      icon={<Bell size={20} />}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSending}
            className="btn btn-outline interactive-press"
            style={{
              padding: '10px 18px',
              minHeight: '44px',
              fontSize: '0.88rem',
              borderRadius: '12px',
              borderColor: 'var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={isSending || !customMessage.trim() || !commGuards.canSendReminder}
            className="btn btn-primary interactive-press"
            style={{
              padding: '10px 20px',
              minHeight: '44px',
              fontSize: '0.88rem',
              borderRadius: '12px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              opacity: !commGuards.canSendReminder ? 0.45 : 1,
              cursor: !commGuards.canSendReminder ? 'not-allowed' : 'pointer',
            }}
          >
            <Bell size={15} />
            {isSending ? 'Sending Broadcast...' : 'Send Reminder'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Event card pill */}
        <div
          style={{
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border)',
            borderRadius: '14px',
            padding: '14px 16px',
          }}
        >
          <div style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.96rem', marginBottom: '6px' }}>
            {event.title}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Calendar size={12} color="var(--brand-accent)" /> {event.date}
            </span>
            {event.time && (
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={12} /> {event.time}
              </span>
            )}
            {event.location && (
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <MapPin size={12} /> {formatShareLocation(event.location)}
              </span>
            )}
          </div>
          <div
            style={{
              marginTop: '10px',
              paddingTop: '10px',
              borderTop: '1px solid var(--hairline-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>Recipients:</span>
            <span
              style={{
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--brand-accent)',
                background: 'var(--brand-accent-soft)',
                padding: '3px 10px',
                borderRadius: '99px',
              }}
            >
              {confirmedAttendees.length} confirmed attendee{confirmedAttendees.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {!commGuards.canSendReminder && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'rgba(220, 38, 38, 0.12)',
              border: '1px solid rgba(220, 38, 38, 0.35)',
              color: 'var(--red-400)',
              fontSize: '0.8rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <AlertTriangle size={15} style={{ flexShrink: 0 }} />
            <span>{commGuards.sendReminderReason || 'Reminders are closed for this event.'}</span>
          </div>
        )}

        {commGuards.sendReminderEarlyWarning && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'rgba(217, 155, 61, 0.14)',
              border: '1px solid rgba(217, 155, 61, 0.35)',
              color: 'var(--amber-500)',
              fontSize: '0.8rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              lineHeight: 1.4,
            }}
          >
            <AlertTriangle size={15} style={{ flexShrink: 0 }} />
            <span>{commGuards.sendReminderEarlyWarning}</span>
          </div>
        )}

        {/* Quick 1-Tap Preset Buttons */}
        <div>
          <div
            style={{
              fontSize: '0.72rem',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--ink-muted)',
              fontWeight: 700,
              marginBottom: '8px',
            }}
          >
            1-Tap Reminder Presets
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {quickPresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setCustomMessage(preset.text)}
                className="interactive-press"
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  padding: '6px 10px',
                  borderRadius: '99px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  cursor: 'pointer',
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Message Input */}
        <div>
          <label
            htmlFor="event-reminder-textarea"
            style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)', marginBottom: '6px' }}
          >
            Reminder Message
          </label>
          <textarea
            id="event-reminder-textarea"
            value={customMessage}
            onChange={(e) => setCustomMessage(e.target.value)}
            rows={4}
            placeholder="Enter a custom reminder message for attendees..."
            style={{
              width: '100%',
              boxSizing: 'border-box',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '12px',
              color: 'var(--ink-primary)',
              padding: '12px',
              fontSize: '0.9rem',
              resize: 'vertical',
              fontFamily: 'inherit',
            }}
          />
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '6px',
              fontSize: '0.75rem',
              color: 'var(--ink-muted)',
            }}
          >
            <span>Delivered to confirmed attendees</span>
            <span>{customMessage.length} chars</span>
          </div>
        </div>
      </div>
    </BaseModal>
  );
}
