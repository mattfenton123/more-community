"use client";
import React, { useState, useEffect, useId } from 'react';
import { X, PaperPlaneRight as Send, Copy, Check, MapPin, Clock, ChatCircle as MessageCircle, Sparkle as Sparkles } from '@phosphor-icons/react';
import { supabase } from '../lib/supabaseClient';
import { cleanLocationName } from '../lib/location';
import BaseModal from './ui/BaseModal';

const PLAN_CHANGE_PRESETS = [
  {
    id: 'venue_change',
    emoji: '📍',
    label: 'Venue / Room Change',
    hint: 'Moved to a different pub, hall, room, or café',
    template: 'Quick venue switch for today — we’ve moved to the new spot below. Same friendly crowd!',
    showLocation: true,
    showTime: false,
  },
  {
    id: 'time_shift',
    emoji: '⏰',
    label: 'Time Shift',
    hint: 'Starting 15 mins later or adjusting schedule',
    template: 'Quick heads-up — we’re shifting our start time slightly today. Updated time below!',
    showLocation: false,
    showTime: true,
  },
  {
    id: 'weather_backup',
    emoji: '🌧️',
    label: 'Weather Backup',
    hint: 'Outdoor rain/wind pivot to indoor spot or café',
    template: 'Weather backup plan is on! Skipping the wet stretch and meeting straight at our indoor backup spot.',
    showLocation: true,
    showTime: true,
  },
  {
    id: 'meeting_spot',
    emoji: '🧭',
    label: 'Meeting Spot / Access',
    hint: 'Which table, side entrance, or parking tip',
    template: 'We’re set up and ready for you! Look out for us at the spot noted below — come straight over.',
    showLocation: false,
    showTime: false,
  },
  {
    id: 'important_note',
    emoji: '⚠️',
    label: 'Important Update',
    hint: 'What to bring, road closure, or urgent host note',
    template: 'Quick note before you head out:',
    showLocation: false,
    showTime: false,
  },
];

export default function LivePlanChangeModal({
  isOpen,
  onClose,
  event,
  attendeeCount = 0,
  onSuccess,
  toast,
}) {
  const titleId = useId();
  const msgId = useId();
  const locId = useId();
  const timeId = useId();
  const syncId = useId();

  const [updateType, setUpdateType] = useState('meeting_spot');
  const [message, setMessage] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newTime, setNewTime] = useState('');
  const [syncEventPage, setSyncEventPage] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState(null);
  const [copiedWa, setCopiedWa] = useState(false);

  const activePreset = PLAN_CHANGE_PRESETS.find((p) => p.id === updateType) || PLAN_CHANGE_PRESETS[0];

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setResult(null);
    setCopiedWa(false);
    setNewLocation(cleanLocationName(event?.location) || '');
    setNewTime(event?.time || '');
    if (!message) {
      const defaultPreset = PLAN_CHANGE_PRESETS.find((p) => p.id === 'meeting_spot');
      setMessage(defaultPreset?.template || '');
    }
  }, [isOpen, event?.id]);

  const handleSelectPreset = (preset) => {
    setUpdateType(preset.id);
    setMessage(preset.template);
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!event?.id || isSending) return;
    if (!message.trim()) {
      setErrorMsg('Please write a short update for your attendees.');
      return;
    }

    setIsSending(true);
    setErrorMsg('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/events/live-update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          eventId: event.id,
          updateType,
          message: message.trim(),
          newLocation: activePreset.showLocation ? newLocation.trim() : '',
          newTime: activePreset.showTime ? newTime.trim() : '',
          syncEventPage: Boolean(syncEventPage && (activePreset.showLocation || activePreset.showTime)),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not send live update.');
        return;
      }
      setResult(data);
      toast?.success(
        'Live update sent! 📣',
        `Pinned on event page · ${data.notifiedCount} in-app & ${data.emailedCount} emailed.`
      );
      onSuccess?.(data);
    } catch (err) {
      setErrorMsg(err?.message || 'Network error while sending update.');
    } finally {
      setIsSending(false);
    }
  };

  const handleCopyWhatsApp = async () => {
    if (!result?.whatsappText) return;
    try {
      await navigator.clipboard.writeText(result.whatsappText);
      setCopiedWa(true);
      toast?.success('WhatsApp update copied!', 'Paste it straight into your group chat.');
      setTimeout(() => setCopiedWa(false), 2600);
    } catch {
      toast?.info('Select & copy the text above');
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      variant="custom"
      closedby={isSending ? 'none' : 'any'}
      preventClose={isSending}
      ariaLabelledBy={titleId}
    >
      <div
        className="more-modal-card"
        style={{
          maxHeight: '92dvh',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          padding: '20px 22px max(22px, env(safe-area-inset-bottom)) 22px',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#f59e0b', marginBottom: '3px' }}>
              Universal Host Broadcast
            </div>
            <h1 id={titleId} style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--ink-primary)', lineHeight: 1.25 }}>
              Quick Plan Change &amp; Live Update
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
              Pins to the event page, alerts {attendeeCount} attendee{attendeeCount === 1 ? '' : 's'} (in-app + email), and preps your WhatsApp copy.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            disabled={isSending}
            aria-label="Close live update dialog"
            className="more-modal-close"
          >
            <X size={20} />
          </button>
        </div>

        {result ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }} role="status" aria-live="polite">
            <div
              style={{
                padding: '14px 16px',
                borderRadius: '14px',
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                color: '#10b981',
                fontSize: '0.88rem',
                fontWeight: 700,
              }}
            >
              ✓ Sent! Pinned live on the event page · {result.notifiedCount} notified in-app · {result.emailedCount} emailed.
            </div>

            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-muted)', marginBottom: '6px' }}>
                Ready-to-paste WhatsApp message
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  fontFamily: 'inherit',
                  fontSize: '0.84rem',
                  lineHeight: 1.5,
                  color: 'var(--ink-primary)',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {result.whatsappText}
              </pre>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleCopyWhatsApp}
                className="btn btn-primary interactive-press"
                style={{ flex: 1, minHeight: '46px', borderRadius: '12px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                {copiedWa ? <Check size={16} /> : <Copy size={16} />}
                {copiedWa ? 'Copied for WhatsApp!' : 'Copy WhatsApp Update'}
              </button>
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(result.whatsappText || '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{
                  flex: 1,
                  minHeight: '46px',
                  borderRadius: '12px',
                  background: '#16a34a',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '0.86rem',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <MessageCircle size={16} /> Open WhatsApp
              </a>
            </div>

            <button
              type="button"
              onClick={() => onClose?.()}
              className="btn btn-outline"
              style={{ width: '100%', minHeight: '44px', borderRadius: '12px', fontWeight: 700 }}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Universal scenario radio selector */}
            <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
              <legend style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--ink-secondary)', marginBottom: '8px' }}>
                What changed? (Works for indoor &amp; outdoor groups)
              </legend>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
                {PLAN_CHANGE_PRESETS.map((preset) => {
                  const selected = updateType === preset.id;
                  return (
                    <label
                      key={preset.id}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        padding: '10px 11px',
                        borderRadius: '12px',
                        border: selected ? '1.5px solid #f59e0b' : '1px solid var(--hairline-border)',
                        background: selected ? 'rgba(245, 158, 11, 0.12)' : 'var(--surface-elevated)',
                        cursor: 'pointer',
                        minHeight: '48px',
                      }}
                    >
                      <input
                        type="radio"
                        name="planChangeType"
                        value={preset.id}
                        checked={selected}
                        onChange={() => handleSelectPreset(preset)}
                        style={{ marginTop: '3px', accentColor: '#f59e0b' }}
                      />
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                          {preset.emoji} {preset.label}
                        </span>
                        <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--ink-muted)', lineHeight: 1.3, marginTop: '2px' }}>
                          {preset.hint}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* Optional updated location / time fields */}
            {(activePreset.showLocation || activePreset.showTime) && (
              <div style={{ display: 'grid', gridTemplateColumns: activePreset.showLocation && activePreset.showTime ? '1.4fr 1fr' : '1fr', gap: '10px' }}>
                {activePreset.showLocation && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label htmlFor={locId} style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <MapPin size={13} color="#f59e0b" /> New Venue / Room / Spot
                    </label>
                    <input
                      id={locId}
                      name="newLocation"
                      type="text"
                      value={newLocation}
                      onChange={(e) => setNewLocation(e.target.value)}
                      placeholder="e.g. Upstairs room at The Royal Wells"
                      style={{
                        width: '100%',
                        minHeight: '46px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--hairline-border-strong)',
                        background: 'var(--surface-elevated)',
                        color: 'var(--ink-primary)',
                        fontSize: 'max(1rem, 0.9rem)',
                      }}
                    />
                  </div>
                )}

                {activePreset.showTime && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label htmlFor={timeId} style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <Clock size={13} color="#f59e0b" /> Updated Time
                    </label>
                    <input
                      id={timeId}
                      name="newTime"
                      type="text"
                      value={newTime}
                      onChange={(e) => setNewTime(e.target.value)}
                      placeholder="e.g. 09:30"
                      style={{
                        width: '100%',
                        minHeight: '46px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--hairline-border-strong)',
                        background: 'var(--surface-elevated)',
                        color: 'var(--ink-primary)',
                        fontSize: 'max(1rem, 0.9rem)',
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {(activePreset.showLocation || activePreset.showTime) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  id={syncId}
                  name="syncEventPage"
                  type="checkbox"
                  checked={syncEventPage}
                  onChange={(e) => setSyncEventPage(e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: '#10b981' }}
                />
                <label htmlFor={syncId} style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', cursor: 'pointer' }}>
                  Also update the live event page &amp; AI listings with this new spot/time
                </label>
              </div>
            )}

            {/* Message textarea */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label htmlFor={msgId} style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                Message to attendees <span aria-hidden="true">*</span>
              </label>
              <textarea
                id={msgId}
                name="message"
                rows={3}
                required
                maxLength={600}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Write a quick, friendly update for everyone coming..."
                style={{
                  width: '100%',
                  padding: '11px 13px',
                  borderRadius: '12px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                  fontSize: 'max(1rem, 0.92rem)',
                  lineHeight: 1.45,
                  resize: 'vertical',
                }}
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: '#ef4444',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                }}
              >
                {errorMsg}
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => onClose?.()}
                className="btn btn-outline"
                style={{ minHeight: '46px', padding: '0 16px', borderRadius: '12px', fontWeight: 700 }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSending}
                className="btn btn-primary interactive-press"
                style={{
                  minHeight: '46px',
                  padding: '0 18px',
                  borderRadius: '12px',
                  fontWeight: 800,
                  background: 'linear-gradient(135deg, #f59e0b, #ea580c)',
                  border: 'none',
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                }}
              >
                <Send size={15} /> {isSending ? 'Sending update...' : 'Send Live Update'}
              </button>
            </div>
          </form>
        )}
      </div>
    </BaseModal>
  );
}
