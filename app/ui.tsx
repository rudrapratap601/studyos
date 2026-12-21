'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X, Search, Plus, BookOpen, Check, Trash2, CircleAlert, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { pathFor } from '@/lib/study';
import { useStudy } from './workspace';

export const tone = (color: string) => ({ '--tone': color } as CSSProperties);
export function IconButton({ icon: Icon, label, className = '', ...props }:
  { icon: LucideIcon; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`icon-btn ${className}`} title={label} aria-label={label} {...props}><Icon /></button>;
}
// Delete with a small confirmation dialog that says what goes and what stays. Works inside other dialogs too.
export function DeleteButton({ label, onConfirm, text, title, detail, className = '' }: {
  label: string; onConfirm: () => void; text?: string; title?: string; detail?: ReactNode; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Trigger asChild><button type="button" className={`${text ? 'btn ghost danger' : 'icon-btn'} delete-btn ${className}`}
      title={label} aria-label={label} onClick={event => event.stopPropagation()}><Trash2 />{text}</button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="modal-layer" onClick={event => event.stopPropagation()}>
      <Dialog.Content role="alertdialog" className="modal confirm-modal" onClick={event => event.stopPropagation()}
        onOpenAutoFocus={event => { event.preventDefault(); cancel.current?.focus(); }}>
        <span className="confirm-icon" aria-hidden><Trash2 /></span>
        <Dialog.Title>{title ?? `${label}?`}</Dialog.Title>
        <Dialog.Description className="muted">{detail ?? 'This can’t be undone.'}</Dialog.Description>
        <div className="row confirm-actions">
          <Dialog.Close asChild><button ref={cancel} type="button" className="btn">Cancel</button></Dialog.Close>
          <button type="button" className="btn danger-solid" onClick={() => { setOpen(false); onConfirm(); }}>Delete</button>
        </div>
      </Dialog.Content>
    </Dialog.Overlay></Dialog.Portal>
  </Dialog.Root>;
}
// A yes-or-no question in the same small dialog, for anything that is not a delete button (leaving a half-filled form, for one).
export function Confirm({ title, detail, action, cancel = 'Cancel', danger = false, onConfirm, onCancel }: {
  title: string; detail?: ReactNode; action: string; cancel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  return <Dialog.Root open onOpenChange={open => { if (!open) onCancel(); }}>
    <Dialog.Portal><Dialog.Overlay className="modal-layer" onClick={event => event.stopPropagation()}>
      <Dialog.Content role="alertdialog" aria-describedby={undefined} className="modal confirm-modal" onClick={event => event.stopPropagation()}>
        <span className={`confirm-icon ${danger ? '' : 'calm'}`} aria-hidden>{danger ? <Trash2 /> : <CircleAlert />}</span>
        <Dialog.Title>{title}</Dialog.Title>
        {detail && <Dialog.Description className="muted">{detail}</Dialog.Description>}
        <div className="row confirm-actions">
          <Dialog.Close asChild><button type="button" className="btn">{cancel}</button></Dialog.Close>
          <button type="button" className={`btn ${danger ? 'danger-solid' : 'primary'}`} onClick={onConfirm}>{action}</button>
        </div>
      </Dialog.Content>
    </Dialog.Overlay></Dialog.Portal>
  </Dialog.Root>;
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
// `onClose` replaces the default of closing the workspace popup, for dialogs that keep their own state or guard unsaved work.
export function Modal({ title, children, wide = false, className = '', onClose }: {
  title: ReactNode; children: ReactNode; wide?: boolean; className?: string; onClose?: () => void;
}) {
  const { show } = useStudy();
  return <Dialog.Root open onOpenChange={open => { if (!open) (onClose ?? show)(); }}>
    <Dialog.Portal><Dialog.Overlay className="modal-layer">
      <Dialog.Content aria-describedby={undefined} className={`modal ${wide ? 'wide' : ''} ${className}`}>
        <div className="modal-head"><Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close asChild><button aria-label="Close" className="icon-btn"><X /></button></Dialog.Close></div>
        {children}
      </Dialog.Content>
    </Dialog.Overlay></Dialog.Portal>
  </Dialog.Root>;
}
export function FormFoot({ remove, removeLabel = 'Delete this item', removeDetail, disabled, save = 'Save', children }: {
  remove?: () => void; removeLabel?: string; removeDetail?: ReactNode; disabled?: boolean; save?: string; children?: ReactNode;
}) {
  const { show } = useStudy();
  return <footer className="form-foot">
    {remove && <DeleteButton text="Delete" label={removeLabel} detail={removeDetail} onConfirm={() => { remove(); show(); }} />}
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
// A small panel anchored to its button. It uses the browser's own popover, so a click elsewhere or Escape closes it.
// `look` is the trigger's class: a button, an icon button, a tab in the section bar, or a task's status.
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
    // Where the button was when the panel opened.
    let anchor = { left: 0, top: 0 };
    const opening = (event: Event) => {
      if ((event as ToggleEvent).newState !== 'open') return;
      const at = trigger.current!.getBoundingClientRect();
      anchor = { left: at.left, top: at.top };
    };
    const toggled = (event: Event) => {
      const shown = (event as ToggleEvent).newState === 'open';
      setOpen(shown);
      if (shown) place();
    };
    const hide = (event: Event) => {
      if (!el.matches(':popover-open') || (event.target instanceof Node && el.contains(event.target))) return;
      // A scroll that ended just before the panel opened is still reported after it, and scrolling elsewhere leaves the button
      // where it is: the panel closes when its button has moved.
      const at = trigger.current!.getBoundingClientRect();
      if (event.type === 'scroll' && Math.abs(at.left - anchor.left) < 2 && Math.abs(at.top - anchor.top) < 2) return;
      el.hidePopover();
    };
    el.addEventListener('beforetoggle', opening);
    el.addEventListener('toggle', toggled);
    window.addEventListener('resize', hide);
    window.addEventListener('scroll', hide, true);
    return () => {
      el.removeEventListener('beforetoggle', opening);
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
