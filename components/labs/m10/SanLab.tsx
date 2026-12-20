'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { REPORTS } from '@/lib/viz/m10-captures';
import { RULES, reportSegments, shadowFor, shadowText, checkAccess } from '@/lib/viz/m10-san';

const KEYS = ['asan', 'ubsan', 'tsan', 'lsan'];

export function SanLab({ report = 'asan' }: { report?: string }) {
  const [k, setK] = useState(RULES[report] ? report : 'asan');
  const segs = useMemo(() => reportSegments(k), [k]);
  const lines = REPORTS[k].text.split('\n');
  const { i, setI, controls } = useStepper(segs.length, k, 'part');
  const seg = i === 0 ? null : segs[i - 1];
  const segOf = (n: number) => segs.findIndex(s => n >= s.from && n <= s.to);
  return (
    <LabFrame title="Read a real sanitizer report, line by line" kind="real"
      objective="Step through a real report: each part is highlighted and explained, so you learn where the important facts are in any report.">
      <div className="seg sm m10-tabs" role="group" aria-label="Choose a report">
        {KEYS.map(x => <button key={x} className={x === k ? 'on' : ''} aria-pressed={x === k} onClick={() => setK(x)}>{RULES[x].title.split(':')[0]}</button>)}
      </div>
      <p className="small muted"><b>{RULES[k].title}.</b> Captured with {RULES[k].tool}. {RULES[k].how}</p>
      {controls}
      <StepNote tone={i === segs.length ? 'ok' : undefined}>
        {seg ? <><b>{seg.title}</b> (line{seg.to > seg.from ? 's' : ''} {seg.from + 1}{seg.to > seg.from ? `–${seg.to + 1}` : ''}). {seg.note}</> : `Start: the report has ${lines.length} lines in ${segs.length} parts. Press Next, or click any line.`}
      </StepNote>
      <pre className="m10-rep" aria-label="Sanitizer report" tabIndex={0}>
        {lines.map((l, n) => {
          const s = segOf(n);
          const cls = seg && s === i - 1 ? 'on' : s < i - 1 ? 'seen' : 'todo';
          return <span key={n} className={cls} onClick={() => setI(s + 1)} aria-current={cls === 'on' ? 'true' : undefined}>{l || ' '}</span>;
        })}
      </pre>
      <details className="small"><summary>Source that produced this report ({REPORTS[k].file})</summary><pre className="m10-src">{REPORTS[k].src}</pre></details>
      {k === 'asan' && <ShadowModel />}
    </LabFrame>
  );
}

function ShadowModel() {
  const [size, setSize] = useState(36);
  const [idx, setIdx] = useState(9);
  const width = 4;
  const off = idx * width;
  const granules = Math.max(Math.ceil((Math.max(size, off + width)) / 8) + 1, 3);
  const sh = shadowFor(size, granules);
  const c = checkAccess(size, off, width);
  return (
    <div className="m10-col" aria-label="Shadow memory model">
      <h4 className="small">Model: how ASan decides that sq[{idx}] is bad</h4>
      <p className="tiny muted">Educational model of the rule ASan compiles into every access. Red zones are really larger than shown, and the shadow addresses are computed as (address &gt;&gt; 3) + a fixed offset.</p>
      <div className="lab-inputs">
        <label className="small">malloc size (bytes) <input type="number" min={1} max={64} value={size} onChange={e => setSize(Math.max(1, Math.min(64, Number(e.target.value) || 1)))} style={{ width: 64 }} /></label>
        <label className="small">write int index <input type="number" min={0} max={16} value={idx} onChange={e => setIdx(Math.max(0, Math.min(16, Number(e.target.value) || 0)))} style={{ width: 56 }} /></label>
        <span className="small muted">(an int is 4 bytes: bytes {off}..{off + width - 1})</span>
      </div>
      <div className="m10-gran" role="list" aria-label="Granules of 8 bytes with their shadow byte">
        {sh.map((s, g) => (
          <div key={g} className="m10-g" role="listitem" aria-label={`granule ${g}, bytes ${g * 8} to ${g * 8 + 7}, shadow ${shadowText(s)}`}>
            <div className="m10-g-bytes">
              {Array.from({ length: 8 }, (_, b) => {
                const n = g * 8 + b, acc = n >= off && n < off + width;
                return <span key={b} className={`m10-byte ${n >= size ? 'rz' : ''} ${acc ? 'acc' : ''} ${acc && n >= size ? 'bad' : ''}`}>{acc ? (n >= size ? '✗' : 'w') : ''}</span>;
              })}
            </div>
            <span className={`m10-g-sh ${g === c.granule ? 'on' : ''}`}>{shadowText(s)}</span>
            <span className="tiny muted">{g * 8}–{g * 8 + 7}</span>
          </div>
        ))}
      </div>
      <StepNote tone={c.ok ? 'ok' : 'err'}>
        The write touches granule {c.granule}, whose shadow byte is <b className="mono">{c.shadow}</b>.{' '}
        {c.shadow === '00' ? 'All 8 bytes are addressable: allowed.' : c.shadow === 'fa' ? 'That granule is red zone: error.' : `Only its first ${c.shadow.slice(1)} bytes are addressable; the write ends at byte ${(off % 8) + width - 1} of the granule: ${c.ok ? 'allowed' : 'error'}.`}{' '}
        {c.ok ? 'No report.' : `ASan would print "heap-buffer-overflow … located ${c.bytesPastEnd} bytes to the right of ${size}-byte region".`}
      </StepNote>
    </div>
  );
}
