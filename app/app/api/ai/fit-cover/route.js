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

const OUT_W = 1600;
const OUT_H = 900;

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

/**
 * Inspect the 4 corners of an image buffer to see whether it is a logo/flyer
 * sitting on a uniform solid background color (white, teal, forest green, etc.).
 */
async function detectUniformEdgeColor(inputBuffer) {
  try {
    const { data, info } = await sharp(inputBuffer)
      .resize(64, 64, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const px = (x, y) => {
      const idx = (y * info.width + x) * 3;
      return [data[idx], data[idx + 1], data[idx + 2]];
    };

    const samples = [
      px(2, 2),
      px(info.width - 3, 2),
      px(2, info.height - 3),
      px(info.width - 3, info.height - 3),
      px(Math.floor(info.width / 2), 2),
      px(Math.floor(info.width / 2), info.height - 3),
    ];

    const avg = [0, 1, 2].map((c) => Math.round(samples.reduce((s, p) => s + p[c], 0) / samples.length));
    const maxDrift = samples.reduce((mx, p) => {
      const d = Math.max(Math.abs(p[0] - avg[0]), Math.abs(p[1] - avg[1]), Math.abs(p[2] - avg[2]));
      return Math.max(mx, d);
    }, 0);

    if (maxDrift <= 22) {
      return { r: avg[0], g: avg[1], b: avg[2], alpha: 1 };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Deterministic Smart Auto-Fit using sharp (zero AI quota needed):
 * - For logos/graphics on solid backgrounds: centers artwork inside the 21:9 safe band on matching solid background.
 * - For photos: builds a soft horizon-matched blurred backdrop with the full sharp photo centered cleanly.
 */
async function buildSmartPadFallback(inputBuffer, uniformBg) {
  if (uniformBg) {
    // Center safely inside the 2.32:1 desktop header band (y: 108..792 at center 50%, center 450px)
    const maxW = 1320;
    const maxH = 610;
    const fitted = await sharp(inputBuffer)
      .resize(maxW, maxH, { fit: 'inside', withoutEnlargement: false })
      .toBuffer({ resolveWithObject: true });

    const left = Math.round((OUT_W - fitted.info.width) / 2);
    const top = Math.max(96, Math.round(OUT_H / 2 - fitted.info.height / 2));

    return sharp({
      create: {
        width: OUT_W,
        height: OUT_H,
        channels: 4,
        background: uniformBg,
      },
    })
      .composite([{ input: fitted.data, left, top }])
      .webp({ quality: 88 })
      .toBuffer();
  }

  // Photographic fallback: blurred ambient background + sharp centered photo
  const blurredBg = await sharp(inputBuffer)
    .resize(OUT_W, OUT_H, { fit: 'cover', position: 'center' })
    .blur(28)
    .modulate({ brightness: 0.82 })
    .toBuffer();

  const fg = await sharp(inputBuffer)
    .resize(OUT_W, OUT_H, { fit: 'inside', withoutEnlargement: false })
    .toBuffer({ resolveWithObject: true });

  const left = Math.round((OUT_W - fg.info.width) / 2);
  const top = Math.round((OUT_H - fg.info.height) / 2);

  return sharp(blurredBg)
    .composite([{ input: fg.data, left, top }])
    .webp({ quality: 88 })
    .toBuffer();
}

async function fitWithGeminiAI(apiKey, inlineImage, meta) {
  const models = [
    'gemini-nano-banana-2.1',
    'gemini-3.1-flash-image',
    'gemini-3.1-flash-lite-image',
    'gemini-3-pro-image',
  ];

  const shapeDesc =
    meta.ratio < 0.9
      ? 'vertical / portrait'
      : meta.ratio < 1.38
        ? 'square / tall'
        : meta.ratio > 2.15
          ? 'ultra-wide panoramic'
          : 'tightly framed';

  const bgHint = meta.uniformBg
    ? 'This looks like a logo, graphic, or flyer on a solid or clean background. Preserve every letter, logo shape, and badge 100% identically without distorting or redrawing text; simply extend the exact matching background color/texture to fill 16:9 with generous clean margins.'
    : 'If this is a photograph of people, dogs, or scenery, seamlessly outpaint and extend the natural surroundings (sky, trees, grass, room, water, lighting) outward to fill the 16:9 frame while keeping EVERY real person, face, expression, pet, and landmark 100% faithful and untouched.';

  const prompt = `Reframe and expand the attached ${shapeDesc} image into a crisp widescreen 16:9 cover image (${OUT_W}x${OUT_H}) so it looks clean on BOTH 16:9 mobile cards AND wider 21:9 desktop headers.

STRICT PRESERVATION RULES:
1. Keep every real person, face, pet, logo, badge, and headline word from the original image 100% faithful and recognizable. Never alter faces, invent extra people, misspell words, or warp logos.
2. Place the main subject, faces, and all important text comfortably inside the central 72% vertical safe band (leave clear breathing room at the very top and bottom edges so a wider 21:9 desktop header never slices off heads or lettering).
3. ${bgHint}
4. Do NOT add black bars, borders, watermarks, fake URLs, or new text that was not in the original image.
5. Output a single clean, natural, full-bleed 16:9 image.`;

  const inputPayload = [
    { type: 'text', text: prompt },
    { type: 'image', mime_type: inlineImage.mime_type, data: inlineImage.data },
  ];

  let lastError = null;
  let sawQuotaLimit = false;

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
        continue;
      }

      const extracted = extractBase64ImageFromInteraction(json);
      if (extracted?.data) {
        return { ...extracted, model };
      }
      lastError = 'No image returned by AI model';
    } catch (err) {
      lastError = err?.name === 'AbortError' ? `${model} timed out` : err?.message || 'AI network error';
    } finally {
      clearTimeout(timer);
    }
  }

  const err = new Error(lastError || 'AI auto-fit unavailable');
  if (sawQuotaLimit) err.isQuotaLimit = true;
  throw err;
}

export async function POST(request) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return NextResponse.json({ error: 'Please sign in to auto-fit cover images.' }, { status: 401 });
    }

    const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(token);
    if (authErr || !authData?.user?.id) {
      return NextResponse.json({ error: 'Session expired. Please refresh and try again.' }, { status: 401 });
    }
    const userId = authData.user.id;

    const rate = checkRateLimit(`ai_fit_cover_${userId}`, 10, 60000);
    if (!rate.success) {
      return NextResponse.json(
        { error: 'Too many auto-fit requests — please wait a few seconds.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawBase64 = String(body?.imageBase64 || '').trim();
    const preferSmartPad = body?.mode === 'smart_pad';

    if (!rawBase64) {
      return NextResponse.json({ error: 'Missing image data to auto-fit.' }, { status: 400 });
    }

    // Accept either raw base64 or full data URL
    const base64Body = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
    if (base64Body.length > 8 * 1024 * 1024) {
      return NextResponse.json({ error: 'Image is too large to auto-fit. Please try a smaller file.' }, { status: 413 });
    }

    const inputBuffer = Buffer.from(base64Body, 'base64');
    const metadata = await sharp(inputBuffer).metadata();
    const width = metadata.width || 0;
    const height = metadata.height || 0;
    if (!width || !height) {
      return NextResponse.json({ error: 'Could not read image dimensions.' }, { status: 400 });
    }

    const ratio = Number((width / height).toFixed(2));
    const uniformBg = await detectUniformEdgeColor(inputBuffer);

    // If caller explicitly chose instant Smart Pad, or if it's a clean solid-background logo
    // (where deterministic exact-color padding guarantees 100% zero logo/text distortion!), return instantly!
    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '').trim();
    const isSolidGraphic = Boolean(uniformBg) && body?.forceAi !== true;

    if (preferSmartPad || isSolidGraphic || !apiKey) {
      const paddedWebp = await buildSmartPadFallback(inputBuffer, uniformBg);
      return NextResponse.json({
        dataUrl: `data:image/webp;base64,${paddedWebp.toString('base64')}`,
        method: isSolidGraphic ? 'smart_logo_fit' : 'smart_pad',
        width: OUT_W,
        height: OUT_H,
        originalRatio: ratio,
      });
    }

    // Compress input cleanly to <=1024px JPEG for fast, crisp Gemini multimodal editing
    const preparedJpg = await sharp(inputBuffer)
      .rotate()
      .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer();

    try {
      const generated = await fitWithGeminiAI(
        apiKey,
        { mime_type: 'image/jpeg', data: preparedJpg.toString('base64') },
        { width, height, ratio, uniformBg }
      );

      const aiBuffer = Buffer.from(generated.data, 'base64');
      const finalWebp = await sharp(aiBuffer)
        .resize(OUT_W, OUT_H, { fit: 'cover', position: 'center' })
        .webp({ quality: 88 })
        .toBuffer();

      return NextResponse.json({
        dataUrl: `data:image/webp;base64,${finalWebp.toString('base64')}`,
        method: 'ai',
        model: generated.model,
        width: OUT_W,
        height: OUT_H,
        originalRatio: ratio,
      });
    } catch (aiErr) {
      // Graceful fallback: never fail a leader if Gemini is busy or rate-limited!
      console.warn('AI fit-cover falling back to deterministic smart pad:', aiErr?.message || aiErr);
      const fallbackWebp = await buildSmartPadFallback(inputBuffer, uniformBg);
      return NextResponse.json({
        dataUrl: `data:image/webp;base64,${fallbackWebp.toString('base64')}`,
        method: 'smart_pad_fallback',
        fallbackReason: aiErr?.isQuotaLimit ? 'AI busy — used instant Smart Fit' : 'Used instant Smart Fit',
        width: OUT_W,
        height: OUT_H,
        originalRatio: ratio,
      });
    }
  } catch (err) {
    console.error('AI fit-cover error:', err);
    await logServerError({
      source: 'ai_route',
      severity: 'error',
      route: '/api/ai/fit-cover',
      message: err?.message || 'AI fit-cover failed',
      stack: err?.stack || '',
    });
    return NextResponse.json(
      { error: err?.message || 'Could not auto-fit image right now.' },
      { status: 500 }
    );
  }
}
