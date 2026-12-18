"use client";
import { useState, useEffect, useRef, useMemo } from 'react';
import {
  MapPin,
  CaretDown,
  Crosshair,
  MagnifyingGlass as Search,
  X,
  GlobeHemisphereWest as Globe,
  CircleNotch as Loader2,
} from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';
import {
  RADIUS_MILES_OPTIONS,
  DEFAULT_RADIUS_MILES,
  UK_TOWN_COORDS,
  UK_NATIONS_AND_REGIONS,
  getUkRegionForEntity,
} from '../lib/location';

/**
 * Unified UK Location & Radius Bar shared across /discover, /events, and /app.
 * Replaces flat overflowing town pills with a crisp:
 *   📍 Tunbridge Wells · Within 20 mi ▾  (or  📍 All UK · Set your town ▾)
 */
export default function AreaFilterBar({ communities = [], compact = false }) {
  const { areaFilter, setAreaFilter, clearAreaFilter, deviceLocation, isLocatingDevice, detectDeviceLocation } = useAppContext();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setGeoError('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  // Dynamic active UK regions derived from live communities
  const activeRegions = useMemo(() => {
    const counts = new Map();
    (communities || []).forEach((c) => {
      const reg = getUkRegionForEntity(c);
      if (reg && reg !== 'United Kingdom') {
        counts.set(reg, (counts.get(reg) || 0) + 1);
      }
    });
    return UK_NATIONS_AND_REGIONS
      .filter((r) => counts.has(r.id))
      .map((r) => ({ ...r, count: counts.get(r.id) }))
      .sort((a, b) => b.count - a.count);
  }, [communities]);

  // Debounced UK town/postcode lookup combining instant UK_TOWN_COORDS + /api/places/search
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    const ql = q.toLowerCase();
    const localHits = UK_TOWN_COORDS.filter(
      (t) =>
        t.name.toLowerCase().includes(ql) ||
        t.region.toLowerCase().includes(ql) ||
        (t.aliases || []).some((a) => a.includes(ql))
    )
      .slice(0, 5)
      .map((t) => ({
        id: `uk_${t.name}`,
        name: t.name,
        area: t.region,
        lat: t.lat,
        lon: t.lng,
      }));
    setResults(localHits);

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/places/search?q=${encodeURIComponent(q)}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;
        const remote = (data?.results || [])
          .filter((r) => r && r.lat != null && r.lon != null)
          .slice(0, 6)
          .map((r, i) => ({
            id: r.id || `remote_${i}_${r.lat}`,
            name: r.name || r.address?.split(',')[0] || q,
            area: r.area || r.address || 'United Kingdom',
            lat: Number(r.lat),
            lon: Number(r.lon),
          }));

        // Merge local + remote avoiding near-duplicate names
        const seen = new Set(localHits.map((h) => h.name.toLowerCase()));
        const merged = [...localHits];
        for (const r of remote) {
          const key = r.name.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(r);
          }
        }
        setResults(merged.slice(0, 7));
      } catch {
        // Local UK hits remain visible
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const handleSelectPlace = (place) => {
    const nextRadius =
      areaFilter.radiusMiles === 'all' ? DEFAULT_RADIUS_MILES : areaFilter.radiusMiles || DEFAULT_RADIUS_MILES;
    setAreaFilter({
      label: place.name,
      lat: Number(place.lat),
      lng: Number(place.lon),
      radiusMiles: nextRadius,
      region: null,
      isUserSet: true,
    });
    setQuery('');
    setOpen(false);
  };

  const handleSelectRegion = (reg) => {
    setAreaFilter({
      label: reg.label,
      lat: null,
      lng: null,
      radiusMiles: 'all',
      region: reg.id,
      isUserSet: true,
    });
    setOpen(false);
  };

  const handleUseMyLocation = async () => {
    setIsLocating(true);
    setGeoError('');
    try {
      const res = await detectDeviceLocation({ interactive: true, applyToFilter: true });
      if (res?.ok) {
        setOpen(false);
      } else {
        setGeoError(res?.error || 'Could not access location. Type your UK town or postcode above instead.');
        setOpen(true);
      }
    } catch {
      setGeoError('Could not access location. Type your UK town or postcode above instead.');
      setOpen(true);
    } finally {
      setIsLocating(false);
    }
  };

  const hasCoordRadius = areaFilter?.lat != null && areaFilter?.lng != null && areaFilter?.radiusMiles !== 'all';
  const hasRegion = Boolean(areaFilter?.region);
  const isFiltered = hasCoordRadius || hasRegion;

  const primaryText = hasCoordRadius
    ? `${areaFilter.label} · Within ${areaFilter.radiusMiles} mi`
    : hasRegion
      ? `${areaFilter.region} (Region)`
      : 'All UK · Set your town (20 mi)';

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '6px',
        zIndex: open ? 40 : 2,
      }}
    >
      {/* Main Area Selector Pill */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="interactive-press"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '7px',
          padding: compact ? '6px 12px' : '8px 14px',
          borderRadius: '999px',
          background: isFiltered ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
          border: isFiltered
            ? '1px solid var(--brand-accent)'
            : '1px solid var(--hairline-border-strong)',
          color: isFiltered ? 'var(--teal-300)' : 'var(--ink-primary)',
          fontSize: compact ? '0.78rem' : '0.83rem',
          fontWeight: 700,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        {isFiltered ? (
          <MapPin size={14} weight="fill" color="var(--brand-accent)" />
        ) : (
          <Globe size={14} color="var(--brand-accent)" />
        )}
        <span>{primaryText}</span>
        <CaretDown
          size={12}
          style={{
            transform: open ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s ease',
          }}
        />
      </button>

      {/* 1-Tap Visible GPS "Near Me" Button (works on Phone & PC without opening dropdown) */}
      {!hasCoordRadius && (
        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={isLocating || isLocatingDevice}
          aria-label="Use my current phone or computer location"
          className="interactive-press"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: compact ? '6px 11px' : '8px 12px',
            borderRadius: '999px',
            background: 'rgba(235, 87, 56, 0.12)',
            border: '1px solid rgba(235, 87, 56, 0.36)',
            color: 'var(--brand-accent)',
            fontSize: compact ? '0.76rem' : '0.8rem',
            fontWeight: 800,
            cursor: isLocating || isLocatingDevice ? 'wait' : 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {isLocating || isLocatingDevice ? (
            <Loader2 size={13} className="spin" />
          ) : (
            <Crosshair size={14} weight="bold" />
          )}
          <span>
            {isLocating || isLocatingDevice
              ? 'Locating…'
              : deviceLocation?.label && deviceLocation.label !== 'Near You'
                ? `Near ${deviceLocation.label}`
                : 'Near Me'}
          </span>
        </button>
      )}

      {/* Quick 1-click Radius Dropdown when user has a town active */}
      {hasCoordRadius && (
        <select
          aria-label="Distance radius"
          value={String(areaFilter.radiusMiles)}
          onChange={(e) => {
            const val = e.target.value;
            if (val === 'all') {
              clearAreaFilter();
            } else {
              setAreaFilter({ radiusMiles: Number(val), isUserSet: true });
            }
          }}
          style={{
            padding: compact ? '6px 10px' : '8px 11px',
            borderRadius: '999px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            color: 'var(--ink-primary)',
            fontSize: compact ? '0.76rem' : '0.8rem',
            fontWeight: 600,
            cursor: 'pointer',
            outline: 'none',
          }}
        >
          {RADIUS_MILES_OPTIONS.map((opt) => (
            <option key={String(opt.value)} value={String(opt.value)}>
              {opt.value === 'all' ? 'All UK' : `Within ${opt.label}`}
            </option>
          ))}
        </select>
      )}

      {/* Quick Clear Pill */}
      {isFiltered && (
        <button
          type="button"
          onClick={clearAreaFilter}
          aria-label="Reset location to All UK"
          className="interactive-press"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: compact ? '5px 10px' : '7px 11px',
            borderRadius: '999px',
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border)',
            color: 'var(--ink-muted)',
            fontSize: '0.74rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <X size={12} /> All UK
        </button>
      )}

      {/* Popover Panel */}
      {open && (
        <div
          role="dialog"
          aria-label="Choose your UK town, postcode, or region"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            left: 0,
            width: 'min(360px, calc(100vw - 32px))',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            borderRadius: '18px',
            padding: '14px',
            boxShadow: '0 18px 48px rgba(0, 0, 0, 0.35)',
            zIndex: 60,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
              Choose your area
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close area picker"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--ink-muted)',
                cursor: 'pointer',
                padding: '2px',
                display: 'flex',
              }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Search UK Town / Postcode */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 12px',
              borderRadius: '12px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              marginBottom: '10px',
            }}
          >
            <Search size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
            <input
              ref={inputRef}
              type="text"
              placeholder="UK town or postcode (e.g. Bath, TN1, Bristol)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                color: 'var(--ink-primary)',
                fontSize: '0.85rem',
                outline: 'none',
                minWidth: 0,
              }}
            />
            {isSearching && <Loader2 size={14} className="spin" color="var(--brand-accent)" />}
            {query && !isSearching && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear town search"
                style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', display: 'flex' }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Autocomplete Results */}
          {results.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                marginBottom: '10px',
                maxHeight: '190px',
                overflowY: 'auto',
              }}
            >
              {results.map((place) => (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => handleSelectPlace(place)}
                  style={{
                    textAlign: 'left',
                    padding: '8px 10px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    color: 'var(--ink-primary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <MapPin size={14} color="var(--brand-accent)" style={{ flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {place.name}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {place.area}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* GPS Near Me */}
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={isLocating}
            className="interactive-press"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              padding: '9px 12px',
              borderRadius: '11px',
              background: 'var(--brand-accent-soft)',
              border: '1px solid var(--brand-accent)',
              color: 'var(--teal-300)',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: isLocating ? 'wait' : 'pointer',
              marginBottom: '12px',
            }}
          >
            {isLocating ? <Loader2 size={14} className="spin" /> : <Crosshair size={14} />}
            <span>{isLocating ? 'Finding your location...' : 'Use my current location (20 mi)'}</span>
          </button>

          {geoError && (
            <div style={{ fontSize: '0.74rem', color: '#f87171', marginBottom: '10px', lineHeight: 1.4 }}>
              {geoError}
            </div>
          )}

          {/* Distance Radius Chips (when town/coords active) */}
          {areaFilter?.lat != null && areaFilter?.lng != null && (
            <div style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                Distance from {areaFilter.label}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {RADIUS_MILES_OPTIONS.map((opt) => {
                  const active = String(areaFilter.radiusMiles) === String(opt.value);
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() => {
                        if (opt.value === 'all') {
                          clearAreaFilter();
                        } else {
                          setAreaFilter({ radiusMiles: opt.value, isUserSet: true });
                        }
                        setOpen(false);
                      }}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: active ? 700 : 600,
                        background: active ? 'var(--ink-primary)' : 'var(--surface-elevated)',
                        color: active ? 'var(--surface-canvas)' : 'var(--ink-secondary)',
                        border: active ? '1px solid var(--ink-primary)' : '1px solid var(--hairline-border)',
                        cursor: 'pointer',
                      }}
                    >
                      {opt.value === 'all' ? 'All UK' : opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active UK Regions Quick-Jump */}
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
              Browse by UK Region
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <button
                type="button"
                onClick={() => {
                  clearAreaFilter();
                  setOpen(false);
                }}
                style={{
                  padding: '5px 10px',
                  borderRadius: '999px',
                  fontSize: '0.75rem',
                  fontWeight: !isFiltered ? 700 : 600,
                  background: !isFiltered ? 'var(--ink-primary)' : 'var(--surface-elevated)',
                  color: !isFiltered ? 'var(--surface-canvas)' : 'var(--ink-secondary)',
                  border: !isFiltered ? '1px solid var(--ink-primary)' : '1px solid var(--hairline-border)',
                  cursor: 'pointer',
                }}
              >
                All UK
              </button>
              {activeRegions.map((reg) => {
                const active = areaFilter?.region === reg.id;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => handleSelectRegion(reg)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '999px',
                      fontSize: '0.75rem',
                      fontWeight: active ? 700 : 600,
                      background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                      color: active ? 'var(--teal-300)' : 'var(--ink-secondary)',
                      border: active ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <span>{reg.label}</span>
                    <span style={{ opacity: 0.7, fontSize: '0.68rem' }}>{reg.count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
