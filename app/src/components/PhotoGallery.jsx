"use client";
import { useState, useRef, useEffect } from 'react';
import { Plus, X, Play, CaretLeft as ChevronLeft, CaretRight as ChevronRight } from '@phosphor-icons/react';
import { supabase } from '../lib/supabaseClient';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';
import BaseModal from './ui/BaseModal';

function isVideoUrl(url) {
  return /\.(mp4|mov|webm|m4v|ogg)(\?|#|$)/i.test(String(url || ''));
}

/**
 * Community Photo & Video Gallery with grid and lightbox.
 * Props:
 *  - photos: [{ id, url, caption, uploaded_by }]
 *  - communityId: string
 *  - canUpload: boolean
 */
export default function PhotoGallery({ photos = [], communityId, canUpload = true }) {
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef(null);
  const { uploadImage, user } = useAppContext();
  const { toast } = useToast();

  const handleUpload = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 12);
    if (files.length === 0) return;

    setIsUploading(true);
    try {
      const rows = [];
      for (const file of files) {
        const url = await uploadImage(file);
        if (url) {
          rows.push({
            community_id: communityId,
            url,
            caption: '',
            uploaded_by: user.id
          });
        }
      }

      if (rows.length > 0) {
        const { error } = await supabase.from('community_photos').insert(rows);
        if (error) throw error;
        toast.success(
          rows.length > 1 ? `${rows.length} items uploaded!` : 'Uploaded!',
          'Added to the gallery'
        );
      }
    } catch (err) {
      toast.error('Upload failed', err?.message || 'Could not upload media');
    }
    setIsUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const showLightbox = lightboxIndex !== null && Boolean(photos[lightboxIndex]);

  useEffect(() => {
    if (!showLightbox) return;
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((idx) => (idx !== null && idx > 0 ? idx - 1 : idx));
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((idx) => (idx !== null && idx < photos.length - 1 ? idx + 1 : idx));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showLightbox, photos.length]);

  return (
    <div>
      {/* Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: '4px',
        borderRadius: 'var(--radius-md)',
        overflow: 'hidden',
      }}>
        {photos.map((photo, i) => {
          const isVid = isVideoUrl(photo.url);
          return (
            <div
              key={photo.id}
              onClick={() => setLightboxIndex(i)}
              className="stagger-item"
              style={{
                aspectRatio: '1',
                background: isVid ? '#000' : `url(${photo.url})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                cursor: 'pointer',
                transition: 'opacity 0.2s',
                position: 'relative',
                overflow: 'hidden',
              }}
              onMouseOver={e => e.currentTarget.style.opacity = '0.8'}
              onMouseOut={e => e.currentTarget.style.opacity = '1'}
            >
              {isVid && (
                <>
                  <video src={photo.url} muted playsInline preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.28)', pointerEvents: 'none' }}>
                    <Play size={22} color="#FFFFFF" weight="fill" />
                  </div>
                </>
              )}
            </div>
          );
        })}

        {/* Upload tile */}
        {canUpload && (
          <div
            onClick={() => !isUploading && fileInputRef.current?.click()}
            style={{
              aspectRatio: '1',
              background: 'rgba(255,255,255,0.03)',
              border: '1px dashed rgba(255,255,255,0.1)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              cursor: isUploading ? 'wait' : 'pointer',
              color: 'var(--slate-400)',
              transition: 'background 0.2s',
            }}
            onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.06)'}
            onMouseOut={e => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
          >
            {isUploading ? (
              <div className="skeleton" style={{ width: '24px', height: '24px', borderRadius: '50%' }} />
            ) : (
              <>
                <Plus size={20} color="var(--teal-400)" />
                <span style={{ fontSize: '0.65rem', fontWeight: 500 }}>Add</span>
              </>
            )}
          </div>
        )}
      </div>

      <input
        type="file"
        accept="image/*,video/*"
        multiple
        ref={fileInputRef}
        onChange={handleUpload}
        style={{ display: 'none' }}
      />

      {photos.length === 0 && !canUpload && (
        <p style={{ color: 'var(--slate-500)', fontSize: '0.85rem', textAlign: 'center', padding: '20px 0' }}>
          No photos or videos yet.
        </p>
      )}

      {/* Lightbox */}
      <BaseModal
        isOpen={showLightbox}
        onClose={() => setLightboxIndex(null)}
        variant="lightbox"
        closedby="any"
        ariaLabel="Community photo gallery viewer"
      >
        {showLightbox && (
          <div
            style={{
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px',
              maxWidth: 'calc(100vw - 32px)',
              padding: '8px',
            }}
          >
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <span style={{ color: 'rgba(244, 241, 234, 0.85)', fontSize: '0.82rem', fontWeight: 700 }}>
                {lightboxIndex + 1} / {photos.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close photo viewer"
                className="interactive-press"
                style={{
                  background: 'rgba(255, 255, 255, 0.16)',
                  border: '1px solid rgba(255, 255, 255, 0.25)',
                  color: '#FFFFFF',
                  width: '44px',
                  height: '44px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {isVideoUrl(photos[lightboxIndex].url) ? (
                <video
                  key={photos[lightboxIndex].url}
                  src={photos[lightboxIndex].url}
                  controls
                  autoPlay
                  playsInline
                  style={{
                    maxWidth: 'min(92vw, 880px)',
                    maxHeight: '76dvh',
                    borderRadius: '14px',
                    background: '#000',
                  }}
                />
              ) : (
                <img
                  src={photos[lightboxIndex].url}
                  alt={photos[lightboxIndex].caption || 'Community photo'}
                  style={{
                    maxWidth: 'min(92vw, 880px)',
                    maxHeight: '76dvh',
                    borderRadius: '14px',
                    objectFit: 'contain',
                    display: 'block',
                  }}
                />
              )}

              {lightboxIndex > 0 && (
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={() => setLightboxIndex(lightboxIndex - 1)}
                  style={{
                    position: 'absolute',
                    left: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'rgba(0, 0, 0, 0.6)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    color: '#FFFFFF',
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <ChevronLeft size={22} />
                </button>
              )}
              {lightboxIndex < photos.length - 1 && (
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={() => setLightboxIndex(lightboxIndex + 1)}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'rgba(0, 0, 0, 0.6)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    color: '#FFFFFF',
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <ChevronRight size={22} />
                </button>
              )}
            </div>

            {photos[lightboxIndex].caption && (
              <div
                style={{
                  background: 'rgba(18, 18, 18, 0.8)',
                  padding: '8px 16px',
                  borderRadius: '10px',
                  color: '#F4F1EA',
                  fontSize: '0.88rem',
                  textAlign: 'center',
                  maxWidth: '520px',
                }}
              >
                {photos[lightboxIndex].caption}
              </div>
            )}
          </div>
        )}
      </BaseModal>
    </div>
  );
}
