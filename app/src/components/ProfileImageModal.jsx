"use client";
import React, { useState, useId } from 'react';
import { X, ArrowSquareOut as ExternalLink, Camera, ArrowsOut as Maximize2, ArrowsIn as Minimize2 } from '@phosphor-icons/react';
import BaseModal from './ui/BaseModal';

export default function ProfileImageModal({
  isOpen,
  onClose,
  imageUrl,
  name = 'User',
  subtitle = 'Profile Picture',
  isOwnProfile = false,
  onEditPhoto = null,
}) {
  const [isZoomed, setIsZoomed] = useState(false);
  const titleId = useId();

  if (!isOpen || !imageUrl) return null;

  return (
    <BaseModal
      isOpen={Boolean(isOpen && imageUrl)}
      onClose={onClose}
      variant="lightbox"
      closedby="any"
      ariaLabelledBy={titleId}
      dialogStyle={{ width: 'min(560px, calc(100vw - 24px))' }}
    >
      <div
        style={{
          width: '100%',
          maxHeight: '92dvh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
        }}
      >
        {/* Top Info Bar */}
        <div
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '14px',
            padding: '0 4px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h1
              id={titleId}
              style={{
                margin: '0 0 2px 0',
                fontSize: '1.15rem',
                fontWeight: 700,
                color: '#F4F1EA',
                fontFamily: 'var(--font-heading)',
              }}
            >
              {name}
            </h1>
            <span
              style={{
                fontSize: '0.76rem',
                color: '#F27257',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              {subtitle}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setIsZoomed(!isZoomed)}
              title={isZoomed ? 'Fit to frame' : 'Zoom in'}
              aria-label={isZoomed ? 'Fit to frame' : 'Zoom in'}
              className="interactive-press"
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.12)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                color: '#F4F1EA',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {isZoomed ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>

            <button
              type="button"
              onClick={() => window.open(imageUrl, '_blank', 'noopener,noreferrer')}
              title="Open full resolution in new tab"
              aria-label="Open full resolution in new tab"
              className="interactive-press"
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.12)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                color: '#F4F1EA',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ExternalLink size={16} />
            </button>

            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close photo viewer"
              className="interactive-press"
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.16)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Main Image Container */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            maxHeight: '68dvh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '22px',
            overflow: 'hidden',
            background: '#141414',
            border: '1px solid rgba(235, 87, 56, 0.28)',
            boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.9)',
          }}
        >
          <img
            src={imageUrl}
            alt={name}
            style={{
              width: isZoomed ? '100%' : 'auto',
              maxWidth: '100%',
              height: isZoomed ? '100%' : 'auto',
              maxHeight: '68dvh',
              objectFit: isZoomed ? 'cover' : 'contain',
              display: 'block',
              borderRadius: '18px',
              transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
              cursor: isZoomed ? 'zoom-out' : 'zoom-in',
            }}
            onClick={() => setIsZoomed(!isZoomed)}
          />
        </div>

        {/* Bottom Actions */}
        <div
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: isOwnProfile && onEditPhoto ? 'space-between' : 'center',
            marginTop: '14px',
            gap: '12px',
          }}
        >
          {isOwnProfile && onEditPhoto && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditPhoto();
              }}
              className="btn btn-primary interactive-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                minHeight: '44px',
                fontSize: '0.86rem',
                borderRadius: '12px',
                fontWeight: 700,
              }}
            >
              <Camera size={16} /> Change Profile Photo
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="interactive-press"
            style={{
              padding: '10px 22px',
              minHeight: '44px',
              fontSize: '0.86rem',
              fontWeight: 600,
              borderRadius: '12px',
              color: '#F4F1EA',
              border: '1px solid rgba(255, 255, 255, 0.22)',
              background: 'rgba(255, 255, 255, 0.08)',
              cursor: 'pointer',
            }}
          >
            Done
          </button>
        </div>
      </div>
    </BaseModal>
  );
}
