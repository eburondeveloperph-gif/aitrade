import type { Metadata, Viewport } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { Providers } from '@/components/Providers';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#0B0E14',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: 'TradeMaster AI',
  description:
    'Autonomous EUR/USD multi-agent copy-trading terminal with MetaTrader 5 integration, real-time risk protection, and institutional analytics.',
  openGraph: {
    title: 'TradeMaster AI',
    description:
      'Autonomous EUR/USD multi-agent copy-trading terminal with MetaTrader 5 integration, real-time risk protection, and institutional analytics.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TradeMaster AI',
    description:
      'Autonomous EUR/USD multi-agent copy-trading terminal with MetaTrader 5 integration, real-time risk protection, and institutional analytics.',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'TradeMaster',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${plusJakartaSans.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#0B0E14] text-[#E6EAF2] antialiased selection:bg-[#2962FF]/30 selection:text-white" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
