"use client";
import React from 'react';
import { CalendarBlank as Calendar, Clock, MapPin, Ticket, ArrowSquareOut as ExternalLink, Plus, ShieldCheck } from '@phosphor-icons/react';
import { useRouter } from 'next/navigation';
import { formatShareLocation } from '../lib/location';
import BaseModal from './ui/BaseModal';

export default function NetworkEventPreviewModal({
  event,
  sourceCommunity,
  onClose,
  onCoHost,
  isCoHosting,
}) {
  const router = useRouter();

  if (!event) return null;

  const dateFormatted = event.date
    ? new Date(event.date + 'T00:00:00').toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : 'Upcoming Event';

  const priceBadge =
    (event.ticketPrice || event.ticket_price) > 0
      ? `£${event.ticketPrice || event.ticket_price}`
      : 'Free Event';

  return (
    <BaseModal
      isOpen={Boolean(event)}
      onClose={onClose}
      size="md"
      closedby={isCoHosting ? 'none' : 'any'}
      preventClose={isCoHosting}
      eyebrow="Network Event Details"
      title={event.title}
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', width: '100%', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => window.open(`/events/${event.id}`, '_blank', 'noopener,noreferrer')}
            className="btn btn-outline interactive-press"
            style={{
              padding: '10px 14px',
              minHeight: '42px',
              fontSize: '0.82rem',
              borderRadius: '10px',
              borderColor: 'var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <ExternalLink size={14} /> View Public Page
          </button>

          <div style={{ display: 'flex', gap: '8px', marginLeft: 'auto' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={isCoHosting}
              className="btn btn-outline interactive-press"
              style={{
                padding: '10px 16px',
                minHeight: '42px',
                fontSize: '0.84rem',
                borderRadius: '10px',
                borderColor: 'var(--hairline-border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onCoHost(event)}
              disabled={isCoHosting}
              className="btn btn-primary interactive-press"
              style={{
                padding: '10px 18px',
                minHeight: '42px',
                fontSize: '0.84rem',
                borderRadius: '10px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Plus size={15} />
              {isCoHosting ? 'Adding to Calendar...' : 'Promote to My Community'}
            </button>
          </div>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Cover Image if available */}
        {event.image && (
          <div
            style={{
              width: '100%',
              height: '180px',
              borderRadius: '16px',
              overflow: 'hidden',
              position: 'relative',
              background: 'var(--surface-elevated)',
            }}
          >
            <img src={event.image} alt={event.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        )}

        {/* Source Community Pill */}
        {sourceCommunity && (
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 12px',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border)',
                borderRadius: '12px',
                fontSize: '0.82rem',
                color: 'var(--ink-secondary)',
              }}
            >
              <span style={{ color: 'var(--ink-muted)' }}>Organised by:</span>
              <span style={{ fontWeight: 700, color: 'var(--brand-accent)' }}>{sourceCommunity.name}</span>
              <button
                type="button"
                onClick={() => router.push(`/community/${sourceCommunity.id}`)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--brand-accent)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: 0,
                  marginLeft: '2px',
                }}
                title="View host community page"
                aria-label="View host community page"
              >
                <ExternalLink size={12} />
              </button>
            </div>
          </div>
        )}

        {/* Quick Info Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '10px',
          }}
        >
          <div
            style={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              borderRadius: '12px',
              padding: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <Calendar size={18} color="var(--brand-accent)" />
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>Date</div>
              <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--ink-primary)' }}>{dateFormatted}</div>
            </div>
          </div>

          {event.time && (
            <div
              style={{
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border)',
                borderRadius: '12px',
                padding: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <Clock size={18} color="var(--brand-secondary)" />
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>Time</div>
                <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--ink-primary)' }}>{event.time}</div>
              </div>
            </div>
          )}

          {event.location && (
            <div
              style={{
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border)',
                borderRadius: '12px',
                padding: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <MapPin size={18} color="var(--amber-500)" />
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>Location</div>
                <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--ink-primary)' }}>
                  {formatShareLocation(event.location)}
                </div>
              </div>
            </div>
          )}

          <div
            style={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              borderRadius: '12px',
              padding: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <Ticket size={18} color="var(--brand-accent)" />
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>Admission</div>
              <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--ink-primary)' }}>{priceBadge}</div>
            </div>
          </div>
        </div>

        {/* Description */}
        <div>
          <div
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: 'var(--ink-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              marginBottom: '8px',
            }}
          >
            Event Description
          </div>
          <div
            style={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              borderRadius: '14px',
              padding: '14px 16px',
              fontSize: '0.88rem',
              lineHeight: 1.6,
              color: 'var(--ink-secondary)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {event.description || 'No detailed description provided by the host community.'}
          </div>
        </div>

        {/* Co-hosting Benefit Callout */}
        <div
          style={{
            background: 'var(--brand-accent-soft)',
            border: '1px dashed rgba(235, 87, 56, 0.35)',
            borderRadius: '14px',
            padding: '12px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <ShieldCheck size={20} color="var(--brand-accent)" style={{ flexShrink: 0 }} />
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
            <strong style={{ color: 'var(--ink-primary)' }}>How Co-Hosting Works:</strong> Adding this event automatically syncs it to your community calendar so your members can see and attend.
          </div>
        </div>
      </div>
    </BaseModal>
  );
}
