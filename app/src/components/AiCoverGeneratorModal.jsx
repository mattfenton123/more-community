"use client";
import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X, RefreshCw, Check, Wand2, Image as ImageIcon, Palette, Type, Camera } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useToast } from './Toast';

const STYLE_OPTIONS = [
  {
    id: 'flyer',
    label: 'Flyer Poster',
    desc: 'Bold indie poster with crisp title & details',
    icon: Palette,
    defaultIncludeText: true,
  },
  {
    id: 'photo',
    label: 'Editorial Photo',
    desc: 'Warm natural photography, no text',
    icon: Camera,
    defaultIncludeText: false,
  },
  {
    id: 'illustrated',
    label: 'Illustrated',
    desc: 'Warm screenprint / gouache artwork',
    icon: ImageIcon,
    defaultIncludeText: false,
  },
  {
    id: 'minimal',
    label: 'Minimal Card',
    desc: 'Clean modern typographic banner',
    icon: Type,
    defaultIncludeText: true,
  },
];

const VIBE_SUGGESTIONS = [
  'Warm golden hour',
  'Cosy pub / evening lights',
  'Bright morning coffee vibe',
  'Live acoustic & creative energy',
  'Bold playful colours',
];

export default function AiCoverGeneratorModal({
  isOpen,
  onClose,
  eventForm = {},
  communityName = '',
  onApplyCover,
}) {
  const { toast } = useToast();
  const [style, setStyle] = useState('flyer');
  const [includeText, setIncludeText] = useState(true);
  const [headlineOverride, setHeadlineOverride] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [generatedHistory, setGeneratedHistory] = useState([]); // [{ url, style }]
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setHeadlineOverride(eventForm?.title || '');
    setErrorMsg('');
  }, [isOpen, eventForm?.title]);

  if (!isOpen || typeof document === 'undefined') return null;

  const activeGenerated = generatedHistory[selectedIdx] || null;

  const handleSelectStyle = (styleObj) => {
    setStyle(styleObj.id);
    setIncludeText(styleObj.defaultIncludeText);
  };

  const handleGenerate = async () => {
    const titleToUse = (headlineOverride || eventForm?.title || '').trim();
    if (!titleToUse && !customPrompt.trim()) {
      setErrorMsg('Enter an event title or a quick description of the vibe first.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        throw new Error('Please sign in again to use the AI Cover Helper.');
      }

      const res = await fetch('/api/ai/generate-cover', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: titleToUse,
          communityName,
          date: eventForm?.date || '',
          time: eventForm?.time || '',
          location: eventForm?.location || '',
          description: eventForm?.description || '',
          style,
          includeText,
          customPrompt: customPrompt.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || 'Could not generate image. Please try again.');
      }

      setGeneratedHistory((prev) => [{ url: data.url, style }, ...prev].slice(0, 6));
      setSelectedIdx(0);
      toast?.success('Cover Created! ✨', 'Preview it below or try another variation.');
    } catch (err) {
      const msg = err?.message || 'Could not generate cover image.';
      setErrorMsg(msg);
      toast?.error('Generation Failed', msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUseCover = () => {
    if (!activeGenerated?.url) return;
    if (typeof onApplyCover === 'function') {
      onApplyCover(activeGenerated.url);
    }
    toast?.success('Event Cover Updated! 🎨', 'Ready to publish with your new cover image.');
    onClose();
  };

  return createPortal(
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100090,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        background: 'rgba(12, 12, 12, 0.78)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '560px',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border-strong)',
          borderRadius: '24px',
          padding: '22px',
          color: 'var(--ink-primary)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.48)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '11px',
                background: 'var(--brand-accent-soft)',
                color: 'var(--brand-accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Sparkles size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.12rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                AI Event Cover Creator
              </h3>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                Designs a 16:9 flyer or hero image sized for listings &amp; event headers
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Cover Creator"
            className="interactive-press"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              color: 'var(--ink-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* 16:9 Preview Area */}
        <div
          style={{
            width: '100%',
            aspectRatio: '16 / 9',
            borderRadius: '16px',
            overflow: 'hidden',
            background: 'var(--surface-elevated)',
            border: activeGenerated ? '1.5px solid var(--brand-accent)' : '1px dashed var(--hairline-border-strong)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          {isGenerating ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', padding: '20px', textAlign: 'center' }}>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '50%',
                  background: 'var(--brand-accent-soft)',
                  color: 'var(--brand-accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Wand2 size={20} />
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--ink-primary)' }}>
                Designing your event cover...
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                Usually takes 5–10 seconds
              </div>
            </div>
          ) : activeGenerated?.url ? (
            <img
              src={activeGenerated.url}
              alt="AI generated event cover"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            <div style={{ textAlign: 'center', padding: '20px', maxWidth: '320px' }}>
              <Sparkles size={26} color="var(--brand-accent)" style={{ marginBottom: '8px', opacity: 0.85 }} />
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                Pick a style below and tap Generate
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', lineHeight: 1.4 }}>
                We automatically pull your event title, date, location, and vibe into a crisp 16:9 cover.
              </div>
            </div>
          )}
        </div>

        {/* Previous variations strip if leader regenerated */}
        {generatedHistory.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflowX: 'auto' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
              Versions:
            </span>
            {generatedHistory.map((item, idx) => (
              <button
                key={item.url}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                style={{
                  width: '64px',
                  height: '36px',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  padding: 0,
                  cursor: 'pointer',
                  border: idx === selectedIdx ? '2px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                  flexShrink: 0,
                }}
              >
                <img src={item.url} alt={`Version ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </button>
            ))}
          </div>
        )}

        {/* Style Picker (2x2 Grid) */}
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
            1. Choose Visual Style
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {STYLE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = style === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectStyle(opt)}
                  className="interactive-press"
                  style={{
                    padding: '10px 12px',
                    borderRadius: '12px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                    border: active ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '9px',
                  }}
                >
                  <Icon size={16} color={active ? 'var(--brand-accent)' : 'var(--ink-secondary)'} style={{ marginTop: '2px', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                      {opt.label}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', lineHeight: 1.3, marginTop: '2px' }}>
                      {opt.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Title & Text-on-Image Toggle */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              2. Headline &amp; Details
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 600, color: 'var(--ink-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeText}
                onChange={(e) => setIncludeText(e.target.checked)}
              />
              <span>Include title &amp; date on image</span>
            </label>
          </div>
          <input
            type="text"
            value={headlineOverride}
            onChange={(e) => setHeadlineOverride(e.target.value)}
            placeholder="e.g. Sunday Acoustic Jam Night"
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '11px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              fontSize: '0.86rem',
              fontFamily: 'inherit',
            }}
          />
        </div>

        {/* Optional Extra Visual Direction */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
          <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            3. Extra Vibe or Ideas (Optional)
          </label>
          <input
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder="e.g. Autumn park trail with coffee cups, warm terracotta tones..."
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '11px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              fontSize: '0.84rem',
              fontFamily: 'inherit',
            }}
          />
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {VIBE_SUGGESTIONS.map((vibe) => (
              <button
                key={vibe}
                type="button"
                onClick={() => setCustomPrompt((prev) => (prev ? `${prev}, ${vibe.toLowerCase()}` : vibe))}
                className="interactive-press"
                style={{
                  padding: '4px 9px',
                  borderRadius: '999px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  color: 'var(--ink-secondary)',
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                + {vibe}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(220, 38, 38, 0.12)', border: '1px solid rgba(220, 38, 38, 0.3)', color: '#ef4444', fontSize: '0.78rem', fontWeight: 600 }}>
            {errorMsg}
          </div>
        )}

        {/* Footer Actions */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '4px' }}>
          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerate}
            className={activeGenerated ? 'interactive-press' : 'btn btn-primary interactive-press'}
            style={
              activeGenerated
                ? {
                    flex: 1,
                    minWidth: '140px',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: isGenerating ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }
                : {
                    flex: 1,
                    padding: '12px 16px',
                    borderRadius: '12px',
                    fontSize: '0.88rem',
                    fontWeight: 800,
                    color: '#FFFFFF',
                    cursor: isGenerating ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    opacity: isGenerating ? 0.7 : 1,
                  }
            }
          >
            {activeGenerated ? <RefreshCw size={15} /> : <Sparkles size={15} />}
            {isGenerating ? 'Generating...' : activeGenerated ? 'Try Another' : 'Generate Cover'}
          </button>

          {activeGenerated && (
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleUseCover}
              className="btn btn-primary interactive-press"
              style={{
                flex: 1.2,
                minWidth: '160px',
                padding: '12px 16px',
                borderRadius: '12px',
                fontSize: '0.88rem',
                fontWeight: 800,
                color: '#FFFFFF',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <Check size={16} /> Use This Cover
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
