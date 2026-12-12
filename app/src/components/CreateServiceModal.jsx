"use client";
import React, { useState } from 'react';
import { Briefcase, Storefront as Store, Coffee, PaintBrush as Paintbrush, Barbell as Dumbbell, Shield } from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';
import BaseModal from './ui/BaseModal';

const CATEGORIES = [
  { id: 'Freelance', icon: Paintbrush, label: 'Freelance & Creative' },
  { id: 'F&B', icon: Coffee, label: 'Food & Beverage' },
  { id: 'Health', icon: Dumbbell, label: 'Health & Wellness' },
  { id: 'Venue', icon: Store, label: 'Venue or Space' },
  { id: 'Professional', icon: Briefcase, label: 'Professional Services' },
];

export default function CreateServiceModal({ isOpen, onClose, communityId }) {
  const { pitchService, user, notifyCommunityLeaders } = useAppContext();
  const { toast } = useToast();

  const [category, setCategory] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [perk, setPerk] = useState('');
  const [isPremium, setIsPremium] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const isDirty = Boolean(category || title.trim() || description.trim() || perk.trim());

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!category || !title || !description) {
      toast.error('Missing fields', 'Please fill out all required fields.');
      return;
    }

    setIsSubmitting(true);

    setTimeout(() => {
      pitchService({
        communityId,
        userId: user?.id,
        category,
        title,
        description,
        perk,
        isPremium,
      });

      if (notifyCommunityLeaders) {
        notifyCommunityLeaders(
          communityId,
          '🛍️ New Service Pitch',
          `${user?.name || 'A member'} has pitched a new service: ${title}`,
          `/dashboard?tab=overview&community=${communityId}`
        );
      }

      setIsSubmitting(false);
      toast.success('Pitch Submitted!', 'The community leader will review your service shortly.');
      onClose();

      setCategory('');
      setTitle('');
      setDescription('');
      setPerk('');
      setIsPremium(false);
    }, 800);
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      closedby={isDirty || isSubmitting ? 'none' : 'any'}
      dirtyGuard={isDirty && !isSubmitting}
      preventClose={isSubmitting}
      title="Pitch Your Service"
      subtitle="Are you a local freelancer or business? Offer a service or exclusive perk to this community."
      icon={<Briefcase size={18} />}
      footer={
        <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="btn btn-outline interactive-press"
            style={{
              padding: '12px 16px',
              minHeight: '44px',
              borderRadius: '12px',
              borderColor: 'var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="create-service-form"
            disabled={isSubmitting}
            className="btn btn-primary interactive-press"
            style={{
              flex: 1,
              padding: '12px 18px',
              minHeight: '44px',
              borderRadius: '12px',
              fontSize: '0.96rem',
              fontWeight: 700,
              opacity: isSubmitting ? 0.7 : 1,
            }}
          >
            {isSubmitting ? 'Processing...' : 'Submit Pitch to Leader'}
          </button>
        </div>
      }
    >
      <form id="create-service-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div>
          <label style={{ display: 'block', color: 'var(--ink-secondary)', fontSize: '0.86rem', fontWeight: 600, marginBottom: '8px' }}>
            Category *
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isSelected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className="interactive-press"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '9px 14px',
                    borderRadius: '99px',
                    background: isSelected ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                    border: `1px solid ${isSelected ? 'var(--brand-accent)' : 'var(--hairline-border-strong)'}`,
                    color: isSelected ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                    cursor: 'pointer',
                    fontSize: '0.84rem',
                    fontWeight: isSelected ? 700 : 500,
                  }}
                >
                  <Icon size={14} /> {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="service-title-input" style={{ display: 'block', color: 'var(--ink-secondary)', fontSize: '0.86rem', fontWeight: 600, marginBottom: '6px' }}>
            Business / Service Name *
          </label>
          <input
            id="service-title-input"
            type="text"
            required
            placeholder="e.g. Sarah's Graphic Design"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{
              width: '100%',
              padding: '13px 14px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '12px',
              color: 'var(--ink-primary)',
              fontSize: '0.95rem',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div>
          <label htmlFor="service-desc-input" style={{ display: 'block', color: 'var(--ink-secondary)', fontSize: '0.86rem', fontWeight: 600, marginBottom: '6px' }}>
            The Pitch *
          </label>
          <textarea
            id="service-desc-input"
            required
            placeholder="What do you do, and why should the community hire you?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{
              width: '100%',
              padding: '13px 14px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '12px',
              color: 'var(--ink-primary)',
              fontSize: '0.95rem',
              boxSizing: 'border-box',
              minHeight: '96px',
              resize: 'vertical',
              fontFamily: 'inherit',
            }}
          />
        </div>

        <div>
          <label htmlFor="service-perk-input" style={{ display: 'block', color: 'var(--ink-secondary)', fontSize: '0.86rem', fontWeight: 600, marginBottom: '6px' }}>
            Exclusive Community Perk (Optional)
          </label>
          <input
            id="service-perk-input"
            type="text"
            placeholder="e.g. 15% off your first project with me"
            value={perk}
            onChange={(e) => setPerk(e.target.value)}
            style={{
              width: '100%',
              padding: '13px 14px',
              background: 'rgba(217, 155, 61, 0.08)',
              border: '1px solid rgba(217, 155, 61, 0.35)',
              borderRadius: '12px',
              color: 'var(--ink-primary)',
              fontSize: '0.95rem',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div
          style={{
            padding: '14px 16px',
            background: isPremium ? 'rgba(217, 155, 61, 0.1)' : 'var(--surface-elevated)',
            borderRadius: '14px',
            border: isPremium ? '1.5px solid rgba(217, 155, 61, 0.45)' : '1px solid var(--hairline-border)',
            transition: 'all 0.2s ease',
          }}
        >
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isPremium}
              onChange={(e) => setIsPremium(e.target.checked)}
              style={{ marginTop: '3px', width: '18px', height: '18px', accentColor: '#f59e0b' }}
            />
            <div style={{ flex: 1 }}>
              <div style={{ color: 'var(--ink-primary)', fontWeight: 700, fontSize: '0.94rem', marginBottom: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                <span>Sponsor &amp; Featured Placement</span>
                <span style={{ fontSize: '0.74rem', background: '#f59e0b', color: '#121212', padding: '2px 8px', borderRadius: '6px', fontWeight: 800 }}>£15.00/mo</span>
              </div>
              <div style={{ color: 'var(--ink-secondary)', fontSize: '0.82rem', lineHeight: 1.4, marginBottom: '8px' }}>
                Pin your service to the top of the community directory with a gold Featured badge to attract local clients.
              </div>

              <div
                style={{
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  borderRadius: '10px',
                  padding: '8px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  flexWrap: 'wrap',
                  fontSize: '0.78rem',
                  color: 'var(--ink-secondary)',
                }}
              >
                <span>
                  <strong style={{ color: 'var(--brand-secondary)' }}>£12.00/mo (80%)</strong> to Club Leader Fund
                </span>
                <span>
                  <strong style={{ color: 'var(--ink-muted)' }}>£3.00/mo (20%)</strong> platform
                </span>
              </div>
            </div>
          </label>

          {isPremium && (
            <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--hairline-border)', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--ink-muted)', fontSize: '0.78rem' }}>
              <Shield size={14} color="var(--brand-secondary)" />
              <span>Zero hassle: Billing only starts after the community leader accepts your pitch. Cancel anytime.</span>
            </div>
          )}
        </div>

        <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', textAlign: 'center', lineHeight: 1.4 }}>
          Leaders review pitches in their dashboard inbox. Direct marketing DMs are disabled to protect leader focus.
        </div>
      </form>
    </BaseModal>
  );
}
