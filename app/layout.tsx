import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { Instrument_Serif } from 'next/font/google';
import './globals.css';

const serif = Instrument_Serif({ weight: '400', subsets: ['latin'], variable: '--font-serif', display: 'swap' });

export const metadata: Metadata = {
  title: 'StudyOS — Learning workspace',
  description: 'Plan, watch, practise and review in your private learning workspace.',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#faf8f5' }, { media: '(prefers-color-scheme: dark)', color: '#111113' }],
};
// Applies the saved theme before the first paint so dark mode never flashes white.
const restoreTheme = `try{var r=document.documentElement,t=localStorage.getItem('studyos.theme')||'light';
if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';r.dataset.theme=t;
var a=localStorage.getItem('studyos.accent');if(a){r.dataset.accent='custom';r.style.setProperty('--accent-custom',a)}}catch(e){}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} ${serif.variable}`}>
    <head><script dangerouslySetInnerHTML={{ __html: restoreTheme }} /></head>
    <body>{children}</body>
  </html>;
}
