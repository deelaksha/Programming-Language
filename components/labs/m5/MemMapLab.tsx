'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { parseMaps, parseVars, regionOf, hexB, sizeStr } from '@/lib/viz/m5-memmap';
import { MAPS_SOURCE, MAPS_RUN1, MAPS_RUN2_VARS } from '@/lib/viz/m5-maps-data';

const GAP_NOTE = (a: bigint, b: bigint) => {
  const d = Number(b - a);
  if (d <= 0) return null;
  const u = d >= 2 ** 40 ? `${(d / 2 ** 40).toFixed(1)} TiB` : d >= 2 ** 30 ? `${(d / 2 ** 30).toFixed(1)} GiB` : d >= 2 ** 20 ? `${(d / 2 ** 20).toFixed(1)} MiB` : `${Math.round(d / 1024)} KiB`;
  return `unmapped gap of ${u}`;
};

/** A real /proc/self/maps, captured once, with the program's own objects located in it. */
export function MemMapLab() {
  const regions = useMemo(() => parseMaps(MAPS_RUN1), []);
  const vars = useMemo(() => parseVars(MAPS_RUN1), []);
  const run2 = useMemo(() => parseVars(MAPS_RUN2_VARS), []);
  // step 0 = the whole map; step k = the k-th variable, in printing order
  const { i, setI, controls } = useStepper(vars.length, 'maps', 'object');
  const [pick, setPick] = useState<number | null>(null);
  const v = i > 0 ? vars[i - 1] : null;
  const ri = v ? regionOf(regions, v.addr) : pick;
  const r = ri !== null && ri >= 0 ? regions[ri] : null;
  const ordered = regions.map((x, k) => ({ x, k })).reverse();   // highest address at the top, as usually drawn
  return (
    <LabFrame title="A real process memory map" kind="real"
      objective="Step through the program's objects (code, a string constant, globals, a heap block, an mmap block, printf and a local) and see which mapping of the address space holds each one.">
      <p className="m5-note">Captured output, not a simulation: the program below was run once on x86-64 Ubuntu 24.04 (Linux 7.0, gcc 13.3, glibc 2.39) and printed its own addresses and /proc/self/maps. Only the program's path was shortened to ./maps.
        ASLR was on, so every run gets different addresses: the table at the end compares two runs. Highest addresses are drawn at the top.</p>
      {controls}
      <StepNote tone={v ? 'ok' : undefined}>
        {v ? <><b className="mono">{v.name}</b> was printed as <span className="mono">{hexB(v.addr)}</span>. It lies in <b>{r?.label}</b> <span className="mono">{r && `${hexB(r.start)}–${hexB(r.end)} ${r.perms}`}</span>. {r?.explain}</>
          : r ? <><b>{r.label}</b> <span className="mono">{hexB(r.start)}–{hexB(r.end)} {r.perms}</span>: {r.explain}</>
            : 'Each line of /proc/self/maps is one mapping: a range of virtual addresses with permissions (r = read, w = write, x = execute, p = private copy-on-write) and, if it comes from a file, the file offset and path. Press Next to locate the objects, or click any mapping.'}
      </StepNote>
      <div className="m5-legend" aria-hidden>
        <span><i className="m5-sw" style={{ background: 'var(--cpu)' }} />code</span><span><i className="m5-sw" style={{ background: 'var(--accent)' }} />read-only data</span>
        <span><i className="m5-sw" style={{ background: 'var(--data)' }} />data/bss</span><span><i className="m5-sw" style={{ background: 'var(--ok)' }} />heap</span>
        <span><i className="m5-sw" style={{ background: 'var(--warn)' }} />anonymous mmap</span><span><i className="m5-sw" style={{ background: 'var(--err)' }} />stack</span>
        <span><i className="m5-sw" style={{ background: 'var(--text-3)' }} />libraries, kernel pages</span>
      </div>
      <div className="m5-map" role="list" aria-label="Mappings, highest address first">
        {ordered.map(({ x, k }, j) => {
          const below = ordered[j + 1]?.x;
          const gap = below ? GAP_NOTE(below.end, x.start) : null;
          const here = vars.filter(q => regionOf(regions, q.addr) === k);
          return (
            <div key={k} role="listitem">
              <button className={`m5-reg m5-k-${x.kind} ${ri === k ? 'on' : ''}`} onClick={() => { setI(0); setPick(k); }}
                aria-label={`${x.label}, ${hexB(x.start)} to ${hexB(x.end)}, ${x.perms}${x.path ? ', ' + x.path : ''}${here.length ? ', holds ' + here.map(q => q.name).join(', ') : ''}`} aria-pressed={ri === k}>
                <span className="a">{hexB(x.start)}</span>
                <span className="p">{x.perms}</span>
                <span>{x.label}{x.kind === 'lib' ? ` (${x.path.split('/').pop()})` : ''}</span>
                <span className="a">{sizeStr(x)}</span>
                {here.length > 0 && <span className="vars">{here.map(q => <span key={q.name} className={`m5-var ${v?.name === q.name ? 'on' : ''}`}>{q.name}</span>)}</span>}
              </button>
              {gap && Number(x.start - below!.end) > 0x100000 && <div className="m5-gap">⋯ {gap} ⋯</div>}
            </div>
          );
        })}
      </div>
      {r && <details className="lab-details"><summary>the raw line</summary><pre className="m5-code">{r.line}</pre></details>}
      <div className="lab-sub">
        <h4>Two runs of the same binary (ASLR)</h4>
        <div className="m5-scroll">
          <table className="m5-table" aria-label="Addresses in run 1 and run 2">
            <thead><tr><th>object</th><th>run 1</th><th>run 2</th><th>same low 12 bits?</th></tr></thead>
            <tbody>{vars.map((q, k) => {
              const b = run2[k]; const same = b && (q.addr & 0xfffn) === (b.addr & 0xfffn);
              return <tr key={q.name}><td className="mono">{q.name}</td><td className="mono">{hexB(q.addr)}</td><td className="mono">{b ? hexB(b.addr) : '—'}</td><td>{same ? 'yes' : 'no'}</td></tr>;
            })}</tbody>
          </table>
        </div>
        <p className="m5-note">Each region moved by a random multiple of the 4 KiB page size, so an object's offset inside its page (the last three hex digits) stayed the same. The stack was the exception: Linux also shifts the initial stack pointer by a random amount inside the page. Objects of the program itself (main, banner, counter, zeroed) moved together, because the whole executable is loaded at one random base.</p>
      </div>
      <details className="lab-details"><summary>the program that produced this output</summary><pre className="m5-code">{MAPS_SOURCE}</pre></details>
    </LabFrame>
  );
}
