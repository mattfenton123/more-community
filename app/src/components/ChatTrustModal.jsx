'use client';
import React, { useState } from 'react';
import { Flag, ShieldCheck } from '@phosphor-icons/react';
import { useToast } from './Toast';
import { useAppContext } from '../context/AppContext';
import { reportMemberAction } from '../lib/actions';
import { supabase } from '../lib/supabaseClient';
import BaseModal from './ui/BaseModal';

export default function ChatTrustModal({ isOpen, onClose, targetUser, communityId, messageId = null, onUserBlocked }) {
  const { toast } = useToast();
  const { blockUser } = useAppContext();
  const [reason, setReason] = useState('spam');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !targetUser) return null;

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const fullReason = `${reason}: ${details || 'No additional details provided'}`;
      await reportMemberAction(targetUser.id, communityId || 'dm', fullReason, token);

      if (alsoBlock) {
        await blockUser(targetUser.id);
        if (onUserBlocked) onUserBlocked(targetUser.id);
        toast.success('Reported & Blocked', `${targetUser.name} has been reported to Trust & Safety and blocked.`);
      } else {
        toast.success('Report Filed', 'Thank you for keeping More Community safe. Our moderators will review this.');
      }

      onClose();
    } catch (err) {
      console.error(err);
      toast.error('Report Failed', 'Could not submit report. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      closedby={isSubmitting ? 'none' : 'any'}
      preventClose={isSubmitting}
      title="Report or Block Member"
      subtitle={`Keeping More Community safe for everyone`}
      icon={
        <span style={{ color: '#ef4444', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          <Flag size={18} />
        </span>
      }
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="btn btn-outline interactive-press"
            style={{
              padding: '10px 16px',
              minHeight: '42px',
              borderRadius: '10px',
              fontSize: '0.86rem',
              borderColor: 'var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="btn interactive-press"
            style={{
              padding: '10px 20px',
              minHeight: '42px',
              borderRadius: '10px',
              fontSize: '0.86rem',
              background: '#ef4444',
              color: '#ffffff',
              border: 'none',
              fontWeight: 700,
              cursor: isSubmitting ? 'wait' : 'pointer',
              opacity: isSubmitting ? 0.7 : 1,
            }}
          >
            {isSubmitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: '8px' }}>
            Why are you reporting <strong style={{ color: 'var(--ink-primary)' }}>{targetUser.name}</strong>?
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {[
              { id: 'spam', label: 'Spam or unsolicited advertising' },
              { id: 'suspicious_link', label: 'Suspicious, malicious, or phishing link' },
              { id: 'financial_scam', label: 'Off-platform payment or financial scam (Crypto, Wire)' },
              { id: 'impersonation', label: 'Impersonating community leader or official host' },
              { id: 'harassment', label: 'Harassment, hate speech, or inappropriate conduct' },
            ].map((opt) => (
              <label
                key={opt.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  fontSize: '0.86rem',
                  color: reason === opt.id ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  cursor: 'pointer',
                  padding: '8px 10px',
                  borderRadius: '10px',
                  background: reason === opt.id ? 'var(--surface-elevated)' : 'transparent',
                  border: `1px solid ${reason === opt.id ? 'var(--hairline-border-strong)' : 'transparent'}`,
                  fontWeight: reason === opt.id ? 600 : 400,
                }}
              >
                <input type="radio" name="report_reason" checked={reason === opt.id} onChange={() => setReason(opt.id)} />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="chat-trust-details"
            style={{
              display: 'block',
              fontSize: '0.76rem',
              color: 'var(--ink-muted)',
              marginBottom: '6px',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              fontWeight: 700,
            }}
          >
            Additional Details (Optional)
          </label>
          <textarea
            id="chat-trust-details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Describe what happened or paste specific details..."
            style={{
              width: '100%',
              padding: '10px 12px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '10px',
              color: 'var(--ink-primary)',
              fontSize: '0.86rem',
              minHeight: '76px',
              resize: 'vertical',
              fontFamily: 'inherit',
            }}
          />
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.85rem',
            color: 'var(--ink-primary)',
            cursor: 'pointer',
            padding: '11px 12px',
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.25)',
            borderRadius: '10px',
          }}
        >
          <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />
          <span>Block this user (they will no longer be able to message you)</span>
        </label>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.78rem',
            color: 'var(--ink-muted)',
          }}
        >
          <ShieldCheck size={14} color="var(--brand-secondary)" style={{ flexShrink: 0 }} />
          <span>Confidential — they won&apos;t be notified that you reported them.</span>
        </div>
      </div>
    </BaseModal>
  );
}
