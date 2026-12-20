'use client';

// Small building blocks shared by the DSA screens.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { X } from 'lucide-react';
import { duration } from '@/lib/study';
import type { Revision, Status } from '@/lib/dsa';

export const fmtDay = (date: string, today: string) => !date ? '—' :
  format(parseISO(date), date.slice(0, 4) === today.slice(0, 4) ? 'MMM d' : 'MMM d, yyyy');
export function dueLabel(due: string, today: string) {
  const days = differenceInCalendarDays(parseISO(due), parseISO(today));
  if (days >= 0) return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  return days === -1 ? '1 day late' : `${-days} days late`;
}
export const spent = (seconds: number) => !seconds ? '—' : seconds < 60 ? `${seconds}s` : duration(seconds);
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function StatusPill({ status }: { status: Status }) {
  return <span className="st" data-status={status}><i />{status}</span>;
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
export function Popover({ button, label, children, className = '', align = 'left', look = 'btn' }: {
  button: ReactNode; label: string; children: ReactNode | ((close: () => void) => ReactNode); className?: string; align?: 'left' | 'right';
  look?: 'btn' | 'btn primary' | 'btn small' | 'icon-btn';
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
