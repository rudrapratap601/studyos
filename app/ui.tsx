'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X, Search, Plus, BookOpen, Check, Trash2, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { pathFor } from '@/lib/study';
import { useStudy } from './workspace';

export const tone = (color: string) => ({ '--tone': color } as CSSProperties);
export function IconButton({ icon: Icon, label, className = '', ...props }:
  { icon: LucideIcon; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`icon-btn ${className}`} title={label} aria-label={label} {...props}><Icon /></button>;
}
// Two-step delete: the first press arms it ("Delete?"), the second deletes. It disarms after 4 s or when focus moves away.
export function DeleteButton({ label, onConfirm, text, className = '' }: {
  label: string; onConfirm: () => void; text?: string; className?: string;
}) {
  const [armed, arm] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => arm(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return <button type="button" className={`${text ? 'btn ghost danger' : 'icon-btn'} delete-btn ${armed ? 'armed' : ''} ${className}`}
    title={armed ? 'Click again to delete' : label} aria-label={armed ? `Confirm: ${label}` : label} onBlur={() => arm(false)}
    onClick={event => {
      event.stopPropagation();
      if (!armed) return arm(true);
      arm(false);
      onConfirm();
    }}>
    <Trash2 />{armed ? <span>{text ? 'Click again to delete' : 'Delete?'}</span> : text}
  </button>;
}
export function Meter({ value, color }: { value: number; color?: string }) {
  return <div role="progressbar" aria-valuenow={Math.min(value, 100)} aria-label="Progress" className="meter">
    <span style={{ width: `${Math.min(value, 100)}%`, backgroundColor: color }} />
  </div>;
}
export function Header({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return <header className="page-head"><div><h1>{title}</h1>{subtitle && <div className="subtitle">{subtitle}</div>}</div>
    {actions && <div className="row wrap">{actions}</div>}</header>;
}
export function Empty({ title, text, icon: Icon = BookOpen, children }: {
  title: string; text?: string; icon?: LucideIcon; children?: ReactNode;
}) {
  return <div className="empty"><span className="badge-icon"><Icon /></span><h3>{title}</h3>
    {text && <p>{text}</p>}{children}</div>;
}
export function NewCourse({ category }: { category?: string }) {
  const { show } = useStudy();
  return <button type="button" className="btn primary" onClick={() => show({ kind: 'course', category })}><Plus />Add course</button>;
}
export function Modal({ title, children, wide = false, className = '' }: {
  title: ReactNode; children: ReactNode; wide?: boolean; className?: string;
}) {
  const { show } = useStudy();
  return <Dialog.Root open onOpenChange={open => { if (!open) show(); }}>
    <Dialog.Portal><Dialog.Overlay className="modal-layer">
      <Dialog.Content aria-describedby={undefined} className={`modal ${wide ? 'wide' : ''} ${className}`}>
        <div className="modal-head"><Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close asChild><button aria-label="Close" className="icon-btn"><X /></button></Dialog.Close></div>
        {children}
      </Dialog.Content>
    </Dialog.Overlay></Dialog.Portal>
  </Dialog.Root>;
}
export function FormFoot({ remove, removeLabel = 'Delete this item', disabled, save = 'Save', children }: {
  remove?: () => void; removeLabel?: string; disabled?: boolean; save?: string; children?: ReactNode;
}) {
  const { show } = useStudy();
  return <footer className="form-foot">
    {remove && <DeleteButton text="Delete" label={removeLabel} onConfirm={() => { remove(); show(); }} />}
    {children}<span className="grow" /><button type="button" className="btn" onClick={() => show()}>Cancel</button>
    <button type="submit" className="btn primary" disabled={disabled}>{save}</button>
  </footer>;
}
export function Filter({ value, set, placeholder = 'Search…' }: { value: string; set: (s: string) => void; placeholder?: string }) {
  return <div className="search-box"><Search /><input type="search" aria-label={placeholder} value={value}
    onChange={e => set(e.target.value)} placeholder={placeholder} /></div>;
}
export function CategorySelect({ value, set, exclude, empty = 'Uncategorized' }: {
  value: string; set: (s: string) => void; exclude?: Set<string>; empty?: string;
}) {
  const { data } = useStudy();
  return <select aria-label="Category" value={value} onChange={e => set(e.target.value)}>
    <option value="">{empty}</option>{data.categories.filter(c => !exclude?.has(c.id))
      .map(c => <option key={c.id} value={c.id}>{pathFor(data.categories, c.id)}</option>)}
  </select>;
}
export function LessonSelect({ value, set }: { value: string; set: (s: string) => void }) {
  const { data } = useStudy();
  return <label>Linked lecture<select value={value} onChange={e => set(e.target.value)}>
    <option value="">None</option>{data.courses.map(c => <optgroup label={c.name} key={c.id}>
      {c.lessons.map(l => <option value={l.id} key={l.id}>{l.title}</option>)}</optgroup>)}
  </select></label>;
}
export function Palette({ choices, value, set }: { choices: string[]; value: string; set: (s: string) => void }) {
  return <div className="palette">{choices.map(c => <button key={c} type="button" aria-label={`Color ${c}`}
    style={{ backgroundColor: c }} aria-pressed={value === c} onClick={() => set(c)}>{c === value && <Check />}</button>)}
    <input aria-label="Custom color" type="color" value={value} onChange={e => set(e.target.value)} />
  </div>;
}
