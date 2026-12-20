'use client';
import { useId, useState } from 'react';

/** Preset picker plus an editable script. The script runs when the user presses Run (or picks a preset). */
export function ScriptBox({ presets, preset, script, onRun, help, error, label = 'Script' }: {
  presets: Record<string, { label: string; script: string }>; preset: string; script: string;
  onRun: (script: string, preset: string) => void; help: React.ReactNode; error?: string; label?: string;
}) {
  const [text, setText] = useState(script);
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="m9-script">
      <div className="m9-presets" role="group" aria-label="Examples">
        {Object.entries(presets).map(([k, p]) => (
          <button key={k} className={`small ${k === preset ? 'on' : ''}`} aria-pressed={k === preset}
            onClick={() => { setText(p.script); onRun(p.script, k); }}>{p.label}</button>
        ))}
        <button className="small ghost" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Hide script' : 'Edit script'}</button>
      </div>
      {open && (
        <div className="m9-script-edit">
          <label className="small muted" htmlFor={id}>{label}: one call per line</label>
          <textarea id={id} className="mono" spellCheck={false} value={text} rows={Math.min(14, Math.max(5, text.split('\n').length + 1))}
            onChange={e => setText(e.target.value)} aria-label={`${label}, one call per line`} />
          <div className="m9-row">
            <button className="small primary" onClick={() => onRun(text, '')}>Run script</button>
            <span className="tiny muted">{help}</span>
          </div>
        </div>
      )}
      {error && <p className="small err-text" role="alert">Script error: {error}</p>}
    </div>
  );
}

/** The script with the line that produced the current step marked. */
export function ScriptList({ lines, current, done }: { lines: { line: number; text: string }[]; current: number; done: number }) {
  return (
    <ol className="m9-lines" aria-label="Calls in order">
      {lines.map((l, k) => (
        <li key={k} className={k === current ? 'on' : k < done ? 'done' : ''} aria-current={k === current ? 'step' : undefined}>
          <span className="m9-mark" aria-hidden>{k === current ? '▶' : k < done ? '✓' : ''}</span><code>{l.text}</code>
        </li>
      ))}
    </ol>
  );
}

/** "call → return value" line for the current step. */
export function CallRow({ who, call, ret, tone }: { who?: string; call: string; ret?: string; tone?: 'ok' | 'warn' | 'err' }) {
  return (
    <div className={`m9-call ${tone ?? ''}`}>
      {who && <span className="m9-who">{who}</span>}
      <code>{call}</code>
      {ret !== undefined && ret !== '' && <><span aria-hidden>→</span><b className="mono">{ret}</b></>}
    </div>
  );
}

/** Cycles through semantic colours for numbered things (open file descriptions); the number is always shown too. */
export const TAG_COLORS = ['var(--data)', 'var(--cpu)', 'var(--accent)', 'var(--viz-focus)', 'var(--ok)', 'var(--err)'];
