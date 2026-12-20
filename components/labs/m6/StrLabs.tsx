'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { traceStr, StrFn, Cell, showByte, traceCopy, copyError, overlaps, CopyMethod } from '@/lib/viz/m6';

/** One row of byte cells. */
function ByteCells({ label, bytes, cur, size, oob = [], extra }: {
  label: string; bytes: Cell[]; cur?: number; size?: number; oob?: number[]; extra?: (k: number) => { cls?: string; tag?: [string, string] } | undefined;
}) {
  return (
    <div className="m6-row">
      <span className="m6-row-label">{label}</span>
      <div className="m6-cells" role="list" aria-label={label}>
        {bytes.map((b, k) => {
          const x = extra?.(k);
          const past = size !== undefined && k >= size;
          const cls = ['m6-cell', b === null ? 'unset' : '', b === 0 ? 'nul' : '', k === cur ? 'cur' : '', oob.includes(k) ? 'oob' : past ? 'zone' : '', x?.cls ?? ''].join(' ');
          return (
            <div key={k} role="listitem" className={cls}
              aria-label={`[${k}] ${b === null ? 'not written' : b === 0 ? 'NUL terminator' : showByte(b)}${k === cur ? ', current' : ''}${past ? ', outside the array' : ''}`}>
              <small>{k}</small>
              <b>{showByte(b)}</b>
              <i>{b === null ? '··' : b.toString(16).padStart(2, '0')}</i>
              {k === cur && <span className="m6-tag focus">▲ i</span>}
              {oob.includes(k) && <span className="m6-tag err">OOB</span>}
              {x?.tag && <span className={`m6-tag ${x.tag[1]}`}>{x.tag[0]}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const FN_INFO: Record<StrFn, string> = {
  strlen: 'size_t strlen(const char *s): count the bytes before the first \\0.',
  strcpy: 'char *strcpy(char *dst, const char *src): copy src including its \\0. dst must be big enough; strcpy cannot check.',
  strncpy: 'char *strncpy(char *dst, const char *src, size_t n): write exactly n bytes; pad with \\0, but add no \\0 if src is n bytes or longer.',
  strcmp: 'int strcmp(const char *s1, const char *s2): compare byte by byte as unsigned char until a difference or the end.',
};

export function StrFnLab({ fn: fn0 = 'strlen' }: { fn?: StrFn }) {
  const [fn, setFn] = useState<StrFn>(fn0);
  const [a, setA] = useState('hello');
  const [b, setB] = useState(fn0 === 'strcmp' ? 'help' : fn0 === 'strncpy' ? 'router' : 'switch-01');
  const [size, setSize] = useState(fn0 === 'strncpy' ? 6 : 8);
  const [n, setN] = useState(6);
  const clamp = (s: string) => s.slice(0, 16);
  const steps = useMemo(() => traceStr(fn, a, b, size, n), [fn, a, b, size, n]);
  const { i, controls } = useStepper(steps.length - 1, `${fn}|${a}|${b}|${size}|${n}`, 'byte');
  const st = steps[i];
  const copy = fn === 'strcpy' || fn === 'strncpy';
  return (
    <LabFrame title="String functions, byte by byte" kind="sim"
      objective="Watch strlen, strcpy, strncpy and strcmp walk the bytes of a C string, and see why everything depends on the '\0' terminator.">
      <p className="small muted">A model of what the functions do, one byte per step (glibc's real versions read 16–64 bytes at a time with vector instructions, with the same result). Bytes are UTF-8; ? marks memory not written yet.</p>
      <LabInputs>
        <div className="seg sm" role="group" aria-label="Function">
          {(['strlen', 'strcpy', 'strncpy', 'strcmp'] as StrFn[]).map(f => <button key={f} className={fn === f ? 'on' : ''} aria-pressed={fn === f} onClick={() => setFn(f)}>{f}</button>)}
        </div>
        {fn === 'strlen' && <label className="small">s <input className="mono small m6-wide" value={a} onChange={e => setA(clamp(e.target.value))} aria-label="string s" /></label>}
        {fn === 'strcmp' && <>
          <label className="small">s1 <input className="mono small m6-num" style={{ width: 120 }} value={a} onChange={e => setA(clamp(e.target.value))} /></label>
          <label className="small">s2 <input className="mono small m6-num" style={{ width: 120 }} value={b} onChange={e => setB(clamp(e.target.value))} /></label></>}
        {copy && <>
          <label className="small">src <input className="mono small" style={{ width: 130 }} value={b} onChange={e => setB(clamp(e.target.value))} /></label>
          <label className="small">char dst[<input type="number" className="mono small m6-num" min={1} max={16} value={size} onChange={e => setSize(Math.max(1, Math.min(16, +e.target.value || 1)))} aria-label="size of dst" />]</label>
          {fn === 'strncpy' && <label className="small">n <input type="number" className="mono small m6-num" min={0} max={16} value={n} onChange={e => setN(Math.max(0, Math.min(16, +e.target.value || 0)))} /></label>}
        </>}
      </LabInputs>
      <p className="small mono muted">{FN_INFO[fn]}</p>
      {controls}
      <StepNote tone={st.tone}>{st.note}</StepNote>
      {fn === 'strlen' && <ByteCells label='s (string literal "…" plus its terminator)' bytes={st.a} cur={st.ia} />}
      {fn === 'strcmp' && <><ByteCells label="s1" bytes={st.a} cur={st.ia} /><ByteCells label="s2" bytes={st.b} cur={st.ib} /></>}
      {copy && <>
        <ByteCells label="src" bytes={st.b} cur={st.ib} />
        <ByteCells label={`dst: char[${size}] — dashed cells lie past its end`} bytes={st.a} cur={st.ia} size={size} oob={st.oob} />
      </>}
      <div className="m6-legend" aria-hidden><span className="l-nul">'\0' terminator</span><span className="l-cur">current byte</span>{copy && <span className="l-oob">written outside the array (UB)</span>}</div>
      <div className="vals">
        <Val label="returns">{st.result ?? '…'}</Val>
        {copy && <Val label="bytes written past the end">{st.oob.length}</Val>}
        {fn === 'strlen' && <Val label="bytes needed to store it">{st.result !== undefined ? `${+st.result + 1} (length + 1)` : '…'}</Val>}
      </div>
    </LabFrame>
  );
}

/* ---------------- memcpy / memmove ---------------- */
const INIT = Array.from('ABCDEFGHIJKL', c => c.charCodeAt(0));
const PRESETS: { label: string; src: number; dst: number; n: number }[] = [
  { label: 'dst after src, overlapping', src: 0, dst: 2, n: 6 },
  { label: 'dst before src, overlapping', src: 4, dst: 1, n: 6 },
  { label: 'no overlap', src: 0, dst: 6, n: 5 },
];
const METHODS: [CopyMethod, string][] = [['forward', 'forward byte loop (one possible memcpy)'], ['backward', 'backward byte loop'], ['memmove', 'memmove (picks the direction)']];

export function MemmoveLab() {
  const [src, setSrc] = useState(0);
  const [dst, setDst] = useState(2);
  const [n, setN] = useState(6);
  const [method, setMethod] = useState<CopyMethod>('forward');
  const err = copyError(INIT.length, src, dst, n);
  const steps = useMemo(() => err ? [] : traceCopy(INIT, src, dst, n, method), [err, src, dst, n, method]);
  const { i, controls } = useStepper(Math.max(0, steps.length - 1), `${src}|${dst}|${n}|${method}`, 'byte');
  const st = steps[i];
  const correct = useMemo(() => { const c = [...INIT]; if (!err) for (let k = 0; k < n; k++) c[dst + k] = INIT[src + k]; return c; }, [err, src, dst, n]);
  const done = st && i === steps.length - 1;
  const num = (v: number, set: (x: number) => void, label: string) => (
    <label className="small">{label} <input type="number" className="mono small m6-num" min={0} max={12} value={v} onChange={e => set(Math.max(0, Math.min(12, Math.trunc(+e.target.value) || 0)))} /></label>);
  return (
    <LabFrame title="memcpy vs memmove: copying between overlapping regions" kind="sim"
      objective="Copy n bytes inside one buffer and see why a copy that runs in the wrong direction reads bytes it has already overwritten.">
      <p className="small muted">Educational model on an example 12-byte buffer "ABCDEFGHIJKL", one byte per step. memcpy on overlapping regions is undefined behaviour in C: real memcpy implementations copy 16–64 bytes at a time in whatever order they choose, so the corrupted result shown here is one possibility, not a prediction. memmove is defined for overlap.</p>
      <LabInputs>
        {num(src, setSrc, 'src offset')}{num(dst, setDst, 'dst offset')}{num(n, setN, 'n')}
        {PRESETS.map(p => <button key={p.label} className="small" onClick={() => { setSrc(p.src); setDst(p.dst); setN(p.n); }}>{p.label}</button>)}
      </LabInputs>
      <div className="seg sm" role="group" aria-label="Copy method">
        {METHODS.map(([m, l]) => <button key={m} className={method === m ? 'on' : ''} aria-pressed={method === m} onClick={() => setMethod(m)}>{l}</button>)}
      </div>
      {err ? <StepNote tone="err">{err}</StepNote> : <>
        {controls}
        <StepNote tone={st.tone}>{st.note}</StepNote>
        <ByteCells label={`buf — src = buf + ${src} (teal underline), dst = buf + ${dst} (purple top bar)${overlaps(src, dst, n) ? ' — regions overlap' : ''}`} bytes={st.buf}
          extra={k => {
            const inS = k >= src && k < src + n, inD = k >= dst && k < dst + n;
            const cls = [inS ? 'src' : '', inD ? 'dst' : '', st.from === k && st.stale ? 'stale' : '', st.to === k ? 'cur' : '', done && st.wrong?.includes(k) ? 'wrong' : '', !inS && !inD ? 'dim' : ''].join(' ');
            const tag: [string, string] | undefined = st.from === k ? (st.stale ? ['READ ✗', 'err'] : ['READ', 'data']) : st.to === k ? ['WRITE', 'cpu'] : done && st.wrong?.includes(k) ? ['WRONG', 'err'] : undefined;
            return { cls, tag };
          }} />
        <ByteCells label="a correct copy (what memmove guarantees)" bytes={correct} extra={k => ({ cls: k >= dst && k < dst + n ? 'dst' : 'dim' })} />
        <div className="m6-legend" aria-hidden><span className="l-src">source region</span><span className="l-dst">destination region</span><span className="l-cur">byte written now</span><span className="l-stale">read a byte this copy already overwrote</span></div>
        <div className="vals">
          <Val label="overlap">{overlaps(src, dst, n) ? 'yes' : 'no'}</Val>
          <Val label="direction">{method === 'memmove' ? (overlaps(src, dst, n) && dst > src ? 'backward (chosen)' : 'forward (chosen)') : method}</Val>
          <Val label="wrong bytes">{done ? st.wrong!.length : '…'}</Val>
        </div>
      </>}
    </LabFrame>
  );
}
