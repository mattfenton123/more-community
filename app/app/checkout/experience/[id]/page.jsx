"use client";
import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CalendarBlank as Calendar, Compass } from '@phosphor-icons/react';
import AppHeader from '../../../../src/components/AppHeader';

export default function ExperienceCheckout() {
  const router = useRouter();

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--surface-canvas)', color: 'var(--ink-primary)', paddingBottom: '80px' }}>
      <AppHeader title="Experiences" showBack={true} />
      <div style={{ maxWidth: '520px', margin: '48px auto', padding: '0 20px', textAlign: 'center' }}>
        <div
          style={{
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border)',
            borderRadius: '22px',
            padding: '36px 24px',
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'var(--brand-accent-soft)',
              color: 'var(--brand-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 18px',
            }}
          >
            <Compass size={26} />
          </div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.45rem', fontWeight: 800, margin: '0 0 10px' }}>
            Guided Experiences Coming Soon
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.92rem', lineHeight: 1.6, margin: '0 0 24px' }}>
            Direct booking for multi-day retreats and guided supplier experiences is currently being prepared. In the meantime, browse live local community events and walks happening near you.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => router.push('/events')}
              className="btn btn-primary interactive-press"
              style={{ padding: '12px 20px', borderRadius: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <Calendar size={16} /> Browse Local Events
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              className="btn btn-secondary interactive-press"
              style={{ padding: '12px 18px', borderRadius: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <ArrowLeft size={16} /> Go Back
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
