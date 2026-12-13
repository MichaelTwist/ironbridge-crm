import type { Metadata, Viewport } from 'next';
import { Montserrat } from 'next/font/google';
import { cookies } from 'next/headers';
import { COMPANY_NAME, PRODUCT_NAME } from '@/lib/brand';
import { parseTheme, THEME_COOKIE } from '@/lib/theme';
import './globals.css';

// next/font downloads Montserrat (OFL) at build time and serves it from our own app, so browsers
// never call Google.
const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-montserrat',
  display: 'swap',
});

// Every page renders per request, so each response carries the proxy's fresh CSP nonce.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: PRODUCT_NAME,
  description: `${COMPANY_NAME}: contacts, engagements and diary.`,
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbfaf7' },
    { media: '(prefers-color-scheme: dark)', color: '#030812' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Light, dark or auto, chosen in the sidebar; set on the server so the page never flashes.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en-GB" className={montserrat.variable} data-theme={theme}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
