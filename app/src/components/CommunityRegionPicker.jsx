"use client";
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Circle, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, MagnifyingGlass as Search, NavigationArrow as Navigation, Check, CircleNotch as Loader2, Crosshair, Compass } from '@phosphor-icons/react';
import {
  DEFAULT_TW_CENTER,
  cleanLocationName,
  parseLocationCoords,
  parseLocationRadius,
  encodeLocationWithCoords,
  findKnownLocation,
  searchKnownLocations,
  normalizeCoords,
  geocodeLocation
} from '../lib/location';
import { loadGoogleMaps, getPlacePredictions, getPlaceDetails, onGoogleAuthError, hasGoogleAuthError, createDraggablePinMarker, GOOGLE_MAPS_MAP_ID } from '../lib/googleMaps';

const REGIONAL_HUB_PRESETS = [
  { name: 'London', query: 'London, UK', lat: 51.5074, lng: -0.1278, defaultRadius: 8 },
  { name: 'Bath', query: 'Bath, Somerset', lat: 51.3758, lng: -2.3599, defaultRadius: 10 },
  { name: 'Bristol', query: 'Bristol, UK', lat: 51.4545, lng: -2.5879, defaultRadius: 10 },
  { name: 'Brighton & Hove', query: 'Brighton, East Sussex', lat: 50.8225, lng: -0.1372, defaultRadius: 10 },
  { name: 'Tunbridge Wells', query: 'Tunbridge Wells, Kent', lat: 51.1322, lng: 0.2637, defaultRadius: 8 },
  { name: 'Oxford', query: 'Oxford, Oxfordshire', lat: 51.7520, lng: -1.2577, defaultRadius: 10 },
  { name: 'Manchester', query: 'Manchester, UK', lat: 53.4808, lng: -2.2426, defaultRadius: 10 },
  { name: 'Edinburgh', query: 'Edinburgh, Scotland', lat: 55.9533, lng: -3.1883, defaultRadius: 10 },
];

const RADIUS_OPTIONS = [
  { km: 2, label: '2 km', desc: 'Walking / Neighbourhood' },
  { km: 5, label: '5 km', desc: 'Town & Surrounds (Recommended)' },
  { km: 10, label: '10 km', desc: 'District & Nearby Towns' },
  { km: 20, label: '20 km', desc: 'Wide Local Catchment (~12 mi)' }
];

function createRegionCenterIcon() {
  return L.divIcon({
    html: `<div style="
      width: 44px; height: 44px; border-radius: 14px;
      background: #1B1B1B; border: 2.5px solid #EB5738;
      box-shadow: 0 4px 20px rgba(0,0,0,0.6), 0 0 16px rgba(235, 87, 56,0.5);
      display: flex; align-items: center; justify-content: center;
      color: white; font-size: 22px; cursor: grab;
      position: relative;
    ">
      <span>👥</span>
      <div style="position: absolute; bottom: -4px; right: -4px; width: 12px; height: 12px; border-radius: 50%; background: #F27257; border: 2px solid #1B1B1B;"></div>
    </div>`,
    className: '',
    iconSize: [44, 44],
    iconAnchor: [22, 22]
  });
}

function RegionMapController({ coords }) {
  const map = useMap();
  useEffect(() => {
    if (coords && coords[0] != null && coords[1] != null && !isNaN(coords[0]) && !isNaN(coords[1])) {
      map.setView(coords, Math.max(map.getZoom(), 12), { animate: true });
      map.invalidateSize();
    }
  }, [coords, map]);

  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 200);
    return () => clearTimeout(t);
  }, [map]);

  return null;
}

function RegionMapInteractionHandler({ onCenterChosen }) {
  useMapEvents({
    click(e) {
      onCenterChosen(e.latlng.lat, e.latlng.lng);
    }
  });
  return null;
}

export default function CommunityRegionPicker({
  locationName,
  setLocationName,
  coords: externalCoords,
  onCoordsChange,
  radius: externalRadius,
  onRadiusChange
}) {
  const initialCoords = useMemo(() => {
    if (externalCoords && externalCoords[0] != null && externalCoords[1] != null) {
      return [Number(externalCoords[0]), Number(externalCoords[1])];
    }
    const parsed = parseLocationCoords(locationName);
    if (parsed) return [parsed.lat, parsed.lng];

    const known = findKnownLocation(locationName);
    if (known) return [known.lat, known.lng];

    return DEFAULT_TW_CENTER;
  }, []);

  const initialRadius = useMemo(() => {
    if (externalRadius && Number(externalRadius) > 0) return Number(externalRadius);
    return parseLocationRadius(locationName) || 5;
  }, []);

  const [coords, setCoords] = useState(initialCoords);
  const [radiusKm, setRadiusKm] = useState(initialRadius);
  const [searchQuery, setSearchQuery] = useState(cleanLocationName(locationName) || '');
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const markerRef = useRef(null);

  // Native Google Maps References
  const googleMapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerInstanceRef = useRef(null);
  const circleInstanceRef = useRef(null);
  const [useLeafletFallback, setUseLeafletFallback] = useState(() => hasGoogleAuthError());
  const coordsRef = useRef(coords);
  coordsRef.current = coords;
  const searchSeqRef = useRef(0);
  const debounceRef = useRef(null);

  useEffect(() => onGoogleAuthError(() => setUseLeafletFallback(true)), []);

  // Sync coords if external prop updates
  useEffect(() => {
    const norm = normalizeCoords(externalCoords);
    if (norm) setCoords(norm);
  }, [externalCoords]);

  // Native Google Maps Initialization and Synchronization
  useEffect(() => {
    let isMounted = true;
    if (useLeafletFallback) return;

    loadGoogleMaps()
      .then(async (maps) => {
        if (!isMounted || !googleMapContainerRef.current) return;

        const isLight = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light';

        if (!mapInstanceRef.current) {
          const map = new maps.Map(googleMapContainerRef.current, {
            center: { lat: coords[0], lng: coords[1] },
            zoom: radiusKm <= 3 ? 14 : radiusKm <= 6 ? 13 : radiusKm <= 10 ? 12 : 11,
            mapId: GOOGLE_MAPS_MAP_ID,
            colorScheme: isLight ? 'LIGHT' : 'DARK',
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            zoomControl: true,
          });

          const circle = new maps.Circle({
            strokeColor: '#D94628',
            strokeOpacity: 0.85,
            strokeWeight: 2,
            fillColor: '#EB5738',
            fillOpacity: 0.16,
            map: map,
            center: { lat: coords[0], lng: coords[1] },
            radius: radiusKm * 1000
          });

          const marker = await createDraggablePinMarker(
            maps,
            map,
            { lat: coords[0], lng: coords[1] },
            {
              title: 'Drag to adjust community town center',
              onDragEnd: (lat, lng) => {
                circle.setCenter({ lat, lng });
                handleCenterChosen(lat, lng);
              },
            }
          );

          if (!isMounted) return;

          map.addListener('click', (e) => {
            if (e.latLng) {
              marker.setPosition(e.latLng);
              circle.setCenter(e.latLng);
              handleCenterChosen(e.latLng.lat(), e.latLng.lng());
            }
          });

          mapInstanceRef.current = map;
          circleInstanceRef.current = circle;
          markerInstanceRef.current = marker;
        } else {
          mapInstanceRef.current.panTo({ lat: coords[0], lng: coords[1] });
          if (markerInstanceRef.current) {
            markerInstanceRef.current.setPosition({ lat: coords[0], lng: coords[1] });
          }
          if (circleInstanceRef.current) {
            circleInstanceRef.current.setCenter({ lat: coords[0], lng: coords[1] });
            circleInstanceRef.current.setRadius(radiusKm * 1000);
          }
        }
      })
      .catch(err => {
        console.warn('Google Maps region fallback to Leaflet:', err);
        setUseLeafletFallback(true);
      });

    return () => {
      isMounted = false;
    };
  }, [coords, radiusKm, useLeafletFallback]);

  const markerIcon = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return createRegionCenterIcon();
  }, []);

  const updateLocationPayload = (name, lat, lng, rad) => {
    const clean = cleanLocationName(name) || 'Local Region';
    if (onCoordsChange) onCoordsChange([lat, lng]);
    if (onRadiusChange) onRadiusChange(rad);
    if (setLocationName) {
      const encoded = encodeLocationWithCoords(clean, lat, lng, rad);
      setLocationName(encoded);
    }
  };

  const handleCenterChosen = (lat, lng, name = null) => {
    const newCoords = [lat, lng];
    setCoords(newCoords);
    const chosenName = name || searchQuery || 'Community Area';
    updateLocationPayload(chosenName, lat, lng, radiusKm);
  };

  const handleRadiusChange = (newRad) => {
    const val = Number(newRad);
    setRadiusKm(val);
    updateLocationPayload(searchQuery, coords[0], coords[1], val);
  };

  const runRegionSearch = async (queryText, autoSelectFirst = false) => {
    const qClean = cleanLocationName(queryText).trim();
    if (qClean.length < 2) {
      setSearchResults([]);
      return;
    }
    const seq = ++searchSeqRef.current;
    setIsSearching(true);
    try {
      const [cLat, cLng] = coordsRef.current;
      const localMatches = searchKnownLocations(qClean);
      const [googleResults, apiRes] = await Promise.all([
        getPlacePredictions(qClean, [cLat, cLng]),
        fetch(`/api/places/search?q=${encodeURIComponent(qClean)}&lat=${cLat}&lng=${cLng}&limit=10`)
          .then((r) => (r.ok ? r.json() : { results: [] }))
          .catch(() => ({ results: [] })),
      ]);
      if (seq !== searchSeqRef.current) return;

      const serverResults = Array.isArray(apiRes?.results) ? apiRes.results : [];
      const merged = [];
      for (const item of [...googleResults, ...localMatches, ...serverResults]) {
        if (!item?.name) continue;
        const dup = merged.some((ex) => ex.name?.toLowerCase() === item.name?.toLowerCase());
        if (!dup) merged.push(item);
      }
      const list = merged.slice(0, 10);
      setSearchResults(list);

      if (autoSelectFirst && list.length > 0) {
        await selectRegionResult(list[0], list.length > 1);
      } else if (autoSelectFirst && list.length === 0) {
        const res = await geocodeLocation(qClean);
        if (res?.lat && res?.lng) {
          const name = res.displayName ? res.displayName.replace(/,\s*(UK|United Kingdom)$/i, '').split(',').slice(0, 2).join(',').trim() : qClean;
          setSearchQuery(name);
          setCoords([res.lat, res.lng]);
          updateLocationPayload(name, res.lat, res.lng, radiusKm);
        }
      }
    } catch (err) {
      console.warn("Region search error:", err);
    } finally {
      if (seq === searchSeqRef.current) setIsSearching(false);
    }
  };

  const selectRegionResult = async (result, keepOpen = false) => {
    if (!result) return;
    if (!keepOpen) setSearchResults([]);
    if (result.source === 'google' && result.placeId) {
      const details = await getPlaceDetails(result.placeId, result, mapInstanceRef.current);
      if (details?.lat != null && details?.lng != null) {
        const label = details.formattedAddress || result.address || result.name;
        setSearchQuery(label);
        setCoords([details.lat, details.lng]);
        updateLocationPayload(label, details.lat, details.lng, radiusKm);
        return;
      }
    }
    const lat = parseFloat(result.lat);
    const lon = parseFloat(result.lon);
    if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
      const label = result.address || result.name;
      setSearchQuery(label);
      setCoords([lat, lon]);
      updateLocationPayload(label, lat, lon, radiusKm);
    }
  };

  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;
    await runRegionSearch(searchQuery, true);
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) return;
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        handleCenterChosen(pos.coords.latitude, pos.coords.longitude, 'My Local Area');
      },
      (err) => {
        setIsLocating(false);
        console.warn("Geolocation denied/failed:", err);
      },
      { timeout: 8000 }
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Header Explainer */}
      <div style={{
        padding: '12px 14px',
        background: 'rgba(235, 87, 56, 0.08)',
        border: '1px solid rgba(235, 87, 56, 0.2)',
        borderRadius: '12px',
        display: 'flex',
        alignItems: 'center',
        gap: '10px'
      }}>
        <Compass size={18} color="var(--teal-400)" style={{ flexShrink: 0 }} />
        <span style={{ fontSize: '0.82rem', color: 'var(--slate-200)', lineHeight: 1.4 }}>
          Communities represent an <strong>area or regional hub</strong> on the map. Select your center point and coverage radius.
        </span>
      </div>

      {/* Search Input Bar */}
      <div style={{ display: 'flex', gap: '8px', position: 'relative' }}>
        <input 
          className="form-input" 
          placeholder="Search town, landmark or area (e.g. Bewl Water, Heathfield, Tunbridge Wells)..." 
          value={searchQuery}
          onChange={(e) => {
            const val = e.target.value;
            setSearchQuery(val);
            if (setLocationName) setLocationName(val);
            if (debounceRef.current) clearTimeout(debounceRef.current);
            if (val.trim().length >= 2) {
              debounceRef.current = setTimeout(() => runRegionSearch(val, false), 260);
            } else {
              setSearchResults([]);
            }
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(e); }}
          style={{ padding: '13px 16px', flex: 1, borderRadius: '12px', fontSize: '0.92rem' }} 
        />
        
        {/* Geolocation Button */}
        <button 
          onClick={handleUseCurrentLocation}
          type="button"
          title="Use my current GPS location"
          disabled={isLocating}
          className="interactive-press"
          style={{
            padding: '0 14px', borderRadius: '12px',
            background: 'var(--surface-card)',
            color: isLocating ? 'var(--teal-400)' : 'var(--slate-300)',
            border: '1px solid var(--hairline-border-strong)',
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}
        >
          {isLocating ? <Loader2 size={18} className="animate-spin" /> : <Navigation size={17} />}
        </button>

        {/* Search Submit Button */}
        <button 
          onClick={handleSearch}
          type="button"
          disabled={isSearching}
          className="btn interactive-press"
          style={{
            padding: '0 18px', borderRadius: '12px',
            background: '#D94628', color: 'white',
            border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}
        >
          {isSearching ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
        </button>
      </div>

      {/* Autocomplete Address Options */}
      {searchResults.length > 0 && (
        <div className="places-dropdown" style={{
          background: 'var(--slate-900)', border: '1px solid rgba(242, 114, 87,0.3)',
          borderRadius: '12px', overflow: 'hidden', maxHeight: '240px', overflowY: 'auto',
          boxShadow: '0 8px 24px rgba(0,0,0,0.35)', zIndex: 15
        }}>
          {searchResults.map((res, i) => (
            <div
              key={res.id || i}
              onClick={() => selectRegionResult(res, false)}
              className="interactive-press"
              style={{
                padding: '10px 14px',
                borderBottom: i < searchResults.length - 1 ? '1px solid rgba(255,255,255,0.06)' : 'none',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                <MapPin size={14} color="var(--teal-400)" style={{ flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{res.name}</div>
                  {res.address && <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{res.address}</div>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preset Regional Hub Chips */}
      <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px', scrollbarWidth: 'none' }}>
        {REGIONAL_HUB_PRESETS.map((preset, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => {
              setSearchQuery(preset.name);
              setCoords([preset.lat, preset.lng]);
              if (preset.defaultRadius) setRadiusKm(preset.defaultRadius);
              updateLocationPayload(preset.name, preset.lat, preset.lng, preset.defaultRadius || radiusKm);
            }}
            className="interactive-press"
            style={{
              padding: '6px 11px',
              borderRadius: '20px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--slate-300)',
              fontSize: '0.75rem',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <span>📍</span> {preset.name}
          </button>
        ))}
      </div>

      {/* Coverage Radius Selector */}
      <div style={{
        background: 'var(--surface-card)',
        border: '1px solid var(--hairline-border-strong)',
        borderRadius: '12px',
        padding: '12px 14px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--slate-300)' }}>
            Coverage Area Radius: <strong style={{ color: 'var(--teal-400)' }}>{radiusKm} km</strong> (~{(radiusKm * 0.621).toFixed(1)} miles)
          </span>
          <span style={{ fontSize: '0.72rem', color: 'var(--slate-400)' }}>
            {RADIUS_OPTIONS.find(o => o.km === radiusKm)?.desc || `${radiusKm}km region`}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
          {RADIUS_OPTIONS.map((opt) => (
            <button
              key={opt.km}
              type="button"
              onClick={() => handleRadiusChange(opt.km)}
              className="interactive-press"
              style={{
                padding: '8px 6px',
                borderRadius: '8px',
                border: radiusKm === opt.km ? '1.5px solid var(--teal-400)' : '1px solid var(--hairline-border-strong)',
                background: radiusKm === opt.km ? 'rgba(235, 87, 56, 0.18)' : 'var(--surface-card)',
                color: radiusKm === opt.km ? 'var(--white)' : 'var(--slate-300)',
                fontSize: '0.75rem',
                fontWeight: radiusKm === opt.km ? 700 : 500,
                cursor: 'pointer',
                textAlign: 'center'
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Google Map with Circle Radius */}
      <div style={{
        borderRadius: '14px', overflow: 'hidden',
        border: '1px solid var(--hairline-border-strong)',
        background: 'var(--surface-elevated)', zIndex: 0,
        boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
        position: 'relative'
      }}>
        <div style={{ height: '240px', width: '100%', position: 'relative' }}>
          {!useLeafletFallback ? (
            <div 
              ref={googleMapContainerRef} 
              style={{ height: '100%', width: '100%', background: 'var(--surface-canvas)' }} 
            />
          ) : (
            <MapContainer 
              center={coords} 
              zoom={12} 
              style={{ height: '100%', width: '100%', backgroundColor: 'var(--surface-canvas)' }} 
              zoomControl={true}
              attributionControl={false}
            >
              <TileLayer
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxZoom={19}
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              />
              <Circle
                center={coords}
                radius={radiusKm * 1000}
                pathOptions={{
                  color: '#D94628',
                  fillColor: '#EB5738',
                  fillOpacity: 0.16,
                  weight: 2,
                  dashArray: '6, 6'
                }}
              />
              {markerIcon && (
                <Marker 
                  ref={markerRef}
                  position={coords} 
                  icon={markerIcon}
                  draggable={true}
                  eventHandlers={{
                    dragend: () => {
                      const marker = markerRef.current;
                      if (marker) {
                        const pos = marker.getLatLng();
                        handleCenterChosen(pos.lat, pos.lng);
                      }
                    }
                  }}
                />
              )}
              <RegionMapController coords={coords} />
              <RegionMapInteractionHandler onCenterChosen={handleCenterChosen} />
            </MapContainer>
          )}

          {/* Quick helper badge overlay */}
          <div style={{
            position: 'absolute', top: '10px', right: '10px', zIndex: 10,
            background: 'rgba(27, 27, 27, 0.88)', backdropFilter: 'blur(8px)',
            padding: '5px 11px', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.18)',
            fontSize: '0.72rem', color: '#F27257', display: 'flex', alignItems: 'center', gap: '5px',
            pointerEvents: 'none'
          }}>
            <Compass size={12} color="#F27257" />
            <span>Google Maps • Catchment Area</span>
          </div>
        </div>

        {/* Map Footer status */}
        <div style={{ 
          background: 'var(--surface-card)', padding: '10px 14px', fontSize: '0.8rem', 
          color: 'var(--slate-300)', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          borderTop: '1px solid var(--hairline-border)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
            <Check size={15} color="#F27257" style={{ flexShrink: 0 }} />
            <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              <span style={{ fontWeight: 600, color: 'var(--white)' }}>
                {cleanLocationName(searchQuery) || 'Local Region'}
              </span>
              <span style={{ color: 'var(--teal-400)', marginLeft: '6px', fontSize: '0.75rem', fontWeight: 600 }}>
                • {radiusKm} km radius circle
              </span>
            </div>
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--slate-400)', fontFamily: 'monospace', flexShrink: 0, marginLeft: '8px' }}>
            {coords[0].toFixed(4)}°, {coords[1].toFixed(4)}°
          </div>
        </div>
      </div>
    </div>
  );
}
