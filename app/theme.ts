'use client';

import type { MouseEvent } from 'react';
import { revealTheme } from './reveal';
import { useStudy } from './workspace';

type Theme = 'light' | 'dark' | 'system';
const resolve = (theme: Theme) =>
  theme === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;

export function useThemeSwitch() {
  const { change } = useStudy();
  return (theme: Theme, event?: MouseEvent<HTMLElement>) => {
    const next = resolve(theme);
    const rect = event?.currentTarget.getBoundingClientRect();
    revealTheme(() => {
      document.documentElement.dataset.theme = next;
      change(d => { d.theme = theme; });
    }, next, rect && { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  };
}
