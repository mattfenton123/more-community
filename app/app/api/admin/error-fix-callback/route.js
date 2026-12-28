import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ALERT_RECIPIENT = (process.env.ALERT_EMAIL || 'mattfenton123@gmail.com').trim();
const SENDER_EMAIL = process.env.RESEND_FROM_EMAIL || 'More Community <onboarding@resend.dev>';
const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
const ALLOWED_REPO = (process.env.GITHUB_AUTOFIX_REPO || 'mattfenton123/more-community').trim();

const ALLOWED_STATUSES = new Set(['running', 'pr_opened', 'merged', 'no_fix_needed', 'failed']);
const ADMIN_ALERT_USER_IDS = ['a31edbf0-db87-4a32-b108-c13d365adbf8'];

function getAdminDb() {
  if (!serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function safeTokenMatch(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function sanitizeRepoUrl(rawUrl) {
  const str = String(rawUrl || '').trim();
  const prefix = `https://github.com/${ALLOWED_REPO}/`;
  return str.startsWith(prefix) ? str.slice(0, 300) : null;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendAutoFixResultEmail({
  status,
  errorRow,
  prUrl,
  prNumber,
  runUrl,
  summary,
  holdReason,
  filesChanged,
  sensitiveTouched,
}) {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (!resendKey || !ALERT_RECIPIENT) return;

  const adminUrl = `${SITE_ORIGIN}/admin?tab=config#error-monitor`;

  const statusMeta =
    status === 'merged'
      ? {
          badge: `SHIPPED LIVE · PR${prNumber ? ` #${prNumber}` : ''} MERGED`,
          badgeBg: 'rgba(16, 185, 129, 0.2)',
          badgeColor: '#34d399',
          subject: `[More Auto-Fix] Shipped live (PR${prNumber ? ` #${prNumber}` : ''})${errorRow.route ? ` · ${errorRow.route}` : ''}`,
          heading: `Fix verified & shipped straight to live (PR${prNumber ? ` #${prNumber}` : ''})`,
        }
      : status === 'pr_opened'
      ? {
          badge: `HELD FOR REVIEW · DRAFT PR${prNumber ? ` #${prNumber}` : ''}`,
          badgeBg: 'rgba(245, 158, 11, 0.18)',
          badgeColor: '#fbbf24',
          subject: `[More Auto-Fix] Draft PR${prNumber ? ` #${prNumber}` : ''} ready to review${errorRow.route ? ` · ${errorRow.route}` : ''}`,
          heading: `Draft Fix PR${prNumber ? ` #${prNumber}` : ''} is ready to review on your phone`,
        }
      : status === 'no_fix_needed'
      ? {
          badge: 'TRIAGED · NO CODE EDIT NEEDED',
          badgeBg: 'rgba(148, 163, 184, 0.18)',
          badgeColor: '#cbd5e1',
          subject: `[More Auto-Fix] Triaged — no code change needed${errorRow.route ? ` · ${errorRow.route}` : ''}`,
          heading: 'Auto-fix triaged this error (no code edit made)',
        }
      : {
          badge: 'NEEDS MANUAL REVIEW',
          badgeBg: 'rgba(239, 68, 68, 0.18)',
          badgeColor: '#f87171',
          subject: `[More Auto-Fix] Needs manual review${errorRow.route ? ` · ${errorRow.route}` : ''}`,
          heading: 'Auto-fix could not produce a verified fix',
        };

  const primaryCta = prUrl
    ? `<a href="${escapeHtml(prUrl)}" style="display: inline-block; padding: 12px 20px; border-radius: 10px; background: #EB5738; color: #FFFFFF; font-weight: 700; font-size: 14px; text-decoration: none; margin-right: 10px; margin-bottom: 8px;">${
        status === 'merged' ? 'View Diff / 1-Tap Revert on GitHub &rarr;' : 'Review &amp; Merge PR on GitHub &rarr;'
      }</a>`
    : '';

  const secondaryCta = runUrl
    ? `<a href="${escapeHtml(runUrl)}" style="display: inline-block; padding: 11px 16px; border-radius: 10px; background: #26221E; border: 1px solid rgba(255,255,255,0.14); color: #F4F1EA; font-weight: 600; font-size: 13px; text-decoration: none; margin-right: 10px; margin-bottom: 8px;">View Run Log</a>`
    : '';

  const holdBanner =
    status === 'pr_opened' && (sensitiveTouched || holdReason)
      ? `<div style="padding: 12px 14px; border-radius: 10px; background: rgba(245, 158, 11, 0.16); border: 1px solid rgba(245, 158, 11, 0.45); color: #fcd34d; font-size: 13px; font-weight: 600; margin-bottom: 14px;">
          ⚠️ Held as Draft PR before going live: ${escapeHtml(
            holdReason || 'Sensitive files touched (Auth, Payments, Admin, or Security) — inspect carefully before merging.'
          )}
        </div>`
      : '';

  const filesHtml =
    Array.isArray(filesChanged) && filesChanged.length > 0
      ? `<div style="margin-bottom: 14px; font-size: 12px; color: #B8AFA4;">
          <strong style="color: #F4F1EA;">Files changed:</strong>
          <div style="margin-top: 6px; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11px; color: #D6CFC7; background: #0F0E0D; padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.08);">
            ${filesChanged.map((f) => escapeHtml(f)).join('<br/>')}
          </div>
        </div>`
      : '';

  const footerNote =
    status === 'merged'
      ? 'ESLint, Next.js production build, and Playwright E2E all passed 100% before merging to master. Vercel is deploying live now (~60s), and the error has been marked resolved so any recurrence triggers a fresh alert.'
      : prUrl
      ? 'No changes are live yet. Vercel will attach a live Preview URL to the PR so you can test on your phone before tapping Merge.'
      : 'No changes were pushed to production.';

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #141210; color: #F4F1EA; border-radius: 16px;">
      <div style="display: inline-block; padding: 4px 10px; border-radius: 999px; background: ${statusMeta.badgeBg}; color: ${statusMeta.badgeColor}; font-size: 11px; font-weight: 800; letter-spacing: 0.06em; margin-bottom: 10px;">
        ${escapeHtml(statusMeta.badge)}
      </div>
      <h2 style="margin: 0 0 12px; font-size: 19px; color: #FFFFFF;">
        ${escapeHtml(statusMeta.heading)}
      </h2>
      ${holdBanner}
      <div style="padding: 12px 14px; border-radius: 10px; background: #1E1B18; border: 1px solid rgba(255,255,255,0.1); margin-bottom: 14px;">
        <div style="font-size: 12px; color: #B8AFA4; margin-bottom: 4px;">
          Error (${escapeHtml(errorRow.source || 'unknown')}${errorRow.route ? ` · ${escapeHtml(errorRow.route)}` : ''})
        </div>
        <div style="font-size: 13px; font-weight: 700; color: #FFFFFF; word-break: break-word;">
          ${escapeHtml(errorRow.message || '')}
        </div>
      </div>
      ${
        summary
          ? `<div style="padding: 12px 14px; border-radius: 10px; background: #0F0E0D; border: 1px solid rgba(255,255,255,0.08); margin-bottom: 14px; font-size: 13px; line-height: 1.55; color: #E2DDD5; white-space: pre-wrap;">${escapeHtml(summary)}</div>`
          : ''
      }
      ${filesHtml}
      <div style="margin-top: 14px;">
        ${primaryCta}
        ${secondaryCta}
        <a href="${escapeHtml(adminUrl)}" style="display: inline-block; padding: 11px 16px; border-radius: 10px; background: #1E1B18; border: 1px solid rgba(255,255,255,0.12); color: #D6CFC7; font-weight: 600; font-size: 13px; text-decoration: none; margin-bottom: 8px;">Open /admin</a>
      </div>
      <p style="margin: 14px 0 0; font-size: 11px; color: #9C948B;">
        ${escapeHtml(footerNote)}
      </p>
    </div>
  `;

  try {
    const resend = new Resend(resendKey);
    await resend.emails.send({
      from: SENDER_EMAIL,
      to: ALERT_RECIPIENT,
      subject: statusMeta.subject,
      html,
    });
  } catch (mailErr) {
    console.warn('Auto-fix callback email skipped:', mailErr?.message || mailErr);
  }
}

export async function POST(req) {
  try {
    const expectedSecret = (process.env.AUTO_FIX_CALLBACK_SECRET || '').trim();
    if (!expectedSecret) {
      return NextResponse.json({ error: 'Callback secret not configured.' }, { status: 503 });
    }

    const authHeader = req.headers.get('authorization') || '';
    const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!safeTokenMatch(provided, expectedSecret)) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    const errorId = String(body.error_id || '').trim();
    const status = String(body.status || '').trim();
    if (!errorId || !ALLOWED_STATUSES.has(status)) {
      return NextResponse.json({ error: 'Invalid error_id or status.' }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ error: 'Database admin client unavailable.' }, { status: 503 });
    }

    const { data: row, error: fetchErr } = await db
      .from('app_error_logs')
      .select('id, source, severity, route, message, meta, resolved')
      .eq('id', errorId)
      .maybeSingle();

    if (fetchErr || !row) {
      return NextResponse.json({ error: 'Error log not found.' }, { status: 404 });
    }

    const prevMeta = row.meta && typeof row.meta === 'object' ? row.meta : {};
    const prevFix = prevMeta.auto_fix && typeof prevMeta.auto_fix === 'object' ? prevMeta.auto_fix : {};
    const nowIso = new Date().toISOString();

    const safePrUrl = sanitizeRepoUrl(body.pr_url);
    const safeRunUrl = sanitizeRepoUrl(body.run_url);
    const parsedPrNum =
      Number.isInteger(Number(body.pr_number)) && Number(body.pr_number) > 0
        ? Number(body.pr_number)
        : prevFix.pr_number || null;
    const safeBranch =
      typeof body.branch === 'string' && /^[A-Za-z0-9._/-]{1,120}$/.test(body.branch)
        ? body.branch
        : prevFix.branch || null;
    const safeSummary =
      typeof body.summary === 'string' ? body.summary.trim().slice(0, 1200) : prevFix.summary || null;
    const safeHoldReason =
      typeof body.hold_reason === 'string' && body.hold_reason.trim()
        ? body.hold_reason.trim().slice(0, 300)
        : null;
    const safeFiles = Array.isArray(body.files_changed)
      ? body.files_changed
          .map((f) => String(f || '').trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 10)
      : prevFix.files_changed || [];
    const sensitiveTouched = Boolean(body.sensitive_touched);

    const nextFix = {
      ...prevFix,
      status,
      updated_at: nowIso,
      merged_at: status === 'merged' ? nowIso : prevFix.merged_at || null,
      run_url: safeRunUrl || prevFix.run_url || null,
      pr_url: safePrUrl || (status === 'pr_opened' || status === 'merged' ? prevFix.pr_url : null),
      pr_number: status === 'pr_opened' || status === 'merged' ? parsedPrNum : prevFix.pr_number || null,
      branch: safeBranch,
      summary: safeSummary,
      hold_reason: status === 'pr_opened' ? safeHoldReason : null,
      files_changed: safeFiles,
      sensitive_touched: sensitiveTouched,
    };

    const updatePayload = {
      meta: {
        ...prevMeta,
        auto_fix: nextFix,
      },
    };

    // Auto-resolve once a verified fix is merged live so any future regression triggers a fresh alert
    if (status === 'merged') {
      updatePayload.resolved = true;
      updatePayload.resolved_at = nowIso;
      updatePayload.resolved_by = parsedPrNum ? `auto-fix-pr-#${parsedPrNum}` : 'auto-fix-pr';
    }

    const { error: updateErr } = await db
      .from('app_error_logs')
      .update(updatePayload)
      .eq('id', row.id);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    if (status === 'merged' || status === 'pr_opened' || status === 'no_fix_needed' || status === 'failed') {
      await sendAutoFixResultEmail({
        status,
        errorRow: row,
        prUrl: safePrUrl,
        prNumber: parsedPrNum,
        runUrl: safeRunUrl || prevFix.run_url || null,
        summary: safeSummary,
        holdReason: safeHoldReason,
        filesChanged: safeFiles,
        sensitiveTouched,
      });

      try {
        const { data: adminUsers } = await db
          .from('users')
          .select('id')
          .or(`role.eq.Admin,id.in.(${ADMIN_ALERT_USER_IDS.join(',')})`)
          .limit(10);
        const recipientIds = [...new Set((adminUsers || []).map((u) => u.id).filter(Boolean))];
        if (recipientIds.length > 0) {
          const notifTitle =
            status === 'merged'
              ? `🚀 Auto-Fix Shipped Live${parsedPrNum ? ` (PR #${parsedPrNum})` : ''}`
              : status === 'pr_opened'
              ? `🔧 Draft Fix PR${parsedPrNum ? ` #${parsedPrNum}` : ''} Held for Review`
              : status === 'no_fix_needed'
              ? '✅ Error Triaged (No Code Fix Needed)'
              : '⚠️ Auto-Fix Needs Manual Review';
          await db.from('notifications').insert(
            recipientIds.map((uid) => ({
              user_id: uid,
              type: 'alert',
              title: notifTitle,
              message: (safeSummary || row.message || '').slice(0, 160),
              link: '/admin?tab=config#error-monitor',
              is_read: false,
            }))
          );
        }
      } catch {}
    }

    return NextResponse.json({ ok: true, status });
  } catch (err) {
    console.error('error-fix-callback failure:', err?.message || err);
    return NextResponse.json({ error: 'Callback failed.' }, { status: 500 });
  }
}
