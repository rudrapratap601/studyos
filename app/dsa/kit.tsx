'use client';

// Small building blocks shared by the DSA screens.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { X } from 'lucide-react';
import { duration } from '@/lib/study';
import type { Filter, Revision, Status } from '@/lib/dsa';
import type { Level, PracticeOptions } from '@/lib/dsa-insights';
import type { DsaDialog } from './forms';

// What any DSA screen can ask of the section: open a dialog, set up a practice session, or show the problem list filtered.
export type Section = {
  open: (dialog: DsaDialog) => void; practise: (options?: Partial<PracticeOptions>) => void; browse: (filter: Partial<Filter>) => void;
};
export const fmtDay = (date: string, today: string) => !date ? '—' :
  format(parseISO(date), date.slice(0, 4) === today.slice(0, 4) ? 'MMM d' : 'MMM d, yyyy');
export function dueLabel(due: string, today: string) {
  const days = differenceInCalendarDays(parseISO(due), parseISO(today));
  if (days >= 0) return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  return days === -1 ? '1 day late' : `${-days} days late`;
}
export function agoLabel(date: string, today: string) {
  const days = differenceInCalendarDays(parseISO(today), parseISO(date));
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? `${days} days ago` : fmtDay(date, today);
}
export const spent = (seconds: number) => !seconds ? '—' : seconds < 60 ? `${seconds}s` : duration(seconds);
// The wait until a review comes back, in words.
export const gap = (days: number) => days === 1 ? '1 day' : days < 30 || days % 30 ? `${days} days` : days === 30 ? '1 month' : `${days / 30} months`;
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
// A share from 0 to 1 as a percentage; a dash when there is nothing to divide by.
export const share = (value: number | null) => value === null ? '—' : `${Math.round(value * 100)}%`;

export function StatusPill({ status }: { status: Status }) {
  return <span className="st" data-status={status}><i />{status}</span>;
}
// `thin` marks a topic with fewer than three problems, where a high score is not yet called confident.
export function LevelPill({ level, thin = false }: { level: Level; thin?: boolean }) {
  return <span className="level" data-level={level} title={thin && level === 'Practising' ? 'Fewer than three problems, so the level stays at Practising' : undefined}>{level}</span>;
}
// Progress toward a goal as a ring. With the goal switched off it shows the number alone.
export function Ring({ have, goal, label, unit = '' }: { have: number; goal: number; label: string; unit?: string }) {
  const radius = 34;
  const around = 2 * Math.PI * radius;
  const filled = goal ? Math.min(1, have / goal) : 0;
  return <div className="goal-ring" data-done={goal > 0 && have >= goal} role="img" aria-label={`${label}: ${have}${goal ? ` of ${goal}` : ''}${unit}`}>
    <div className="goal-dial">
      <svg viewBox="0 0 80 80" aria-hidden><circle cx="40" cy="40" r={radius} />
        {filled > 0 && <circle cx="40" cy="40" r={radius} strokeDasharray={`${around * filled} ${around}`} transform="rotate(-90 40 40)" />}</svg>
      <span><strong>{have}</strong><small>{goal ? `of ${goal}${unit}` : 'no goal'}</small></span>
    </div>
    <small className="goal-label">{label}</small>
  </div>;
}
// A whole number that saves as soon as it is valid. The box can be emptied while typing; leaving it puts the saved value back.
export function NumberField({ label, value, min, max, save, disabled = false }: {
  label: string; value: number; min: number; max: number; save: (value: number) => void; disabled?: boolean;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText(String(value));
  }, [value]);
  return <label>{label}<input type="number" inputMode="numeric" min={min} max={max} disabled={disabled} value={text}
    onChange={e => {
      setText(e.target.value);
      const next = Number(e.target.value);
      if (e.target.value.trim() !== '' && Number.isInteger(next) && next >= min && next <= max && next !== value) save(next);
    }} onBlur={() => setText(String(value))} /></label>;
}
// Where a problem stands on the review ladder: one dot per step.
export function Steps({ revision, intervals }: { revision: Revision; intervals: number[] }) {
  const at = Math.min(revision.stage, intervals.length - 1);
  return <span className="step-dots" role="img" aria-label={`Step ${at + 1} of ${intervals.length}`} title={`Step ${at + 1} of ${intervals.length} · ${intervals[at]}-day gap`}>
    {intervals.map((_, i) => <i key={i} data-on={i <= at} />)}</span>;
}
// A labelled group that is not a single input, such as a tag box or a row of choices.
export function Field({ label, hint, children, className = '' }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return <div className={`field ${className}`}><span className="field-label">{label}{hint && <small>{hint}</small>}</span>{children}</div>;
}
export function Choice<T extends string>({ value, options, onChange, label, names }: {
  value: T; options: readonly T[]; onChange: (value: T) => void; label: string; names?: Partial<Record<T, string>>;
}) {
  return <div className="segmented choice" role="radiogroup" aria-label={label}>
    {options.map(option => <button key={option} type="button" role="radio" aria-checked={option === value}
      className={option === value ? 'selected' : ''} onClick={() => onChange(option)}>{names?.[option] ?? option}</button>)}
  </div>;
}
const confidenceWords = ['Not rated', 'Lost', 'Shaky', 'Getting there', 'Confident', 'Could teach it'];
export function Confidence({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <div className="confidence" role="radiogroup" aria-label="Confidence">
    {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} · ${confidenceWords[n]}`}
      data-on={n <= value} title={confidenceWords[n]} onClick={() => onChange(value === n ? 0 : n)}>{n}</button>)}
    <small className="muted">{confidenceWords[value]}</small>
  </div>;
}
// Type a value and press Enter or a comma; pick from the suggestions; Backspace removes the last one.
export function TagInput({ label, value, onChange, ideas = [], placeholder = 'Type and press Enter' }: {
  label: string; value: string[]; onChange: (tags: string[]) => void; ideas?: string[]; placeholder?: string;
}) {
  const [text, setText] = useState('');
  const list = useId();
  const has = (tag: string, among = value) => among.some(v => v.toLowerCase() === tag.toLowerCase());
  const add = (raw: string) => {
    const fresh = raw.split(',').map(part => part.trim().slice(0, 80)).filter(Boolean).filter((tag, i, all) => !has(tag) && !has(tag, all.slice(0, i)));
    if (fresh.length) onChange([...value, ...fresh].slice(0, 40));
    setText('');
  };
  return <Field label={label}>
    <div className="tag-box">
      {value.map(tag => <span key={tag} className="tag-chip">{tag}
        <button type="button" aria-label={`Remove ${tag}`} onClick={() => onChange(value.filter(v => v !== tag))}><X /></button></span>)}
      <input aria-label={label} list={list} value={text} maxLength={90} placeholder={value.length ? '' : placeholder}
        onChange={e => {
          const next = e.target.value;
          // Choosing a suggestion arrives as a whole value at once, not as typing.
          const chosen = (e.nativeEvent as InputEvent).inputType !== 'insertText' && ideas.includes(next) && next.length - text.length > 1;
          if (chosen || next.includes(',')) add(next);
          else setText(next);
        }}
        onKeyDown={e => {
          // Enter adds the tag and never submits the surrounding form, even when the box is empty.
          if (e.key === 'Enter') {
            e.preventDefault();
            if (text.trim()) add(text);
          } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
        }} onBlur={() => { if (text.trim()) add(text); }} />
      <datalist id={list}>{ideas.filter(idea => !has(idea)).map(idea => <option key={idea} value={idea} />)}</datalist>
    </div>
  </Field>;
}
// A small panel anchored to its button. It uses the browser's own popover, so a click elsewhere or Escape closes it.
// `look` is the trigger's class: a button, an icon button, or a tab in the section bar.
export function Popover({ button, label, children, className = '', align = 'left', look = 'btn' }: {
  button: ReactNode; label: string; children: ReactNode | ((close: () => void) => ReactNode); className?: string; align?: 'left' | 'right';
  look?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const place = () => {
      const at = trigger.current!.getBoundingClientRect();
      const left = align === 'right' ? at.right - el.offsetWidth : at.left;
      const above = at.top - el.offsetHeight - 6;
      const below = at.bottom + 6;
      el.style.left = `${Math.max(8, Math.min(left, window.innerWidth - el.offsetWidth - 8))}px`;
      el.style.top = `${below + el.offsetHeight > window.innerHeight - 8 && above > 8 ? above : below}px`;
    };
    const toggled = (event: Event) => {
      const shown = (event as ToggleEvent).newState === 'open';
      setOpen(shown);
      if (shown) place();
    };
    const hide = (event: Event) => {
      if (el.matches(':popover-open') && !(event.target instanceof Node && el.contains(event.target))) el.hidePopover();
    };
    el.addEventListener('toggle', toggled);
    window.addEventListener('resize', hide);
    window.addEventListener('scroll', hide, true);
    return () => {
      el.removeEventListener('toggle', toggled);
      window.removeEventListener('resize', hide);
      window.removeEventListener('scroll', hide, true);
    };
  }, [align]);
  const close = () => panel.current?.hidePopover();
  return <>
    <button ref={trigger} type="button" className={`${look} ${open && look !== 'btn primary' ? look === 'icon-btn' ? 'active' : 'tinted' : ''}`}
      popoverTarget={id} aria-label={label} title={look === 'icon-btn' ? label : undefined} aria-expanded={open}>{button}</button>
    <div ref={panel} id={id} popover="auto" className={`pop ${className}`}>{typeof children === 'function' ? children(close) : children}</div>
  </>;
}
