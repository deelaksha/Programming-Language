import './globals.css';
import type { Metadata } from 'next';
import Shell from '@/components/Shell';

export const metadata: Metadata = {
  title: 'Binary to Hardware — C & Systems Programming Lab',
  description: 'Interactive laboratory: binary, C, memory, OS, kernel, drivers, networking and ASICs.',
};

// Applies the saved theme before first paint to avoid a flash.
const themeScript = `try{var p=JSON.parse(localStorage.getItem('b2h-progress-v1')||'{}').settings||{};document.documentElement.dataset.theme=p.theme||'dark';document.documentElement.dataset.motion=p.motion||'full';}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
