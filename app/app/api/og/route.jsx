import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { checkRateLimit } from '../../../src/lib/rateLimit';

export const runtime = 'nodejs';

const ALLOWED_OG_IMAGE_HOSTS = new Set([
  'xasaxxjxxkdruuqbrcmf.supabase.co',
  'cuionlopmtbjokejnzkj.supabase.co',
  'images.unsplash.com',
  'www.morecommunity.app',
  'dev.morecommunity.app',
  'morecommunity.app',
]);

try {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    ALLOWED_OG_IMAGE_HOSTS.add(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.toLowerCase());
  }
} catch {}

function getSafeOgImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) return null;
  if (rawUrl.includes('1544367567-0f2fcb009e0b')) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_OG_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Fetches any allowed remote cover photo (including WebP/AVIF/large uploads)
 * and normalizes it with Sharp into a 1200x630 JPEG data URI so Satori/next-og
 * always renders it cleanly (Satori silently drops real WebP images).
 */
async function fetchCoverAsDataUri(imageUrl) {
  if (!imageUrl) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(imageUrl, {
      signal: controller.signal,
      headers: { Accept: 'image/*' },
    });
    if (!res.ok) return null;
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > 12 * 1024 * 1024) return null;

    const arrayBuf = await res.arrayBuffer();
    if (!arrayBuf || arrayBuf.byteLength === 0 || arrayBuf.byteLength > 12 * 1024 * 1024) {
      return null;
    }

    const jpegBuf = await sharp(Buffer.from(arrayBuf))
      .rotate()
      .resize(1200, 630, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();

    return `data:image/jpeg;base64,${jpegBuf.toString('base64')}`;
  } catch (err) {
    console.warn('OG cover fetch/convert skipped:', err?.message || err);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(request) {
  try {
    const ip =
      request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'anon';
    const rate = checkRateLimit(`og_img_${ip}`, 30, 60_000);
    if (!rate.success) {
      return new Response('Too many requests', { status: 429, headers: { 'Retry-After': '60' } });
    }

    const { searchParams } = new URL(request.url);

    const title = (searchParams.get('title') || 'Find Your People, Connect in Real Life').slice(0, 120);
    const date = searchParams.get('date') ? searchParams.get('date').slice(0, 60) : null;
    const location = (searchParams.get('location') || '').slice(0, 80);
    const members = (searchParams.get('members') || searchParams.get('socialProof') || '').slice(0, 60);
    const community = (searchParams.get('community') || 'More Community').slice(0, 80);
    const invitedBy = (searchParams.get('invitedBy') || '').slice(0, 40);
    const type = searchParams.get('type') === 'community' ? 'community' : (date ? 'event' : 'community');
    const safeImageUrl = getSafeOgImageUrl(searchParams.get('image'));
    const coverDataUri = await fetchCoverAsDataUri(safeImageUrl);

    const topRightLabel = location ? location.split(',')[0].trim() : 'morecommunity.app';

    const pngResponse = new ImageResponse(
      (
        <div
          style={{
            height: '100%',
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundImage: 'linear-gradient(135deg, #12100E 0%, #241914 55%, #161412 100%)',
            fontFamily: 'sans-serif',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Event / Community Cover Photo (pre-converted to JPEG data URI via Sharp for 100% WebP/AVIF support) */}
          {coverDataUri && (
            <img
              src={coverDataUri}
              alt=""
              width="1200"
              height="630"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '1200px',
                height: '630px',
                objectFit: 'cover',
              }}
            />
          )}

          {/* Rich editorial gradient overlay */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundImage:
                'linear-gradient(to top, rgba(14, 12, 10, 0.92) 0%, rgba(14, 12, 10, 0.54) 50%, rgba(14, 12, 10, 0.28) 100%)',
            }}
          />

          {/* Top Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '44px 56px 0 56px',
              zIndex: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  fontSize: 38,
                  fontWeight: 900,
                  color: '#FFFFFF',
                  letterSpacing: '-0.04em',
                }}
              >
                <span>more</span>
                <span style={{ color: '#EB5738' }}>.</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  background: invitedBy ? 'rgba(16, 185, 129, 0.24)' : 'rgba(20, 16, 14, 0.62)',
                  border: invitedBy
                    ? '1px solid rgba(52, 211, 153, 0.5)'
                    : '1px solid rgba(235, 87, 56, 0.55)',
                  borderRadius: 999,
                  padding: '8px 18px',
                  color: invitedBy ? '#6EE7B7' : '#FF8A6B',
                  fontSize: 17,
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                }}
              >
                {!invitedBy && (
                  <span
                    style={{
                      width: '9px',
                      height: '9px',
                      borderRadius: '999px',
                      background: '#EB5738',
                      display: 'flex',
                    }}
                  />
                )}
                <span>{invitedBy ? `👋 ${invitedBy} invited you` : type === 'event' ? 'UPCOMING MEETUP' : 'LOCAL COMMUNITY'}</span>
              </div>
            </div>

            <div
              style={{
                color: '#E2E8F0',
                fontSize: 20,
                fontWeight: 600,
                letterSpacing: '0.01em',
              }}
            >
              {topRightLabel}
            </div>
          </div>

          {/* Bottom Content Block */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              padding: '0 56px 48px 56px',
              zIndex: 10,
            }}
          >
            {type === 'event' && community && (
              <div
                style={{
                  color: '#F27257',
                  fontSize: 24,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  marginBottom: 10,
                }}
              >
                {community}
              </div>
            )}

            <div
              style={{
                color: '#FFFFFF',
                fontSize: title.length > 42 ? 52 : title.length > 28 ? 60 : 68,
                fontWeight: 800,
                lineHeight: 1.1,
                marginBottom: 24,
                maxWidth: '1060px',
                letterSpacing: '-0.025em',
              }}
            >
              {title}
            </div>

            {/* Metadata + Smart Social Proof + CTA */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              {date && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'rgba(255, 255, 255, 0.14)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    borderRadius: 12,
                    padding: '9px 18px',
                    color: '#F8FAFC',
                    fontSize: 21,
                    fontWeight: 600,
                  }}
                >
                  <span>📅</span>
                  <span>{date}</span>
                </div>
              )}

              {location && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'rgba(255, 255, 255, 0.14)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    borderRadius: 12,
                    padding: '9px 18px',
                    color: '#F8FAFC',
                    fontSize: 21,
                    fontWeight: 600,
                  }}
                >
                  <span>📍</span>
                  <span>{location}</span>
                </div>
              )}

              {members && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'rgba(235, 87, 56, 0.25)',
                    border: '1px solid rgba(242, 114, 87, 0.5)',
                    borderRadius: 12,
                    padding: '9px 18px',
                    color: '#FFF7ED',
                    fontSize: 21,
                    fontWeight: 700,
                  }}
                >
                  <span>{members}</span>
                </div>
              )}

              <div
                style={{
                  marginLeft: 'auto',
                  display: 'flex',
                  alignItems: 'center',
                  background: 'linear-gradient(135deg, #EB5738, #D94628)',
                  borderRadius: 12,
                  padding: '10px 22px',
                  color: '#FFFFFF',
                  fontSize: 20,
                  fontWeight: 800,
                  boxShadow: '0 8px 24px rgba(235, 87, 56, 0.35)',
                }}
              >
                <span>{type === 'event' ? 'RSVP on More →' : 'Join on More →'}</span>
              </div>
            </div>
          </div>
        </div>
      ),
      {
        width: 1200,
        height: 630,
      }
    );

    // Convert uncompressed PNG (~800KB+) to optimized JPEG (~70-130KB) so WhatsApp
    // (which silently drops og:image thumbnails over ~300KB) and all social platforms display it reliably.
    const pngBuffer = Buffer.from(await pngResponse.arrayBuffer());
    const jpegBuffer = await sharp(pngBuffer)
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();

    return new Response(jpegBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
      },
    });
  } catch (e) {
    console.error('OG generation error:', e?.message || e);
    return new Response('Failed to generate OG image', { status: 500 });
  }
}
