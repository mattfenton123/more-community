"use client";
import { useState, useRef, useEffect, useCallback } from 'react';
import {
  MagnifyingGlassPlus as ZoomIn,
  MagnifyingGlassMinus as ZoomOut,
  ArrowCounterClockwise as RotateCcw,
  Check,
  ArrowsOutCardinal as Move,
  DeviceMobile,
  Monitor,
  FrameCorners,
  Sparkle,
  SpinnerGap,
} from '@phosphor-icons/react';
import BaseModal from './ui/BaseModal';
import { supabase } from '../lib/supabaseClient';

/**
 * Live pixel-accurate mini preview box showing how the current crop will look
 * on Mobile Cards (16:9) vs Wide Desktop Banners (~2.35:1) in real time.
 */
function ViewportPreviewCard({
  label,
  icon,
  previewAspect,
  cropAspect,
  resolvedSrc,
  imgSize,
  frameSize,
  totalScale,
  offset,
  badgeText,
  focusTopRatio = 0.5,
}) {
  const boxRef = useRef(null);
  const [boxWidth, setBoxWidth] = useState(180);

  useEffect(() => {
    const measure = () => {
      if (!boxRef.current) return;
      const w = boxRef.current.getBoundingClientRect().width;
      if (w > 0) setBoxWidth(w);
    };
    measure();
    const rafId = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measure);
    };
  }, [resolvedSrc]);

  const hasDims = imgSize.width > 0 && imgSize.height > 0 && frameSize.width > 0 && frameSize.height > 0;
  // Scale factor so the exported 16:9 crop matches the preview width (cover mode)
  const previewHeight = boxWidth / previewAspect;
  const exportedHeightAtBoxWidth = boxWidth / cropAspect;
  const coverScale = Math.max(boxWidth / frameSize.width, previewHeight / frameSize.height);

  // Align vertically using focusTopRatio (e.g., 0.35 matches CSS object-position: center 35%)
  const extraHeight = Math.max(0, exportedHeightAtBoxWidth - previewHeight);
  const verticalShiftPx = previewAspect > cropAspect ? (0.5 - focusTopRatio) * extraHeight : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
          fontSize: '0.68rem',
          fontWeight: 700,
          color: 'var(--ink-secondary)',
          letterSpacing: '0.02em',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          {icon} {label}
        </span>
        <span style={{ color: 'var(--ink-muted)', fontWeight: 600 }}>
          {previewAspect >= 2 ? 'Wide' : '16:9'}
        </span>
      </div>
      <div
        ref={boxRef}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: `${previewAspect}`,
          borderRadius: '10px',
          overflow: 'hidden',
          background: '#111111',
          border: '1px solid var(--hairline-border-strong)',
        }}
      >
        {hasDims && resolvedSrc && (
          <img
            src={resolvedSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              width: `${imgSize.width * totalScale * coverScale}px`,
              height: `${imgSize.height * totalScale * coverScale}px`,
              maxWidth: 'none',
              maxHeight: 'none',
              transform: `translate(calc(-50% + ${offset.x * coverScale}px), calc(-50% + ${offset.y * coverScale + verticalShiftPx}px))`,
              pointerEvents: 'none',
            }}
          />
        )}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to top, rgba(15,15,18,0.42) 0%, transparent 45%)',
            pointerEvents: 'none',
          }}
        />
        {badgeText && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '6px',
              left: '6px',
              padding: '2px 6px',
              borderRadius: '999px',
              background: 'rgba(20, 18, 15, 0.78)',
              color: '#FFFFFF',
              fontSize: '0.58rem',
              fontWeight: 700,
              pointerEvents: 'none',
            }}
          >
            {badgeText}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Interactive Dual-Viewport Image Crop & Reposition Modal.
 * Standardizes covers to crisp 16:9 (1600×900) while showing an interactive
 * Mobile + Desktop safe-zone guide and live side-by-side device previews
 * so faces and subjects fit cleanly on both phones and widescreen monitors.
 */
export default function ImageCropModal({
  isOpen,
  imageSrc,
  fileName = 'cover.jpg',
  aspectRatio = 16 / 9,
  title = 'Crop & Position Cover Photo',
  subtitle = 'Drag & zoom — keep faces or key details inside the dashed safe zone so it fits both Mobile & Desktop',
  showViewportPreviews = true,
  autoFitOnMismatch = true,
  onCancel,
  onConfirm,
}) {
  const [mounted, setMounted] = useState(false);
  const [imgSize, setImgSize] = useState({ width: 0, height: 0 });
  const [origMeta, setOrigMeta] = useState({ width: 0, height: 0, ratio: 0 });
  const [frameSize, setFrameSize] = useState({ width: 320, height: Math.round(320 / aspectRatio) });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [cacheNonce, setCacheNonce] = useState(0);
  const [showSafeZone, setShowSafeZone] = useState(true);

  // AI Auto-Fit state
  const [fittedSrc, setFittedSrc] = useState(null);
  const [fitMethod, setFitMethod] = useState('');
  const [isAutoFitting, setIsAutoFitting] = useState(false);
  const [fitError, setFitError] = useState('');
  const [showingFitted, setShowingFitted] = useState(false);

  const frameRef = useRef(null);
  const imgRef = useRef(null);
  const dragStartRef = useRef(null);
  const autoFitTriggeredForRef = useRef('');
  const fitAbortRef = useRef(null);
  const origBase64Ref = useRef('');

  useEffect(() => {
    setMounted(true);
  }, []);

  // Reset state when a new image opens
  useEffect(() => {
    if (!isOpen) return;
    if (fitAbortRef.current) {
      fitAbortRef.current.abort();
      fitAbortRef.current = null;
    }
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setLoadError('');
    setIsExporting(false);
    setFittedSrc(null);
    setFitMethod('');
    setIsAutoFitting(false);
    setFitError('');
    setShowingFitted(false);
    setOrigMeta({ width: 0, height: 0, ratio: 0 });
    autoFitTriggeredForRef.current = '';
    origBase64Ref.current = '';
    setCacheNonce(Date.now());
  }, [isOpen, imageSrc]);

  // Abort any in-flight AI fit on unmount / close
  useEffect(() => {
    return () => {
      if (fitAbortRef.current) {
        fitAbortRef.current.abort();
        fitAbortRef.current = null;
      }
    };
  }, []);

  // Cache-bust remote HTTP URLs so browsers fetch fresh CORS headers instead of a non-CORS cached copy
  const baseResolvedSrc =
    imageSrc && /^https?:\/\//i.test(imageSrc)
      ? `${imageSrc}${imageSrc.includes('?') ? '&' : '?'}_crop=${cacheNonce || 1}`
      : imageSrc;

  const resolvedSrc = showingFitted && fittedSrc ? fittedSrc : baseResolvedSrc;
  const isWideCover = aspectRatio >= 1.4 && showViewportPreviews;

  /**
   * Convert the loaded original <img> to a compact base64 JPEG/PNG data URL (<= 1100px)
   * and send it to /api/ai/fit-cover for automatic 16:9 widescreen expansion / logo framing.
   */
  const runAutoFit = useCallback(
    async ({ forceAi = false, mode = 'ai', imgElement = null } = {}) => {
      if (fitAbortRef.current) fitAbortRef.current.abort();
      const controller = new AbortController();
      fitAbortRef.current = controller;

      setIsAutoFitting(true);
      setFitError('');

      try {
        let imageBase64 = origBase64Ref.current;
        if (!imageBase64) {
          const sourceEl = imgElement || imgRef.current;
          if (!sourceEl || !sourceEl.naturalWidth || !sourceEl.naturalHeight) {
            throw new Error('Image is still loading — please try again in a second.');
          }
          const maxSide = 1100;
          const scale = Math.min(1, maxSide / Math.max(sourceEl.naturalWidth, sourceEl.naturalHeight));
          const cw = Math.max(1, Math.round(sourceEl.naturalWidth * scale));
          const ch = Math.max(1, Math.round(sourceEl.naturalHeight * scale));
          const tmp = document.createElement('canvas');
          tmp.width = cw;
          tmp.height = ch;
          const tctx = tmp.getContext('2d');
          tctx.drawImage(sourceEl, 0, 0, cw, ch);
          imageBase64 = tmp.toDataURL('image/jpeg', 0.9);
          origBase64Ref.current = imageBase64;
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();
        const token = session?.access_token;

        if (!token) {
          throw new Error('Sign in to use AI Auto-Fit.');
        }

        const res = await fetch('/api/ai/fit-cover', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            imageBase64,
            mode,
            forceAi,
          }),
        });

        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload?.dataUrl) {
          throw new Error(payload?.error || 'Could not auto-fit image right now.');
        }

        if (controller.signal.aborted) return;

        setFittedSrc(payload.dataUrl);
        setFitMethod(payload.method || 'ai');
        setShowingFitted(true);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setFitError(err?.message || 'Auto-fit unavailable — you can still drag & zoom manually.');
      } finally {
        if (fitAbortRef.current === controller) {
          fitAbortRef.current = null;
        }
        setIsAutoFitting(false);
      }
    },
    []
  );

  // Measure responsive crop frame
  useEffect(() => {
    if (!isOpen) return;
    const measure = () => {
      if (!frameRef.current) return;
      const rect = frameRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setFrameSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const rafId = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measure);
    };
  }, [isOpen, aspectRatio]);

  // Base cover scale so image fills frame completely at zoom === 1
  const baseScale =
    imgSize.width > 0 && imgSize.height > 0 && frameSize.width > 0 && frameSize.height > 0
      ? Math.max(frameSize.width / imgSize.width, frameSize.height / imgSize.height)
      : 1;

  const totalScale = baseScale * zoom;

  const clampOffset = useCallback(
    (nextX, nextY, targetZoom = zoom) => {
      if (!imgSize.width || !imgSize.height || !frameSize.width || !frameSize.height) {
        return { x: 0, y: 0 };
      }
      const s = baseScale * targetZoom;
      const renderedW = imgSize.width * s;
      const renderedH = imgSize.height * s;
      const maxX = Math.max(0, (renderedW - frameSize.width) / 2);
      const maxY = Math.max(0, (renderedH - frameSize.height) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [imgSize.width, imgSize.height, frameSize.width, frameSize.height, baseScale, zoom]
  );

  // Re-clamp offset when zoom or frame size changes
  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom));
  }, [zoom, clampOffset]);

  const handlePointerDown = (e) => {
    e.preventDefault();
    if (frameRef.current?.setPointerCapture) {
      try {
        frameRef.current.setPointerCapture(e.pointerId);
      } catch {}
    }
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!isDragging || !dragStartRef.current) return;
    e.preventDefault();
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset(clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy));
  };

  const handlePointerUp = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    dragStartRef.current = null;
    if (frameRef.current?.releasePointerCapture) {
      try {
        frameRef.current.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setZoom((z) => Number(Math.max(1, Math.min(3, z + delta)).toFixed(2)));
  };

  const handleConfirm = async () => {
    const imgEl = imgRef.current;
    if (!imgEl || !imgSize.width || !imgSize.height || isExporting) return;

    setIsExporting(true);
    try {
      const outputWidth = 1600;
      const outputHeight = Math.round(outputWidth / aspectRatio);
      const canvas = document.createElement('canvas');
      canvas.width = outputWidth;
      canvas.height = outputHeight;
      const ctx = canvas.getContext('2d');

      // Map visible crop box back into source image pixel coordinates
      const visibleSrcW = frameSize.width / totalScale;
      const visibleSrcH = frameSize.height / totalScale;
      const centerSrcX = imgSize.width / 2 - offset.x / totalScale;
      const centerSrcY = imgSize.height / 2 - offset.y / totalScale;
      const sx = Math.max(0, Math.min(imgSize.width - visibleSrcW, centerSrcX - visibleSrcW / 2));
      const sy = Math.max(0, Math.min(imgSize.height - visibleSrcH, centerSrcY - visibleSrcH / 2));

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imgEl, sx, sy, visibleSrcW, visibleSrcH, 0, 0, outputWidth, outputHeight);

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Could not export cropped image'))),
          'image/jpeg',
          0.9
        );
      });

      const cleanName = String(fileName || 'cover.jpg').replace(/\.[^/.]+$/, '') + '-cropped.jpg';
      const croppedFile = new File([blob], cleanName, { type: 'image/jpeg' });
      const previewUrl = canvas.toDataURL('image/jpeg', 0.86);
      onConfirm?.(croppedFile, previewUrl);
    } catch (err) {
      console.error('Image crop export error:', err);
      setLoadError('Could not crop this photo (try uploading a fresh image from your device).');
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen || !imageSrc || !mounted) return null;

  const isAspectMismatch =
    origMeta.ratio > 0 && (origMeta.ratio < 1.38 || origMeta.ratio > 2.15 || origMeta.width < 520);

  return (
    <BaseModal
      isOpen={Boolean(isOpen && imageSrc)}
      onClose={onCancel}
      size="md"
      closedby={isExporting ? 'none' : 'any'}
      preventClose={isExporting}
      title={title}
      subtitle={subtitle}
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            disabled={isExporting}
            className="btn btn-outline interactive-press"
            style={{
              padding: '10px 16px',
              minHeight: '42px',
              borderRadius: '11px',
              fontSize: '0.86rem',
              fontWeight: 700,
              borderColor: 'var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isExporting || isAutoFitting || Boolean(loadError) || !imgSize.width}
            onClick={handleConfirm}
            className="btn btn-primary interactive-press"
            style={{
              padding: '10px 20px',
              minHeight: '42px',
              borderRadius: '11px',
              fontSize: '0.86rem',
              fontWeight: 800,
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              opacity: isExporting || isAutoFitting || Boolean(loadError) || !imgSize.width ? 0.55 : 1,
            }}
          >
            <Check size={15} /> {isExporting ? 'Applying...' : isAutoFitting ? 'Auto-Fitting...' : 'Apply Crop'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {/* Safe-zone + AI Auto-Fit action strip */}
        {isWideCover && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
              Exported at <strong>16:9 HD (1600×900)</strong> for Mobile &amp; Desktop
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {showingFitted && fittedSrc ? (
                <>
                  <button
                    type="button"
                    disabled={isAutoFitting}
                    onClick={() => {
                      setShowingFitted(false);
                      setZoom(1);
                      setOffset({ x: 0, y: 0 });
                    }}
                    className="interactive-press"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      border: '1px solid var(--hairline-border-strong)',
                      background: 'var(--surface-elevated)',
                      color: 'var(--ink-secondary)',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <RotateCcw size={11} /> Use Original
                  </button>
                  {fitMethod !== 'ai' && (
                    <button
                      type="button"
                      disabled={isAutoFitting}
                      onClick={() => runAutoFit({ forceAi: true })}
                      className="interactive-press"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        border: '1px solid rgba(235, 87, 56, 0.4)',
                        background: 'var(--brand-accent-soft)',
                        color: 'var(--brand-accent)',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <Sparkle size={11} weight="fill" /> Try AI Expand
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  disabled={isAutoFitting || !imgSize.width}
                  onClick={() => {
                    if (fittedSrc) {
                      setShowingFitted(true);
                      setZoom(1);
                      setOffset({ x: 0, y: 0 });
                    } else {
                      runAutoFit({ forceAi: false });
                    }
                  }}
                  className="interactive-press"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    border: '1px solid rgba(235, 87, 56, 0.45)',
                    background: 'var(--brand-accent-soft)',
                    color: 'var(--brand-accent)',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: isAutoFitting ? 'wait' : 'pointer',
                    opacity: isAutoFitting ? 0.7 : 1,
                  }}
                >
                  <Sparkle size={12} weight="fill" /> {isAutoFitting ? 'AI Fitting...' : 'AI Auto-Fit 16:9'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSafeZone((v) => !v)}
                className="interactive-press"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  border: showSafeZone
                    ? '1px solid rgba(235, 87, 56, 0.45)'
                    : '1px solid var(--hairline-border-strong)',
                  background: showSafeZone ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                  color: showSafeZone ? 'var(--brand-accent)' : 'var(--ink-muted)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <FrameCorners size={12} /> {showSafeZone ? 'Safe Zone On' : 'Safe Zone Off'}
              </button>
            </div>
          </div>
        )}

        {/* Live AI Auto-Fit status banner */}
        {isWideCover && (isAutoFitting || (showingFitted && fittedSrc) || fitError) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              padding: '9px 12px',
              borderRadius: '11px',
              background: isAutoFitting
                ? 'rgba(235, 87, 56, 0.10)'
                : fitError
                  ? 'rgba(245, 158, 11, 0.12)'
                  : 'rgba(16, 185, 129, 0.11)',
              border: isAutoFitting
                ? '1px solid rgba(235, 87, 56, 0.3)'
                : fitError
                  ? '1px solid rgba(245, 158, 11, 0.3)'
                  : '1px solid rgba(16, 185, 129, 0.3)',
              fontSize: '0.75rem',
              lineHeight: 1.35,
              color: 'var(--ink-primary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              {isAutoFitting ? (
                <SpinnerGap size={15} color="var(--brand-accent)" style={{ flexShrink: 0, animation: 'spin 1s linear infinite' }} />
              ) : (
                <Sparkle
                  size={15}
                  weight="fill"
                  color={fitError ? '#f59e0b' : '#10b981'}
                  style={{ flexShrink: 0 }}
                />
              )}
              <span>
                {isAutoFitting
                  ? isAspectMismatch
                    ? 'Image shape doesn’t fit widescreen cards — AI is auto-fitting it cleanly for Mobile & Desktop...'
                    : 'AI is expanding your cover cleanly to 16:9...'
                  : fitError
                    ? fitError
                    : fitMethod === 'ai'
                      ? 'AI expanded this photo to 16:9 so nothing gets cropped on Mobile or Desktop.'
                      : fitMethod === 'smart_logo_fit'
                        ? 'Auto-framed your logo/graphic cleanly inside the Mobile & Desktop safe zone.'
                        : 'Auto-fitted to 16:9 so the full image stays visible on Mobile & Desktop.'}
              </span>
            </div>
            {isAutoFitting && (
              <button
                type="button"
                onClick={() => {
                  if (fitAbortRef.current) fitAbortRef.current.abort();
                  setIsAutoFitting(false);
                }}
                style={{
                  flexShrink: 0,
                  padding: '3px 8px',
                  borderRadius: '8px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-card)',
                  color: 'var(--ink-secondary)',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Skip
              </button>
            )}
          </div>
        )}

        {/* Interactive Drag & Zoom Crop Frame */}
        <div
          ref={frameRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: `${aspectRatio}`,
            borderRadius: '16px',
            overflow: 'hidden',
            background: '#111111',
            border: '2px solid var(--brand-accent)',
            cursor: isDragging ? 'grabbing' : 'grab',
            touchAction: 'none',
            userSelect: 'none',
            WebkitUserSelect: 'none',
          }}
        >
          <img
            ref={imgRef}
            src={resolvedSrc}
            alt="Crop preview"
            crossOrigin={imageSrc && /^https?:\/\//i.test(imageSrc) ? 'anonymous' : undefined}
            draggable={false}
            onLoad={(e) => {
              const nw = e.currentTarget.naturalWidth || 0;
              const nh = e.currentTarget.naturalHeight || 0;
              setImgSize({ width: nw, height: nh });
              setLoadError('');

              // Detect aspect-ratio mismatch on original image & automatically run AI Auto-Fit once
              if (!showingFitted && nw > 0 && nh > 0) {
                const ratio = Number((nw / nh).toFixed(2));
                setOrigMeta({ width: nw, height: nh, ratio });
                const needsFit = isWideCover && autoFitOnMismatch && (ratio < 1.38 || ratio > 2.15 || nw < 520);
                if (needsFit && autoFitTriggeredForRef.current !== baseResolvedSrc) {
                  autoFitTriggeredForRef.current = baseResolvedSrc;
                  runAutoFit({ forceAi: false, imgElement: e.currentTarget });
                }
              }
            }}
            onError={() => {
              setLoadError('Could not load image for cropping. Please select a photo from your device.');
            }}
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              width: imgSize.width ? `${imgSize.width * totalScale}px` : '100%',
              height: imgSize.height ? `${imgSize.height * totalScale}px` : '100%',
              maxWidth: 'none',
              maxHeight: 'none',
              transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              pointerEvents: 'none',
            }}
          />

          {/* Subtle rule-of-thirds framing grid */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.18) 1px, transparent 1px)',
              backgroundSize: '33.333% 33.333%',
              opacity: isDragging ? 0.8 : 0.28,
              transition: 'opacity 0.18s ease',
            }}
          />

          {/* Mobile & Desktop Safe-Zone Guide Box */}
          {isWideCover && showSafeZone && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: '10%',
                bottom: '14%',
                left: '9%',
                right: '9%',
                border: '1.5px dashed rgba(244, 241, 234, 0.85)',
                borderRadius: '10px',
                boxShadow: '0 0 0 9999px rgba(10, 9, 8, 0.24)',
                pointerEvents: 'none',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '6px',
                  left: '8px',
                  padding: '2px 7px',
                  borderRadius: '999px',
                  background: 'rgba(18, 17, 15, 0.72)',
                  color: '#F4F1EA',
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  letterSpacing: '0.02em',
                }}
              >
                Safe on Mobile &amp; Desktop
              </span>
            </div>
          )}

          {/* Drag hint pill */}
          {!isDragging && (
            <div
              style={{
                position: 'absolute',
                bottom: '10px',
                left: '50%',
                transform: 'translateX(-50%)',
                pointerEvents: 'none',
                background: 'rgba(15, 15, 18, 0.76)',
                backdropFilter: 'blur(6px)',
                color: '#FFFFFF',
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '5px 11px',
                borderRadius: '999px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                whiteSpace: 'nowrap',
              }}
            >
              <Move size={12} /> Drag to reposition
            </div>
          )}
        </div>

        {loadError && (
          <div
            style={{
              padding: '9px 12px',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#ef4444',
              fontSize: '0.78rem',
              fontWeight: 600,
            }}
          >
            {loadError}
          </div>
        )}

        {/* Zoom Controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '10px 12px',
            borderRadius: '12px',
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border)',
          }}
        >
          <button
            type="button"
            onClick={() => setZoom((z) => Number(Math.max(1, z - 0.15).toFixed(2)))}
            aria-label="Zoom out"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--ink-secondary)',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
            }}
          >
            <ZoomOut size={17} />
          </button>
          <input
            type="range"
            min="1"
            max="3"
            step="0.02"
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            aria-label="Zoom image"
            style={{ flex: 1, accentColor: 'var(--brand-accent)', cursor: 'pointer' }}
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Number(Math.min(3, z + 0.15).toFixed(2)))}
            aria-label="Zoom in"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--ink-secondary)',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
            }}
          >
            <ZoomIn size={17} />
          </button>
          <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-muted)', minWidth: '34px', textAlign: 'right' }}>
            {zoom.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            title="Reset position & zoom"
            style={{
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '8px',
              color: 'var(--ink-secondary)',
              padding: '5px 8px',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <RotateCcw size={12} /> Reset
          </button>
        </div>

        {/* Live Side-by-Side Mobile & Desktop Previews */}
        {isWideCover && imgSize.width > 0 && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              display: 'grid',
              gridTemplateColumns: '1fr 1.2fr',
              gap: '12px',
              alignItems: 'end',
            }}
          >
            <ViewportPreviewCard
              label="Mobile Card"
              icon={<DeviceMobile size={13} color="var(--brand-accent)" />}
              previewAspect={16 / 9}
              cropAspect={aspectRatio}
              resolvedSrc={resolvedSrc}
              imgSize={imgSize}
              frameSize={frameSize}
              totalScale={totalScale}
              offset={offset}
              badgeText="Card View"
              focusTopRatio={0.35}
            />
            <ViewportPreviewCard
              label="Desktop Banner"
              icon={<Monitor size={13} color="var(--brand-secondary)" />}
              previewAspect={21 / 9}
              cropAspect={aspectRatio}
              resolvedSrc={resolvedSrc}
              imgSize={imgSize}
              frameSize={frameSize}
              totalScale={totalScale}
              offset={offset}
              badgeText="Header View"
              focusTopRatio={0.35}
            />
          </div>
        )}
      </div>
    </BaseModal>
  );
}
