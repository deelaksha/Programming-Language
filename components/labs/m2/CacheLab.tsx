'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper, Val } from '../common';
import { simulate, stats, split, presetAddrs, accessNote, hex, bin, PRESETS, Preset, ADDR_BITS, CacheCfg } from '@/lib/viz/m2cache';

const PRESET_LABEL: Record<Preset, string> = { sequential: 'sequential ints', conflict: 'a[i] and b[i] (conflict)', column: 'matrix column', custom: 'custom' };

export function CacheLab({ lineSize: l0 = 16, sets: s0 = 8, ways: w0 = 1, preset: p0 = 'sequential' }: { lineSize?: number; sets?: number; ways?: number; preset?: Preset }) {
  const [lineSize, setLine] = useState(l0), [sets, setSets] = useState(s0), [ways, setWays] = useState(w0);
  const [preset, setPreset] = useState<Preset>(p0);
  const [custom, setCustom] = useState('0x1000 0x1004 0x1040 0x1000 0x1080 0x1004');
  const cfg: CacheCfg = { lineSize, sets, ways };
  const addrs = useMemo(() => presetAddrs(preset, cfg, custom), [preset, lineSize, sets, ways, custom]); // eslint-disable-line react-hooks/exhaustive-deps
  const acc = useMemo(() => simulate(cfg, addrs), [addrs, lineSize, sets, ways]); // eslint-disable-line react-hooks/exhaustive-deps
  const st = useStepper(acc.length, `${lineSize}-${sets}-${ways}-${addrs.join(',')}`, 'access');
  const cur = st.i > 0 ? acc[st.i - 1] : null;
  const sp = split(cfg);
  const s = stats(acc.slice(0, st.i));
  const state = cur?.state ?? Array.from({ length: sets }, () => Array.from({ length: ways }, () => ({ valid: false, tag: 0, lastUse: -1 })));
  const bits = cur ? bin(cur.addr, ADDR_BITS).split('') : null;
  const fieldOf = (k: number) => (k < sp.tagBits ? 'tag' : k < sp.tagBits + sp.indexBits ? 'index' : 'offset');
  const seg = (label: string, vals: number[], v: number, set: (n: number) => void) => (
    <label className="small">{label} <span className="seg sm m2-segwrap" role="group" aria-label={label}>{vals.map(x => <button key={x} className={v === x ? 'on' : ''} aria-pressed={v === x} onClick={() => set(x)}>{x}</button>)}</span></label>
  );
  return (
    <LabFrame title="Cache simulator: tag, index, offset" kind="sim"
      objective="Feed a stream of addresses through a small cache, see how each address is split, and watch hits, misses and evictions.">
      <p className="small muted">Educational model: 16-bit addresses, LRU replacement, total size {lineSize * sets * ways} bytes. Real caches are bigger; this machine's L1 data cache (as reported by Linux in /sys) is 32 KiB, 8-way, 64 sets of 64-byte lines.</p>
      <LabInputs>
        {seg('line bytes', [8, 16, 32], lineSize, setLine)}
        {seg('sets', [2, 4, 8], sets, setSets)}
        {seg('ways', [1, 2, 4], ways, setWays)}
      </LabInputs>
      <LabInputs>
        <div className="seg sm m2-segwrap" role="group" aria-label="Access pattern">{PRESETS.map(p => <button key={p} className={preset === p ? 'on' : ''} aria-pressed={preset === p} onClick={() => setPreset(p)}>{PRESET_LABEL[p]}</button>)}</div>
        {preset === 'custom' && <input className="mono m2-in" aria-label="Addresses in hex, separated by spaces" value={custom} onChange={e => setCustom(e.target.value)} />}
      </LabInputs>
      {st.controls}
      <StepNote tone={cur ? (cur.hit ? 'ok' : 'warn') : undefined}>
        {cur ? accessNote(cfg, cur) : `Start: the cache is empty (every valid bit is 0). ${addrs.length} accesses are queued. Address = ${sp.tagBits} tag bits | ${sp.indexBits} index bits | ${sp.offsetBits} offset bits.`}
      </StepNote>
      <div className="m2-addr" aria-label={cur ? `Address ${hex(cur.addr)} split into tag, index and offset` : 'Address split'}>
        {(bits ?? Array(ADDR_BITS).fill('·')).map((b, k) => <span key={k} className={`m2-bit ${fieldOf(k)}`}>{b}</span>)}
        <div className="m2-legend small">
          <span className="m2-key tag">tag ({sp.tagBits} bits{cur ? ` = ${hex(cur.tag, 1)}` : ''})</span>
          <span className="m2-key index">index ({sp.indexBits} bits{cur ? ` = set ${cur.index}` : ''})</span>
          <span className="m2-key offset">offset ({sp.offsetBits} bits{cur ? ` = byte ${cur.offset}` : ''})</span>
        </div>
      </div>
      <div className="m2-scroll">
        <table className="t m2-cache" aria-label="Cache contents">
          <thead><tr><th>set</th>{Array.from({ length: ways }, (_, w) => <th key={w}>way {w}</th>)}</tr></thead>
          <tbody>{state.map((row, si) => (
            <tr key={si} className={cur && cur.index === si ? 'm2-curset' : ''}>
              <th>{si}</th>
              {row.map((w, wi) => {
                const here = cur && cur.index === si && cur.way === wi;
                return (
                  <td key={wi} className={here ? (cur!.hit ? 'm2-hit' : 'm2-miss') : ''}>
                    {w.valid ? <span className="mono">V=1 tag {hex(w.tag, 1)}</span> : <span className="muted mono">V=0 empty</span>}
                    {here && <b className="small"> {cur!.hit ? '✓ HIT' : '✗ MISS → filled'}</b>}
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="m2-chips" role="list" aria-label="Access stream">
        {acc.map((a, k) => (
          <span role="listitem" key={k} className={`m2-chip ${k < st.i ? (a.hit ? 'hit' : 'miss') : ''} ${k === st.i - 1 ? 'cur' : ''}`}>
            {hex(a.addr)}{k < st.i ? (a.hit ? ' H' : ' M') : ''}
          </span>
        ))}
      </div>
      <div className="vals">
        <Val label="hits">{s.hits}</Val><Val label="misses">{s.misses}</Val><Val label="hit rate">{st.i ? `${s.rate}%` : '—'}</Val>
      </div>
    </LabFrame>
  );
}
