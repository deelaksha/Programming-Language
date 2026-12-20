'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { parseFormat, parseArgs, tracePrintf, expectedType, Spec } from '@/lib/viz/m6';

const PRESETS: { label: string; fmt: string; args: string }[] = [
  { label: 'widths and flags', fmt: 'port %-6d|%05d|%+d|%#x\\n', args: '22, 42, 7, 255' },
  { label: 'floating point', fmt: '%.2f %8.3f %e %g\\n', args: '2.675, -1.5, 12345.678, 0.0001' },
  { label: 'strings and *', fmt: '[%10s] [%-6.3s] [%*d]\\n', args: '"eth0", "Ethernet", 5, 42' },
  { label: 'length modifiers', fmt: '%hhu %hd %ld %zu\\n', args: '300, 70000, -5L, 8ul' },
  { label: 'a type mismatch', fmt: 'rate %d%%\\n', args: '2.5' },
];

/** Show the output with visible spaces and newlines. */
function Shown({ text, from }: { text: string; from: number }) {
  const vis = (s: string, k: string) => s.split('').map((c, j) => c === ' ' ? <span key={k + j} className="sp">·</span> : c === '\n' ? <span key={k + j} className="sp">↵{'\n'}</span> : c);
  return <div className="m6-out" aria-label={`output so far: ${text}`}>{vis(text.slice(0, from), 'a')}<span className="new">{vis(text.slice(from), 'b')}</span></div>;
}

export function PrintfLab({ fmt: fmt0 = PRESETS[0].fmt, args: args0 = PRESETS[0].args }: { fmt?: string; args?: string }) {
  const [fmtSrc, setFmt] = useState(fmt0);
  const [argSrc, setArgs] = useState(args0);
  const fmt = fmtSrc.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
  const toks = useMemo(() => parseFormat(fmt), [fmt]);
  const args = useMemo(() => parseArgs(argSrc), [argSrc]);
  const steps = useMemo(() => typeof args === 'string' ? [] : tracePrintf(fmt, args), [fmt, args]);
  const { i, controls } = useStepper(steps.length, `${fmtSrc}|${argSrc}`, 'piece');
  const st = i > 0 ? steps[i - 1] : undefined;
  const cur = st && st.tok >= 0 ? toks[st.tok] : undefined;
  const spec = cur && cur.kind === 'spec' ? cur as Spec : undefined;
  const usedUpTo = new Set(steps.slice(0, i).flatMap(s => s.argIdx));
  const prevOut = i > 1 ? steps[i - 2].out : '';
  const F = (label: string, v: string | undefined) => <div><b>{label}</b><span className={v ? '' : 'none'}>{v || 'none'}</span></div>;
  return (
    <LabFrame title="Inside printf: parsing the format string" kind="sim"
      objective="Split a printf format into literal text and conversion specifications, then watch printf fetch one argument per specification and build the output.">
      <p className="small muted">A model of printf's format parser (C17 7.21.6.1). The formatted text for the supported conversions (d i u o x X c s f e g, flags, width, precision, hh h l ll z j t) matches real glibc output, which the lab's tests check. Arguments: numbers such as 42, -7, 3u, 5L, 2.5; 'c'; "text".</p>
      <LabInputs>
        <label className="small">format <input className="mono small" style={{ width: 'min(340px, 100%)' }} value={fmtSrc} onChange={e => setFmt(e.target.value.slice(0, 80))} aria-label="format string" /></label>
        <label className="small">arguments <input className="mono small" style={{ width: 'min(300px, 100%)' }} value={argSrc} onChange={e => setArgs(e.target.value.slice(0, 120))} aria-label="arguments, comma separated" /></label>
      </LabInputs>
      <div className="lab-inputs">{PRESETS.map(p => <button key={p.label} className="small" onClick={() => { setFmt(p.fmt); setArgs(p.args); }}>{p.label}</button>)}</div>
      {typeof args === 'string' ? <StepNote tone="err">{args}</StepNote> : <>
        {controls}
        <StepNote tone={st?.tone}>{st ? st.note : `printf("${fmtSrc}", ${argSrc || '…'}). printf knows nothing about its arguments except what the format says: it reads the format from left to right and fetches the next argument each time it meets a conversion. Press Next.`}</StepNote>
        <div className="m6-row">
          <span className="m6-row-label">format, split into pieces (purple = conversion specification)</span>
          <div className="m6-toks" role="list">
            {toks.map((t, k) => (
              <span key={k} role="listitem" className={`m6-tok ${t.kind === 'spec' ? 'spec' : t.kind === 'bad' ? 'bad' : ''} ${st?.tok === k ? 'cur' : ''} ${st && st.tok > k ? 'done' : ''}`}
                aria-current={st?.tok === k ? 'step' : undefined}>
                {t.kind === 'lit' ? t.text.replace(/\n/g, '\\n').replace(/\t/g, '\\t') : t.raw}</span>
            ))}
          </div>
        </div>
        {spec && <div className="m6-spec" aria-label="Parts of the current conversion specification">
          {F('flags', spec.flags)}{F('width', spec.width?.toString())}{F('precision', spec.prec !== undefined ? '.' + spec.prec : undefined)}
          {F('length modifier', spec.len)}{F('conversion', spec.conv)}{F('va_arg fetches', expectedType(spec))}
        </div>}
        <div className="m6-row">
          <span className="m6-row-label">arguments (teal = already fetched)</span>
          <div className="m6-toks" role="list">
            {args.length ? args.map((a, k) => <span key={k} role="listitem" className={`m6-tok ${usedUpTo.has(k) ? 'used' : ''} ${st?.argIdx.includes(k) ? 'cur' : ''}`}>{a.src}<span className="tiny muted"> {a.type}</span></span>)
              : <span className="small muted">none</span>}
          </div>
        </div>
        <div className="m6-row"><span className="m6-row-label">output so far (· = space, ↵ = newline; highlighted = added in this step)</span><Shown text={st?.out ?? ''} from={st ? prevOut.length : 0} /></div>
        <div className="vals"><Val label="characters output">{new TextEncoder().encode(st?.out ?? '').length}</Val><Val label="arguments used">{usedUpTo.size} of {args.length}</Val></div>
      </>}
    </LabFrame>
  );
}
