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
  CornersOut,
  CornersIn,
} from '@phosphor-icons/react';
import BaseModal from './ui/BaseModal';
import { supabase } from '../lib/supabaseClient';

const DESKTOP_HEADER_ASPECT = 2.32; // Matches 1160px x 500px desktop community & event headers

/**
 * Live pixel-accurate mini preview box showing how the exported 16:9 cover
 * will render on Mobile & Listing Cards (16:9) vs Desktop Page Headers (~2.32:1).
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
  fitMode,
  badgeText,
  focusTopRatio = 0.5,
}) {
  const boxRef = useRef(null);
  const [boxWidth, setBoxWidth] = useState(0);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth || el.getBoundingClientRect().width;
      if (w > 0) setBoxWidth(w);
    };
    measure();
    const rafId = requestAnimationFrame(measure);
    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [resolvedSrc]);

  const hasDims =
    boxWidth > 0 &&
    imgSize.width > 0 &&
    imgSize.height > 0 &&
    frameSize.width > 0 &&
    frameSize.height > 0;

  // Map the exact exported 16:9 crop box into this preview box using CSS cover at focusTopRatio
  const previewHeight = boxWidth > 0 ? boxWidth / previewAspect : 0;
  const exportedHeightAtBoxWidth = boxWidth > 0 ? boxWidth / cropAspect : 0;
  const coverScale = hasDims
    ? Math.max(boxWidth / frameSize.width, previewHeight / frameSize.height)
    : 1;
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
          {previewAspect >= 2 ? 'Header' : '16:9'}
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
          <>
            {fitMode === 'fit' && (
              <img
                src={resolvedSrc}
                alt=""
                aria-hidden="true"
                draggable={false}
                style={{
                  position: 'absolute',
                  inset: '-10px',
                  width: 'calc(100% + 20px)',
                  height: 'calc(100% + 20px)',
                  objectFit: 'cover',
                  objectPosition: 'center center',
                  filter: 'blur(10px) brightness(0.62) saturate(1.15)',
                  pointerEvents: 'none',
                }}
              />
            )}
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
          </>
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
 * Standardizes community & event covers to 16:9 HD (1600x900) with accurate
 * ResizeObserver frame tracking, mobile pinch-to-zoom, Fill vs Fit Whole Photo modes,
 * optional AI Auto-Fit, and pixel-accurate Mobile Card + Desktop Header previews.
 */
export default function ImageCropModal({
  isOpen,
  imageSrc,
  fileName = 'cover.jpg',
  aspectRatio = 16 / 9,
  title = 'Crop & Position Cover Photo',
  subtitle = 'Drag & zoom — keep faces or key details inside the dashed safe zone so it fits both Mobile & Desktop',
  showViewportPreviews = true,
  autoFitOnMismatch = false,
  onCancel,
  onConfirm,
}) {
  const [imgSize, setImgSize] = useState({ width: 0, height: 0 });
  const [origMeta, setOrigMeta] = useState({ width: 0, height: 0, ratio: 0 });
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [fitMode, setFitMode] = useState('fill'); // 'fill' (cover crop) | 'fit' (whole image + blurred backdrop)
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [cacheNonce, setCacheNonce] = useState(0);
  const [showSafeZone, setShowSafeZone] = useState(true);

  // Optional AI Auto-Fit state
  const [fittedSrc, setFittedSrc] = useState(null);
  const [fitMethod, setFitMethod] = useState('');
  const [isAutoFitting, setIsAutoFitting] = useState(false);
  const [fitError, setFitError] = useState('');
  const [showingFitted, setShowingFitted] = useState(false);

  const frameRef = useRef(null);
  const imgRef = useRef(null);
  const dragStartRef = useRef(null);
  const pointersRef = useRef(new Map());
  const pinchStartRef = useRef(null);
  const autoFitTriggeredForRef = useRef('');
  const fitAbortRef = useRef(null);
  const origBase64Ref = useRef('');

  // Reset state whenever modal opens with a new image
  useEffect(() => {
    if (!isOpen) return;
    if (fitAbortRef.current) {
      fitAbortRef.current.abort();
      fitAbortRef.current = null;
    }
    setImgSize({ width: 0, height: 0 });
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setFitMode('fill');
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
    pointersRef.current.clear();
    pinchStartRef.current = null;
    dragStartRef.current = null;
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

  const isRemoteHttp = Boolean(imageSrc && /^https?:\/\//i.test(imageSrc));
  const isSameOriginRemote = (() => {
    if (!isRemoteHttp || typeof window === 'undefined') return false;
    try {
      return new URL(imageSrc).origin === window.location.origin;
    } catch {
      return false;
    }
  })();

  // Route cross-origin HTTP(S) images through our same-origin /api/image-proxy
  // so external CDNs without CORS headers (e.g. icebreakers.uk, Squarespace, Wix)
  // load cleanly into HTML5 Canvas for dragging, zooming & cropping without SecurityError.
  const baseResolvedSrc =
    isRemoteHttp && !isSameOriginRemote
      ? `/api/image-proxy?url=${encodeURIComponent(imageSrc)}&_crop=${cacheNonce || 1}`
      : imageSrc;

  const resolvedSrc = showingFitted && fittedSrc ? fittedSrc : baseResolvedSrc;
  const isWideCover = aspectRatio >= 1.4 && showViewportPreviews;

  /**
   * Measure crop frame using clientWidth/clientHeight (immune to CSS dialog opening scale(0.97))
   * and keep it synced via ResizeObserver across dialog open, orientation changes, and resizes.
   */
  const measureFrame = useCallback(() => {
    const el = frameRef.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (w > 0 && h > 0) {
      setFrameSize((prev) => (Math.abs(prev.width - w) < 0.5 && Math.abs(prev.height - h) < 0.5 ? prev : { width: w, height: h }));
    }
  }, []);

  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    const el = frameRef.current;
    measureFrame();
    const raf1 = requestAnimationFrame(measureFrame);
    const raf2 = requestAnimationFrame(() => requestAnimationFrame(measureFrame));
    const timer = setTimeout(measureFrame, 260); // After dialog transition settles

    let ro;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measureFrame);
      ro.observe(el);
    }
    window.addEventListener('resize', measureFrame);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(timer);
      ro?.disconnect();
      window.removeEventListener('resize', measureFrame);
    };
  }, [isOpen, imageSrc, aspectRatio, measureFrame]);

  // Ensure cached / synchronously-decoded images immediately populate dimensions (e.g. toggling Original <-> AI)
  useEffect(() => {
    if (!isOpen || !resolvedSrc) return;
    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      measureFrame();
      setImgSize({ width: imgEl.naturalWidth, height: imgEl.naturalHeight });
      setLoadError('');
      if (!showingFitted) {
        const ratio = Number((imgEl.naturalWidth / imgEl.naturalHeight).toFixed(2));
        setOrigMeta({ width: imgEl.naturalWidth, height: imgEl.naturalHeight, ratio });
      }
    }
  }, [isOpen, resolvedSrc, showingFitted, measureFrame]);

  // Attach native non-passive wheel listener so mouse/trackpad zoom doesn't scroll the modal body
  useEffect(() => {
    const el = frameRef.current;
    if (!isOpen || !el) return;
    const onNativeWheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      setZoom((z) => Number(Math.max(1, Math.min(3, z + delta)).toFixed(2)));
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [isOpen, imageSrc]);

  /**
   * Convert the loaded original <img> to a compact base64 JPEG data URL (<= 1100px)
   * and send it to /api/ai/fit-cover for optional AI widescreen outpainting / logo framing.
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
        setFitMode('fill');
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setFitError(err?.message || 'Auto-fit unavailable — you can still drag, zoom, or use Fit Whole.');
      } finally {
        if (fitAbortRef.current === controller) {
          fitAbortRef.current = null;
        }
        setIsAutoFitting(false);
      }
    },
    []
  );

  // Base scale: 'fill' covers frame completely; 'fit' fits entire photo cleanly inside the Desktop/Mobile safe band
  const hasReadyDims = imgSize.width > 0 && imgSize.height > 0 && frameSize.width > 0 && frameSize.height > 0;
  const safeFitHeightRatio = isWideCover ? 0.76 : 1; // Leaves 12% top & bottom so Desktop Headers never clip Fit Whole
  const baseScale = hasReadyDims
    ? fitMode === 'fit'
      ? Math.min(frameSize.width / imgSize.width, (frameSize.height * safeFitHeightRatio) / imgSize.height)
      : Math.max(frameSize.width / imgSize.width, frameSize.height / imgSize.height)
    : 1;

  const totalScale = baseScale * zoom;

  const getPanLimits = useCallback(
    (targetZoom = zoom, targetFitMode = fitMode) => {
      if (!imgSize.width || !imgSize.height || !frameSize.width || !frameSize.height) {
        return { maxX: 0, maxY: 0 };
      }
      const bScale =
        targetFitMode === 'fit'
          ? Math.min(frameSize.width / imgSize.width, (frameSize.height * safeFitHeightRatio) / imgSize.height)
          : Math.max(frameSize.width / imgSize.width, frameSize.height / imgSize.height);
      const s = bScale * targetZoom;
      const renderedW = imgSize.width * s;
      const renderedH = imgSize.height * s;

      if (targetFitMode === 'fit') {
        // In Fit Whole mode, allow subtle nudging within the canvas bounds
        const maxX = Math.max(0, Math.abs(frameSize.width - renderedW) / 2);
        const maxY = Math.max(0, Math.abs(frameSize.height - renderedH) / 2);
        return { maxX, maxY };
      }

      return {
        maxX: Math.max(0, (renderedW - frameSize.width) / 2),
        maxY: Math.max(0, (renderedH - frameSize.height) / 2),
      };
    },
    [imgSize.width, imgSize.height, frameSize.width, frameSize.height, safeFitHeightRatio, zoom, fitMode]
  );

  const clampOffset = useCallback(
    (nextX, nextY, targetZoom = zoom, targetFitMode = fitMode) => {
      const { maxX, maxY } = getPanLimits(targetZoom, targetFitMode);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [getPanLimits, zoom, fitMode]
  );

  const { maxX: curMaxX, maxY: curMaxY } = getPanLimits(zoom, fitMode);
  const canDrag = curMaxX > 1 || curMaxY > 1;

  // Re-clamp offset when zoom, fitMode, or frameSize changes
  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom, fitMode));
  }, [zoom, fitMode, clampOffset]);

  const handlePointerDown = (e) => {
    if (!hasReadyDims) return;
    e.preventDefault();
    if (frameRef.current?.setPointerCapture) {
      try {
        frameRef.current.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported on synthetic events
      }
    }

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist: Math.max(1, dist), startZoom: zoom };
      dragStartRef.current = null;
      setIsDragging(true);
      return;
    }

    if (pointersRef.current.size === 1) {
      pinchStartRef.current = null;
      setIsDragging(true);
      dragStartRef.current = {
        pointerX: e.clientX,
        pointerY: e.clientY,
        startX: offset.x,
        startY: offset.y,
      };
    }
  };

  const handlePointerMove = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 2-finger mobile pinch-to-zoom
    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const nextZoom = Number(
        Math.max(1, Math.min(3, pinchStartRef.current.startZoom * (dist / pinchStartRef.current.dist))).toFixed(2)
      );
      setZoom(nextZoom);
      return;
    }

    // 1-finger / mouse drag
    if (pointersRef.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.pointerX;
      const dy = e.clientY - dragStartRef.current.pointerY;
      setOffset(clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy));
    }
  };

  const handlePointerUp = (e) => {
    pointersRef.current.delete(e.pointerId);
    if (frameRef.current?.releasePointerCapture) {
      try {
        frameRef.current.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture was already released
      }
    }

    if (pointersRef.current.size === 1) {
      // Transition smoothly from pinch back to 1-finger drag
      const remaining = Array.from(pointersRef.current.values())[0];
      pinchStartRef.current = null;
      dragStartRef.current = {
        pointerX: remaining.x,
        pointerY: remaining.y,
        startX: offset.x,
        startY: offset.y,
      };
      return;
    }

    if (pointersRef.current.size === 0) {
      setIsDragging(false);
      dragStartRef.current = null;
      pinchStartRef.current = null;
    }
  };

  const handleConfirm = async () => {
    const imgEl = imgRef.current;
    if (!imgEl || !hasReadyDims || isExporting) return;

    setIsExporting(true);
    try {
      const outputWidth = 1600;
      const outputHeight = Math.round(outputWidth / aspectRatio);
      const canvas = document.createElement('canvas');
      canvas.width = outputWidth;
      canvas.height = outputHeight;
      const ctx = canvas.getContext('2d');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (fitMode === 'fit') {
        // 1. Draw soft blurred ambient backdrop using universal downscale-upscale pass
        //    (works identically on iOS Safari where Canvas ctx.filter is unsupported)
        ctx.fillStyle = '#141311';
        ctx.fillRect(0, 0, outputWidth, outputHeight);
        const bgScale = Math.max(outputWidth / imgSize.width, outputHeight / imgSize.height) * 1.08;
        const bgW = imgSize.width * bgScale;
        const bgH = imgSize.height * bgScale;
        const blurW = 48;
        const blurH = Math.max(24, Math.round(blurW / aspectRatio));
        const blurCanvas = document.createElement('canvas');
        blurCanvas.width = blurW;
        blurCanvas.height = blurH;
        const bctx = blurCanvas.getContext('2d');
        if (bctx) {
          bctx.imageSmoothingEnabled = true;
          bctx.imageSmoothingQuality = 'high';
          const scaleToBlur = blurW / outputWidth;
          bctx.drawImage(
            imgEl,
            ((outputWidth - bgW) / 2) * scaleToBlur,
            ((outputHeight - bgH) / 2) * scaleToBlur,
            bgW * scaleToBlur,
            bgH * scaleToBlur
          );
          ctx.drawImage(blurCanvas, 0, 0, blurW, blurH, -24, -24, outputWidth + 48, outputHeight + 48);
        } else {
          ctx.drawImage(imgEl, (outputWidth - bgW) / 2, (outputHeight - bgH) / 2, bgW, bgH);
        }
        // Subtle dark scrim so the foreground photo pops cleanly on light & dark themes
        ctx.fillStyle = 'rgba(14, 13, 11, 0.42)';
        ctx.fillRect(0, 0, outputWidth, outputHeight);

        // 2. Draw crisp foreground photo at the exact preview position & scale
        const outRatio = outputWidth / frameSize.width;
        const drawW = imgSize.width * totalScale * outRatio;
        const drawH = imgSize.height * totalScale * outRatio;
        const drawX = outputWidth / 2 - drawW / 2 + offset.x * outRatio;
        const drawY = outputHeight / 2 - drawH / 2 + offset.y * outRatio;
        ctx.drawImage(imgEl, 0, 0, imgSize.width, imgSize.height, drawX, drawY, drawW, drawH);
      } else {
        // Exact cover crop mapping frame pixels directly back to source pixels
        const visibleSrcW = frameSize.width / totalScale;
        const visibleSrcH = frameSize.height / totalScale;
        const centerSrcX = imgSize.width / 2 - offset.x / totalScale;
        const centerSrcY = imgSize.height / 2 - offset.y / totalScale;
        const sx = Math.max(0, Math.min(imgSize.width - visibleSrcW, centerSrcX - visibleSrcW / 2));
        const sy = Math.max(0, Math.min(imgSize.height - visibleSrcH, centerSrcY - visibleSrcH / 2));
        ctx.drawImage(imgEl, sx, sy, visibleSrcW, visibleSrcH, 0, 0, outputWidth, outputHeight);
      }

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Could not export cropped image'))),
          'image/jpeg',
          0.91
        );
      });

      const cleanName = String(fileName || 'cover.jpg').replace(/\.[^/.]+$/, '') + '-cropped.jpg';
      const croppedFile = new File([blob], cleanName, { type: 'image/jpeg' });
      const previewUrl = canvas.toDataURL('image/jpeg', 0.88);
      onConfirm?.(croppedFile, previewUrl);
    } catch (err) {
      console.error('Image crop export error:', err);
      setLoadError('Could not export this photo (try uploading the image directly from your device).');
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen || !imageSrc) return null;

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
            disabled={isExporting || isAutoFitting || Boolean(loadError) || !hasReadyDims}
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
              opacity: isExporting || isAutoFitting || Boolean(loadError) || !hasReadyDims ? 0.55 : 1,
            }}
          >
            <Check size={15} /> {isExporting ? 'Applying...' : isAutoFitting ? 'Auto-Fitting...' : 'Apply Crop'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {/* Framing mode + AI Auto-Fit action strip */}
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
            {/* Instant Fill vs Fit Whole toggle */}
            <div
              role="group"
              aria-label="Image framing mode"
              style={{
                display: 'inline-flex',
                padding: '2px',
                borderRadius: '999px',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border-strong)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setFitMode('fill');
                  setOffset({ x: 0, y: 0 });
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  border: 'none',
                  background: fitMode === 'fill' ? 'var(--brand-accent)' : 'transparent',
                  color: fitMode === 'fill' ? '#FFFFFF' : 'var(--ink-secondary)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <CornersOut size={12} /> Fill Frame
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowingFitted(false);
                  setFitMode('fit');
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  border: 'none',
                  background: fitMode === 'fit' ? 'var(--brand-accent)' : 'transparent',
                  color: fitMode === 'fit' ? '#FFFFFF' : 'var(--ink-secondary)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <CornersIn size={12} /> Fit Whole Photo
              </button>
            </div>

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
                      <Sparkle size={11} weight="fill" /> AI Expand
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
                      setFitMode('fill');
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
                  <Sparkle size={12} weight="fill" /> {isAutoFitting ? 'AI Fitting...' : 'AI Expand'}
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
                <FrameCorners size={12} /> {showSafeZone ? 'Safe Zone' : 'Safe Zone Off'}
              </button>
            </div>
          </div>
        )}

        {/* Helpful non-blocking status banner */}
        {isWideCover && (isAutoFitting || (showingFitted && fittedSrc) || fitError || (isAspectMismatch && fitMode === 'fill' && !showingFitted)) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              padding: '8px 12px',
              borderRadius: '11px',
              background: isAutoFitting
                ? 'rgba(235, 87, 56, 0.10)'
                : fitError
                  ? 'rgba(245, 158, 11, 0.12)'
                  : showingFitted
                    ? 'rgba(16, 185, 129, 0.11)'
                    : 'var(--surface-elevated)',
              border: isAutoFitting
                ? '1px solid rgba(235, 87, 56, 0.3)'
                : fitError
                  ? '1px solid rgba(245, 158, 11, 0.3)'
                  : showingFitted
                    ? '1px solid rgba(16, 185, 129, 0.3)'
                    : '1px solid var(--hairline-border-strong)',
              fontSize: '0.74rem',
              lineHeight: 1.35,
              color: 'var(--ink-primary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              {isAutoFitting ? (
                <SpinnerGap size={15} color="var(--brand-accent)" style={{ flexShrink: 0, animation: 'spin 1s linear infinite' }} />
              ) : (
                <Sparkle
                  size={14}
                  weight="fill"
                  color={fitError ? '#f59e0b' : showingFitted ? '#10b981' : 'var(--brand-accent)'}
                  style={{ flexShrink: 0 }}
                />
              )}
              <span>
                {isAutoFitting
                  ? 'AI is expanding your photo cleanly to 16:9...'
                  : fitError
                    ? fitError
                    : showingFitted
                      ? fitMethod === 'ai'
                        ? 'AI expanded this photo to 16:9. You can still zoom or switch back to Original.'
                        : 'Auto-framed cleanly inside the Mobile & Desktop safe zone.'
                      : 'Tall or square photo — drag to choose the crop area, or tap Fit Whole Photo so nothing gets cut off.'}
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

        {/* Interactive Drag & Pinch-Zoom Crop Frame */}
        <div
          ref={frameRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: `${aspectRatio}`,
            borderRadius: '16px',
            overflow: 'hidden',
            background: '#111111',
            border: '2px solid var(--brand-accent)',
            cursor: canDrag ? (isDragging ? 'grabbing' : 'grab') : 'default',
            touchAction: 'none',
            userSelect: 'none',
            WebkitUserSelect: 'none',
          }}
        >
          {/* Ambient blurred backdrop when Fit Whole Photo is active */}
          {fitMode === 'fit' && hasReadyDims && resolvedSrc && (
            <img
              src={resolvedSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              style={{
                position: 'absolute',
                inset: '-20px',
                width: 'calc(100% + 40px)',
                height: 'calc(100% + 40px)',
                objectFit: 'cover',
                objectPosition: 'center center',
                filter: 'blur(22px) brightness(0.62) saturate(1.15)',
                pointerEvents: 'none',
              }}
            />
          )}

          <img
            ref={imgRef}
            src={resolvedSrc}
            alt="Crop preview"
            crossOrigin={isRemoteHttp && !isSameOriginRemote ? 'anonymous' : undefined}
            draggable={false}
            onLoad={(e) => {
              const nw = e.currentTarget.naturalWidth || 0;
              const nh = e.currentTarget.naturalHeight || 0;
              measureFrame();
              setImgSize({ width: nw, height: nh });
              setLoadError('');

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
              width: hasReadyDims ? `${imgSize.width * totalScale}px` : '100%',
              height: hasReadyDims ? `${imgSize.height * totalScale}px` : '100%',
              maxWidth: 'none',
              maxHeight: 'none',
              opacity: hasReadyDims ? 1 : 0,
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
              opacity: isDragging ? 0.78 : 0.25,
              transition: 'opacity 0.18s ease',
            }}
          />

          {/* Exact Desktop Header (2.32:1 @ center 50%) Safe-Zone Guide Box */}
          {isWideCover && showSafeZone && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: '12%',
                bottom: '12%',
                left: '4%',
                right: '4%',
                border: '1.5px dashed rgba(244, 241, 234, 0.85)',
                borderRadius: '10px',
                boxShadow: '0 0 0 9999px rgba(10, 9, 8, 0.22)',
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
                  background: 'rgba(18, 17, 15, 0.76)',
                  color: '#F4F1EA',
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  letterSpacing: '0.02em',
                }}
              >
                Visible on both Mobile &amp; Desktop
              </span>
            </div>
          )}

          {/* Contextual Drag / Zoom Hint Pill */}
          {!isDragging && hasReadyDims && (
            canDrag ? (
              <div
                style={{
                  position: 'absolute',
                  bottom: '10px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  pointerEvents: 'none',
                  background: 'rgba(15, 15, 18, 0.78)',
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
            ) : (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setZoom(1.25);
                }}
                style={{
                  position: 'absolute',
                  bottom: '10px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: 'rgba(15, 15, 18, 0.82)',
                  backdropFilter: 'blur(6px)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255,255,255,0.22)',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '5px 12px',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                <ZoomIn size={12} /> Already 16:9 — tap to zoom in &amp; pan
              </button>
            )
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

        {/* Live Side-by-Side Mobile Card & Desktop Header Previews */}
        {isWideCover && hasReadyDims && (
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
              label="Mobile & Cards"
              icon={<DeviceMobile size={13} color="var(--brand-accent)" />}
              previewAspect={16 / 9}
              cropAspect={aspectRatio}
              resolvedSrc={resolvedSrc}
              imgSize={imgSize}
              frameSize={frameSize}
              totalScale={totalScale}
              offset={offset}
              fitMode={fitMode}
              badgeText="Card View"
              focusTopRatio={0.5}
            />
            <ViewportPreviewCard
              label="Desktop Header"
              icon={<Monitor size={13} color="var(--brand-secondary)" />}
              previewAspect={DESKTOP_HEADER_ASPECT}
              cropAspect={aspectRatio}
              resolvedSrc={resolvedSrc}
              imgSize={imgSize}
              frameSize={frameSize}
              totalScale={totalScale}
              offset={offset}
              fitMode={fitMode}
              badgeText="Header View"
              focusTopRatio={0.5}
            />
          </div>
        )}
      </div>
    </BaseModal>
  );
}
