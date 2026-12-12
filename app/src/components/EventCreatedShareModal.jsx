"use client";
import React, { useState } from 'react';
import { Check, Copy, ChatCircle as MessageCircle, CalendarBlank as Calendar, MapPin, Ticket } from '@phosphor-icons/react';
import { useRouter as useNavigate } from 'next/navigation';
import { useToast } from './Toast';
import { cleanLocationName } from '../lib/location';
import { getEventPath, getEventUrl, SITE_ORIGIN } from '../lib/eventLinks';
import { parseExperienceMeta } from '../lib/experiencePricing';
import BaseModal from './ui/BaseModal';

export default function EventCreatedShareModal({ event, experience, allEvents, onClose }) {
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  if (!event) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : SITE_ORIGIN;
  const bookingUrl = getEventUrl(event, { allEvents, origin });
  const expMeta = parseExperienceMeta(event?.description);
  const isAffiliate = expMeta?.bookingModel === 'affiliate_host_pass';
  const providerName = expMeta?.provider || experience?.provider || 'Viator';
  const minGroup = expMeta?.minGroupSize || 6;
  const supplierEst = expMeta?.supplierEstimate || experience?.basePrice || 35;

  const shareText = isAffiliate
    ? `Group trip proposed for ${event.title}! 🌟\nDate: ${event.date} at ${event.time}\nMore Group Host Pass: £${event.ticketPrice} (refundable if under ${minGroup} join)\nYour own ${providerName} ticket (~£${supplierEst}) is booked directly once min ${minGroup} confirm.\n\nJoin & reserve spot: ${bookingUrl}`
    : `Tickets & RSVPs are now live for ${event.title} on More Community! 🎟️\nDate: ${event.date} at ${event.time}\nSpots: ${event.maxCapacity || 15} available\n\nRSVP & see details here: ${bookingUrl}`;
  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;

  const handleCopy = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(bookingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success('Link Copied!', 'Shareable booking link copied to clipboard.');
    }
  };

  return (
    <BaseModal
      isOpen={Boolean(event)}
      onClose={onClose}
      size="sm"
      closedby="any"
      title={isAffiliate ? 'Group Trip Pitch is Live!' : 'Trip Booking Link is Live!'}
      subtitle={
        isAffiliate
          ? `Members claim a £${event.ticketPrice} More Host Pass first (min ${minGroup} people), then book their own ~£${supplierEst} ticket on ${providerName} via your tracked link once confirmed.`
          : 'Your community event has been published. Share the direct booking link with your members so they can grab tickets via Stripe.'
      }
      icon={<Ticket size={20} />}
      footer={
        <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-outline interactive-press"
            style={{
              padding: '11px 16px',
              minHeight: '44px',
              borderRadius: '11px',
              fontSize: '0.86rem',
              borderColor: 'var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate.push(getEventPath(event, allEvents));
            }}
            className="btn btn-primary interactive-press"
            style={{ flex: 1, padding: '11px 16px', minHeight: '44px', borderRadius: '11px', fontSize: '0.88rem', fontWeight: 700 }}
          >
            View Event Page
          </button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* Event Preview Card */}
        <div
          style={{
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border)',
            borderRadius: '16px',
            padding: '14px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--ink-primary)', marginBottom: '8px' }}>
            {event.title}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Calendar size={13} color="var(--brand-accent)" />
              <span>
                {event.date} at {event.time}
              </span>
            </div>
            {event.location && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <MapPin size={13} color="var(--brand-accent)" />
                <span>{cleanLocationName(event.location) || event.location}</span>
              </div>
            )}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '6px',
                paddingTop: '8px',
                borderTop: '1px solid var(--hairline-border)',
              }}
            >
              <span style={{ color: 'var(--ink-muted)' }}>{isAffiliate ? 'More Group Host Pass:' : 'Member Ticket:'}</span>
              <span style={{ color: 'var(--brand-accent)', fontWeight: 800, fontSize: '0.96rem' }}>£{event.ticketPrice}</span>
            </div>
            {isAffiliate && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                <span style={{ color: 'var(--ink-muted)' }}>Own {providerName} Ticket (Step 2):</span>
                <span style={{ color: 'var(--ink-primary)', fontWeight: 600, fontSize: '0.88rem' }}>
                  ~£{supplierEst} once {minGroup}+ join
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Sharing Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="interactive-press"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              background: '#16a34a',
              color: '#ffffff',
              padding: '13px',
              minHeight: '44px',
              borderRadius: '12px',
              fontWeight: 700,
              fontSize: '0.92rem',
              textDecoration: 'none',
            }}
          >
            <MessageCircle size={18} /> Share to WhatsApp Group
          </a>

          <button
            type="button"
            onClick={handleCopy}
            className="btn btn-outline interactive-press"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '12px',
              minHeight: '44px',
              borderRadius: '12px',
              fontSize: '0.88rem',
              borderColor: 'var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Booking Link Copied!' : 'Copy Direct Booking Link'}
          </button>
        </div>
      </div>
    </BaseModal>
  );
}
