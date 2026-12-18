"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  CalendarBlank as Calendar,
  ArrowRight,
  Plus,
  Shield,
  ShareNetwork as Share2,
  Storefront as Store,
  Globe,
  Compass,
  CircleNotch as Loader2,
} from '@phosphor-icons/react';
import { useAppContext } from '../../../src/context/AppContext';
import { useToast } from '../../../src/components/Toast';
import AppHeader from '../../../src/components/AppHeader';
import SponsorExposureStrip from '../../../src/components/SponsorExposureStrip';
import { findCommunityByParam, getCommunityPath, getCommunitySlug } from '../../../src/lib/communityLinks';
import { cleanLocationName, resolveEntityCoords, DEFAULT_UK_CENTER } from '../../../src/lib/location';
import { isEventUpcoming, parseEventDateTime } from '../../../src/lib/calendar';
import { collapseRecurringEvents } from '../../../src/lib/eventSeries';
import { getEventPath, SITE_ORIGIN } from '../../../src/lib/eventLinks';
import { getEffectiveInsurance } from '../../../src/lib/insurance';
import { FALLBACK_IMAGES } from '../../../src/lib/constants';
import { parseWelcomeVideo } from '../../../src/lib/communityExtras';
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

function getShortChapterLabel(chapter, brandName) {
  const raw = String(chapter?.name || '').trim();
  if (!raw) return 'Local Chapter';
  const escaped = brandName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const stripped = raw
    .replace(new RegExp(`^${escaped}\\s*[—–-]\\s*`, 'i'), '')
    .replace(/\s+Chapter$/i, '')
    .trim();
  if (stripped && stripped.length >= 2) return stripped;
  const loc = cleanLocationName(chapter?.location_name || chapter?.location || '');
  return loc ? loc.split(',')[0].trim() : raw;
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
  const { communities = [], events = [], sponsors = [], sponsorshipAssignments = [], theme, isLoading } = useAppContext();

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const infoWindowRef = useRef(null);
  const chaptersSectionRef = useRef(null);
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

  // Extract valid numeric { lat, lng } coordinates (resolveEntityCoords returns { lat, lng } object)
  const chapterMapPoints = useMemo(() => {
    return networkChapters
      .map((c) => {
        const coords = resolveEntityCoords(c);
        if (!coords) return null;
        const lat = Number(Array.isArray(coords) ? coords[0] : coords.lat);
        const lng = Number(Array.isArray(coords) ? coords[1] : coords.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        return { community: c, lat, lng };
      })
      .filter(Boolean);
  }, [networkChapters]);

  // Distinct chapter photos for visual strip (deduplicated so it never repeats)
  const galleryStripPhotos = useMemo(() => {
    const seen = new Set();
    const photos = [];
    networkChapters.forEach((c) => {
      const url = c.image || c.cover_image;
      if (url && !seen.has(url)) {
        seen.add(url);
        photos.push({
          url,
          label: getShortChapterLabel(c, brandName),
          href: getCommunityPath(c, communities),
        });
      }
    });
    return photos;
  }, [networkChapters, brandName, communities]);

  useEffect(() => {
    return onGoogleAuthError(() => {
      setMapError('Google Maps could not authenticate on this domain.');
    });
  }, []);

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
          center: { lat: Number(DEFAULT_UK_CENTER[0]), lng: Number(DEFAULT_UK_CENTER[1]) },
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
          const shortTown = getShortChapterLabel(c, brandName);
          const slug = getCommunitySlug(c, communities);
          const nextEv = nextEventByChapter.get(c.id);
          const thumb = c.image || c.cover_image || '';

          const openPopup = (anchor) => {
            const html = `
              <div style="font-family:var(--font-body,system-ui,sans-serif);padding:2px;min-width:215px;max-width:255px;color:#111827;">
                ${thumb ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(shortTown)}" style="width:100%;height:96px;object-fit:cover;border-radius:8px;margin-bottom:8px;display:block;" />` : ''}
                <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#EB5738;margin-bottom:2px;">
                  ${isHQ ? 'Founding HQ' : 'Official Chapter'}
                </div>
                <div style="font-weight:800;font-size:15px;line-height:1.25;margin-bottom:4px;">${escapeHtml(shortTown)}</div>
                ${
                  nextEv
                    ? `<div style="font-size:12px;color:#15803d;font-weight:600;margin-bottom:8px;">Next: ${escapeHtml(formatShortDate(nextEv.date, nextEv.time))}${nextEv.time ? ` · ${escapeHtml(nextEv.time)}` : ''}</div>`
                    : ''
                }
                <button
                  onclick="window.__moreNavigateNetworkChapter('${escapeHtml(slug)}')"
                  style="width:100%;padding:8px 12px;border:none;border-radius:8px;background:#EB5738;color:#ffffff;font-weight:700;font-size:12px;cursor:pointer;"
                >
                  Open ${escapeHtml(shortTown)} Chapter →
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
              background:${isHQ ? '#EB5738' : '#111827'};
              color:#ffffff;font-weight:800;font-size:12px;
              border:2px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.35);
              white-space:nowrap;
            `;
            el.textContent = shortTown;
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
          map.fitBounds(bounds, 52);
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
  }, [rootCommunity, chapterMapPoints, isLight, communities, nextEventByChapter, brandName]);

  const handleShareNetwork = async () => {
    const slug = rootCommunity ? getCommunitySlug(rootCommunity, communities) : id;
    const url = `${typeof window !== 'undefined' ? window.location.origin : SITE_ORIGIN}/network/${slug}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${brandName} — UK Chapters on More Community`,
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
  const isFreeNetwork = String(rootCommunity.cost || 'Free').toLowerCase() === 'free';

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--surface-canvas)', color: 'var(--ink-primary)', paddingBottom: '90px' }}>
      <AppHeader title={brandName} showBack />

      <main style={{ maxWidth: '1020px', margin: '0 auto', padding: '16px 18px 40px' }}>
        {/* 1. Clean Photographic Hero */}
        <section
          style={{
            position: 'relative',
            borderRadius: '24px',
            overflow: 'hidden',
            border: '1px solid var(--hairline-border-strong)',
            background: `linear-gradient(125deg, rgba(12,14,18,0.88) 0%, rgba(12,14,18,0.62) 55%, rgba(12,14,18,0.32) 100%), url(${coverUrl}) center/cover no-repeat`,
            padding: 'clamp(28px, 4.5vw, 44px)',
            marginBottom: '22px',
            color: '#F4F1EA',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 11px', borderRadius: '99px', background: 'rgba(235, 87, 56, 0.24)', border: '1px solid rgba(235, 87, 56, 0.45)', color: '#F79984', fontSize: '0.73rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              <Globe size={12} /> UK Chapter Network
            </span>
            {rootCommunity.category && (
              <span style={{ padding: '4px 11px', borderRadius: '99px', background: 'rgba(255,255,255,0.12)', fontSize: '0.73rem', fontWeight: 600, color: '#FFFFFF' }}>
                {rootCommunity.category}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '10px', flexWrap: 'wrap' }}>
            {rootCommunity.logo_url && (
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '14px',
                  background: '#FFFFFF',
                  border: '1.5px solid rgba(255,255,255,0.85)',
                  boxShadow: '0 6px 18px rgba(0,0,0,0.32)',
                  padding: '5px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <img
                  src={rootCommunity.logo_url}
                  alt={`${brandName} logo`}
                  style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                />
              </div>
            )}
            <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'clamp(2rem, 5vw, 3rem)', fontWeight: 800, margin: 0, lineHeight: 1.08, letterSpacing: '-0.03em', color: '#FFFFFF' }}>
              {brandName}
            </h1>
          </div>

          <p style={{ margin: '0 0 18px', maxWidth: '640px', fontSize: '0.96rem', lineHeight: 1.58, color: 'rgba(244, 241, 234, 0.9)' }}>
            {rootCommunity.description}
          </p>

          {/* Single clean editorial summary line (no repetitive counter cards) */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', fontSize: '0.84rem', fontWeight: 700, color: 'rgba(255,255,255,0.92)', marginBottom: '22px' }}>
            <span>📍 {networkChapters.length} UK Chapter{networkChapters.length === 1 ? '' : 's'}</span>
            <span>🗓️ Weekly Sessions</span>
            {isFreeNetwork && <span>✨ Free to Join</span>}
            {totalMembers >= 25 && <span>👥 {totalMembers}+ Members</span>}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => chaptersSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="btn btn-primary interactive-press"
              style={{ padding: '11px 18px', borderRadius: '12px', fontSize: '0.86rem', fontWeight: 800, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '7px' }}
            >
              Find Your Chapter <ArrowRight size={15} />
            </button>
            {allowChapters && (
              rootCommunity.chapters_invite_only ? (
                rootCommunity.leader_id ? (
                  <button
                    type="button"
                    onClick={() => router.push(`/chat/dm/${rootCommunity.leader_id}`)}
                    className="interactive-press"
                    style={{ padding: '11px 16px', borderRadius: '12px', fontSize: '0.84rem', fontWeight: 700, background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.28)', color: '#FFFFFF', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    Enquire About a Chapter
                  </button>
                ) : null
              ) : (
                <button
                  type="button"
                  onClick={() => router.push(`/create-community?chapterOf=${encodeURIComponent(rootCommunity.id)}`)}
                  className="interactive-press"
                  style={{ padding: '11px 16px', borderRadius: '12px', fontSize: '0.84rem', fontWeight: 700, background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.28)', color: '#FFFFFF', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Plus size={15} /> Launch a Chapter
                </button>
              )
            )}
            <button
              type="button"
              onClick={handleShareNetwork}
              className="interactive-press"
              style={{ padding: '11px 14px', borderRadius: '12px', fontSize: '0.82rem', fontWeight: 700, background: 'rgba(15,23,42,0.5)', border: '1px solid rgba(255,255,255,0.2)', color: '#FFFFFF', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Share2 size={14} /> Share
            </button>
          </div>
        </section>

        {/* 1b. Active Official Network Sponsor(s) Showcase */}
        {(() => {
          const chapterIdSet = new Set(networkChapters.map((c) => c.id));
          if (rootCommunity?.id) chapterIdSet.add(rootCommunity.id);
          const countBySponsor = new Map();
          (sponsorshipAssignments || []).forEach((a) => {
            if (a.target_type === 'community' && chapterIdSet.has(a.target_id)) {
              countBySponsor.set(a.sponsor_id, (countBySponsor.get(a.sponsor_id) || 0) + 1);
            }
          });
          const seen = new Set();
          const activeNetworkSponsors = (sponsorshipAssignments || [])
            .filter(
              (a) =>
                (a.target_type === 'community' && chapterIdSet.has(a.target_id)) ||
                a.target_type === 'global'
            )
            .map((a) => {
              const sp = (sponsors || []).find((s) => s.id === a.sponsor_id);
              if (!sp || sp.status === 'cancelled' || seen.has(sp.id)) return null;
              seen.add(sp.id);
              const coveredChapters = countBySponsor.get(sp.id) || 0;
              return {
                ...sp,
                _targetType: a.target_type,
                _roleLabel:
                  coveredChapters >= Math.max(2, networkChapters.length - 1) || a.target_id === rootCommunity?.id
                    ? `Official ${brandName} Network Partner`
                    : coveredChapters > 1
                      ? `Supporting ${coveredChapters} ${brandName} Chapters`
                      : a.target_type === 'global'
                        ? 'Platform Partner'
                        : 'Chapter Supporter',
                _weight: coveredChapters + (a.target_id === rootCommunity?.id ? 10 : 0),
              };
            })
            .filter(Boolean)
            .sort((a, b) => b._weight - a._weight);

          return activeNetworkSponsors.length > 0 ? (
            <SponsorExposureStrip
              sponsorsList={activeNetworkSponsors}
              communityId={rootCommunity?.id}
              sourcePath={`/network/${rootCommunity?.id || id}`}
              variant="network"
              headingLabel={
                activeNetworkSponsors.length > 1
                  ? `Official Partners Supporting ${brandName}`
                  : `Official Partner Supporting ${brandName}`
              }
            />
          ) : null;
        })()}

        {/* 2. Real Chapter Photo Strip (only when chapters have multiple distinct photos) */}
        {galleryStripPhotos.length >= 3 && (
          <section style={{ marginBottom: '26px' }}>
            <div
              className="no-scrollbar"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '10px',
              }}
            >
              {galleryStripPhotos.slice(0, 6).map((photo) => (
                <Link
                  key={photo.url}
                  href={photo.href}
                  className="interactive-press"
                  style={{
                    position: 'relative',
                    aspectRatio: '16 / 10',
                    borderRadius: '14px',
                    overflow: 'hidden',
                    border: '1px solid var(--hairline-border)',
                    display: 'block',
                  }}
                >
                  <img
                    src={photo.url}
                    alt={`${brandName} — ${photo.label}`}
                    loading="lazy"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(to top, rgba(0,0,0,0.68) 0%, transparent 55%)',
                      display: 'flex',
                      alignItems: 'flex-end',
                      padding: '8px 10px',
                    }}
                  >
                    <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#FFFFFF' }}>
                      {photo.label}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 2b. Network Story Film (when founding chapter has a welcome video) */}
        {(() => {
          const networkVideo = parseWelcomeVideo(rootCommunity.welcome_video_url);
          if (!networkVideo) return null;
          return (
            <section style={{ marginBottom: '28px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
                  Watch the {brandName} Story
                </h2>
                <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                  See what a session feels like before your first dip
                </span>
              </div>
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  aspectRatio: '16 / 9',
                  borderRadius: '20px',
                  overflow: 'hidden',
                  border: '1px solid var(--hairline-border-strong)',
                  background: '#000000',
                  boxShadow: '0 12px 32px rgba(0,0,0,0.18)',
                }}
              >
                {networkVideo.type === 'video' ? (
                  <video
                    src={networkVideo.src}
                    controls
                    playsInline
                    poster={coverUrl}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  <iframe
                    src={networkVideo.src}
                    title={`${brandName} Film`}
                    frameBorder="0"
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    style={{ width: '100%', height: '100%', display: 'block', border: 'none' }}
                  />
                )}
              </div>
            </section>
          );
        })()}

        {/* 3. Live UK Chapter Map */}
        <section style={{ marginBottom: '30px' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
              Where We Meet Across the UK
            </h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
              Tap any town pin for next meetup &amp; chapter link
            </span>
          </div>

          <div
            style={{
              position: 'relative',
              width: '100%',
              height: 'clamp(310px, 44vh, 430px)',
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
                <Loader2 size={18} className="spin" /> Loading UK map...
              </div>
            )}
            {mapError && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', textAlign: 'center', background: 'var(--surface-card)', color: 'var(--ink-secondary)', fontSize: '0.88rem' }}>
                {mapError}
              </div>
            )}
          </div>
        </section>

        {/* 4. Unified Chapters & Next Session Cards (No Duplicate Event List!) */}
        <section ref={chaptersSectionRef} style={{ marginBottom: '34px' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
              Choose Your Local Chapter ({networkChapters.length})
            </h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
              Next session shown on each chapter
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(275px, 1fr))', gap: '14px' }}>
            {networkChapters.map((c) => {
              const isHQ = c.id === rootCommunity.id;
              const shortTown = getShortChapterLabel(c, brandName);
              const nextEv = nextEventByChapter.get(c.id);
              const effIns = getEffectiveInsurance(c, communities);
              const chapterHref = getCommunityPath(c, communities);
              const cardPhoto = c.image || c.cover_image || coverUrl;
              const meetingSpot = cleanLocationName(nextEv?.location || c.location_name || c.location || '');

              return (
                <div
                  key={c.id}
                  style={{
                    background: 'var(--surface-card)',
                    border: isHQ ? '1.5px solid rgba(235, 87, 56, 0.45)' : '1px solid var(--hairline-border)',
                    borderRadius: '18px',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <Link
                    href={chapterHref}
                    style={{
                      textDecoration: 'none',
                      position: 'relative',
                      height: '150px',
                      display: 'block',
                      overflow: 'hidden',
                    }}
                  >
                    <img
                      src={cardPhoto}
                      alt={`${brandName} ${shortTown}`}
                      loading="lazy"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'linear-gradient(to top, rgba(10,12,16,0.82) 0%, rgba(10,12,16,0.12) 60%)',
                        padding: '10px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {isHQ && (
                          <span style={{ fontSize: '0.67rem', fontWeight: 800, padding: '3px 8px', borderRadius: '99px', background: 'var(--brand-accent)', color: '#FFFFFF' }}>
                            Founding HQ
                          </span>
                        )}
                        {effIns.insured && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.67rem', fontWeight: 700, padding: '3px 8px', borderRadius: '99px', background: 'rgba(21,128,61,0.9)', color: '#FFFFFF' }}>
                            <Shield size={11} /> Insured PLI
                          </span>
                        )}
                      </div>
                      <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: '1.18rem', color: '#FFFFFF', lineHeight: 1.15 }}>
                        {shortTown}
                      </div>
                    </div>
                  </Link>

                  <div style={{ padding: '13px 15px 15px', display: 'flex', flexDirection: 'column', gap: '9px', flex: 1 }}>
                    {meetingSpot && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', display: 'flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        <MapPin size={13} color="var(--brand-accent)" style={{ flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{meetingSpot}</span>
                      </div>
                    )}

                    {nextEv && (
                      <Link
                        href={getEventPath(nextEv, events)}
                        style={{
                          textDecoration: 'none',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          padding: '8px 10px',
                          borderRadius: '10px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                          fontSize: '0.76rem',
                          color: 'var(--ink-primary)',
                          fontWeight: 700,
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <Calendar size={13} color="var(--teal-400)" />
                          {formatShortDate(nextEv.date, nextEv.time)}{nextEv.time ? ` · ${nextEv.time}` : ''}
                        </span>
                        <span style={{ color: 'var(--brand-accent)', fontSize: '0.72rem' }}>RSVP →</span>
                      </Link>
                    )}

                    <Link
                      href={chapterHref}
                      style={{
                        marginTop: 'auto',
                        paddingTop: '2px',
                        textDecoration: 'none',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        color: 'var(--ink-primary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      Open {shortTown} Chapter <ArrowRight size={13} color="var(--brand-accent)" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. Single Clean National Network Sponsorship Banner */}
        <section
          style={{
            padding: '22px 24px',
            borderRadius: '20px',
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(235, 87, 56, 0.07) 100%)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px',
          }}
        >
          <div style={{ maxWidth: '580px' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#f59e0b', marginBottom: '4px' }}>
              National Brand Partnership
            </div>
            <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.15rem', fontWeight: 800, margin: '0 0 5px' }}>
              Sponsor {brandName} Across All {networkChapters.length} UK Chapters
            </h3>
            <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              One HQ approval places your brand and member perk across every chapter page, weekly event, and member roundup to directly support the grassroots network.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push(`/partner?mode=sponsors&network=${encodeURIComponent(rootCommunity.id)}`)}
            className="btn btn-primary interactive-press"
            style={{ padding: '11px 18px', borderRadius: '12px', fontWeight: 800, fontSize: '0.86rem', color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '7px', flexShrink: 0 }}
          >
            <Store size={16} /> Sponsor Network <ArrowRight size={14} />
          </button>
        </section>
      </main>
    </div>
  );
}
