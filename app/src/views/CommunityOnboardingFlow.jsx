"use client";
import { supabase } from '../lib/supabaseClient';
import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  ArrowRight,
  Camera,
  Check,
  Link as LinkIcon,
  Image as ImageIcon,
  ChatCircle as MessageCircle,
  CaretLeft as ChevronLeft,
  Plus,
  X,
  MagnifyingGlass as Search,
  CheckCircle as CheckCircle2,
  Crop,
  Sparkle as Sparkles,
} from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';
import { useToast } from '../components/Toast';
import { COMMUNITY_TAG_CATEGORIES, ALL_COMMUNITY_TAGS } from '../lib/constants';
import { AUDIENCE_PRESETS } from '../lib/audienceFilter';
import './CommunityOnboardingFlow.css';

import dynamic from 'next/dynamic';
import { cleanLocationName, parseLocationCoords, DEFAULT_TW_CENTER, geocodeLocation } from '../lib/location';

const CommunityRegionPicker = dynamic(() => import('../components/CommunityRegionPicker'), { ssr: false });
const LocationPicker = dynamic(() => import('../components/LocationPicker'), { ssr: false });
const ImageCropModal = dynamic(() => import('../components/ImageCropModal'), { ssr: false });

const SEGMENT_ICONS = {
  'Sports & Fitness': '⚽',
  'Social & Lifestyle': '☕',
  'Arts & Creative': '🎨',
  'Outdoors & Nature': '🌲',
  'Tech, Games & Learning': '💻',
};

const STARTER_KIT_PRESETS = [
  {
    id: 'social_light',
    icon: '✨',
    title: 'Simple Social Club',
    badge: 'Clean & Minimal',
    desc: 'Zero clutter. Events, RSVPs, chat, and a First-Timer Guide for newcomers.',
    modules: ['first_timer'],
    accent: 'var(--brand-accent)',
  },
  {
    id: 'outdoor_wellbeing',
    icon: '🌊',
    title: 'Outdoor, Sport & Wellbeing',
    badge: 'Waiver + what3words',
    desc: 'Adds 1-tap UK Digital Waiver & ICE contact, what3words + Weather Swaps, Safeguarding & Donations.',
    modules: ['waiver', 'outdoor', 'first_timer', 'safeguarding', 'fundraising', 'team_rota'],
    accent: '#38bdf8',
  },
  {
    id: 'big_events_crew',
    icon: '🔥',
    title: 'Big Events, Bonfire & Festivals',
    badge: 'Crew Shifts & Marshals',
    desc: 'Built for bonfire societies, village fetes & charity runs — marshal shift signups, committee checklists & crew pings.',
    modules: ['crew_roster', 'waiver', 'outdoor', 'team_rota', 'fundraising'],
    accent: '#f97316',
  },
];

function StepBasics({
  name,
  setName,
  description,
  setDescription,
  locationName,
  setLocationName,
  regionCoords,
  setRegionCoords,
  regionRadius,
  setRegionRadius,
  chapterApplicationNote,
  setChapterApplicationNote,
  parentCommunity,
  fromPitchId,
  onGaugeInterest,
}) {
  const nameError = name.length > 0 && name.trim().length < 3;
  const descError = description.length > 0 && description.trim().length < 10;
  const noteError = Boolean(parentCommunity) && chapterApplicationNote.length > 0 && chapterApplicationNote.trim().length < 15;

  return (
    <div className="step-wrapper">
      <div className="step-header">
        <h2 className="step-title">
          {parentCommunity
            ? `Launch a Chapter of ${parentCommunity.name}`
            : fromPitchId
              ? 'Launch Your Unlocked Idea 🚀'
              : 'Start a Community'}
        </h2>
        <p className="step-subtitle">
          {parentCommunity
            ? 'Bring an established community into your local UK town or village.'
            : fromPitchId
              ? 'People already tapped I’m In — let’s make your group official in 2 minutes.'
              : '100% free forever for grassroots clubs, societies & local groups across the UK.'}
        </p>
      </div>

      {!parentCommunity && !fromPitchId && typeof onGaugeInterest === 'function' && (
        <div
          style={{
            marginBottom: '18px',
            padding: '12px 15px',
            borderRadius: '14px',
            background: 'rgba(235, 87, 56, 0.08)',
            border: '1px solid rgba(235, 87, 56, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
            <strong style={{ color: 'var(--ink-primary)' }}>✨ Not sure if enough locals will show up?</strong>{' '}
            Float a quick idea first — once enough people tap &ldquo;I&rsquo;m In!&rdquo;, launch with confidence.
          </div>
          <button
            type="button"
            onClick={onGaugeInterest}
            className="interactive-press"
            style={{
              padding: '7px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(235, 87, 56, 0.45)',
              background: 'var(--surface-card)',
              color: '#EB5738',
              fontSize: '0.76rem',
              fontWeight: 800,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Test an Idea First →
          </button>
        </div>
      )}

      {parentCommunity && (
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.1) 0%, var(--surface-card) 100%)',
            border: '1.5px solid rgba(242, 114, 87, 0.35)',
            borderRadius: '16px',
            padding: '16px 18px',
            marginBottom: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img
              src={parentCommunity.image || parentCommunity.cover_image || 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b'}
              alt={parentCommunity.name}
              style={{ width: '44px', height: '44px', borderRadius: '12px', objectFit: 'cover', border: '1.5px solid var(--teal-400)' }}
            />
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--teal-300)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Official Chapter Application
              </div>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                Affiliated Chapter of {parentCommunity.name}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '8px' }}>
            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '10px', padding: '10px 12px' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--brand-accent)', marginBottom: '3px' }}>
                ⚖️ 1. HQ Approval Gate
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', lineHeight: 1.4 }}>
                Reviewed by {parentCommunity.name} HQ before appearing publicly on the UK chapter map.
              </div>
            </div>

            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '10px', padding: '10px 12px' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--brand-accent)', marginBottom: '3px' }}>
                💰 2. Fair Revenue Split
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', lineHeight: 1.4 }}>
                {(() => {
                  const r = parentCommunity?.chapter_royalty !== undefined ? Math.min(25, Math.max(0, Number(parentCommunity.chapter_royalty))) : 5;
                  const keeps = 95 - r;
                  return (
                    <>
                      Free sessions cost £0. On paid tickets you keep <strong>{keeps}%</strong> ({r}% HQ, 5% More, before Stripe fees).
                    </>
                  );
                })()}
              </div>
            </div>

            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '10px', padding: '10px 12px' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--brand-accent)', marginBottom: '3px' }}>
                📍 3. Local Autonomy
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', lineHeight: 1.4 }}>
                Run your own local town dates and member list with inherited safety modules pre-loaded.
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="input-group">
        <label className="input-label">Community Name</label>
        <input
          type="text"
          placeholder={parentCommunity ? `e.g. ${parentCommunity.name} Bristol` : 'e.g. Lewes Bonfire Society, Bath Cold Dippers, York Run Club'}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          className={`text-input ${nameError ? 'has-error' : ''}`}
        />
        {nameError ? (
          <span className="helper-text error">Name must be at least 3 characters.</span>
        ) : (
          <span className="helper-text">Your public club, society, or chapter name.</span>
        )}
      </div>

      <div className="input-group">
        <label className="input-label">What is it &amp; who is it for?</label>
        <textarea
          placeholder="A couple of friendly sentences on what you do, the vibe, and who is welcome..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={`textarea-input ${descError ? 'has-error' : ''}`}
        />
        {descError ? (
          <span className="helper-text error">Description must be at least 10 characters.</span>
        ) : (
          <span className="helper-text">Shown at the top of your club page and on the UK Discover map.</span>
        )}
      </div>

      <div className="input-group">
        <label className="input-label">Town / Local Area</label>
        <CommunityRegionPicker
          locationName={locationName}
          setLocationName={setLocationName}
          coords={regionCoords}
          onCoordsChange={setRegionCoords}
          radius={regionRadius}
          onRadiusChange={setRegionRadius}
        />
      </div>

      {parentCommunity && (
        <div className="input-group">
          <label className="input-label">Note to Founding HQ (Required)</label>
          <textarea
            placeholder={`Tell ${parentCommunity.name} HQ why you'd love to host a local chapter, your local meeting spot, and any relevant experience...`}
            value={chapterApplicationNote}
            onChange={(e) => setChapterApplicationNote(e.target.value)}
            maxLength={500}
            className={`textarea-input ${noteError ? 'has-error' : ''}`}
          />
          {noteError ? (
            <span className="helper-text error">Please write at least 15 characters so Founding HQ can review your application.</span>
          ) : (
            <span className="helper-text">Shared privately with Founding HQ during approval (not shown publicly).</span>
          )}
        </div>
      )}
    </div>
  );
}

function StepFocusCoverAndKit({
  tags,
  toggleTag,
  addCustomTag,
  removeTag,
  coverImagePreview,
  handleImageSelect,
  onOpenCropCurrent,
  fileInputRef,
  parentCommunity,
  starterKitId,
  setStarterKitId,
}) {
  const [activeSegment, setActiveSegment] = useState('Sports & Fitness');
  const [searchQuery, setSearchQuery] = useState('');
  const [customTagInput, setCustomTagInput] = useState('');

  const segments = Object.keys(COMMUNITY_TAG_CATEGORIES);

  const handleAddCustom = (e) => {
    if (e) e.preventDefault();
    if (customTagInput.trim()) {
      addCustomTag(customTagInput);
      setCustomTagInput('');
    }
  };

  const getSelectedCountForCategory = (cat) => {
    const catTags = COMMUNITY_TAG_CATEGORIES[cat] || [];
    return tags.filter((t) => catTags.includes(t)).length;
  };

  const filteredTags = searchQuery.trim()
    ? ALL_COMMUNITY_TAGS.filter((t) => t.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : COMMUNITY_TAG_CATEGORIES[activeSegment] || [];

  return (
    <div className="step-wrapper">
      <div className="step-header">
        <h2 className="step-title">Focus, Cover &amp; Club Kit</h2>
        <p className="step-subtitle">Pick at least one tag, add a cover photo, and choose how simple or full-featured you want your page.</p>
      </div>

      {/* 1. Tags */}
      <div style={{ marginBottom: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <label className="input-label" style={{ margin: 0 }}>
            1. Categories &amp; Tags ({tags.length} selected)
          </label>
          {tags.length > 0 && <span style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>Tap ✕ to remove</span>}
        </div>

        {tags.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '9px 11px', marginBottom: '10px', background: 'rgba(235, 87, 56,0.06)', borderRadius: '12px', border: '1px solid rgba(235, 87, 56,0.2)' }}>
            {tags.map((tag, idx) => (
              <span key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 9px', borderRadius: '8px', background: 'rgba(235, 87, 56,0.18)', color: 'var(--teal-300)', fontSize: '0.78rem', fontWeight: 600 }}>
                {idx === 0 && <span style={{ fontSize: '0.62rem', background: 'var(--teal-500)', color: 'white', padding: '1px 5px', borderRadius: '4px', textTransform: 'uppercase' }}>Primary</span>}
                {tag}
                <button type="button" onClick={() => removeTag(tag)} style={{ background: 'none', border: 'none', color: 'var(--teal-400)', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}>
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}

        <div style={{ position: 'relative', marginBottom: '10px' }}>
          <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)' }} />
          <input
            type="text"
            placeholder="Search 60+ tags (e.g. cold water, running, bonfire, coffee)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="text-input"
            style={{ padding: '9px 12px 9px 34px', fontSize: '0.84rem', borderRadius: '10px' }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '4px' }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        {!searchQuery.trim() && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
            {segments.map((cat) => {
              const count = getSelectedCountForCategory(cat);
              const isActive = activeSegment === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveSegment(cat)}
                  className={`interactive-press segment-pill-btn ${isActive ? 'active' : ''}`}
                  style={{
                    padding: '7px 11px',
                    borderRadius: '10px',
                    border: isActive ? '1px solid var(--teal-500)' : undefined,
                    background: isActive ? 'rgba(235, 87, 56,0.15)' : undefined,
                    color: isActive ? 'var(--teal-200)' : undefined,
                    fontSize: '0.78rem',
                    fontWeight: isActive ? 700 : 500,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                  }}
                >
                  <span>{SEGMENT_ICONS[cat] || '🏷️'}</span>
                  <span>{cat}</span>
                  {count > 0 && (
                    <span style={{ fontSize: '0.66rem', padding: '1px 6px', borderRadius: '99px', background: 'var(--teal-500)', color: 'white', fontWeight: 700 }}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {filteredTags.length > 0 ? (
          <div className="tags-container" style={{ justifyContent: 'flex-start', gap: '7px', marginBottom: '10px' }}>
            {filteredTags.map((tag) => {
              const selected = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`tag-btn ${selected ? 'selected' : 'unselected'}`}
                >
                  {selected && <Check size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'middle' }} />}
                  {tag}
                </button>
              );
            })}
          </div>
        ) : (
          <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(255,255,255,0.02)', textAlign: 'center', marginBottom: '10px' }}>
            <button
              type="button"
              onClick={() => {
                addCustomTag(searchQuery);
                setSearchQuery('');
              }}
              className="btn btn-primary interactive-press"
              style={{ fontSize: '0.8rem', padding: '6px 14px', borderRadius: '8px', color: '#fff' }}
            >
              <Plus size={14} style={{ marginRight: '4px' }} /> Add &ldquo;{searchQuery}&rdquo; as Custom Tag
            </button>
          </div>
        )}

        <form onSubmit={handleAddCustom} style={{ display: 'flex', gap: '8px' }}>
          <input
            type="text"
            placeholder="Or add a custom tag (e.g. Bonfire Society, Cold Dip, Choir)"
            value={customTagInput}
            onChange={(e) => setCustomTagInput(e.target.value)}
            className="text-input"
            style={{ padding: '8px 12px', fontSize: '0.82rem' }}
          />
          <button
            type="submit"
            disabled={!customTagInput.trim()}
            className="btn btn-outline interactive-press"
            style={{ padding: '0 14px', borderRadius: '10px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, opacity: customTagInput.trim() ? 1 : 0.45 }}
          >
            <Plus size={14} /> Add
          </button>
        </form>
      </div>

      {/* 2. Cover Image */}
      <div style={{ marginBottom: '22px' }}>
        <label className="input-label">2. Cover Photo (Optional — real photos get 3× more joins)</label>
        <div
          onClick={() => fileInputRef.current?.click()}
          className={`image-upload-area ${coverImagePreview ? 'image-upload-filled' : 'image-upload-empty'}`}
          style={{
            width: '100%',
            aspectRatio: '16 / 9',
            maxHeight: '220px',
            borderRadius: '14px',
            backgroundImage: coverImagePreview ? `url("${coverImagePreview}")` : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center center',
            position: 'relative',
            cursor: 'pointer',
            marginBottom: '10px',
          }}
        >
          {!coverImagePreview ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', color: 'var(--ink-muted)' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'var(--surface-card)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ImageIcon size={24} color="var(--teal-400)" />
              </div>
              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--ink-primary)' }}>Upload Cover Photo</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>JPEG, PNG, WebP or HEIC — crop for mobile &amp; desktop</span>
            </div>
          ) : (
            <div className="image-upload-overlay" style={{ opacity: 1, background: 'linear-gradient(to top, rgba(0,0,0,0.68) 0%, transparent 60%)', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: '12px 14px' }}>
              <span style={{ fontSize: '0.82rem', color: 'white', fontWeight: 600 }}>
                {parentCommunity ? `Inherited from ${parentCommunity.name} — tap to swap` : 'Tap to change photo'}
              </span>
              <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Camera size={16} color="white" />
              </div>
            </div>
          )}
        </div>
        <input type="file" ref={fileInputRef} onChange={handleImageSelect} accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp" style={{ display: 'none' }} />
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn btn-outline interactive-press"
            style={{ flex: 1, padding: '9px 12px', borderRadius: '10px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <Camera size={15} /> {coverImagePreview ? 'Change Photo' : 'Select Photo'}
          </button>
          {coverImagePreview && typeof onOpenCropCurrent === 'function' && (
            <button
              type="button"
              onClick={onOpenCropCurrent}
              className="btn btn-outline interactive-press"
              style={{ padding: '9px 13px', borderRadius: '10px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            >
              <Crop size={15} /> Reposition
            </button>
          )}
        </div>
      </div>

      {/* 3. Starter Module Pack (hidden for child chapters that inherit HQ modules) */}
      {!parentCommunity && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', gap: '8px' }}>
            <label className="input-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Sparkles size={15} color="var(--brand-accent)" /> 3. Starter Club Toolkit (Optional)
            </label>
            <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>Change anytime in Modules</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px' }}>
            {STARTER_KIT_PRESETS.map((kit) => {
              const selected = starterKitId === kit.id;
              return (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() => setStarterKitId(kit.id)}
                  className="interactive-press"
                  style={{
                    textAlign: 'left',
                    padding: '12px 13px',
                    borderRadius: '14px',
                    background: selected ? 'rgba(56, 189, 248, 0.08)' : 'var(--surface-card)',
                    border: selected ? `1.5px solid ${kit.accent}` : '1px solid var(--hairline-border-strong)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '5px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span style={{ fontSize: '1.15rem' }}>{kit.icon}</span>
                    {selected && <CheckCircle2 size={16} color={kit.accent} weight="fill" />}
                  </div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--ink-primary)', lineHeight: 1.2 }}>
                    {kit.title}
                  </div>
                  <div style={{ fontSize: '0.67rem', fontWeight: 800, color: kit.accent, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {kit.badge}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                    {kit.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function StepDetailsAndLinks({
  targetAudience,
  setTargetAudience,
  cost,
  setCost,
  activityLevel,
  setActivityLevel,
  instagram,
  setInstagram,
  whatsapp,
  setWhatsapp,
  allowChapters,
  setAllowChapters,
  allowCarpool,
  setAllowCarpool,
}) {
  const isValidIg = instagram.trim() === '' || /^[@a-zA-Z0-9._]+$/.test(instagram.trim()) || instagram.includes('instagram.com');
  const isValidWa = whatsapp.trim() === '' || whatsapp.includes('chat.whatsapp.com') || whatsapp.includes('wa.me');

  return (
    <div className="step-wrapper">
      <div className="step-header">
        <h2 className="step-title">Club Details &amp; Links</h2>
        <p className="step-subtitle">Quick basics so newcomers know who it&rsquo;s for, how often you meet, and where to connect.</p>
      </div>

      <div className="input-group">
        <label className="input-label">Who is it for?</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
          {AUDIENCE_PRESETS.map((preset) => {
            const active = (targetAudience || '').trim().toLowerCase() === preset.toLowerCase();
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setTargetAudience(preset)}
                className="interactive-press"
                style={{
                  padding: '5px 11px',
                  borderRadius: '999px',
                  fontSize: '0.75rem',
                  fontWeight: active ? 700 : 600,
                  cursor: 'pointer',
                  background: active ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                  color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                  border: active ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                }}
              >
                {preset}
              </button>
            );
          })}
        </div>
        <input
          type="text"
          placeholder="e.g. Everyone Welcome, Women Only, Men 18+, Families & Volunteers..."
          value={targetAudience}
          onChange={(e) => setTargetAudience(e.target.value)}
          className="text-input"
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div className="input-group" style={{ marginBottom: 0 }}>
          <label className="input-label">Typical Cost</label>
          <input
            type="text"
            placeholder="e.g. Free, £3 subs, Voluntary donation"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className="text-input"
          />
        </div>

        <div className="input-group" style={{ marginBottom: 0 }}>
          <label className="input-label">How Often?</label>
          <select
            value={activityLevel}
            onChange={(e) => setActivityLevel(e.target.value)}
            className="text-input"
            style={{ appearance: 'none', backgroundColor: 'var(--surface-card)' }}
          >
            <option value="Very Active">Weekly</option>
            <option value="Active">Fortnightly</option>
            <option value="Casual">Monthly</option>
            <option value="Flexible">Seasonal / Annual / Pop-up</option>
          </select>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '18px' }}>
        <div className="input-group" style={{ marginBottom: 0 }}>
          <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <LinkIcon size={14} /> Instagram <span style={{ color: 'var(--ink-muted)', fontWeight: 400 }}>(Optional)</span>
          </label>
          <input
            type="text"
            placeholder="@your.community"
            value={instagram}
            onChange={(e) => setInstagram(e.target.value)}
            className={`text-input ${!isValidIg ? 'has-error' : ''}`}
          />
          {!isValidIg && <span className="helper-text error">Enter a valid Instagram handle or URL.</span>}
        </div>
        <div className="input-group" style={{ marginBottom: 0 }}>
          <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <MessageCircle size={14} /> WhatsApp Group <span style={{ color: 'var(--ink-muted)', fontWeight: 400 }}>(Optional)</span>
          </label>
          <input
            type="url"
            placeholder="chat.whatsapp.com/..."
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            className={`text-input ${!isValidWa ? 'has-error' : ''}`}
          />
          {!isValidWa && <span className="helper-text error">Enter a valid WhatsApp invite link.</span>}
        </div>
      </div>

      {/* Multi-Town Chapter Network & Carpool Toggles */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', padding: '12px 14px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '14px' }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '2px' }}>
              🗺️ Multi-Town Chapter Network
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
              Let trusted volunteers in other UK towns apply to open official chapters under your brand (with HQ approval).
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAllowChapters(!allowChapters)}
            style={{
              width: '44px',
              height: '25px',
              borderRadius: '99px',
              border: allowChapters ? 'none' : '1px solid var(--hairline-border-strong)',
              background: allowChapters ? 'var(--brand-accent)' : 'var(--surface-elevated)',
              position: 'relative',
              cursor: 'pointer',
              transition: 'background 0.2s',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                background: 'white',
                position: 'absolute',
                top: '2px',
                left: allowChapters ? '21px' : '2px',
                transition: 'left 0.2s',
              }}
            />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', padding: '12px 14px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '14px' }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '2px' }}>
              🚗 Community Lift Sharing (Carpool)
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
              Show a Share a Lift card on event pages so members can offer spare seats.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAllowCarpool(!allowCarpool)}
            style={{
              width: '44px',
              height: '25px',
              borderRadius: '99px',
              border: allowCarpool ? 'none' : '1px solid var(--hairline-border-strong)',
              background: allowCarpool ? 'var(--brand-accent)' : 'var(--surface-elevated)',
              position: 'relative',
              cursor: 'pointer',
              transition: 'background 0.2s',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                background: 'white',
                position: 'absolute',
                top: '2px',
                left: allowCarpool ? '21px' : '2px',
                transition: 'left 0.2s',
              }}
            />
          </button>
        </div>
      </div>
    </div>
  );
}

function StepLaunch({
  eventTitle,
  setEventTitle,
  eventDate,
  setEventDate,
  eventTime,
  setEventTime,
  eventLocation,
  setEventLocation,
  parentCommunity,
}) {
  const [startOnlyTime, setStartOnlyTime] = useState(() => (eventTime || '').match(/^(\d{1,2}:\d{2})/)?.[1] || '');
  const [durationMode, setDurationMode] = useState('none');
  const [approxDuration, setApproxDuration] = useState('~2 hrs');
  const [endTime, setEndTime] = useState('12:00');

  useEffect(() => {
    if (!startOnlyTime) {
      setEventTime('');
      return;
    }
    if (durationMode === 'approx' && approxDuration.trim()) {
      setEventTime(`${startOnlyTime} (${approxDuration.trim()})`);
    } else if (durationMode === 'exact' && endTime) {
      setEventTime(`${startOnlyTime} - ${endTime}`);
    } else {
      setEventTime(startOnlyTime);
    }
  }, [startOnlyTime, durationMode, approxDuration, endTime, setEventTime]);

  const isPartiallyFilled =
    (eventTitle || eventDate || eventTime || eventLocation) &&
    !(eventTitle && eventDate && eventTime && eventLocation);

  return (
    <div className="step-wrapper">
      <div className="step-header">
        <h2 className="step-title">Ready to Launch!</h2>
        <p className="step-subtitle">
          Optionally add your first meetup right now — or leave it blank and launch straight into your Leader Hub.
        </p>
      </div>

      {/* Free Forever Assurance Pill */}
      <div
        style={{
          padding: '13px 15px',
          borderRadius: '14px',
          background: 'rgba(16, 185, 129, 0.08)',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          marginBottom: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.84rem', fontWeight: 800, color: '#10b981' }}>
          <CheckCircle2 size={17} weight="fill" /> Free Forever for Grassroots Clubs (£0 / month)
        </div>
        <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
          Unlimited free events, digital waivers, volunteer crew shifts, RAMS safety PDFs, and 0%-fee direct club donations. Flat 5% only on optional paid tickets (£0 buyer fee) &amp; keep 80% of local sponsorships.
        </div>
      </div>

      {/* Optional First Meetup */}
      <div style={{ padding: '16px', borderRadius: '16px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
            📅 Schedule Your First Meetup <span style={{ color: 'var(--ink-muted)', fontWeight: 500, fontSize: '0.76rem' }}>(Optional)</span>
          </div>
          {(eventTitle || eventDate || startOnlyTime || eventLocation) && (
            <button
              type="button"
              onClick={() => {
                setEventTitle('');
                setEventDate('');
                setStartOnlyTime('');
                setEventTime('');
                setEventLocation('');
              }}
              style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
            >
              Clear &amp; skip
            </button>
          )}
        </div>

        <div className="input-group" style={{ marginBottom: 0 }}>
          <label className="input-label">Event Title</label>
          <input
            type="text"
            placeholder={parentCommunity ? `e.g. First ${parentCommunity.name} Local Session` : 'e.g. Sunday Morning Meetup or Committee Planning Night'}
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            className="text-input"
          />
        </div>

        <div className="event-time-row">
          <div className="event-time-col">
            <label className="input-label">Date</label>
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="text-input"
            />
          </div>
          <div className="event-time-col">
            <label className="input-label">Start Time</label>
            <input
              type="time"
              value={startOnlyTime}
              onChange={(e) => setStartOnlyTime(e.target.value)}
              className="text-input"
            />
          </div>
        </div>

        {startOnlyTime && (
          <div
            style={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              borderRadius: '12px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>Duration (Optional)</span>
              <div style={{ display: 'flex', gap: '4px' }}>
                {[
                  { id: 'none', label: 'Start Only' },
                  { id: 'approx', label: 'Approx' },
                  { id: 'exact', label: 'End Time' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDurationMode(opt.id)}
                    style={{
                      padding: '4px 9px',
                      borderRadius: '6px',
                      border: 'none',
                      background: durationMode === opt.id ? 'var(--teal-500)' : 'var(--surface-card)',
                      color: durationMode === opt.id ? '#fff' : 'var(--ink-secondary)',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {durationMode === 'approx' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {['~1 hr', '~1.5 hrs', '~2 hrs', '~3 hrs', 'Half day'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setApproxDuration(preset)}
                    style={{
                      padding: '4px 9px',
                      borderRadius: '99px',
                      fontSize: '0.73rem',
                      fontWeight: approxDuration === preset ? 700 : 500,
                      border: approxDuration === preset ? '1px solid var(--teal-400)' : '1px solid var(--hairline-border-strong)',
                      background: approxDuration === preset ? 'rgba(235, 87, 56,0.18)' : 'var(--surface-card)',
                      color: approxDuration === preset ? 'var(--teal-300)' : 'var(--ink-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}

            {durationMode === 'exact' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>Finish Time:</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="text-input"
                  style={{ width: '130px', padding: '6px 10px' }}
                />
              </div>
            )}
          </div>
        )}

        <div className="input-group" style={{ marginBottom: 0 }}>
          <label className="input-label">Meeting Point / Venue</label>
          <LocationPicker locationName={eventLocation} setLocationName={setEventLocation} />
        </div>

        {isPartiallyFilled && (
          <span className="helper-text error">Fill out all 4 event fields, or tap &ldquo;Clear &amp; skip&rdquo; to add your first meetup later.</span>
        )}
      </div>
    </div>
  );
}

export default function CommunityOnboardingFlow({ onComplete }) {
  const [step, setStep] = useState(0);

  // Step 1: Basics & Town
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [locationName, setLocationName] = useState('');
  const [regionCoords, setRegionCoords] = useState(null);
  const [regionRadius, setRegionRadius] = useState(5);
  const [chapterApplicationNote, setChapterApplicationNote] = useState('');

  // Step 2: Focus, Cover & Starter Kit
  const [tags, setTags] = useState([]);
  const [coverImagePreview, setCoverImagePreview] = useState(null);
  const [coverImageFile, setCoverImageFile] = useState(null);
  const [coverCropDraft, setCoverCropDraft] = useState(null);
  const [starterKitId, setStarterKitId] = useState('social_light');

  // Step 3: Details & Links
  const [targetAudience, setTargetAudience] = useState('');
  const [cost, setCost] = useState('Free');
  const [activityLevel, setActivityLevel] = useState('Active');
  const [instagram, setInstagram] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [allowChapters, setAllowChapters] = useState(false);
  const [allowCarpool, setAllowCarpool] = useState(true);

  // Step 4: Optional First Meetup
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [eventLocation, setEventLocation] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);

  const { user, createCommunity, createEvent, uploadImage, communities } = useAppContext();
  const router = useRouter();
  const searchParams = useSearchParams();
  const chapterOf = searchParams?.get('chapterOf');
  const fromPitchId = searchParams?.get('fromPitch');
  const directParent = chapterOf ? (communities || []).find((c) => c.id === chapterOf) : null;
  const parentCommunity = directParent?.parent_community_id
    ? (communities || []).find((c) => c.id === directParent.parent_community_id) || directParent
    : directParent;
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  // Pre-fill community basics if launched from an unlocked "Gauge Interest" pitch
  useEffect(() => {
    if (!fromPitchId) return;
    const preName = searchParams?.get('name');
    const preDesc = searchParams?.get('desc');
    const preTown = searchParams?.get('town');
    if (preName && !name) setName(preName);
    if (preDesc && !description) setDescription(preDesc);
    if (preTown && !locationName) setLocationName(preTown);
  }, [fromPitchId, searchParams]);

  useEffect(() => {
    if (parentCommunity) {
      if (!name) {
        const words = parentCommunity.name.split(' ');
        const brandName = words.slice(0, 2).join(' ');
        setName(`${brandName} `);
      }
      if (!description && parentCommunity.description) {
        setDescription(parentCommunity.description);
      }
      if (parentCommunity.tags && (!tags || tags.length === 0)) {
        setTags(parentCommunity.tags);
      }
      if (parentCommunity.target_audience && !targetAudience) {
        setTargetAudience(parentCommunity.target_audience);
      }
      if (parentCommunity.cost && cost === 'Free') {
        setCost(parentCommunity.cost);
      }
      if (parentCommunity.activity_level) {
        setActivityLevel(parentCommunity.activity_level);
      }
      const inheritedImg = parentCommunity.image || parentCommunity.cover_image;
      if (inheritedImg && !coverImagePreview) {
        setCoverImagePreview(inheritedImg);
      }
      setAllowChapters(parentCommunity.allow_chapters !== false && parentCommunity.allowChapters !== false);
    }
  }, [parentCommunity]);

  const toggleTag = (tag) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const removeTag = (tag) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  const addCustomTag = (tag) => {
    const clean = tag.trim();
    if (clean && !tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
  };

  const handleImageSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    let processedFile = file;
    if (
      file.type === 'image/heic' ||
      file.type === 'image/heif' ||
      file.name.toLowerCase().endsWith('.heic') ||
      file.name.toLowerCase().endsWith('.heif')
    ) {
      try {
        const heic2any = (await import('heic2any')).default;
        const blob = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.85 });
        const jpegBlob = Array.isArray(blob) ? blob[0] : blob;
        processedFile = new File([jpegBlob], file.name.replace(/\.[^/.]+$/, '') + '.jpeg', { type: 'image/jpeg' });
      } catch (err) {
        console.warn('HEIC conversion fallback:', err);
      }
    }

    const objectUrl = URL.createObjectURL(processedFile);
    setCoverCropDraft({
      src: objectUrl,
      fileName: processedFile.name || 'community-cover.jpg',
      revokeOnClose: true,
    });
    if (e.target) e.target.value = '';
  };

  const handleFinish = async () => {
    setIsSubmitting(true);

    try {
      let imageUrl =
        coverImagePreview && !coverImagePreview.startsWith('data:')
          ? coverImagePreview
          : parentCommunity?.image || parentCommunity?.cover_image || null;
      if (coverImageFile) {
        try {
          const uploadedUrl = await uploadImage(coverImageFile, 'community_covers');
          if (uploadedUrl) imageUrl = uploadedUrl;
        } catch (err) {
          console.error('Cover image upload failed:', err);
          toast.error('Image Upload Failed', "We couldn't upload your new photo, so we kept the default cover image.");
        }
      }

      let formattedWhatsapp = whatsapp.trim();
      if (formattedWhatsapp && !formattedWhatsapp.startsWith('http://') && !formattedWhatsapp.startsWith('https://')) {
        formattedWhatsapp = `https://${formattedWhatsapp}`;
      }

      let formattedInstagram = instagram.trim();
      if (formattedInstagram && !formattedInstagram.startsWith('@') && !formattedInstagram.includes('instagram.com')) {
        formattedInstagram = `@${formattedInstagram}`;
      }

      let finalLat = regionCoords ? Number(regionCoords[0]) : null;
      let finalLng = regionCoords ? Number(regionCoords[1]) : null;

      if (!finalLat || !finalLng) {
        const parsed = parseLocationCoords(locationName);
        if (parsed) {
          finalLat = parsed.lat;
          finalLng = parsed.lng;
        } else if (locationName) {
          try {
            const geo = await geocodeLocation(cleanLocationName(locationName));
            if (geo && geo.lat && geo.lng) {
              finalLat = geo.lat;
              finalLng = geo.lng;
            }
          } catch {}
        }
      }

      if (!finalLat || !finalLng) {
        finalLat = DEFAULT_TW_CENTER[0];
        finalLng = DEFAULT_TW_CENTER[1];
      }

      const selectedKit = STARTER_KIT_PRESETS.find((k) => k.id === starterKitId) || STARTER_KIT_PRESETS[0];
      const enabledModules = parentCommunity
        ? Array.isArray(parentCommunity.enabled_modules)
          ? parentCommunity.enabled_modules
          : []
        : selectedKit.modules;

      const communityData = {
        name: name.trim(),
        description: description.trim(),
        tags,
        category: tags[0] || 'General',
        image: imageUrl,
        verified: false,
        instagram_handle: formattedInstagram,
        whatsapp_group: formattedWhatsapp,
        activity_level: activityLevel,
        cost: cost.trim() || 'Free',
        target_audience: targetAudience.trim(),
        location_name: locationName.trim(),
        lat: finalLat,
        lng: finalLng,
        allow_chapters: allowChapters,
        allowChapters,
        allow_carpool: allowCarpool,
        allowCarpool,
        parent_community_id: parentCommunity?.id || null,
        chapter_application_note: parentCommunity ? chapterApplicationNote.trim() : '',
        enabled_modules: enabledModules,
        require_waiver: enabledModules.includes('waiver'),
        safeguarding_enabled: enabledModules.includes('safeguarding'),
        show_helpline_footer: enabledModules.includes('safeguarding'),
        support_enabled: enabledModules.includes('fundraising'),
      };

      const newCommunityId = await createCommunity(communityData);

      if (eventTitle && eventDate && eventTime && eventLocation) {
        try {
          await createEvent(newCommunityId, {
            title: eventTitle,
            description: parentCommunity
              ? `Inaugural chapter meetup for ${parentCommunity.name} in our town!`
              : 'Our inaugural community event!',
            date: eventDate,
            time: eventTime,
            location: eventLocation,
            image: imageUrl,
          });
        } catch (eventErr) {
          console.error('Event creation failed:', eventErr);
        }
      }

      if (fromPitchId && newCommunityId) {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session?.access_token) {
            await fetch('/api/pitches', {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({
                action: 'mark_launched',
                pitchId: fromPitchId,
                communityId: newCommunityId,
              }),
            });
          }
        } catch {}
      }

      if (parentCommunity) {
        toast.success(
          'Chapter Application Submitted! 🏛️',
          `The founding leader of ${parentCommunity.name} has been notified and will review your chapter.`
        );
      } else {
        toast.success('Community Launched! 🎉', 'Your club page and Leader Hub are ready.');
      }

      router.push(`/community/${newCommunityId}`);
    } catch (err) {
      console.error(err);
      toast.error('Could not create community', err.message || 'Please try again.');
    }

    setIsSubmitting(false);
  };

  const isPartiallyFilledEvent =
    (eventTitle || eventDate || eventTime || eventLocation) &&
    !(eventTitle && eventDate && eventTime && eventLocation);

  const isValidIg = instagram.trim() === '' || /^[@a-zA-Z0-9._]+$/.test(instagram.trim()) || instagram.includes('instagram.com');
  const isValidWa = whatsapp.trim() === '' || whatsapp.includes('chat.whatsapp.com') || whatsapp.includes('wa.me');

  const isParentInviteOnlyBlocked = Boolean(
    parentCommunity?.chapters_invite_only && !user?.isAdmin && parentCommunity?.leader_id !== user?.id
  );
  const isStep1Valid =
    !isParentInviteOnlyBlocked &&
    name.trim().length >= 3 &&
    description.trim().length >= 10 &&
    (!parentCommunity || chapterApplicationNote.trim().length >= 15);
  const isStep2Valid = tags.length > 0;
  const isStep3Valid = isValidIg && isValidWa;
  const isStep4Valid = !isPartiallyFilledEvent;

  const getCanProceed = () => {
    if (step === 0) return isStep1Valid;
    if (step === 1) return isStep2Valid;
    if (step === 2) return isStep3Valid;
    if (step === 3) return isStep4Valid;
    return true;
  };

  const stepLabels = ['Basics & Town', 'Focus & Kit', 'Details & Links', 'Launch'];

  const steps = [
    <StepBasics
      key="basics"
      name={name}
      setName={setName}
      description={description}
      setDescription={setDescription}
      locationName={locationName}
      setLocationName={setLocationName}
      regionCoords={regionCoords}
      setRegionCoords={setRegionCoords}
      regionRadius={regionRadius}
      setRegionRadius={setRegionRadius}
      chapterApplicationNote={chapterApplicationNote}
      setChapterApplicationNote={setChapterApplicationNote}
      parentCommunity={parentCommunity}
      fromPitchId={fromPitchId}
      onGaugeInterest={() => router.push('/discover#ideas')}
    />,
    <StepFocusCoverAndKit
      key="focus-kit"
      tags={tags}
      toggleTag={toggleTag}
      addCustomTag={addCustomTag}
      removeTag={removeTag}
      coverImagePreview={coverImagePreview}
      handleImageSelect={handleImageSelect}
      onOpenCropCurrent={() => {
        if (!coverImagePreview) return;
        setCoverCropDraft({
          src: coverImagePreview,
          fileName: coverImageFile?.name || 'community-cover.jpg',
          revokeOnClose: false,
        });
      }}
      fileInputRef={fileInputRef}
      parentCommunity={parentCommunity}
      starterKitId={starterKitId}
      setStarterKitId={setStarterKitId}
    />,
    <StepDetailsAndLinks
      key="details-links"
      targetAudience={targetAudience}
      setTargetAudience={setTargetAudience}
      cost={cost}
      setCost={setCost}
      activityLevel={activityLevel}
      setActivityLevel={setActivityLevel}
      instagram={instagram}
      setInstagram={setInstagram}
      whatsapp={whatsapp}
      setWhatsapp={setWhatsapp}
      allowChapters={allowChapters}
      setAllowChapters={setAllowChapters}
      allowCarpool={allowCarpool}
      setAllowCarpool={setAllowCarpool}
    />,
    <StepLaunch
      key="launch"
      eventTitle={eventTitle}
      setEventTitle={setEventTitle}
      eventDate={eventDate}
      setEventDate={setEventDate}
      eventTime={eventTime}
      setEventTime={setEventTime}
      eventLocation={eventLocation}
      setEventLocation={setEventLocation}
      parentCommunity={parentCommunity}
    />,
  ];

  const hasFirstEvent = Boolean(eventTitle && eventDate && eventTime && eventLocation);

  return (
    <div className="onboarding-overlay">
      <div className="onboarding-container">
        {/* Progress bar */}
        <div className="progress-header">
          <div className="progress-bar-container">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`progress-bar-segment ${i <= step ? 'active' : 'inactive'}`}
              />
            ))}
          </div>
          <div className="progress-info">
            <div className="step-indicator">
              Step {step + 1} of {steps.length} · {stepLabels[step]}
            </div>
            <button onClick={onComplete} className="btn-cancel">
              Cancel
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="content-area">{steps[step]}</div>

        {/* Bottom buttons */}
        <div className="footer-actions">
          <button
            onClick={() => {
              if (step < steps.length - 1) setStep(step + 1);
              else handleFinish();
            }}
            disabled={!getCanProceed() || isSubmitting}
            className={`btn btn-primary interactive-press btn-continue ${getCanProceed() && !isSubmitting ? '' : 'disabled'}`}
          >
            {isSubmitting ? (
              parentCommunity ? 'Submitting Application...' : 'Launching Community...'
            ) : step < steps.length - 1 ? (
              <>
                Continue <ArrowRight size={18} />
              </>
            ) : parentCommunity ? (
              <>
                Submit Chapter Application <ArrowRight size={18} />
              </>
            ) : hasFirstEvent ? (
              <>
                Launch Community &amp; First Meetup <ArrowRight size={18} />
              </>
            ) : (
              <>
                Launch Community — Free Forever <ArrowRight size={18} />
              </>
            )}
          </button>

          {step > 0 ? (
            <button onClick={() => setStep(step - 1)} className="btn-back">
              Back
            </button>
          ) : (
            <button onClick={onComplete} className="btn-back">
              <ChevronLeft size={16} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
              Cancel
            </button>
          )}
        </div>
      </div>

      {coverCropDraft && (
        <ImageCropModal
          isOpen={true}
          imageSrc={coverCropDraft.src}
          fileName={coverCropDraft.fileName}
          aspectRatio={16 / 9}
          title="Crop & Position Community Cover"
          subtitle="Keep faces or key details inside the dashed safe zone so your cover fits cleanly on both Mobile & Desktop"
          onCancel={() => {
            if (coverCropDraft.revokeOnClose && coverCropDraft.src) URL.revokeObjectURL(coverCropDraft.src);
            setCoverCropDraft(null);
          }}
          onConfirm={(croppedFile, previewDataUrl) => {
            if (coverCropDraft.revokeOnClose && coverCropDraft.src) URL.revokeObjectURL(coverCropDraft.src);
            setCoverCropDraft(null);
            setCoverImageFile(croppedFile);
            setCoverImagePreview(previewDataUrl);
          }}
        />
      )}
    </div>
  );
}
