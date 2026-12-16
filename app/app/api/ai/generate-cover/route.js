import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { checkRateLimit } from '../../../../src/lib/rateLimit';
import { logServerError } from '../../../../src/lib/monitoring';

export const runtime = 'nodejs';
export const maxDuration = 60;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const PALETTE_DIRECTIONS = {
  auto: '',
  terracotta: 'Colour palette: warm terracotta (#EB5738), soft cream paper, muted sage green, and rich espresso ink.',
  forest: 'Colour palette: deep British woodland forest green, warm antique gold/ochre, cream highlights, and charcoal ink.',
  coastal: 'Colour palette: sunlit coastal cobalt & slate blue, warm sand cream, seafoam mist, and crisp white.',
  midnight: 'Colour palette: atmospheric midnight navy & charcoal, warm amber lantern glow, soft violet/plum accents, and crisp cream typography.',
  berry: 'Colour palette: rich plum & raspberry berry tones, warm blush cream, soft coral highlights, and deep ink.',
  sunshine: 'Colour palette: cheerful golden marigold yellow, warm sky blue, crisp off-white, and bold ink contrast.',
};

function sanitizeText(val, maxLen = 160) {
  return String(val || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

const ALLOWED_REFERENCE_IMAGE_HOSTS = new Set([
  'xasaxxjxxkdruuqbrcmf.supabase.co',
  'cuionlopmtbjokejnzkj.supabase.co',
  'images.unsplash.com',
  'images.pexels.com',
  'lh3.googleusercontent.com',
  'upload.wikimedia.org',
  'www.morecommunity.app',
  'dev.morecommunity.app',
  'morecommunity.app',
  'ui-avatars.com',
]);

function isSafeExternalImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_REFERENCE_IMAGE_HOSTS.has(host);
  } catch {
    return false;
  }
}

async function fetchReferenceImageAsInline(rawUrl, { preserveAlpha = false } = {}) {
  let currentUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!isSafeExternalImageUrl(currentUrl)) return null;
  try {
    let res = null;
    for (let hop = 0; hop < 3; hop++) {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: { Accept: 'image/*' },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) return null;
        const resolved = new URL(loc, currentUrl).toString();
        if (!isSafeExternalImageUrl(resolved)) return null;
        currentUrl = resolved;
        continue;
      }
      break;
    }
    if (!res || !res.ok) return null;

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.startsWith('image/') && !contentType.includes('octet-stream')) {
      return null;
    }

    const arrayBuf = await res.arrayBuffer();
    if (!arrayBuf || arrayBuf.byteLength === 0 || arrayBuf.byteLength > 12 * 1024 * 1024) {
      return null;
    }

    const inputBuf = Buffer.from(arrayBuf);
    if (preserveAlpha) {
      const pngBuf = await sharp(inputBuf)
        .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
        .png()
        .toBuffer();
      return { mime_type: 'image/png', data: pngBuf.toString('base64') };
    }

    const jpgBuf = await sharp(inputBuf)
      .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 84 })
      .toBuffer();
    return { mime_type: 'image/jpeg', data: jpgBuf.toString('base64') };
  } catch (err) {
    console.warn('Could not fetch reference image for AI cover:', err?.message || err);
    return null;
  }
}

function buildUpdateDatePrompt({
  title,
  communityName,
  date,
  time,
  location,
  customPrompt = '',
}) {
  const cleanTitle = sanitizeText(title, 90) || 'Community Meetup';
  const cleanComm = sanitizeText(communityName, 70);
  const cleanDate = sanitizeText(date, 40);
  const cleanTime = sanitizeText(time, 30);
  const cleanLoc = sanitizeText(location, 70);
  const cleanExtra = sanitizeText(customPrompt, 200);

  const detailsParts = [];
  if (cleanDate) detailsParts.push(cleanDate);
  if (cleanTime) detailsParts.push(cleanTime);
  if (cleanLoc) detailsParts.push(cleanLoc);
  const metaLine = detailsParts.join(' · ');

  return `Edit the attached 16:9 event cover image for the next occurrence of this community event.

STRICT PRESERVATION RULES:
- Keep the EXACT same background artwork, photography/illustration, colour palette, typography style, layout structure, and logo/branding from the attached image.
- ONLY replace or update the event title, date, time, and location text so it accurately displays the new event details below.
- Remove any old dates, old days of the week, or old venue names from the original image so there are no duplicate or conflicting dates.
- Keep all text crisp, accurately spelled, and comfortably inside the central 75% safe area (leave the four outer corners clear for app badges).
- Do NOT add fake URLs, QR codes, or watermarks.

NEW EVENT DETAILS TO DISPLAY:
- Main headline: "${cleanTitle}"
${metaLine ? `- Subtitle / Date & Place: "${metaLine}"` : ''}
${cleanComm ? `- Host credit (if present in original): "${cleanComm}"` : ''}
${cleanExtra ? `- Extra tweak requested by organiser: ${cleanExtra}` : ''}`;
}

function buildCoverPrompt({
  title,
  communityName,
  date,
  time,
  location,
  description,
  style = 'flyer',
  palette = 'auto',
  includeText = true,
  customPrompt = '',
  hasStyleRef = false,
  hasLogoRef = false,
}) {
  const cleanTitle = sanitizeText(title, 90) || 'Community Meetup';
  const cleanComm = sanitizeText(communityName, 70);
  const cleanDate = sanitizeText(date, 40);
  const cleanTime = sanitizeText(time, 30);
  const cleanLoc = sanitizeText(location, 70);
  const cleanDesc = sanitizeText(description, 220);
  const cleanExtra = sanitizeText(customPrompt, 200);

  const detailsParts = [];
  if (cleanDate) detailsParts.push(cleanDate);
  if (cleanTime) detailsParts.push(cleanTime);
  if (cleanLoc) detailsParts.push(cleanLoc);
  const metaLine = detailsParts.join(' · ');

  const contextBlock = [
    `Event: "${cleanTitle}"`,
    cleanComm ? `Hosted by: "${cleanComm}"` : '',
    metaLine ? `When & Where: "${metaLine}"` : '',
    cleanDesc ? `Theme & vibe: ${cleanDesc}` : '',
    cleanExtra ? `House style / extra direction: ${cleanExtra}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const safeZoneRule = `SAFE-ZONE FRAMING (CRITICAL): Frame the hero subject and any typography comfortably within the middle 75% safe area of the 16:9 frame. Keep the four outer corners visually calm and free of important text or logos, because mobile app cards place small corner pills (e.g. Free / Date) over the outer corners.`;

  const textDirective = includeText
    ? `TEXT ON IMAGE (must be crisp, legible, accurately spelled, and centred inside the safe zone):
- Main headline: "${cleanTitle}"
${metaLine ? `- Smaller clean subtitle line: "${metaLine}"` : ''}
${cleanComm ? `- Subtle small host credit: "${cleanComm}"` : ''}
Do NOT add gibberish, extra fake URLs, QR codes, or watermarks.`
    : `NO TEXT AT ALL: Do not include any words, letters, signs, or typography anywhere in the image${hasLogoRef ? ' (except text already inside the attached group logo badge if applicable)' : ''}.`;

  const paletteLine = PALETTE_DIRECTIONS[palette] || '';

  const referenceDirectives = [];
  let nextImageIndex = 1;
  if (hasStyleRef) {
    referenceDirectives.push(
      `GROUP HOUSE STYLE REFERENCE (Attached Image ${nextImageIndex}): Match the overall visual identity, colour grading, texture/medium, lighting mood, and typography aesthetic of Image ${nextImageIndex} so this new cover looks unmistakably like part of the exact same community's event series. Create a fresh composition for this new event — do NOT copy old dates, old event titles, or unrelated text from Image ${nextImageIndex}.`
    );
    nextImageIndex += 1;
  }
  if (hasLogoRef) {
    referenceDirectives.push(
      `COMMUNITY LOGO / EMBLEM (Attached Image ${nextImageIndex}): Incorporate the group's exact emblem/logo from Image ${nextImageIndex} neatly and cleanly as a tasteful small badge (around 10–14% of image height) positioned cleanly inside the safe area (e.g. top-center above the headline or lower-center), keeping the logo faithful and undistorted.`
    );
  }

  const styleDirections = {
    flyer: `Create a high-craft, print-quality modern UK indie event poster / flyer banner (16:9 widescreen landscape) for a real-life local community gathering.
Design aesthetic: tactile risograph / editorial poster craft (like a designer noticeboard poster in an independent British coffee shop or arts venue), bold balanced composition, subtle paper grain, expressive illustration or atmospheric photo backdrop relevant to the event theme.`,

    photo: `Create a warm, natural, authentic candid editorial photograph (16:9 widescreen landscape) capturing the welcoming real-life atmosphere of this local UK community event.
Photography direction: natural golden-hour or soft daylight, genuine human warmth, shallow depth of field, rich realistic textures, shot on 35mm film aesthetic — NOT stock-photo cheesy, NOT overly glossy AI-looking.`,

    illustrated: `Create a bespoke, warm modern British editorial illustration (16:9 widescreen landscape) for this local community event.
Art direction: charming screenprint / gouache / risograph illustration style, rich storytelling details capturing the activity and welcoming local spirit.`,

    minimal: `Create an ultra-clean, high-design minimalist typographic event banner (16:9 widescreen landscape).
Design aesthetic: Scandinavian / contemporary British design studio style, textured paper backdrop with tasteful geometric or botanical accent shapes, ultra-sharp editorial typography hierarchy.`,
  };

  const chosenStyle = styleDirections[style] || styleDirections.flyer;
  return [
    chosenStyle,
    paletteLine,
    safeZoneRule,
    textDirective,
    ...referenceDirectives,
    `Event Details:\n${contextBlock}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function extractBase64ImageFromInteraction(data) {
  if (!data || typeof data !== 'object') return null;

  if (data.output_image?.data) {
    return {
      data: data.output_image.data,
      mimeType: data.output_image.mime_type || 'image/png',
    };
  }

  if (Array.isArray(data.outputs)) {
    for (let i = data.outputs.length - 1; i >= 0; i--) {
      const item = data.outputs[i];
      if (item?.type === 'image' && item?.data) {
        return { data: item.data, mimeType: item.mime_type || 'image/png' };
      }
    }
  }

  if (Array.isArray(data.steps)) {
    for (let i = data.steps.length - 1; i >= 0; i--) {
      const step = data.steps[i];
      if (step?.type === 'user_input' || step?.type === 'thought') continue;
      if (step?.type === 'image' && step?.data) {
        return { data: step.data, mimeType: step.mime_type || 'image/png' };
      }
      const contents = Array.isArray(step?.content)
        ? step.content
        : Array.isArray(step?.outputs)
          ? step.outputs
          : Array.isArray(step?.parts)
            ? step.parts
            : [];
      for (let j = contents.length - 1; j >= 0; j--) {
        const part = contents[j];
        if (part?.type === 'image' && part?.data) {
          return { data: part.data, mimeType: part.mime_type || 'image/png' };
        }
        if (part?.inline_data?.data || part?.inlineData?.data) {
          const inline = part.inline_data || part.inlineData;
          return { data: inline.data, mimeType: inline.mime_type || inline.mimeType || 'image/png' };
        }
      }
    }
  }

  return null;
}

async function generateWithGeminiInteractions(apiKey, prompt, referenceImages = []) {
  const models = [
    'gemini-nano-banana-2.1',
    'gemini-3.1-flash-image',
    'gemini-3.1-flash-lite-image',
    'gemini-3-pro-image',
  ];
  let lastError = null;
  let sawQuotaLimit = false;

  const validImages = (referenceImages || []).filter((img) => img && img.data && img.mime_type);
  const inputPayload =
    validImages.length > 0
      ? [
          { type: 'text', text: prompt },
          ...validImages.map((img) => ({
            type: 'image',
            mime_type: img.mime_type,
            data: img.data,
          })),
        ]
      : prompt;

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 22000);
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': '2026-05-20',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          input: inputPayload,
          store: false,
          response_format: {
            type: 'image',
            aspect_ratio: '16:9',
            image_size: '1K',
          },
        }),
      });

      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }

      if (!res.ok) {
        lastError = json?.error?.message || `Gemini API returned ${res.status}`;
        if (res.status === 429 || /rate limit|quota|resource_exhausted/i.test(lastError)) {
          sawQuotaLimit = true;
        }
        console.warn(`AI cover generation failed on ${model}:`, lastError);
        continue;
      }

      const extracted = extractBase64ImageFromInteraction(json);
      if (extracted?.data) {
        return { ...extracted, model };
      }
      lastError = 'No image returned by Gemini model';
    } catch (err) {
      lastError = err?.name === 'AbortError'
        ? `${model} timed out after 22s`
        : (err?.message || 'Network error contacting Gemini API');
      console.warn(`AI cover generation error on ${model}:`, lastError);
    } finally {
      clearTimeout(timer);
    }
  }

  const err = new Error(lastError || 'Could not generate cover image right now.');
  if (sawQuotaLimit) err.isQuotaLimit = true;
  throw err;
}

export async function POST(request) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return NextResponse.json({ error: 'Please sign in to generate an AI event cover.' }, { status: 401 });
    }

    const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(token);
    if (authErr || !authData?.user?.id) {
      return NextResponse.json({ error: 'Session expired. Please refresh and try again.' }, { status: 401 });
    }
    const userId = authData.user.id;

    // Rate limit: 8 cover generations per minute per authenticated user
    const rate = checkRateLimit(`ai_cover_${userId}`, 8, 60000);
    if (!rate.success) {
      return NextResponse.json(
        { error: 'You are generating covers quickly — please wait a few seconds and try again.' },
        { status: 429 }
      );
    }

    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '').trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: 'AI image generation is not configured yet (missing GEMINI_API_KEY).' },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const {
      mode = 'create',
      title = '',
      communityName = '',
      date = '',
      time = '',
      location = '',
      description = '',
      style = 'flyer',
      palette = 'auto',
      includeText = true,
      customPrompt = '',
      styleReferenceUrl = '',
      logoUrl = '',
      existingCoverUrl = '',
    } = body || {};

    const isUpdateDateMode = mode === 'update_date' && Boolean(existingCoverUrl);

    if (!isUpdateDateMode && !String(title || '').trim() && !String(customPrompt || '').trim()) {
      return NextResponse.json(
        { error: 'Add an event title (or describe the vibe) first so the AI knows what to design.' },
        { status: 400 }
      );
    }

    let prompt = '';
    const referenceImages = [];
    let usedStyleRef = false;
    let usedLogoRef = false;

    if (isUpdateDateMode) {
      const existingInline = await fetchReferenceImageAsInline(existingCoverUrl, { preserveAlpha: false });
      if (!existingInline) {
        return NextResponse.json(
          { error: 'Could not read the current cover image to update it. Try generating a fresh cover instead.' },
          { status: 400 }
        );
      }
      referenceImages.push(existingInline);
      prompt = buildUpdateDatePrompt({
        title,
        communityName,
        date,
        time,
        location,
        customPrompt,
      });
    } else {
      const [styleRefInline, logoInline] = await Promise.all([
        styleReferenceUrl ? fetchReferenceImageAsInline(styleReferenceUrl, { preserveAlpha: false }) : Promise.resolve(null),
        logoUrl ? fetchReferenceImageAsInline(logoUrl, { preserveAlpha: true }) : Promise.resolve(null),
      ]);

      if (styleRefInline) {
        referenceImages.push(styleRefInline);
        usedStyleRef = true;
      }
      if (logoInline) {
        referenceImages.push(logoInline);
        usedLogoRef = true;
      }

      prompt = buildCoverPrompt({
        title,
        communityName,
        date,
        time,
        location,
        description,
        style,
        palette,
        includeText: Boolean(includeText),
        customPrompt,
        hasStyleRef: usedStyleRef,
        hasLogoRef: usedLogoRef,
      });
    }

    const generated = await generateWithGeminiInteractions(apiKey, prompt, referenceImages);
    const rawBuffer = Buffer.from(generated.data, 'base64');

    // Optimize to crisp 16:9 WebP for fast listing cards & hero headers
    const webpBuffer = await sharp(rawBuffer)
      .resize(1376, 768, { fit: 'cover', position: 'center' })
      .webp({ quality: 88 })
      .toBuffer();

    const filePath = `${userId}/ai-covers/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.webp`;
    const userScopedDb = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const storageDb = supabaseServiceKey ? supabaseAdmin : userScopedDb;

    const { error: uploadErr } = await storageDb.storage
      .from('uploads')
      .upload(filePath, webpBuffer, {
        contentType: 'image/webp',
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Could not save generated cover: ${uploadErr.message}`);
    }

    const { data: pub } = storageDb.storage.from('uploads').getPublicUrl(filePath);
    if (!pub?.publicUrl) {
      throw new Error('Could not resolve public URL for generated cover.');
    }

    return NextResponse.json({
      url: pub.publicUrl,
      model: generated.model,
      mode: isUpdateDateMode ? 'update_date' : 'create',
      style,
      palette,
      usedStyleRef,
      usedLogoRef,
    });
  } catch (err) {
    console.error('AI generate-cover error:', err);
    const isQuota = Boolean(
      err?.isQuotaLimit || /rate limit|quota|resource_exhausted/i.test(String(err?.message || ''))
    );
    if (isQuota) {
      return NextResponse.json(
        {
          error:
            'AI cover generation has temporarily reached its daily quota. Please upload a cover photo directly or try again shortly.',
          code: 'AI_QUOTA_LIMIT',
        },
        { status: 429 }
      );
    }
    await logServerError({
      source: 'ai_route',
      severity: 'error',
      route: '/api/ai/generate-cover',
      message: err?.message || 'AI cover generation failed',
      stack: err?.stack || '',
    });
    return NextResponse.json(
      { error: err?.message || 'Could not generate cover image. Please try again.' },
      { status: 500 }
    );
  }
}
