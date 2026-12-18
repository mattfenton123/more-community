import { NextResponse } from 'next/server';
import { checkRateLimit } from '../../../../src/lib/rateLimit';

export const dynamic = 'force-dynamic';

/**
 * Dual-purpose privacy-respecting UK location helper for phone & PC:
 * 1) GET /api/geo/me -> Returns zero-permission approximate city/coords from Vercel Edge IP headers
 *    (only for GB/UK visitors; returns { available: false } on localhost or non-UK).
 * 2) GET /api/geo/me?lat=..&lng=.. -> Reverse-geocodes device GPS coords to a clean UK town/city label
 *    via OpenStreetMap Nominatim (with short private cache) so the UI displays e.g. "Bath" instead of "Near You".
 */
export async function GET(request) {
  try {
    const ip =
      request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'anon';
    const rl = checkRateLimit(`geo_me_${ip}`, 30, 60000);
    if (!rl.success) {
      return NextResponse.json({ available: false }, { status: 429 });
    }

    const { searchParams } = new URL(request.url);
    const latParam = searchParams.get('lat');
    const lngParam = searchParams.get('lng');

    // Mode 2: Reverse-geocode explicit GPS coordinates into a clean town/city name
    if (latParam != null && lngParam != null) {
      const lat = Number(latParam);
      const lng = Number(lngParam);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return NextResponse.json({ available: false, error: 'Invalid coordinates' }, { status: 400 });
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          lat.toFixed(4)
        )}&lon=${encodeURIComponent(lng.toFixed(4))}&zoom=12&addressdetails=1`;
        const res = await fetch(nomUrl, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'MoreCommunityApp/1.0 (+https://www.morecommunity.app)',
            Accept: 'application/json',
            'Accept-Language': 'en-GB,en;q=0.9',
          },
        });
        if (res.ok) {
          const data = await res.json();
          const addr = data?.address || {};
          const town =
            addr.town ||
            addr.city ||
            addr.village ||
            addr.suburb ||
            addr.borough ||
            addr.county ||
            '';
          const cleanTown = String(town).trim().slice(0, 60);
          return NextResponse.json(
            {
              available: Boolean(cleanTown),
              label: cleanTown || 'Near You',
              county: String(addr.county || addr.state_district || '').trim().slice(0, 60),
              countryCode: String(addr.country_code || '').toUpperCase(),
              lat,
              lng,
              source: 'reverse_geocode',
            },
            {
              headers: {
                'Cache-Control': 'private, max-age=3600',
              },
            }
          );
        }
      } catch {
        // Fall through cleanly
      } finally {
        clearTimeout(timer);
      }

      return NextResponse.json({ available: false, label: 'Near You', lat, lng, source: 'fallback' });
    }

    // Mode 1: Zero-permission IP-based city detection from Vercel headers
    const rawCity = request.headers.get('x-vercel-ip-city') || '';
    const country = (request.headers.get('x-vercel-ip-country') || '').toUpperCase();
    const rawLat = request.headers.get('x-vercel-ip-latitude');
    const rawLng = request.headers.get('x-vercel-ip-longitude');
    const lat = rawLat != null ? Number(rawLat) : NaN;
    const lng = rawLng != null ? Number(rawLng) : NaN;

    let decodedCity = '';
    try {
      decodedCity = decodeURIComponent(rawCity).trim();
    } catch {
      decodedCity = rawCity.trim();
    }

    // Only auto-apply IP city within the UK/IE bounding box
    const inUk =
      country === 'GB' &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= 49.5 &&
      lat <= 61.5 &&
      lng >= -9.0 &&
      lng <= 2.5;

    if (!inUk) {
      return NextResponse.json(
        { available: false, country: country || null },
        { headers: { 'Cache-Control': 'private, max-age=600' } }
      );
    }

    return NextResponse.json(
      {
        available: true,
        label: decodedCity || 'Near You',
        lat,
        lng,
        country,
        source: 'ip',
      },
      { headers: { 'Cache-Control': 'private, max-age=600' } }
    );
  } catch {
    return NextResponse.json({ available: false }, { status: 200 });
  }
}
