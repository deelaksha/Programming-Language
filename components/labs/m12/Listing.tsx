'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { LISTINGS, noteLine } from '@/lib/viz/m12-listings';

const NOT_RUNNABLE = 'Kernel code — not runnable in this sandbox. Compile-checked (build only, never loaded) against the Linux 7.0.0-43-generic headers with gcc 13.3.';

function Code({ code, hl, label }: { code: string; hl?: number; label: string }) {
  return (
    <pre className="m12-code" aria-label={label} tabIndex={0}>
      {code.replace(/\n$/, '').split('\n').map((l, k) => (
        <span key={k} className={`m12-ln ${hl === k ? 'on' : ''}`} aria-current={hl === k ? 'true' : undefined}>
          <i aria-hidden>{k + 1}</i>{l || ' '}{'\n'}
        </span>
      ))}
    </pre>
  );
}

/** Collapsible kernel listing(s) shown under a lab. */
export function KernelListings({ keys }: { keys?: string | string[] }) {
  const list = (Array.isArray(keys) ? keys : keys ? [keys] : []).filter(k => LISTINGS[k]);
  if (!list.length) return null;
  return (
    <div className="m12-listings">
      {list.map(k => (
        <details key={k} className="m12-details">
          <summary><span className="m12-badge" aria-hidden>KERNEL</span> {LISTINGS[k].file}</summary>
          <p className="tiny muted">{NOT_RUNNABLE}</p>
          <Code code={LISTINGS[k].code} label={LISTINGS[k].file} />
        </details>
      ))}
    </div>
  );
}

/** Steps through a kernel listing one annotated line at a time. */
export function KcodeLab({ listings, title, objective }: { listings: string[]; title?: string; objective?: string }) {
  const keys = listings.filter(k => LISTINGS[k]);
  const [cur, setCur] = useState(keys[0]);
  const lst = LISTINGS[cur];
  const notes = useMemo(() => lst.notes.map(n => ({ ...n, line: noteLine(lst.code, n.match) })).sort((a, b) => a.line - b.line), [lst]);
  const { i, controls } = useStepper(notes.length, cur, 'note');
  const n = i === 0 ? null : notes[i - 1];
  return (
    <LabFrame title={title ?? 'Read the kernel code line by line'} kind="sim"
      objective={objective ?? 'Step through the listing: each step highlights one line and explains what it does and why it is there.'}>
      <p className="small muted"><span className="m12-badge" aria-hidden>KERNEL</span> {NOT_RUNNABLE}</p>
      {keys.length > 1 && (
        <div className="seg sm m12-tabs" role="group" aria-label="Choose a file">
          {keys.map(k => <button key={k} className={k === cur ? 'on' : ''} aria-pressed={k === cur} onClick={() => setCur(k)}>{LISTINGS[k].file}</button>)}
        </div>
      )}
      {controls}
      <StepNote tone={i === notes.length ? 'ok' : undefined}>
        {n ? <><b>Line {n.line + 1}.</b> {n.note}</> : `Start: ${lst.file}. Press Next to walk through its ${notes.length} key lines.`}
      </StepNote>
      <Code code={lst.code} hl={n?.line} label={`${lst.file}, ${n ? `line ${n.line + 1} highlighted` : 'no line highlighted'}`} />
    </LabFrame>
  );
}
