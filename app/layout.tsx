import './globals.css';
import './studio.css';
import './guide.css';
import './theme.css';
import './guides.css';
import './pocket.css';
import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import Shell from '@/components/Shell';
import { REFERENCE } from '@/content/reference';

// Self-hosted at build time by next/font: no request to Google from the learner's browser.
import { SITE_URL } from '@/lib/site';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const heading = Space_Grotesk({ subsets: ['latin'], variable: '--font-heading', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Binary to Hardware — C & Systems Programming Lab',
  description: 'Interactive laboratory: binary, C, memory, OS, kernel, drivers, networking and ASICs.',
};
export const viewport: Viewport = {
  width: 'device-width', initialScale: 1,
  themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#07130d' }, { media: '(prefers-color-scheme: light)', color: '#FFFFFF' }],
};

// Applies the saved theme before first paint to avoid a flash.
const themeScript = `try{var p=JSON.parse(localStorage.getItem('b2h-progress-v1')||'{}').settings||{};document.documentElement.dataset.theme=p.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.motion=p.motion||'full';}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning className={`${inter.variable} ${mono.variable} ${heading.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body><Shell refIndex={REFERENCE.map(({ id, name, cat, summary, aliases }) => ({ id, name, cat, summary, aliases }))}>{children}</Shell></body>
    </html>
  );
}
