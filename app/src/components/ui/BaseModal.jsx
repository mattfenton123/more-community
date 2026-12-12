"use client";
import React, { useEffect, useId, useRef, useState, useCallback } from 'react';
import { X } from '@phosphor-icons/react';

let cachedSupportsDisplayTransition;
function canTransitionDisplay() {
  if (cachedSupportsDisplayTransition !== undefined) return cachedSupportsDisplayTransition;
  if (typeof window === 'undefined' || !window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  window.getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedSupportsDisplayTransition = window.getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedSupportsDisplayTransition;
}

function supportsTopLayerExit() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

/**
 * Shared native <dialog> modal primitive following Modern Web Guidance:
 * - Native Top Layer via showModal() (zero z-index conflicts, native nesting)
 * - Pure CSS scroll containment (overscroll-behavior: contain)
 * - Declarative `closedby` + Safari outside-bounds pointerdown/pointerup fallback
 * - Unsaved-changes guard (`dirtyGuard`) with accessible non-shifting confirmation bar
 * - Smooth @starting-style entry/exit animation with prefers-reduced-motion support
 * - Responsive desktop centered card -> mobile bottom sheet (< 640px) with safe-area padding
 */
export default function BaseModal({
  isOpen = true,
  onClose,
  size = 'md', // 'sm' | 'md' | 'lg' | 'xl' | 'full' | 'auto'
  variant = 'modal', // 'modal' | 'sheet' | 'lightbox' | 'custom'
  centerOnMobile = false,
  closedby = 'any', // 'any' | 'closerequest' | 'none'
  preventClose = false,
  dirtyGuard = false,
  dirtyMessage = 'You have unsaved changes. Discard them?',
  title,
  subtitle,
  eyebrow,
  icon,
  ariaLabel,
  ariaLabelledBy,
  header,
  headerRight,
  footer,
  hideCloseButton = false,
  noBodyPadding = false,
  className = '',
  cardClassName = '',
  bodyClassName = '',
  dialogStyle,
  cardStyle,
  bodyStyle,
  footerStyle,
  children,
}) {
  const dialogRef = useRef(null);
  const discardBtnRef = useRef(null);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const isOpenRef = useRef(isOpen);

  const [showDirtyConfirm, setShowDirtyConfirm] = useState(false);

  const generatedTitleId = useId();
  const dirtyMsgId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const effectiveClosedBy = preventClose || dirtyGuard ? 'none' : closedby;

  const closeWithTransition = useCallback(async (dialog) => {
    if (!dialog || !dialog.open || closingRef.current) return;
    closingRef.current = true;
    try {
      if (!supportsTopLayerExit()) {
        dialog.setAttribute('data-closing', '');
        const animations = typeof dialog.getAnimations === 'function'
          ? dialog.getAnimations({ subtree: true })
          : [];
        if (animations.length > 0) {
          await Promise.race([
            Promise.allSettled(animations.map((a) => a.finished)),
            new Promise((r) => setTimeout(r, 320)),
          ]);
        }
        if (!dialog.hasAttribute('data-closing')) return;
        dialog.removeAttribute('data-closing');
      }
      if (dialog.open) {
        dialog.close();
      }
    } finally {
      closingRef.current = false;
    }
  }, []);

  const requestDismiss = useCallback(() => {
    if (preventClose) return;
    if (dirtyGuard && !showDirtyConfirm) {
      setShowDirtyConfirm(true);
      requestAnimationFrame(() => {
        discardBtnRef.current?.focus();
      });
      return;
    }
    setShowDirtyConfirm(false);
    closeWithTransition(dialogRef.current);
  }, [preventClose, dirtyGuard, showDirtyConfirm, closeWithTransition]);

  const forceDiscardAndClose = useCallback(() => {
    setShowDirtyConfirm(false);
    closeWithTransition(dialogRef.current);
  }, [closeWithTransition]);

  // Sync open/close state with native showModal()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute('closedby', effectiveClosedBy);

    if (isOpen) {
      dialog.removeAttribute('data-closing');
      closingRef.current = false;
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if already open or detached during rapid re-render
        }
      }
    } else if (dialog.open) {
      setShowDirtyConfirm(false);
      closeWithTransition(dialog);
    }
  }, [isOpen, effectiveClosedBy, closeWithTransition]);

  // Sync native `cancel` and `close` events + Safari light-dismiss fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (event) => {
      if (preventClose) {
        event.preventDefault();
        return;
      }
      if (dirtyGuard && !showDirtyConfirm) {
        event.preventDefault();
        setShowDirtyConfirm(true);
        requestAnimationFrame(() => {
          discardBtnRef.current?.focus();
        });
        return;
      }
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        closeWithTransition(dialog);
      }
    };

    const handleClose = () => {
      dialog.returnValue = '';
      dialog.removeAttribute('data-closing');
      closingRef.current = false;
      setShowDirtyConfirm(false);
      if (isOpenRef.current) {
        onCloseRef.current?.();
      }
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);

    // When `closedby="none"` suppresses native Escape on a dirty form, surface the
    // visible confirmation bar on Escape so keyboard users see why the modal stayed open.
    const handleDirtyEscapeFeedback = (event) => {
      if (event.key !== 'Escape') return;
      if (!dirtyGuard || preventClose || effectiveClosedBy !== 'none') return;
      if (event.target instanceof Element && event.target.closest('dialog') !== dialog) return;
      if (!showDirtyConfirm) {
        setShowDirtyConfirm(true);
        requestAnimationFrame(() => {
          discardBtnRef.current?.focus();
        });
      }
    };
    dialog.addEventListener('keydown', handleDirtyEscapeFeedback);

    // Safari fallback for `closedby="any"`: require BOTH pointerdown and pointerup outside dialog box
    let cleanupSafariFallback = null;
    const nativeClosedBySupported =
      typeof window !== 'undefined' &&
      typeof window.HTMLDialogElement !== 'undefined' &&
      'closedBy' in window.HTMLDialogElement.prototype;

    if (!nativeClosedBySupported && effectiveClosedBy === 'any') {
      let pressedOutside = false;
      const isOutside = (e) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      const onPointerDown = (e) => {
        if (e.target instanceof Element && e.target.closest('dialog') !== dialog) {
          pressedOutside = false;
          return;
        }
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e) => {
        if (e.target instanceof Element && e.target.closest('dialog') !== dialog) {
          pressedOutside = false;
          return;
        }
        if (pressedOutside && isOutside(e)) {
          pressedOutside = false;
          requestDismiss();
        } else {
          pressedOutside = false;
        }
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupSafariFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('keydown', handleDirtyEscapeFeedback);
      if (cleanupSafariFallback) cleanupSafariFallback();
    };
  }, [preventClose, dirtyGuard, showDirtyConfirm, effectiveClosedBy, closeWithTransition, requestDismiss]);

  // If unmounted while closed and not open, keep DOM lean when controlled via isOpen={false}
  if (!isOpen) return null;

  const sizeClass = `more-modal-dialog--${size}`;
  const variantClass =
    variant === 'lightbox'
      ? 'more-modal-dialog--lightbox'
      : variant === 'sheet'
        ? 'more-modal-dialog--sheet'
        : '';
  const centerClass = centerOnMobile ? 'more-modal-dialog--center-mobile' : '';

  const resolvedAriaLabelledBy =
    ariaLabelledBy || (title && variant !== 'custom' && variant !== 'lightbox' ? generatedTitleId : undefined);
  const resolvedAriaLabel = !resolvedAriaLabelledBy ? ariaLabel || (typeof title === 'string' ? title : 'Dialog') : undefined;

  const dialogClasses = ['more-modal-dialog', sizeClass, variantClass, centerClass, className]
    .filter(Boolean)
    .join(' ');

  if (variant === 'custom' || variant === 'lightbox') {
    const renderedChildren = typeof children === 'function' ? children({ requestDismiss }) : children;
    return (
      <dialog
        ref={dialogRef}
        className={dialogClasses}
        style={dialogStyle}
        aria-labelledby={resolvedAriaLabelledBy}
        aria-label={resolvedAriaLabel}
      >
        {showDirtyConfirm && (
          <div
            className="more-modal-dirty-bar"
            role="status"
            style={{
              background: 'var(--surface-card)',
              border: '1px solid rgba(217, 155, 61, 0.55)',
              borderRadius: '14px',
              marginBottom: '8px',
              boxShadow: '0 10px 28px rgba(0, 0, 0, 0.28)',
            }}
          >
            <span id={dirtyMsgId}>{dirtyMessage}</span>
            <div className="more-modal-dirty-actions">
              <button
                ref={discardBtnRef}
                type="button"
                aria-describedby={dirtyMsgId}
                onClick={forceDiscardAndClose}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid rgba(224, 72, 72, 0.45)',
                  background: 'rgba(224, 72, 72, 0.14)',
                  color: 'var(--red-400)',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                }}
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => setShowDirtyConfirm(false)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                }}
              >
                Keep editing
              </button>
            </div>
          </div>
        )}
        {renderedChildren}
      </dialog>
    );
  }

  const showDefaultHeader = header === undefined && (title || subtitle || eyebrow || icon || !hideCloseButton);

  return (
    <dialog
      ref={dialogRef}
      className={dialogClasses}
      style={dialogStyle}
      aria-labelledby={resolvedAriaLabelledBy}
      aria-label={resolvedAriaLabel}
    >
      <div className={['more-modal-card', cardClassName].filter(Boolean).join(' ')} style={cardStyle}>
        {header !== undefined ? (
          header
        ) : showDefaultHeader ? (
          <div className="more-modal-header">
            <div
              className={[
                'more-modal-header-main',
                !subtitle && !eyebrow ? 'more-modal-header-main--centered' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {icon && <div className="more-modal-icon">{icon}</div>}
              <div style={{ minWidth: 0, flex: 1 }}>
                {eyebrow && <div className="more-modal-eyebrow">{eyebrow}</div>}
                {title && (
                  <h1 id={generatedTitleId} className="more-modal-title">
                    {title}
                  </h1>
                )}
                {subtitle && <p className="more-modal-subtitle">{subtitle}</p>}
              </div>
            </div>
            <div className="more-modal-header-actions">
              {headerRight}
              {!hideCloseButton && (
                <button
                  type="button"
                  className="more-modal-close"
                  onClick={requestDismiss}
                  disabled={preventClose}
                  aria-label="Close dialog"
                >
                  <X size={20} />
                </button>
              )}
            </div>
          </div>
        ) : null}

        {showDirtyConfirm && (
          <div className="more-modal-dirty-bar" role="status">
            <span id={dirtyMsgId}>{dirtyMessage}</span>
            <div className="more-modal-dirty-actions">
              <button
                ref={discardBtnRef}
                type="button"
                aria-describedby={dirtyMsgId}
                onClick={forceDiscardAndClose}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid rgba(224, 72, 72, 0.45)',
                  background: 'rgba(224, 72, 72, 0.14)',
                  color: 'var(--red-400)',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                }}
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => setShowDirtyConfirm(false)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-card)',
                  color: 'var(--ink-primary)',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                }}
              >
                Keep editing
              </button>
            </div>
          </div>
        )}

        <div
          className={[
            'more-modal-body',
            !footer ? 'more-modal-body--no-footer' : '',
            noBodyPadding ? 'more-modal-body--flush' : '',
            bodyClassName,
          ]
            .filter(Boolean)
            .join(' ')}
          style={bodyStyle}
        >
          {children}
        </div>

        {footer && (
          <div className="more-modal-footer" style={footerStyle}>
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}
