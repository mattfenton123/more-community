"use client";
import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, X, Warning as AlertTriangle, WifiSlash as WifiOff, TreeEvergreen as Trees, CheckCircle as CheckCircle2, XCircle, Info } from '@phosphor-icons/react';

export default function QRScanner({ onScan, onClose, eventTitle }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const isPausedRef = useRef(false);
  const onScanRef = useRef(onScan);
  const resumeTimerRef = useRef(null);

  const [error, setError] = useState(null);
  const [scanFeedback, setScanFeedback] = useState(null); // { status: 'success' | 'duplicate' | 'error', title, subtitle }
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [queuedCount, setQueuedCount] = useState(0);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const updateQueueCount = () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem('more_offline_checkin_queue');
      const queue = raw ? JSON.parse(raw) : [];
      setQueuedCount(Array.isArray(queue) ? queue.length : 0);
    } catch {
      setQueuedCount(0);
    }
  };

  useEffect(() => {
    updateQueueCount();
    const handleOnline = () => { setIsOffline(false); updateQueueCount(); };
    const handleOffline = () => setIsOffline(true);
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    let stream = null;
    let requestAnimationId = null;
    let isUnmounted = false;

    const tick = () => {
      if (isUnmounted) return;

      if (!isPausedRef.current) {
        const video = videoRef.current;
        const canvas = canvasRef.current;

        if (video && video.readyState === video.HAVE_ENOUGH_DATA && canvas && video.videoWidth > 0) {
          canvas.height = video.videoHeight;
          canvas.width = video.videoWidth;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });

          if (code && code.data) {
            isPausedRef.current = true;

            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              try { navigator.vibrate([80, 40, 80]); } catch {}
            }

            let payload = code.data;
            try {
              payload = JSON.parse(code.data);
            } catch {}

            let result = null;
            try {
              result = onScanRef.current ? onScanRef.current(payload) : null;
            } catch (scanErr) {
              result = { status: 'error', title: 'Scan Error', subtitle: scanErr?.message || 'Could not process QR code' };
            }

            const showResult = (res) => {
              if (isUnmounted) return;
              if (res && typeof res === 'object' && res.status) {
                setScanFeedback(res);
              } else {
                setScanFeedback({ status: 'success', title: 'Ticket Scanned', subtitle: '' });
              }
              setTimeout(updateQueueCount, 250);
              if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
              resumeTimerRef.current = setTimeout(() => {
                if (!isUnmounted) {
                  setScanFeedback(null);
                  isPausedRef.current = false;
                }
              }, 2200);
            };

            if (result && typeof result.then === 'function') {
              result.then(showResult).catch((err) =>
                showResult({ status: 'error', title: 'Scan Failed', subtitle: err?.message || 'Could not verify ticket' })
              );
            } else {
              showResult(result);
            }
          }
        }
      }

      requestAnimationId = requestAnimationFrame(tick);
    };

    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (isUnmounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', true);
          await videoRef.current.play();
          requestAnimationId = requestAnimationFrame(tick);
        }
      } catch (err) {
        console.error('Camera error:', err);
        if (!isUnmounted) {
          setError('Unable to access camera. Please check browser camera permissions.');
        }
      }
    };

    startCamera();

    return () => {
      isUnmounted = true;
      isPausedRef.current = true;
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      if (requestAnimationId) cancelAnimationFrame(requestAnimationId);
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const feedbackStyle =
    scanFeedback?.status === 'error'
      ? { bg: 'rgba(220, 38, 38, 0.92)', border: '#f87171', Icon: XCircle }
      : scanFeedback?.status === 'duplicate'
      ? { bg: 'rgba(217, 119, 6, 0.92)', border: '#fbbf24', Icon: Info }
      : { bg: 'rgba(22, 163, 74, 0.92)', border: '#4ade80', Icon: CheckCircle2 };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100001, background: 'var(--slate-950)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.65)', position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, color: 'white', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Camera size={19} /> Scan QR Ticket
          </h2>
          {eventTitle && (
            <div style={{ fontSize: '0.74rem', color: 'rgba(255,255,255,0.72)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }}>
              {eventTitle}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close scanner"
          style={{ background: 'rgba(255,255,255,0.18)', border: 'none', borderRadius: '50%', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', cursor: 'pointer', flexShrink: 0 }}
        >
          <X size={22} />
        </button>
      </div>

      {/* Offline Trail Mode Status Bar */}
      <div
        style={{
          marginTop: eventTitle ? '82px' : '70px',
          padding: '8px 16px',
          background: isOffline ? 'rgba(239, 68, 68, 0.25)' : 'rgba(217, 70, 40, 0.25)',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.78rem',
          fontWeight: 600,
          color: isOffline ? '#fca5a5' : '#F79984',
          zIndex: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {isOffline ? <WifiOff size={15} /> : <Trees size={15} />}
          <span>{isOffline ? 'Offline Mode: Check-ins Queued Locally' : 'Live Ticket Scanner'}</span>
        </div>
        {queuedCount > 0 && (
          <span
            style={{
              background: 'rgba(245, 158, 11, 0.25)',
              border: '1px solid rgba(245, 158, 11, 0.4)',
              color: '#fbbf24',
              padding: '2px 8px',
              borderRadius: '99px',
              fontSize: '0.72rem',
              fontWeight: 700,
            }}
          >
            {queuedCount} queued to sync
          </span>
        )}
      </div>

      {/* Camera Viewport */}
      <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {error ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#ef4444' }}>
            <AlertTriangle size={48} style={{ margin: '0 auto 16px' }} />
            <p>{error}</p>
          </div>
        ) : (
          <>
            <video ref={videoRef} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <canvas ref={canvasRef} style={{ display: 'none' }} />

            {/* Target Overlay */}
            <div
              style={{
                position: 'absolute',
                width: '250px',
                height: '250px',
                border: scanFeedback ? `3px solid ${feedbackStyle.border}` : '2px dashed rgba(255,255,255,0.55)',
                borderRadius: '24px',
                boxShadow: '0 0 0 4000px rgba(0,0,0,0.6)',
                transition: 'border-color 0.2s ease',
              }}
            >
              {scanFeedback && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: feedbackStyle.bg,
                    borderRadius: '21px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '16px',
                    textAlign: 'center',
                    gap: '6px',
                    color: '#FFFFFF',
                  }}
                >
                  <feedbackStyle.Icon size={34} />
                  <div style={{ fontWeight: 800, fontSize: '1.02rem', lineHeight: 1.2 }}>
                    {scanFeedback.title}
                  </div>
                  {scanFeedback.subtitle && (
                    <div style={{ fontSize: '0.8rem', opacity: 0.92, lineHeight: 1.3 }}>
                      {scanFeedback.subtitle}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div style={{ position: 'absolute', bottom: '40px', color: 'rgba(255,255,255,0.85)', fontSize: '0.9rem', background: 'rgba(0,0,0,0.55)', padding: '8px 16px', borderRadius: '99px' }}>
              Align member QR ticket within the frame
            </div>
          </>
        )}
      </div>
    </div>
  );
}
