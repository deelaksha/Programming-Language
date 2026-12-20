'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { decodeLiteral } from '@/lib/viz/m3c-literal';

const PRESETS = ['"Hi\\tC\\n"', '"\\x41" "BAD"', '"\\x41BAD"', '"\\0123"', '"a\\0b"', "'A'", "'\\xff'", "'ab'", '017', '0x80000000', '2147483648', '10UL'];
const hex = (b: number) => b.toString(16).padStart(2, '0');
const show = (b: number) => (b >= 0x21 && b < 0x7f ? String.fromCharCode(b) : b === 0x20 ? '␠' : b === 0 ? '\\0' : '·');

export function LiteralLab({ start = '"\\x41" "BAD"' }: { start?: string }) {
  const [src, setSrc] = useState(start);
  const d = useMemo(() => decodeLiteral(src), [src]);
  const total = d.error ? 0 : d.pieces.length;
  const { i, controls } = useStepper(total, src, 'piece');
  const done = d.pieces.slice(0, i);
  const cur = i > 0 ? d.pieces[i - 1] : null;
  const isStr = d.kind === 'string';
  // for strings the bytes grow piece by piece; for constants the value appears at the last step
  const bytes = isStr ? done.flatMap(p => p.bytes) : i >= total ? d.bytes : [];
  const newFrom = isStr && cur ? bytes.length - cur.bytes.length : i >= total ? 0 : bytes.length;
  const text = src.trim();
  return (
    <LabFrame title="Literal and escape decoder" kind="sim"
      objective="Type a C literal and step through how the compiler reads it: each character or escape sequence, the bytes it produces, and the type and size of the result.">
      <p className="small muted">Model of gcc&apos;s rules on x86-64 Linux (C17, UTF-8, char is signed, int 4 bytes, long 8 bytes). Checked against gcc 13.3; another compiler or target may differ where the note says implementation-defined.</p>
      <LabInputs>
        <label className="small">literal <input className="mono m3-lit-in" value={src} onChange={e => setSrc(e.target.value)} aria-label="C literal to decode" spellCheck={false} /></label>
      </LabInputs>
      <div className="m3-lit-presets" role="group" aria-label="Example literals">
        {PRESETS.map(p => <button key={p} className={`small mono ${p === src ? 'm3-on' : ''}`} aria-pressed={p === src} onClick={() => setSrc(p)}>{p}</button>)}
      </div>
      {d.error ? <StepNote tone="err">gcc would reject this: {d.error}.</StepNote> : <>
        {controls}
        <div className="m3-lit-src mono" aria-label={`source ${text}`}>
          {d.pieces.length > 0 && (() => {
            // colour each source range: done = data, current = focus, not yet read = gray
            const out: React.ReactNode[] = [];
            let pos = 0;
            d.pieces.forEach((p, k) => {
              if (p.start > pos) out.push(<span key={`g${k}`} className="m3-lit-gap">{text.slice(pos, p.start)}</span>);
              if (p.end > p.start && p.start >= pos) {
                out.push(<span key={k} className={`m3-lit-tok ${k === i - 1 ? 'cur' : k < i - 1 ? 'done' : ''}`}>{text.slice(p.start, p.end)}</span>);
                pos = p.end;
              }
            });
            if (pos < text.length) out.push(<span key="tail" className="m3-lit-gap">{text.slice(pos)}</span>);
            return out;
          })()}
        </div>
        <StepNote tone={cur?.warn ? 'warn' : i >= total ? 'ok' : undefined}>
          {cur ? <>{cur.warn && <b>warning: {cur.warn}. </b>}{cur.note}</> : `Start: the compiler reads the ${d.kind === 'int' ? 'integer constant' : d.kind === 'char' ? 'character constant' : 'string literal'} from left to right. Press Next.`}
        </StepNote>
        <div className="m3-lit-bytes" role="list" aria-label={isStr ? 'bytes of the char array' : 'bytes of the value in memory, lowest address first'}>
          {bytes.length === 0 && <span className="small muted">{isStr ? 'no bytes yet' : 'the value is stored when the type is known (last step)'}</span>}
          {bytes.map((b, k) => (
            <span key={k} role="listitem" className={`m3-lit-b ${k >= newFrom && (isStr ? !!cur : i >= total) ? 'new' : ''} ${b === 0 && isStr ? 'nul' : ''}`}
              aria-label={`byte ${k}: 0x${hex(b)}`}>
              <small>[{k}]</small><b>{hex(b)}</b><i>{show(b)}</i>
            </span>
          ))}
        </div>
        {i >= total && (
          <div className="vals">
            <Val label="type">{d.type}</Val>
            <Val label="sizeof">{d.size}</Val>
            {d.value !== undefined && <Val label="value">{d.value}</Val>}
            {isStr && <Val label="strlen">{d.bytes.indexOf(0)}</Val>}
            <Val label="gcc warnings">{d.warnings.length ? d.warnings.join('; ') : 'none'}</Val>
          </div>
        )}
      </>}
    </LabFrame>
  );
}
