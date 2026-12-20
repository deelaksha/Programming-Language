'use client';
import { useEffect, useRef } from 'react';

/** A code/listing block with optional highlighted lines (current = orange bar + "▶" marker, never colour alone). */
export function Listing({ text, lines, cur, mark = [], label, maxH, numbered }: {
  text?: string; lines?: string[]; cur?: number | null; mark?: number[]; label: string; maxH?: number; numbered?: boolean;
}) {
  const ls = lines ?? (text ?? '').replace(/\n$/, '').split('\n');
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (cur === null || cur === undefined || !ref.current) return;
    const el = ref.current.querySelector<HTMLElement>(`[data-l="${cur}"]`);
    if (el) { const p = ref.current; const top = el.offsetTop - p.clientHeight / 2; p.scrollTop = Math.max(0, top); }
  }, [cur]);
  return (
    <pre className="m4-pre" aria-label={label} ref={ref} style={maxH ? { maxHeight: maxH } : undefined}>
      {ls.map((l, k) => (
        <span key={k} data-l={k} className={`m4-ln ${cur === k ? 'm4-cur' : ''} ${mark.includes(k) ? 'm4-mark' : ''}`}>
          <i aria-hidden>{cur === k ? '▶' : mark.includes(k) ? '•' : ' '}</i>{numbered && <b>{k + 1}</b>}{l || ' '}{'\n'}
        </span>
      ))}
    </pre>
  );
}

/** Real captured output, collapsible. */
export function RealOut({ title, text, open = false }: { title: string; text: string; open?: boolean }) {
  return (
    <details className="m4-real" open={open}>
      <summary className="small">{title}</summary>
      <pre className="m4-pre">{text.replace(/\n$/, '')}</pre>
    </details>
  );
}

export const hx = (n: number, pad = 0) => '0x' + n.toString(16).padStart(pad, '0');
export function parseHex(s: string): number | null {
  const t = s.trim().toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{1,12}$/.test(t)) return null;
  return parseInt(t, 16);
}

/** Segmented buttons. */
export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg sm m4-seg" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v} className={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}
