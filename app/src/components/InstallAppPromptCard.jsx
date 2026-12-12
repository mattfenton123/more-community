"use client";
import React, { useState, useEffect } from 'react';
import { DeviceMobile as Smartphone, DownloadSimple as Download, Share, PlusSquare, CheckCircle as CheckCircle2, X } from '@phosphor-icons/react';
import {
  getDeferredInstallPrompt,
  subscribePwaInstall,
  shouldShowInstallPrompt,
  dismissInstallPrompt,
  triggerNativeInstall,
  isIosDevice,
  isIosSafari,
} from '../lib/pwaInstall';

export default function InstallAppPromptCard({ compact = false, isLight = false }) {
  const [visible, setVisible] = useState(false);
  const [canNativeInstall, setCanNativeInstall] = useState(false);
  const [ios, setIos] = useState(false);
  const [iosSafariBrowser, setIosSafariBrowser] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const sync = () => {
      setCanNativeInstall(Boolean(getDeferredInstallPrompt()));
      setIos(isIosDevice());
      setIosSafariBrowser(isIosSafari());
      setVisible(shouldShowInstallPrompt());
    };
    sync();
    return subscribePwaInstall(sync);
  }, []);

  if (!visible && !installed) return null;

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);
    const res = await triggerNativeInstall();
    setInstalling(false);
    if (res?.outcome === 'accepted') {
      setInstalled(true);
    }
  };

  const handleDismiss = () => {
    dismissInstallPrompt();
    setVisible(false);
  };

  if (installed) {
    return (
      <div
        style={{
          marginBottom: compact ? '14px' : '18px',
          padding: '12px 14px',
          borderRadius: '14px',
          background: 'rgba(16, 185, 129, 0.12)',
          border: '1px solid rgba(16, 185, 129, 0.35)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          textAlign: 'left',
        }}
      >
        <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0 }} />
        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: isLight ? '#065f46' : '#a7f3d0' }}>
          More Community added to your home screen!
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        marginBottom: compact ? '14px' : '18px',
        padding: compact ? '12px 14px' : '14px 16px',
        borderRadius: '14px',
        background: isLight
          ? 'linear-gradient(135deg, rgba(20, 184, 166, 0.1) 0%, rgba(235, 87, 56, 0.08) 100%)'
          : 'linear-gradient(135deg, rgba(20, 184, 166, 0.12) 0%, rgba(235, 87, 56, 0.08) 100%)',
        border: isLight ? '1px solid rgba(20, 184, 166, 0.35)' : '1px solid rgba(94, 234, 212, 0.28)',
        textAlign: 'left',
        position: 'relative',
      }}
    >
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install app tip"
        style={{
          position: 'absolute',
          top: '8px',
          right: '8px',
          background: 'transparent',
          border: 'none',
          color: isLight ? '#64748b' : 'rgba(255,255,255,0.55)',
          cursor: 'pointer',
          padding: '4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <X size={14} />
      </button>

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', paddingRight: '20px' }}>
        <div
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '10px',
            background: 'rgba(235, 87, 56, 0.16)',
            border: '1px solid rgba(235, 87, 56, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#EB5738',
            flexShrink: 0,
            marginTop: '1px',
          }}
        >
          <Smartphone size={17} />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '0.84rem', fontWeight: 800, color: isLight ? '#141c24' : '#ffffff', marginBottom: '3px' }}>
            Add More Community to Your Home Screen
          </div>
          <div style={{ fontSize: '0.76rem', color: isLight ? '#475569' : '#cbd5e1', lineHeight: 1.45 }}>
            1-tap access to your Event Pass, live meetup updates, and local reminders — no app store download needed.
          </div>

          {canNativeInstall ? (
            <button
              type="button"
              onClick={handleInstall}
              disabled={installing}
              className="interactive-press"
              style={{
                marginTop: '10px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '10px',
                border: 'none',
                background: '#EB5738',
                color: '#ffffff',
                fontSize: '0.78rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              <Download size={14} /> {installing ? 'Opening...' : 'Install App (1 Tap)'}
            </button>
          ) : ios ? (
            <div
              style={{
                marginTop: '9px',
                padding: '8px 10px',
                borderRadius: '10px',
                background: isLight ? 'rgba(15,23,42,0.05)' : 'rgba(0,0,0,0.28)',
                fontSize: '0.74rem',
                color: isLight ? '#334155' : '#e2e8f0',
                lineHeight: 1.5,
              }}
            >
              {iosSafariBrowser ? (
                <>
                  <strong>On iPhone / iPad:</strong> Tap <Share size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> <strong>Share</strong> below, then tap <PlusSquare size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> <strong>Add to Home Screen</strong>.
                </>
              ) : (
                <>
                  <strong>Tip:</strong> Open this page in <strong>Safari</strong>, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
                </>
              )}
            </div>
          ) : (
            <div
              style={{
                marginTop: '8px',
                fontSize: '0.73rem',
                color: isLight ? '#475569' : '#94a3b8',
              }}
            >
              Open your browser menu (<strong>⋮</strong>) and tap <strong>Add to Home Screen</strong>.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
