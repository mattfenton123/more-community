"use client";
import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Loader2 } from 'lucide-react';
import { useToast } from './Toast';

/**
 * Compact 1-tap Voice-to-Text microphone button for chat composers.
 * Records audio via MediaRecorder (iOS Safari mp4 + Chrome/Android webm) and
 * transcribes cleanly via /api/ai/transcribe (UK English Gemini Flash).
 */
export default function VoiceMicButton({
  onTranscript,
  contextHint = '',
  disabled = false,
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {}
      try {
        streamRef.current?.getTracks()?.forEach((t) => t.stop());
      } catch {}
    };
  }, []);

  const stopRecording = () => {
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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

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
        const blob = new Blob(chunksRef.current, { type: chosenMime || 'audio/webm' });
        chunksRef.current = [];
        if (blob.size < 200) {
          toast.info('Too short', 'Hold or speak for a second before stopping.');
          return;
        }
        setIsTranscribing(true);
        try {
          const formData = new FormData();
          const ext = (chosenMime || '').includes('mp4') ? 'm4a' : 'webm';
          formData.append('audio', blob, `voice-note.${ext}`);
          if (contextHint) formData.append('context', contextHint);

          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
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
            stopRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      toast.error(
        'Microphone permission needed',
        err?.name === 'NotAllowedError'
          ? 'Allow microphone access in your browser settings to use voice messages.'
          : 'Could not start microphone.'
      );
    }
  };

  const formatTimer = (sec) => `0:${String(sec).padStart(2, '0')}`;

  if (isRecording) {
    return (
      <button
        type="button"
        onClick={stopRecording}
        aria-label="Stop voice recording"
        title="Tap to finish & transcribe"
        className="interactive-press"
        style={{
          height: '36px',
          padding: '0 11px',
          borderRadius: '999px',
          background: '#DC2626',
          color: '#FFFFFF',
          border: 'none',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '0.75rem',
          fontWeight: 800,
          cursor: 'pointer',
          flexShrink: 0,
          boxShadow: '0 0 0 3px rgba(220, 38, 38, 0.22)',
        }}
      >
        <Square size={12} fill="#FFFFFF" />
        <span>{formatTimer(elapsedSec)}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled || isTranscribing}
      onClick={startRecording}
      aria-label="Dictate voice message"
      title="Tap to speak your message (great while driving or walking)"
      className="interactive-press"
      style={{
        width: '36px',
        height: '36px',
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
      {isTranscribing ? <Loader2 size={18} className="animate-spin" /> : <Mic size={19} />}
    </button>
  );
}
