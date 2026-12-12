"use client";
import React, { useState } from 'react';
import { Sparkle as Sparkles, CheckSquare as Vote, ChatCircle as MessageCircle, Copy, Check } from '@phosphor-icons/react';
import { useToast } from './Toast';
import { isAffiliateExperience } from '../lib/experiencePricing';
import BaseModal from './ui/BaseModal';

export default function PitchExperienceModal({ experience, communities, user, onClose, onPitch }) {
  const ledCommunities = communities?.filter(c => user?.ledCommunities?.includes(c.id)) || [];
  const [selectedCommunityId, setSelectedCommunityId] = useState(ledCommunities[0]?.id || '');
  
  // Calculate upcoming Saturdays as sensible defaults
  const getUpcomingSaturday = (weeksAhead = 1) => {
    const d = new Date();
    d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7) + (weeksAhead - 1) * 7);
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  };

  const [dateOption1, setDateOption1] = useState(`${getUpcomingSaturday(2)} @ 2:00 PM`);
  const [dateOption2, setDateOption2] = useState(`${getUpcomingSaturday(3)} @ 2:00 PM`);
  const [dateOption3, setDateOption3] = useState(`Keen, but need a different date`);
  const [pollQuestion, setPollQuestion] = useState(`Who's up for ${experience.title}? Vote on your preferred date:`);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdSuccess, setCreatedSuccess] = useState(false);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const handleCreatePoll = async (e) => {
    e.preventDefault();
    if (!selectedCommunityId) {
      toast.error('Select a community', 'Please select a community to post the poll.');
      return;
    }

    setIsSubmitting(true);
    try {
      const options = [dateOption1, dateOption2, dateOption3].filter(Boolean);
      await onPitch({
        communityId: selectedCommunityId,
        question: pollQuestion,
        options,
        experienceId: experience.id,
      });
      setCreatedSuccess(true);
      toast.success('Poll Created!', 'Your community poll is now live.');
    } catch (err) {
      toast.error('Failed to create poll', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const communityUrl = typeof window !== 'undefined' 
    ? `${window.location.origin}/community/${selectedCommunityId}` 
    : `https://www.morecommunity.app/community/${selectedCommunityId}`;

  const shareText = `Hey everyone! 🌟 Planning our next community trip: ${experience.title}. Vote for the date that works best for you here: ${communityUrl}`;
  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;

  const handleCopy = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(communityUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success('Link Copied!', 'Copied poll link to clipboard.');
    }
  };

  return (
    <BaseModal
      isOpen={Boolean(experience)}
      onClose={onClose}
      size="sm"
      closedby={isSubmitting ? 'none' : 'any'}
      preventClose={isSubmitting}
      eyebrow={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <Vote size={13} /> Community Interest Poll
        </span>
      }
      title={createdSuccess ? 'Poll is Live!' : 'Pitch to Community'}
      footer={
        createdSuccess ? (
          <button
            type="button"
            onClick={onClose}
            className="btn btn-primary interactive-press"
            style={{ width: '100%', padding: '12px', minHeight: '44px', borderRadius: '12px', fontWeight: 700 }}
          >
            Done
          </button>
        ) : (
          <button
            type="submit"
            form="pitch-experience-poll-form"
            disabled={isSubmitting}
            className="btn btn-primary interactive-press"
            style={{
              width: '100%',
              padding: '13px',
              minHeight: '44px',
              borderRadius: '12px',
              fontSize: '0.94rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <Sparkles size={16} /> {isSubmitting ? 'Posting Poll...' : 'Post Poll to Community'}
          </button>
        )
      }
    >
      {!createdSuccess ? (
        <form id="pitch-experience-poll-form" onSubmit={handleCreatePoll} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Experience Mini Banner */}
            <div style={{
              display: 'flex', gap: '12px', alignItems: 'center',
              padding: '10px 14px', background: 'var(--surface-card)',
              borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)'
            }}>
              <img src={experience.image} alt={experience.title} style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--white)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {experience.title}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)' }}>
                  {isAffiliateExperience(experience) ? `~£${experience.basePrice || 35} on ${experience.provider || 'Viator'} (+ ~£15 Group Host Pass)` : `From £${Math.round((experience.basePrice || 25) * 1.15)} / person`} • {experience.duration}
                </div>
              </div>
            </div>

            {/* Select Community */}
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--slate-300)', marginBottom: '6px' }}>
                Select Community
              </label>
              <select
                value={selectedCommunityId}
                onChange={e => setSelectedCommunityId(e.target.value)}
                style={{
                  width: '100%', padding: '10px 12px', background: 'var(--slate-800)',
                  border: '1px solid var(--slate-700)', borderRadius: '10px',
                  color: 'var(--white)', fontSize: '0.9rem', outline: 'none'
                }}
              >
                {ledCommunities.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            {/* Poll Question */}
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--slate-300)', marginBottom: '6px' }}>
                Poll Question / Note
              </label>
              <textarea
                rows={2}
                value={pollQuestion}
                onChange={e => setPollQuestion(e.target.value)}
                style={{
                  width: '100%', padding: '10px 12px', background: 'var(--slate-800)',
                  border: '1px solid var(--slate-700)', borderRadius: '10px',
                  color: 'var(--white)', fontSize: '0.88rem', outline: 'none', resize: 'none'
                }}
              />
            </div>

            {/* Date Options */}
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--slate-300)', marginBottom: '6px' }}>
                Proposed Date Options for Members to Vote On
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <input
                  type="text"
                  required
                  placeholder="Option 1 (e.g. Sat 18 Oct @ 2pm)"
                  value={dateOption1}
                  onChange={e => setDateOption1(e.target.value)}
                  style={{
                    width: '100%', padding: '9px 12px', background: 'var(--slate-800)',
                    border: '1px solid var(--slate-700)', borderRadius: '10px',
                    color: 'var(--white)', fontSize: '0.85rem', outline: 'none'
                  }}
                />
                <input
                  type="text"
                  required
                  placeholder="Option 2 (e.g. Sat 25 Oct @ 2pm)"
                  value={dateOption2}
                  onChange={e => setDateOption2(e.target.value)}
                  style={{
                    width: '100%', padding: '9px 12px', background: 'var(--slate-800)',
                    border: '1px solid var(--slate-700)', borderRadius: '10px',
                    color: 'var(--white)', fontSize: '0.85rem', outline: 'none'
                  }}
                />
                <input
                  type="text"
                  placeholder="Option 3 (Optional)"
                  value={dateOption3}
                  onChange={e => setDateOption3(e.target.value)}
                  style={{
                    width: '100%', padding: '9px 12px', background: 'var(--slate-800)',
                    border: '1px solid var(--slate-700)', borderRadius: '10px',
                    color: 'var(--white)', fontSize: '0.85rem', outline: 'none'
                  }}
                />
              </div>
            </div>

          </form>
        ) : (
          /* Success Screen with 1-Tap Share */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'center', padding: '6px 0' }}>
            <div style={{
              width: '56px', height: '56px', borderRadius: '50%',
              background: 'var(--brand-accent-soft)', border: '1px solid rgba(235, 87, 56, 0.3)',
              color: 'var(--brand-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto'
            }}>
              <Check size={28} />
            </div>

            <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.5 }}>
              Your members can now vote on their preferred date in the community chat. Share the link into your WhatsApp or group chats to get fast votes!
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  background: '#16a34a', color: '#ffffff', padding: '13px', minHeight: '44px', borderRadius: '12px',
                  fontWeight: 700, fontSize: '0.92rem', textDecoration: 'none'
                }}
              >
                <MessageCircle size={18} /> Share to WhatsApp Group
              </a>

              <button
                type="button"
                onClick={handleCopy}
                className="btn btn-outline interactive-press"
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  padding: '12px', minHeight: '44px', borderRadius: '12px', fontSize: '0.88rem',
                  borderColor: 'var(--hairline-border-strong)', color: 'var(--ink-primary)'
                }}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? 'Link Copied!' : 'Copy Poll Link'}
              </button>
            </div>

            <div style={{
              padding: '12px',
              background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px',
              fontSize: '0.8rem', color: 'var(--ink-secondary)', textAlign: 'left', lineHeight: 1.5
            }}>
              💡 <strong style={{ color: 'var(--ink-primary)' }}>Next Step</strong>: Once the community votes on the winning date, return here and tap <strong>&quot;Host for my Community&quot;</strong> to lock in the tickets and booking link.
            </div>
          </div>
        )}
    </BaseModal>
  );
}
