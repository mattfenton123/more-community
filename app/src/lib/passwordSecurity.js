/**
 * Free, privacy-preserving breached password check using the HaveIBeenPwned
 * Pwned Passwords k-Anonymity API. Only the first 5 hex characters of the
 * SHA-1 hash are sent over the network — the password itself never leaves
 * the user's browser.
 */

const MIN_PASSWORD_LENGTH = 8;

async function sha1HexUpper(input) {
  const encoded = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-1', encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export async function checkPasswordStrengthAndBreach(password) {
  const raw = String(password || '');
  if (raw.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      title: 'Password Too Short',
      message: `Please use at least ${MIN_PASSWORD_LENGTH} characters for your password.`,
      breachCount: 0,
    };
  }

  // Only run HIBP check when Web Crypto + fetch are available; fail-open on network errors/timeouts
  if (typeof crypto === 'undefined' || !crypto?.subtle || typeof fetch === 'undefined') {
    return { ok: true, breachCount: 0 };
  }

  try {
    const fullHash = await sha1HexUpper(raw);
    const prefix = fullHash.slice(0, 5);
    const suffix = fullHash.slice(5);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    let res;
    try {
      res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
        headers: { 'Add-Padding': 'true' },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) return { ok: true, breachCount: 0 };
    const text = await res.text();
    for (const line of text.split(/\r?\n/)) {
      const [hashSuffix, countStr] = line.split(':');
      if (hashSuffix && hashSuffix.trim().toUpperCase() === suffix) {
        const count = parseInt((countStr || '').trim(), 10) || 0;
        if (count > 0) {
          return {
            ok: false,
            title: 'Compromised Password Detected',
            message: `This password has appeared in known data breaches (${count.toLocaleString()} times). Please choose a stronger, unique password.`,
            breachCount: count,
          };
        }
      }
    }
  } catch {
    // Fail open if offline or HIBP times out
  }

  return { ok: true, breachCount: 0 };
}
