"use client";
import React, { useState, useRef, useCallback } from 'react';
import { Warning as AlertTriangle, Question as HelpCircle, CircleNotch as Loader2, Trash as Trash2 } from '@phosphor-icons/react';
import BaseModal from './BaseModal';

/**
 * Branded, accessible confirmation modal built on native <dialog> (<BaseModal>).
 * Replaces browser window.confirm() calls.
 * Per Modern Web Guidance: puts autoFocus on the safe Cancel button for destructive actions.
 */
export default function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger', // 'danger' | 'warning' | 'primary'
  loading: controlledLoading,
  icon,
}) {
  const [internalLoading, setInternalLoading] = useState(false);
  const isLoading = controlledLoading !== undefined ? controlledLoading : internalLoading;

  const handleConfirm = async () => {
    if (isLoading) return;
    if (!onConfirm) {
      onClose?.();
      return;
    }
    try {
      const result = onConfirm();
      if (result && typeof result.then === 'function') {
        setInternalLoading(true);
        await result;
      }
      onClose?.();
    } finally {
      setInternalLoading(false);
    }
  };

  const toneStyles = {
    danger: {
      iconBg: 'rgba(224, 72, 72, 0.14)',
      iconColor: 'var(--red-400)',
      btnBg: 'var(--red-500)',
      btnColor: '#ffffff',
      btnBorder: 'transparent',
      defaultIcon: <Trash2 size={20} />,
    },
    warning: {
      iconBg: 'rgba(217, 155, 61, 0.16)',
      iconColor: 'var(--amber-400)',
      btnBg: 'var(--amber-500)',
      btnColor: '#121212',
      btnBorder: 'transparent',
      defaultIcon: <AlertTriangle size={20} />,
    },
    primary: {
      iconBg: 'var(--brand-accent-soft)',
      iconColor: 'var(--brand-accent)',
      btnBg: 'var(--brand-accent)',
      btnColor: '#ffffff',
      btnBorder: 'transparent',
      defaultIcon: <HelpCircle size={20} />,
    },
  };

  const currentTone = toneStyles[tone] || toneStyles.danger;
  const isDestructive = tone === 'danger' || tone === 'warning';

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      centerOnMobile
      closedby={isLoading ? 'none' : 'any'}
      preventClose={isLoading}
      title={title}
      icon={
        <span
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: currentTone.iconBg,
            color: currentTone.iconColor,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {icon || currentTone.defaultIcon}
        </span>
      }
      footer={
        <>
          <button
            type="button"
            autoFocus={isDestructive}
            disabled={isLoading}
            onClick={onClose}
            style={{
              padding: '10px 16px',
              minHeight: '42px',
              borderRadius: '12px',
              border: '1px solid var(--hairline-border-strong)',
              background: 'var(--surface-elevated)',
              color: 'var(--ink-primary)',
              fontWeight: 600,
              fontSize: '0.88rem',
              cursor: isLoading ? 'not-allowed' : 'pointer',
              opacity: isLoading ? 0.5 : 1,
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            autoFocus={!isDestructive}
            disabled={isLoading}
            onClick={handleConfirm}
            style={{
              padding: '10px 18px',
              minHeight: '42px',
              borderRadius: '12px',
              border: `1px solid ${currentTone.btnBorder}`,
              background: currentTone.btnBg,
              color: currentTone.btnColor,
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: isLoading ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              opacity: isLoading ? 0.75 : 1,
            }}
          >
            {isLoading && <Loader2 size={15} className="spin" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      {description ? (
        <p
          style={{
            margin: 0,
            fontSize: '0.92rem',
            lineHeight: 1.55,
            color: 'var(--ink-secondary)',
          }}
        >
          {description}
        </p>
      ) : null}
    </BaseModal>
  );
}

/**
 * Ergonomic Promise-based confirmation hook so callers can replace
 * `if (!window.confirm('...')) return;` cleanly with:
 *   const { confirm, confirmDialogProps } = useConfirmDialog();
 *   if (!(await confirm({ title: '...', description: '...', confirmLabel: '...' }))) return;
 * And render `<ConfirmDialog {...confirmDialogProps} />` once in JSX.
 */
export function useConfirmDialog() {
  const [state, setState] = useState({
    isOpen: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    cancelLabel: 'Cancel',
    tone: 'danger',
  });
  const resolverRef = useRef(null);

  const confirm = useCallback((options) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setState({
        isOpen: true,
        title: options?.title || 'Are you sure?',
        description: options?.description || '',
        confirmLabel: options?.confirmLabel || 'Confirm',
        cancelLabel: options?.cancelLabel || 'Cancel',
        tone: options?.tone || 'danger',
      });
    });
  }, []);

  const handleClose = useCallback(() => {
    setState((prev) => ({ ...prev, isOpen: false }));
    if (resolverRef.current) {
      resolverRef.current(false);
      resolverRef.current = null;
    }
  }, []);

  const handleConfirm = useCallback(() => {
    setState((prev) => ({ ...prev, isOpen: false }));
    if (resolverRef.current) {
      resolverRef.current(true);
      resolverRef.current = null;
    }
  }, []);

  return {
    confirm,
    confirmDialogProps: {
      ...state,
      onClose: handleClose,
      onConfirm: handleConfirm,
    },
  };
}
