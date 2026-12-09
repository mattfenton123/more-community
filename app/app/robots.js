import { SITE_ORIGIN } from '../src/lib/eventLinks';

export default function robots() {
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN).replace(/\/$/, '');

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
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
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
