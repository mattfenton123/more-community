"use client";
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { NavigationArrow as Navigation, Broadcast as Radio, Clock, CheckCircle as CheckCircle2, MapPin, Square, ArrowSquareOut as ExternalLink } from '@phosphor-icons/react';
import 'leaflet/dist/leaflet.css';
import { supabase } from '../lib/supabaseClient';
import { parseLocationCoords, findKnownLocation, geocodeLocation, cleanLocationName } from '../lib/location';
import { haversineDistanceMeters, isWithinProximityCheckInWindow } from '../lib/inPersonGraph';
import { isEventToday } from '../lib/calendar';
import { resolveUserAvatar } from '../lib/avatar';
import { useToast } from './Toast';

const ARRIVED_RADIUS_METERS = 150;
const AUTO_STOP_MS = 30 * 60 * 1000; // Auto-stop after 30 minutes

function estimateEtaMins(distanceMeters) {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= ARRIVED_RADIUS_METERS) return 0;
  // Realistic tiered speeds: walking (<1km: ~4.8 km/h), local roads (1-5km: ~33 km/h), A-roads (>5km: ~51 km/h)
  const speedMetersPerMin =
    distanceMeters < 1000 ? 80 : distanceMeters < 5000 ? 550 : 850;
  return Math.max(1, Math.round(distanceMeters / speedMetersPerMin));
}

function formatEtaLabel(etaMins) {
  if (etaMins === 0) return 'Here!';
  if (!Number.isFinite(etaMins) || etaMins === null) return '';
  if (etaMins >= 60) {
    const hrs = Math.floor(etaMins / 60);
    const rem = etaMins % 60;
    return rem > 0 ? `~${hrs}h ${rem}m` : `~${hrs}h`;
  }
  return `~${etaMins} min`;
}

function formatDistanceLabel(distanceMeters) {
  if (!Number.isFinite(distanceMeters)) return '';
  if (distanceMeters <= ARRIVED_RADIUS_METERS) return 'At the pin';
  if (distanceMeters < 1000) return `${Math.round(distanceMeters / 10) * 10}m`;
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

async function fetchRoadRoute(fromLat, fromLng, toLat, toLng, isWalking = false) {
  try {
    const profile = isWalking ? 'foot' : 'driving';
    const url = `https://router.project-osrm.org/route/v1/${profile}/${fromLng},${fromLat};${toLng},${toLat}?overview=simplified&geometries=geojson`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) return null;
    return {
      coords: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      durationMins: Math.max(1, Math.round((route.duration || 0) / 60)),
      distanceMeters: Math.round(route.distance || 0),
    };
  } catch {
    return null;
  }
}

export default function LiveArrivalRadar({
  event,
  user,
  isGoing = false,
  isLeader = false,
  isCheckedIn = false,
  alwaysActive = false,
  eventComments = [],
  onPeersChange,
  onLeaderHoldMessage,
  onQuickCheckIn,
}) {
  const { toast } = useToast();
  const [isSharing, setIsSharing] = useState(false);
  const [livePeers, setLivePeers] = useState({}); // { [userId]: { userId, name, avatar, lat, lng, distanceMeters, etaMins, updatedAt } }
  const [holdingBanner, setHoldingBanner] = useState(null);
  const [isHoldingSending, setIsHoldingSending] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const channelRef = useRef(null);
  const watchIdRef = useRef(null);
  const autoStopRef = useRef(null);
  const mapContainerRef = useRef(null);
  const leafletMapRef = useRef(null);
  const markersRef = useRef({});
  const linesRef = useRef({});
  const routeCacheRef = useRef({}); // { [userId]: { lat, lng, at, coords, durationMins, distanceMeters } }

  // Resolve meeting point coordinates (direct coords -> known venue -> geocode fallback)
  const syncTargetCoords = useMemo(() => {
    if (!event) return null;
    const parsed =
      parseLocationCoords(event.location) ||
      (event.lat && event.lng ? { lat: Number(event.lat), lng: Number(event.lng) } : null);
    if (parsed) return parsed;
    const known = findKnownLocation(event.location) || (event.title ? findKnownLocation(event.title) : null);
    return known ? { lat: known.lat, lng: known.lng } : null;
  }, [event]);

  const [geocodedCoords, setGeocodedCoords] = useState(null);
  useEffect(() => {
    setGeocodedCoords(null);
    if (syncTargetCoords || !event?.location) return;
    const controller = new AbortController();
    geocodeLocation(event.location, { signal: controller.signal })
      .then((res) => {
        if (res && Number.isFinite(res.lat) && Number.isFinite(res.lng)) {
          setGeocodedCoords({ lat: res.lat, lng: res.lng });
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [syncTargetCoords, event?.location]);

  const targetCoords = syncTargetCoords || geocodedCoords;

  const isActiveWindow = Boolean(
    event?.id &&
      (isGoing || isLeader) &&
      (alwaysActive || isEventToday(event) || isWithinProximityCheckInWindow(event, false))
  );

  useEffect(() => {
    if (typeof onPeersChange === 'function') {
      onPeersChange(livePeers);
    }
  }, [livePeers, onPeersChange]);

  // Hydrate persistent leader status banner ("Delay start" / "The event has started") from Event Q&A
  useEffect(() => {
    if (holdingBanner || !Array.isArray(eventComments) || eventComments.length === 0) return;
    const fourHoursAgo = Date.now() - 4 * 60 * 60 * 1000;
    const sorted = [...eventComments].sort(
      (a, b) => new Date(b.created_at || b.createdAt || 0).getTime() - new Date(a.created_at || a.createdAt || 0).getTime()
    );
    const match = sorted.find((c) => {
      const text = String(c.content || c.text || '').trim();
      const ts = new Date(c.created_at || c.createdAt || 0).getTime();
      if (ts && ts < fourHoursAgo) return false;
      return (
        text.startsWith('⏳ Start delayed') ||
        text.startsWith('⏳ Holding') ||
        text.startsWith('🚀 The event has started') ||
        text.startsWith('🚀 We’ve kicked off')
      );
    });
    if (match) {
      const msg = String(match.content || match.text || '').trim();
      const isStarted = msg.startsWith('🚀');
      setHoldingBanner({
        message: msg,
        untilMs: null,
        started: isStarted,
        at: new Date(match.created_at || match.createdAt || Date.now()).getTime(),
      });
    }
  }, [eventComments, holdingBanner]);

  // Subscribe to ephemeral Supabase Realtime Broadcast channel (zero DB writes)
  useEffect(() => {
    if (!isActiveWindow || !event?.id) return;
    const ch = supabase.channel(`event-radar:${event.id}`, {
      config: { broadcast: { self: true } },
    });

    ch.on('broadcast', { event: 'arrival_ping' }, ({ payload }) => {
      if (!payload?.userId) return;
      if (payload.stopped) {
        setLivePeers((prev) => {
          const next = { ...prev };
          delete next[payload.userId];
          return next;
        });
        return;
      }
      setLivePeers((prev) => ({
        ...prev,
        [payload.userId]: { ...payload, updatedAt: Date.now() },
      }));
    });

    ch.on('broadcast', { event: 'leader_hold' }, ({ payload }) => {
      if (payload?.message) {
        setHoldingBanner({
          message: payload.message,
          untilMs: payload.untilMs || null,
          at: Date.now(),
        });
      }
    });

    ch.subscribe();
    channelRef.current = ch;

    // Keep last-seen ETA for up to 10 minutes (handles locked phone screens while driving)
    const pruneInterval = setInterval(() => {
      const cutoff = Date.now() - 10 * 60 * 1000;
      setNowTick(Date.now());
      setLivePeers((prev) => {
        let changed = false;
        const next = {};
        Object.entries(prev).forEach(([uid, peer]) => {
          if (peer.updatedAt >= cutoff) next[uid] = peer;
          else changed = true;
        });
        return changed ? next : prev;
      });
    }, 30000);

    return () => {
      clearInterval(pruneInterval);
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (autoStopRef.current) clearTimeout(autoStopRef.current);
      supabase.removeChannel(ch);
      channelRef.current = null;
    };
  }, [isActiveWindow, event?.id]);

  // Auto-stop sharing once checked in
  useEffect(() => {
    if (isCheckedIn && isSharing) {
      stopSharing();
    }
  }, [isCheckedIn]);

  const sharingStorageKey = event?.id ? `more_live_arrival_${event.id}` : null;

  const stopSharing = () => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (autoStopRef.current) {
      clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    if (sharingStorageKey && typeof window !== 'undefined') {
      try {
        localStorage.removeItem(sharingStorageKey);
      } catch {}
    }
    if (user?.id) {
      setLivePeers((prev) => {
        const next = { ...prev };
        delete next[user.id];
        return next;
      });
    }
    if (channelRef.current && user?.id) {
      channelRef.current.send({
        type: 'broadcast',
        event: 'arrival_ping',
        payload: { userId: user.id, stopped: true },
      });
    }
    setIsSharing(false);
  };

  const startSharing = (remainingMs = AUTO_STOP_MS) => {
    if (!user?.id) {
      toast.info('Sign in required', 'Sign in to share your live arrival.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('GPS unavailable', 'Location sharing is not supported on this device.');
      return;
    }
    if (watchIdRef.current !== null) return;

    const durationMs = Math.max(30 * 1000, Number(remainingMs) || AUTO_STOP_MS);
    if (sharingStorageKey && typeof window !== 'undefined') {
      try {
        localStorage.setItem(
          sharingStorageKey,
          JSON.stringify({ expiresAt: Date.now() + durationMs })
        );
      } catch {}
    }

    setIsSharing(true);
    let lastBroadcastMs = 0;
    let hasGoodFix = false;

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastBroadcastMs < 4000) return;

        const { latitude, longitude, accuracy } = pos.coords;
        // Ignore very coarse cell-tower jumps once we have a solid GPS lock
        if (hasGoodFix && Number.isFinite(accuracy) && accuracy > 1500) return;
        if (Number.isFinite(accuracy) && accuracy <= 250) hasGoodFix = true;

        lastBroadcastMs = now;
        const straightDist = targetCoords
          ? haversineDistanceMeters(latitude, longitude, targetCoords.lat, targetCoords.lng)
          : null;

        let finalDist = straightDist;
        let finalEta = straightDist !== null ? estimateEtaMins(straightDist) : null;

        // Fetch real road-following ETA & distance (throttled: every 25s or >150m moved)
        if (targetCoords && straightDist !== null && straightDist > ARRIVED_RADIUS_METERS) {
          const cached = routeCacheRef.current[user.id];
          const movedSinceCache = cached
            ? haversineDistanceMeters(latitude, longitude, cached.lat, cached.lng)
            : Infinity;
          if (!cached || now - cached.at > 25000 || movedSinceCache > 150) {
            fetchRoadRoute(latitude, longitude, targetCoords.lat, targetCoords.lng, straightDist < 1000)
              .then((road) => {
                if (!road) return;
                routeCacheRef.current[user.id] = {
                  lat: latitude,
                  lng: longitude,
                  at: Date.now(),
                  ...road,
                };
                const updatedPayload = {
                  userId: user.id,
                  name: (user.name || 'Member').split(' ')[0],
                  avatar: resolveUserAvatar(user),
                  lat: latitude,
                  lng: longitude,
                  distanceMeters: road.distanceMeters,
                  etaMins: road.durationMins,
                };
                setLivePeers((prev) => ({
                  ...prev,
                  [user.id]: { ...updatedPayload, updatedAt: Date.now() },
                }));
                channelRef.current?.send({
                  type: 'broadcast',
                  event: 'arrival_ping',
                  payload: updatedPayload,
                });
              })
              .catch(() => {});
          } else if (cached.durationMins) {
            finalDist = cached.distanceMeters;
            finalEta = cached.durationMins;
          }
        }

        const peerPayload = {
          userId: user.id,
          name: (user.name || 'Member').split(' ')[0],
          avatar: resolveUserAvatar(user),
          lat: latitude,
          lng: longitude,
          distanceMeters: finalDist,
          etaMins: finalEta,
        };

        // Update local state immediately so your own dot appears right away
        setLivePeers((prev) => ({
          ...prev,
          [user.id]: { ...peerPayload, updatedAt: Date.now() },
        }));

        channelRef.current?.send({
          type: 'broadcast',
          event: 'arrival_ping',
          payload: peerPayload,
        });
      },
      (err) => {
        toast.error(
          'Location permission needed',
          err?.code === 1
            ? 'Allow location access to share your live arrival on the map.'
            : 'Could not read GPS signal.'
        );
        stopSharing();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    autoStopRef.current = setTimeout(() => {
      stopSharing();
      toast.info('Live arrival ended', 'Location sharing automatically stopped after 30 minutes.');
    }, durationMs);
  };

  // Auto-resume live arrival sharing after page refresh if still within its 30-min opt-in window
  useEffect(() => {
    if (!isActiveWindow || !user?.id || isCheckedIn || isSharing || !sharingStorageKey) return;
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(sharingStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const remaining = (parsed?.expiresAt || 0) - Date.now();
      if (remaining > 10000) {
        startSharing(remaining);
      } else {
        localStorage.removeItem(sharingStorageKey);
      }
    } catch {}
  }, [isActiveWindow, user?.id, isCheckedIn, sharingStorageKey]);

  // Live 30s ticker for holding countdown banner
  useEffect(() => {
    if (!holdingBanner?.untilMs) return;
    const t = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(t);
  }, [holdingBanner?.untilMs]);

  const handleLeaderHold = async (mins = 5) => {
    if (isHoldingSending) return;
    setIsHoldingSending(true);
    const untilMs = Date.now() + mins * 60 * 1000;
    const untilStr = new Date(untilMs).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const msg = `⏳ Start delayed by ${mins} mins (until ${untilStr}) for everyone on their way — take your time!`;
    try {
      channelRef.current?.send({
        type: 'broadcast',
        event: 'leader_hold',
        payload: { message: msg, untilMs },
      });
      setHoldingBanner({ message: msg, untilMs, at: Date.now() });
      setNowTick(Date.now());
      if (typeof onLeaderHoldMessage === 'function') {
        await onLeaderHoldMessage(msg);
      }
      toast.success(`Start delayed by ${mins} mins!`, `Everyone on the Arrival Radar & Event Q&A knows you’re starting at ${untilStr}.`);
    } catch {} finally {
      setIsHoldingSending(false);
    }
  };

  const handleLeaderStarted = async () => {
    if (isHoldingSending) return;
    setIsHoldingSending(true);
    const msg = `🚀 The event has started! Still welcome to join us — check in when you arrive.`;
    try {
      channelRef.current?.send({
        type: 'broadcast',
        event: 'leader_hold',
        payload: { message: msg, untilMs: null, started: true },
      });
      setHoldingBanner({ message: msg, untilMs: null, started: true, at: Date.now() });
      if (typeof onLeaderHoldMessage === 'function') {
        await onLeaderHoldMessage(msg);
      }
      toast.success('Marked as “The event has started” 🚀', 'Latecomers on the radar & Event Q&A now see the event has started.');
    } catch {} finally {
      setIsHoldingSending(false);
    }
  };

  const peerList = useMemo(
    () =>
      Object.values(livePeers).sort(
        (a, b) => (a.distanceMeters ?? 99999) - (b.distanceMeters ?? 99999)
      ),
    [livePeers]
  );

  const visibleMapPeers = useMemo(
    () => peerList.filter((p) => typeof p.lat === 'number' && typeof p.lng === 'number'),
    [peerList]
  );

  const showLiveMap = Boolean(targetCoords && (isSharing || visibleMapPeers.length > 0));

  // Render / update Leaflet converging dots map when active
  useEffect(() => {
    if (!showLiveMap || !targetCoords || !mapContainerRef.current) return;
    let cancelled = false;

    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !mapContainerRef.current) return;

      if (!leafletMapRef.current) {
        const map = L.map(mapContainerRef.current, {
          center: [targetCoords.lat, targetCoords.lng],
          zoom: 15,
          zoomControl: false,
          attributionControl: false,
        });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 18,
        }).addTo(map);

        const pinIcon = L.divIcon({
          className: '',
          html: `<div style="width:18px;height:18px;border-radius:50%;background:#EB5738;border:3px solid #FFFFFF;box-shadow:0 0 0 8px rgba(235,87,56,0.28);"></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });
        L.marker([targetCoords.lat, targetCoords.lng], { icon: pinIcon }).addTo(map);
        leafletMapRef.current = map;

        // Force Leaflet to measure container dimensions cleanly so no black band appears
        requestAnimationFrame(() => map.invalidateSize());
        setTimeout(() => map.invalidateSize(), 250);
      }

      const map = leafletMapRef.current;
      const activeIds = new Set();
      const boundsPoints = [[targetCoords.lat, targetCoords.lng]];

      visibleMapPeers.forEach((peer) => {
        activeIds.add(peer.userId);
        boundsPoints.push([peer.lat, peer.lng]);
        const label = peer.etaMins === 0 ? 'Here!' : formatEtaLabel(peer.etaMins);
        const html = `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
          <img src="${peer.avatar || '/logo.png'}" style="width:30px;height:30px;border-radius:50%;object-fit:cover;border:2.5px solid #10B981;box-shadow:0 3px 10px rgba(0,0,0,0.35);background:#1B1B1B;" />
          <span style="margin-top:2px;padding:1px 6px;border-radius:99px;background:rgba(18,18,18,0.88);color:#FFFFFF;font-size:10px;font-weight:800;white-space:nowrap;">${peer.name} · ${label}</span>
        </div>`;
        const icon = L.divIcon({ className: '', html, iconSize: [0, 0] });

        if (markersRef.current[peer.userId]) {
          markersRef.current[peer.userId].setLatLng([peer.lat, peer.lng]).setIcon(icon);
        } else {
          markersRef.current[peer.userId] = L.marker([peer.lat, peer.lng], { icon }).addTo(map);
        }

        // Draw real road-following route (with dashed fallback while route loads)
        const cachedRoute = routeCacheRef.current[peer.userId];
        const hasFreshRoute =
          cachedRoute?.coords?.length > 1 &&
          haversineDistanceMeters(peer.lat, peer.lng, cachedRoute.lat, cachedRoute.lng) < 400;
        const latlngs = hasFreshRoute
          ? cachedRoute.coords
          : [
              [peer.lat, peer.lng],
              [targetCoords.lat, targetCoords.lng],
            ];
        const lineOpts = hasFreshRoute
          ? { color: '#10B981', weight: 3.5, opacity: 0.85, dashArray: null }
          : { color: '#10B981', weight: 2.5, opacity: 0.55, dashArray: '6, 6' };

        if (linesRef.current[peer.userId]) {
          linesRef.current[peer.userId].setLatLngs(latlngs).setStyle(lineOpts);
        } else {
          linesRef.current[peer.userId] = L.polyline(latlngs, lineOpts).addTo(map);
        }

        // For other arriving peers without a cached road route yet, fetch once in background
        if (!hasFreshRoute && peer.userId !== user?.id && (peer.distanceMeters || 0) > ARRIVED_RADIUS_METERS) {
          const lastTry = cachedRoute?.at || 0;
          if (Date.now() - lastTry > 25000) {
            routeCacheRef.current[peer.userId] = { lat: peer.lat, lng: peer.lng, at: Date.now(), coords: null };
            fetchRoadRoute(peer.lat, peer.lng, targetCoords.lat, targetCoords.lng, (peer.distanceMeters || 0) < 1000)
              .then((road) => {
                if (road && !cancelled && linesRef.current[peer.userId]) {
                  routeCacheRef.current[peer.userId] = { lat: peer.lat, lng: peer.lng, at: Date.now(), ...road };
                  linesRef.current[peer.userId]
                    .setLatLngs(road.coords)
                    .setStyle({ color: '#10B981', weight: 3.5, opacity: 0.85, dashArray: null });
                }
              })
              .catch(() => {});
          }
        }
      });

      Object.keys(markersRef.current).forEach((uid) => {
        if (!activeIds.has(uid)) {
          markersRef.current[uid].remove();
          delete markersRef.current[uid];
        }
      });
      Object.keys(linesRef.current).forEach((uid) => {
        if (!activeIds.has(uid)) {
          linesRef.current[uid].remove();
          delete linesRef.current[uid];
        }
      });

      if (boundsPoints.length > 1) {
        map.invalidateSize();
        map.fitBounds(boundsPoints, { padding: [44, 44], maxZoom: 16 });
      } else {
        map.invalidateSize();
        map.setView([targetCoords.lat, targetCoords.lng], 15);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [showLiveMap, targetCoords, visibleMapPeers]);

  // Cleanup Leaflet map on unmount or hide
  useEffect(() => {
    if (!showLiveMap && leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
      markersRef.current = {};
      linesRef.current = {};
    }
  }, [showLiveMap]);

  if (!isActiveWindow) return null;

  const myPeer = user?.id ? livePeers[user.id] : null;
  const myArrived = Boolean(myPeer && myPeer.distanceMeters !== null && myPeer.distanceMeters <= ARRIVED_RADIUS_METERS);

  const googleMapsDirUrl = targetCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${targetCoords.lat},${targetCoords.lng}&travelmode=driving`
    : event?.location
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(cleanLocationName(event.location) + ', UK')}&travelmode=driving`
      : null;

  const handleNavigateAndShare = () => {
    startSharing();
    if (googleMapsDirUrl && typeof window !== 'undefined') {
      window.open(googleMapsDirUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      style={{
        marginTop: '12px',
        padding: '14px 15px',
        borderRadius: '16px',
        background: 'var(--surface-card)',
        border: isSharing || peerList.length > 0
          ? '1.5px solid rgba(16, 185, 129, 0.42)'
          : '1px solid var(--hairline-border)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.14)',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Radio size={16} />
          </div>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
              Live Arrival Radar {peerList.length > 0 ? `· ${peerList.length} on the way` : ''}
            </div>
            <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
              Opt-in live journey · auto-stops on check-in or after 30m · never stored
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          {!isCheckedIn && (
            isSharing ? (
              <>
                <button
                  type="button"
                  onClick={stopSharing}
                  className="interactive-press"
                  style={{
                    padding: '7px 12px',
                    borderRadius: '999px',
                    background: 'rgba(220, 38, 38, 0.14)',
                    border: '1px solid rgba(220, 38, 38, 0.35)',
                    color: '#ef4444',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <Square size={11} color="#ef4444" weight="fill" /> Stop Sharing
                </button>
                {googleMapsDirUrl && (
                  <a
                    href={googleMapsDirUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="interactive-press"
                    style={{
                      padding: '7px 12px',
                      borderRadius: '999px',
                      background: 'rgba(56, 189, 248, 0.14)',
                      border: '1px solid rgba(56, 189, 248, 0.38)',
                      color: '#38bdf8',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <ExternalLink size={12} /> Google Maps
                  </a>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => startSharing()}
                  className="interactive-press"
                  style={{
                    padding: '7px 12px',
                    borderRadius: '999px',
                    background: 'rgba(16, 185, 129, 0.16)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    color: '#10b981',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <Navigation size={13} /> Share Live Arrival
                </button>
                {googleMapsDirUrl && (
                  <button
                    type="button"
                    onClick={handleNavigateAndShare}
                    className="interactive-press"
                    title="Starts Share Live Arrival and opens Google Maps turn-by-turn directions"
                    style={{
                      padding: '7px 12px',
                      borderRadius: '999px',
                      background: 'rgba(56, 189, 248, 0.14)',
                      border: '1px solid rgba(56, 189, 248, 0.38)',
                      color: '#38bdf8',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <ExternalLink size={12} /> Navigate &amp; Share
                  </button>
                )}
              </>
            )
          )}

          {isLeader && (
            <>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '3px 6px 3px 9px',
                  borderRadius: '999px',
                  background: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.34)',
                }}
              >
                <Clock size={12} color="#f59e0b" />
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#f59e0b', marginRight: '2px' }}>
                  Delay start:
                </span>
                {[5, 10, 15].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    disabled={isHoldingSending}
                    onClick={() => handleLeaderHold(mins)}
                    className="interactive-press"
                    style={{
                      padding: '4px 8px',
                      borderRadius: '999px',
                      background: 'rgba(245, 158, 11, 0.2)',
                      border: 'none',
                      color: '#f59e0b',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      cursor: isHoldingSending ? 'wait' : 'pointer',
                    }}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={isHoldingSending}
                onClick={handleLeaderStarted}
                className="interactive-press"
                title="Let everyone know the event has started (still welcome to join)"
                style={{
                  padding: '6px 10px',
                  borderRadius: '999px',
                  background: 'rgba(16, 185, 129, 0.14)',
                  border: '1px solid rgba(16, 185, 129, 0.36)',
                  color: '#10b981',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: isHoldingSending ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                🚀 The event has started
              </button>
            </>
          )}
        </div>
      </div>

      {holdingBanner && (() => {
        const isStartedMsg = Boolean(holdingBanner.started || String(holdingBanner.message || '').startsWith('🚀'));
        const minsLeft = holdingBanner.untilMs
          ? Math.max(0, Math.ceil((holdingBanner.untilMs - nowTick) / 60000))
          : null;
        return (
          <div
            style={{
              padding: '9px 12px',
              borderRadius: '10px',
              background: isStartedMsg ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
              border: isStartedMsg ? '1px solid rgba(16, 185, 129, 0.36)' : '1px solid rgba(245, 158, 11, 0.35)',
              fontSize: '0.78rem',
              fontWeight: 700,
              color: isStartedMsg ? '#10b981' : '#f59e0b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <span>{holdingBanner.message}</span>
            {minsLeft !== null && minsLeft > 0 && (
              <span style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.2)' }}>
                {minsLeft}m left
              </span>
            )}
          </div>
        );
      })()}

      {myArrived && !isCheckedIn && typeof onQuickCheckIn === 'function' && (
        <button
          type="button"
          onClick={() => onQuickCheckIn('Checked in automatically via Live Arrival Radar!')}
          className="btn btn-primary interactive-press"
          style={{
            width: '100%',
            padding: '10px 14px',
            borderRadius: '12px',
            fontSize: '0.84rem',
            fontWeight: 800,
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}
        >
          <CheckCircle2 size={16} /> You’ve arrived at the pin — Tap to Check In!
        </button>
      )}

      {/* Live Converging Dots Map */}
      {showLiveMap && (
        <div
          ref={mapContainerRef}
          style={{
            width: '100%',
            height: '200px',
            borderRadius: '12px',
            overflow: 'hidden',
            background: '#e5e7eb',
            position: 'relative',
            border: '1px solid var(--hairline-border-strong)',
          }}
        />
      )}

      {/* Arriving Now Pills */}
      {peerList.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
          {peerList.map((peer) => {
            const distText = formatDistanceLabel(peer.distanceMeters);
            const etaText = formatEtaLabel(peer.etaMins);
            const ageMins = peer.updatedAt ? Math.floor((nowTick - peer.updatedAt) / 60000) : 0;
            const isStale = ageMins >= 2;
            return (
              <div
                key={peer.userId}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 10px 4px 5px',
                  borderRadius: '999px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  color: 'var(--ink-primary)',
                  opacity: isStale ? 0.78 : 1,
                }}
              >
                <img
                  src={peer.avatar || '/logo.png'}
                  alt=""
                  style={{ width: '20px', height: '20px', borderRadius: '50%', objectFit: 'cover' }}
                />
                <span>{peer.name}</span>
                <span style={{ color: peer.etaMins === 0 ? '#10b981' : 'var(--brand-accent)', fontWeight: 800 }}>
                  {peer.etaMins === 0
                    ? '✓ Here'
                    : etaText && distText
                      ? `${etaText} (${distText})`
                      : etaText || distText || 'On the way'}
                </span>
                {isStale && (
                  <span style={{ fontSize: '0.66rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                    · {ageMins}m ago
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
