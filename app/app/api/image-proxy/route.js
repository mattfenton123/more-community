import { NextResponse } from 'next/server';
import { assertSafePublicUrl } from '../../../src/lib/ssrfGuard';
import { checkRateLimit } from '../../../src/lib/rateLimit';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 12 * 1024 * 1024; // 12 MB safety cap
const MAX_REDIRECTS = 3;

// Strictly raster image MIME types only — NEVER allow image/svg+xml (prevents same-origin XSS)
const ALLOWED_RASTER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

/**
 * Verifies the leading magic bytes of the fetched buffer match a safe raster image format
 * so an attacker cannot smuggle HTML/SVG under a spoofed Content-Type: image/jpeg header.
 */
function detectSafeRasterMime(bytes) {
  if (!bytes || bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // GIF: GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // AVIF / HEIF: ....ftyp(avif|avis)
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
  }
  return null;
}

/**
 * Same-origin raster image proxy used strictly by ImageCropModal so remote club/event
 * cover photos hosted on external CDNs (e.g. icebreakers.uk, Squarespace, Wix)
 * load cleanly into HTML5 Canvas without CORS tainted-canvas errors.
 */
export async function GET(request) {
  try {
    const ip =
      request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'anon';
    const rl = checkRateLimit(`img_proxy_${ip}`, 45, 60000);
    if (!rl.success) {
      return NextResponse.json({ error: 'Too many image requests' }, { status: 429 });
    }

    // Reject direct top-level document / iframe navigations to prevent browser rendering abuse
    const fetchDest = String(request.headers.get('sec-fetch-dest') || '').toLowerCase();
    if (fetchDest === 'document' || fetchDest === 'iframe' || fetchDest === 'frame' || fetchDest === 'object') {
      return NextResponse.json({ error: 'Direct navigation not allowed' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const rawUrl = String(searchParams.get('url') || '').trim();
    if (!rawUrl) {
      return NextResponse.json({ error: 'Missing url parameter' }, { status: 400 });
    }

    let currentUrl;
    try {
      currentUrl = await assertSafePublicUrl(rawUrl);
    } catch (ssrfErr) {
      return NextResponse.json({ error: ssrfErr?.message || 'Disallowed URL' }, { status: 403 });
    }

    let upstream = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        upstream = await fetch(currentUrl, {
          signal: controller.signal,
          redirect: 'manual',
          headers: {
            Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif;q=0.8',
            'User-Agent': 'MoreCommunityImageCrop/1.0',
          },
        });
      } finally {
        clearTimeout(timer);
      }

      if (upstream.status >= 300 && upstream.status < 400) {
        const location = upstream.headers.get('location');
        if (!location || hop === MAX_REDIRECTS) {
          return NextResponse.json({ error: 'Too many redirects' }, { status: 400 });
        }
        try {
          const nextUrl = new URL(location, currentUrl).toString();
          currentUrl = await assertSafePublicUrl(nextUrl);
        } catch {
          return NextResponse.json({ error: 'Disallowed redirect host' }, { status: 403 });
        }
        continue;
      }
      break;
    }

    if (!upstream || !upstream.ok) {
      return NextResponse.json({ error: `Upstream returned ${upstream?.status || 502}` }, { status: 502 });
    }

    const rawMime = String(upstream.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    if (!ALLOWED_RASTER_MIME_TYPES.has(rawMime)) {
      return NextResponse.json({ error: 'Only raster images (JPEG, PNG, WebP, AVIF, GIF) are supported' }, { status: 415 });
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > MAX_BYTES) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    const sniffedMime = detectSafeRasterMime(new Uint8Array(buf));
    if (!sniffedMime) {
      return NextResponse.json({ error: 'Unsupported or invalid raster image payload' }, { status: 415 });
    }

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': sniffedMime,
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self'",
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err?.name === 'AbortError' ? 'Image fetch timed out' : 'Could not fetch image' },
      { status: 502 }
    );
  }
}
