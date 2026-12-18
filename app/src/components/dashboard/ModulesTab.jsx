"use client";
import { useState, useEffect, useRef } from 'react';
import {
  CheckCircle as CheckCircle2,
  ShieldCheck,
  Sparkle as Sparkles,
  CameraSlash,
  ArrowRight,
  ArrowSquareOut as ExternalLink,
  Question as HelpCircle,
  SlidersHorizontal,
} from '@phosphor-icons/react';
import {
  COMMUNITY_MODULES,
  WAIVER_TEMPLATES,
  DEFAULT_CLUB_WAIVER_TEXT,
  getEnabledModules,
  getEffectiveWaiverText,
  computeWaiverVersion,
  sanitizeExternalUrl,
  getEventCrewPlan,
  WAIVER_VALIDITY_DAYS,
} from '../../lib/communityExtras';
import { isEventUpcoming } from '../../lib/calendar';

export default function ModulesTab({
  community,
  communityEvents = [],
  updateCommunity,
  toast,
  onNavigateTab,
  onOpenAiHelper,
  onOpenCrewForEvent,
  onCreateEvent,
  focusModuleId = null,
  onClearFocusModule,
}) {
  const [configModuleId, setConfigModuleId] = useState(null);
  const [waiverTextDraft, setWaiverTextDraft] = useState(getEffectiveWaiverText(community));
  const [safeguardingLeadDraft, setSafeguardingLeadDraft] = useState(community?.safeguarding_lead_name || '');
  const [rhythmDraft, setRhythmDraft] = useState(
    Array.isArray(community?.first_timer_rhythm) && community.first_timer_rhythm.length > 0
      ? community.first_timer_rhythm
          .map((s) => (typeof s === 'string' ? s : `${s.title}: ${s.detail || ''}`.trim()))
          .join('\n')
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
  const configRef = useRef(null);

  useEffect(() => {
    setWaiverTextDraft(getEffectiveWaiverText(community));
    setSafeguardingLeadDraft(community?.safeguarding_lead_name || '');
    setRhythmDraft(
      Array.isArray(community?.first_timer_rhythm) && community.first_timer_rhythm.length > 0
        ? community.first_timer_rhythm
            .map((s) => (typeof s === 'string' ? s : `${s.title}: ${s.detail || ''}`.trim()))
            .join('\n')
        : ''
    );
    setKitDraft(
      Array.isArray(community?.first_timer_kit) && community.first_timer_kit.length > 0
        ? community.first_timer_kit.join(', ')
        : ''
    );
    setDonateUrlDraft(community?.donate_url || '');
    setShopUrlDraft(community?.shop_url || '');
    setSupportPitchDraft(community?.support_pitch || '');
  }, [community]);

  useEffect(() => {
    if (focusModuleId) {
      setConfigModuleId(focusModuleId);
      setTimeout(() => {
        configRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 180);
      onClearFocusModule?.();
    }
  }, [focusModuleId, onClearFocusModule]);

  if (!community) return null;

  const activeModules = getEnabledModules(community);
  const currentWaiverVersion = computeWaiverVersion(getEffectiveWaiverText(community));
  const waiverSigEntries = Object.entries(community?.waiver_signatures || {}).sort(
    (a, b) => new Date(b[1]?.signed_at || 0).getTime() - new Date(a[1]?.signed_at || 0).getTime()
  );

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
      isOn ? `${meta?.name || 'Module'} Turned Off` : `${meta?.name || 'Module'} Activated ✓`,
      isOn
        ? 'Hidden cleanly from your public club page and event composer.'
        : 'Now live — customise it below whenever you are ready.'
    );
    if (!isOn) {
      setConfigModuleId(modId);
      setTimeout(() => configRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 100);
    } else if (configModuleId === modId) {
      setConfigModuleId(null);
    }
  };

  const applyPreset = (packId) => {
    if (packId === 'outdoor_wellbeing') {
      updateCommunity(community.id, {
        enabled_modules: ['waiver', 'outdoor', 'first_timer', 'safeguarding', 'fundraising', 'team_rota'],
        require_waiver: true,
        safeguarding_enabled: true,
        show_helpline_footer: true,
        support_enabled: true,
      });
      toast.success('Outdoor & Wellbeing Pack Activated ✓', '6 outdoor & wellbeing modules are active — tap Configure on any card to personalise.');
    } else if (packId === 'big_events_crew') {
      updateCommunity(community.id, {
        enabled_modules: ['crew_roster', 'waiver', 'outdoor', 'team_rota', 'fundraising'],
        require_waiver: true,
        safeguarding_enabled: false,
        show_helpline_footer: false,
        support_enabled: true,
      });
      toast.success('Big Events & Crew Pack Activated ✓', 'Event Crew & Volunteer Shifts, Waiver, Outdoor Logistics, Team & Donations are live.');
    } else if (packId === 'social_light') {
      updateCommunity(community.id, {
        enabled_modules: ['first_timer', 'team_rota'],
        require_waiver: false,
        safeguarding_enabled: false,
        show_helpline_footer: false,
        support_enabled: false,
      });
      toast.success('Essential Social Pack Activated ✓', 'First-Timer Guide & Volunteer Team are active; everything else stays minimal.');
    }
  };

  return (
    <div style={{ padding: '0 20px 60px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', paddingTop: '4px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
              Modules &amp; Add-Ons
            </h2>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '3px 9px', borderRadius: '99px', background: activeModules.length > 0 ? 'rgba(16, 185, 129, 0.14)' : 'var(--surface-elevated)', color: activeModules.length > 0 ? '#10b981' : 'var(--ink-muted)', border: '1px solid var(--hairline-border)' }}>
              {activeModules.length} of {COMMUNITY_MODULES.length} Active
            </span>
          </div>
          <p style={{ margin: '4px 0 0', fontFamily: 'var(--font-body)', fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
            Keep your community page clean by default — switch on only the safety, outdoor, welcoming, or funding tools your club uses.
          </p>
        </div>

        {typeof onOpenAiHelper === 'function' && (
          <button
            type="button"
            onClick={() => onOpenAiHelper('Which modules should I turn on for my community?')}
            className="interactive-press"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: '10px',
              background: 'rgba(139, 92, 246, 0.12)',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              color: '#a78bfa',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <HelpCircle size={15} /> Help me choose
          </button>
        )}
      </div>

      {/* Quick Starter Packs */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', padding: '12px 14px', borderRadius: '14px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
          <Sparkles size={16} color="var(--brand-accent)" style={{ flexShrink: 0 }} />
          <span><strong style={{ color: 'var(--ink-primary)' }}>Quick Starter Packs:</strong> One-tap bundles tailored to your club type.</span>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => applyPreset('outdoor_wellbeing')}
            className="btn btn-outline interactive-press"
            style={{ padding: '6px 11px', fontSize: '0.75rem', borderRadius: '9px', fontWeight: 700, color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)' }}
          >
            ⚡ Outdoor &amp; Wellbeing (6)
          </button>
          <button
            type="button"
            onClick={() => applyPreset('big_events_crew')}
            className="btn btn-outline interactive-press"
            style={{ padding: '6px 11px', fontSize: '0.75rem', borderRadius: '9px', fontWeight: 700, color: '#f97316', borderColor: 'rgba(249, 115, 22, 0.42)' }}
          >
            🔥 Big Events &amp; Bonfire Crew (5)
          </button>
          <button
            type="button"
            onClick={() => applyPreset('social_light')}
            className="btn btn-outline interactive-press"
            style={{ padding: '6px 11px', fontSize: '0.75rem', borderRadius: '9px', fontWeight: 700 }}
          >
            ✨ Light Social Club (2)
          </button>
        </div>
      </div>

      {/* Module Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
        {COMMUNITY_MODULES.map((mod) => {
          const isActive = activeModules.includes(mod.id);
          const isConfiguring = configModuleId === mod.id && isActive;
          return (
            <div
              key={mod.id}
              style={{
                padding: '15px 16px',
                borderRadius: '16px',
                background: isActive ? 'rgba(56, 189, 248, 0.06)' : 'var(--surface-card)',
                border: isConfiguring
                  ? '1.5px solid #38bdf8'
                  : isActive
                    ? '1.5px solid rgba(56, 189, 248, 0.36)'
                    : '1px solid var(--hairline-border)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                    <span style={{ fontSize: '1.25rem', lineHeight: 1 }}>{mod.icon}</span>
                    <div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--ink-primary)', lineHeight: 1.2 }}>
                        {mod.name}
                      </div>
                      <span style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {mod.badge}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleModule(mod.id)}
                    className="interactive-press"
                    style={{
                      padding: '5px 11px',
                      borderRadius: '99px',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      border: isActive ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--hairline-border-strong)',
                      background: isActive ? 'rgba(16, 185, 129, 0.16)' : 'var(--surface-elevated)',
                      color: isActive ? '#10b981' : 'var(--ink-primary)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {isActive ? 'Active ✓' : 'Activate'}
                  </button>
                </div>

                <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.48 }}>
                  {mod.shortDesc}
                </div>
                <div style={{ fontSize: '0.71rem', color: 'var(--ink-muted)' }}>
                  Best for: {mod.bestFor}
                </div>
              </div>

              {isActive && (
                <div style={{ paddingTop: '8px', borderTop: '1px solid var(--hairline-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const next = isConfiguring ? null : mod.id;
                      setConfigModuleId(next);
                      if (next) setTimeout(() => configRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: '#38bdf8',
                      fontSize: '0.77rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    <SlidersHorizontal size={13} />
                    {isConfiguring ? 'Hide Settings ↑' : 'Configure & View Details →'}
                  </button>
                  {mod.id === 'waiver' && (
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#10b981' }}>
                      {waiverSigEntries.length} signed
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Contextual Module Configuration Drawer */}
      <div ref={configRef}>
        {configModuleId === 'waiver' && activeModules.includes('waiver') && (
          <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--surface-card)', border: '1.5px solid rgba(56, 189, 248, 0.42)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={20} color="#38bdf8" />
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--ink-primary)' }}>
                    Digital Member Waiver (UK Standard)
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                    Captures typed legal name, private emergency contact (ICE), optional photo opt-out, timestamp &amp; version audit trail.
                  </div>
                </div>
              </div>
              <span style={{ fontSize: '0.71rem', fontFamily: 'monospace', padding: '3px 8px', borderRadius: '8px', background: 'var(--surface-elevated)', color: 'var(--ink-muted)' }}>
                Version: {currentWaiverVersion}
              </span>
            </div>

            {/* 1-Click UK Templates */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>Load UK Template:</span>
              {WAIVER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setWaiverTextDraft(tpl.text);
                    toast.info(`${tpl.label} loaded`, 'Review the text below and click Save Waiver Text to publish.');
                  }}
                  className="btn btn-outline interactive-press"
                  style={{ padding: '5px 10px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: 700 }}
                >
                  {tpl.id === 'cold_water' ? '🌊 ' : '🏃 '}
                  {tpl.label}
                </button>
              ))}
            </div>

            <textarea
              rows={9}
              value={waiverTextDraft}
              onChange={(e) => setWaiverTextDraft(e.target.value)}
              placeholder={DEFAULT_CLUB_WAIVER_TEXT}
              style={{
                width: '100%',
                padding: '11px 13px',
                borderRadius: '11px',
                border: '1px solid var(--hairline-border-strong)',
                background: 'var(--surface-elevated)',
                color: 'var(--ink-primary)',
                fontSize: '0.8rem',
                lineHeight: 1.5,
                fontFamily: 'inherit',
                boxSizing: 'border-box',
              }}
            />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', maxWidth: '520px' }}>
                Note: Updating waiver wording automatically bumps the version hash so members re-confirm once before their next session.
              </div>
              <button
                type="button"
                onClick={() => {
                  updateCommunity(community.id, {
                    require_waiver: true,
                    waiver_text: waiverTextDraft.trim() || DEFAULT_CLUB_WAIVER_TEXT,
                  });
                  toast.success('Digital Waiver Saved ✓', 'Members see the updated wording and show ✓ Waiver & 📷 No Photos flags on Roll Call.');
                }}
                className="btn btn-primary interactive-press"
                style={{ padding: '8px 16px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 800, color: '#FFFFFF' }}
              >
                Save Waiver Text
              </button>
            </div>

            {/* Waiver Signatures Audit Trail */}
            <div style={{ marginTop: '4px', paddingTop: '12px', borderTop: '1px solid var(--hairline-border)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--ink-primary)', marginBottom: '8px' }}>
                Signed Waiver Audit Log ({waiverSigEntries.length})
              </div>
              {waiverSigEntries.length === 0 ? (
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', padding: '10px 12px', borderRadius: '10px', background: 'var(--surface-elevated)' }}>
                  No members have signed yet. The waiver banner automatically appears on your community page and event pages.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '220px', overflowY: 'auto' }}>
                  {waiverSigEntries.map(([uid, sig]) => {
                    const signedMs = new Date(sig?.signed_at || 0).getTime();
                    const expired = Number.isFinite(signedMs) && (Date.now() - signedMs) / (1000 * 60 * 60 * 24) > WAIVER_VALIDITY_DAYS;
                    const current = !expired && sig?.waiver_version === currentWaiverVersion;
                    return (
                      <div
                        key={uid}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '8px',
                          padding: '8px 11px',
                          borderRadius: '10px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                          fontSize: '0.78rem',
                        }}
                      >
                        <div>
                          <span style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>{sig?.typed_name || sig?.name || 'Member'}</span>
                          <span style={{ color: 'var(--ink-muted)', marginLeft: '8px', fontSize: '0.72rem' }}>
                            {sig?.signed_at ? new Date(sig.signed_at).toLocaleDateString('en-GB') : ''}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {sig?.photo_opt_out && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '2px 7px', borderRadius: '99px', background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6', fontSize: '0.68rem', fontWeight: 800 }}>
                              <CameraSlash size={11} /> No Photos
                            </span>
                          )}
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              padding: '2px 8px',
                              borderRadius: '99px',
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              background: current ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                              color: current ? '#10b981' : '#d97706',
                            }}
                          >
                            {current ? <><CheckCircle2 size={11} /> Current</> : '⚠ Needs Re-sign'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {configModuleId === 'first_timer' && activeModules.includes('first_timer') && (
          <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--surface-card)', border: '1.5px solid rgba(56, 189, 248, 0.42)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
              👋 Configure First-Timer Guide &amp; Kit List
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '4px' }}>
                Session Rhythm (one step per line, e.g. &quot;Gather: Opening huddle &amp; safety briefing&quot;)
              </label>
              <textarea
                rows={4}
                value={rhythmDraft}
                onChange={(e) => setRhythmDraft(e.target.value)}
                placeholder={'Gather: Opening huddle & welcome new faces\nWarm In: Gentle breathwork & movement\nActivity: Go together at your own pace\nClose: Warm drinks & chat'}
                style={{ width: '100%', padding: '9px 11px', borderRadius: '10px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.82rem', fontFamily: 'inherit', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '4px' }}>
                What to Bring (comma-separated items)
              </label>
              <input
                type="text"
                value={kitDraft}
                onChange={(e) => setKitDraft(e.target.value)}
                placeholder="Towel / Dryrobe, Swim shorts, Warm hat & gloves, Hot flask, Water shoes"
                style={{ width: '100%', padding: '9px 11px', borderRadius: '10px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.82rem', boxSizing: 'border-box' }}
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
              style={{ alignSelf: 'flex-start', padding: '8px 16px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 800, color: '#FFFFFF' }}
            >
              Save First-Timer Guide
            </button>
          </div>
        )}

        {configModuleId === 'safeguarding' && activeModules.includes('safeguarding') && (
          <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--surface-card)', border: '1.5px solid rgba(56, 189, 248, 0.42)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
              💚 Configure Safeguarding &amp; Crisis Helplines
            </div>
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
              Displays your safeguarding commitment (Notice · Respond · Record · Escalate) plus 1-tap UK crisis helplines (Samaritans 116 123, Mind, CALM) at the bottom of your club page.
            </p>
            <input
              type="text"
              value={safeguardingLeadDraft}
              onChange={(e) => setSafeguardingLeadDraft(e.target.value)}
              placeholder="Designated Safeguarding Lead name (optional)"
              style={{ width: '100%', padding: '9px 11px', borderRadius: '10px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.82rem', boxSizing: 'border-box' }}
            />
            <button
              type="button"
              onClick={() => {
                updateCommunity(community.id, {
                  safeguarding_enabled: true,
                  show_helpline_footer: true,
                  safeguarding_lead_name: safeguardingLeadDraft.trim(),
                });
                toast.success('Safeguarding Module Saved ✓', 'Safeguarding & UK helplines are live on your page.');
              }}
              className="btn btn-primary interactive-press"
              style={{ alignSelf: 'flex-start', padding: '8px 16px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 800, color: '#FFFFFF' }}
            >
              Save Safeguarding Settings
            </button>
          </div>
        )}

        {configModuleId === 'fundraising' && activeModules.includes('fundraising') && (
          <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--surface-card)', border: '1.5px solid rgba(56, 189, 248, 0.42)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
              💛 Configure Club Support, Donations &amp; Merch
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.48 }}>
              With Stripe Connect active in <strong>Club Fund</strong>, members can donate natively inside More with <strong>0% More fee</strong> (optional 10% donor tip). Registered charities can also link JustGiving for +25% Gift Aid and a Merch Shop.
            </div>
            <input
              type="text"
              value={supportPitchDraft}
              onChange={(e) => setSupportPitchDraft(e.target.value)}
              placeholder="Short pitch (e.g. Always free to attend — help fund safety kit & hot brews)"
              style={{ width: '100%', padding: '9px 11px', borderRadius: '10px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.82rem', boxSizing: 'border-box' }}
            />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>Donate / JustGiving URL</span>
                  {sanitizeExternalUrl(donateUrlDraft) && (
                    <a
                      href={sanitizeExternalUrl(donateUrlDraft)}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: '0.71rem', fontWeight: 700, color: '#38bdf8', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                    >
                      Open Link <ExternalLink size={11} />
                    </a>
                  )}
                </div>
                <input
                  type="url"
                  value={donateUrlDraft}
                  onChange={(e) => setDonateUrlDraft(e.target.value)}
                  placeholder="External Donate / JustGiving URL (optional)"
                  style={{ width: '100%', padding: '9px 11px', borderRadius: '10px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>Merch / Kit Shop URL</span>
                  {sanitizeExternalUrl(shopUrlDraft) && (
                    <a
                      href={sanitizeExternalUrl(shopUrlDraft)}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: '0.71rem', fontWeight: 700, color: '#38bdf8', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                    >
                      Open Link <ExternalLink size={11} />
                    </a>
                  )}
                </div>
                <input
                  type="url"
                  value={shopUrlDraft}
                  onChange={(e) => setShopUrlDraft(e.target.value)}
                  placeholder="Merch / Kit Shop URL (optional)"
                  style={{ width: '100%', padding: '9px 11px', borderRadius: '10px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.82rem', boxSizing: 'border-box' }}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  const cleanDonate = donateUrlDraft.trim() ? sanitizeExternalUrl(donateUrlDraft.trim()) : '';
                  const cleanShop = shopUrlDraft.trim() ? sanitizeExternalUrl(shopUrlDraft.trim()) : '';
                  if (donateUrlDraft.trim() && !cleanDonate) {
                    toast.error('Invalid Donate URL', 'Please enter a valid web link (e.g. https://www.justgiving.com/...).');
                    return;
                  }
                  if (shopUrlDraft.trim() && !cleanShop) {
                    toast.error('Invalid Shop URL', 'Please enter a valid web link.');
                    return;
                  }
                  updateCommunity(community.id, {
                    support_enabled: true,
                    support_pitch: supportPitchDraft.trim(),
                    donate_url: cleanDonate,
                    shop_url: cleanShop,
                  });
                  setDonateUrlDraft(cleanDonate);
                  setShopUrlDraft(cleanShop);
                  toast.success('Support & Donations Saved ✓', 'Support card is live on your community page.');
                }}
                className="btn btn-primary interactive-press"
                style={{ padding: '8px 16px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 800, color: '#FFFFFF' }}
              >
                Save Support Links
              </button>
              {typeof onNavigateTab === 'function' && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('treasury')}
                  className="btn btn-outline interactive-press"
                  style={{ padding: '8px 13px', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  Open Club Fund &amp; Stripe <ArrowRight size={13} />
                </button>
              )}
            </div>
          </div>
        )}

        {configModuleId === 'outdoor' && activeModules.includes('outdoor') && (
          <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--surface-card)', border: '1.5px solid rgba(56, 189, 248, 0.42)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
              🧭 Outdoor Logistics &amp; Weather Alerts — Active
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              When creating or editing any session, you now see <strong>what3words (///)</strong>, <strong>Parking notes</strong>, and <strong>Bad-Weather Backup Spot</strong> fields. On the <strong>Events</strong> tab, every upcoming session also gets a <strong>1-Tap Weather / Venue Swap Alert</strong> button to notify all RSVPs instantly.
            </p>
            {typeof onNavigateTab === 'function' && (
              <button
                type="button"
                onClick={() => onNavigateTab('events')}
                className="btn btn-outline interactive-press"
                style={{ alignSelf: 'flex-start', padding: '7px 13px', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                Go to Events Tab <ArrowRight size={13} />
              </button>
            )}
          </div>
        )}

        {configModuleId === 'team_rota' && activeModules.includes('team_rota') && (
          <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--surface-card)', border: '1.5px solid rgba(56, 189, 248, 0.42)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
              👥 Volunteer Team &amp; Lead on Duty — Active
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              Your public page now displays a <strong>Meet the Volunteer Team</strong> grid showing you and any Co-Leaders. You can also tag who is <strong>Lead on Duty</strong> when creating or editing each event.
            </p>
            {typeof onNavigateTab === 'function' && (
              <button
                type="button"
                onClick={() => onNavigateTab('members')}
                className="btn btn-outline interactive-press"
                style={{ alignSelf: 'flex-start', padding: '7px 13px', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                Manage Co-Leaders in People <ArrowRight size={13} />
              </button>
            )}
          </div>
        )}
        {configModuleId === 'crew_roster' && activeModules.includes('crew_roster') && (() => {
          const upcomingClubEvents = (communityEvents || [])
            .filter((e) => e.status !== 'cancelled' && e.status !== 'proposed' && isEventUpcoming(e))
            .slice(0, 6);
          return (
            <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--surface-card)', border: '1.5px solid rgba(249, 115, 22, 0.45)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--ink-primary)' }}>
                  🦺 Event Crew &amp; Volunteer Shifts — Ready to Assign
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                  Pick any upcoming event below to add marshal/steward shifts (or load a 1-tap Bonfire, Fete, or Run template). Volunteers can then claim spots on the event page and receive crew-only briefings.
                </p>
              </div>

              {upcomingClubEvents.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Choose an Upcoming Event ({upcomingClubEvents.length})
                  </div>
                  {upcomingClubEvents.map((ev) => {
                    const plan = getEventCrewPlan(community, ev.id);
                    const total = (plan?.roles || []).reduce((s, r) => s + Math.max(1, Number(r.slots) || 1), 0);
                    const filled = (plan?.roles || []).reduce((s, r) => s + (r.volunteers?.length || 0), 0);
                    const hasCrew = total > 0;
                    return (
                      <div
                        key={ev.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          flexWrap: 'wrap',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--ink-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {ev.title}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span>📅 {ev.date}{ev.time ? ` · ${ev.time}` : ''}</span>
                            <span style={{ fontWeight: 700, color: hasCrew ? (filled >= total ? '#10b981' : '#f97316') : 'var(--ink-muted)' }}>
                              {hasCrew ? `🦺 ${filled}/${total} shifts filled` : 'No shifts added yet'}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof onOpenCrewForEvent === 'function') onOpenCrewForEvent(ev);
                            else if (typeof onNavigateTab === 'function') onNavigateTab('events');
                          }}
                          className={hasCrew ? 'btn btn-outline interactive-press' : 'btn btn-primary interactive-press'}
                          style={{
                            padding: '7px 13px',
                            borderRadius: '9px',
                            fontSize: '0.76rem',
                            fontWeight: 800,
                            color: hasCrew ? 'var(--ink-primary)' : '#FFFFFF',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {hasCrew ? 'Manage Crew →' : 'Set Up Crew →'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px dashed var(--hairline-border-strong)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                    No upcoming events yet — create your next event first, then tap <strong>🦺 Crew</strong> on it to assign shifts.
                  </span>
                  {typeof onCreateEvent === 'function' ? (
                    <button
                      type="button"
                      onClick={onCreateEvent}
                      className="btn btn-primary interactive-press"
                      style={{ padding: '7px 13px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 800, color: '#FFFFFF' }}
                    >
                      + Create Event
                    </button>
                  ) : null}
                </div>
              )}

              <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                Tip: You can also manage shifts anytime from the <strong>🦺 Crew</strong> button on any event card in <strong>Events</strong>.
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
