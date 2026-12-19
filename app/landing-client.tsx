'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { revealTheme } from './reveal';

// Theme switch for the public home page. The choice is remembered on this device.
export function SiteTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.dataset.theme === 'dark'); }, []);
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return <button type="button" className="icon-btn" aria-label={label} title={label} onClick={event => {
    const next = dark ? 'light' : 'dark';
    const rect = event.currentTarget.getBoundingClientRect();
    revealTheme(() => {
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem('studyos.theme', next);
      } catch {}
      setDark(!dark);
    }, next, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  }}>{dark ? <Sun /> : <Moon />}</button>;
}
