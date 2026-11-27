import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { sound } from '../engine/audio';

/* ------------------------------------------------------------------ icons (24 px grid, 1.5 stroke) */
export const ICONS = {
  skull: 'M12 3.5c-4.2 0-7 2.9-7 6.8 0 2.1.9 3.6 2.2 4.5V18a1 1 0 0 0 1 1h7.6a1 1 0 0 0 1-1v-3.2c1.3-.9 2.2-2.4 2.2-4.5 0-3.9-2.8-6.8-7-6.8ZM9.2 10.5h.01M14.8 10.5h.01M10.5 19v-2M13.5 19v-2',
  brain: 'M12 5.5v13M12 5.5A2.5 2.5 0 0 0 7.2 5 2.8 2.8 0 0 0 5 9.2a2.8 2.8 0 0 0 .3 4.8A2.8 2.8 0 0 0 8.5 18.4 2.5 2.5 0 0 0 12 18.5M12 5.5A2.5 2.5 0 0 1 16.8 5 2.8 2.8 0 0 1 19 9.2a2.8 2.8 0 0 1-.3 4.8 2.8 2.8 0 0 1-3.2 4.4 2.5 2.5 0 0 1-3.5.1',
  muscle: 'M6 19c2.5-.6 3.6-3 3.8-5.6.2-2.8 1.6-6 4.6-8 2.3 1.9 3.1 4.9 2.3 7.8C15.8 16.5 12 18.6 6 19Z M10 13.5c1.6.3 3.3 0 4.6-1',
  eye: 'M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6Z M12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z',
  outline: 'M12 3.5c4.3 0 6.8 3.2 6.8 7.2 0 4.4-2.9 8-6.8 9.8-3.9-1.8-6.8-5.4-6.8-9.8 0-4 2.5-7.2 6.8-7.2Z',
  hand: 'M8.5 12.5V6.8a1.3 1.3 0 0 1 2.6 0v4.7M11.1 6V4.8a1.3 1.3 0 0 1 2.6 0v6.7M13.7 6.3a1.3 1.3 0 0 1 2.6 0v5.6M16.3 8.6a1.3 1.3 0 0 1 2.6 0v5.6c0 3.7-2.6 6-6 6-2.6 0-4.4-1.3-5.8-3.6l-2.2-3.6a1.3 1.3 0 0 1 2.2-1.4l1.4 1.9',
  tag: 'M3.8 11.6V5a1.2 1.2 0 0 1 1.2-1.2h6.6l8.6 8.6-7.8 7.8-8.6-8.6Z M8.2 8.2h.01',
  sliders: 'M4 7.5h10M18 7.5h2M4 16.5h2M10 16.5h10M16 5.5v4M8 14.5v4',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  speaker: 'M4.5 9.5h3l4-3.5v12l-4-3.5h-3a.5.5 0 0 1-.5-.5v-4a.5.5 0 0 1 .5-.5Z M15.5 9a4 4 0 0 1 0 6M18 6.8a7 7 0 0 1 0 10.4',
  mute: 'M4.5 9.5h3l4-3.5v12l-4-3.5h-3a.5.5 0 0 1-.5-.5v-4a.5.5 0 0 1 .5-.5Z M16 9.5l5 5M21 9.5l-5 5',
  chevron: 'M7 10l5 5 5-5',
  check: 'M5.5 12.5l4 4 9-9',
  target: 'M12 4v3M12 17v3M4 12h3M17 12h3M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  play: 'M8 5.8v12.4a.6.6 0 0 0 .9.5l10-6.2a.6.6 0 0 0 0-1L8.9 5.3a.6.6 0 0 0-.9.5Z',
  pause: 'M8.5 5.5v13M15.5 5.5v13',
  next: 'M6 6.5l7 5.5-7 5.5M17 6v12',
  prev: 'M18 6.5l-7 5.5 7 5.5M7 6v12',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01',
  alert: 'M12 9v4M12 16.5h.01M10.3 4.2 2.6 17.6A2 2 0 0 0 4.3 20.6h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z',
  dive: 'M12 3v12M7 10l5 5 5-5M5 20h14',
  mesh: 'M12 3.5 5 7.5v9l7 4 7-4v-9l-7-4ZM5 7.5l7 4 7-4M12 11.5v9M5 16.5l7-5 7 5',
  twin: 'M8.5 4.5c-2.6 0-4.5 2.3-4.5 5.3 0 3.4 2.1 6.2 4.5 7.7 2.4-1.5 4.5-4.3 4.5-7.7 0-3-1.9-5.3-4.5-5.3ZM15.5 6.5c2.6 0 4.5 2.3 4.5 5.3 0 3.4-2.1 6.2-4.5 7.7',
  heart: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z M4.8 12h3.4l1.6-2.6 2.4 5 1.6-2.4h5.4',
  lungs: 'M12 4v7M12 11c-1.2 1-2 1.8-2.6 2.8M12 11c1.2 1 2 1.8 2.6 2.8M9.4 7.2C6.5 8 4.5 12.6 4.5 16.6c0 1.6 1 2.4 2.4 2.1 1.8-.4 3-1.5 3-3.5V7.6M14.6 7.2c2.9.8 4.9 5.4 4.9 9.4 0 1.6-1 2.4-2.4 2.1-1.8-.4-3-1.5-3-3.5V7.6',
  cut: 'M12 3v18M5 7l3.5 3.5M5 17l3.5-3.5M19 7l-3.5 3.5M19 17l-3.5-3.5',
};
export function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

/* ------------------------------------------------------------------ segmented control */
export function Segmented<T extends string>({ value, options, onChange, label, size = 'm' }: {
  value: T; options: [T, string][]; onChange: (v: T) => void; label: string; size?: 's' | 'm';
}) {
  const idx = Math.max(0, options.findIndex(([v]) => v === value));
  return (
    <div className={`segmented ${size}`} role="radiogroup" aria-label={label} style={{ ['--n' as string]: options.length, ['--i' as string]: idx }}>
      <span className="segmented-thumb" aria-hidden="true" />
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''}
          onClick={() => { if (v !== value) { sound.ui('tap'); onChange(v); } }}>{l}</button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ switch */
export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="toggle-row">
      <span className="toggle-text"><span>{label}</span>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => { sound.ui(e.target.checked ? 'on' : 'off'); onChange(e.target.checked); }} />
      <span className="toggle" aria-hidden="true" />
    </label>
  );
}

/* ------------------------------------------------------------------ slider */
export function Slider({ label, value, min, max, step, onChange, format }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="slider">
      <span className="slider-head"><span>{label}</span><output>{format(value)}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ ['--p' as string]: `${pct}%` }} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

/* ------------------------------------------------------------------ picker (accessible listbox) */
export function Picker<T extends string>({ value, options, onChange, label, icon, compact = false }: {
  value: T; options: { value: T; label: string; hint?: string }[]; onChange: (v: T) => void; label: string; icon?: string; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null), list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value) ?? options[0];
  useEffect(() => {
    if (!open) return;
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    const close = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('pointerdown', close); requestAnimationFrame(() => list.current?.focus());
    return () => removeEventListener('pointerdown', close);
  }, [open]);
  const choose = (v: T) => { sound.ui('tap'); onChange(v); setOpen(false); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(options.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(options[active].value); }
    else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
  };
  return (
    <div className={'picker' + (compact ? ' compact' : '')} ref={root}>
      <button className="picker-btn" aria-haspopup="listbox" aria-expanded={open} aria-labelledby={id} onClick={() => { sound.ui('open'); setOpen(!open); }}>
        {icon && <Icon d={icon} size={18} />}
        <span className="picker-label" id={id}><small>{label}</small><span>{current.label}</span></span>
        <Icon d={ICONS.chevron} size={16} />
      </button>
      {open && (
        <ul className="picker-menu" role="listbox" tabIndex={-1} ref={list} onKeyDown={onKey} aria-activedescendant={`${id}-${active}`}>
          {options.map((o, i) => (
            <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={o.value === value}
              className={(i === active ? 'active ' : '') + (o.value === value ? 'sel' : '')}
              onPointerEnter={() => setActive(i)} onClick={() => choose(o.value)}>
              <span><span>{o.label}</span>{o.hint && <small>{o.hint}</small>}</span>
              {o.value === value && <Icon d={ICONS.check} size={16} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ notifications (toasts) */
export type ToastKind = 'info' | 'success' | 'warning' | 'error';
export interface Toast { id: number; kind: ToastKind; title: string; text?: string }
let nextId = 1;
type Listener = (t: Toast[]) => void;
const listeners = new Set<Listener>();
let toasts: Toast[] = [];
function emit() { for (const l of listeners) l(toasts); }
export function notify(kind: ToastKind, title: string, text?: string, ms = 3600) {
  const t = { id: nextId++, kind, title, text };
  toasts = [...toasts.filter((x) => x.title !== title), t].slice(-3); emit();
  sound.ui(kind === 'error' || kind === 'warning' ? 'off' : 'notify');
  window.setTimeout(() => dismiss(t.id), ms);
}
export function dismiss(id: number) { toasts = toasts.filter((t) => t.id !== id); emit(); }
export function Toaster() {
  const [list, setList] = useState<Toast[]>([]);
  useEffect(() => { listeners.add(setList); return () => { listeners.delete(setList); }; }, []);
  const ic: Record<ToastKind, string> = { info: ICONS.info, success: ICONS.check, warning: ICONS.alert, error: ICONS.alert };
  return (
    <div className="toaster" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          <span className="toast-icon"><Icon d={ic[t.kind]} size={16} /></span>
          <span className="toast-body"><strong>{t.title}</strong>{t.text && <span>{t.text}</span>}</span>
          <button className="toast-close" aria-label="Fermer" onClick={() => dismiss(t.id)}><Icon d={ICONS.close} size={14} /></button>
        </div>
      ))}
    </div>
  );
}

export function IconButton({ icon, label, onClick, active = false, pressed }: { icon: string; label: string; onClick: () => void; active?: boolean; pressed?: boolean }) {
  return (
    <button className={'icon-btn' + (active ? ' on' : '')} aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>
      <Icon d={icon} />
    </button>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="section"><h4>{title}</h4><div className="section-body">{children}</div></section>;
}
