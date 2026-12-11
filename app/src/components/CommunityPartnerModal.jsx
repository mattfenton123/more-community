"use client";
import React from 'react';
import SponsorCommunityModal from './SponsorCommunityModal';
import WorkshopPitchModal from './WorkshopPitchModal';

/**
 * Clean compatibility delegator that routes directly to the dedicated
 * 3-step SponsorCommunityModal or WorkshopPitchModal so sponsorship
 * and guest workshops stay clearly separated.
 */
export default function CommunityPartnerModal({
  isOpen,
  onClose,
  community,
  selectedCommunities = [],
  initialTab = 'session',
  onSubmitted,
}) {
  if (!isOpen) return null;

  if (initialTab === 'sponsor') {
    return (
      <SponsorCommunityModal
        isOpen={isOpen}
        onClose={onClose}
        community={community}
        selectedCommunities={selectedCommunities}
        onSubmitted={onSubmitted}
      />
    );
  }

  return (
    <WorkshopPitchModal
      isOpen={isOpen}
      onClose={onClose}
      community={community}
      onSubmitted={onSubmitted}
    />
  );
}
