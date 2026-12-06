import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimit } from '../../../../src/lib/rateLimit';

export const runtime = 'nodejs';
export const maxDuration = 30;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export async function POST(request) {
  try {
    // Require signed-in session so anonymous traffic cannot exhaust Gemini quota
    const authHeader = request.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return NextResponse.json(
        { error: 'Please sign in to use voice transcription.' },
        { status: 401 }
      );
    }

    const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(token);
    if (authErr || !authData?.user?.id) {
      return NextResponse.json(
        { error: 'Session expired. Please refresh and try again.' },
        { status: 401 }
      );
    }

    const rate = checkRateLimit(`ai_transcribe_${authData.user.id}`, 20, 60000);
    if (!rate.success) {
      return NextResponse.json(
        { error: 'Too many voice requests. Please wait a moment.' },
        { status: 429 }
      );
    }

    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '').trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Voice transcription is not configured on the server.' },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const audioFile = formData.get('audio');
    const contextHint = String(formData.get('context') || '').slice(0, 200);

    if (!audioFile || typeof audioFile.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'No audio recording received.' }, { status: 400 });
    }

    const arrayBuffer = await audioFile.arrayBuffer();
    if (arrayBuffer.byteLength === 0) {
      return NextResponse.json({ error: 'Audio recording was empty.' }, { status: 400 });
    }
    if (arrayBuffer.byteLength > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'Audio clip is too long (max 10MB).' }, { status: 413 });
    }

    // Normalise MIME type (strip codec parameters like ';codecs=opus' for Gemini inlineData)
    const rawMime = String(audioFile.type || 'audio/webm').split(';')[0].trim().toLowerCase();
    const supportedMimes = ['audio/webm', 'audio/mp4', 'audio/m4a', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/aac'];
    const mimeType = supportedMimes.includes(rawMime) ? rawMime : 'audio/webm';
    const base64Audio = Buffer.from(arrayBuffer).toString('base64');

    const promptText = `Transcribe this UK English voice message accurately into clean, natural text with proper punctuation and capitalisation.
${contextHint ? `Context hint (names/places that may be mentioned): ${contextHint}` : ''}
Rules:
- Return ONLY the exact spoken transcript, with no quotes, labels, timestamps, or commentary.
- Remove filler stutters only if clearly accidental, keeping the speaker's exact meaning.
- If the audio is silent or unintelligible, return an empty string.`;

    const models = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];
    let lastError = 'Could not transcribe audio.';

    for (const model of models) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const thinkingConfig = model.startsWith('gemini-3.8')
          ? { thinkingLevel: 'low' }
          : { thinkingLevel: 'minimal' };
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    { text: promptText },
                    { inlineData: { mimeType, data: base64Audio } },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 512,
                thinkingConfig,
              },
            }),
          }
        );

        if (res.ok) {
          const data = await res.json();
          const parts = data?.candidates?.[0]?.content?.parts || [];
          const transcript = parts
            .filter((p) => p && !p.thought && typeof p.text === 'string')
            .map((p) => p.text)
            .join('')
            .replace(/^["'`]+|["'`]+$/g, '')
            .trim();
          return NextResponse.json({
            success: true,
            text: transcript,
            modelUsed: model,
          });
        } else {
          const errText = await res.text().catch(() => '');
          lastError = `Gemini status ${res.status}: ${errText.slice(0, 120)}`;
        }
      } catch (err) {
        lastError = err?.name === 'AbortError' ? 'Voice transcription timed out' : (err?.message || lastError);
      } finally {
        clearTimeout(timer);
      }
    }

    return NextResponse.json({ error: lastError }, { status: 502 });
  } catch (err) {
    console.error('Voice transcribe error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to process voice recording.' },
      { status: 500 }
    );
  }
}
