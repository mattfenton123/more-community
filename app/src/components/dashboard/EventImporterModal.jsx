"use client";
import React, { useState, useId } from 'react';
import {
  X,
  Calendar,
  Globe,
  FileText,
  Upload,
  Check,
  Sparkles,
  Share2,
  Copy,
  ShieldCheck,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { getCommunityPath } from '../../lib/communityLinks';
import { SITE_ORIGIN } from '../../lib/eventLinks';

async function getAccessTokenSafe() {
  try {
    const res = await Promise.race([
      supabase.auth.getSession(),
      new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    let token = res?.data?.session?.access_token || null;
    if (!token && typeof window !== 'undefined') {
      const storageKey = Object.keys(window.localStorage).find(
        (k) => k.startsWith('sb-') && k.endsWith('-auth-token')
      );
      if (storageKey) {
        const parsed = JSON.parse(window.localStorage.getItem(storageKey) || '{}');
        token = parsed?.access_token || parsed?.currentSession?.access_token || null;
      }
    }
    return token;
  } catch {
    return null;
  }
}

export default function EventImporterModal({
  isOpen,
  onClose,
  community,
  createEvent,
  toast,
}) {
  const idPrefix = useId();
  const [tab, setTab] = useState('ics'); // 'ics' | 'url' | 'text' | 'migrate'
  const [icsUrl, setIcsUrl] = useState('');
  const [icsFileText, setIcsFileText] = useState('');
  const [icsFileName, setIcsFileName] = useState('');
  const [webpageUrl, setWebpageUrl] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [flyerImage, setFlyerImage] = useState(null); // { base64, mimeType, preview, name }

  const [extracting, setExtracting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState([]);
  const [saveAsDraft, setSaveAsDraft] = useState(false);
  const [copiedKit, setCopiedKit] = useState('');

  if (!isOpen || !community) return null;

  const communityUrl = `${SITE_ORIGIN}${getCommunityPath(community)}`;

  const handleIcsFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setError('Calendar file must be under 1 MB.');
      return;
    }
    setError('');
    const content = await file.text();
    setIcsFileText(content);
    setIcsFileName(file.name);
  };

  const handleFlyerSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Flyer image must be JPG, PNG, or WebP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Flyer image must be under 4 MB.');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      setFlyerImage({
        base64,
        mimeType: file.type,
        preview: dataUrl,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleExtract = async (e) => {
    e?.preventDefault?.();
    if (extracting) return;
    setError('');
    setExtracting(true);
    try {
      const token = await getAccessTokenSafe();
      if (!token) throw new Error('Please sign in again to import events.');

      const payload = { communityId: community.id };
      if (tab === 'ics') {
        payload.mode = 'ics';
        if (icsFileText) payload.icsText = icsFileText;
        else payload.url = icsUrl.trim();
      } else if (tab === 'url') {
        payload.mode = 'url';
        payload.url = webpageUrl.trim();
      } else if (tab === 'text') {
        payload.mode = 'text_or_flyer';
        payload.text = pastedText.trim();
        if (flyerImage) {
          payload.imageBase64 = flyerImage.base64;
          payload.imageMimeType = flyerImage.mimeType;
        }
      }

      const res = await fetch('/api/ai/import-events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Could not extract events (${res.status}).`);
      }

      const list = Array.isArray(data.events) ? data.events : [];
      if (list.length === 0) {
        setError('No upcoming events were found. Try pasting the event text or uploading a flyer screenshot instead.');
        setDrafts([]);
      } else {
        setDrafts(list.map((ev, idx) => ({ ...ev, _key: `${idx}-${ev.date}`, selected: true })));
      }
    } catch (err) {
      setError(err?.message || 'Import failed. Please try again.');
    } finally {
      setExtracting(false);
    }
  };

  const updateDraftField = (key, field, value) => {
    setDrafts((prev) => prev.map((d) => (d._key === key ? { ...d, [field]: value } : d)));
  };

  const selectedDrafts = drafts.filter((d) => d.selected);

  const handleConfirmImport = async () => {
    if (importing || selectedDrafts.length === 0 || !createEvent) return;
    setImporting(true);
    setError('');
    let createdCount = 0;
    try {
      for (const item of selectedDrafts) {
        await createEvent(community.id, {
          title: item.title.trim(),
          date: item.date,
          time: item.time || '10:00',
          location: item.location?.trim() || community.location_name || 'Tunbridge Wells',
          description: item.description?.trim() || '',
          ticketPrice: Number(item.ticketPrice) || 0,
          image: item.image || community.cover_image || community.image || '',
          status: saveAsDraft ? 'draft' : 'published',
          allowGuests: true,
          allowCarpool: true,
        });
        createdCount += 1;
      }
      toast?.success?.(
        `Imported ${createdCount} event${createdCount === 1 ? '' : 's'}!`,
        saveAsDraft
          ? 'Saved as drafts — review and publish whenever you are ready.'
          : 'Live on your calendar, directory, and personal AI discovery feeds.'
      );
      setDrafts([]);
      onClose?.();
    } catch (err) {
      setError(err?.message || `Imported ${createdCount} of ${selectedDrafts.length} events before hitting an error.`);
    } finally {
      setImporting(false);
    }
  };

  const migrationMessages = [
    {
      id: 'spond-whatsapp',
      label: 'Spond / WhatsApp Announcement',
      body: `Hey everyone! 👋 We've set up a free home for ${community.name} on More Community so it's easier to see upcoming dates, RSVP in 1 tap, get calendar reminders, and share carpool lifts.\n\nJoin free here (takes 20 seconds): ${communityUrl}`,
    },
    {
      id: 'eventbrite',
      label: 'Eventbrite Past-Attendee Message',
      body: `Hi! Thank you for coming along to ${community.name}. We're moving our upcoming schedule over to More Community (zero booking fees on free events, built-in carpools, and direct updates from us).\n\nFollow our live calendar & RSVP free here: ${communityUrl}`,
    },
    {
      id: 'facebook',
      label: 'Facebook Group Pinned Post',
      body: `📌 Never miss a ${community.name} meetup! Facebook hides a lot of our posts, so all our upcoming dates, meeting points, and 1-tap RSVPs now live on More Community (100% free):\n\n👉 ${communityUrl}`,
    },
  ];

  const handleCopyKit = (kit) => {
    navigator.clipboard?.writeText(kit.body);
    setCopiedKit(kit.id);
    toast?.success?.('Copied message!', 'Paste it straight into your existing group so members opt in cleanly.');
    setTimeout(() => setCopiedKit(''), 2500);
  };

  const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: '10px',
    background: 'var(--surface-elevated)',
    border: '1px solid var(--hairline-border-strong)',
    color: 'var(--ink-primary)',
    fontSize: '0.86rem',
    fontFamily: 'inherit',
    boxSizing: 'border-box',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import Existing Events"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99998,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '640px',
          maxHeight: '90vh',
          borderRadius: '20px',
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border-strong)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          padding: 0,
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--hairline-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                background: 'rgba(20, 184, 166, 0.14)',
                color: '#14b8a6',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Upload size={17} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                Import Events &amp; Migrate Your Club
              </h2>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                Move from Spond, Eventbrite, Meetup, or Facebook in 60 seconds
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close event importer"
            onClick={onClose}
            style={{
              background: 'var(--surface-elevated)',
              border: 'none',
              color: 'var(--ink-primary)',
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '18px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Tabs */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', background: 'var(--surface-elevated)', padding: '4px', borderRadius: '12px', border: '1px solid var(--hairline-border)' }}>
            {[
              { id: 'ics', label: 'Calendar (.ics)', icon: Calendar },
              { id: 'url', label: 'Eventbrite / URL', icon: Globe },
              { id: 'text', label: 'Text / Flyer', icon: FileText },
              { id: 'migrate', label: 'Invite Members', icon: Share2 },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => { setTab(t.id); setError(''); }}
                style={{
                  flex: '1 1 120px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '8px 10px',
                  borderRadius: '9px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  background: tab === t.id ? 'var(--brand-accent)' : 'transparent',
                  color: tab === t.id ? '#FFFFFF' : 'var(--ink-secondary)',
                }}
              >
                <t.icon size={14} /> {t.label}
              </button>
            ))}
          </div>

          {error && (
            <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#ef4444', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {tab === 'migrate' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(20, 184, 166, 0.08)', border: '1px solid rgba(20, 184, 166, 0.25)', fontSize: '0.78rem', color: 'var(--ink-secondary)', display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                <ShieldCheck size={16} color="#14b8a6" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  <strong style={{ color: 'var(--ink-primary)' }}>UK GDPR-safe migration:</strong> Instead of cold-emailing member lists, paste one of these ready-made posts into your existing Spond, WhatsApp, Eventbrite, or Facebook group so members join with one tap.
                </span>
              </div>
              {migrationMessages.map((kit) => (
                <div key={kit.id} style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)' }}>{kit.label}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyKit(kit)}
                      className="btn btn-outline interactive-press"
                      style={{ padding: '5px 10px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      {copiedKit === kit.id ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
                    </button>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-secondary)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                    {kit.body}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <>
              <form onSubmit={handleExtract} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {tab === 'ics' && (
                  <>
                    <div>
                      <label htmlFor={`${idPrefix}-ics-url`} style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '5px' }}>
                        Calendar Feed Link (Spond, Meetup, Google Calendar)
                      </label>
                      <input
                        id={`${idPrefix}-ics-url`}
                        name="icsUrl"
                        type="url"
                        placeholder="https://...calendar.ics"
                        value={icsUrl}
                        onChange={(e) => { setIcsUrl(e.target.value); setIcsFileText(''); setIcsFileName(''); }}
                        style={inputStyle}
                      />
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: '4px' }}>
                        In Spond: open Group Settings → Calendar Sync and copy the `.ics` link.
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <label
                        htmlFor={`${idPrefix}-ics-file`}
                        className="btn btn-outline interactive-press"
                        style={{ padding: '7px 12px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Upload size={14} /> {icsFileName ? `File: ${icsFileName}` : 'Or upload .ics file'}
                      </label>
                      <input id={`${idPrefix}-ics-file`} type="file" accept=".ics,text/calendar" onChange={handleIcsFileSelect} style={{ display: 'none' }} />
                    </div>
                  </>
                )}

                {tab === 'url' && (
                  <div>
                    <label htmlFor={`${idPrefix}-web-url`} style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '5px' }}>
                      Public Eventbrite or Club Website Link
                    </label>
                    <input
                      id={`${idPrefix}-web-url`}
                      name="webpageUrl"
                      type="url"
                      placeholder="https://www.eventbrite.co.uk/e/..."
                      value={webpageUrl}
                      onChange={(e) => setWebpageUrl(e.target.value)}
                      style={inputStyle}
                    />
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: '4px' }}>
                      Works on public pages (Eventbrite, WordPress, Squarespace, Wix). For private Facebook groups, use the Text / Flyer tab.
                    </div>
                  </div>
                )}

                {tab === 'text' && (
                  <>
                    <div>
                      <label htmlFor={`${idPrefix}-paste-text`} style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '5px' }}>
                        Paste Event Text (Facebook, WhatsApp, Email)
                      </label>
                      <textarea
                        id={`${idPrefix}-paste-text`}
                        name="pastedText"
                        rows={4}
                        placeholder="Paste your event post, dates, venue, or schedule..."
                        value={pastedText}
                        onChange={(e) => setPastedText(e.target.value)}
                        style={{ ...inputStyle, resize: 'vertical' }}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <label
                        htmlFor={`${idPrefix}-flyer-img`}
                        className="btn btn-outline interactive-press"
                        style={{ padding: '7px 12px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Upload size={14} /> {flyerImage ? `Flyer: ${flyerImage.name}` : 'Upload Flyer Screenshot (JPG/PNG)'}
                      </label>
                      <input id={`${idPrefix}-flyer-img`} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFlyerSelect} style={{ display: 'none' }} />
                      {flyerImage && (
                        <button type="button" onClick={() => setFlyerImage(null)} style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                          Remove
                        </button>
                      )}
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={extracting}
                  className="btn btn-primary interactive-press"
                  style={{ padding: '10px 16px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}
                >
                  {extracting ? <><Loader2 size={15} className="spin" /> Extracting Events...</> : <><Sparkles size={15} /> Preview Events to Import</>}
                </button>
              </form>

              {/* Extracted Drafts Review List */}
              {drafts.length > 0 && (
                <div style={{ borderTop: '1px solid var(--hairline-border)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <strong style={{ fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                      Review &amp; Approve ({selectedDrafts.length} of {drafts.length} selected)
                    </strong>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', color: 'var(--ink-secondary)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={saveAsDraft}
                        onChange={(e) => setSaveAsDraft(e.target.checked)}
                      />
                      Save as private drafts first
                    </label>
                  </div>

                  {drafts.map((d) => (
                    <div
                      key={d._key}
                      style={{
                        padding: '12px',
                        borderRadius: '12px',
                        background: 'var(--surface-elevated)',
                        border: d.selected ? '1px solid rgba(20, 184, 166, 0.4)' : '1px solid var(--hairline-border)',
                        opacity: d.selected ? 1 : 0.55,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${d.title}`}
                          checked={d.selected}
                          onChange={(e) => updateDraftField(d._key, 'selected', e.target.checked)}
                        />
                        <input
                          type="text"
                          aria-label="Event title"
                          value={d.title}
                          onChange={(e) => updateDraftField(d._key, 'title', e.target.value)}
                          style={{ ...inputStyle, padding: '6px 9px', fontWeight: 700 }}
                        />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 90px', gap: '8px' }}>
                        <input
                          type="date"
                          aria-label="Event date"
                          value={d.date}
                          onChange={(e) => updateDraftField(d._key, 'date', e.target.value)}
                          style={{ ...inputStyle, padding: '6px 8px', fontSize: '0.78rem' }}
                        />
                        <input
                          type="time"
                          aria-label="Event time"
                          value={d.time}
                          onChange={(e) => updateDraftField(d._key, 'time', e.target.value)}
                          style={{ ...inputStyle, padding: '6px 8px', fontSize: '0.78rem' }}
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          aria-label="Ticket price in GBP"
                          value={d.ticketPrice}
                          onChange={(e) => updateDraftField(d._key, 'ticketPrice', e.target.value)}
                          style={{ ...inputStyle, padding: '6px 8px', fontSize: '0.78rem' }}
                          placeholder="£0"
                        />
                      </div>
                      <input
                        type="text"
                        aria-label="Event location"
                        value={d.location}
                        onChange={(e) => updateDraftField(d._key, 'location', e.target.value)}
                        style={{ ...inputStyle, padding: '6px 9px', fontSize: '0.78rem' }}
                        placeholder="Meeting location"
                      />
                    </div>
                  ))}

                  <button
                    type="button"
                    disabled={importing || selectedDrafts.length === 0}
                    onClick={handleConfirmImport}
                    className="btn btn-primary interactive-press"
                    style={{ padding: '11px 16px', borderRadius: '11px', fontSize: '0.86rem', fontWeight: 800, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}
                  >
                    {importing
                      ? <><Loader2 size={15} className="spin" /> Importing...</>
                      : <><Check size={16} /> {saveAsDraft ? 'Save' : 'Publish'} {selectedDrafts.length} Selected Event{selectedDrafts.length === 1 ? '' : 's'}</>}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
