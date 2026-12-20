'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper, Val } from '../common';
import { simulate, describe, CacheCfg } from '@/lib/viz/m10-cache';

const LINE_OPTS = [8, 16, 32, 64];

export function CacheLab() {
  const [rows, setRows] = useState(8);
  const [cols, setCols] = useState(8);
  const [lineBytes, setLineBytes] = useState(16);
  const [lines, setLines] = useState(4);
  const [order, setOrder] = useState<'row' | 'col'>('col');
  const cfg: CacheCfg = { rows, cols, elem: 4, lineBytes, lines, order };
  const res = useMemo(() => simulate(cfg), [rows, cols, lineBytes, lines, order]);   // eslint-disable-line react-hooks/exhaustive-deps
  const other = useMemo(() => simulate({ ...cfg, order: order === 'row' ? 'col' : 'row' }), [rows, cols, lineBytes, lines, order]); // eslint-disable-line react-hooks/exhaustive-deps
  const { i, controls } = useStepper(res.accesses.length, `${rows}-${cols}-${lineBytes}-${lines}-${order}`, 'access');
  const a = i === 0 ? null : res.accesses[i - 1];
  const done = res.accesses.slice(0, i);
  const hits = done.filter(x => x.hit).length, misses = done.length - hits;
  const visited = new Map(done.map(x => [`${x.r},${x.c}`, x.hit]));
  const cached = new Set(a?.cache ?? []);
  const per = lineBytes / 4;
  const num = (v: string, lo: number, hi: number, set: (n: number) => void) => set(Math.max(lo, Math.min(hi, Number(v) || lo)));
  const rowR = order === 'row' ? res : other, colR = order === 'col' ? res : other;
  return (
    <LabFrame title="Cache lines and traversal order" kind="sim"
      objective="Walk a 2-D int array row by row or column by column and count how often the data is already in the cache.">
      <p className="small muted">Educational model: one fully associative cache with LRU replacement and small, adjustable lines. This machine&apos;s real L1 data cache is 32 KiB, 8-way, with 64-byte lines, backed by L2 and L3 caches and hardware prefetchers, so real slowdowns are smaller than these miss counts suggest. Addresses are offsets from the start of the array.</p>
      <div className="lab-inputs">
        <label className="small">rows <input type="number" min={2} max={16} value={rows} onChange={e => num(e.target.value, 2, 16, setRows)} style={{ width: 52 }} /></label>
        <label className="small">cols <input type="number" min={2} max={16} value={cols} onChange={e => num(e.target.value, 2, 16, setCols)} style={{ width: 52 }} /></label>
        <label className="small">line size <select value={lineBytes} onChange={e => setLineBytes(+e.target.value)}>{LINE_OPTS.map(o => <option key={o} value={o}>{o} bytes ({o / 4} ints)</option>)}</select></label>
        <label className="small">cache lines <input type="number" min={1} max={32} value={lines} onChange={e => num(e.target.value, 1, 32, setLines)} style={{ width: 52 }} /></label>
        <div className="seg sm" role="group" aria-label="Traversal order">
          <button className={order === 'row' ? 'on' : ''} aria-pressed={order === 'row'} onClick={() => setOrder('row')}>row by row</button>
          <button className={order === 'col' ? 'on' : ''} aria-pressed={order === 'col'} onClick={() => setOrder('col')}>column by column</button>
        </div>
      </div>
      <pre className="m10-src tiny" aria-label="The loop being modelled">{order === 'row'
        ? `int grid[${rows}][${cols}];\nfor (int r = 0; r < ${rows}; r++)\n    for (int c = 0; c < ${cols}; c++)\n        sum += grid[r][c];   // next element is 4 bytes further`
        : `int grid[${rows}][${cols}];\nfor (int c = 0; c < ${cols}; c++)\n    for (int r = 0; r < ${rows}; r++)\n        sum += grid[r][c];   // next element is ${cols * 4} bytes further`}</pre>
      {controls}
      <StepNote tone={a ? (a.hit ? 'ok' : 'err') : undefined}>
        {a ? <><b>Access {a.k + 1}:</b> {describe(cfg, a)}</> : `Start: the cache is empty. Each memory line holds ${per} ints. Press Next to make the first access.`}
        {i === res.accesses.length && ` Done: ${res.hits} hits and ${res.misses} misses for ${res.accesses.length} accesses.`}
      </StepNote>
      <div className="m10-cache">
        <div className="m10-col">
          <h4 className="small">grid[r][c] — number = memory line; ✓ hit, ✗ miss</h4>
          <div className="m10-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 34px))` }} role="grid" aria-label={`Array of ${rows} by ${cols} ints`}>
            {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
              const line = Math.floor((r * cols + c) * 4 / lineBytes);
              const v = visited.get(`${r},${c}`);
              const cur = a && a.r === r && a.c === c;
              return (
                <div key={`${r}-${c}`} role="gridcell" className={`m10-cell ${line % 2 ? 'alt' : ''} ${cached.has(line) ? 'cached' : ''} ${cur ? 'cur' : ''}`}
                  aria-label={`grid ${r} ${c}, line ${line}${cached.has(line) ? ', in cache' : ''}${v === undefined ? '' : v ? ', hit' : ', miss'}`}>
                  <span>L{line}</span>{v !== undefined && <span className={v ? 'h' : 'm'}>{v ? '✓' : '✗'}</span>}
                </div>
              );
            }))}
          </div>
          <p className="tiny muted">Teal cells: their line is in the cache now. Orange outline: the current access.</p>
        </div>
        <div className="m10-col">
          <h4 className="small">Cache ({lines} line{lines > 1 ? 's' : ''}, least recently used first)</h4>
          <div className="m10-slots" aria-label="Cache contents">
            {Array.from({ length: lines }, (_, s) => {
              const ln = a?.cache[s];
              return <div key={s} className={`m10-slot ${ln === undefined ? 'empty' : ''} ${ln !== undefined && a?.line === ln ? 'cur' : ''}`}>
                {ln === undefined ? 'empty' : `L${ln}`}<small>{ln === undefined ? '' : `bytes ${ln * lineBytes}–${ln * lineBytes + lineBytes - 1}`}</small></div>;
            })}
          </div>
          {a?.evicted !== undefined && <p className="small"><span className="m10-pill err">EVICTED</span> L{a.evicted}</p>}
          <div className="vals"><Val label="hits">{hits}</Val><Val label="misses">{misses}</Val><Val label="hit rate">{done.length ? `${Math.round(hits / done.length * 100)}%` : '—'}</Val></div>
          <div className="m10-bar" aria-hidden><div className="h" style={{ width: `${done.length ? hits / res.accesses.length * 100 : 0}%` }} /><div className="m" style={{ width: `${done.length ? misses / res.accesses.length * 100 : 0}%` }} /></div>
          <table className="m10-tbl" aria-label="Totals for both orders">
            <thead><tr><th>order</th><th>misses</th><th>hit rate</th></tr></thead>
            <tbody>
              {[['row by row', rowR, 'row'], ['column by column', colR, 'col']].map(([n, r, o]) => {
                const R = r as typeof res;
                return <tr key={o as string} className={order === o ? 'on' : ''}><td>{n as string}</td><td>{R.misses}</td><td>{Math.round(R.hits / R.accesses.length * 100)}%</td></tr>;
              })}
            </tbody>
          </table>
          <p className="tiny muted">Both orders touch the same {res.linesTouched} lines. Row by row uses every int of a line before moving on.{cols * 4 >= lineBytes ? ` Column by column comes back to a line only in the next column, after visiting all ${rows} rows, so it hits only if the cache holds at least ${rows} lines.` : ' Here a whole row fits in one line, so column order also reuses lines quickly.'}</p>
        </div>
      </div>
    </LabFrame>
  );
}
