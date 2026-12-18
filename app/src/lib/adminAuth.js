/**
 * Single source of truth for platform administrator email checks.
 * Supports extending via comma-separated PLATFORM_ADMIN_EMAILS env var on the server.
 */
const BASE_ADMIN_EMAILS = [
  'msf199@hotmail.com',
  'mattfenton123@gmail.com',
  'matthewfenton123@gmail.com',
  'matt@inspiredventures.co.uk',
  'alex@morecommunity.co.uk',
  'matt@morecommunity.app',
  'alex@morecommunity.app',
];

const ENV_EXTRA_EMAILS =
  typeof process !== 'undefined' && process.env?.PLATFORM_ADMIN_EMAILS
    ? String(process.env.PLATFORM_ADMIN_EMAILS)
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : [];

export const ADMIN_EMAILS = Array.from(new Set([...BASE_ADMIN_EMAILS, ...ENV_EXTRA_EMAILS]));

const ADMIN_EMAIL_SET = new Set(ADMIN_EMAILS);

export function isPlatformAdminEmail(email) {
  if (!email || typeof email !== 'string') return false;
  return ADMIN_EMAIL_SET.has(email.trim().toLowerCase());
}
