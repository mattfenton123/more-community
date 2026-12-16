import '../src/index.css';
import { SITE_ORIGIN } from '../src/lib/eventLinks';
import ClientLayout from './ClientLayout';
import StagingBanner from '../src/components/StagingBanner';

const IS_NON_PROD =
  process.env.NEXT_PUBLIC_APP_ENV === 'staging' ||
  process.env.VERCEL_ENV === 'preview';

const DEFAULT_TITLE = 'More Community | Find Your People, Connect in Real Life';
const DEFAULT_DESCRIPTION =
  'More Community empowers local leaders and brings people together in the real world. Discover clubs, join in-person meetups, and experience the joy of shared passions. 100% free forever for community champions.';
const DEFAULT_OG_DESCRIPTION =
  'Discover local groups, join in-person meetups, and build genuine community where you live. Free tools for community leaders.';

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN),
  ...(IS_NON_PROD ? { robots: { index: false, follow: false, nocache: true } } : {}),
  title: DEFAULT_TITLE,
  description: DEFAULT_DESCRIPTION,
  verification: {
    google: 'WbvvGnku9EQ06yPmnF3vr_d0b_IVJX7ZqZhQF9j-Ps0',
  },
  openGraph: {
    siteName: 'More Community',
    title: DEFAULT_TITLE,
    description: DEFAULT_OG_DESCRIPTION,
    type: 'website',
    images: [
      {
        url: '/images/og-share.png',
        width: 1200,
        height: 630,
        alt: 'More Community Logo',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_OG_DESCRIPTION,
    images: ['/images/og-share.png'],
  },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon.ico' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180' },
    ],
  },
  manifest: '/manifest.json',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#121212',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('more_theme')||'dark';var eff=t==='system'?(window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):t;document.documentElement.setAttribute('data-theme',eff);if(localStorage.getItem('more_high_contrast')==='true')document.documentElement.setAttribute('data-high-contrast','true');var ts=localStorage.getItem('more_text_scale');if(ts==='large'||ts==='xlarge'){document.documentElement.setAttribute('data-text-scale',ts);document.documentElement.setAttribute('data-large-text','true');}else if(localStorage.getItem('more_large_text')==='true'){document.documentElement.setAttribute('data-text-scale','large');document.documentElement.setAttribute('data-large-text','true');}if(localStorage.getItem('more_reduce_motion')==='true')document.documentElement.setAttribute('data-reduce-motion','true');if(localStorage.getItem('more_extra_hints')==='true')document.documentElement.setAttribute('data-extra-hints','true');}catch(e){}})();`
          }}
        />
        <meta name="color-scheme" content="dark light" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="More" />
        <link rel="apple-touch-icon-precomposed" sizes="180x180" href="/apple-touch-icon-precomposed.png" />
        <link rel="alternate" type="text/markdown" href="/llms.txt" title="More Community AI & Machine-Readable Directory" />
        <link rel="alternate" type="application/json" href="/api/public/discovery" title="More Community Live Events & Communities JSON Feed" />
      </head>
      <body>
        <StagingBanner />
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  );
}
