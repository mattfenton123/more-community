"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Users,
  CalendarBlank as Calendar,
  Clock,
  ArrowRight,
  Plus,
  Shield,
  ShareNetwork as Share2,
  Storefront as Store,
  Globe,
  CheckCircle as CheckCircle2,
  Compass,
  CircleNotch as Loader2,
} from '@phosphor-icons/react';
import { useAppContext } from '../../../src/context/AppContext';
import { useToast } from '../../../src/components/Toast';
import AppHeader from '../../../src/components/AppHeader';
import { findCommunityByParam, getCommunityPath, getCommunitySlug } from '../../../src/lib/communityLinks';
import { cleanLocationName, resolveEntityCoords, DEFAULT_UK_CENTER } from '../../../src/lib/location';
import { isEventUpcoming, parseEventDateTime } from '../../../src/lib/calendar';
import { collapseRecurringEvents } from '../../../src/lib/eventSeries';
import { getEventPath, SITE_ORIGIN } from '../../../src/lib/eventLinks';
import { getEffectiveInsurance } from '../../../src/lib/insurance';
import { FALLBACK_IMAGES } from '../../../src/lib/constants';
import { loadGoogleMaps, GOOGLE_MAPS_MAP_ID, onGoogleAuthError } from '../../../src/lib/googleMaps';

function deriveNetworkBrandName(rootComm, allChapters) {
  const raw = String(rootComm?.name || '').trim();
  if (!raw) return 'Community Network';
  if ((allChapters?.length || 0) <= 1) return raw;
  const parts = raw.split(/\s*[—–-]\s*/);
  if (parts.length >= 2 && parts[0].trim().length >= 3) {
    const prefix = parts[0].trim().toLowerCase();
    const matchesMajority = allChapters.filter((c) =>
      String(c.name || '').trim().toLowerCase().startsWith(prefix)
    ).length;
    if (matchesMajority >= Math.ceil(allChapters.length / 2)) {
      return parts[0].trim();
    }
  }
  return raw;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatShortDate(dateStr, timeStr) {
  const dt = parseEventDateTime(dateStr, timeStr);
  if (dt && !Number.isNaN(dt.getTime())) {
    return dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  return dateStr || 'Upcoming';
}

export default function NetworkBrandClient({ id }) {
  const router = useRouter();
  const { toast } = useToast();
  const { communities = [], events = [], eventRsvps = {}, theme, isLoading } = useAppContext();

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const infoWindowRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');

  const isLight =
    theme === 'light' ||
    (theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-theme') === 'light');

  // Resolve target community -> Founding Root Community
  const matchedCommunity = useMemo(() => {
    if (!id || communities.length === 0) return null;
    return communities.find((c) => c.id === id) || findCommunityByParam(communities, id) || null;
  }, [communities, id]);

  const rootCommunity = useMemo(() => {
    if (!matchedCommunity) return null;
    const parentId = matchedCommunity.parent_community_id || matchedCommunity.parentCommunityId;
    if (parentId) {
      return communities.find((c) => c.id === parentId) || matchedCommunity;
    }
    return matchedCommunity;
  }, [matchedCommunity, communities]);

  const networkChapters = useMemo(() => {
    if (!rootCommunity) return [];
    const list = communities.filter((c) => {
      if (c.is_banned || c.is_private || c.visibility === 'private') return false;
      if (c.id === rootCommunity.id) return true;
      const pId = c.parent_community_id || c.parentCommunityId;
      if (pId !== rootCommunity.id) return false;
      return c.chapter_status !== 'pending_approval' && c.chapter_status !== 'declined';
    });
    // Sort root first, then alphabetically by chapter name
    return list.sort((a, b) => {
      if (a.id === rootCommunity.id) return -1;
      if (b.id === rootCommunity.id) return 1;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }, [rootCommunity, communities]);

  const chapterIds = useMemo(() => new Set(networkChapters.map((c) => c.id)), [networkChapters]);

  const brandName = useMemo(
    () => deriveNetworkBrandName(rootCommunity, networkChapters),
    [rootCommunity, networkChapters]
  );

  const networkEventsRaw = useMemo(() => {
    return (events || [])
      .filter(
        (e) =>
          chapterIds.has(e.communityId) &&
          e.status !== 'cancelled' &&
          e.status !== 'proposed' &&
          isEventUpcoming(e)
      )
      .sort((a, b) => (parseEventDateTime(a.date, a.time) || 0) - (parseEventDateTime(b.date, b.time) || 0));
  }, [events, chapterIds]);

  const networkEventSeries = useMemo(() => collapseRecurringEvents(networkEventsRaw), [networkEventsRaw]);

  const nextEventByChapter = useMemo(() => {
    const map = new Map();
    networkEventSeries.forEach((ev) => {
      if (!map.has(ev.communityId)) map.set(ev.communityId, ev);
    });
    return map;
  }, [networkEventSeries]);

  const totalMembers = useMemo(
    () => networkChapters.reduce((sum, c) => sum + Number(c.members || 1), 0),
    [networkChapters]
  );

  const chapterMapPoints = useMemo(() => {
    return networkChapters
      .map((c) => {
        const coords = resolveEntityCoords(c);
        if (!coords) return null;
        return { community: c, lat: coords[0], lng: coords[1] };
      })
      .filter(Boolean);
  }, [networkChapters]);

  // Listen for Google Maps auth errors cleanly
  useEffect(() => {
    return onGoogleAuthError(() => {
      setMapError('Google Maps could not authenticate on this domain.');
    });
  }, []);

  // Expose navigation hook for Google Maps InfoWindow buttons
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.__moreNavigateNetworkChapter = (slugOrId) => {
      router.push(`/community/${slugOrId}`);
    };
    return () => {
      delete window.__moreNavigateNetworkChapter;
    };
  }, [router]);

  // Render native Google Map pinned across all chapters
  useEffect(() => {
    if (!rootCommunity || chapterMapPoints.length === 0 || !mapContainerRef.current) return;
    let cancelled = false;
    setMapReady(false);
    setMapError('');

    loadGoogleMaps()
      .then(async (maps) => {
        if (cancelled || !mapContainerRef.current) return;

        let markerLib = maps.marker;
        let ColorScheme = maps.ColorScheme;
        if (typeof maps.importLibrary === 'function') {
          try {
            const [mLib, cLib] = await Promise.all([
              maps.importLibrary('marker'),
              maps.importLibrary('core'),
            ]);
            if (mLib) markerLib = mLib;
            if (cLib?.ColorScheme) ColorScheme = cLib.ColorScheme;
          } catch {}
        }
        if (cancelled || !mapContainerRef.current) return;

        mapContainerRef.current.innerHTML = '';
        const map = new maps.Map(mapContainerRef.current, {
          center: { lat: DEFAULT_UK_CENTER[0], lng: DEFAULT_UK_CENTER[1] },
          zoom: 6,
          minZoom: 5,
          maxZoom: 16,
          mapId: GOOGLE_MAPS_MAP_ID,
          colorScheme: isLight ? ColorScheme?.LIGHT || 'LIGHT' : ColorScheme?.DARK || 'DARK',
          internalUsageAttributionIds: ['gmp_git_agentskills_v1'],
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: true,
          gestureHandling: 'cooperative',
        });

        const infoWindow = new maps.InfoWindow();
        infoWindowRef.current = infoWindow;
        mapInstanceRef.current = map;

        const bounds = new maps.LatLngBounds();
        const AdvMarker = markerLib?.AdvancedMarkerElement;

        markersRef.current.forEach((m) => {
          try { m.map = null; } catch {}
        });
        markersRef.current = [];

        chapterMapPoints.forEach(({ community: c, lat, lng }) => {
          bounds.extend({ lat, lng });
          const isHQ = c.id === rootCommunity.id;
          const townLabel = cleanLocationName(c.location_name || c.location) || c.name;
          const slug = getCommunitySlug(c, communities);
          const nextEv = nextEventByChapter.get(c.id);

          const openPopup = (anchor) => {
            const html = `
              <div style="font-family:var(--font-body,system-ui,sans-serif);padding:6px 4px;min-width:210px;max-width:260px;color:#111827;">
                <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#EB5738;margin-bottom:3px;">
                  ${isHQ ? '🏛️ Founding HQ Chapter' : '📍 Official Chapter'}
                </div>
                <div style="font-weight:800;font-size:15px;line-height:1.25;margin-bottom:4px;">${escapeHtml(c.name)}</div>
                <div style="font-size:12px;color:#4b5563;margin-bottom:6px;">
                  ${escapeHtml(townLabel)} · ${Number(c.members || 1)} member${Number(c.members || 1) === 1 ? '' : 's'}
                </div>
                ${
                  nextEv
                    ? `<div style="font-size:12px;color:#15803d;font-weight:600;margin-bottom:8px;">Next: ${escapeHtml(formatShortDate(nextEv.date, nextEv.time))}${nextEv.time ? ` · ${escapeHtml(nextEv.time)}` : ''}</div>`
                    : ''
                }
                <button
                  onclick="window.__moreNavigateNetworkChapter('${escapeHtml(slug)}')"
                  style="width:100%;padding:8px 12px;border:none;border-radius:8px;background:#EB5738;color:#ffffff;font-weight:700;font-size:12px;cursor:pointer;"
                >
                  Open Chapter Page →
                </button>
              </div>
            `;
            infoWindow.setContent(html);
            infoWindow.open({ map, anchor });
          };

          if (AdvMarker) {
            const el = document.createElement('div');
            el.style.cssText = `
              display:inline-flex;align-items:center;gap:5px;
              padding:5px 10px;border-radius:999px;cursor:pointer;
              background:${isHQ ? '#EB5738' : '#0f172a'};
              color:#ffffff;font-weight:800;font-size:12px;
              border:2px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.32);
              white-space:nowrap;
            `;
            el.textContent = `${isHQ ? '🏛️ ' : '📍 '}${townLabel.split(',')[0]}`;
            const marker = new AdvMarker({
              map,
              position: { lat, lng },
              title: c.name,
              content: el,
            });
            marker.addEventListener('gmp-click', () => openPopup(marker));
            markersRef.current.push(marker);
          } else {
            const marker = new maps.Marker({ map, position: { lat, lng }, title: c.name });
            marker.addListener('click', () => openPopup(marker));
            markersRef.current.push(marker);
          }
        });

        if (chapterMapPoints.length > 1) {
          map.fitBounds(bounds, 56);
        } else if (chapterMapPoints.length === 1) {
          map.setCenter({ lat: chapterMapPoints[0].lat, lng: chapterMapPoints[0].lng });
          map.setZoom(11);
        }

        setMapReady(true);
      })
      .catch((err) => {
        if (!cancelled) setMapError(err?.message || 'Unable to load Google Maps right now.');
      });

    return () => {
      cancelled = true;
      markersRef.current.forEach((m) => {
        try { m.map = null; } catch {}
      });
      markersRef.current = [];
    };
  }, [rootCommunity, chapterMapPoints, isLight, communities, nextEventByChapter]);

  const handleShareNetwork = async () => {
    const slug = rootCommunity ? getCommunitySlug(rootCommunity, communities) : id;
    const url = `${typeof window !== 'undefined' ? window.location.origin : SITE_ORIGIN}/network/${slug}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${brandName} — UK Chapter Network on More Community`,
          text: `Explore all ${networkChapters.length} UK chapters of ${brandName} on More Community!`,
          url,
        });
        return;
      } catch {}
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url).catch(() => {});
      toast.success('Network Link Copied! 🔗', 'Share this UK chapter hub with leaders, members, or sponsors.');
    }
  };

  if (isLoading && !rootCommunity) {
    return (
      <div style={{ minHeight: '100dvh', background: 'var(--surface-canvas)', color: 'var(--ink-primary)' }}>
        <AppHeader title="UK Chapter Network" showBack />
        <div style={{ padding: '80px 20px', textAlign: 'center', color: 'var(--ink-secondary)' }}>
          Loading network chapters...
        </div>
      </div>
    );
  }

  if (!rootCommunity) {
    return (
      <div style={{ minHeight: '100dvh', background: 'var(--surface-canvas)', color: 'var(--ink-primary)' }}>
        <AppHeader title="UK Chapter Network" showBack />
        <div style={{ maxWidth: '520px', margin: '80px auto', padding: '0 20px', textAlign: 'center' }}>
          <Compass size={42} color="var(--brand-accent)" style={{ marginBottom: '14px' }} />
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.5rem', margin: '0 0 10px' }}>Network Not Found</h1>
          <p style={{ color: 'var(--ink-secondary)', marginBottom: '22px' }}>
            We couldn&apos;t find an active chapter network matching that link.
          </p>
          <button
            type="button"
            onClick={() => router.push('/discover')}
            className="btn btn-primary"
            style={{ padding: '12px 22px', borderRadius: '12px', color: '#FFFFFF' }}
          >
            Explore UK Communities
          </button>
        </div>
      </div>
    );
  }

  const coverUrl = rootCommunity.cover_image || rootCommunity.image || FALLBACK_IMAGES.community;
  const allowChapters = rootCommunity.allow_chapters !== false && rootCommunity.allowChapters !== false;

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--surface-canvas)', color: 'var(--ink-primary)', paddingBottom: '100px' }}>
      <AppHeader title={`${brandName} UK Network`} showBack />

      <main style={{ maxWidth: '1040px', margin: '0 auto', padding: '18px 18px 40px' }}>
        {/* 1. Editorial Brand Hero */}
        <section
          style={{
            position: 'relative',
            borderRadius: '24px',
            overflow: 'hidden',
            border: '1px solid var(--hairline-border-strong)',
            background: `linear-gradient(125deg, rgba(14,14,16,0.92) 0%, rgba(14,14,16,0.72) 55%, rgba(14,14,16,0.45) 100%), url(${coverUrl}) center/cover no-repeat`,
            padding: 'clamp(24px, 4vw, 40px)',
            marginBottom: '24px',
            color: '#F4F1EA',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 12px', borderRadius: '99px', background: 'rgba(235, 87, 56, 0.22)', border: '1px solid rgba(235, 87, 56, 0.45)', color: '#F79984', fontSize: '0.75rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              <Globe size={13} /> Official UK Chapter Network
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 11px', borderRadius: '99px', background: 'rgba(255,255,255,0.12)', fontSize: '0.75rem', fontWeight: 700, color: '#FFFFFF' }}>
              {networkChapters.length} Active Chapter{networkChapters.length === 1 ? '' : 's'}
            </span>
            {rootCommunity.category && (
              <span style={{ padding: '5px 11px', borderRadius: '99px', background: 'rgba(255,255,255,0.1)', fontSize: '0.75rem', fontWeight: 600, color: 'rgba(244,241,234,0.9)' }}>
                {rootCommunity.category}
              </span>
            )}
          </div>

          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'clamp(1.9rem, 4.5vw, 2.8rem)', fontWeight: 800, margin: '0 0 10px', lineHeight: 1.12, letterSpacing: '-0.025em', color: '#FFFFFF' }}>
            {brandName}
          </h1>

          <p style={{ margin: '0 0 22px', maxWidth: '680px', fontSize: '0.96rem', lineHeight: 1.55, color: 'rgba(244, 241, 234, 0.88)' }}>
            {rootCommunity.description || `Explore all ${networkChapters.length} official UK chapters of ${brandName}, see upcoming meetups on the live map, or partner with the nationwide community.`}
          </p>

          {/* Network Impact Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', maxWidth: '580px', marginBottom: '22px' }}>
            <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.14)' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#FFFFFF' }}>{networkChapters.length}</div>
              <div style={{ fontSize: '0.74rem', color: 'rgba(244,241,234,0.8)', fontWeight: 600 }}>UK Chapters</div>
            </div>
            <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.14)' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#38bdf8' }}>{totalMembers}</div>
              <div style={{ fontSize: '0.74rem', color: 'rgba(244,241,234,0.8)', fontWeight: 600 }}>Network Members</div>
            </div>
            <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.14)' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#4ade80' }}>{networkEventsRaw.length}</div>
              <div style={{ fontSize: '0.74rem', color: 'rgba(244,241,234,0.8)', fontWeight: 600 }}>Scheduled Sessions</div>
            </div>
          </div>

          {/* Primary CTAs */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => router.push(`/partner?mode=sponsors&network=${encodeURIComponent(rootCommunity.id)}`)}
              className="btn btn-primary interactive-press"
              style={{ padding: '12px 20px', borderRadius: '12px', fontSize: '0.88rem', fontWeight: 800, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <Store size={17} /> Sponsor This National Network
            </button>
            {allowChapters && (
              <button
                type="button"
                onClick={() => router.push(`/create-community?chapterOf=${encodeURIComponent(rootCommunity.id)}`)}
                className="interactive-press"
                style={{ padding: '12px 18px', borderRadius: '12px', fontSize: '0.86rem', fontWeight: 700, background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.28)', color: '#FFFFFF', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '7px' }}
              >
                <Plus size={16} /> Launch a Chapter in Your Town
              </button>
            )}
            <button
              type="button"
              onClick={handleShareNetwork}
              className="interactive-press"
              style={{ padding: '12px 15px', borderRadius: '12px', fontSize: '0.84rem', fontWeight: 700, background: 'rgba(15,23,42,0.55)', border: '1px solid rgba(255,255,255,0.2)', color: '#FFFFFF', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Share2 size={15} /> Share
            </button>
          </div>
        </section>

        {/* 2. Live Nationwide Chapter Map */}
        <section style={{ marginBottom: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
            <div>
              <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
                Live UK Chapter Map
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                Click any pin to view local meeting times, members, and chapter details.
              </p>
            </div>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
              {chapterMapPoints.length} pinned location{chapterMapPoints.length === 1 ? '' : 's'}
            </span>
          </div>

          <div
            style={{
              position: 'relative',
              width: '100%',
              height: 'clamp(300px, 44vh, 440px)',
              borderRadius: '20px',
              overflow: 'hidden',
              border: '1px solid var(--hairline-border-strong)',
              background: 'var(--surface-card)',
              isolation: 'isolate',
              zIndex: 0,
            }}
          >
            <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
            {!mapReady && !mapError && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', background: 'var(--surface-card)', color: 'var(--ink-secondary)', fontSize: '0.88rem', fontWeight: 600 }}>
                <Loader2 size={18} className="spin" /> Loading UK network map...
              </div>
            )}
            {mapError && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', textAlign: 'center', background: 'var(--surface-card)', color: 'var(--ink-secondary)', fontSize: '0.88rem' }}>
                {mapError}
              </div>
            )}
          </div>
        </section>

        {/* 3. All Chapters Directory */}
        <section style={{ marginBottom: '32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
              All Official Chapters ({networkChapters.length})
            </h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
              Choose your closest town to join
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }}>
            {networkChapters.map((c) => {
              const isHQ = c.id === rootCommunity.id;
              const nextEv = nextEventByChapter.get(c.id);
              const effIns = getEffectiveInsurance(c, communities);
              const path = getCommunityPath(c, communities);
              return (
                <Link
                  key={c.id}
                  href={path}
                  className="interactive-press"
                  style={{
                    textDecoration: 'none',
                    color: 'inherit',
                    background: 'var(--surface-card)',
                    border: isHQ ? '1.5px solid rgba(235, 87, 56, 0.45)' : '1px solid var(--hairline-border)',
                    borderRadius: '18px',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <div
                    style={{
                      height: '112px',
                      background: `linear-gradient(to top, rgba(15,15,17,0.75) 0%, rgba(15,15,17,0.15) 100%), url(${c.cover_image || c.image || coverUrl}) center/cover no-repeat`,
                      padding: '10px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {isHQ && (
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '3px 8px', borderRadius: '99px', background: 'var(--brand-accent)', color: '#FFFFFF' }}>
                          Founding HQ
                        </span>
                      )}
                      {effIns.insured && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.68rem', fontWeight: 700, padding: '3px 8px', borderRadius: '99px', background: 'rgba(21,128,61,0.9)', color: '#FFFFFF' }}>
                          <Shield size={11} /> Insured PLI
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <MapPin size={13} color="#F79984" /> {cleanLocationName(c.location_name || c.location) || 'UK'}
                    </div>
                  </div>

                  <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                    <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: '1.02rem', color: 'var(--ink-primary)' }}>
                      {c.name}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Users size={13} color="var(--brand-accent)" /> {c.members || 1} member{(c.members || 1) === 1 ? '' : 's'}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle2 size={13} color="#10b981" /> {c.cost || 'Free'}
                      </span>
                    </div>
                    {nextEv ? (
                      <div style={{ fontSize: '0.76rem', padding: '7px 10px', borderRadius: '10px', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontWeight: 600 }}>
                        Next: {formatShortDate(nextEv.date, nextEv.time)}{nextEv.time ? ` · ${nextEv.time}` : ''}
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                        Check chapter page for schedule
                      </div>
                    )}
                    <div style={{ marginTop: 'auto', paddingTop: '4px', fontSize: '0.8rem', fontWeight: 700, color: 'var(--brand-accent)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      Open Chapter <ArrowRight size={13} />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 4. Next Upcoming Meetups Nationwide (Recurring Collapsed) */}
        {networkEventSeries.length > 0 && (
          <section style={{ marginBottom: '32px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
              <div>
                <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
                  Next Meetups Across the UK
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                  Showing the next upcoming date for each recurring chapter session.
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '12px' }}>
              {networkEventSeries.slice(0, 12).map((ev) => {
                const chapter = networkChapters.find((c) => c.id === ev.communityId);
                const rsvpCount = (eventRsvps?.[ev.id] || []).filter((r) => r.status === 'going' || r.status === 'checked_in').length;
                const extraDates = Math.max(0, (ev._seriesCount || 1) - 1);
                return (
                  <Link
                    key={ev.id}
                    href={getEventPath(ev, events)}
                    className="interactive-press"
                    style={{
                      textDecoration: 'none',
                      color: 'inherit',
                      padding: '14px 16px',
                      borderRadius: '16px',
                      background: 'var(--surface-card)',
                      border: '1px solid var(--hairline-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--brand-accent)' }}>
                        {chapter?.name || brandName}
                      </span>
                      {extraDates > 0 && (
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '99px', background: 'var(--surface-elevated)', color: 'var(--ink-secondary)' }}>
                          +{extraDates} more dates
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--ink-primary)' }}>
                      {ev.title}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Calendar size={12} /> {formatShortDate(ev.date, ev.time)}
                      </span>
                      {ev.time && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={12} /> {ev.time}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <MapPin size={12} /> {cleanLocationName(ev.location) || cleanLocationName(chapter?.location_name) || 'Local Venue'}
                      </span>
                      <span style={{ fontWeight: 700, color: 'var(--teal-400)', flexShrink: 0, marginLeft: '8px' }}>
                        {rsvpCount} going
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. National Network Sponsorship Pitch Banner */}
        <section
          style={{
            padding: '22px 24px',
            borderRadius: '20px',
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(235, 87, 56, 0.08) 100%)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px',
          }}
        >
          <div style={{ maxWidth: '580px' }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#f59e0b', marginBottom: '4px' }}>
              National Brand Partnership · 80% Funds The Community
            </div>
            <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.2rem', fontWeight: 800, margin: '0 0 6px' }}>
              Become an Official Network Sponsor of {brandName}
            </h3>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              Place your brand and member perk across all {networkChapters.length} active UK chapters, event pages, and weekly member roundups with one approval — 80% goes directly to supporting the grassroots network.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push(`/partner?mode=sponsors&network=${encodeURIComponent(rootCommunity.id)}`)}
            className="btn btn-primary interactive-press"
            style={{ padding: '12px 20px', borderRadius: '12px', fontWeight: 800, fontSize: '0.88rem', color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}
          >
            <Store size={17} /> Sponsor All {networkChapters.length} Chapters <ArrowRight size={15} />
          </button>
        </section>
      </main>
    </div>
  );
}
