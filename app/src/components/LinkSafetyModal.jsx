'use client';
import React from 'react';
import { Shield, ShieldWarning as ShieldAlert, ShieldCheck, ArrowSquareOut as ExternalLink, Warning as AlertTriangle, LockSimple as Lock, LockSimpleOpen as Unlock } from '@phosphor-icons/react';
import BaseModal from './ui/BaseModal';

export default function LinkSafetyModal({ isOpen, onClose, linkAnalysis }) {
  if (!isOpen || !linkAnalysis) return null;

  const { url, hostname, status, badge, color, isHttps, isShortener, reasons = [] } = linkAnalysis;

  const isVerified = status === 'verified';
  const isCaution = status === 'caution';
  const isHighRisk = status === 'high_risk';

  const handleProceed = () => {
    window.open(url, '_blank', 'noopener,noreferrer,nofollow');
    onClose();
  };

  const StatusIcon = isHighRisk ? (
    <ShieldAlert size={20} color="#ef4444" />
  ) : isCaution ? (
    <AlertTriangle size={20} color="#f59e0b" />
  ) : isVerified ? (
    <ShieldCheck size={20} color="#10b981" />
  ) : (
    <Shield size={20} color="#38bdf8" />
  );

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      closedby="any"
      title={hostname || 'External Link'}
      eyebrow={badge || 'External Link Check'}
      icon={StatusIcon}
      cardStyle={{
        border: `1px solid ${
          isHighRisk
            ? '#ef4444'
            : isCaution
              ? 'rgba(245,158,11,0.45)'
              : isVerified
                ? 'rgba(16,185,129,0.35)'
                : 'var(--hairline-border-strong)'
        }`,
      }}
      footer={
        <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
          <button
            type="button"
            autoFocus={isHighRisk || isCaution}
            onClick={onClose}
            className="btn btn-outline interactive-press"
            style={{
              flex: 1,
              padding: '12px',
              minHeight: '44px',
              borderRadius: '12px',
              fontSize: '0.9rem',
              color: 'var(--ink-primary)',
              borderColor: 'var(--hairline-border-strong)',
              cursor: 'pointer',
            }}
          >
            Stay Safe (Cancel)
          </button>
          <button
            type="button"
            onClick={handleProceed}
            className="btn interactive-press"
            style={{
              flex: 1.2,
              padding: '12px',
              minHeight: '44px',
              borderRadius: '12px',
              fontSize: '0.9rem',
              fontWeight: 700,
              background: isHighRisk ? '#ef4444' : isCaution ? '#d97706' : 'var(--brand-accent)',
              color: '#ffffff',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <span>Proceed to Site</span>
            <ExternalLink size={16} />
          </button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Full URL Box — semantic elevated surface for crisp Light & Dark contrast */}
        <div
          style={{
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border-strong)',
            borderRadius: '12px',
            padding: '12px 14px',
          }}
        >
          <div
            style={{
              fontSize: '0.7rem',
              color: 'var(--ink-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              fontWeight: 700,
              marginBottom: '4px',
            }}
          >
            Full Target Link
          </div>
          <div
            style={{
              fontSize: '0.82rem',
              color: 'var(--ink-primary)',
              wordBreak: 'break-all',
              fontFamily: 'monospace',
              lineHeight: 1.45,
            }}
          >
            {url}
          </div>
        </div>

        {/* Verification / Security Signals */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '0.84rem',
              color: isHttps ? 'var(--brand-secondary)' : 'var(--red-400)',
              fontWeight: 600,
            }}
          >
            {isHttps ? <Lock size={15} /> : <Unlock size={15} />}
            <span>{isHttps ? 'Encrypted Connection (HTTPS)' : 'Unencrypted Connection (HTTP) — Insecure'}</span>
          </div>
          {isVerified && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.84rem',
                color: 'var(--brand-secondary)',
                fontWeight: 600,
              }}
            >
              <ShieldCheck size={15} />
              <span>Recognized verified platform on More Community whitelist</span>
            </div>
          )}
          {isShortener && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.84rem',
                color: 'var(--amber-500)',
                fontWeight: 600,
              }}
            >
              <AlertTriangle size={15} />
              <span>Masked destination — this link redirects through a URL shortener</span>
            </div>
          )}
        </div>

        {/* Reasons / Guidance */}
        {reasons.length > 0 && (
          <div
            style={{
              background: isHighRisk
                ? 'rgba(239,68,68,0.1)'
                : isCaution
                  ? 'rgba(245,158,11,0.1)'
                  : 'var(--surface-elevated)',
              border: `1px solid ${
                isHighRisk
                  ? 'rgba(239,68,68,0.25)'
                  : isCaution
                    ? 'rgba(245,158,11,0.25)'
                    : 'var(--hairline-border)'
              }`,
              borderRadius: '12px',
              padding: '12px 14px',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: color || 'var(--ink-primary)', marginBottom: '6px' }}>
              Safety Checklist
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              {reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Safety Reminder */}
        <div
          style={{
            fontSize: '0.8rem',
            color: 'var(--ink-muted)',
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border)',
            borderRadius: '10px',
            padding: '10px 12px',
            lineHeight: 1.45,
          }}
        >
          🛡️ <strong style={{ color: 'var(--ink-primary)' }}>Safety Rule:</strong> Never enter your password, send wire transfers, or purchase tickets outside More Community. Official community events are always booked on-platform.
        </div>
      </div>
    </BaseModal>
  );
}
