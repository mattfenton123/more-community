import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === 'production';

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"} https://js.stripe.com https://connect-js.stripe.com https://maps.googleapis.com https://maps.gstatic.com https://*.googleapis.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://maps.gstatic.com",
  "font-src 'self' data: https://fonts.gstatic.com https://maps.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "worker-src 'self' blob:",
  "connect-src 'self' data: blob: https://xasaxxjxxkdruuqbrcmf.supabase.co wss://xasaxxjxxkdruuqbrcmf.supabase.co https://cuionlopmtbjokejnzkj.supabase.co wss://cuionlopmtbjokejnzkj.supabase.co https://api.pwnedpasswords.com https://nominatim.openstreetmap.org https://router.project-osrm.org https://api.stripe.com https://connect-js.stripe.com https://r.stripe.com https://m.stripe.network https://maps.googleapis.com https://*.googleapis.com https://maps.gstatic.com https://*.gstatic.com https://fonts.googleapis.com https://fonts.gstatic.com https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://api.open-meteo.com https://photon.komoot.io",
  "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://checkout.stripe.com https://connect-js.stripe.com https://connect.stripe.com https://m.stripe.network https://www.google.com https://maps.google.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: path.join(__dirname, '..'),
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'i.pravatar.cc' },
      { protocol: 'https', hostname: 'xasaxxjxxkdruuqbrcmf.supabase.co' },
      { protocol: 'https', hostname: 'cuionlopmtbjokejnzkj.supabase.co' },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(self)' },
          { key: 'Content-Security-Policy', value: CONTENT_SECURITY_POLICY },
        ],
      },
      {
        source: '/profile/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/(business-plan|business-plan\\.html|commercials|commercials\\.html|investor-deck|investor-deck\\.html|app-preview\\.html)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
    ];
  },
  experimental: {
    optimizePackageImports: ['@phosphor-icons/react'],
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
  async rewrites() {
    return [
      {
        source: '/',
        destination: '/index.html',
      },
      {
        source: '/discover.html',
        destination: '/discover',
      },
      {
        source: '/about',
        destination: '/about.html',
      },
      {
        source: '/leaders',
        destination: '/leaders.html',
      },
      {
        source: '/tunbridge-wells',
        destination: '/tunbridge-wells.html',
      },
      {
        source: '/accelerator',
        destination: '/accelerator.html',
      },
      {
        source: '/hackathons',
        destination: '/hackathons.html',
      },
      {
        source: '/sponsorship',
        destination: '/sponsorship.html',
      },
      {
        source: '/yentw',
        destination: '/yentw.html',
      },
      {
        source: '/business-plan',
        destination: '/business-plan.html',
      },
      {
        source: '/commercials',
        destination: '/commercials.html',
      },
      {
        source: '/investor-deck',
        destination: '/investor-deck.html',
      },
      {
        source: '/a-z-challenge',
        destination: '/a-z-challenge.html',
      },
      {
        source: '/kent-adventures',
        destination: '/kent-adventures.html',
      },
      {
        source: '/mindful-miles',
        destination: '/mindful-miles.html',
      },
      {
        source: '/tw-creative-collective',
        destination: '/tw-creative-collective.html',
      },
      {
        source: '/tw-good-neighbours',
        destination: '/tw-good-neighbours.html',
      },
      {
        source: '/tw-interfaith-network',
        destination: '/tw-interfaith-network.html',
      },
      {
        source: '/tw-parkrun',
        destination: '/tw-parkrun.html',
      },
      {
        source: '/tw-ramblers',
        destination: '/tw-ramblers.html',
      },
      {
        source: '/tw-yoga-collective',
        destination: '/tw-yoga-collective.html',
      },
    ];
  },
};

export default nextConfig;


