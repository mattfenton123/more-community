"use client";
import { useState } from 'react';
import dynamic from 'next/dynamic';
import {
  BookOpen,
  Car,
  Check,
  CaretDown as ChevronDown,
  CaretRight as ChevronRight,
  CaretUp as ChevronUp,
  Copy,
  DownloadSimple as Download,
  PencilSimple as Edit3,
  Eye,
  EyeSlash as EyeOff,
  Globe,
  Info,
  LinkSimple as Link2,
  EnvelopeSimple as Mail,
  ChatCircle as MessageCircle,
  Plus,
  ArrowsClockwise as RefreshCw,
  Shield,
  Sparkle as Sparkles,
  Trash as Trash2,
  Users,
} from '@phosphor-icons/react';
import { PREMADE_GUIDELINE_PACKS, QUICK_INSPIRATION_RULES } from '../../lib/guidelinesPacks';
import { getCommunitySlug } from '../../lib/communityLinks';
import {
  COMMUNITY_MODULES,
  DEFAULT_CLUB_WAIVER_TEXT,
  getEnabledModules,
} from '../../lib/communityExtras';
import ConfirmDialog, { useConfirmDialog } from '../ui/ConfirmDialog';

const LeaderEmailStudio = dynamic(() => import('./LeaderEmailStudio'), { ssr: false });

export default function SettingsTab({
  activeSisterChapters,
  community,
  communityEvents = [],
  communityVisibility,
  guidelinesDraft,
  handleAddCustomGuideline,
  handleAddInspirationRule,
  handleApplyPresetPack,
  handleEditClick,
  handleExportCSV,
  handleSaveGuidelines,
  isGuidelinesExpanded,
  isSavingGuidelines,
  newGuidelineInput,
  openSettingsGroup,
  pendingChapterApplications,
  pendingCollaborationsCount,
  requireApproval,
  selectedPackId,
  setCommunityVisibility,
  setDeleteConfirmChecked,
  setDeleteConfirmText,
  setGuidelinesDraft,
  setIsDeleteModalOpen,
  setIsGuidelinesExpanded,
  setModalType,
  setNewGuidelineInput,
  setOpenSettingsGroup,
  setRequireApproval,
  setWaConfig,
  toast,
  updateCommunity,
  generateChapterHandoverCode,
  userName = 'Leader',
  whatsappSettings
}) {
  const { confirm, confirmDialogProps } = useConfirmDialog();
  const [handoverKeepCoLeader, setHandoverKeepCoLeader] = useState(true);
  const [handoverLink, setHandoverLink] = useState('');
  const [isGeneratingHandover, setIsGeneratingHandover] = useState(false);
  const [externalJoinInput, setExternalJoinInput] = useState(community?.external_join_url || community?.website || '');
  const [organiserLabelInput, setOrganiserLabelInput] = useState(community?.organiser_display_label || '');
  const [configModuleId, setConfigModuleId] = useState(null);
  const [waiverTextDraft, setWaiverTextDraft] = useState(community?.waiver_text || DEFAULT_CLUB_WAIVER_TEXT);
  const [safeguardingLeadDraft, setSafeguardingLeadDraft] = useState(community?.safeguarding_lead_name || '');
  const [rhythmDraft, setRhythmDraft] = useState(
    Array.isArray(community?.first_timer_rhythm) && community.first_timer_rhythm.length > 0
      ? community.first_timer_rhythm.map((s) => (typeof s === 'string' ? s : `${s.title}: ${s.detail || ''}`.trim())).join('\n')
      : ''
  );
  const [kitDraft, setKitDraft] = useState(
    Array.isArray(community?.first_timer_kit) && community.first_timer_kit.length > 0
      ? community.first_timer_kit.join(', ')
      : ''
  );
  const [donateUrlDraft, setDonateUrlDraft] = useState(community?.donate_url || '');
  const [shopUrlDraft, setShopUrlDraft] = useState(community?.shop_url || '');
  const [supportPitchDraft, setSupportPitchDraft] = useState(community?.support_pitch || '');

  const activeModules = getEnabledModules(community);

  const toggleModule = (modId) => {
    const isOn = activeModules.includes(modId);
    const nextModules = isOn
      ? activeModules.filter((id) => id !== modId)
      : [...activeModules, modId];
    const extraPatch = { enabled_modules: nextModules };
    if (modId === 'waiver') extraPatch.require_waiver = !isOn;
    if (modId === 'safeguarding') {
      extraPatch.safeguarding_enabled = !isOn;
      extraPatch.show_helpline_footer = !isOn;
    }
    if (modId === 'fundraising') extraPatch.support_enabled = !isOn;
    updateCommunity(community.id, extraPatch);
    const meta = COMMUNITY_MODULES.find((m) => m.id === modId);
    toast.success(
      isOn ? `${meta?.name || 'Module'} Deactivated` : `${meta?.name || 'Module'} Activated ✓`,
      isOn
        ? 'Hidden cleanly from your page and event composer.'
        : 'Now active — click Configure below to customize it.'
    );
    if (!isOn) setConfigModuleId(modId);
    else if (configModuleId === modId) setConfigModuleId(null);
  };

  const currentListingMode =
    community?.listing_mode === 'draft' || community?.listing_mode === 'directory'
      ? community.listing_mode
      : 'hosted';
  const directoryClickCount = Math.max(0, Number(community?.directory_click_count) || 0);

  const isRootCommunity = !(community?.parent_community_id || community?.parentCommunityId);
  const currentRoyalty = Number.isFinite(Number(community?.chapter_royalty))
    ? Math.min(25, Math.max(0, Math.round(Number(community.chapter_royalty))))
    : 5;
  const chapterKeepsPct = 95 - currentRoyalty;

  const handleSaveRoyalty = (nextRate) => {
    const clamped = Math.min(25, Math.max(0, Math.round(Number(nextRate) || 0)));
    updateCommunity(community.id, { chapter_royalty: clamped });
    toast.success(
      `Network Royalty Set to ${clamped}%`,
      clamped === 0
        ? 'New chapters keep 95% of paid tickets (0% parent royalty; More 5%). Free events remain 100% free.'
        : `New chapters keep ${95 - clamped}% · Founding HQ receives ${clamped}% · More 5%. Existing chapters stay grandfathered.`
    );
  };

  const handleGenerateHandoverLink = async () => {
    if (!community?.id || typeof generateChapterHandoverCode !== 'function') return;
    setIsGeneratingHandover(true);
    try {
      const res = await generateChapterHandoverCode(community.id, { keepAsCoLeader: handoverKeepCoLeader });
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.morecommunity.app';
      const url = `${origin}/invite?handover=${encodeURIComponent(community.id)}&code=${encodeURIComponent(res.code)}`;
      setHandoverLink(url);
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url).catch(() => {});
      }
      toast.success('Handover Link Copied! 🤝', 'Send this single-use link to the new leader to transfer ownership.');
    } catch (err) {
      toast.error('Handover Link Failed', err?.message || 'Could not generate handover link.');
    } finally {
      setIsGeneratingHandover(false);
    }
  };
  return (
            <div style={{ padding: '0 20px', display: 'flex', flexDirection: 'column', gap: '14px', paddingBottom: '50px' }}>
              {/* Header Title */}
              <div style={{ marginBottom: '2px', paddingTop: '4px' }}>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                  Settings &amp; Controls
                </h2>
                <p style={{ margin: '4px 0 0', fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                  Manage community identity, guidelines, messaging channels, and privacy.
                </p>
              </div>

              {/* ─── GROUP 1: BRANDING & GUIDELINES (Accordion) ─── */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setOpenSettingsGroup(openSettingsGroup === 'branding' ? null : 'branding')}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '14px 16px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.82rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--brand-accent)' }}>
                      Branding &amp; Guidelines
                    </span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', color: 'var(--ink-secondary)' }}>
                      {(guidelinesDraft?.length || community?.guidelines?.length || 0) > 0 ? `${guidelinesDraft?.length || community?.guidelines?.length} rules set` : 'No rules yet'}
                    </span>
                  </div>
                  {openSettingsGroup === 'branding' ? <ChevronUp size={16} color="var(--ink-muted)" /> : <ChevronDown size={16} color="var(--ink-muted)" />}
                </button>
                {openSettingsGroup === 'branding' && (
                  <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>

              {/* Edit Microsite Profile */}
              <button 
                type="button"
                onClick={handleEditClick} 
                className="interactive-press" 
                style={{ 
                  display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 18px', 
                  background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', 
                  borderRadius: '14px', color: 'var(--ink-primary)', width: '100%', cursor: 'pointer', textAlign: 'left',
                  transition: 'border-color 0.2s, background 0.2s'
                }}
              >
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(236,72,153,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ec4899', flexShrink: 0 }}>
                  <Edit3 size={20} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.98rem', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '2px' }}>
                    Edit Community
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Cover photo, story description, location radius, cadence & links
                  </div>
                </div>
                <ChevronRight size={18} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
              </button>

              {/* Community Guidelines & Norms Accordion */}
              <div style={{ background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setIsGuidelinesExpanded(!isGuidelinesExpanded)}
                  className="interactive-press"
                  style={{
                    display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 18px',
                    width: '100%', background: 'transparent', border: 'none',
                    color: 'var(--ink-primary)', cursor: 'pointer', textAlign: 'left'
                  }}
                >
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(235, 87, 56,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--teal-400)', flexShrink: 0 }}>
                    <BookOpen size={20} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '2px' }}>
                      <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.98rem' }}>
                        Community Guidelines & Norms
                      </span>
                      {guidelinesDraft.length > 0 ? (
                        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', padding: '2px 8px', borderRadius: '999px', background: 'rgba(235, 87, 56,0.2)', color: 'var(--teal-300)', fontWeight: 600 }}>
                          {guidelinesDraft.length} {guidelinesDraft.length === 1 ? 'Rule' : 'Rules'} Active
                        </span>
                      ) : (
                        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', padding: '2px 8px', borderRadius: '999px', background: 'rgba(245,158,11,0.2)', color: '#fbbf24', fontWeight: 600 }}>
                          Not Set
                        </span>
                      )}
                    </div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                      Set safety expectations, pet etiquette, and welcoming norms
                    </div>
                  </div>
                  {isGuidelinesExpanded ? <ChevronUp size={18} color="var(--ink-secondary)" style={{ flexShrink: 0 }} /> : <ChevronDown size={18} color="var(--ink-secondary)" style={{ flexShrink: 0 }} />}
                </button>

                {isGuidelinesExpanded && (
                  <div style={{ padding: '0 18px 20px 18px', borderTop: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '16px', paddingTop: '16px' }}>
                    {/* Pre-made template pack selector */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '4px' }}>
                        <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.8rem', fontWeight: 700, color: 'var(--teal-300)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Sparkles size={14} /> Starter Rule Packs
                        </span>
                        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>Pick a pack to load pre-written rules, then customize them below</span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '8px' }}>
                        {PREMADE_GUIDELINE_PACKS.map(pack => {
                          const isRecommended = (pack.id === 'dogs' && (
                            (community?.name || '').toLowerCase().includes('dog') || 
                            (community?.name || '').toLowerCase().includes('golden') ||
                            (community?.tags || []).some(t => t.toLowerCase().includes('dog') || t.toLowerCase().includes('pet'))
                          ));
                          const isSelected = selectedPackId === pack.id;
                          return (
                            <div
                              key={pack.id}
                              style={{
                                padding: '12px',
                                background: isSelected ? 'rgba(235, 87, 56,0.12)' : isRecommended ? 'rgba(245,158,11,0.08)' : 'rgba(255,255,255,0.02)',
                                border: isSelected ? '1px solid var(--teal-500)' : isRecommended ? '1px solid rgba(245,158,11,0.4)' : '1px solid rgba(255,255,255,0.05)',
                                borderRadius: '10px',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                                gap: '8px'
                              }}
                            >
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                  <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 600, fontSize: '0.85rem', color: 'var(--ink-primary)' }}>{pack.name}</span>
                                  {isRecommended && (
                                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(245,158,11,0.25)', color: '#fbbf24', fontWeight: 700 }}>
                                      Best Fit
                                    </span>
                                  )}
                                </div>
                                <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--ink-secondary)', margin: '0 0 6px 0', lineHeight: 1.4 }}>{pack.desc}</p>
                                <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                                  • {pack.rules.length} pre-written rules
                                </div>
                              </div>
                              <div style={{ marginTop: '8px' }}>
                                {guidelinesDraft.length === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => handleApplyPresetPack(pack, true)}
                                    className="interactive-press"
                                    style={{
                                      width: '100%', padding: '8px 12px', borderRadius: '8px', border: 'none',
                                      background: isSelected ? 'var(--teal-500)' : 'rgba(235, 87, 56,0.2)',
                                      color: isSelected ? '#000' : 'var(--teal-300)',
                                      fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer',
                                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                                    }}
                                  >
                                    <Check size={13} /> Load Starter Rules ({pack.rules.length})
                                  </button>
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <button
                                      type="button"
                                      onClick={() => handleApplyPresetPack(pack, false)}
                                      className="interactive-press"
                                      style={{
                                        width: '100%', padding: '7px 10px', borderRadius: '6px',
                                        border: '1px solid rgba(235, 87, 56,0.3)',
                                        background: 'rgba(235, 87, 56,0.15)',
                                        color: 'var(--teal-300)',
                                        fontFamily: 'var(--font-body)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px'
                                      }}
                                    >
                                      <Plus size={13} /> + Add to My Rules
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const confirmed = await confirm({
                                          title: `Replace ${guidelinesDraft.length} current rules?`,
                                          description: `This will replace your current draft rules with the ${pack.rules.length} rules from "${pack.name}".`,
                                          confirmLabel: 'Replace rules',
                                          tone: 'warning',
                                        });
                                        if (confirmed) {
                                          handleApplyPresetPack(pack, true);
                                        }
                                      }}
                                      className="interactive-press"
                                      style={{
                                        width: '100%', padding: '5px 8px', borderRadius: '6px',
                                        border: '1px solid var(--hairline-border)',
                                        background: 'var(--surface-elevated)',
                                        color: 'var(--ink-secondary)',
                                        fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 500, cursor: 'pointer',
                                        textAlign: 'center'
                                      }}
                                    >
                                      Replace all with this template
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Quick Inspiration Chips */}
                    <div>
                      <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-secondary)', marginBottom: '8px' }}>
                        💡 Tap any rule to add instantly:
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {QUICK_INSPIRATION_RULES.map((rule, idx) => {
                          const isAlreadyAdded = guidelinesDraft.some(r => r.toLowerCase().trim() === rule.toLowerCase().trim());
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleAddInspirationRule(rule)}
                              disabled={isAlreadyAdded}
                              className="interactive-press"
                              style={{
                                padding: '6px 12px',
                                borderRadius: '999px',
                                border: isAlreadyAdded ? '1px solid rgba(255,255,255,0.04)' : '1px solid rgba(235, 87, 56,0.3)',
                                background: isAlreadyAdded ? 'rgba(255,255,255,0.02)' : 'rgba(235, 87, 56,0.08)',
                                color: isAlreadyAdded ? 'var(--ink-muted)' : 'var(--teal-300)',
                                fontFamily: 'var(--font-body)', fontSize: '0.75rem',
                                cursor: isAlreadyAdded ? 'default' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              {isAlreadyAdded ? <Check size={12} /> : <Plus size={12} />}
                              <span>{rule}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Active Guidelines Draft List */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.85rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                          Your Group Guidelines ({guidelinesDraft.length})
                        </span>
                        {guidelinesDraft.length > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              const confirmed = await confirm({
                                title: 'Clear all draft guidelines?',
                                description: 'All unsaved guideline rules in your draft list will be cleared.',
                                confirmLabel: 'Clear all',
                                tone: 'danger',
                              });
                              if (confirmed) setGuidelinesDraft([]);
                            }}
                            style={{ background: 'none', border: 'none', color: 'var(--rose-400)', fontFamily: 'var(--font-body)', fontSize: '0.75rem', cursor: 'pointer', padding: 0 }}
                          >
                            Clear all
                          </button>
                        )}
                      </div>

                      {guidelinesDraft.length === 0 ? (
                        <div style={{ padding: '20px', borderRadius: '10px', background: 'var(--surface-elevated)', border: '1px dashed var(--hairline-border-strong)', textAlign: 'center', color: 'var(--ink-secondary)', fontFamily: 'var(--font-body)', fontSize: '0.82rem' }}>
                          No guidelines set yet. Choose a starter pack above or type a custom rule below.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {guidelinesDraft.map((rule, idx) => (
                            <div
                              key={idx}
                              style={{
                                display: 'flex', alignItems: 'center', gap: '10px',
                                padding: '10px 14px', background: 'var(--surface-elevated)',
                                border: '1px solid var(--hairline-border)', borderRadius: '10px'
                              }}
                            >
                              <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.78rem', fontWeight: 700, color: 'var(--teal-400)', minWidth: '22px' }}>
                                #{idx + 1}
                              </span>
                              <input
                                type="text"
                                value={rule}
                                onChange={e => {
                                  const newVal = e.target.value;
                                  setGuidelinesDraft(prev => prev.map((r, i) => i === idx ? newVal : r));
                                }}
                                style={{
                                  flex: 1, background: 'transparent', border: 'none',
                                  color: 'var(--ink-primary)', fontFamily: 'var(--font-body)', fontSize: '0.85rem', outline: 'none'
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => setGuidelinesDraft(prev => prev.filter((_, i) => i !== idx))}
                                style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' }}
                                title="Remove rule"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Add Custom Rule Input */}
                    <form onSubmit={handleAddCustomGuideline} style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        value={newGuidelineInput}
                        onChange={e => setNewGuidelineInput(e.target.value)}
                        placeholder="Type a custom guideline (e.g. Bring dog waste bags & water)..."
                        style={{
                          flex: 1, padding: '10px 14px', background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border-strong)', borderRadius: '8px',
                          color: 'var(--ink-primary)', fontFamily: 'var(--font-body)', fontSize: '0.85rem', outline: 'none'
                        }}
                      />
                      <button
                        type="submit"
                        disabled={!newGuidelineInput.trim()}
                        className="interactive-press"
                        style={{
                          padding: '0 16px', background: newGuidelineInput.trim() ? 'rgba(235, 87, 56,0.2)' : 'rgba(255,255,255,0.05)',
                          border: newGuidelineInput.trim() ? '1px solid rgba(235, 87, 56,0.4)' : '1px solid rgba(255,255,255,0.08)',
                          borderRadius: '8px', color: newGuidelineInput.trim() ? 'var(--teal-300)' : 'var(--ink-muted)',
                          fontFamily: 'var(--font-body)', fontSize: '0.82rem', fontWeight: 700, cursor: newGuidelineInput.trim() ? 'pointer' : 'default',
                          display: 'flex', alignItems: 'center', gap: '4px'
                        }}
                      >
                        <Plus size={14} /> Add
                      </button>
                    </form>

                    {/* Save Guidelines Action Bar */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '8px', borderTop: '1px solid var(--hairline-border)' }}>
                      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                        Changes are published to your public community page immediately.
                      </span>
                      <button
                        type="button"
                        onClick={handleSaveGuidelines}
                        disabled={isSavingGuidelines}
                        className="btn btn-primary interactive-press"
                        style={{
                          padding: '8px 18px', fontSize: '0.85rem', borderRadius: '8px',
                          display: 'flex', alignItems: 'center', gap: '6px'
                        }}
                      >
                        <Check size={14} /> {isSavingGuidelines ? 'Saving...' : 'Save Guidelines'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
                  </div>
                )}
              </div>

              {/* ─── GROUP 2: CHAT & MESSAGING (Accordion) ─── */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setOpenSettingsGroup(openSettingsGroup === 'messaging' ? null : 'messaging')}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '14px 16px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.82rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--teal-300)' }}>
                      Communication &amp; Messaging
                    </span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: (community?.whatsapp_group || whatsappSettings?.[community?.id]?.groupLink) ? 'rgba(37,211,102,0.16)' : 'var(--surface-elevated)', color: (community?.whatsapp_group || whatsappSettings?.[community?.id]?.groupLink) ? '#16a34a' : 'var(--ink-secondary)', border: '1px solid var(--hairline-border)' }}>
                      {(community?.whatsapp_group || whatsappSettings?.[community?.id]?.groupLink) ? 'WhatsApp Linked' : 'WhatsApp Not Set'}
                    </span>
                  </div>
                  {openSettingsGroup === 'messaging' ? <ChevronUp size={16} color="var(--ink-muted)" /> : <ChevronDown size={16} color="var(--ink-muted)" />}
                </button>
                {openSettingsGroup === 'messaging' && (
                  <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>

              {/* WhatsApp Integration Button */}
              <button 
                type="button"
                onClick={() => { 
                  const existingWa = (whatsappSettings && community?.id && whatsappSettings[community.id]) || {};
                  setWaConfig({ 
                    businessConnected: Boolean(existingWa.businessConnected), 
                    groupLink: existingWa.groupLink || community?.whatsapp_group || '' 
                  }); 
                  setModalType('whatsapp'); 
                }} 
                className="interactive-press" 
                style={{ 
                  display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 18px', 
                  background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', 
                  borderRadius: '14px', color: 'var(--ink-primary)', width: '100%', cursor: 'pointer', textAlign: 'left',
                  transition: 'border-color 0.2s, background 0.2s'
                }}
              >
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(37,211,102,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#25D366', flexShrink: 0 }}>
                  <MessageCircle size={22} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '2px' }}>
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.98rem', fontWeight: 600, color: 'var(--ink-primary)' }}>
                      WhatsApp Integration
                    </span>
                    {community?.whatsapp_group || (whatsappSettings && community?.id && whatsappSettings[community.id]?.groupLink) ? (
                      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', padding: '2px 8px', borderRadius: '999px', background: 'rgba(37,211,102,0.2)', color: '#25D366', fontWeight: 600 }}>
                        Active Link
                      </span>
                    ) : (
                      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', padding: '2px 8px', borderRadius: '999px', background: 'var(--surface-elevated)', color: 'var(--ink-secondary)', fontWeight: 600 }}>
                        Not Set
                      </span>
                    )}
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Connect official group chat link & toggle WhatsApp meetup alerts
                  </div>
                </div>
                <ChevronRight size={18} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
              </button>
                  </div>
                )}
              </div>

              {/* ─── GROUP 2B: MEMBER EMAILS & RSVP NOTES (Accordion) ─── */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setOpenSettingsGroup(openSettingsGroup === 'emails' ? null : 'emails')}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '14px 16px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <Mail size={15} color="var(--brand-accent)" />
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.82rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--brand-accent)' }}>
                      Member Emails &amp; RSVP Notes
                    </span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'rgba(235, 87, 56, 0.12)', border: '1px solid rgba(235, 87, 56, 0.3)', color: 'var(--brand-accent)' }}>
                      Weekly Roundup + Host Note
                    </span>
                  </div>
                  {openSettingsGroup === 'emails' ? <ChevronUp size={16} color="var(--ink-muted)" /> : <ChevronDown size={16} color="var(--ink-muted)" />}
                </button>
                {openSettingsGroup === 'emails' && (
                  <div style={{ padding: '0 14px 16px' }}>
                    <LeaderEmailStudio
                      community={community}
                      events={communityEvents}
                      userName={userName}
                      toast={toast}
                    />
                  </div>
                )}
              </div>

              {/* ─── GROUP 3: ACCESS & SAFETY (Accordion) ─── */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setOpenSettingsGroup(openSettingsGroup === 'access' ? null : 'access')}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '14px 16px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.82rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--teal-300)' }}>
                      Access &amp; Collaboration
                    </span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', color: 'var(--ink-secondary)' }}>
                      Side-Groups: {(community.allow_member_groups ?? community.allowMemberGroups ?? true) ? 'On' : 'Off'} · {communityVisibility}
                    </span>
                  </div>
                  {openSettingsGroup === 'access' ? <ChevronUp size={16} color="var(--ink-muted)" /> : <ChevronDown size={16} color="var(--ink-muted)" />}
                </button>
                {openSettingsGroup === 'access' && (
                  <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>

              {/* Community Visibility */}
              <div style={{ padding: '16px 18px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '12px' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(59,130,246,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6', flexShrink: 0 }}>
                    {communityVisibility === 'public' ? <Eye size={20} /> : <EyeOff size={20} />}
                  </div>
                  <div>
                    <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.98rem', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '2px' }}>
                      Community Visibility
                    </div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                      Control who can discover and preview your group
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {['public', 'private', 'invite-only'].map(v => (
                    <button key={v} onClick={() => { 
                      setCommunityVisibility(v);
                      updateCommunity(community.id, { visibility: v });
                      toast.info('Visibility updated', `Community is now ${v}`);
                    }} className="interactive-press" style={{
                      flex: 1, padding: '10px 12px', borderRadius: '8px',
                      background: communityVisibility === v ? 'rgba(235, 87, 56,0.2)' : 'var(--surface-card)',
                      border: communityVisibility === v ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                      color: communityVisibility === v ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                      fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 700, textTransform: 'capitalize', cursor: 'pointer'
                    }}>
                      {v}
                    </button>
                  ))}
                </div>
                <div style={{ marginTop: '10px', fontSize: '0.76rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                  {communityVisibility === 'public' && (
                    <span>🌍 <strong>Public:</strong> Listed in Discover &amp; Events. Anyone can browse and join{requireApproval ? ' (after your approval)' : ''}.</span>
                  )}
                  {communityVisibility === 'private' && (
                    <span>🔒 <strong>Private:</strong> Listed in Discover so people can request to join, but events, photos, feed, and chat stay hidden until you approve them.</span>
                  )}
                  {communityVisibility === 'invite-only' && (
                    <span>🎟️ <strong>Invite-Only:</strong> Hidden from Discover, Events, and search. Only people with your private invite link below can preview and join.</span>
                  )}
                </div>
                {communityVisibility === 'invite-only' && (
                  <div style={{ marginTop: '12px', padding: '12px', borderRadius: '11px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--brand-accent)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Link2 size={13} /> Private Invite Link
                    </div>
                    <div style={{ fontSize: '0.77rem', color: 'var(--ink-primary)', fontFamily: 'monospace', wordBreak: 'break-all', padding: '7px 9px', borderRadius: '8px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                      {community?.invite_code
                        ? `${typeof window !== 'undefined' ? window.location.origin : 'https://www.morecommunity.app'}/community/${getCommunitySlug(community, [])}?invite=${community.invite_code}`
                        : 'Generating invite link...'}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={!community?.invite_code}
                        onClick={() => {
                          if (!community?.invite_code) return;
                          const url = `${window.location.origin}/community/${getCommunitySlug(community, [])}?invite=${community.invite_code}`;
                          navigator.clipboard?.writeText(url);
                          toast.success('Invite Link Copied! 🎟️', 'Share this private link with people you want to invite.');
                        }}
                        className="btn btn-primary interactive-press"
                        style={{ padding: '7px 12px', borderRadius: '9px', fontSize: '0.75rem', fontWeight: 700, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <Copy size={12} /> Copy Invite Link
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const newCode = Math.random().toString(36).slice(2, 12);
                          updateCommunity(community.id, { invite_code: newCode });
                          toast.info('New Invite Link Created', 'Previous invite links will no longer work.');
                        }}
                        className="btn btn-outline interactive-press"
                        style={{ padding: '7px 11px', borderRadius: '9px', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <RefreshCw size={12} /> Regenerate Link
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Member Approval */}
              <div style={{ padding: '16px 18px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(139,92,246,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a78bfa', flexShrink: 0 }}>
                  <Shield size={20} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.98rem', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '2px' }}>
                    Require Member Approval
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                    New members must be vetted and approved before accessing chat
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => { 
                    const newVal = !requireApproval;
                    setRequireApproval(newVal); 
                    updateCommunity(community.id, { require_approval: newVal });
                    toast.info(newVal ? 'Approval required' : 'Auto-approve enabled', newVal ? 'You\'ll review join requests' : 'Members join instantly'); 
                  }} 
                  style={{
                    width: '46px', height: '26px', borderRadius: '99px', border: requireApproval ? 'none' : '1px solid var(--hairline-border-strong)',
                    background: requireApproval ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                    position: 'relative', cursor: 'pointer', transition: 'background 0.2s', flexShrink: 0
                  }}
                >
                  <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'white', position: 'absolute', top: '2px', left: requireApproval ? '22px' : '2px', transition: 'left 0.2s' }}></div>
                </button>
              </div>

              {/* Accept Guest Sessions & Sponsor Pitches Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 18px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(235, 87, 56,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--teal-400)', flexShrink: 0 }}>
                  <Sparkles size={20} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.98rem', fontWeight: 600, color: 'var(--ink-primary)' }}>
                      Accept Guest Sessions & Sponsor Pitches
                    </div>
                    {pendingCollaborationsCount > 0 && (
                      <span style={{
                        background: '#ef4444',
                        color: 'var(--ink-primary)',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '99px'
                      }}>
                        {pendingCollaborationsCount} Pending
                      </span>
                    )}
                    <button 
                      type="button"
                      onClick={() => setModalType('pitches-review')}
                      title="Review guest session pitches and sponsor perks"
                      className="interactive-press"
                      style={{
                        background: 'none', border: 'none', padding: '2px',
                        color: 'var(--teal-400)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center'
                      }}
                    >
                      <Info size={16} />
                    </button>
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                    Allow local guides, instructors &amp; venues to suggest sessions or member perks
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => { 
                    const newVal = !(community.accepts_pitches ?? true);
                    updateCommunity(community.id, { accepts_pitches: newVal });
                    toast.info(newVal ? 'Collaborations Enabled' : 'Collaborations Disabled', newVal ? 'Instructors & sponsors can propose sessions' : 'Incoming pitches hidden from your page'); 
                  }} 
                  style={{
                    width: '46px', height: '26px', borderRadius: '99px', border: (community.accepts_pitches ?? true) ? 'none' : '1px solid var(--hairline-border-strong)',
                    background: (community.accepts_pitches ?? true) ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                    position: 'relative', cursor: 'pointer', transition: 'background 0.2s', flexShrink: 0
                  }}
                >
                  <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'white', position: 'absolute', top: '2px', left: (community.accepts_pitches ?? true) ? '22px' : '2px', transition: 'left 0.2s' }}></div>
                </button>
              </div>

              {/* Pitches & Collaborations Action Callout */}
              {(community.accepts_pitches ?? true) && (
                <div style={{
                  marginTop: '-4px',
                  marginBottom: '6px',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  background: pendingCollaborationsCount > 0 ? 'rgba(239, 68, 68, 0.08)' : 'rgba(235, 87, 56, 0.05)',
                  border: pendingCollaborationsCount > 0 ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(235, 87, 56, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '1.05rem' }}>🤝</span>
                    <div>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                        {pendingCollaborationsCount > 0 
                          ? `${pendingCollaborationsCount} Pitch${pendingCollaborationsCount > 1 ? 'es' : ''} & Session Proposal${pendingCollaborationsCount > 1 ? 's' : ''} Awaiting Review` 
                          : 'Guest Sessions & Sponsor Partnerships Active'}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                        Review guest workshop pitches, sponsor perks, and member proposals
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setModalType('pitches-review')}
                    className="btn btn-outline interactive-press"
                    style={{ padding: '6px 12px', fontSize: '0.78rem', borderRadius: '8px', color: 'var(--teal-300)', borderColor: 'rgba(235, 87, 56, 0.4)' }}
                  >
                    Review Pitches & Partnerships →
                  </button>
                </div>
              )}

              {/* Multi-Town Chapter Network Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 18px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(56, 189, 248, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8', flexShrink: 0 }}>
                  <Globe size={20} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.98rem', fontWeight: 600, color: 'var(--ink-primary)' }}>
                      Multi-Town Chapter Network
                    </div>
                    {pendingChapterApplications.length > 0 && (
                      <span style={{
                        background: '#ef4444',
                        color: 'var(--ink-primary)',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '99px'
                      }}>
                        {pendingChapterApplications.length} Pending
                      </span>
                    )}
                    <button 
                      type="button"
                      onClick={() => setModalType('chapter-info')}
                      title="Learn what is shown, where it appears, and how expansion works"
                      className="interactive-press"
                      style={{
                        background: 'none', border: 'none', padding: '2px',
                        color: 'var(--teal-400)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center'
                      }}
                    >
                      <Info size={16} />
                    </button>
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                    Allow leaders in other villages or towns to launch official chapters of your community ({activeSisterChapters.length} active)
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => { 
                    const currentVal = community.allow_chapters ?? community.allowChapters ?? true;
                    const newVal = !currentVal;
                    updateCommunity(community.id, { allow_chapters: newVal, allowChapters: newVal });
                    toast.info(newVal ? 'Chapters Enabled' : 'Chapters Disabled', newVal ? 'Chapter expansion banner is now visible on your page' : 'Chapter expansion banner hidden from your page'); 
                  }} 
                  style={{
                    width: '46px', height: '26px', borderRadius: '99px',
                    background: (community.allow_chapters ?? community.allowChapters ?? true) ? 'var(--brand-accent)' : 'var(--surface-elevated)', border: (community.allow_chapters ?? community.allowChapters ?? true) ? 'none' : '1px solid var(--hairline-border-strong)',
                    position: 'relative', cursor: 'pointer', transition: 'background 0.2s', flexShrink: 0
                  }}
                >
                  <div style={{
                    width: '22px', height: '22px', borderRadius: '50%', background: 'white', position: 'absolute', top: '2px',
                    left: (community.allow_chapters ?? community.allowChapters ?? true) ? '22px' : '2px', transition: 'left 0.2s'
                  }}></div>
                </button>
              </div>

              {/* Chapter Management Callout + Flexible Royalty & Umbrella PLI Controls */}
              {(community.allow_chapters ?? community.allowChapters ?? true) && (
                <div style={{
                  marginTop: '-4px',
                  marginBottom: '6px',
                  padding: '14px 16px',
                  borderRadius: '12px',
                  background: pendingChapterApplications.length > 0 ? 'rgba(239, 68, 68, 0.08)' : 'rgba(56, 189, 248, 0.05)',
                  border: pendingChapterApplications.length > 0 ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(56, 189, 248, 0.15)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '1.05rem' }}>🏛️</span>
                      <div>
                        <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                          {pendingChapterApplications.length > 0 
                            ? `${pendingChapterApplications.length} Chapter Application${pendingChapterApplications.length > 1 ? 's' : ''} Awaiting Review` 
                            : `${activeSisterChapters.length} Active Sister Chapter${activeSisterChapters.length === 1 ? '' : 's'}`}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                          Network HQ roll-up, chapter handovers, broadcasts &amp; applications
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setModalType('chapter-info')}
                      className="btn btn-outline interactive-press"
                      style={{ padding: '6px 12px', fontSize: '0.78rem', borderRadius: '8px', color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)' }}
                    >
                      Open Multi-Chapter HQ →
                    </button>
                  </div>

                  {/* Flexible Parent/Child Royalty Selector (Root/Parent Communities Only) */}
                  {isRootCommunity && (
                    <div style={{
                      padding: '12px 14px',
                      borderRadius: '10px',
                      background: 'var(--surface-card)',
                      border: '1px solid var(--hairline-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                            Default Paid Ticket Royalty for New Chapters
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)' }}>
                            Choose 0% for free/grassroots networks or up to 25% for paid licensed chapters
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <input
                            type="number"
                            min={0}
                            max={25}
                            step={1}
                            value={currentRoyalty}
                            onChange={(e) => handleSaveRoyalty(e.target.value)}
                            aria-label="Chapter royalty percentage"
                            style={{
                              width: '58px',
                              padding: '5px 8px',
                              borderRadius: '8px',
                              border: '1px solid var(--hairline-border-strong)',
                              background: 'var(--surface-elevated)',
                              color: 'var(--ink-primary)',
                              fontSize: '0.82rem',
                              fontWeight: 700,
                              textAlign: 'center'
                            }}
                          />
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>%</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {[0, 5, 10, 15, 20, 25].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => handleSaveRoyalty(pct)}
                            className="interactive-press"
                            style={{
                              padding: '4px 10px',
                              borderRadius: '99px',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              border: currentRoyalty === pct ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                              background: currentRoyalty === pct ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                              color: currentRoyalty === pct ? 'var(--brand-accent)' : 'var(--ink-secondary)'
                            }}
                          >
                            {pct === 0 ? '0% (Grassroots)' : `${pct}%`}
                          </button>
                        ))}
                      </div>

                      <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', lineHeight: 1.45, paddingTop: '2px' }}>
                        <strong style={{ color: 'var(--ink-primary)' }}>Paid Ticket Split:</strong>{' '}
                        Local Chapter keeps <strong style={{ color: '#10b981' }}>{chapterKeepsPct}%</strong> · Founding HQ receives <strong style={{ color: '#38bdf8' }}>{currentRoyalty}%</strong> · More Platform <strong>5%</strong>. Free events always keep 100% (£0 fees). Existing chapters stay grandfathered at their locked rate.
                      </div>
                    </div>
                  )}

                  {/* Umbrella PLI Coverage Toggle (Root/Parent Communities Only) */}
                  {isRootCommunity && (
                    <div style={{
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: 'var(--surface-card)',
                      border: '1px solid var(--hairline-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '9px', minWidth: 0 }}>
                        <Shield size={17} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                            Umbrella PLI Covers Official Chapters
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                            Display your verified Public Liability Insurance badge across all approved sister chapters (only enable if your insurer covers chapter leaders).
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !Boolean(community.umbrella_pli_covers_chapters);
                          updateCommunity(community.id, { umbrella_pli_covers_chapters: nextVal });
                          toast.info(
                            nextVal ? 'Umbrella PLI Enabled' : 'Umbrella PLI Disabled',
                            nextVal
                              ? 'Approved chapters now show coverage under your recorded parent PLI policy.'
                              : 'Each chapter must record its own independent PLI policy.'
                          );
                        }}
                        style={{
                          width: '44px', height: '24px', borderRadius: '99px',
                          border: community.umbrella_pli_covers_chapters ? 'none' : '1px solid var(--hairline-border-strong)',
                          background: community.umbrella_pli_covers_chapters ? '#10b981' : 'var(--surface-elevated)',
                          position: 'relative', cursor: 'pointer', transition: 'background 0.2s', flexShrink: 0
                        }}
                      >
                        <div style={{
                          width: '20px', height: '20px', borderRadius: '50%', background: 'white', position: 'absolute', top: '2px',
                          left: community.umbrella_pli_covers_chapters ? '22px' : '2px', transition: 'left 0.2s'
                        }} />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Community Carpool & Lift Sharing Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 18px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981', flexShrink: 0 }}>
                  <Car size={20} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.98rem', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '2px' }}>
                    Community Carpool & Lift Sharing
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                    Allow attendees to offer spare seats and coordinate lifts on your event pages
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const currentVal = community.allow_carpool ?? community.allowCarpool ?? true;
                    const newVal = !currentVal;
                    updateCommunity(community.id, { allow_carpool: newVal, allowCarpool: newVal });
                    toast.info(newVal ? 'Carpool Enabled' : 'Carpool Disabled', newVal ? 'Share a Lift section is visible on your event pages' : 'Share a Lift section hidden from your event pages');
                  }}
                  style={{
                    width: '46px', height: '26px', borderRadius: '99px', border: (community.allow_carpool ?? community.allowCarpool ?? true) ? 'none' : '1px solid var(--hairline-border-strong)',
                    background: (community.allow_carpool ?? community.allowCarpool ?? true) ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                    position: 'relative', cursor: 'pointer', transition: 'background 0.2s', flexShrink: 0
                  }}
                >
                  <div style={{
                    width: '22px', height: '22px', borderRadius: '50%', background: 'white', position: 'absolute', top: '2px',
                    left: (community.allow_carpool ?? community.allowCarpool ?? true) ? '22px' : '2px', transition: 'left 0.2s'
                  }}></div>
                </button>
              </div>

              {/* +1 Named Guest Passes Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 18px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f59e0b', flexShrink: 0 }}>
                  <Users size={20} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.98rem', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '2px' }}>
                    +1 Named Guest Passes (Bring a Friend)
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                    Allow members to reserve an extra spot for a friend (+1) on your event pages
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const currentVal = community.allow_guests ?? community.allowGuests ?? true;
                    const newVal = !currentVal;
                    updateCommunity(community.id, { allow_guests: newVal, allowGuests: newVal });
                    toast.info(newVal ? 'Guest Passes Enabled' : 'Guest Passes Disabled', newVal ? 'Members can bring a +1 to your events' : 'Guest pass option hidden from event RSVPs');
                  }}
                  style={{
                    width: '46px', height: '26px', borderRadius: '99px', border: (community.allow_guests ?? community.allowGuests ?? true) ? 'none' : '1px solid var(--hairline-border-strong)',
                    background: (community.allow_guests ?? community.allowGuests ?? true) ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                    position: 'relative', cursor: 'pointer', transition: 'background 0.2s', flexShrink: 0
                  }}
                >
                  <div style={{
                    width: '22px', height: '22px', borderRadius: '50%', background: 'white', position: 'absolute', top: '2px',
                    left: (community.allow_guests ?? community.allowGuests ?? true) ? '22px' : '2px', transition: 'left 0.2s'
                  }}></div>
                </button>
              </div>

              {/* Member Side-Group Chats Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 18px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(13, 148, 136, 0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--teal-300)', flexShrink: 0 }}>
                  <MessageCircle size={20} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.98rem', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '2px' }}>
                    Allow Member Side-Group Chats
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                    Let members spin up small private group chats (e.g. carpool, coffee crew) with fellow members
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const currentVal = community.allow_member_groups ?? community.allowMemberGroups ?? true;
                    const newVal = !currentVal;
                    updateCommunity(community.id, { allow_member_groups: newVal, allowMemberGroups: newVal });
                    toast.info(
                      newVal ? 'Member Side-Groups Enabled' : 'Member Side-Groups Disabled',
                      newVal
                        ? 'Members can create private side-group chats in this community'
                        : 'Only leaders and co-leaders can create new group chats in this community'
                    );
                  }}
                  style={{
                    width: '46px', height: '26px', borderRadius: '99px', border: (community.allow_member_groups ?? community.allowMemberGroups ?? true) ? 'none' : '1px solid var(--hairline-border-strong)',
                    background: (community.allow_member_groups ?? community.allowMemberGroups ?? true) ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                    position: 'relative', cursor: 'pointer', transition: 'background 0.2s', flexShrink: 0
                  }}
                >
                  <div style={{
                    width: '22px', height: '22px', borderRadius: '50%', background: 'white', position: 'absolute', top: '2px',
                    left: (community.allow_member_groups ?? community.allowMemberGroups ?? true) ? '22px' : '2px', transition: 'left 0.2s'
                  }}></div>
                </button>
              </div>
                  </div>
                )}
              </div>

              {/* ─── GROUP 3.5: OPTIONAL COMMUNITY MODULES (KEEP UI CLEAN) ─── */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setOpenSettingsGroup(openSettingsGroup === 'modules' ? null : 'modules')}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '14px 16px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.82rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#38bdf8' }}>
                      Community Modules (Optional Add-Ons)
                    </span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: activeModules.length > 0 ? 'rgba(56, 189, 248, 0.14)' : 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', color: activeModules.length > 0 ? '#38bdf8' : 'var(--ink-muted)' }}>
                      {activeModules.length} Active · Activate Only What You Need
                    </span>
                  </div>
                  {openSettingsGroup === 'modules' ? <ChevronUp size={16} color="var(--ink-muted)" /> : <ChevronDown size={16} color="var(--ink-muted)" />}
                </button>
                {openSettingsGroup === 'modules' && (
                  <div style={{ padding: '0 14px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                        Keep your page clean &amp; minimal by default. Activate extra modules below only if your club needs them.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const allIds = COMMUNITY_MODULES.map((m) => m.id);
                          updateCommunity(community.id, {
                            enabled_modules: allIds,
                            require_waiver: true,
                            safeguarding_enabled: true,
                            show_helpline_footer: true,
                            support_enabled: true,
                          });
                          toast.success('Outdoor & Wellbeing Pack Activated ✓', 'All 6 community modules are now active.');
                        }}
                        className="btn btn-outline interactive-press"
                        style={{ padding: '6px 11px', fontSize: '0.74rem', borderRadius: '8px', fontWeight: 700, color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)' }}
                      >
                        ⚡ Activate Outdoor &amp; Wellbeing Pack
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
                      {COMMUNITY_MODULES.map((mod) => {
                        const isActive = activeModules.includes(mod.id);
                        const isConfiguring = configModuleId === mod.id && isActive;
                        return (
                          <div
                            key={mod.id}
                            style={{
                              padding: '13px 14px',
                              borderRadius: '14px',
                              background: isActive ? 'rgba(56, 189, 248, 0.06)' : 'var(--surface-elevated)',
                              border: isActive ? '1.5px solid rgba(56, 189, 248, 0.4)' : '1px solid var(--hairline-border)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '1.15rem' }}>{mod.icon}</span>
                                <div>
                                  <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--ink-primary)', lineHeight: 1.2 }}>{mod.name}</div>
                                  <span style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase' }}>{mod.badge}</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleModule(mod.id)}
                                className="interactive-press"
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: '99px',
                                  fontSize: '0.72rem',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  border: isActive ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--hairline-border-strong)',
                                  background: isActive ? 'rgba(16, 185, 129, 0.16)' : 'var(--surface-card)',
                                  color: isActive ? '#10b981' : 'var(--ink-primary)',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {isActive ? 'Active ✓' : 'Activate'}
                              </button>
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                              {mod.shortDesc}
                            </div>
                            {isActive && ['waiver', 'first_timer', 'safeguarding', 'fundraising'].includes(mod.id) && (
                              <button
                                type="button"
                                onClick={() => setConfigModuleId(isConfiguring ? null : mod.id)}
                                style={{ alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0, color: '#38bdf8', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                              >
                                {isConfiguring ? 'Hide Settings ↑' : 'Configure Module →'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Contextual Module Config Panel (only shown for the 1 active module being edited) */}
                    {configModuleId === 'waiver' && activeModules.includes('waiver') && (
                      <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid rgba(56, 189, 248, 0.35)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                          🛡️ Configure Digital Member Waiver ({Object.keys(community?.waiver_signatures || {}).length} signed)
                        </div>
                        <textarea
                          rows={4}
                          value={waiverTextDraft}
                          onChange={(e) => setWaiverTextDraft(e.target.value)}
                          placeholder={DEFAULT_CLUB_WAIVER_TEXT}
                          style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem', fontFamily: 'inherit', boxSizing: 'border-box' }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateCommunity(community.id, { require_waiver: true, waiver_text: waiverTextDraft.trim() || DEFAULT_CLUB_WAIVER_TEXT });
                            toast.success('Digital Waiver Saved ✓', 'Members can sign once and show a green ✓ Waiver badge in Roll Call.');
                          }}
                          className="btn btn-primary interactive-press"
                          style={{ alignSelf: 'flex-start', padding: '7px 14px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF' }}
                        >
                          Save Waiver Text
                        </button>
                      </div>
                    )}

                    {configModuleId === 'first_timer' && activeModules.includes('first_timer') && (
                      <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid rgba(56, 189, 248, 0.35)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                          👋 Configure First-Timer Guide &amp; Kit List
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '4px' }}>
                            Session Rhythm (one step per line, e.g. &quot;Gather: Opening huddle &amp; safety briefing&quot;)
                          </label>
                          <textarea
                            rows={4}
                            value={rhythmDraft}
                            onChange={(e) => setRhythmDraft(e.target.value)}
                            placeholder={'Gather: Opening huddle & welcome new faces\nWarm In: Gentle breathwork & movement\nActivity: Go together at your own pace\nClose: Warm drinks & chat'}
                            style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem', fontFamily: 'inherit', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '4px' }}>
                            What to Bring (comma-separated items)
                          </label>
                          <input
                            type="text"
                            value={kitDraft}
                            onChange={(e) => setKitDraft(e.target.value)}
                            placeholder="Towel / Dryrobe, Swim shorts, Warm hat & gloves, Hot flask, Water shoes"
                            style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const parsedRhythm = rhythmDraft
                              .split('\n')
                              .map((line) => line.trim())
                              .filter(Boolean)
                              .map((line) => {
                                const idx = line.indexOf(':');
                                return idx > 0
                                  ? { title: line.slice(0, idx).trim(), detail: line.slice(idx + 1).trim() }
                                  : { title: line, detail: '' };
                              });
                            const parsedKit = kitDraft
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean);
                            updateCommunity(community.id, { first_timer_rhythm: parsedRhythm, first_timer_kit: parsedKit });
                            toast.success('First-Timer Guide Saved ✓', 'Shown cleanly on your public community page.');
                          }}
                          className="btn btn-primary interactive-press"
                          style={{ alignSelf: 'flex-start', padding: '7px 14px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF' }}
                        >
                          Save First-Timer Guide
                        </button>
                      </div>
                    )}

                    {configModuleId === 'safeguarding' && activeModules.includes('safeguarding') && (
                      <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid rgba(56, 189, 248, 0.35)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                          💚 Configure Safeguarding &amp; Crisis Helplines
                        </div>
                        <input
                          type="text"
                          value={safeguardingLeadDraft}
                          onChange={(e) => setSafeguardingLeadDraft(e.target.value)}
                          placeholder="Designated Safeguarding Lead name (optional)"
                          style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateCommunity(community.id, {
                              safeguarding_enabled: true,
                              show_helpline_footer: true,
                              safeguarding_lead_name: safeguardingLeadDraft.trim(),
                            });
                            toast.success('Safeguarding Module Saved ✓', 'Safeguarding & Samaritans / Mind / CALM helplines are live on your page.');
                          }}
                          className="btn btn-primary interactive-press"
                          style={{ alignSelf: 'flex-start', padding: '7px 14px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF' }}
                        >
                          Save Safeguarding Settings
                        </button>
                      </div>
                    )}

                    {configModuleId === 'fundraising' && activeModules.includes('fundraising') && (
                      <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid rgba(56, 189, 248, 0.35)', display: 'flex', flexDirection: 'column', gap: '9px' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                          💛 Configure Club Support, Donations &amp; Merch
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                          Clubs with Stripe Connect can accept native <strong>0%-fee donations</strong> (optional 10% donor tip supports More). Registered charities can also link JustGiving for +25% Gift Aid and a Merch Shop.
                        </div>
                        <input
                          type="text"
                          value={supportPitchDraft}
                          onChange={(e) => setSupportPitchDraft(e.target.value)}
                          placeholder="Short pitch (e.g. Always free to attend — help fund safety kit & hot brews)"
                          style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                        />
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px' }}>
                          <input
                            type="url"
                            value={donateUrlDraft}
                            onChange={(e) => setDonateUrlDraft(e.target.value)}
                            placeholder="External Donate / JustGiving URL (optional)"
                            style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                          />
                          <input
                            type="url"
                            value={shopUrlDraft}
                            onChange={(e) => setShopUrlDraft(e.target.value)}
                            placeholder="Merch / Kit Shop URL (optional)"
                            style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            updateCommunity(community.id, {
                              support_enabled: true,
                              support_pitch: supportPitchDraft.trim(),
                              donate_url: donateUrlDraft.trim(),
                              shop_url: shopUrlDraft.trim(),
                            });
                            toast.success('Support & Donations Saved ✓', 'Support card is live on your community page.');
                          }}
                          className="btn btn-primary interactive-press"
                          style={{ alignSelf: 'flex-start', padding: '7px 14px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF' }}
                        >
                          Save Support Links
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* ─── GROUP 4: DATA & ADVANCED (Accordion) ─── */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setOpenSettingsGroup(openSettingsGroup === 'advanced' ? null : 'advanced')}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '14px 16px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.82rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--ink-secondary)' }}>
                      Data &amp; Advanced
                    </span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', color: 'var(--ink-muted)' }}>
                      CSV Export · Danger Zone
                    </span>
                  </div>
                  {openSettingsGroup === 'advanced' ? <ChevronUp size={16} color="var(--ink-muted)" /> : <ChevronDown size={16} color="var(--ink-muted)" />}
                </button>
                {openSettingsGroup === 'advanced' && (
                  <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>

              {/* Export Data */}
              <button 
                type="button"
                onClick={handleExportCSV} 
                className="interactive-press" 
                style={{ 
                  display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 18px', 
                  background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', 
                  borderRadius: '14px', color: 'var(--ink-primary)', width: '100%', cursor: 'pointer', textAlign: 'left',
                  transition: 'border-color 0.2s, background 0.2s'
                }}
              >
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(235, 87, 56,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--teal-400)', flexShrink: 0 }}>
                  <Download size={20} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.98rem', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '2px' }}>
                    Export Member Roster (CSV)
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                    Download member names, join dates, and engagement stats
                  </div>
                </div>
                <ChevronRight size={18} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
              </button>

              {/* 3-State Listing & Hosting Mode (Concierge Onboarding) */}
              <div style={{ marginTop: '6px', padding: '16px 18px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', borderRadius: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.95rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                      Community Listing &amp; Hosting Mode
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                      Control whether this group is fully hosted on More, listed as a public directory entry, or kept in private draft preview.
                    </div>
                  </div>
                  {currentListingMode === 'directory' && (
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '3px 9px', borderRadius: '99px', background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
                      {directoryClickCount} outbound click{directoryClickCount === 1 ? '' : 's'} tracked
                    </span>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '8px' }}>
                  {[
                    {
                      id: 'hosted',
                      badge: '🟢 Hosted on More',
                      desc: 'Full RSVPs, check-ins, chat, event proposals & 80/20 club sponsorships.',
                    },
                    {
                      id: 'directory',
                      badge: '📂 Public Directory',
                      desc: 'Visible on Discover & Map with external website CTA, Interested/Follow & Reviews. Hides creator as Host & lets organiser claim or remove.',
                    },
                    {
                      id: 'draft',
                      badge: '🔒 Private Draft Preview',
                      desc: 'Hidden from public Discover & Map until published or claimed via handover link.',
                    },
                  ].map((m) => {
                    const active = currentListingMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          updateCommunity(community.id, { listing_mode: m.id });
                          toast.success(
                            `Mode Updated: ${m.badge.replace(/^[^\s]+\s/, '')}`,
                            m.id === 'draft'
                              ? 'Hidden from public Discover & Map — share the private preview or handover link with the organiser.'
                              : m.id === 'directory'
                                ? 'Live as an Unclaimed Public Directory Listing with outbound click tracking.'
                                : 'Live as a full Hosted Community on More.'
                          );
                        }}
                        className="interactive-press"
                        style={{
                          textAlign: 'left',
                          padding: '11px 12px',
                          borderRadius: '11px',
                          cursor: 'pointer',
                          background: active ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
                          border: active ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                        }}
                      >
                        <div style={{ fontSize: '0.8rem', fontWeight: 800, color: active ? 'var(--brand-accent)' : 'var(--ink-primary)', marginBottom: '4px' }}>
                          {m.badge}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                          {m.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {currentListingMode === 'draft' && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', padding: '10px 12px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.35)' }}>
                    <div style={{ fontSize: '0.76rem', color: 'var(--ink-primary)', fontWeight: 600 }}>
                      Share a private preview link so the organiser can inspect the page before it goes public:
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.morecommunity.app';
                        const previewUrl = `${origin}/community/${getCommunitySlug(community)}?preview=1`;
                        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                          navigator.clipboard.writeText(previewUrl);
                          toast.success('Private Preview Link Copied! 🔒', 'Only people with this link can view this draft.');
                        }
                      }}
                      className="btn btn-outline interactive-press"
                      style={{ padding: '6px 11px', fontSize: '0.75rem', borderRadius: '8px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      <Copy size={13} /> Copy Private Preview Link
                    </button>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '4px' }}>
                      Official External Join / Website URL {currentListingMode === 'directory' ? '(Primary CTA in Directory Mode)' : '(Optional)'}
                    </label>
                    <input
                      type="url"
                      value={externalJoinInput}
                      onChange={(e) => setExternalJoinInput(e.target.value)}
                      placeholder="https://icebreakers.uk or https://instagram.com/..."
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '4px' }}>
                      Organiser / Committee Display Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={organiserLabelInput}
                      onChange={(e) => setOrganiserLabelInput(e.target.value)}
                      placeholder="e.g. Bath Volunteer Committee"
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateCommunity(community.id, {
                      external_join_url: externalJoinInput.trim(),
                      organiser_display_label: organiserLabelInput.trim(),
                    });
                    toast.success('Listing Details Saved ✓', 'External link & organiser display label updated.');
                  }}
                  className="btn btn-outline interactive-press"
                  style={{ alignSelf: 'flex-start', padding: '7px 14px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 700 }}
                >
                  Save Listing Details
                </button>
              </div>

              {/* Hand Over Community Ownership (Works for standalone communities & chapters) */}
              {typeof generateChapterHandoverCode === 'function' && (
                <div style={{ marginTop: '6px', padding: '16px 18px', background: 'rgba(56, 189, 248, 0.05)', border: '1px solid rgba(56, 189, 248, 0.25)', borderRadius: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Link2 size={16} color="#38bdf8" />
                    <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.94rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                      Hand Over Community Ownership
                    </div>
                  </div>
                  <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                    Built this page, branding, and events on someone&apos;s behalf — or ready to pass the baton? Generate a single-use handover link so the new leader can sign up and claim full ownership in one click.
                  </p>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--ink-primary)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={handoverKeepCoLeader}
                      onChange={(e) => setHandoverKeepCoLeader(e.target.checked)}
                    />
                    <span>Keep me on as Co-Leader after handover (uncheck to step off completely once claimed)</span>
                  </label>
                  <button
                    type="button"
                    disabled={isGeneratingHandover}
                    onClick={handleGenerateHandoverLink}
                    className="btn btn-outline interactive-press"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 700, fontSize: '0.84rem', color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)' }}
                  >
                    <Copy size={15} /> {isGeneratingHandover ? 'Generating Secure Link...' : 'Generate & Copy 1-Click Handover Link'}
                  </button>
                  {handoverLink && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', borderRadius: '8px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'monospace' }}>
                        {handoverLink}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                            navigator.clipboard.writeText(handoverLink);
                            toast.success('Copied!', 'Handover link copied to clipboard.');
                          }
                        }}
                        style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Copy
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Danger Zone */}
              <div style={{ marginTop: '8px', padding: '18px 20px', background: 'rgba(239,68,68,0.03)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <Trash2 size={16} color="#ef4444" />
                  <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.82rem', fontWeight: 700, color: '#ef4444', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Danger Zone
                  </div>
                </div>
                <p style={{ fontFamily: 'var(--font-body)', color: 'var(--ink-secondary)', fontSize: '0.84rem', margin: '0 0 14px 0', lineHeight: 1.5 }}>
                  Permanently delete this community, its upcoming events, tickets, discussion channels, and member relationships.
                </p>
                <button 
                  type="button"
                  onClick={() => { setIsDeleteModalOpen(true); setDeleteConfirmText(''); setDeleteConfirmChecked(false); }} 
                  className="btn btn-danger interactive-press" 
                  style={{ width: '100%', padding: '12px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 600, fontFamily: 'var(--font-body)', fontSize: '0.88rem' }}
                >
                  <Trash2 size={16} /> Delete Community
                </button>
              </div>
                  </div>
                )}
              </div>
              <ConfirmDialog {...confirmDialogProps} />
            </div>
  );
}
