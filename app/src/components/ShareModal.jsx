"use client";
import React from 'react';
import { ShareNetwork as Share2 } from '@phosphor-icons/react';
import ShareOptions from './ShareOptions';
import BaseModal from './ui/BaseModal';

export default function ShareModal({ isOpen, onClose, title, text, url, whatsappText }) {
  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      variant="sheet"
      closedby="any"
      title="Share"
      icon={<Share2 size={18} />}
    >
      {text && (
        <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', margin: '0 0 20px 0', whiteSpace: 'pre-line', lineHeight: 1.5 }}>
          {text}
        </p>
      )}

      <ShareOptions
        layout="modal"
        title={title}
        text={text}
        url={url}
        whatsappText={whatsappText}
      />
    </BaseModal>
  );
}
