import type { Metadata, Viewport } from 'next';
import { Sofia_Sans, Sofia_Sans_Condensed } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from '@/components/site/Providers';
import './globals.css';

const text = Sofia_Sans({ subsets: ['latin'], variable: '--font-text', display: 'swap' });
const sign = Sofia_Sans_Condensed({ subsets: ['latin'], variable: '--font-sign', display: 'swap' });

// Vercel provides the live address at build time.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const SITE = host ? `https://${host}` : 'http://localhost:3000';

const description =
  'Play No-Limit Hold’em against four opponents with different habits. After every decision, see what it was worth and what they were likely to have.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Poker Trainer', template: '%s · Poker Trainer' },
  description,
  applicationName: 'Poker Trainer',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Poker Trainer' },
  openGraph: { title: 'Poker Trainer', description, type: 'website', siteName: 'Poker Trainer' },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#0F2C62',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${sign.variable}`}>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-chip focus:px-4 focus:py-2 focus:font-bold focus:text-ink"
        >
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
