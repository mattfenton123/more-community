import { NextResponse } from 'next/server';

const MAX_BYTES = 12 * 1024 * 1024; // 12 MB safety cap

function isBlockedHostname(hostname = '') {
  const h = String(hostname || '').trim().toLowerCase();
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '[::1]' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  // Block IPv4 private / loopback / link-local / metadata ranges
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  // Block IPv6 literals outright
  if (h.includes(':') || h.startsWith('[')) return true;
  return false;
}

/**
 * Same-origin image proxy used strictly by ImageCropModal so remote club/event
 * cover photos hosted on external CDNs (e.g. icebreakers.uk, Squarespace, Wix)
 * load cleanly into HTML5 Canvas without CORS tainted-canvas errors.
 */
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawUrl = String(searchParams.get('url') || '').trim();
    if (!rawUrl) {
      return NextResponse.json({ error: 'Missing url parameter' }, { status: 400 });
    }

    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return NextResponse.json({ error: 'Invalid URL' }, { status: 400 });
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return NextResponse.json({ error: 'Unsupported protocol' }, { status: 400 });
    }
    if (isBlockedHostname(parsed.hostname)) {
      return NextResponse.json({ error: 'Disallowed host' }, { status: 403 });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    let upstream;
    try {
      upstream = await fetch(parsed.toString(), {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
          'User-Agent': 'MoreCommunityImageCrop/1.0',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (!upstream.ok) {
      return NextResponse.json({ error: `Upstream returned ${upstream.status}` }, { status: 502 });
    }

    // Re-check final redirected URL host for SSRF safety
    if (upstream.url) {
      try {
        const finalParsed = new URL(upstream.url);
        if (isBlockedHostname(finalParsed.hostname)) {
          return NextResponse.json({ error: 'Disallowed redirect host' }, { status: 403 });
        }
      } catch {
        return NextResponse.json({ error: 'Invalid redirect URL' }, { status: 400 });
      }
    }

    const contentType = String(upstream.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      return NextResponse.json({ error: 'URL did not return an image' }, { status: 415 });
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > MAX_BYTES) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': contentType.split(';')[0] || 'image/jpeg',
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err?.name === 'AbortError' ? 'Image fetch timed out' : 'Could not fetch image' },
      { status: 502 }
    );
  }
}
