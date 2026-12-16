import dns from 'dns/promises';
import net from 'net';

const MAX_REDIRECTS = 2;
const DEFAULT_MAX_BYTES = 1024 * 1024; // 1 MB hard cap
const DEFAULT_TIMEOUT_MS = 6500;

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // Link-local & AWS/GCP metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateIpv6(ip) {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true; // Link-local
  if (lower.startsWith('ff')) return true; // Multicast
  const v4Mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Mapped) return isPrivateIpv4(v4Mapped[1]);
  return false;
}

export function isBlockedIp(ip) {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true;
}

export async function assertSafePublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Please enter a valid https:// web address.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only secure https:// links are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Links containing embedded credentials are not allowed.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Custom ports are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Local or internal hostnames are not allowed.');
  }

  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      throw new Error('Private or reserved IP addresses are not allowed.');
    }
    return parsed.toString();
  }

  let addresses = [];
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw new Error('Could not resolve that website address. Please check the URL and try again.');
  }

  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw new Error('Could not resolve that website address.');
  }
  for (const entry of addresses) {
    if (isBlockedIp(entry.address)) {
      throw new Error('That address points to a private network and cannot be fetched.');
    }
  }

  return parsed.toString();
}

export async function safeFetchPublicText(
  rawUrl,
  { maxBytes = DEFAULT_MAX_BYTES, timeoutMs = DEFAULT_TIMEOUT_MS, accept = 'text/calendar,text/html,application/json;q=0.9,*/*;q=0.8' } = {}
) {
  let currentUrl = await assertSafePublicUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'MoreCommunityEventImporter/1.0 (+https://www.morecommunity.app)',
          Accept: accept,
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop === MAX_REDIRECTS) {
          throw new Error('Too many redirects while fetching that URL.');
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await assertSafePublicUrl(nextUrl);
        continue;
      }

      if (!res.ok) {
        throw new Error(`That site returned HTTP ${res.status}. If it is behind a login or firewall, try pasting the event text or uploading a flyer screenshot instead.`);
      }

      const contentLength = Number(res.headers.get('content-length') || 0);
      if (contentLength > maxBytes) {
        throw new Error('That page is too large to import directly. Try pasting the event text or uploading a flyer instead.');
      }

      const reader = res.body?.getReader?.();
      if (!reader) {
        const text = await res.text();
        return { text: text.slice(0, maxBytes), contentType: res.headers.get('content-type') || '', finalUrl: currentUrl };
      }

      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
      }
      const text = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
      return { text, contentType: res.headers.get('content-type') || '', finalUrl: currentUrl };
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw new Error('Timed out waiting for that website (6.5s). Try pasting the text or uploading a flyer screenshot instead.', { cause: err });
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Could not fetch that URL.');
}
