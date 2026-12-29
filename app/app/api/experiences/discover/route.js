import { NextResponse } from 'next/server';
import { checkPersistentRateLimit } from '../../../../src/lib/rateLimit';

function categorize(title, desc) {
  const text = ((title || '') + ' ' + (desc || '')).toLowerCase();
  if (/axe|skydive|skydiving|outdoor|hike|hiking|climb|climbing|kayak|raft|rafting|bike|cycling|run|running|surf|zip|archery|wind tunnel|adventure|boat|coastal/.test(text)) {
    return '⛰️ Adventure';
  }
  if (/wine|tasting|vineyard|culinary|food|drink|pub|brewery|beer|cooking|gourmet|cheese|tea|dining|cocktail|distillery/.test(text)) {
    return '🍷 Food & Drink';
  }
  if (/spa|wellness|massage|yoga|meditation|retreat|thermal|sauna|relax|mindful|sound bath/.test(text)) {
    return '🧘 Wellness';
  }
  if (/perfume|workshop|pottery|painting|craft|photo|art|design|studio|glass|sculpture/.test(text)) {
    return '🎨 Creative';
  }
  return '🎭 Culture';
}

function formatDuration(d) {
  if (!d) return 'Half Day';
  if (d.fixedDurationInMinutes) {
    const m = d.fixedDurationInMinutes;
    if (m < 60) return `${m} mins`;
    if (m === 60) return '1 hour';
    if (m % 60 === 0) return `${m / 60} hours`;
    return `${(m / 60).toFixed(1)} hours`;
  }
  if (d.variableDurationFromMinutes) {
    const from = Math.round(d.variableDurationFromMinutes / 60);
    const to = Math.round((d.variableDurationToMinutes || d.variableDurationFromMinutes) / 60);
    return from === to ? `${from} hours` : `${from}-${to} hours`;
  }
  return 'Flexible';
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const query = String(searchParams.get('q') || 'Tunbridge Wells').trim().slice(0, 80);
  const count = Math.min(50, Math.max(1, Number(searchParams.get('count')) || 24));
  const provider = String(searchParams.get('provider') || 'viator').trim().slice(0, 32);
  const code = searchParams.get('code');

  const clientIp =
    request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip')?.trim() ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'anon';

  // Protect paid Viator & Google Places API quotas from scripted abuse
  const isPhotoFetch = provider === 'google-photo';
  const rate = await checkPersistentRateLimit(
    `exp_discover_${isPhotoFetch ? 'photo' : 'search'}_${clientIp}`,
    isPhotoFetch ? 45 : 20,
    60_000
  );
  if (!rate.success) {
    return NextResponse.json(
      { status: 'error', message: 'Too many requests. Please wait a moment and try again.' },
      { status: 429 }
    );
  }

  const VIATOR_API_KEY = (process.env.VIATOR_API_KEY || '').trim();

  try {
    if (provider === 'google-photo') {
      const ref = (searchParams.get('ref') || '').trim();
      const GOOGLE_KEY = (process.env.GOOGLE_PLACES_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '').trim();
      if (!GOOGLE_KEY || !/^[A-Za-z0-9_-]{20,512}$/.test(ref)) {
        return NextResponse.json({ error: 'Invalid photo reference' }, { status: 400 });
      }
      const photoRes = await fetch(
        `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photoreference=${encodeURIComponent(ref)}&key=${encodeURIComponent(GOOGLE_KEY)}`,
        { redirect: 'follow' }
      );
      if (!photoRes.ok) {
        return NextResponse.json({ error: 'Photo unavailable' }, { status: 404 });
      }
      const contentType = photoRes.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        return NextResponse.json({ error: 'Invalid media type' }, { status: 400 });
      }
      const bytes = await photoRes.arrayBuffer();
      return new NextResponse(bytes, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=86400, s-maxage=86400',
        },
      });
    }

    if (provider === 'viator') {
      if (!VIATOR_API_KEY) {
        return NextResponse.json({ error: 'Viator API key not configured', experiences: [] }, { status: 503 });
      }
      // Single product lookup
      if (code) {
        const cleanCode = String(code).trim();
        if (!/^[A-Za-z0-9_-]{3,40}$/.test(cleanCode)) {
          return NextResponse.json({ error: 'Invalid product code' }, { status: 400 });
        }
        const prodRes = await fetch(`https://api.viator.com/partner/products/${encodeURIComponent(cleanCode)}`, {
          method: 'GET',
          headers: {
            'exp-api-key': VIATOR_API_KEY,
            'Accept': 'application/json;version=2.0',
            'Accept-Language': 'en-GB'
          },
          next: { revalidate: 3600 }
        });

        if (prodRes.ok) {
          const p = await prodRes.json();
          const gallery = (p.images || [])
            .map((img) => {
              const best =
                img.variants?.find((v) => v.width >= 720 && v.width <= 1200) ||
                img.variants?.find((v) => v.width >= 500) ||
                img.variants?.[0];
              return best?.url ? { url: best.url, caption: img.caption || '' } : null;
            })
            .filter(Boolean)
            .slice(0, 8);

          const image =
            gallery[0]?.url ||
            'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=800&q=80';

          const rating = p.reviews?.combinedAverageRating
            ? Number(p.reviews.combinedAverageRating.toFixed(1))
            : 4.8;
          const reviewsCount = p.reviews?.totalReviews || 12;
          const supplierBase = p.pricing?.summary?.fromPrice
            ? Math.max(10, Math.round(p.pricing.summary.fromPrice))
            : 35;

          const formatLineItem = (item) =>
            item?.otherDescription ||
            item?.description ||
            item?.typeDescription ||
            item?.categoryDescription ||
            '';

          const inclusions = (p.inclusions || []).map(formatLineItem).filter(Boolean);
          const exclusions = (p.exclusions || []).map(formatLineItem).filter(Boolean);
          const additionalInfo = (p.additionalInfo || [])
            .map((a) => a?.description || a?.type || '')
            .filter(Boolean);

          const itineraryItems = (p.itinerary?.itineraryItems || [])
            .map((stop, idx) => ({
              step: idx + 1,
              title: stop.pointOfInterestLocation?.location?.name || stop.title || `Stop ${idx + 1}`,
              description: stop.description || '',
              duration: stop.duration ? formatDuration(stop.duration) : '',
              admissionIncluded: stop.admissionIncluded || '',
            }))
            .filter((s) => s.title || s.description);

          const itinerarySummary =
            p.itinerary?.unstructuredDescription ||
            p.itinerary?.activityInfo?.description ||
            '';

          const startLocations = (p.logistics?.start || [])
            .map((s) => s.description || s.location?.name || '')
            .filter(Boolean);
          const endLocations = (p.logistics?.end || [])
            .map((s) => s.description || s.location?.name || '')
            .filter(Boolean);
          const pickupInfo =
            p.logistics?.travelerPickup?.additionalInfo ||
            (p.logistics?.travelerPickup?.pickupOptionType === 'PICKUP_EVERYONE'
              ? 'Traveler pickup is offered.'
              : p.logistics?.travelerPickup?.pickupOptionType === 'MEET_EVERYONE'
                ? 'Meet directly at the starting point.'
                : '');

          const cancellationDesc = p.cancellationPolicy?.description || '';
          const isFreeCancellation =
            p.cancellationPolicy?.type === 'STANDARD' ||
            /free cancellation|full refund/i.test(cancellationDesc);

          const ticketInfo = p.ticketInfo?.ticketTypeDescription || '';
          const supplierName = p.supplier?.name || '';

          return NextResponse.json({
            status: 'success',
            data: {
              id: p.productCode,
              productCode: p.productCode,
              title: p.title,
              description: p.description || '',
              category: categorize(p.title, p.description),
              supplierBase,
              basePrice: supplierBase,
              leaderMarkup: 15,
              hostPassFee: 15,
              suggestedHostPass: 15,
              minGroupSize: 6,
              bookingModel: 'affiliate_host_pass',
              promotedBy: 'more-community',
              provider: supplierName ? `${supplierName} (via Viator)` : 'Viator',
              supplierName,
              duration: formatDuration(p.itinerary?.duration || p.duration),
              location: startLocations[0]?.slice(0, 60) || 'South East England',
              image,
              gallery,
              rating,
              reviewsCount,
              spotsLeft: 8,
              productUrl: p.productUrl,
              inclusions,
              exclusions,
              itineraryItems,
              itinerarySummary,
              logistics: {
                startLocations,
                endLocations,
                pickupInfo,
                redemptionInfo: p.logistics?.redemption?.specialInstructions || '',
              },
              cancellationPolicy: {
                type: p.cancellationPolicy?.type || '',
                description: cancellationDesc,
                isFreeCancellation,
              },
              additionalInfo,
              ticketInfo,
              fullDetailsLoaded: true,
              source: 'Viator',
            },
          });
        }
      }

      // Free text search
      const viatorRes = await fetch('https://api.viator.com/partner/search/freetext', {
        method: 'POST',
        headers: {
          'exp-api-key': VIATOR_API_KEY,
          'Accept': 'application/json;version=2.0',
          'Accept-Language': 'en-GB',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          searchTerm: query,
          searchTypes: [{ searchType: 'PRODUCTS', pagination: { start: 1, count } }],
          currency: 'GBP'
        }),
        next: { revalidate: 1800 } // Cache for 30 minutes in Next.js
      });

      if (!viatorRes.ok) {
        const errorText = await viatorRes.text();
        console.error('Viator API returned non-200:', viatorRes.status, errorText);
        throw new Error(`Viator API error: ${viatorRes.status}`);
      }

      const viatorData = await viatorRes.json();
      const rawProducts = viatorData.products?.results || [];

      const normalized = rawProducts.map((p, idx) => {
        const image = p.images?.[0]?.variants?.find(v => v.width >= 600 && v.width <= 1000)?.url 
          || p.images?.[0]?.variants?.[0]?.url 
          || 'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=800&q=80';

        const supplierBase = Math.max(10, Math.round(p.pricing?.summary?.fromPrice || 25));
        const moreMargin = Math.max(2, Math.round(supplierBase * 0.10));
        const basePrice = supplierBase;
        const rating = p.reviews?.combinedAverageRating ? Number(p.reviews.combinedAverageRating.toFixed(1)) : 4.8;
        const reviewsCount = p.reviews?.totalReviews || (10 + (idx % 15));

        return {
          id: p.productCode,
          productCode: p.productCode,
          title: p.title,
          description: p.description || '',
          category: categorize(p.title, p.description),
          supplierBase,
          moreMargin,
          basePrice,
          leaderMarkup: 15,
          hostPassFee: 15,
          suggestedHostPass: 15,
          minGroupSize: 6,
          bookingModel: 'affiliate_host_pass',
          promotedBy: 'more-community',
          provider: 'Viator',
          duration: formatDuration(p.duration),
          location: query ? (query.charAt(0).toUpperCase() + query.slice(1)) : 'Kent & South East',
          image,
          rating,
          reviewsCount,
          spotsLeft: ((idx * 3 + 5) % 10) + 2,
          productUrl: p.productUrl,
          source: 'Viator'
        };
      });

      return NextResponse.json({
        status: 'success',
        query,
        count: normalized.length,
        data: normalized
      });
    }

    if (provider === 'google') {
      let googleResults = [];
      const GOOGLE_KEY = process.env.GOOGLE_PLACES_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
      let usedApi = false;

      if (GOOGLE_KEY) {
        try {
          const gRes = await fetch(`https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&key=${GOOGLE_KEY}`, {
            next: { revalidate: 3600 }
          });
          const gData = await gRes.json();
          if (gData.status === 'OK' && gData.results?.length > 0) {
            usedApi = true;
            googleResults = gData.results.map((place, idx) => {
              let photoUrl = 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&q=80';
              if (place.photos?.[0]?.photo_reference && /^[A-Za-z0-9_-]{20,512}$/.test(place.photos[0].photo_reference)) {
                photoUrl = `/api/experiences/discover?provider=google-photo&ref=${encodeURIComponent(place.photos[0].photo_reference)}`;
              }
              return {
                id: place.place_id || `google-${idx}`,
                productCode: place.place_id || `google-${idx}`,
                title: place.name,
                description: place.formatted_address || `${place.name} in South East England`,
                category: categorize(place.name, place.types?.join(' ')),
                basePrice: 45,
                leaderMarkup: 15,
                promotedBy: 'more-community',
                provider: 'Google Places',
                duration: '2-3 hours',
                location: place.formatted_address || query,
                image: photoUrl,
                rating: place.rating ? Number(place.rating.toFixed(1)) : 4.7,
                reviewsCount: place.user_ratings_total || 24,
                spotsLeft: 12,
                productUrl: `https://www.google.com/maps/place/?q=place_id:${place.place_id}`,
                source: 'Google Places'
              };
            });
          }
        } catch (e) {
          console.warn("Google Places fetch error, falling back to simulated results:", e.message);
        }
      }

      if (googleResults.length === 0) {
        // Curated high quality local experience results tailored to query
        const cleanQuery = query.trim();
        const isHotelQuery = /hotel|hilton|marriott|resort|inn|stay|spa/i.test(cleanQuery);
        const isDining = /food|dining|restaurant|bistro|cafe|pub|bar|roast|chef/i.test(cleanQuery);
        const isWellness = /spa|wellness|retreat|yoga|massage/i.test(cleanQuery);

        googleResults = [
          {
            id: `gp-${cleanQuery.toLowerCase().replace(/[^a-z0-9]/g, '-')}-1`,
            productCode: `GP-${cleanQuery.toUpperCase().replace(/[^A-Z0-9]/g, '-')}-01`,
            title: isHotelQuery ? `${cleanQuery} Executive Lounge & Afternoon Tea` : `${cleanQuery} Experience & Tasting`,
            description: `Exclusive group package at ${cleanQuery}. Includes dedicated host, welcome refreshments, and private member lounge access.`,
            category: isWellness ? '🧘 Wellness' : isDining ? '🍷 Food & Drink' : '🎭 Culture',
            basePrice: 42,
            leaderMarkup: 15,
            promotedBy: 'more-community',
            provider: 'Google Places',
            duration: '2.5 hours',
            location: cleanQuery.includes(',') ? cleanQuery : `${cleanQuery}, South East`,
            image: isHotelQuery 
              ? 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&q=80'
              : 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800&q=80',
            rating: 4.8,
            reviewsCount: 142,
            spotsLeft: 10,
            productUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanQuery)}`,
            source: 'Google Places'
          },
          {
            id: `gp-${cleanQuery.toLowerCase().replace(/[^a-z0-9]/g, '-')}-2`,
            productCode: `GP-${cleanQuery.toUpperCase().replace(/[^A-Z0-9]/g, '-')}-02`,
            title: isHotelQuery ? `${cleanQuery} Spa Day & Thermal Suite Pass` : `${cleanQuery} Private Workshop & Social`,
            description: `Curated community session at ${cleanQuery}. Features full amenity access and reserved networking area.`,
            category: '🧘 Wellness',
            basePrice: 58,
            leaderMarkup: 15,
            promotedBy: 'more-community',
            provider: 'Google Places',
            duration: '3 hours',
            location: cleanQuery.includes(',') ? cleanQuery : `${cleanQuery}, South East`,
            image: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=800&q=80',
            rating: 4.9,
            reviewsCount: 88,
            spotsLeft: 6,
            productUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanQuery)}`,
            source: 'Google Places'
          },
          {
            id: `gp-${cleanQuery.toLowerCase().replace(/[^a-z0-9]/g, '-')}-3`,
            productCode: `GP-${cleanQuery.toUpperCase().replace(/[^A-Z0-9]/g, '-')}-03`,
            title: `${cleanQuery} Rooftop Social & Evening Gathering`,
            description: `Sunset gathering spot for community members at ${cleanQuery}. Includes signature drink voucher and reserved seating.`,
            category: '🍷 Food & Drink',
            basePrice: 28,
            leaderMarkup: 15,
            promotedBy: 'more-community',
            provider: 'Google Places',
            duration: '2 hours',
            location: cleanQuery.includes(',') ? cleanQuery : `${cleanQuery}, South East`,
            image: 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=800&q=80',
            rating: 4.7,
            reviewsCount: 64,
            spotsLeft: 14,
            productUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanQuery)}`,
            source: 'Google Places'
          }
        ];
      }

      return NextResponse.json({
        status: 'success',
        isTestMode: !usedApi,
        query,
        count: googleResults.length,
        data: googleResults
      });
    }

    // Default fallback if unknown provider passed
    return NextResponse.json({
      status: 'success',
      query,
      count: 0,
      data: []
    });

  } catch (error) {
    console.error("Discovery API Error:", error?.message || error);
    return NextResponse.json({ 
      status: 'error', 
      message: 'Experiences discovery is temporarily unavailable.' 
    }, { status: 500 });
  }
}
