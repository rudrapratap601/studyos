'use client';

import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { useStudy } from './workspace';

type Theme = 'light' | 'dark' | 'system';
const resolve = (theme: Theme) =>
  theme === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;

// A circle of the new theme grows from the clicked control. Falls back to an instant switch
// when the View Transitions API is unavailable or the user prefers reduced motion.
export function revealTheme(apply: () => void, next: 'light' | 'dark', origin?: { x: number; y: number }) {
  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (typeof document.startViewTransition !== 'function' || reduced || root.dataset.theme === next) {
    apply();
    return;
  }
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? 0;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.dataset.switching = '';
  const transition = document.startViewTransition(() => flushSync(apply));
  transition.ready.then(() => {
    root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 680, easing: 'cubic-bezier(.65, 0, .35, 1)', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => {});
  transition.finished.finally(() => { delete root.dataset.switching; });
}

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
