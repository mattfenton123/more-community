"use client";
import React, { useState, useRef, useEffect } from 'react';
import { Microphone as Mic, Square, CircleNotch as Loader2, X } from '@phosphor-icons/react';
import { supabase } from '../lib/supabaseClient';
import { useToast } from './Toast';

/**
 * Unified 1-tap Voice-to-Text microphone button (used in Chat, Event Studio, Events & AI Assistant).
 * Records audio via MediaRecorder (iOS Safari mp4 + Chrome/Android webm), supports Cancel,
 * and transcribes via authenticated /api/ai/transcribe (UK English Gemini Flash).
 */
export default function VoiceMicButton({
  onTranscript,
  contextHint = '',
  disabled = false,
  label = '',
  size = 'default', // 'default' | 'sm'
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const cancelledRef = useRef(false);
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          cancelledRef.current = true;
          mediaRecorderRef.current.stop();
        }
      } catch {}
      try {
        streamRef.current?.getTracks()?.forEach((t) => t.stop());
      } catch {}
    };
  }, []);

  const stopRecording = (discard = false) => {
    cancelledRef.current = Boolean(discard);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {}
    setIsRecording(false);
  };

  const startRecording = async () => {
    if (disabled || isTranscribing) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast.info('Voice not supported', 'Your browser does not support voice recording.');
      return;
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session?.access_token) {
        toast.info('Sign in required', 'Sign in to use voice-to-text dictation.');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      cancelledRef.current = false;

      const preferredMimes = [
        'audio/mp4',
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime = preferredMimes.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        try {
          stream.getTracks().forEach((t) => t.stop());
        } catch {}
        const wasCancelled = cancelledRef.current;
        const blob = new Blob(chunksRef.current, { type: chosenMime || 'audio/webm' });
        chunksRef.current = [];
        if (wasCancelled) return;

        if (blob.size < 200) {
          toast.info('Too short', 'Speak for at least a second before stopping.');
          return;
        }
        setIsTranscribing(true);
        try {
          const { data: latestSession } = await supabase.auth.getSession();
          const token = latestSession?.session?.access_token;
          if (!token) {
            throw new Error('Please sign in again to transcribe voice.');
          }

          const formData = new FormData();
          const ext = (chosenMime || '').includes('mp4') ? 'm4a' : 'webm';
          formData.append('audio', blob, `voice-note.${ext}`);
          if (contextHint) formData.append('context', contextHint);

          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
            },
            body: formData,
          });
          const data = await res.json();
          if (!res.ok || !data?.text) {
            throw new Error(data?.error || 'Could not hear clearly — try again.');
          }
          onTranscript?.(data.text);
        } catch (err) {
          toast.error('Voice transcription failed', err?.message || 'Please try again.');
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setElapsedSec(0);
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => {
          if (prev >= 59) {
            stopRecording(false);
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      toast.error(
        'Microphone permission needed',
        err?.name === 'NotAllowedError'
          ? 'Allow microphone access in your browser settings to use voice input.'
          : 'Could not start microphone.'
      );
    }
  };

  const formatTimer = (sec) => `0:${String(sec).padStart(2, '0')}`;
  const isSmall = size === 'sm';

  if (isRecording) {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
        <button
          type="button"
          onClick={() => stopRecording(true)}
          aria-label="Cancel voice recording"
          title="Discard recording"
          className="interactive-press"
          style={{
            width: isSmall ? '26px' : '32px',
            height: isSmall ? '26px' : '32px',
            borderRadius: '50%',
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border-strong)',
            color: 'var(--ink-secondary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={isSmall ? 12 : 14} />
        </button>
        <button
          type="button"
          onClick={() => stopRecording(false)}
          aria-label="Stop voice recording"
          title="Tap to finish & transcribe"
          className="interactive-press"
          style={{
            height: isSmall ? '28px' : '36px',
            padding: isSmall ? '0 9px' : '0 11px',
            borderRadius: '999px',
            background: '#DC2626',
            color: '#FFFFFF',
            border: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: isSmall ? '0.7rem' : '0.75rem',
            fontWeight: 800,
            cursor: 'pointer',
            flexShrink: 0,
            boxShadow: '0 0 0 3px rgba(220, 38, 38, 0.22)',
          }}
        >
          <Square size={isSmall ? 10 : 12} color="#FFFFFF" weight="fill" />
          <span>{formatTimer(elapsedSec)}</span>
        </button>
      </div>
    );
  }

  if (label) {
    return (
      <button
        type="button"
        disabled={disabled || isTranscribing}
        onClick={startRecording}
        aria-label={label}
        title="Tap to speak (UK English voice-to-text)"
        className="interactive-press"
        style={{
          padding: isSmall ? '4px 10px' : '7px 11px',
          borderRadius: '99px',
          border: '1px solid var(--hairline-border-strong)',
          background: 'var(--surface-card)',
          color: isTranscribing ? 'var(--brand-accent)' : 'var(--ink-primary)',
          fontSize: isSmall ? '0.72rem' : '0.76rem',
          fontWeight: 700,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          cursor: disabled || isTranscribing ? 'wait' : 'pointer',
          flexShrink: 0,
        }}
      >
        {isTranscribing ? <Loader2 size={isSmall ? 12 : 14} className="animate-spin" /> : <Mic size={isSmall ? 12 : 14} />}
        {isTranscribing ? 'Transcribing...' : label}
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled || isTranscribing}
      onClick={startRecording}
      aria-label="Dictate voice message"
      title="Tap to speak (UK English voice-to-text)"
      className="interactive-press"
      style={{
        width: isSmall ? '32px' : '36px',
        height: isSmall ? '32px' : '36px',
        borderRadius: '50%',
        background: 'transparent',
        border: 'none',
        color: isTranscribing ? 'var(--brand-accent)' : 'var(--ink-secondary)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: disabled || isTranscribing ? 'wait' : 'pointer',
        flexShrink: 0,
      }}
    >
      {isTranscribing ? <Loader2 size={isSmall ? 15 : 18} className="animate-spin" /> : <Mic size={isSmall ? 16 : 19} />}
    </button>
  );
}
