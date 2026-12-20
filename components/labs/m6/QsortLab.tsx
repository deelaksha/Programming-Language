'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { Cells } from '../ds/kit';
import { traceSort, traceBsearch, Cmp, CMP_SRC } from '@/lib/viz/m6';

const INT_MIN = -2147483648, INT_MAX = 2147483647;
function parseInts(s: string): number[] | string {
  const parts = s.split(',').map(x => x.trim()).filter(Boolean);
  if (parts.length > 10) return 'At most 10 numbers.';
  const v = parts.map(Number);
  if (v.some(x => !Number.isInteger(x) || x < INT_MIN || x > INT_MAX)) return `Whole numbers in the int range ${INT_MIN} … ${INT_MAX}, separated by commas.`;
  return v;
}

export function QsortLab({ mode: mode0 = 'qsort' }: { mode?: 'qsort' | 'bsearch' }) {
  const [mode, setMode] = useState(mode0);
  const [text, setText] = useState('42, -7, 2147483647, 0, -2147483648, 13');
  const [cmp, setCmp] = useState<Cmp>('asc');
  const [key, setKey] = useState(13);
  const data = parseInts(text);
  const sorted = useMemo(() => typeof data === 'string' ? [] : [...data].sort((a, b) => a - b), [data]);
  const sortSteps = useMemo(() => typeof data === 'string' ? [] : traceSort(data, cmp), [data, cmp]);
  const bsSteps = useMemo(() => traceBsearch(sorted, key), [sorted, key]);
  const total = mode === 'qsort' ? sortSteps.length - 1 : bsSteps.length - 1;
  const { i, controls } = useStepper(Math.max(0, total), `${mode}|${text}|${cmp}|${key}`, mode === 'qsort' ? 'call' : 'comparison');
  const ss = sortSteps[Math.min(i, sortSteps.length - 1)];
  const bs = bsSteps[Math.min(i, bsSteps.length - 1)];
  return (
    <LabFrame title="qsort and bsearch: the comparator decides everything" kind="sim"
      objective="See how a generic sort and binary search work only through your comparator's return value, and how an overflowing comparator breaks the order.">
      <p className="small muted">Model: the sort here is an insertion sort, chosen because it is easy to follow. glibc's qsort uses a different algorithm (in glibc 2.39 a merge sort with a scratch buffer), and the C standard specifies neither the algorithm nor stability; only the comparator contract is the same. The bsearch loop mirrors glibc's.</p>
      <LabInputs>
        <div className="seg sm" role="group" aria-label="Function">
          <button className={mode === 'qsort' ? 'on' : ''} aria-pressed={mode === 'qsort'} onClick={() => setMode('qsort')}>qsort</button>
          <button className={mode === 'bsearch' ? 'on' : ''} aria-pressed={mode === 'bsearch'} onClick={() => setMode('bsearch')}>bsearch</button>
        </div>
        <label className="small">ints <input className="mono small" style={{ width: 'min(320px, 100%)' }} value={text} onChange={e => setText(e.target.value)} aria-label="array values, comma separated" /></label>
        {mode === 'bsearch' && <label className="small">key <input type="number" className="mono small m6-num" style={{ width: 110 }} value={key} onChange={e => setKey(Math.trunc(+e.target.value) || 0)} /></label>}
      </LabInputs>
      {mode === 'qsort' && <div className="seg sm" role="group" aria-label="Comparator">
        {(['asc', 'desc', 'sub'] as Cmp[]).map(c => <button key={c} className={cmp === c ? 'on' : ''} aria-pressed={cmp === c} onClick={() => setCmp(c)}>{c === 'asc' ? 'ascending' : c === 'desc' ? 'descending' : 'a − b (buggy)'}</button>)}
      </div>}
      <pre className="m6-cmp" aria-label="comparator source">{`int cmp(const void *pa, const void *pb) {
    int x = *(const int *)pa, y = *(const int *)pb;
    ${mode === 'qsort' ? CMP_SRC[cmp] : CMP_SRC.asc}
}
${mode === 'qsort' ? `qsort(a, n, sizeof a[0], cmp);` : `int *p = bsearch(&key, a, n, sizeof a[0], cmp);   /* key first, element second */`}`}</pre>
      {typeof data === 'string' ? <StepNote tone="err">{data}</StepNote> : <>
        {controls}
        {mode === 'qsort' ? <>
          <StepNote tone={ss.tone}>{ss.note}</StepNote>
          <Cells label="a[]" cells={ss.a} hl={ss.i !== undefined ? [ss.i, ss.j!] : []} ptr={ss.i !== undefined ? { 'cmp ▲': ss.i, '▲': ss.j! } : {}} />
          <div className="vals"><Val label="comparator calls">{ss.calls}</Val><Val label="sorted prefix">{Math.min(ss.sorted, ss.a.length)} of {ss.a.length}</Val>
            {ss.bad && <Val label="this call">overflowed (UB)</Val>}</div>
        </> : <>
          <StepNote tone={bs.tone}>{bs.note}</StepNote>
          <Cells label="a[] (sorted ascending first)" cells={sorted} hl={bs.mid !== undefined ? [bs.mid] : []}
            ptr={{ l: bs.lo < sorted.length ? bs.lo : null, mid: bs.mid ?? null }} dimFrom={undefined} />
          <p className="small muted">Candidates left: [{bs.lo}, {bs.hi}) — {Math.max(0, bs.hi - bs.lo)} element{bs.hi - bs.lo === 1 ? '' : 's'}.</p>
          <div className="vals"><Val label="comparisons">{bsSteps.slice(0, i + 1).filter(s => s.r !== undefined).length}</Val>
            <Val label="returns">{bs.found === undefined ? '…' : bs.found === null ? 'NULL' : `&a[${bs.found}]`}</Val></div>
        </>}
      </>}
    </LabFrame>
  );
}
