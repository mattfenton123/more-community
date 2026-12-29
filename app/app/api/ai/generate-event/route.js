import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { formatShareLocation } from '../../../../src/lib/location';
import { checkPersistentRateLimit } from '../../../../src/lib/rateLimit';
import { logServerError } from '../../../../src/lib/monitoring';

export const runtime = 'nodejs';
export const maxDuration = 45;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function sanitizePrompt(rawPrompt) {
  if (typeof rawPrompt !== 'string') return '';
  return rawPrompt
    .slice(0, 1200)
    .replace(/javascript:/gi, '')
    .replace(/data:/gi, '')
    .replace(/vbscript:/gi, '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .trim();
}

function resolveEventDate(prompt) {
  const lower = (prompt || '').toLowerCase();
  const now = new Date();
  const currentDay = now.getDay();

  if (lower.includes('tomorrow')) {
    return new Date(now.getTime() + 86400000).toISOString().split('T')[0];
  }

  const dayMap = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  };

  for (const [dayName, targetDay] of Object.entries(dayMap)) {
    if (lower.includes(dayName)) {
      let daysAhead = (targetDay - currentDay + 7) % 7;
      if (daysAhead === 0) daysAhead = 7;
      return new Date(now.getTime() + daysAhead * 86400000).toISOString().split('T')[0];
    }
  }

  if (lower.includes('weekend')) {
    let daysAhead = (6 - currentDay + 7) % 7;
    if (daysAhead === 0) daysAhead = 7;
    return new Date(now.getTime() + daysAhead * 86400000).toISOString().split('T')[0];
  }

  return new Date(now.getTime() + 4 * 86400000).toISOString().split('T')[0];
}

function resolveEventTime(prompt) {
  const lower = (prompt || '').toLowerCase();

  const timeRegex = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i;
  const match = lower.match(timeRegex);
  if (match) {
    let hours = parseInt(match[1], 10);
    const mins = match[2] || '00';
    const meridian = match[3] ? match[3].toLowerCase() : null;
    if (meridian === 'pm' && hours < 12) hours += 12;
    if (meridian === 'am' && hours === 12) hours = 0;
    if (hours >= 6 && hours <= 22) {
      return `${String(hours).padStart(2, '0')}:${mins}`;
    }
  }

  if (lower.includes('sunrise') || lower.includes('dawn') || lower.includes('early morning')) return '07:30';
  if (lower.includes('morning') || lower.includes('coffee') || lower.includes('stroll')) return '10:00';
  if (lower.includes('lunch') || lower.includes('noon') || lower.includes('midday')) return '12:30';
  if (lower.includes('afternoon')) return '14:30';
  if (lower.includes('sunset') || lower.includes('golden hour') || lower.includes('dusk')) return '18:00';
  if (lower.includes('evening') || lower.includes('pub') || lower.includes('drinks') || lower.includes('dinner')) return '18:30';

  return '10:00';
}

function prefilterCandidateEvents(prompt, candidateEvents = [], limit = 25) {
  if (!Array.isArray(candidateEvents) || candidateEvents.length <= limit) {
    return candidateEvents || [];
  }
  const q = String(prompt || '').toLowerCase();
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  const scored = candidateEvents.map((ev, idx) => {
    const haystack = [
      ev.title,
      ev.description,
      ev.location,
      ev.communityName,
      ev.category,
      Array.isArray(ev.vibeTags) ? ev.vibeTags.join(' ') : '',
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (String(ev.title || '').toLowerCase().includes(tok)) score += 6;
      else if (haystack.includes(tok)) score += 3;
    }
    // Mild recency preference so soonest events stay represented even on broad queries
    score += Math.max(0, 2 - idx * 0.04);
    return { ev, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.ev);
}

function extractJsonFromGeminiResponse(geminiData) {
  const parts = geminiData?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return null;

  // Skip internal thought parts returned by Gemini 3.x / 2.5 thinking models
  const rawText = parts
    .filter((p) => p && !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('')
    .trim();

  if (!rawText) return null;

  const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    return null;
  }
}

function getThinkingConfigForModel(model, preferredLevel = 'minimal') {
  // gemini-3.8-flash supports low|medium|high (minimal returns 400 error)
  if (model.startsWith('gemini-3.8')) {
    return { thinkingLevel: preferredLevel === 'minimal' ? 'low' : preferredLevel };
  }
  if (model.startsWith('gemini-3.')) {
    return { thinkingLevel: preferredLevel };
  }
  return undefined;
}

async function callGeminiJson({
  apiKey,
  models,
  systemDirective,
  contents,
  temperature = 0.7,
  maxOutputTokens = 4096,
  thinkingLevel = 'minimal',
  timeoutMs = 9000,
  totalBudgetMs = 15000,
}) {
  let lastError = null;
  const deadline = Date.now() + totalBudgetMs;
  for (const model of models) {
    const remainingMs = deadline - Date.now();
    if (remainingMs < 1500) {
      lastError = lastError || 'AI request timed out';
      break;
    }
    const effectiveTimeout = Math.min(timeoutMs, remainingMs);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), effectiveTimeout);
    try {
      const thinkingConfig = getThinkingConfigForModel(model, thinkingLevel);
      const generationConfig = {
        temperature,
        maxOutputTokens,
        responseMimeType: 'application/json',
        ...(thinkingConfig ? { thinkingConfig } : {}),
      };

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemDirective }] },
            contents,
            generationConfig,
          }),
        }
      );

      if (response.ok) {
        const geminiData = await response.json();
        const parsed = extractJsonFromGeminiResponse(geminiData);
        if (parsed && typeof parsed === 'object') {
          return { ok: true, model, parsed };
        }
        lastError = `${model} returned empty or non-JSON response`;
      } else {
        const errBody = await response.text().catch(() => '');
        console.error(`Gemini [${model}] status ${response.status}:`, errBody.slice(0, 400));
        lastError = `${model} returned HTTP ${response.status}`;
      }
    } catch (err) {
      const isTimeout = err?.name === 'AbortError';
      lastError = isTimeout ? `${model} timed out after ${Math.round(timeoutMs / 1000)}s` : (err?.message || 'Fetch error');
      console.warn(`Gemini [${model}] failed:`, lastError);
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, error: lastError || 'AI temporarily unavailable' };
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawPrompt = body.prompt || body.description || '';
    const prompt = sanitizePrompt(rawPrompt);
    const communityName = body.communityName || 'More Community';
    const communityLocation = body.communityLocation || '';
    const communityTags = Array.isArray(body.communityTags) ? body.communityTags : [];
    const mode = body.mode || 'full-event';

    if (!prompt.trim()) {
      return NextResponse.json({ error: 'Prompt or notes are required' }, { status: 400 });
    }

    // Auth: require signed-in session for leader/authoring modes; allow tight public rate-limited access only for 'match-events'
    const authHeader = request.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const clientIp =
      request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown-client';

    let authedUserId = null;
    if (token) {
      try {
        const authRes = await Promise.race([
          supabaseAdmin.auth.getUser(token),
          new Promise((resolve) => setTimeout(() => resolve({ data: null }), 5000)),
        ]);
        if (authRes?.data?.user?.id) authedUserId = authRes.data.user.id;
      } catch {}
    }

    if (mode !== 'match-events' && !authedUserId) {
      return NextResponse.json(
        { error: 'Please sign in to use the AI Assistant.' },
        { status: 401 }
      );
    }

    if (!authedUserId && mode === 'match-events' && prompt.length > 240) {
      return NextResponse.json(
        { error: 'Search query is too long. Please keep it under 240 characters.' },
        { status: 400 }
      );
    }

    const rateKey = authedUserId ? `ai_gen_user_${authedUserId}` : `ai_match_ip_${clientIp}`;
    const rate = await checkPersistentRateLimit(rateKey, authedUserId ? 18 : 6, 60000);
    if (!rate.success) {
      return NextResponse.json(
        { error: 'Too many AI requests. Please wait a moment before trying again.' },
        { status: 429 }
      );
    }

    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '').trim();
    const fastModels = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];
    const copilotModels = ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'];

    // ==============================================================
    // Mode 1: Multi-Turn Conversational Leader AI Assistant
    // ==============================================================
    if (mode === 'copilot-chat') {
      const loc = formatShareLocation(communityLocation, 'your area');
      const memberCount = Number(body.memberCount) || 12;
      const verifiedCount = Number(body.verifiedCount) || Math.max(1, Math.round(memberCount * 0.6));
      const upcomingEvents = Array.isArray(body.upcomingEvents) ? body.upcomingEvents.slice(0, 6) : [];
      const snapshot = body.communitySnapshot && typeof body.communitySnapshot === 'object' ? body.communitySnapshot : {};
      const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
      const today = new Date().toISOString().split('T')[0];

      const fallbackReply = buildConversationalCoPilotFallback({
        prompt,
        history,
        communityName,
        loc,
        communityTags,
        memberCount,
        verifiedCount,
        upcomingEvents,
        snapshot,
      });

      if (!apiKey) {
        return NextResponse.json({
          success: true,
          fallback: true,
          mode: 'smart-template',
          ...fallbackReply,
        });
      }

      const memberBreakdown = snapshot.memberBreakdown || {
        total: memberCount,
        verifiedLocals: verifiedCount,
        regulars3Plus: Math.max(0, Math.round(verifiedCount * 0.35)),
        quietNeverAttended: Math.max(0, memberCount - verifiedCount),
      };
      const pastEventsSummary = Array.isArray(snapshot.pastEventsSummary) ? snapshot.pastEventsSummary.slice(0, 5) : [];
      const activePolls = Array.isArray(snapshot.activePolls) ? snapshot.activePolls.slice(0, 4) : [];
      const recentFeedPosts = Array.isArray(snapshot.recentFeedPosts) ? snapshot.recentFeedPosts.slice(0, 4) : [];
      const currentGuidelines = Array.isArray(snapshot.guidelines) ? snapshot.guidelines.filter(Boolean) : [];
      const existingChannels = Array.isArray(snapshot.channels) ? snapshot.channels.slice(0, 12) : [];
      const cleanTags = communityTags.filter((t) => typeof t === 'string' && !t.startsWith('__cfg:'));

      const systemDirective = `You are "More AI", a warm, practical, conversational Community Assistant for the leader of "${communityName}" in ${loc}.
Today's date is ${today}.
Always refer to community members as "people" or "members" (never "locals").

REAL-TIME LIVE COMMUNITY DATA (use these exact live values when advising or editing):
- Community Name: ${communityName}
- Town / Location: ${loc}
- Category: ${snapshot.category || cleanTags[0] || 'Community Group'}
- Activity Tags: ${cleanTags.join(', ') || 'Community, social'}
- Meeting Cadence (activity_level): ${snapshot.activity_level || 'Active'}
- Cost / Pricing Display: ${snapshot.cost || 'Free'}
- Target Audience ("Who is it for?"): ${snapshot.target_audience || 'All welcome'}
- Monthly Supporter Subscription (£/mo): £${Number(snapshot.subscription_price || 0)}
- Visibility: ${snapshot.visibility || 'public'} (options: "public" | "private" | "invite-only")
- Group Toggles:
  * Require Member Approval (require_approval): ${Boolean(snapshot.require_approval)}
  * Accept Business/Workshop Pitches (accepts_pitches): ${snapshot.accepts_pitches !== false}
  * Carpool Ride-Sharing Enabled (allow_carpool): ${snapshot.allow_carpool !== false}
  * Allow +1 Guests (allow_guests): ${snapshot.allow_guests !== false}
  * Allow Sister Chapters (allow_chapters): ${snapshot.allow_chapters !== false}
- Links:
  * Website: ${snapshot.website || 'Not set'}
  * Instagram: ${snapshot.instagram_handle || 'Not set'}
  * WhatsApp Group: ${snapshot.whatsapp_group || 'Not set'}
- Current Community Bio: ${snapshot.description ? String(snapshot.description).slice(0, 600) : 'Not set yet'}
- Current Group Rules / Guidelines (${currentGuidelines.length}): ${currentGuidelines.length > 0 ? JSON.stringify(currentGuidelines) : 'None set yet'}
- Existing Chat Channels: ${existingChannels.length > 0 ? JSON.stringify(existingChannels) : 'General only'}
- Member Breakdown:
  * Total Members: ${memberBreakdown.total}
  * Verified Members (1+ event attended): ${memberBreakdown.verifiedLocals}
  * Regulars (3+ events — ideal Co-Leader candidates): ${memberBreakdown.regulars3Plus}
  * New Online Members (0 events attended yet): ${memberBreakdown.quietNeverAttended}
- Ticket Revenue: £${Number(snapshot.totalRevenue || 0)} all-time (£${Number(snapshot.monthRevenue || 0)} this month)
- Pending Admin Items: ${Number(snapshot.pendingProposalsCount || 0)} member event proposals, ${Number(snapshot.pendingPitchesCount || 0)} business/workshop pitches
- Upcoming Scheduled Events (with exact IDs for editing, cancelling, or sending reminders): ${upcomingEvents.length > 0 ? JSON.stringify(upcomingEvents) : 'NONE scheduled — high priority gap!'}
- Recent Past Events & Turnout: ${pastEventsSummary.length > 0 ? JSON.stringify(pastEventsSummary) : 'No past events recorded yet'}
- Active Community Polls: ${activePolls.length > 0 ? JSON.stringify(activePolls) : 'None active'}
- Recent Feed Posts: ${recentFeedPosts.length > 0 ? JSON.stringify(recentFeedPosts) : 'None yet'}

WHERE EVERY LAUNCHED ITEM APPEARS IN MORE COMMUNITY (always tell the leader clearly!):
- New Events ("events"): Published immediately to the ${communityName} Calendar, Public Events Discovery (/events), and Dashboard → Events tab.
- Edit or Cancel Existing Event ("event_update"): Updates (or cancels) that live event immediately across the Calendar, /events, and attendee passes.
- Event Attendee Reminder ("event_reminder"): Sends an instant In-App & Push notification reminder to every registered attendee of that event.
- Polls ("poll"): Published immediately to the top of the ${communityName} Page (Overview + Feed & Photos tab) AND notifies all ${memberBreakdown.total} members to vote.
- Announcements ("broadcast"): Published to the ${communityName} Feed & Photos tab (optionally pinned) AND notifies all members; WhatsApp & Instagram copy is ready to copy in 1 tap.
- Group Settings, Bio & Rules ("community_update"): Updates the public ${communityName} Page, join rules, visibility, links, pricing, and toggles immediately.
- New Chat Channel ("create_channel"): Creates a live channel inside the ${communityName} Community Chat (/chat) immediately.
- UK RAMS / Sponsor Pitches / Council Grants ("document"): Exportable documents ready to copy or download (.md).

HOW TO BE EXTRAORDINARILY USEFUL:
1. Be sharp, warm, specific to ${loc}, and reference the community's REAL numbers above. Keep "reply" concise (2-3 short paragraphs) and clearly mention what you drafted in the Draft Preview panel.
2. ALWAYS attach an executable "actionCard" whenever the leader asks to do ANY of the following:
   - Launch a single event or multi-week schedule -> "events"
   - Edit an existing upcoming event OR cancel an existing event -> "event_update" (MUST match an existing event's "id" from Upcoming Scheduled Events!)
   - Send a reminder to attendees of an upcoming event -> "event_reminder"
   - Create a poll / ask members to vote -> "poll"
   - Draft an announcement, re-engagement message, WhatsApp or Instagram post -> "broadcast"
   - Change ANY group setting, name, bio/description, rules/guidelines, location, category, cadence, cost, target audience, tags, visibility, links, monthly supporter price, or toggles -> "community_update"
   - Create a new Community Chat channel -> "create_channel"
   - Audit community health, diagnose low turnout, or ask "what should I do this week?" -> "audit"
   - Generate a UK Council RAMS, Local Business Sponsor Pitch, or UK Council/Lottery Grant -> "document"
3. NEVER STALL OR ASK CLARIFYING QUESTIONS BEFORE BUILDING THE CARD: Always immediately return a smart, pre-filled editable "actionCard" on your VERY FIRST reply so they can rename or tweak any field inline.
4. CRITICAL RULES PRESERVATION: When adding or tweaking a rule/guideline, ALWAYS include ALL existing Current Group Rules (${JSON.stringify(currentGuidelines)}) PLUS the new/edited rule inside "guidelines".
5. If the leader asks to tweak a previous draft, return the FULL updated "actionCard" immediately.
6. Always provide 3 crisp, high-value "suggestedReplies" (under 8 words each).

RETURN FORMAT:
Return ONLY a valid JSON object matching this exact structure:
{
  "reply": "Your conversational response (markdown bold/bullets allowed)...",
  "actionCard": null OR one of:
    - { "type": "events", "title": "Launch New Event", "events": [{ "weekLabel": "This Weekend", "title": "Event Title", "date": "YYYY-MM-DD", "time": "HH:MM", "location": "Specific venue in ${loc}", "description": "Warm description...", "maxCapacity": 25, "ticketPrice": 0, "requireApproval": false, "allowCarpool": true, "allowGuests": true }] }
    - { "type": "event_update", "title": "Update Existing Event", "eventId": "exact id", "eventTitle": "Current title", "action": "update" | "cancel", "changes": { "title": "...", "date": "YYYY-MM-DD", "time": "HH:MM", "location": "...", "description": "...", "maxCapacity": 25, "ticketPrice": 0, "requireApproval": false, "allowCarpool": true, "allowGuests": true } }
    - { "type": "event_reminder", "title": "Send Event Reminder", "eventId": "exact id", "eventTitle": "Event title", "message": "Warm reminder message..." }
    - { "type": "poll", "title": "Launch Community Poll", "question": "Short question?", "options": ["Option 1", "Option 2", "Option 3", "Option 4"] }
    - { "type": "broadcast", "title": "Announcement & Social Copy", "announcementTitle": "Short title with emoji", "inAppAnnouncement": "2-3 sentence feed announcement", "pinToTop": true, "whatsappCopy": "WhatsApp copy", "instagramCopy": "Instagram caption" }
    - { "type": "community_update", "title": "Group Settings & Rules Update", "name": "...", "description": "...", "guidelines": ["..."], "category": "...", "location_name": "...", "cost": "...", "target_audience": "...", "activity_level": "...", "tags": ["..."], "visibility": "public" | "private" | "invite-only", "subscription_price": 0, "whatsapp_group": "...", "instagram_handle": "...", "website": "...", "require_approval": false, "accepts_pitches": true, "allow_carpool": true, "allow_guests": true, "allow_chapters": true }
    - { "type": "create_channel", "title": "Create Chat Channel", "channelName": "e.g. carpool-chat", "channelType": "text" | "announcement" }
    - { "type": "audit", "title": "Community Health & Growth Plan", "summary": "2-sentence diagnosis", "metrics": [{ "label": "Activation Rate", "value": "58%", "status": "good" | "warn" | "action" }], "actions": [{ "title": "...", "reason": "...", "buttonLabel": "...", "prompt": "..." }] }
    - { "type": "document", "docType": "rams" | "sponsor" | "grant", "title": "Document Title", "document": "Full markdown document..." },
  "suggestedReplies": ["Follow-up prompt 1", "Follow-up prompt 2", "Follow-up prompt 3"]
}`;

      const contents = [
        ...history
          .filter((m) => {
            const msgText = m?.content ?? m?.text;
            return m && typeof msgText === 'string' && msgText.trim();
          })
          .map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: String(m.content ?? m.text).slice(0, 1500) }],
          })),
        { role: 'user', parts: [{ text: prompt }] },
      ];

      const aiRes = await callGeminiJson({
        apiKey,
        models: copilotModels,
        systemDirective,
        contents,
        temperature: 0.7,
        maxOutputTokens: 6144,
        thinkingLevel: 'low',
        timeoutMs: 14000,
      });

      if (aiRes.ok && aiRes.parsed?.reply) {
        return NextResponse.json({
          success: true,
          fallback: false,
          mode: 'gemini',
          modelUsed: aiRes.model,
          reply: aiRes.parsed.reply,
          actionCard: aiRes.parsed.actionCard || null,
          suggestedReplies:
            Array.isArray(aiRes.parsed.suggestedReplies) && aiRes.parsed.suggestedReplies.length > 0
              ? aiRes.parsed.suggestedReplies.slice(0, 3)
              : fallbackReply.suggestedReplies,
        });
      }

      return NextResponse.json({
        success: true,
        fallback: true,
        mode: 'smart-template',
        reason: aiRes.error || 'AI temporarily unavailable — switched to quick template.',
        ...fallbackReply,
      });
    }

    // ==============================================================
    // Mode 2: Member AI Event Matchmaker (/events)
    // Always load candidate upcoming public events server-side (never accept arbitrary client event arrays)
    // ==============================================================
    if (mode === 'match-events') {
      const todayIso = new Date().toISOString().split('T')[0];
      const { data: dbEventRows } = await supabaseAdmin
        .from('events')
        .select('id, title, date, time, location, ticket_price, description, status, communities(name, visibility, is_private, is_banned)')
        .eq('status', 'published')
        .gte('date', todayIso)
        .order('date', { ascending: true })
        .limit(120);

      const candidateEvents = (dbEventRows || [])
        .filter((e) => {
          const c = e.communities;
          if (!c) return true;
          if (c.is_banned || c.is_private) return false;
          if (c.visibility && c.visibility !== 'public') return false;
          return true;
        })
        .map((e) => ({
          id: e.id,
          title: e.title,
          communityName: e.communities?.name || '',
          date: e.date,
          time: e.time,
          location: e.location,
          ticketPrice: Number(e.ticket_price || 0),
          description: e.description || '',
        }));

      if (!apiKey || candidateEvents.length === 0) {
        const fallback = localSemanticMatch(prompt, candidateEvents);
        return NextResponse.json({
          success: true,
          fallback: true,
          mode: 'smart-template',
          ...fallback,
        });
      }

      // Pre-filter intelligently across ALL upcoming events (eliminates the old 15-event blind spot)
      const topCandidates = prefilterCandidateEvents(prompt, candidateEvents, 25);
      const eventSummaries = topCandidates.map((e) => ({
        id: e.id,
        title: e.title,
        communityName: e.communityName || '',
        date: e.date,
        time: e.time,
        location: e.location,
        price: e.ticketPrice || 0,
        description: (e.description || '').slice(0, 180),
      }));

      const today = new Date().toISOString().split('T')[0];
      const systemDirective = `You are the Event Finder for More Community — a platform connecting people in real life through local groups, workshops, socials, creative sessions, sports, talks, and outdoor meetups across the UK.
Today's date is ${today}.
Always refer to attendees as "people" (never "locals").

User query: "${prompt.trim()}"

Available Upcoming Events:
${JSON.stringify(eventSummaries, null, 2)}

TASK:
1. Select up to 3 events that GENUINELY match what the user is asking for (by activity, vibe, day/time, price, or town).
2. BE HONEST: If NO available events genuinely match the user's request (for example, they asked for "pottery class" or "board games" and none of the events are close), return an empty "recommendations" array [] and a warm, honest "summary" explaining that nothing like that is listed yet and suggesting they browse nearby upcoming events or propose one! NEVER force-recommend an unrelated event.
3. For each genuine match, write a warm 1-2 sentence explanation of WHY it fits them.

RETURN FORMAT:
Return ONLY a valid JSON object with:
- "summary": (string) 1-2 warm, honest sentences.
- "recommendations": [
    {
      "eventId": (string matching the event id),
      "matchReason": (string 1-2 personalized sentences),
      "highlightTag": (short tag matching the actual event, e.g. "☕ Coffee Social", "🎨 Creative", "🌅 Saturday Morning", "🐾 Dog Friendly", "🎟️ Free")
    }
  ]`;

      const aiRes = await callGeminiJson({
        apiKey,
        models: fastModels,
        systemDirective,
        contents: [{ role: 'user', parts: [{ text: `Find the best matching events for: "${prompt}"` }] }],
        temperature: 0.35,
        maxOutputTokens: 2048,
        thinkingLevel: 'minimal',
        timeoutMs: 11000,
      });

      if (aiRes.ok && aiRes.parsed) {
        return NextResponse.json({
          success: true,
          fallback: false,
          mode: 'gemini',
          modelUsed: aiRes.model,
          summary: aiRes.parsed.summary || 'Here are the best matches for you:',
          recommendations: Array.isArray(aiRes.parsed.recommendations) ? aiRes.parsed.recommendations : [],
        });
      }

      const fallback = localSemanticMatch(prompt, candidateEvents);
      return NextResponse.json({
        success: true,
        fallback: true,
        mode: 'smart-template',
        reason: aiRes.error,
        ...fallback,
      });
    }

    // ==============================================================
    // Mode 3: Expand Rough Notes into an Enticing Event Description
    // ==============================================================
    if (mode === 'expand-description') {
      if (!apiKey) {
        return NextResponse.json({
          success: true,
          fallback: true,
          mode: 'smart-template',
          reason: 'No GEMINI_API_KEY detected in server environment.',
          description: expandLocalBullets(prompt, communityName, communityLocation),
        });
      }

      const systemDirective = `You are an expert community event writer for "${communityName}"${communityLocation ? ` in ${communityLocation}` : ''}.
Transform raw host notes or rough bullet points into an enticing, warm, clear event description (whether it is a workshop, social, fitness session, creative meetup, talk, or walk).

GUIDELINES:
- Avoid generic clichés ("Whether you are a newcomer or regular...").
- Use "people" or "members" (never "locals").
- Keep ALL specific facts provided by the host (times, meeting spots, dogs, coffee, terrain, rules, costs).
- Format cleanly in markdown:
  1. A lively opening paragraph describing the spirit and vibe of the event.
  2. "**The Plan & Vibe:**" (what to expect, format, pace or skill level, accessibility).
  3. "**Meeting Point:**" (exact venue or landmark and how to spot the host).
  4. "**What to Bring:**" (bullet points tailored to the event type).
  5. "**Afterwards:**" (optional café, pub, or casual chat if applicable).

Return ONLY a valid JSON object with the single key "description" containing the markdown string.`;

      const aiRes = await callGeminiJson({
        apiKey,
        models: fastModels,
        systemDirective,
        contents: [
          { role: 'user', parts: [{ text: `Here are the host notes to expand and polish:\n\n${prompt}` }] },
        ],
        temperature: 0.75,
        maxOutputTokens: 3072,
        thinkingLevel: 'minimal',
        timeoutMs: 11000,
      });

      if (aiRes.ok && aiRes.parsed?.description) {
        return NextResponse.json({
          success: true,
          fallback: false,
          mode: 'gemini',
          modelUsed: aiRes.model,
          description: aiRes.parsed.description,
        });
      }

      return NextResponse.json({
        success: true,
        fallback: true,
        mode: 'smart-template',
        reason: aiRes.error || 'AI temporarily unavailable',
        description: expandLocalBullets(prompt, communityName, communityLocation),
      });
    }

    // ==============================================================
    // Mode 4: Full Event Quick-Fill Generation
    // ==============================================================
    if (!apiKey) {
      return NextResponse.json({
        success: true,
        fallback: true,
        mode: 'smart-template',
        reason: 'No GEMINI_API_KEY detected in server environment.',
        event: generateRichLocalEvent(prompt, communityName, communityLocation, communityTags),
      });
    }

    const today = new Date().toISOString().split('T')[0];
    const cleanTags = communityTags.filter((t) => typeof t === 'string' && !t.startsWith('__cfg:'));
    const systemDirective = `You are a thoughtful community event creator for "${communityName}"${communityLocation ? ` based in ${communityLocation}` : ''}${cleanTags.length ? ` (focus: ${cleanTags.join(', ')})` : ''}.
Today's date is ${today}.
Take a brief event idea or voice note and craft a complete, welcoming real-world community event (tailored to the actual activity — workshop, social, sport, creative meetup, talk, food/drink, or walk).
Write with warmth and clarity. Use "people" or "members" (never "locals").

RETURN ONLY a valid JSON object with these exact keys:
- "title": (string) A catchy, clear human title under 50 characters.
- "description": (string) Markdown description with:
  1. An inviting opening hook capturing the vibe.
  2. "**The Plan & Vibe:**" (what happens, format, skill level/accessibility).
  3. "**Meeting Point:**" (clear venue or landmark near ${communityLocation || communityName}).
  4. "**What to Bring:**" (bullet points tailored to this specific activity).
  5. "**Afterwards:**" (optional café, pub, or casual chat if applicable).
- "date": (string YYYY-MM-DD) Calculated relative to today (${today}).
- "time": (string HH:MM 24h format, e.g. "10:00", "18:30").
- "location": (string) A recognizable, specific meeting venue or landmark.
- "maxCapacity": (string number) Recommended attendee limit (e.g. "25" for socials, "16" for workshops).
- "ticketPrice": (string number) "0" for free events, or the price mentioned by the organiser.
- "vibeTags": (array of 3-4 short strings matching the event).
- "autoReminders": true,
- "autoFeedback": true`;

    const aiRes = await callGeminiJson({
      apiKey,
      models: fastModels,
      systemDirective,
      contents: [{ role: 'user', parts: [{ text: `Create an event from this idea:\n"${prompt}"` }] }],
      temperature: 0.75,
      maxOutputTokens: 3072,
      thinkingLevel: 'minimal',
      timeoutMs: 7500,
      totalBudgetMs: 14000,
    });

    if (aiRes.ok && aiRes.parsed) {
      return NextResponse.json({
        success: true,
        fallback: false,
        mode: 'gemini',
        modelUsed: aiRes.model,
        event: aiRes.parsed,
      });
    }

    return NextResponse.json({
      success: true,
      fallback: true,
      mode: 'smart-template',
      reason: aiRes.error || 'AI temporarily unavailable',
      event: generateRichLocalEvent(prompt, communityName, communityLocation, communityTags),
    });
  } catch (err) {
    console.error('AI generate-event error:', err);
    await logServerError({
      source: 'ai_route',
      severity: 'error',
      route: '/api/ai/generate-event',
      message: err?.message || 'AI generate-event failed',
      stack: err?.stack || '',
    });
    return NextResponse.json(
      { error: err?.message || 'Could not process AI request right now.' },
      { status: 500 }
    );
  }
}

function localSemanticMatch(prompt, candidateEvents = []) {
  if (!Array.isArray(candidateEvents) || candidateEvents.length === 0) {
    return {
      summary: 'No upcoming events match this exact search right now. Browse all upcoming events or suggest one to a group!',
      recommendations: [],
    };
  }

  const query = (prompt || '').trim().toLowerCase();
  const queryTokens = query.split(/[^a-z0-9]+/).filter((t) => t.length > 2);

  const isDog = /dog|pup|hound|canine/.test(query);
  const isCoffee = /coffee|cafe|café|tea|brew|brunch/.test(query);
  const isPub = /pub|pint|beer|drink|social|bar/.test(query);
  const isEvening = /sunset|evening|dusk|night/.test(query);
  const isMorning = /morning|early|sunrise|breakfast/.test(query);
  const isWeekend = /weekend|saturday|sunday|\bsat\b|\bsun\b/.test(query);
  const isSaturday = /saturday|\bsat\b/.test(query);
  const isSunday = /sunday|\bsun\b/.test(query);
  const isFree = /\bfree\b|no cost/.test(query);

  const scored = candidateEvents.map((event) => {
    let score = 0;
    const reasons = [];
    const tags = [];

    const title = (event.title || '').toLowerCase();
    const desc = (event.description || '').toLowerCase();
    const loc = (event.location || '').toLowerCase();
    const comm = (event.communityName || '').toLowerCase();
    const vibeTags = Array.isArray(event.vibeTags) ? event.vibeTags.map((v) => String(v).toLowerCase()) : [];
    const fullText = [title, desc, loc, comm, vibeTags.join(' ')].join(' ');

    queryTokens.forEach((token) => {
      if (title.includes(token)) score += 6;
      if (comm.includes(token)) score += 5;
      if (loc.includes(token)) score += 4;
      if (vibeTags.some((t) => t.includes(token))) score += 4;
      if (desc.includes(token)) score += 2;
    });

    if (event.date) {
      const d = new Date(`${event.date}T12:00:00`);
      const day = d.getDay();
      if (isSaturday && day === 6) {
        score += 6;
        reasons.push('takes place on Saturday');
        tags.push('📅 Saturday');
      } else if (isSunday && day === 0) {
        score += 6;
        reasons.push('takes place on Sunday');
        tags.push('📅 Sunday');
      } else if (isWeekend && (day === 0 || day === 6)) {
        score += 4;
        reasons.push('fits a weekend schedule');
        tags.push('🗓️ Weekend');
      }
    }

    if (event.time) {
      const hour = parseInt(String(event.time).split(':')[0], 10);
      if (!Number.isNaN(hour)) {
        if (isMorning && hour < 12) {
          score += 4;
          reasons.push('morning start');
          tags.push('☀️ Morning');
        }
        if (isEvening && hour >= 17) {
          score += 4;
          reasons.push('evening timing');
          tags.push('🌙 Evening');
        }
      }
    }

    if (isFree && Number(event.ticketPrice || 0) === 0) {
      score += 4;
      reasons.push('free to attend');
      tags.push('🎟️ Free');
    }
    if (isDog && (fullText.includes('dog') || fullText.includes('pup'))) {
      score += 7;
      reasons.push('dog friendly');
      tags.push('🐾 Dog Friendly');
    }
    if (isCoffee && (fullText.includes('coffee') || fullText.includes('cafe') || fullText.includes('café'))) {
      score += 6;
      reasons.push('includes coffee');
      tags.push('☕ Coffee');
    }
    if (isPub && (fullText.includes('pub') || fullText.includes('drink') || fullText.includes('social'))) {
      score += 6;
      reasons.push('relaxed social vibe');
      tags.push('🍻 Social');
    }

    const defaultReason =
      reasons.length > 0
        ? `Matches your search: ${reasons.join(', ')}.`
        : `Matches keywords in "${event.title}" in ${formatShareLocation(event.location, 'your area')}.`;

    const cleanTagLoc = formatShareLocation(event.location, '');
    const highlightTag = tags[0] || (cleanTagLoc ? `📍 ${cleanTagLoc.split(',')[0].trim()}` : '✨ Community Pick');

    return { event, score, matchReason: defaultReason, highlightTag };
  });

  const genuine = scored.filter((item) => item.score >= 3).sort((a, b) => b.score - a.score);
  if (genuine.length === 0) {
    return {
      summary: `No upcoming events closely match "${prompt}" just yet — try a broader search or browse everything coming up below.`,
      recommendations: [],
    };
  }

  const top = genuine.slice(0, 3);
  return {
    summary: `Found ${top.length} upcoming ${top.length === 1 ? 'event' : 'events'} matching your search:`,
    recommendations: top.map((item) => ({
      eventId: item.event.id,
      eventTitle: item.event.title,
      matchReason: item.matchReason,
      highlightTag: item.highlightTag,
    })),
  };
}

function expandLocalBullets(bullets, communityName, communityLocation = '') {
  const locBase = communityLocation || communityName || 'your area';
  const lines = (bullets || '')
    .split('\n')
    .map((l) => l.replace(/^[•\-*\d.]+\s*/, '').trim())
    .filter(Boolean);

  const lower = (bullets || '').toLowerCase();
  const isWalkPrompt = /\b(walk|hike|trail|stroll|ramble)\b/.test(lower);
  const hasDogs = lower.includes('dog') || lower.includes('pup');
  const hasCoffee = lower.includes('coffee') || lower.includes('cafe') || lower.includes('café');
  const hasPub = lower.includes('pub') || lower.includes('drink');

  let meetingPoint = `Main Entrance, ${locBase}`;
  let routeNotes = isWalkPrompt
    ? 'A gentle, conversational route suitable for all paces.'
    : 'A welcoming, well-paced session open to first-timers and regulars alike.';
  const kitNotes = isWalkPrompt
    ? ['Comfortable walking shoes', 'Water bottle', 'Weather-appropriate layers']
    : ['Just yourself and an open mind', 'Water bottle (optional)'];
  let socialNotes = hasCoffee
    ? 'Grabbing warm drinks and pastries at a nearby café afterwards.'
    : hasPub
      ? 'Wrapping up at a nearby pub for relaxed conversation.'
      : 'Casual post-event chat with fellow members.';

  lines.forEach((line) => {
    const l = line.toLowerCase();
    if (l.includes('meet') || l.includes('start') || l.includes('location') || l.includes('gate') || l.includes('car park') || l.includes('station')) {
      meetingPoint = line;
    } else if (l.includes('bring') || l.includes('wear') || l.includes('shoes') || l.includes('water') || l.includes('rain') || l.includes('jacket')) {
      kitNotes.push(line);
    } else if (l.includes('cafe') || l.includes('café') || l.includes('coffee') || l.includes('pub') || l.includes('social') || l.includes('drink')) {
      socialNotes = line;
    } else {
      routeNotes += ` ${line}.`;
    }
  });

  if (hasDogs) kitNotes.push('Dog lead & waste bags');
  const uniqueKit = Array.from(new Set(kitNotes));

  return `Join us for a friendly, welcoming community ${isWalkPrompt ? 'walk' : 'event'} in ${locBase}! Come step away from screens and meet great people in person.

**The Plan & Vibe:**
${routeNotes.trim()} First-timers are warmly welcomed!

**Meeting Point:**
📍 ${meetingPoint}. Look out for the host — we usually gather 5–10 minutes before start time.

**What to Bring:**
${uniqueKit.map((k) => `• ${k}`).join('\n')}

**Afterwards:**
${socialNotes} Everyone is invited to stay on!`;
}

function generateRichLocalEvent(prompt, communityName, communityLocation = '', communityTags = []) {
  const lower = (prompt || '').toLowerCase();
  const targetDate = resolveEventDate(prompt);
  const targetTime = resolveEventTime(prompt);
  const locBase = communityLocation || communityName || 'your area';
  const cleanTags = (communityTags || []).filter((t) => typeof t === 'string' && !t.startsWith('__cfg:'));

  const isWalkInput = /\b(walk|stroll|ramble|hike|trail)\b/.test(lower);
  const isWorkshop = /\b(workshop|craft|paint|draw|pottery|write|writing|learn|class)\b/.test(lower);
  const isCoffee = /\b(coffee|cafe|café|brunch|tea)\b/.test(lower);
  const isPub = /\b(pub|pint|drink|mixer|networking|quiz)\b/.test(lower);

  const title =
    prompt && prompt.length > 5 && prompt.length < 50
      ? prompt.charAt(0).toUpperCase() + prompt.slice(1)
      : isWorkshop
        ? `${communityName} Creative Workshop`
        : isCoffee
          ? `${communityName} Coffee & Chat`
          : isPub
            ? `${communityName} Evening Social`
            : isWalkInput
              ? `${communityName} Community Walk`
              : `${communityName} Gathering`;

  const vibes = [
    ...(cleanTags.slice(0, 2)),
    isWorkshop ? 'Creative' : isCoffee ? 'Coffee' : isPub ? 'Social' : isWalkInput ? 'Outdoors' : 'Community',
    'Beginner Friendly',
  ].slice(0, 4);

  const meetingSpot = `Main Venue / Meeting Point, ${locBase}`;
  const planLine = isWorkshop
    ? 'A relaxed, hands-on session where all skill levels are welcome.'
    : isWalkInput
      ? 'A friendly, conversational pace with plenty of time to chat.'
      : 'A welcoming, zero-pressure gathering designed to help people connect easily.';

  const kit = isWalkInput
    ? ['Comfortable footwear', 'Water bottle', 'Weather-appropriate layers']
    : ['Just yourself', 'Anything you’d like to share or bring along (optional)'];

  const description = `Join us for ${title} with ${communityName} in ${locBase}! A friendly, relaxed way to meet great people in person.

**The Plan & Vibe:**
${planLine} Coming solo for the first time? Let the host know when you arrive and we’ll introduce you right away.

**Meeting Point:**
📍 ${meetingSpot}. We gather 10 minutes before the start time.

**What to Bring:**
${kit.map((k) => `• ${k}`).join('\n')}

**Afterwards:**
Optional casual chat and refreshments afterwards — everyone is welcome to stay on!`;

  return {
    title,
    description,
    date: targetDate,
    time: targetTime,
    location: meetingSpot,
    maxCapacity: isWorkshop ? '16' : '25',
    ticketPrice: '0',
    vibeTags: vibes,
    autoReminders: true,
    autoFeedback: true,
  };
}

function getUpcomingWeekendDate(weeksOut = 1, dayOfWeek = 6) {
  const now = new Date();
  const curDay = now.getDay();
  let daysUntil = (dayOfWeek - curDay + 7) % 7;
  if (daysUntil === 0) daysUntil = 7;
  return new Date(now.getTime() + (daysUntil + (weeksOut - 1) * 7) * 86400000).toISOString().split('T')[0];
}

function buildFallbackFourWeekPlan(communityName, loc, tags = [], focus = '') {
  const lowerTags = (tags || []).map((t) => String(t).toLowerCase()).join(' ') + ' ' + String(focus).toLowerCase();
  const isOutdoor = /walk|hike|run|outdoor|trail|nature|dog|swim/.test(lowerTags);

  return [
    {
      weekLabel: 'Week 1 • Flagship Gathering',
      title: isOutdoor ? `${loc} Morning Trail Loop & Coffee` : `${communityName} Weekend Social & Welcome`,
      date: getUpcomingWeekendDate(1, 6),
      time: '10:00',
      location: `Main Meeting Point, ${loc}`,
      description: `Kick off the month with our flagship ${communityName} gathering in ${loc}! Welcoming for first-timers and regulars alike.`,
      maxCapacity: 25,
      ticketPrice: 0,
    },
    {
      weekLabel: 'Week 2 • Mid-Week Reset',
      title: isOutdoor ? 'Mid-Week Fresh Air Stroll & Chat' : 'Mid-Week Evening Check-In & Cuppa',
      date: getUpcomingWeekendDate(2, 3),
      time: '18:30',
      location: `Town Centre Venue, ${loc}`,
      description: `A relaxed 60-minute mid-week pause to step away from screens and catch up with people in ${loc}.`,
      maxCapacity: 20,
      ticketPrice: 0,
    },
    {
      weekLabel: 'Week 3 • Featured Session',
      title: isOutdoor ? 'Scenic Route & Bakery Stop' : `${communityName} Skill Share & Hangout`,
      date: getUpcomingWeekendDate(3, 0),
      time: '10:00',
      location: `Local Venue, ${loc}`,
      description: `Our Week 3 Sunday session in ${loc} — relaxed pace, friendly faces, and carpool seats available on the event page.`,
      maxCapacity: 25,
      ticketPrice: 0,
    },
    {
      weekLabel: 'Week 4 • End-of-Month Social',
      title: `${communityName} Monthly Social & Newcomer Welcome`,
      date: getUpcomingWeekendDate(4, 6),
      time: '10:30',
      location: `Independent Café, ${loc}`,
      description: `Our monthly social celebrating everyone who came out and welcoming new members attending their first event.`,
      maxCapacity: 30,
      ticketPrice: 0,
    },
  ];
}

function buildFallbackBroadcastCopy(goal, communityName, loc, memberCount, nextEventTitle, nextEventDate) {
  const g = String(goal || '').toLowerCase();
  if (g.includes('welcome') || g.includes('first')) {
    return {
      announcementTitle: `👋 Welcome to our newest ${communityName} members!`,
      inAppAnnouncement: `A huge welcome to everyone who joined ${communityName} in ${loc}! Our next session is "${nextEventTitle}" (${nextEventDate}) — first-timers are greeted at the meeting point 10 minutes early so nobody arrives alone.`,
      whatsappCopy: `*Welcome to our new faces in ${communityName}!* 👋✨\n\nWe're now *${memberCount} people strong* in ${loc}.\n\nOur next event is *${nextEventTitle}* (${nextEventDate}).\n\n🤝 *First-timer promise:* Zero pressure, and I'll meet you 10 mins early at the start point so you never walk in alone.\n\nRSVP here:\nhttps://www.morecommunity.app`,
      instagramCopy: `New to ${communityName} in ${loc}? Come join us in real life this week ✨\n\n📅 Next up: ${nextEventTitle} (${nextEventDate})\n🤝 First-timer friendly • Zero pressure\n\nLink in bio / More Community app to grab your spot!\n\n#${loc.replace(/[^a-zA-Z0-9]/g, '')} #MoreCommunity #RealLifeConnection`,
    };
  }
  return {
    announcementTitle: `🗓️ Next Up: ${nextEventTitle}`,
    inAppAnnouncement: `Our next ${communityName} event in ${loc} — "${nextEventTitle}" (${nextEventDate}) — is open for RSVPs! Grab your spot on the calendar and drop any questions in the event chat.`,
    whatsappCopy: `*Next Event Confirmed: ${nextEventTitle}* 🗓️✨\n\n📍 *Where:* ${loc}\n⏰ *When:* ${nextEventDate}\n\nRSVP your spot here:\nhttps://www.morecommunity.app`,
    instagramCopy: `Next up for ${communityName} in ${loc}: ${nextEventTitle} (${nextEventDate}) ✨\n\nCome join ${memberCount}+ members in person. First-timers always welcome!\n\n#${loc.replace(/[^a-zA-Z0-9]/g, '')} #MoreCommunity`,
  };
}

function buildFallbackProDocument({ docType, communityName, loc, memberCount, verifiedCount, eventsHosted, eventTitle, eventLocation, notes }) {
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  if (docType === 'rams') {
    return {
      title: `Risk Assessment (RAMS) — ${eventTitle}`,
      document: `# VENUE & ACTIVITY RISK ASSESSMENT (RAMS)\n**Community:** ${communityName} (${loc})\n**Event:** ${eventTitle}\n**Location:** ${eventLocation}\n**Date Prepared:** ${today}\n${notes ? `**Notes:** ${notes}\n` : ''}\n---\n\n## Key Hazards & Controls\n- **Slips, trips & venue layout:** Pre-session check by host; clear footwear/kit guidance on event page.\n- **Weather & environment:** Forecast checked 24h and 2h prior; dynamic postponement via in-app announcement if severe warnings apply.\n- **Medical & welfare:** Host carries charged phone, emergency contacts, and basic first-aid supplies.\n- **Safeguarding:** In-person verification before members offer carpools or 1:1 DMs; host greets newcomers 10 mins early.\n\n## Emergency Protocol\n1. Halt activity safely away from hazards.\n2. Call **999** / **112** and share exact location pin.\n3. Log any incident in the Leader Dashboard immediately afterwards.`,
    };
  }
  if (docType === 'grant') {
    return {
      title: `Community Wellbeing Grant Statement — ${communityName}`,
      document: `# COMMUNITY IMPACT & FUNDING STATEMENT\n**Group:** ${communityName} (${loc})\n**Date:** ${today}\n\n## Verified Impact\n- **Members:** ${memberCount} people\n- **Verified In-Person Attendees:** ${verifiedCount}\n- **Events Hosted:** ${eventsHosted}+\n\n${communityName} reduces social isolation and builds lasting in-person friendships in ${loc}.${notes ? ` ${notes}` : ''}`,
    };
  }
  return {
    title: `Local Business Partnership Proposal — ${communityName}`,
    document: `Subject: Partnering with ${communityName} (${memberCount} members in ${loc}) 🤝\n\nHi there,\n\nI lead **${communityName}** in ${loc} on More Community (${memberCount} members, ${verifiedCount} verified in-person attendees).${notes ? ` ${notes}` : ''}\n\nWe'd love to feature your business as a local partner with an exclusive perk for our members.\n\nWarm regards,\nLeader, **${communityName}**`,
  };
}

function buildConversationalCoPilotFallback({
  prompt,
  history = [],
  communityName,
  loc,
  communityTags = [],
  memberCount = 12,
  verifiedCount = 6,
  upcomingEvents = [],
  snapshot = {},
}) {
  const lower = String(prompt || '').toLowerCase();
  const nextEv = upcomingEvents[0] || null;
  const lastAssistantMsg = [...(history || [])].reverse().find((m) => m?.role === 'assistant');
  const memberBreakdown = snapshot.memberBreakdown || {
    total: memberCount,
    verifiedLocals: verifiedCount,
    regulars3Plus: Math.max(0, Math.round(verifiedCount * 0.35)),
    quietNeverAttended: Math.max(0, memberCount - verifiedCount),
  };

  if (lower.includes('audit') || lower.includes('health') || lower.includes('what should i do') || lower.includes('grow') || lower.includes('how are we doing')) {
    const activationPct = memberBreakdown.total > 0 ? Math.round((memberBreakdown.verifiedLocals / memberBreakdown.total) * 100) : 0;
    return {
      reply: `I've reviewed **${communityName}** using your live dashboard data.\n\nRight now **${activationPct}%** of your members (${memberBreakdown.verifiedLocals}/${memberBreakdown.total}) have attended in person, leaving **${memberBreakdown.quietNeverAttended} member${memberBreakdown.quietNeverAttended === 1 ? '' : 's'}** who joined online but haven't come to an event yet. Pick any action in the Draft Preview panel to get started.`,
      actionCard: {
        type: 'audit',
        title: `${communityName} Health & Growth Plan`,
        summary: `You have ${memberBreakdown.verifiedLocals} verified attendees and ${upcomingEvents.length} upcoming event(s) scheduled.`,
        metrics: [
          { label: 'In-Person Activation', value: `${activationPct}%`, status: activationPct >= 50 ? 'good' : 'warn' },
          { label: 'New Online Members', value: `${memberBreakdown.quietNeverAttended} people`, status: memberBreakdown.quietNeverAttended > 0 ? 'warn' : 'good' },
          { label: 'Upcoming Calendar', value: `${upcomingEvents.length} scheduled`, status: upcomingEvents.length >= 2 ? 'good' : 'action' },
        ],
        actions: [
          {
            title: upcomingEvents.length < 2 ? 'Fill Your Next 4 Weeks on the Calendar' : 'Host a Welcoming Social Meetup',
            reason: 'Groups with 3+ upcoming dates turn more newcomers into regulars.',
            buttonLabel: upcomingEvents.length < 2 ? 'Plan 4-Week Schedule' : 'Draft Welcome Event',
            prompt: upcomingEvents.length < 2
              ? `Plan our next 4 weeks of events in ${loc}.`
              : `Create a welcoming beginner-friendly event for ${communityName} in ${loc} this Sunday at 10:00 AM.`,
          },
          {
            title: 'Welcome Members Who Haven’t Attended Yet',
            reason: 'Reassuring newcomers they can arrive solo boosts first-time turnout.',
            buttonLabel: 'Draft Welcome Announcement',
            prompt: 'Draft a warm in-app announcement and WhatsApp message welcoming new members to their first event.',
          },
          {
            title: 'Let Members Vote on Next Event Time',
            reason: 'People who vote on a poll are far more likely to RSVP.',
            buttonLabel: 'Draft Live Poll',
            prompt: `Create a community poll asking members which day and time works best for our next event in ${loc}.`,
          },
        ],
      },
      suggestedReplies: ['Draft a welcome announcement', 'Plan our next 4 weeks of events', 'Update our group bio & rules'],
    };
  }

  if (lower.includes('channel') && (lower.includes('create') || lower.includes('add') || lower.includes('new') || lower.includes('make') || lower.includes('start'))) {
    const channelMatch = prompt.match(/(?:called|named|#)\s*["']?([a-zA-Z0-9\s-]{2,30})["']?/i);
    const rawName = channelMatch ? channelMatch[1].trim() : (lower.includes('carpool') ? 'carpool-rides' : lower.includes('announce') ? 'announcements' : 'members-lounge');
    const cleanChan = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'members-lounge';
    const isAnnouncement = lower.includes('announcement') || lower.includes('read-only') || lower.includes('leader only');
    return {
      reply: `I've drafted a new **#${cleanChan}** chat channel in the Draft Preview panel — review the name and type, then tap Create.`,
      actionCard: {
        type: 'create_channel',
        title: `Create #${cleanChan} Chat Channel`,
        channelName: cleanChan,
        channelType: isAnnouncement ? 'announcement' : 'text',
      },
      suggestedReplies: ['Make it announcements-only', 'Draft a welcome post', 'Check community health'],
    };
  }

  if ((lower.includes('remind') || lower.includes('reminder') || lower.includes('nudge')) && nextEv?.id) {
    return {
      reply: `I've prepared a reminder for **"${nextEv.title}"** in the Draft Preview panel — review or edit the message before sending.`,
      actionCard: {
        type: 'event_reminder',
        title: `Send Reminder — ${nextEv.title}`,
        eventId: nextEv.id,
        eventTitle: nextEv.title,
        message: `⏰ Quick reminder! "${nextEv.title}" is coming up${nextEv.date ? ` on ${nextEv.date}` : ''}${nextEv.time ? ` at ${nextEv.time}` : ''}${nextEv.location ? ` (${nextEv.location})` : ''}. Looking forward to seeing you there!`,
      },
      suggestedReplies: ['Mention what to bring', 'Edit this event time', 'Draft a WhatsApp reminder too'],
    };
  }

  if (
    nextEv?.id &&
    ((lower.includes('cancel') && (lower.includes('event') || lower.includes('meetup') || lower.includes('session'))) ||
      ((lower.includes('edit') || lower.includes('update') || lower.includes('move') || lower.includes('reschedule') || lower.includes('change')) &&
        (lower.includes('existing event') || lower.includes('next event') || lower.includes('next meetup') || lower.includes('upcoming event') || (nextEv.title && lower.includes(nextEv.title.toLowerCase().slice(0, 12))))))
  ) {
    const isCancel = lower.includes('cancel');
    const changes = {};
    if (!isCancel && /\b\d{1,2}(:\d{2})?\s*(am|pm)\b|morning|evening/i.test(prompt)) {
      changes.time = resolveEventTime(prompt);
    }
    return {
      reply: isCancel
        ? `I've loaded **"${nextEv.title}"** ready to cancel in the Draft Preview panel.`
        : `I've loaded **"${nextEv.title}"** into the Draft Preview panel so you can review and save your edits.`,
      actionCard: {
        type: 'event_update',
        title: isCancel ? `Cancel Event — ${nextEv.title}` : `Edit Event — ${nextEv.title}`,
        eventId: nextEv.id,
        eventTitle: nextEv.title,
        action: isCancel ? 'cancel' : 'update',
        changes,
      },
      suggestedReplies: ['Send a reminder to attendees', 'Draft a WhatsApp update', 'Check community health'],
    };
  }

  if (
    lower.includes('bio') ||
    lower.includes('description') ||
    lower.includes('guideline') ||
    lower.includes('rule') ||
    lower.includes('setting') ||
    lower.includes('visibility') ||
    lower.includes('private') ||
    lower.includes('approval') ||
    lower.includes('carpool') ||
    lower.includes('guest')
  ) {
    const existingRules = Array.isArray(snapshot.guidelines) ? snapshot.guidelines.filter(Boolean) : [];
    const updatedCard = {
      type: 'community_update',
      title: `Group Settings & Rules — ${communityName}`,
      guidelines: [...existingRules],
    };
    if ((lower.includes('rule') || lower.includes('guideline')) && (lower.includes('add') || lower.includes('new'))) {
      const ruleText = prompt.replace(/^(?:please\s+)?(?:add|include|create)\s+(?:a\s+)?(?:new\s+)?(?:club\s+|group\s+)?(?:rule|guideline)\s*(?:that\s*|saying\s*|:\s*)?/i, '').trim() || 'Be punctual, kind, and welcoming to first-timers.';
      updatedCard.guidelines = [...existingRules, ruleText.charAt(0).toUpperCase() + ruleText.slice(1)];
    }
    return {
      reply: `I've opened your **Group Settings & Rules** in the Draft Preview panel so you can edit and save live.`,
      actionCard: updatedCard,
      suggestedReplies: ['Add another group rule', 'Shorten our group bio', 'Check community health'],
    };
  }

  if (lower.includes('poll') || lower.includes('vote')) {
    return {
      reply: `I've drafted a poll for **${communityName}** in the Draft Preview panel — edit the options and tap Launch when ready.`,
      actionCard: {
        type: 'poll',
        title: `Community Poll for ${communityName}`,
        question: `Which slot works best for our next ${communityName} event?`,
        options: ['Saturday morning (10:00 AM)', 'Sunday morning (10:00 AM)', 'Weekday evening (6:30 PM)', 'Any of these work for me!'],
      },
      suggestedReplies: ['Draft a WhatsApp post for this poll', 'Create an event for Sunday 10am', 'Check community health'],
    };
  }

  if (lastAssistantMsg?.actionCard?.type === 'events' && (lower.includes('change') || lower.includes('tweak') || lower.includes('time'))) {
    const prevEvents = lastAssistantMsg.actionCard.events || [];
    const newTime = resolveEventTime(prompt);
    const touchesTime = /\b\d{1,2}(:\d{2})?\s*(am|pm)\b|morning|evening/i.test(prompt);
    return {
      reply: `I've updated the event draft for **${communityName}** in the Draft Preview panel.`,
      actionCard: {
        type: 'events',
        title: `Updated Draft for ${communityName}`,
        events: prevEvents.map((ev) => ({ ...ev, time: touchesTime ? newTime : ev.time })),
      },
      suggestedReplies: ['Draft a WhatsApp invite', 'Generate a risk assessment', 'Check community health'],
    };
  }

  if (lower.includes('4 week') || lower.includes('4-week') || lower.includes('month') || lower.includes('schedule') || lower.includes('plan')) {
    return {
      reply: `Here is a 4-week schedule draft for **${communityName}** in **${loc}** — edit any date or detail in the Draft Preview panel before publishing.`,
      actionCard: {
        type: 'events',
        title: `4-Week Schedule (${loc})`,
        events: buildFallbackFourWeekPlan(communityName, loc, communityTags, prompt),
      },
      suggestedReplies: ['Draft a WhatsApp announcement', 'Generate a risk assessment', 'Create a poll for members'],
    };
  }

  if (lower.includes('event') || lower.includes('meetup') || lower.includes('saturday') || lower.includes('sunday') || lower.includes('session')) {
    const singleEv = generateRichLocalEvent(prompt, communityName, loc, communityTags);
    return {
      reply: `I've drafted **"${singleEv.title}"** for **${singleEv.date} at ${singleEv.time}** in the Draft Preview panel.`,
      actionCard: {
        type: 'events',
        title: 'Ready-to-Publish Event Draft',
        events: [
          {
            weekLabel: 'Draft Event',
            title: singleEv.title,
            date: singleEv.date,
            time: singleEv.time,
            location: singleEv.location,
            description: singleEv.description,
            maxCapacity: Number(singleEv.maxCapacity) || 25,
            ticketPrice: Number(singleEv.ticketPrice) || 0,
          },
        ],
      },
      suggestedReplies: ['Change start time to 09:30', 'Draft a WhatsApp invite for this', 'Generate a risk assessment'],
    };
  }

  if (lower.includes('rams') || lower.includes('risk') || lower.includes('safety')) {
    const doc = buildFallbackProDocument({
      docType: 'rams',
      communityName,
      loc,
      memberCount,
      verifiedCount,
      eventsHosted: Math.max(1, upcomingEvents.length),
      eventTitle: nextEv?.title || `${communityName} Event`,
      eventLocation: nextEv?.location || loc,
      notes: prompt,
    });
    return {
      reply: `I've drafted a UK **Risk Assessment (RAMS)** for **${nextEv?.title || communityName}** in the Draft Preview panel.`,
      actionCard: { type: 'document', docType: 'rams', title: doc.title, document: doc.document },
      suggestedReplies: ['Add weather contingency notes', 'Draft a sponsor pitch', 'Check community health'],
    };
  }

  if (lower.includes('sponsor') || lower.includes('grant') || lower.includes('funding') || lower.includes('council')) {
    const isGrant = lower.includes('grant') || lower.includes('funding') || lower.includes('council');
    const doc = buildFallbackProDocument({
      docType: isGrant ? 'grant' : 'sponsor',
      communityName,
      loc,
      memberCount,
      verifiedCount,
      eventsHosted: Math.max(2, upcomingEvents.length),
      eventTitle: nextEv?.title || `${communityName} Event`,
      eventLocation: loc,
      notes: prompt,
    });
    return {
      reply: `I've drafted a **${isGrant ? 'Community Grant Statement' : 'Local Business Partnership Pitch'}** for **${communityName}** in the Draft Preview panel.`,
      actionCard: { type: 'document', docType: isGrant ? 'grant' : 'sponsor', title: doc.title, document: doc.document },
      suggestedReplies: ['Make it shorter & punchier', 'Draft a welcome announcement', 'Plan our next 4 weeks'],
    };
  }

  if (lower.includes('whatsapp') || lower.includes('broadcast') || lower.includes('announce') || lower.includes('welcome') || lower.includes('instagram')) {
    const copy = buildFallbackBroadcastCopy(
      prompt,
      communityName,
      loc,
      memberCount,
      nextEv?.title || 'our next event',
      nextEv?.date ? `${nextEv.date}${nextEv.time ? ' at ' + nextEv.time : ''}` : 'this weekend'
    );
    return {
      reply: `I've drafted your **In-App Announcement**, **WhatsApp message**, and **Instagram caption** in the Draft Preview panel.`,
      actionCard: { type: 'broadcast', ...copy },
      suggestedReplies: ['Make it shorter & friendlier', 'Create a poll for members', 'Plan our next 4 weeks'],
    };
  }

  return {
    reply: `I'm ready to help you run **${communityName}** (${memberCount} members, ${verifiedCount} verified in-person).\n\nYou can ask me to draft an event, plan your next 4 weeks, launch a poll, write an announcement, update group rules, or check how your group is doing.`,
    actionCard: null,
    suggestedReplies: ['Plan our next 4 weeks of events', 'Draft a welcome announcement', 'Check our community health'],
  };
}
