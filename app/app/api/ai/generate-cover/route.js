import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { checkRateLimit } from '../../../../src/lib/rateLimit';

export const runtime = 'nodejs';
export const maxDuration = 60;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function sanitizeText(val, maxLen = 160) {
  return String(val || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function buildCoverPrompt({
  title,
  communityName,
  date,
  time,
  location,
  description,
  style = 'flyer',
  includeText = true,
  customPrompt = '',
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
    cleanExtra ? `Extra visual direction from organiser: ${cleanExtra}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const textDirective = includeText
    ? `TEXT ON IMAGE (must be crisp, legible, accurately spelled, and balanced inside a 16:9 widescreen hero frame with safe margins):
- Main headline: "${cleanTitle}"
${metaLine ? `- Smaller clean subtitle line: "${metaLine}"` : ''}
${cleanComm ? `- Subtle small host credit: "${cleanComm}"` : ''}
Do NOT add gibberish, extra fake URLs, QR codes, or watermarks.`
    : `NO TEXT AT ALL: Do not include any words, letters, logos, signs, or typography anywhere in the image.`;

  const styleDirections = {
    flyer: `Create a high-craft, print-quality modern UK indie event poster / flyer banner (16:9 widescreen landscape) for a real-life local community gathering.
Design aesthetic: tactile risograph / editorial poster craft (like a designer noticeboard poster in an independent British coffee shop or arts venue), bold balanced composition, warm terracotta/cream/forest/ink colour harmony, subtle paper grain, expressive illustration or atmospheric photo backdrop relevant to the event theme, with generous breathing room around the edges so nothing gets cropped in a 16:9 listing card.
${textDirective}`,

    photo: `Create a warm, natural, authentic candid editorial photograph (16:9 widescreen landscape) capturing the welcoming real-life atmosphere of this local UK community event.
Photography direction: natural golden-hour or soft daylight, genuine human warmth, shallow depth of field, rich realistic textures, Shot on 35mm film aesthetic — NOT stock-photo cheesy, NOT overly glossy AI-looking. Leave clean visual composition suitable for a hero banner.
${textDirective}`,

    illustrated: `Create a bespoke, warm modern British editorial illustration (16:9 widescreen landscape) for this local community event.
Art direction: charming screenprint / gouache / risograph illustration style, warm earthy and vibrant accents, rich storytelling details capturing the activity and welcoming local spirit, clean framing with safe margins for a 16:9 card.
${textDirective}`,

    minimal: `Create an ultra-clean, high-design minimalist typographic event banner (16:9 widescreen landscape).
Design aesthetic: Scandinavian / contemporary British design studio style, warm off-white or deep charcoal textured paper backdrop with tasteful geometric or botanical accent shapes, terracotta (#EB5738) and sage highlights, ultra-sharp editorial typography hierarchy, spacious margins so it looks crisp both as a small event card and a wide hero header.
${textDirective}`,
  };

  const chosenStyle = styleDirections[style] || styleDirections.flyer;
  return `${chosenStyle}\n\nEvent Details:\n${contextBlock}`;
}

function extractBase64ImageFromInteraction(data) {
  if (!data || typeof data !== 'object') return null;

  // 1. Convenience top-level field
  if (data.output_image?.data) {
    return {
      data: data.output_image.data,
      mimeType: data.output_image.mime_type || 'image/png',
    };
  }

  // 2. Outputs array
  if (Array.isArray(data.outputs)) {
    for (let i = data.outputs.length - 1; i >= 0; i--) {
      const item = data.outputs[i];
      if (item?.type === 'image' && item?.data) {
        return { data: item.data, mimeType: item.mime_type || 'image/png' };
      }
    }
  }

  // 3. Steps array (Interactions v1/v1beta standard shape)
  if (Array.isArray(data.steps)) {
    for (let i = data.steps.length - 1; i >= 0; i--) {
      const step = data.steps[i];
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

async function generateWithGeminiInteractions(apiKey, prompt) {
  const models = ['gemini-nano-banana-2.1', 'gemini-3.1-flash-lite-image'];
  let lastError = null;

  for (const model of models) {
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': '2026-05-20',
        },
        body: JSON.stringify({
          model,
          input: prompt,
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
        console.warn(`AI cover generation failed on ${model}:`, lastError);
        continue;
      }

      const extracted = extractBase64ImageFromInteraction(json);
      if (extracted?.data) {
        return { ...extracted, model };
      }
      lastError = 'No image returned by Gemini model';
    } catch (err) {
      lastError = err?.message || 'Network error contacting Gemini API';
      console.warn(`AI cover generation error on ${model}:`, lastError);
    }
  }

  throw new Error(lastError || 'Could not generate cover image right now.');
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
      title = '',
      communityName = '',
      date = '',
      time = '',
      location = '',
      description = '',
      style = 'flyer',
      includeText = true,
      customPrompt = '',
    } = body || {};

    if (!String(title || '').trim() && !String(customPrompt || '').trim()) {
      return NextResponse.json(
        { error: 'Add an event title (or describe the vibe) first so the AI knows what to design.' },
        { status: 400 }
      );
    }

    const prompt = buildCoverPrompt({
      title,
      communityName,
      date,
      time,
      location,
      description,
      style,
      includeText: Boolean(includeText),
      customPrompt,
    });

    const generated = await generateWithGeminiInteractions(apiKey, prompt);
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
      style,
    });
  } catch (err) {
    console.error('AI generate-cover error:', err);
    return NextResponse.json(
      { error: err?.message || 'Could not generate cover image. Please try again.' },
      { status: 500 }
    );
  }
}
