import { NextResponse } from 'next/server';
import { verifyAiRsvpToken } from '../../../../../src/lib/aiRsvpToken';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token') || '';
  const eventId = searchParams.get('eventId') || null;

  const result = verifyAiRsvpToken(token, eventId);
  if (!result.valid) {
    return NextResponse.json({ valid: false, error: result.error }, { status: 400 });
  }

  return NextResponse.json(
    {
      valid: true,
      prefill: result.data,
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
