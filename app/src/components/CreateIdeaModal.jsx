"use client";
import React, { useState } from 'react';
import { MapPin, Lightbulb, Users } from '@phosphor-icons/react';
import { useFeed } from '../context/FeedContext';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';
import InfoExplainer from './InfoExplainer';
import BaseModal from './ui/BaseModal';

export default function CreateIdeaModal({ isOpen, onClose, communityId: initialCommunityId }) {
  const { createFeedPost } = useFeed();
  const { user, communities, broadcastNotification } = useAppContext();
  const { toast } = useToast();

  const joinedCommunities = (communities || []).filter(
    (c) => user?.joinedCommunities?.includes(c.id) || user?.ledCommunities?.includes(c.id)
  );

  const [selectedCommId, setSelectedCommId] = useState(
    initialCommunityId || joinedCommunities[0]?.id || communities?.[0]?.id || ''
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const targetCommunityId = initialCommunityId || selectedCommId;
  const targetCommunity = (communities || []).find((c) => c.id === targetCommunityId);
  const isDirty = Boolean(title.trim() || description.trim() || location.trim());

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      toast.error('Missing details', 'Please provide a title and short description for your meetup suggestion.');
      return;
    }

    if (!targetCommunityId) {
      toast.error('No community selected', 'Please choose a community to submit this suggestion to.');
      return;
    }

    setIsSubmitting(true);
    try {
      const ideaData = {
        type: 'idea',
        title: title.trim(),
        location: location.trim(),
      };

      const formattedText = `💡 **SUGGESTION: ${title.trim()}**\n\n${description.trim()}`;
      await createFeedPost(targetCommunityId, formattedText, JSON.stringify(ideaData));

      if (broadcastNotification) {
        broadcastNotification(
          targetCommunityId,
          `💡 New Meetup Idea: ${title.trim()}`,
          `${user?.name || 'A member'} suggested "${title.trim()}". Check it out and vote!`,
          null,
          `/community/${targetCommunityId}`
        );
      }

      toast.success('Meetup Suggested! 💡', 'Members can now view and upvote your suggestion.');
      setTitle('');
      setDescription('');
      setLocation('');
      onClose();
    } catch (err) {
      console.error('Failed to submit idea:', err);
      toast.error('Could not post suggestion', err.message || 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalTitle = targetCommunity?.name
    ? `Suggest a Meetup for ${targetCommunity.name}`
    : 'Suggest a Club Meetup';

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      closedby={isDirty ? 'none' : 'any'}
      dirtyGuard={isDirty && !isSubmitting}
      preventClose={isSubmitting}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span>{modalTitle}</span>
          <InfoExplainer explainerKey="member_ideas" size={14} />
        </span>
      }
      subtitle="Suggest a walk, coffee social, talk, or workshop for this club. Members can upvote and leaders can schedule popular ideas."
      icon={<Lightbulb size={20} />}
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
              fontSize: '0.9rem',
              borderColor: 'var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="create-meetup-idea-form"
            disabled={isSubmitting}
            className="btn btn-primary interactive-press"
            style={{
              flex: 1,
              padding: '12px 18px',
              minHeight: '44px',
              borderRadius: '12px',
              fontSize: '0.94rem',
              fontWeight: 700,
            }}
          >
            {isSubmitting ? 'Posting Suggestion...' : 'Share Meetup Suggestion 💡'}
          </button>
        </div>
      }
    >
      <form id="create-meetup-idea-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Community Selector if not preset */}
        {!initialCommunityId && (
          <div>
            <label
              htmlFor="idea-community-select"
              style={{ display: 'block', color: 'var(--ink-secondary)', fontSize: '0.84rem', fontWeight: 600, marginBottom: '6px' }}
            >
              Post to Community
            </label>
            <div style={{ position: 'relative' }}>
              <Users
                size={18}
                color="var(--ink-muted)"
                style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
              />
              <select
                id="idea-community-select"
                value={targetCommunityId}
                onChange={(e) => setSelectedCommId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '13px 14px 13px 44px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.94rem',
                  appearance: 'none',
                  cursor: 'pointer',
                }}
              >
                {(joinedCommunities.length > 0 ? joinedCommunities : communities || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="idea-title-input"
            style={{ display: 'block', color: 'var(--ink-secondary)', fontSize: '0.84rem', fontWeight: 600, marginBottom: '6px' }}
          >
            Meetup Title
          </label>
          <input
            id="idea-title-input"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Pottery & Coffee Morning or Sunset Social"
            style={{
              width: '100%',
              padding: '13px 14px',
              borderRadius: '12px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              fontSize: '0.94rem',
            }}
          />
        </div>

        <div>
          <label
            htmlFor="idea-location-input"
            style={{ display: 'block', color: 'var(--ink-secondary)', fontSize: '0.84rem', fontWeight: 600, marginBottom: '6px' }}
          >
            Location or Meeting Spot (Optional)
          </label>
          <div style={{ position: 'relative' }}>
            <MapPin
              size={18}
              color="var(--ink-muted)"
              style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
            />
            <input
              id="idea-location-input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Dunorlan Park Cafe"
              style={{
                width: '100%',
                padding: '13px 14px 13px 44px',
                borderRadius: '12px',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border-strong)',
                color: 'var(--ink-primary)',
                fontSize: '0.94rem',
              }}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="idea-desc-input"
            style={{ display: 'block', color: 'var(--ink-secondary)', fontSize: '0.84rem', fontWeight: 600, marginBottom: '6px' }}
          >
            What&apos;s the plan?
          </label>
          <textarea
            id="idea-desc-input"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Tell other members what you have in mind, suggested days/times, and why it'd be fun..."
            style={{
              width: '100%',
              minHeight: '110px',
              padding: '13px 14px',
              borderRadius: '12px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              fontSize: '0.94rem',
              resize: 'vertical',
              fontFamily: 'inherit',
            }}
          />
        </div>
      </form>
    </BaseModal>
  );
}
