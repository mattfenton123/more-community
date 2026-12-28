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

function expandIpv6Hextets(ip) {
  const clean = ip.split('%')[0].toLowerCase();
  // Convert trailing embedded IPv4 dotted-quad (e.g. ::ffff:127.0.0.1 or 64:ff9b::127.0.0.1) to two 16-bit hextets
  let normalized = clean;
  const v4Suffix = normalized.match(/^(.*):(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (v4Suffix) {
    const octets = v4Suffix[2].split('.').map(Number);
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
    const h1 = ((octets[0] << 8) | octets[1]).toString(16);
    const h2 = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${v4Suffix[1]}:${h1}:${h2}`;
  }
  const halves = normalized.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if (halves.length === 1 && missing !== 0) return null;
  if (halves.length === 2 && missing < 0) return null;
  const full = halves.length === 2 ? [...left, ...Array(missing).fill('0'), ...right] : left;
  if (full.length !== 8) return null;
  const nums = full.map((h) => parseInt(h, 16));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) return null;
  return nums;
}

function hextetsToIpv4(h1, h2) {
  return `${(h1 >> 8) & 0xff}.${h1 & 0xff}.${(h2 >> 8) & 0xff}.${h2 & 0xff}`;
}

function isPrivateIpv6(ip) {
  const h = expandIpv6Hextets(ip);
  if (!h) return true;
  const allZeroPrefix6 = h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0;
  // Unspecified (::) and Loopback (::1) in any representation (e.g. 0:0:0:0:0:0:0:1)
  if (allZeroPrefix6 && h[6] === 0 && (h[7] === 0 || h[7] === 1)) return true;
  // IPv4-compatible deprecated ::a.b.c.d
  if (allZeroPrefix6 && (h[6] !== 0 || h[7] > 1)) return isPrivateIpv4(hextetsToIpv4(h[6], h[7]));
  // IPv4-mapped ::ffff:0:0/96 (both dotted-quad and hex forms like ::ffff:7f00:1 or ::ffff:a9fe:a9fe)
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff) {
    return isPrivateIpv4(hextetsToIpv4(h[6], h[7]));
  }
  // IPv4-translated ::ffff:0:0:0/96
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0xffff && h[5] === 0) {
    return isPrivateIpv4(hextetsToIpv4(h[6], h[7]));
  }
  // NAT64 well-known 64:ff9b::/96 and local-use 64:ff9b:1::/48
  if (h[0] === 0x0064 && h[1] === 0xff9b) {
    if (h[2] === 0x0001) return true;
    if (h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) {
      return isPrivateIpv4(hextetsToIpv4(h[6], h[7]));
    }
  }
  // Discard-only 100::/64
  if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) return true;
  // 6to4 2002::/16 (embeds IPv4 in h[1], h[2])
  if (h[0] === 0x2002) return isPrivateIpv4(hextetsToIpv4(h[1], h[2]));
  // Teredo 2001:0000::/32 & Documentation 2001:db8::/32 & Benchmarking 2001:2::/48
  if (h[0] === 0x2001 && (h[1] === 0x0000 || h[1] === 0x0db8 || (h[1] === 0x0002 && h[2] === 0))) return true;
  // Unique local fc00::/7
  if ((h[0] & 0xfe00) === 0xfc00) return true;
  // Link-local fe80::/10 & deprecated site-local fec0::/10
  if ((h[0] & 0xffc0) === 0xfe80 || (h[0] & 0xffc0) === 0xfec0) return true;
  // Multicast ff00::/8
  if ((h[0] & 0xff00) === 0xff00) return true;
  return false;
}

export function isBlockedIp(ip) {
  const unbracketed = String(ip || '').replace(/^\[|\]$/g, '');
  const version = net.isIP(unbracketed);
  if (version === 4) return isPrivateIpv4(unbracketed);
  if (version === 6) return isPrivateIpv6(unbracketed);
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

  const rawHost = parsed.hostname.toLowerCase();
  const host = rawHost.replace(/^\[|\]$/g, '');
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
