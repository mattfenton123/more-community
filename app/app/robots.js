import { SITE_ORIGIN } from '../src/lib/eventLinks';

const DISALLOWED_PATHS = [
  '/api/',
  '/admin',
  '/dashboard',
  '/council-dashboard',
  '/chat',
  '/settings',
  '/notifications',
  '/profile',
  '/onboarding',
  '/my-communities',
  '/create-community',
  '/checkout',
  '/update-password',
  '/login',
  '/business-plan',
  '/business-plan.html',
  '/commercials',
  '/commercials.html',
  '/investor-deck',
  '/investor-deck.html',
  '/app-preview.html',
];

const PUBLIC_MACHINE_READABLE_PATHS = [
  '/',
  '/llms.txt',
  '/.well-known/mcp.json',
  '/api/mcp',
  '/api/public/',
  '/api/events/upcoming',
  '/api/communities/featured',
];

export default function robots() {
  const isNonProd =
    process.env.NEXT_PUBLIC_APP_ENV === 'staging' ||
    process.env.VERCEL_ENV === 'preview';

  if (isNonProd) {
    return {
      rules: [
        {
          userAgent: '*',
          disallow: '/',
        },
      ],
    };
  }

  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN).replace(/\/$/, '');

  return {
    rules: [
      {
        userAgent: '*',
        allow: PUBLIC_MACHINE_READABLE_PATHS,
        disallow: DISALLOWED_PATHS,
      },
      {
        userAgent: [
          'OAI-SearchBot',
          'ChatGPT-User',
          'Claude-SearchBot',
          'Claude-User',
          'PerplexityBot',
          'Google-Extended',
        ],
        allow: PUBLIC_MACHINE_READABLE_PATHS,
        disallow: DISALLOWED_PATHS,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
