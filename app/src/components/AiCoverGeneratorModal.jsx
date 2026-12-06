"use client";
import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  X,
  RefreshCw,
  Check,
  Wand2,
  Image as ImageIcon,
  Palette,
  Type,
  Camera,
  CalendarClock,
  BookmarkCheck,
  Eye,
  Layers,
} from 'lucide-react';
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

const PALETTE_OPTIONS = [
  { id: 'auto', label: 'Auto', dots: ['#EB5738', '#1F2937', '#F5EFE6'] },
  { id: 'terracotta', label: 'Terracotta', dots: ['#EB5738', '#F5EFE6', '#5C7457'] },
  { id: 'forest', label: 'Forest', dots: ['#1E3A2F', '#D4A359', '#F4F1EA'] },
  { id: 'coastal', label: 'Coastal', dots: ['#1D4E89', '#94D2BD', '#FAF3E0'] },
  { id: 'midnight', label: 'Midnight', dots: ['#141B2D', '#F59E0B', '#EDE9FE'] },
  { id: 'berry', label: 'Warm Berry', dots: ['#7B2D52', '#F4A261', '#FFF1F2'] },
  { id: 'sunshine', label: 'Sunshine', dots: ['#EAB308', '#38BDF8', '#1E293B'] },
];

const VIBE_SUGGESTIONS = [
  'Warm golden hour',
  'Cosy evening lights',
  'Bright morning coffee vibe',
  'Creative & welcoming energy',
  'Bold playful colours',
];

function isValidHttpUrl(url) {
  return typeof url === 'string' && /^https:\/\//i.test(url.trim());
}

export default function AiCoverGeneratorModal({
  isOpen,
  onClose,
  eventForm = {},
  community = null,
  communityName = '',
  communityEvents = [],
  currentEventImage = '',
  onApplyCover,
  onSaveBrandKit,
}) {
  const { toast } = useToast();
  const resolvedCommName = community?.name || communityName || '';
  const savedKit = community?.cover_brand_kit || null;
  const communityLogoUrl = isValidHttpUrl(community?.image)
    ? community.image
    : isValidHttpUrl(community?.cover_image)
      ? community.cover_image
      : '';

  // Collect recent distinct event cover images for easy "Match our group's look" picking
  const recentCoverOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    if (isValidHttpUrl(savedKit?.styleReferenceUrl)) {
      seen.add(savedKit.styleReferenceUrl);
      list.push({ url: savedKit.styleReferenceUrl, label: 'Pinned House Style' });
    }
    const sorted = [...(communityEvents || [])].sort((a, b) =>
      String(b?.date || '').localeCompare(String(a?.date || ''))
    );
    for (const ev of sorted) {
      const img = ev?.image || ev?.cover_image || '';
      if (isValidHttpUrl(img) && !seen.has(img)) {
        seen.add(img);
        list.push({ url: img, label: ev.title || 'Previous Event' });
        if (list.length >= 6) break;
      }
    }
    return list;
  }, [savedKit?.styleReferenceUrl, communityEvents]);

  const canUpdateDate = isValidHttpUrl(currentEventImage || eventForm?.image);
  const existingCoverUrl = isValidHttpUrl(currentEventImage)
    ? currentEventImage
    : isValidHttpUrl(eventForm?.image)
      ? eventForm.image
      : '';

  const [mode, setMode] = useState('create'); // 'create' | 'update_date'
  const [style, setStyle] = useState('flyer');
  const [palette, setPalette] = useState('auto');
  const [includeText, setIncludeText] = useState(true);
  const [includeLogo, setIncludeLogo] = useState(false);
  const [matchGroupStyle, setMatchGroupStyle] = useState(false);
  const [selectedStyleRefUrl, setSelectedStyleRefUrl] = useState('');
  const [showRefPicker, setShowRefPicker] = useState(false);
  const [showCardBadgesPreview, setShowCardBadgesPreview] = useState(true);
  const [saveAsHouseStyle, setSaveAsHouseStyle] = useState(true);
  const [headlineOverride, setHeadlineOverride] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [generatedHistory, setGeneratedHistory] = useState([]); // [{ url, style, mode }]
  const [selectedIdx, setSelectedIdx] = useState(0);

  // Hydrate from community's saved House Style each time modal opens
  useEffect(() => {
    if (!isOpen) return;
    setHeadlineOverride(eventForm?.title || '');
    setErrorMsg('');
    setMode('create');
    setShowRefPicker(false);

    if (savedKit) {
      if (savedKit.style) setStyle(savedKit.style);
      if (savedKit.palette) setPalette(savedKit.palette);
      if (typeof savedKit.includeText === 'boolean') setIncludeText(savedKit.includeText);
      if (typeof savedKit.includeLogo === 'boolean') {
        setIncludeLogo(Boolean(savedKit.includeLogo && communityLogoUrl));
      }
      setCustomPrompt(savedKit.houseVibe || '');
      const refUrl = isValidHttpUrl(savedKit.styleReferenceUrl)
        ? savedKit.styleReferenceUrl
        : recentCoverOptions[0]?.url || '';
      setSelectedStyleRefUrl(refUrl);
      setMatchGroupStyle(Boolean(savedKit.matchGroupStyle && refUrl));
      setSaveAsHouseStyle(true);
    } else {
      setStyle('flyer');
      setPalette('auto');
      setIncludeText(true);
      setIncludeLogo(false);
      setCustomPrompt('');
      const fallbackRef = recentCoverOptions[0]?.url || '';
      setSelectedStyleRefUrl(fallbackRef);
      setMatchGroupStyle(Boolean(fallbackRef));
      setSaveAsHouseStyle(true);
    }
  }, [isOpen, eventForm?.title, savedKit, communityLogoUrl, recentCoverOptions]);

  if (!isOpen || typeof document === 'undefined') return null;

  const activeGenerated = generatedHistory[selectedIdx] || null;
  const effectiveStyleRef = matchGroupStyle ? (selectedStyleRefUrl || recentCoverOptions[0]?.url || '') : '';

  const handleSelectStyle = (styleObj) => {
    setStyle(styleObj.id);
    setIncludeText(styleObj.defaultIncludeText);
  };

  const handleGenerate = async () => {
    const titleToUse = (headlineOverride || eventForm?.title || '').trim();
    if (mode === 'create' && !titleToUse && !customPrompt.trim()) {
      setErrorMsg('Enter an event title or a quick description of the vibe first.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        throw new Error('Please sign in again to use the AI Cover Creator.');
      }

      const res = await fetch('/api/ai/generate-cover', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode,
          title: titleToUse,
          communityName: resolvedCommName,
          date: eventForm?.date || '',
          time: eventForm?.time || '',
          location: eventForm?.location || '',
          description: eventForm?.description || '',
          style,
          palette,
          includeText,
          customPrompt: customPrompt.trim(),
          styleReferenceUrl: mode === 'create' ? effectiveStyleRef : '',
          logoUrl: mode === 'create' && includeLogo ? communityLogoUrl : '',
          existingCoverUrl: mode === 'update_date' ? existingCoverUrl : '',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || 'Could not generate image. Please try again.');
      }

      setGeneratedHistory((prev) => [{ url: data.url, style, mode }, ...prev].slice(0, 6));
      setSelectedIdx(0);
      toast?.success(
        mode === 'update_date' ? 'Cover Dates Updated! 📅' : 'Cover Created! ✨',
        'Preview it below — toggle Card Badges to check safe spacing.'
      );
    } catch (err) {
      const msg = err?.message || 'Could not generate cover image.';
      setErrorMsg(msg);
      toast?.error('Generation Failed', msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUseCover = async () => {
    if (!activeGenerated?.url) return;
    if (typeof onApplyCover === 'function') {
      onApplyCover(activeGenerated.url);
    }
    if (saveAsHouseStyle && typeof onSaveBrandKit === 'function') {
      try {
        await onSaveBrandKit({
          style,
          palette,
          includeText,
          includeLogo,
          houseVibe: customPrompt.trim(),
          matchGroupStyle: true,
          styleReferenceUrl: effectiveStyleRef || activeGenerated.url,
          updatedAt: new Date().toISOString(),
        });
      } catch {}
    }
    toast?.success(
      'Event Cover Updated! 🎨',
      saveAsHouseStyle && typeof onSaveBrandKit === 'function'
        ? `Saved to this event and remembered as ${resolvedCommName || "your group"}'s house style.`
        : 'Ready to publish with your new cover image.'
    );
    onClose();
  };

  const badgePriceLabel =
    Number(eventForm?.ticketPrice || 0) > 0 ? `£${Number(eventForm.ticketPrice)}` : 'Free';

  return createPortal(
    <div
      className="modal-overlay ai-cover-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="AI Event Cover Creator"
      onClick={(e) => {
        e.stopPropagation();
        onClose?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483500,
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
          maxWidth: '580px',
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
          gap: '14px',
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.1rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                  AI Event Cover Creator
                </h3>
                {savedKit && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: 'rgba(16, 185, 129, 0.14)',
                      color: '#10b981',
                      fontSize: '0.67rem',
                      fontWeight: 800,
                    }}
                  >
                    <BookmarkCheck size={11} /> House Style Loaded
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                Creates consistent 16:9 flyers &amp; hero images sized for {resolvedCommName || 'your group'}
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

        {/* Mode Switcher when an existing cover is present */}
        {canUpdateDate && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '6px',
              padding: '4px',
              borderRadius: '13px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
            }}
          >
            <button
              type="button"
              onClick={() => setMode('create')}
              style={{
                padding: '8px 10px',
                borderRadius: '9px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.78rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                background: mode === 'create' ? 'var(--surface-card)' : 'transparent',
                color: mode === 'create' ? 'var(--ink-primary)' : 'var(--ink-muted)',
                boxShadow: mode === 'create' ? '0 1px 4px rgba(0,0,0,0.12)' : 'none',
              }}
            >
              <Sparkles size={13} color={mode === 'create' ? 'var(--brand-accent)' : 'currentColor'} />
              Design New Cover
            </button>
            <button
              type="button"
              onClick={() => setMode('update_date')}
              style={{
                padding: '8px 10px',
                borderRadius: '9px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.78rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                background: mode === 'update_date' ? 'var(--surface-card)' : 'transparent',
                color: mode === 'update_date' ? 'var(--ink-primary)' : 'var(--ink-muted)',
                boxShadow: mode === 'update_date' ? '0 1px 4px rgba(0,0,0,0.12)' : 'none',
              }}
            >
              <CalendarClock size={13} color={mode === 'update_date' ? 'var(--brand-accent)' : 'currentColor'} />
              Update Date on Current
            </button>
          </div>
        )}

        {/* 16:9 Preview Area */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
                  {mode === 'update_date'
                    ? 'Swapping date & details onto your cover...'
                    : matchGroupStyle && effectiveStyleRef
                      ? `Matching ${resolvedCommName || "your group"}'s house style...`
                      : 'Designing your event cover...'}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                  Usually takes 6–12 seconds
                </div>
              </div>
            ) : activeGenerated?.url ? (
              <>
                <img
                  src={activeGenerated.url}
                  alt="AI generated event cover"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                {showCardBadgesPreview && (
                  <>
                    <div
                      style={{
                        position: 'absolute',
                        top: '10px',
                        left: '10px',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        background: 'rgba(15, 23, 42, 0.72)',
                        backdropFilter: 'blur(6px)',
                        color: '#FFFFFF',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        pointerEvents: 'none',
                      }}
                    >
                      {eventForm?.date || 'Upcoming'}
                    </div>
                    <div
                      style={{
                        position: 'absolute',
                        top: '10px',
                        right: '10px',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        background: 'rgba(235, 87, 56, 0.92)',
                        color: '#FFFFFF',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        pointerEvents: 'none',
                      }}
                    >
                      {badgePriceLabel}
                    </div>
                  </>
                )}
              </>
            ) : mode === 'update_date' && existingCoverUrl ? (
              <div style={{ position: 'relative', width: '100%', height: '100%' }}>
                <img
                  src={existingCoverUrl}
                  alt="Current event cover"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: 0.72 }}
                />
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(to top, rgba(15,23,42,0.82), rgba(15,23,42,0.28))',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '18px',
                    textAlign: 'center',
                    color: '#FFFFFF',
                  }}
                >
                  <CalendarClock size={24} style={{ marginBottom: '6px' }} />
                  <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                    Keep this exact artwork &amp; swap the date
                  </div>
                  <div style={{ fontSize: '0.74rem', opacity: 0.9, marginTop: '3px', maxWidth: '340px' }}>
                    Ideal for duplicated or repeat meetups — updates the title, date, time &amp; venue while keeping your design intact.
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px', maxWidth: '340px' }}>
                <Sparkles size={26} color="var(--brand-accent)" style={{ marginBottom: '8px', opacity: 0.85 }} />
                <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                  Pick a style below and tap Generate
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', lineHeight: 1.4 }}>
                  Automatically sized for listing cards &amp; event headers, keeping corners clear for badges.
                </div>
              </div>
            )}
          </div>

          {/* Card badge preview toggle + versions strip */}
          {activeGenerated && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflowX: 'auto' }}>
                {generatedHistory.length > 1 && (
                  <>
                    <span style={{ fontSize: '0.69rem', fontWeight: 700, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                      Versions:
                    </span>
                    {generatedHistory.map((item, idx) => (
                      <button
                        key={item.url}
                        type="button"
                        onClick={() => setSelectedIdx(idx)}
                        style={{
                          width: '56px',
                          height: '32px',
                          borderRadius: '7px',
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
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowCardBadgesPreview((v) => !v)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '2px 4px',
                  fontSize: '0.71rem',
                  fontWeight: 700,
                  color: showCardBadgesPreview ? 'var(--brand-accent)' : 'var(--ink-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer',
                }}
              >
                <Eye size={12} /> {showCardBadgesPreview ? 'Hide card badges preview' : 'Preview card badges'}
              </button>
            </div>
          )}
        </div>

        {/* CREATE MODE CONTROLS */}
        {mode === 'create' && (
          <>
            {/* Group Brand Consistency Card */}
            {(recentCoverOptions.length > 0 || communityLogoUrl) && (
              <div
                style={{
                  padding: '11px 12px',
                  borderRadius: '14px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '9px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.73rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                    <Layers size={13} color="var(--brand-accent)" />
                    Group Brand Consistency
                  </div>
                  {recentCoverOptions.length > 1 && matchGroupStyle && (
                    <button
                      type="button"
                      onClick={() => setShowRefPicker((v) => !v)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        color: 'var(--brand-accent)',
                        cursor: 'pointer',
                      }}
                    >
                      {showRefPicker ? 'Done picking' : 'Change reference'}
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  {recentCoverOptions.length > 0 && (
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontSize: '0.77rem',
                        fontWeight: 600,
                        color: 'var(--ink-primary)',
                        cursor: 'pointer',
                        flex: 1,
                        minWidth: '185px',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={matchGroupStyle}
                        onChange={(e) => setMatchGroupStyle(e.target.checked)}
                      />
                      {effectiveStyleRef && (
                        <img
                          src={effectiveStyleRef}
                          alt="Group style reference"
                          style={{
                            width: '34px',
                            height: '20px',
                            borderRadius: '5px',
                            objectFit: 'cover',
                            border: '1px solid var(--hairline-border-strong)',
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <span>Match our group&apos;s look</span>
                    </label>
                  )}

                  {communityLogoUrl && (
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '7px',
                        fontSize: '0.77rem',
                        fontWeight: 600,
                        color: 'var(--ink-primary)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={includeLogo}
                        onChange={(e) => setIncludeLogo(e.target.checked)}
                      />
                      <img
                        src={communityLogoUrl}
                        alt="Group logo"
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: '1px solid var(--hairline-border-strong)',
                        }}
                      />
                      <span>Include group logo</span>
                    </label>
                  )}
                </div>

                {showRefPicker && recentCoverOptions.length > 1 && (
                  <div style={{ display: 'flex', gap: '7px', overflowX: 'auto', paddingTop: '2px' }}>
                    {recentCoverOptions.map((opt) => {
                      const active = effectiveStyleRef === opt.url;
                      return (
                        <button
                          key={opt.url}
                          type="button"
                          onClick={() => {
                            setSelectedStyleRefUrl(opt.url);
                            setMatchGroupStyle(true);
                          }}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '3px',
                            padding: '4px',
                            borderRadius: '9px',
                            background: 'var(--surface-card)',
                            border: active ? '2px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                            cursor: 'pointer',
                            flexShrink: 0,
                            width: '88px',
                            textAlign: 'left',
                          }}
                        >
                          <img
                            src={opt.url}
                            alt={opt.label}
                            style={{ width: '100%', height: '44px', borderRadius: '6px', objectFit: 'cover', display: 'block' }}
                          />
                          <span
                            style={{
                              fontSize: '0.64rem',
                              fontWeight: 700,
                              color: active ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Style Picker (2x2 Grid) */}
            <div>
              <div style={{ fontSize: '0.71rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '7px' }}>
                1. Visual Style
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '8px' }}>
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
                        padding: '9px 11px',
                        borderRadius: '12px',
                        textAlign: 'left',
                        cursor: 'pointer',
                        background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                        border: active ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                      }}
                    >
                      <Icon size={15} color={active ? 'var(--brand-accent)' : 'var(--ink-secondary)'} style={{ marginTop: '2px', flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                          {opt.label}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--ink-muted)', lineHeight: 1.3, marginTop: '2px' }}>
                          {opt.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Colour Palette Swatches */}
            <div>
              <div style={{ fontSize: '0.71rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '7px' }}>
                2. Colour Palette
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {PALETTE_OPTIONS.map((p) => {
                  const active = palette === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPalette(p.id)}
                      className="interactive-press"
                      style={{
                        padding: '5px 10px',
                        borderRadius: '999px',
                        background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                        border: active ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                        color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        {p.dots.map((hex, i) => (
                          <span
                            key={hex}
                            style={{
                              width: '9px',
                              height: '9px',
                              borderRadius: '50%',
                              background: hex,
                              border: '1px solid rgba(0,0,0,0.2)',
                              marginLeft: i > 0 ? '-3px' : 0,
                            }}
                          />
                        ))}
                      </span>
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Headline & Text-on-Image Toggle */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.71rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {mode === 'update_date' ? 'New Headline & Event Details' : '3. Headline & Details'}
            </label>
            {mode === 'create' && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--ink-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeText}
                  onChange={(e) => setIncludeText(e.target.checked)}
                />
                <span>Include title &amp; date on image</span>
              </label>
            )}
          </div>
          <input
            type="text"
            value={headlineOverride}
            onChange={(e) => setHeadlineOverride(e.target.value)}
            placeholder="e.g. Sunday Acoustic Jam Night"
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '11px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              fontSize: '0.85rem',
              fontFamily: 'inherit',
            }}
          />
          {mode === 'update_date' && (
            <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)' }}>
              Will stamp:{' '}
              <strong>
                {[eventForm?.date, eventForm?.time, eventForm?.location].filter(Boolean).join(' · ') || 'Event details from form'}
              </strong>
            </div>
          )}
        </div>

        {/* Optional Extra Visual Direction / House Vibe */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label style={{ fontSize: '0.71rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {mode === 'update_date' ? 'Extra Tweak (Optional)' : '4. Group Vibe or Extra Direction (Optional)'}
          </label>
          <input
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder={
              mode === 'update_date'
                ? 'e.g. Change subtitle colour to cream, keep everything else identical...'
                : 'e.g. Warm editorial feel, coffee cups, cosy British pub lighting...'
            }
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '11px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              fontSize: '0.83rem',
              fontFamily: 'inherit',
            }}
          />
          {mode === 'create' && (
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
                    fontSize: '0.69rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  + {vibe}
                </button>
              ))}
            </div>
          )}
        </div>

        {errorMsg && (
          <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(220, 38, 38, 0.12)', border: '1px solid rgba(220, 38, 38, 0.3)', color: '#ef4444', fontSize: '0.78rem', fontWeight: 600 }}>
            {errorMsg}
          </div>
        )}

        {/* Save House Style Checkbox when generated */}
        {activeGenerated && mode === 'create' && typeof onSaveBrandKit === 'function' && (
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              fontSize: '0.75rem',
              fontWeight: 600,
              color: 'var(--ink-secondary)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={saveAsHouseStyle}
              onChange={(e) => setSaveAsHouseStyle(e.target.checked)}
            />
            <span>Remember this style &amp; palette as {resolvedCommName || "our group"}&apos;s house look for future events</span>
          </label>
        )}

        {/* Footer Actions */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '2px' }}>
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
                    fontSize: '0.84rem',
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
            {activeGenerated ? <RefreshCw size={15} /> : mode === 'update_date' ? <CalendarClock size={15} /> : <Sparkles size={15} />}
            {isGenerating
              ? 'Generating...'
              : activeGenerated
                ? 'Try Another'
                : mode === 'update_date'
                  ? 'Update Date on Cover'
                  : 'Generate Cover'}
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
