"use client";
import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useRouter as useNavigate } from 'next/navigation';
import {
  MagnifyingGlass as Search,
  Crosshair,
  MapPin,
  CalendarBlank as Calendar,
  Users,
  X,
  ArrowRight,
  Compass,
  CircleNotch as Loader2,
} from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';
import { isEventUpcoming, parseEventDateTime } from '../lib/calendar';
import {
  cleanLocationName,
  parseLocationRadius,
  resolveEntityCoords,
  getUkRegionForCoords,
  UK_NATIONS_AND_REGIONS,
  DEFAULT_UK_CENTER,
  DEFAULT_UK_ZOOM,
  haversineMiles,
  formatDistanceMiles,
} from '../lib/location';
import { collapseRecurringEvents } from '../lib/eventSeries';
import {
  loadGoogleMaps,
  GOOGLE_MAPS_MAP_ID,
  getPlacePredictions,
  getPlaceDetails,
  onGoogleAuthError,
} from '../lib/googleMaps';
import { getCommunityPath } from '../lib/communityLinks';
import { getEventPath } from '../lib/eventLinks';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getZoomForRadiusMiles(miles) {
  const m = Number(miles);
  if (!m || Number.isNaN(m)) return DEFAULT_UK_ZOOM;
  if (m <= 5) return 12;
  if (m <= 10) return 11;
  if (m <= 20) return 10;
  if (m <= 50) return 9;
  return 7;
}

function formatShortDate(dateStr, timeStr) {
  const dt = parseEventDateTime(dateStr, timeStr);
  if (dt && !Number.isNaN(dt.getTime())) {
    return dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  return dateStr || 'Upcoming';
}

/**
 * Exact Web Mercator pixel distance between two lat/lng points at a given Google Maps zoom level.
 * Enables smooth, synchronous zoom-aware clustering without external libraries or overlay race conditions.
 */
function mercatorPixelDistance(lat1, lng1, lat2, lng2, zoom) {
  const scale = (256 * Math.pow(2, zoom)) / 360;
  const avgLatRad = (((lat1 + lat2) / 2) * Math.PI) / 180;
  const dx = (lng2 - lng1) * scale * Math.cos(avgLatRad);
  const dy = (lat2 - lat1) * scale;
  return Math.hypot(dx, dy);
}

function boundsContains(bounds, lat, lng) {
  if (!bounds) return true;
  if (typeof bounds.contains === 'function') {
    return bounds.contains({ lat, lng });
  }
  return (
    lat >= bounds.south &&
    lat <= bounds.north &&
    lng >= bounds.west &&
    lng <= bounds.east
  );
}

function snapshotGoogleBounds(gmBounds) {
  if (!gmBounds) return null;
  const ne = gmBounds.getNorthEast?.();
  const sw = gmBounds.getSouthWest?.();
  if (!ne || !sw) return null;
  return {
    north: ne.lat(),
    east: ne.lng(),
    south: sw.lat(),
    west: sw.lng(),
  };
}

function buildCommunityMarkerEl(emoji) {
  const el = document.createElement('div');
  el.style.cssText = `
    width: 40px; height: 40px; border-radius: 13px;
    background: rgba(24, 24, 27, 0.95);
    border: 2px solid #EB5738;
    display: flex; align-items: center; justify-content: center;
    font-size: 1.2rem;
    box-shadow: 0 4px 16px rgba(0,0,0,0.45);
    cursor: pointer;
    position: relative;
    transition: transform 0.16s ease;
    user-select: none;
  `;
  el.innerHTML = `<span>${emoji || '📍'}</span><div style="position:absolute;bottom:-3px;right:-3px;width:10px;height:10px;border-radius:50%;background:#EB5738;border:2px solid #18181B;"></div>`;
  el.addEventListener('mouseenter', () => { el.style.transform = 'scale(1.12)'; });
  el.addEventListener('mouseleave', () => { el.style.transform = 'scale(1)'; });
  return el;
}

function buildEventMarkerEl(emoji, seriesCount) {
  const el = document.createElement('div');
  el.style.cssText = `
    width: 38px; height: 38px; border-radius: 12px;
    background: rgba(24, 24, 27, 0.95);
    border: 2px solid #a855f7;
    display: flex; align-items: center; justify-content: center;
    font-size: 1.15rem;
    box-shadow: 0 4px 16px rgba(0,0,0,0.45);
    cursor: pointer;
    position: relative;
    transition: transform 0.16s ease;
    user-select: none;
  `;
  const badge =
    seriesCount > 1
      ? `<div style="position:absolute;top:-6px;right:-7px;min-width:18px;height:18px;padding:0 4px;border-radius:99px;background:#9333ea;color:#fff;font-size:0.62rem;font-weight:800;display:flex;align-items:center;justify-content:center;border:1.5px solid #18181B;">${seriesCount}</div>`
      : `<div style="position:absolute;top:-3px;right:-3px;width:10px;height:10px;border-radius:50%;background:#f43f5e;border:2px solid #18181B;"></div>`;
  el.innerHTML = `<span>${emoji || '📅'}</span>${badge}`;
  el.addEventListener('mouseenter', () => { el.style.transform = 'scale(1.12)'; });
  el.addEventListener('mouseleave', () => { el.style.transform = 'scale(1)'; });
  return el;
}

function buildClusterMarkerEl(count, hasCommunities, hasEvents) {
  const bg =
    hasCommunities && hasEvents
      ? 'linear-gradient(135deg, #EB5738 0%, #9333ea 100%)'
      : hasEvents
        ? 'linear-gradient(135deg, #9333ea 0%, #7e22ce 100%)'
        : 'linear-gradient(135deg, #EB5738 0%, #c93d20 100%)';
  const size = count >= 20 ? 48 : count >= 8 ? 44 : 40;
  const el = document.createElement('div');
  el.style.cssText = `
    width: ${size}px; height: ${size}px; border-radius: 999px;
    background: ${bg};
    border: 2.5px solid rgba(255,255,255,0.92);
    color: #FFFFFF;
    font-size: 0.85rem;
    font-weight: 800;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 6px 22px rgba(0,0,0,0.45);
    cursor: pointer;
    transition: transform 0.16s ease;
    user-select: none;
  `;
  el.textContent = String(count);
  el.addEventListener('mouseenter', () => { el.style.transform = 'scale(1.1)'; });
  el.addEventListener('mouseleave', () => { el.style.transform = 'scale(1)'; });
  return el;
}

export default function MapView({
  communities = [],
  events = [],
  initialFilterType = 'all',
  onSelect,
}) {
  const { theme, areaFilter, setAreaFilter, detectDeviceLocation } = useAppContext();
  const isLight =
    theme === 'light' ||
    (theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-theme') === 'light');

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const mapsApiRef = useRef(null);
  const markerLibRef = useRef(null);
  const activeMarkersRef = useRef([]);
  const infoWindowRef = useRef(null);
  const hoverCircleRef = useRef(null);
  const hasInitializedBoundsRef = useRef(false);
  const ignoreIdleUntilRef = useRef(Date.now() + 1400);
  const lastCameraRef = useRef(null);
  const lastMarkerClickAtRef = useRef(0);

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');
  const [filterType, setFilterType] = useState(initialFilterType); // 'all' | 'communities' | 'events'
  const [mapZoom, setMapZoom] = useState(DEFAULT_UK_ZOOM);
  const [viewportBounds, setViewportBounds] = useState(null);
  const [searchedBounds, setSearchedBounds] = useState(null);
  const [showSearchAreaBtn, setShowSearchAreaBtn] = useState(false);
  const [activeRegionJump, setActiveRegionJump] = useState('All UK');
  const [mapQuery, setMapQuery] = useState('');
  const [mapSearchResults, setMapSearchResults] = useState([]);
  const [isLocating, setIsLocating] = useState(false);

  const navigate = useNavigate();
  const communitiesRef = useRef(communities);
  communitiesRef.current = communities;
  const eventsRef = useRef(events);
  eventsRef.current = events;

  // Navigation bridges for InfoWindow HTML buttons
  useEffect(() => {
    window.__moreNavigateCommunity = (id) => {
      const matched = (communitiesRef.current || []).find((c) => c.id === id);
      if (onSelect && matched) {
        onSelect({ type: 'community', item: matched });
        return;
      }
      navigate.push(matched ? getCommunityPath(matched, communitiesRef.current) : `/community/${id}`);
    };
    window.__moreNavigateEvent = (id) => {
      const matched = (eventsRef.current || []).find((e) => e.id === id);
      if (onSelect && matched) {
        onSelect({ type: 'event', item: matched });
        return;
      }
      navigate.push(matched ? getEventPath(matched, eventsRef.current) : `/events/${id}`);
    };
    return () => {
      delete window.__moreNavigateCommunity;
      delete window.__moreNavigateEvent;
    };
  }, [navigate, onSelect]);

  // Listen for Google Maps auth errors cleanly
  useEffect(
    () =>
      onGoogleAuthError(() => {
        setMapError('Google Maps API key authentication failed. Check HTTP referrer restrictions in Google Cloud Console.');
      }),
    []
  );

  // Resolve coordinates accurately for all communities
  const mappedCommunities = useMemo(() => {
    return (communities || [])
      .filter((c) => c.id !== 'more-leaders-network' && c.location_name !== 'Global')
      .map((c) => {
        const coords = resolveEntityCoords(c);
        if (!coords) return null;
        return {
          type: 'community',
          id: `comm_${c.id}`,
          item: c,
          lat: coords.lat,
          lng: coords.lng,
          region: getUkRegionForCoords(coords.lat, coords.lng),
        };
      })
      .filter(Boolean);
  }, [communities]);

  const commById = useMemo(
    () => new Map((communities || []).map((c) => [c.id, c])),
    [communities]
  );

  // Deduplicate recurring events so each weekly series renders ONE crisp pin (showing next date + count)
  const mappedEvents = useMemo(() => {
    const upcoming = (events || []).filter(
      (e) => e.status !== 'cancelled' && e.status !== 'proposed' && isEventUpcoming(e)
    );
    const collapsed = collapseRecurringEvents(upcoming);
    return collapsed
      .map((ev) => {
        const comm = commById.get(ev.communityId || ev.community_id);
        const coords = resolveEntityCoords(ev, comm);
        if (!coords) return null;
        return {
          type: 'event',
          id: `ev_${ev.id}`,
          item: ev,
          community: comm || null,
          lat: coords.lat,
          lng: coords.lng,
          region: getUkRegionForCoords(coords.lat, coords.lng),
        };
      })
      .filter(Boolean);
  }, [events, commById]);

  const availableRegions = useMemo(() => {
    const counts = new Map();
    [...mappedCommunities, ...mappedEvents].forEach((p) => {
      if (p.region && p.region !== 'United Kingdom') {
        counts.set(p.region, (counts.get(p.region) || 0) + 1);
      }
    });
    return UK_NATIONS_AND_REGIONS.filter((r) => counts.has(r.id)).map((r) => ({
      ...r,
      count: counts.get(r.id),
    }));
  }, [mappedCommunities, mappedEvents]);

  const typeFilteredPoints = useMemo(() => {
    const list = [];
    if (filterType === 'all' || filterType === 'communities') list.push(...mappedCommunities);
    if (filterType === 'all' || filterType === 'events') list.push(...mappedEvents);
    return list;
  }, [filterType, mappedCommunities, mappedEvents]);

  const pointsInLiveViewport = useMemo(() => {
    if (!viewportBounds) return typeFilteredPoints;
    return typeFilteredPoints.filter((p) => boundsContains(viewportBounds, p.lat, p.lng));
  }, [typeFilteredPoints, viewportBounds]);

  const visibleListPoints = useMemo(() => {
    const activeBounds = searchedBounds || viewportBounds;
    const base = activeBounds
      ? typeFilteredPoints.filter((p) => boundsContains(activeBounds, p.lat, p.lng))
      : typeFilteredPoints;

    if (areaFilter?.lat != null && areaFilter?.lng != null) {
      return [...base].sort((a, b) => {
        const dA = haversineMiles(areaFilter.lat, areaFilter.lng, a.lat, a.lng) ?? 9999;
        const dB = haversineMiles(areaFilter.lat, areaFilter.lng, b.lat, b.lng) ?? 9999;
        return dA - dB;
      });
    }
    return base;
  }, [typeFilteredPoints, searchedBounds, viewportBounds, areaFilter?.lat, areaFilter?.lng]);

  // Initialize (or cleanly re-initialize on dark/light switch since Google Maps colorScheme is init-only)
  useEffect(() => {
    let cancelled = false;
    setMapError('');
    setMapReady(false);

    // Preserve current camera if switching Light <-> Dark theme
    if (mapInstanceRef.current) {
      try {
        const c = mapInstanceRef.current.getCenter?.();
        const z = mapInstanceRef.current.getZoom?.();
        if (c && z != null) {
          lastCameraRef.current = { lat: c.lat(), lng: c.lng(), zoom: z };
        }
      } catch {}
    }

    loadGoogleMaps()
      .then(async (maps) => {
        if (cancelled || !mapContainerRef.current) return;

        // Import modern libraries (marker for AdvancedMarkerElement, core for ColorScheme)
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

        mapsApiRef.current = maps;
        markerLibRef.current = markerLib;

        const startCenter = lastCameraRef.current
          ? { lat: lastCameraRef.current.lat, lng: lastCameraRef.current.lng }
          : areaFilter?.lat != null && areaFilter?.lng != null
            ? { lat: areaFilter.lat, lng: areaFilter.lng }
            : { lat: DEFAULT_UK_CENTER[0], lng: DEFAULT_UK_CENTER[1] };
        const startZoom = lastCameraRef.current
          ? lastCameraRef.current.zoom
          : areaFilter?.lat != null && areaFilter?.lng != null
            ? getZoomForRadiusMiles(areaFilter.radiusMiles)
            : DEFAULT_UK_ZOOM;

        ignoreIdleUntilRef.current = Date.now() + 1400;

        // Clear container before creating fresh Map (required when toggling colorScheme)
        mapContainerRef.current.innerHTML = '';

        const map = new maps.Map(mapContainerRef.current, {
          center: startCenter,
          zoom: startZoom,
          minZoom: 5,
          maxZoom: 18,
          mapId: GOOGLE_MAPS_MAP_ID,
          colorScheme: isLight ? (ColorScheme?.LIGHT || 'LIGHT') : (ColorScheme?.DARK || 'DARK'),
          internalUsageAttributionIds: ['gmp_git_agentskills_v1'],
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: true,
          gestureHandling: 'greedy',
        });

        infoWindowRef.current = new maps.InfoWindow();
        mapInstanceRef.current = map;

        map.addListener('idle', () => {
          if (cancelled) return;
          const z = map.getZoom();
          if (typeof z === 'number') setMapZoom(z);
          const snap = snapshotGoogleBounds(map.getBounds());
          if (snap) setViewportBounds(snap);
          if (Date.now() >= ignoreIdleUntilRef.current) {
            setShowSearchAreaBtn(true);
          }
        });

        map.addListener('click', () => {
          if (Date.now() - lastMarkerClickAtRef.current < 200) return;
          infoWindowRef.current?.close();
        });

        setMapReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setMapError(err?.message || 'Unable to load Google Maps right now.');
      });

    return () => {
      cancelled = true;
      activeMarkersRef.current.forEach((m) => {
        try { m.map = null; } catch {}
      });
      activeMarkersRef.current = [];
      if (hoverCircleRef.current) {
        try { hoverCircleRef.current.setMap(null); } catch {}
        hoverCircleRef.current = null;
      }
    };
  }, [isLight]);

  // Sync camera cleanly when global AreaFilterBar changes or on initial points load
  useEffect(() => {
    const map = mapInstanceRef.current;
    const maps = mapsApiRef.current;
    if (!mapReady || !map || !maps) return;

    if (areaFilter?.lat != null && areaFilter?.lng != null && areaFilter?.radiusMiles !== 'all') {
      ignoreIdleUntilRef.current = Date.now() + 1100;
      map.panTo({ lat: areaFilter.lat, lng: areaFilter.lng });
      map.setZoom(getZoomForRadiusMiles(areaFilter.radiusMiles));
      setActiveRegionJump('Custom');
      setSearchedBounds(null);
      setShowSearchAreaBtn(false);
      hasInitializedBoundsRef.current = true;
      return;
    }

    if (areaFilter?.region) {
      const reg = UK_NATIONS_AND_REGIONS.find((r) => r.id === areaFilter.region);
      if (reg) {
        ignoreIdleUntilRef.current = Date.now() + 1100;
        const b = new maps.LatLngBounds(
          { lat: reg.bounds[0][0], lng: reg.bounds[0][1] },
          { lat: reg.bounds[1][0], lng: reg.bounds[1][1] }
        );
        map.fitBounds(b, 30);
        setActiveRegionJump(reg.id);
        setSearchedBounds(null);
        setShowSearchAreaBtn(false);
        hasInitializedBoundsRef.current = true;
        return;
      }
    }

    if (!hasInitializedBoundsRef.current && !lastCameraRef.current && typeFilteredPoints.length > 0) {
      hasInitializedBoundsRef.current = true;
      ignoreIdleUntilRef.current = Date.now() + 1200;
      const b = new maps.LatLngBounds();
      typeFilteredPoints.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
      map.fitBounds(b, 48);
    }
  }, [mapReady, areaFilter?.lat, areaFilter?.lng, areaFilter?.radiusMiles, areaFilter?.region, typeFilteredPoints.length]);

  // Render zoom-clustered AdvancedMarkerElement markers
  const renderMarkers = useCallback(() => {
    const map = mapInstanceRef.current;
    const maps = mapsApiRef.current;
    const AdvancedMarkerElement = markerLibRef.current?.AdvancedMarkerElement;
    if (!mapReady || !map || !maps || !AdvancedMarkerElement) return;

    // Clear existing markers & hover circle
    activeMarkersRef.current.forEach((m) => {
      try { m.map = null; } catch {}
    });
    activeMarkersRef.current = [];
    if (hoverCircleRef.current) {
      hoverCircleRef.current.setMap(null);
      hoverCircleRef.current = null;
    }

    const activePoints = searchedBounds
      ? typeFilteredPoints.filter((p) => boundsContains(searchedBounds, p.lat, p.lng))
      : typeFilteredPoints;

    const shouldCluster = mapZoom < 14;
    const clusterPixelRadius = mapZoom <= 7 ? 52 : mapZoom <= 10 ? 44 : 38;
    const clusters = [];

    for (const pt of activePoints) {
      let matched = null;
      const threshold = shouldCluster ? clusterPixelRadius : 10;
      for (const cl of clusters) {
        if (mercatorPixelDistance(cl.lat, cl.lng, pt.lat, pt.lng, mapZoom) <= threshold) {
          matched = cl;
          break;
        }
      }
      if (matched) {
        matched.points.push(pt);
        const n = matched.points.length;
        matched.lat = (matched.lat * (n - 1) + pt.lat) / n;
        matched.lng = (matched.lng * (n - 1) + pt.lng) / n;
      } else {
        clusters.push({ lat: pt.lat, lng: pt.lng, points: [pt] });
      }
    }

    const openInfo = (marker, html) => {
      if (!infoWindowRef.current) return;
      lastMarkerClickAtRef.current = Date.now();
      infoWindowRef.current.setContent(html);
      infoWindowRef.current.open({ anchor: marker, map });
    };

    const buildCommunityPopup = (comm) => {
      const memberCount = comm.memberCount || comm.metrics?.members || comm.members || 1;
      const costBadge = comm.cost || comm.metrics?.cost || 'Free';
      const locText = cleanLocationName(comm.location_name || comm.location) || 'United Kingdom';
      const emoji = comm.name?.toLowerCase().includes('ice')
        ? '🧊'
        : comm.name?.toLowerCase().includes('golden')
          ? '🐶'
          : '📍';
      return `
        <div style="background:#18181B;color:#fff;padding:12px 14px;border-radius:12px;min-width:220px;max-width:265px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
          <div style="display:inline-block;padding:2px 8px;border-radius:99px;background:rgba(235,87,56,0.18);color:#F27257;font-size:0.66rem;font-weight:700;text-transform:uppercase;margin-bottom:6px;">
            Community Group
          </div>
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;">
            <span style="font-size:1.1rem;">${emoji}</span>
            <div style="font-weight:700;font-size:0.92rem;line-height:1.25;">${escapeHtml(comm.name)}</div>
          </div>
          <div style="color:#94a3b8;font-size:0.75rem;margin-bottom:4px;">📍 ${escapeHtml(locText)}</div>
          <div style="color:#cbd5e1;font-size:0.75rem;margin-bottom:10px;">
            👥 ${memberCount} member${memberCount !== 1 ? 's' : ''} · <span style="color:#F27257;font-weight:600;">${escapeHtml(costBadge)}</span>
          </div>
          <button onclick="window.__moreNavigateCommunity('${escapeHtml(comm.id)}')" style="width:100%;background:linear-gradient(135deg,#EB5738,#C93D20);color:#fff;padding:8px 12px;border:none;border-radius:8px;font-size:0.8rem;font-weight:700;cursor:pointer;">
            View Community →
          </button>
        </div>
      `;
    };

    const buildEventPopup = (ev, comm) => {
      const dateLabel = formatShortDate(ev.date, ev.time);
      const timeLabel = ev.time ? ` · ${ev.time}` : '';
      const locText = cleanLocationName(ev.location) || cleanLocationName(comm?.location_name) || 'Local Venue';
      const seriesNote =
        ev._seriesCount > 1
          ? `<div style="color:#d8b4fe;font-size:0.72rem;font-weight:600;margin-bottom:5px;">🔁 ${escapeHtml(ev._cadenceLabel || 'Recurring')} · +${ev._moreDatesCount} more dates</div>`
          : '';
      return `
        <div style="background:#18181B;color:#fff;padding:12px 14px;border-radius:12px;min-width:220px;max-width:265px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
          <div style="display:inline-block;padding:2px 8px;border-radius:99px;background:rgba(168,85,247,0.18);color:#d8b4fe;font-size:0.66rem;font-weight:700;text-transform:uppercase;margin-bottom:6px;">
            Next Upcoming Event
          </div>
          <div style="font-weight:700;font-size:0.92rem;line-height:1.25;margin-bottom:4px;">${escapeHtml(ev.title)}</div>
          ${comm ? `<div style="color:#F27257;font-size:0.74rem;font-weight:600;margin-bottom:4px;">${escapeHtml(comm.name)}</div>` : ''}
          <div style="color:#fbbf24;font-size:0.75rem;font-weight:600;margin-bottom:4px;">🗓️ ${escapeHtml(dateLabel + timeLabel)}</div>
          ${seriesNote}
          <div style="color:#94a3b8;font-size:0.74rem;margin-bottom:10px;">📍 ${escapeHtml(locText)}</div>
          <button onclick="window.__moreNavigateEvent('${escapeHtml(ev.id)}')" style="width:100%;background:linear-gradient(135deg,#9333ea,#7e22ce);color:#fff;padding:8px 12px;border:none;border-radius:8px;font-size:0.8rem;font-weight:700;cursor:pointer;">
            View Event →
          </button>
        </div>
      `;
    };

    const buildMultiPinPopup = (points) => {
      const rows = points
        .slice(0, 12)
        .map((p) => {
          if (p.type === 'community') {
            const locText = cleanLocationName(p.item.location_name || p.item.location) || '';
            return `<button onclick="window.__moreNavigateCommunity('${escapeHtml(p.item.id)}')" style="width:100%;text-align:left;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:8px 10px;color:#fff;cursor:pointer;margin-bottom:6px;display:block;">
              <div style="font-size:0.64rem;color:#F27257;font-weight:700;text-transform:uppercase;">Community Group</div>
              <div style="font-size:0.84rem;font-weight:700;line-height:1.25;">${escapeHtml(p.item.name)}</div>
              ${locText ? `<div style="font-size:0.7rem;color:#94a3b8;margin-top:2px;">📍 ${escapeHtml(locText)}</div>` : ''}
            </button>`;
          }
          return `<button onclick="window.__moreNavigateEvent('${escapeHtml(p.item.id)}')" style="width:100%;text-align:left;background:rgba(168,85,247,0.14);border:1px solid rgba(168,85,247,0.3);border-radius:8px;padding:8px 10px;color:#fff;cursor:pointer;margin-bottom:6px;display:block;">
            <div style="font-size:0.64rem;color:#d8b4fe;font-weight:700;text-transform:uppercase;">Event · ${escapeHtml(formatShortDate(p.item.date, p.item.time))}</div>
            <div style="font-size:0.84rem;font-weight:700;line-height:1.25;">${escapeHtml(p.item.title)}${p.community ? ` (${escapeHtml(p.community.name)})` : ''}</div>
          </button>`;
        })
        .join('');
      const extraCount = points.length > 12 ? `<div style="font-size:0.7rem;color:#94a3b8;text-align:center;margin-top:4px;">+${points.length - 12} more nearby — zoom in to view all</div>` : '';
      return `
        <div style="background:#18181B;color:#fff;padding:12px 13px;border-radius:12px;min-width:235px;max-width:280px;max-height:300px;overflow-y:auto;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
          <div style="font-size:0.74rem;font-weight:700;color:#94a3b8;margin-bottom:8px;">${points.length} ${points.length === 1 ? 'item' : 'groups & events'} here</div>
          ${rows}
          ${extraCount}
        </div>
      `;
    };

    clusters.forEach((cl) => {
      if (cl.points.length > 1) {
        const hasCommunities = cl.points.some((p) => p.type === 'community');
        const hasEvents = cl.points.some((p) => p.type === 'event');
        const el = buildClusterMarkerEl(cl.points.length, hasCommunities, hasEvents);
        const marker = new AdvancedMarkerElement({
          map,
          position: { lat: cl.lat, lng: cl.lng },
          title: `${cl.points.length} groups & events`,
          gmpClickable: true,
        });
        marker.append(el);

        const handleClusterClick = () => {
          lastMarkerClickAtRef.current = Date.now();
          const b = new maps.LatLngBounds();
          cl.points.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
          const ne = b.getNorthEast();
          const sw = b.getSouthWest();
          const spanMiles = haversineMiles(sw.lat(), sw.lng(), ne.lat(), ne.lng()) || 0;

          // Always open the clickable list immediately for small/tight clusters (<= 6 items or within 0.6 mi)
          if (!shouldCluster || cl.points.length <= 6 || spanMiles < 0.6) {
            openInfo(marker, buildMultiPinPopup(cl.points));
            return;
          }

          ignoreIdleUntilRef.current = 0;
          map.fitBounds(b, 64);
          maps.event.addListenerOnce(map, 'idle', () => {
            const z = map.getZoom();
            if (typeof z === 'number' && z > 14) map.setZoom(14);
          });
        };

        marker.addEventListener('gmp-click', handleClusterClick);
        activeMarkersRef.current.push(marker);
        return;
      }

      const pt = cl.points[0];
      if (pt.type === 'community') {
        const comm = pt.item;
        const emoji = comm.name?.toLowerCase().includes('ice')
          ? '🧊'
          : comm.name?.toLowerCase().includes('golden')
            ? '🐶'
            : comm.name?.toLowerCase().includes('walk')
              ? '🚶'
              : comm.name?.toLowerCase().includes('breath')
                ? '🌬️'
                : '👥';
        const el = buildCommunityMarkerEl(emoji);
        const marker = new AdvancedMarkerElement({
          map,
          position: { lat: pt.lat, lng: pt.lng },
          title: comm.name || 'Community',
          gmpClickable: true,
        });
        marker.append(el);

        // Show coverage radius circle ONLY on hover
        el.addEventListener('mouseenter', () => {
          const radiusKm = parseLocationRadius(comm.location_name) || 8;
          if (hoverCircleRef.current) hoverCircleRef.current.setMap(null);
          hoverCircleRef.current = new maps.Circle({
            map,
            center: { lat: pt.lat, lng: pt.lng },
            radius: radiusKm * 1000,
            strokeColor: '#EB5738',
            strokeOpacity: 0.7,
            strokeWeight: 1.5,
            fillColor: '#EB5738',
            fillOpacity: 0.12,
            clickable: false,
          });
        });
        el.addEventListener('mouseleave', () => {
          if (hoverCircleRef.current) {
            hoverCircleRef.current.setMap(null);
            hoverCircleRef.current = null;
          }
        });

        marker.addEventListener('gmp-click', () => openInfo(marker, buildCommunityPopup(comm)));
        activeMarkersRef.current.push(marker);
      } else {
        const ev = pt.item;
        const evEmoji = ev.title?.toLowerCase().includes('dip')
          ? '🧊'
          : ev.title?.toLowerCase().includes('walk')
            ? '🚶'
            : ev.title?.toLowerCase().includes('dog')
              ? '🐶'
              : '📅';
        const el = buildEventMarkerEl(evEmoji, ev._seriesCount || 1);
        const marker = new AdvancedMarkerElement({
          map,
          position: { lat: pt.lat, lng: pt.lng },
          title: ev.title || 'Event',
          gmpClickable: true,
        });
        marker.append(el);

        marker.addEventListener('gmp-click', () => openInfo(marker, buildEventPopup(ev, pt.community)));
        activeMarkersRef.current.push(marker);
      }
    });
  }, [mapReady, typeFilteredPoints, mapZoom, searchedBounds]);

  useEffect(() => {
    renderMarkers();
  }, [renderMarkers]);

  // In-map UK town/postcode search (Google Places + postcodes.io fallback)
  useEffect(() => {
    const q = mapQuery.trim();
    if (q.length < 2) {
      setMapSearchResults([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const center = mapInstanceRef.current?.getCenter?.();
        const centerPair = center ? [center.lat(), center.lng()] : DEFAULT_UK_CENTER;
        const [gpHits, apiRes] = await Promise.all([
          getPlacePredictions(q, centerPair).catch(() => []),
          fetch(`/api/places/search?q=${encodeURIComponent(q)}`)
            .then((r) => (r.ok ? r.json() : { results: [] }))
            .catch(() => ({ results: [] })),
        ]);
        if (cancelled) return;
        const seen = new Set();
        const combined = [];
        for (const item of [...(gpHits || []), ...(apiRes?.results || [])]) {
          const key = (item?.name || item?.address || '').toLowerCase();
          if (!key || seen.has(key)) continue;
          seen.add(key);
          combined.push(item);
        }
        setMapSearchResults(combined.slice(0, 6));
      } catch {}
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [mapQuery]);

  const handleFlyToPlace = async (place) => {
    const map = mapInstanceRef.current;
    if (!map) return;

    let lat = place.lat != null ? Number(place.lat) : null;
    let lng = place.lon != null ? Number(place.lon) : place.lng != null ? Number(place.lng) : null;

    if ((lat == null || lng == null) && place.placeId) {
      const details = await getPlaceDetails(place.placeId, place, map);
      if (details) {
        lat = details.lat;
        lng = details.lng;
      }
    }
    if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) return;

    ignoreIdleUntilRef.current = Date.now() + 1100;
    map.panTo({ lat, lng });
    map.setZoom(10);
    setTimeout(() => {
      if (mapInstanceRef.current) {
        const snap = snapshotGoogleBounds(mapInstanceRef.current.getBounds());
        if (snap) {
          setViewportBounds(snap);
          setSearchedBounds(snap);
        }
      }
    }, 550);
    setMapQuery('');
    setMapSearchResults([]);
    setActiveRegionJump('Custom');
    setShowSearchAreaBtn(false);
  };

  const handleRegionJump = (regionObj) => {
    const map = mapInstanceRef.current;
    const maps = mapsApiRef.current;
    if (!map || !maps) return;
    ignoreIdleUntilRef.current = Date.now() + 1100;

    if (!regionObj) {
      setActiveRegionJump('All UK');
      setSearchedBounds(null);
      setShowSearchAreaBtn(false);
      if (typeFilteredPoints.length > 0) {
        const b = new maps.LatLngBounds();
        typeFilteredPoints.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
        map.fitBounds(b, 48);
      } else {
        map.panTo({ lat: DEFAULT_UK_CENTER[0], lng: DEFAULT_UK_CENTER[1] });
        map.setZoom(DEFAULT_UK_ZOOM);
      }
      return;
    }

    setActiveRegionJump(regionObj.id);
    const b = new maps.LatLngBounds(
      { lat: regionObj.bounds[0][0], lng: regionObj.bounds[0][1] },
      { lat: regionObj.bounds[1][0], lng: regionObj.bounds[1][1] }
    );
    map.fitBounds(b, 26);
    setTimeout(() => {
      if (mapInstanceRef.current) {
        const snap = snapshotGoogleBounds(mapInstanceRef.current.getBounds());
        if (snap) {
          setViewportBounds(snap);
          setSearchedBounds(snap);
        }
      }
    }, 550);
    setShowSearchAreaBtn(false);
  };

  const handleSearchThisArea = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const snap = snapshotGoogleBounds(map.getBounds());
    if (snap) {
      setViewportBounds(snap);
      setSearchedBounds(snap);
    }
    setShowSearchAreaBtn(false);
    setActiveRegionJump('This Area');
  };

  const handleNearMe = async () => {
    setIsLocating(true);
    try {
      await detectDeviceLocation?.({ interactive: true, applyToFilter: true, radiusMiles: 20 });
    } finally {
      setIsLocating(false);
    }
  };

  const visibleCommunitiesCount = visibleListPoints.filter((p) => p.type === 'community').length;
  const visibleEventsCount = visibleListPoints.filter((p) => p.type === 'event').length;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <style>{`
        .gm-style .gm-style-iw-c {
          background: #18181B !important;
          padding: 0 !important;
          border-radius: 14px !important;
          border: 1px solid rgba(255,255,255,0.16) !important;
          box-shadow: 0 14px 36px rgba(0,0,0,0.55) !important;
        }
        .gm-style .gm-style-iw-d {
          overflow: visible !important;
          padding: 0 !important;
        }
        .gm-style .gm-style-iw-tc::after {
          background: #18181B !important;
        }
        .gm-style .gm-ui-hover-effect {
          top: 4px !important;
          right: 4px !important;
          filter: invert(1);
          opacity: 0.8;
        }
      `}</style>

      {/* Top Controls: UK Map Search + Region Quick-Jumps */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 240px', minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                borderRadius: '12px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border-strong)',
              }}
            >
              <Search size={15} color="var(--ink-muted)" />
              <input
                id="map-location-search"
                name="mapLocationSearch"
                type="text"
                aria-label="Fly to UK town or postcode"
                placeholder="Fly to UK town or postcode (e.g. Bath, Brighton, IV36)..."
                value={mapQuery}
                onChange={(e) => setMapQuery(e.target.value)}
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--ink-primary)',
                  fontSize: '1rem',
                  outline: 'none',
                  minWidth: 0,
                }}
              />
              {mapQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setMapQuery('');
                    setMapSearchResults([]);
                  }}
                  aria-label="Clear map search"
                  style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', display: 'flex' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {mapSearchResults.length > 0 && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: 0,
                  right: 0,
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '12px',
                  padding: '6px',
                  zIndex: 50,
                  boxShadow: '0 14px 36px rgba(0,0,0,0.35)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                }}
              >
                {mapSearchResults.map((r, i) => (
                  <button
                    key={r.id || i}
                    type="button"
                    onClick={() => handleFlyToPlace(r)}
                    style={{
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: 'var(--surface-elevated)',
                      border: 'none',
                      color: 'var(--ink-primary)',
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '7px',
                    }}
                  >
                    <MapPin size={13} color="var(--brand-accent)" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.name || r.address} {r.area ? `· ${r.area}` : ''}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleNearMe}
            disabled={isLocating}
            className="interactive-press"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 13px',
              borderRadius: '12px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: isLocating ? 'wait' : 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <Crosshair size={14} color="var(--brand-accent)" />
            <span>{isLocating ? 'Locating...' : 'Near Me'}</span>
          </button>
        </div>

        {/* UK Region Quick-Jump Strip */}
        {availableRegions.length > 0 && (
          <div className="hide-scrollbar" style={{ display: 'flex', gap: '6px', overflowX: 'auto', alignItems: 'center', paddingBottom: '2px' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>
              Zoom to Region:
            </span>
            <button
              type="button"
              onClick={() => handleRegionJump(null)}
              style={{
                padding: '5px 11px',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: activeRegionJump === 'All UK' ? 700 : 600,
                background: activeRegionJump === 'All UK' ? 'var(--ink-primary)' : 'var(--surface-card)',
                color: activeRegionJump === 'All UK' ? 'var(--surface-canvas)' : 'var(--ink-secondary)',
                border: activeRegionJump === 'All UK' ? '1px solid var(--ink-primary)' : '1px solid var(--hairline-border)',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              All UK
            </button>
            {availableRegions.map((reg) => {
              const active = activeRegionJump === reg.id;
              return (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => handleRegionJump(reg)}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '999px',
                    fontSize: '0.75rem',
                    fontWeight: active ? 700 : 600,
                    background: active ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
                    color: active ? 'var(--teal-300)' : 'var(--ink-secondary)',
                    border: active ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {reg.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Google Maps Frame (isolated stacking context so sticky navbar stays on top!) */}
      <div
        style={{
          width: '100%',
          height: 'min(520px, 60dvh)',
          minHeight: '360px',
          position: 'relative',
          isolation: 'isolate',
          zIndex: 0,
          borderRadius: '20px',
          overflow: 'hidden',
          border: '1px solid var(--hairline-border-strong)',
          boxShadow: '0 10px 30px rgba(0,0,0,0.2)',
          backgroundColor: isLight ? '#e8ecef' : '#121212',
        }}
      >
        {/* Top-Left Layer Toggle */}
        <div
          style={{
            position: 'absolute',
            top: '12px',
            left: '12px',
            zIndex: 10,
            display: 'flex',
            gap: '4px',
            background: isLight ? 'rgba(255,255,255,0.94)' : 'rgba(24, 24, 27, 0.92)',
            backdropFilter: 'blur(10px)',
            padding: '4px',
            borderRadius: '12px',
            border: '1px solid var(--hairline-border-strong)',
            boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
          }}
        >
          {[
            { id: 'all', label: `All (${mappedCommunities.length + mappedEvents.length})` },
            { id: 'communities', label: `Groups (${mappedCommunities.length})` },
            { id: 'events', label: `Events (${mappedEvents.length})` },
          ].map((tab) => {
            const active = filterType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className="interactive-press"
                style={{
                  background: active ? 'var(--brand-accent)' : 'transparent',
                  border: 'none',
                  color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                  padding: '5px 10px',
                  borderRadius: '8px',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Floating "Search this area" Pill — positioned clear of Google's bottom attribution bar */}
        {showSearchAreaBtn && mapReady && (
          <div
            style={{
              position: 'absolute',
              bottom: '34px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 10,
            }}
          >
            <button
              type="button"
              onClick={handleSearchThisArea}
              className="interactive-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '10px 18px',
                borderRadius: '999px',
                background: '#EB5738',
                color: '#FFFFFF',
                border: '2px solid rgba(255,255,255,0.92)',
                fontSize: '0.82rem',
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: '0 10px 28px rgba(0,0,0,0.4)',
                whiteSpace: 'nowrap',
              }}
            >
              <Search size={14} weight="bold" />
              <span>Search this area ({pointsInLiveViewport.length})</span>
            </button>
          </div>
        )}

        {/* Active Viewport Lock Pill */}
        {searchedBounds && !showSearchAreaBtn && mapReady && (
          <div
            style={{
              position: 'absolute',
              bottom: '34px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 10,
            }}
          >
            <button
              type="button"
              onClick={() => handleRegionJump(null)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '999px',
                background: 'rgba(24, 24, 27, 0.92)',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.2)',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
              }}
            >
              <X size={13} /> Clear map area filter
            </button>
          </div>
        )}

        {!mapReady && !mapError && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              color: 'var(--ink-secondary)',
              fontSize: '0.86rem',
              zIndex: 5,
            }}
          >
            <Loader2 size={18} className="spin" color="var(--brand-accent)" />
            <span>Loading Google Maps...</span>
          </div>
        )}

        {mapError && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '24px',
              textAlign: 'center',
              color: 'var(--ink-secondary)',
              fontSize: '0.85rem',
              zIndex: 5,
              gap: '8px',
            }}
          >
            <MapPin size={26} color="var(--brand-accent)" />
            <div style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>Google Maps couldn&apos;t load</div>
            <div style={{ maxWidth: '380px', lineHeight: 1.45 }}>{mapError}</div>
          </div>
        )}

        <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
      </div>

      {/* Synced Viewport Results Strip — updates as you zoom/search regions */}
      <div
        style={{
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border-strong)',
          borderRadius: '18px',
          padding: '14px 16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            marginBottom: visibleListPoints.length > 0 ? '12px' : '4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
            <Compass size={16} color="var(--brand-accent)" />
            <span>
              In this map area: {visibleCommunitiesCount} {visibleCommunitiesCount === 1 ? 'group' : 'groups'}
              {filterType !== 'communities' ? ` · ${visibleEventsCount} upcoming event series` : ''}
            </span>
          </div>
          <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
            Pan or zoom Google Maps, then tap “Search this area”
          </span>
        </div>

        {visibleListPoints.length === 0 ? (
          <div style={{ padding: '14px 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
              No groups or events in this exact view yet — zoom out or start the first club here!
            </span>
            <button
              type="button"
              onClick={() => navigate.push('/create-community')}
              className="btn btn-primary interactive-press"
              style={{ padding: '7px 14px', borderRadius: '999px', fontSize: '0.78rem', fontWeight: 700, color: '#fff' }}
            >
              Start a Community Here →
            </button>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: '10px',
              maxHeight: '300px',
              overflowY: 'auto',
              paddingRight: '2px',
            }}
          >
            {visibleListPoints.slice(0, 24).map((pt) => {
              const dist =
                areaFilter?.lat != null && areaFilter?.lng != null
                  ? haversineMiles(areaFilter.lat, areaFilter.lng, pt.lat, pt.lng)
                  : null;
              if (pt.type === 'community') {
                const c = pt.item;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => navigate.push(getCommunityPath(c, communities))}
                    className="interactive-press"
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '0.67rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--brand-accent)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Users size={11} /> Group
                      </span>
                      {dist != null && (
                        <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--ink-muted)' }}>
                          {formatDistanceMiles(dist)}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.25 }}>
                      {c.name}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {cleanLocationName(c.location_name || c.location) || pt.region}
                      </span>
                      <ArrowRight size={12} style={{ flexShrink: 0 }} />
                    </div>
                  </button>
                );
              }

              const ev = pt.item;
              return (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => navigate.push(getEventPath(ev, events))}
                  className="interactive-press"
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '0.67rem', fontWeight: 700, textTransform: 'uppercase', color: '#c084fc', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Calendar size={11} /> {formatShortDate(ev.date, ev.time)}
                      {ev._seriesCount > 1 ? ` · ${ev._cadenceLabel || 'Weekly'}` : ''}
                    </span>
                    {dist != null && (
                      <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--ink-muted)' }}>
                        {formatDistanceMiles(dist)}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.25 }}>
                    {ev.title}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {pt.community?.name || cleanLocationName(ev.location)}
                    </span>
                    <ArrowRight size={12} style={{ flexShrink: 0 }} />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
