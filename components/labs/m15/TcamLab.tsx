'use client';
import { useMemo, useState } from 'react';
import { BitRow, LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { TCAM_EXAMPLE, TEntry, WIDTH, bin, expansion, mismatchBits, parsePattern, patternOf, traceTcam } from '@/lib/viz/m15tcam';

export default function TcamLab() {
  const [entries, setEntries] = useState<TEntry[]>(TCAM_EXAMPLE);
  const [key, setKey] = useState(0b10101100);
  const tr = useMemo(() => traceTcam(entries, key), [entries, key]);
  const { i, controls } = useStepper(tr.steps.length, JSON.stringify([entries, key]), 'step');
  const st = i > 0 ? tr.steps[i - 1] : null;
  const keyBits = bin(key).split('').map(Number);
  const edit = (k: number, f: Partial<TEntry>) => setEntries(es => es.map((e, j) => (j === k ? { ...e, ...f } : e)));
  const invalid = entries.map(e => parsePattern(e.pattern) === null);
  const winner = st?.phase === 'encode' ? st.winner : null;

  return (
    <LabFrame title="TCAM: ternary match with priority" kind="sim"
      objective="Write value/mask patterns (0, 1 or x = don't care), choose a key, and see every row compare at once and the priority encoder pick the winner.">
      <p className="small muted">Model with an 8-bit key so each bit is visible; real TCAM keys are far wider (the width depends on the chip and the table). Patterns, priorities and actions are examples.</p>
      <LabInputs>
        <div>
          <div className="small">Search key (click bits to flip): <span className="mono">{bin(key)}</span> = {key}</div>
          <BitRow bits={keyBits} onToggle={b => setKey(k => k ^ (1 << (WIDTH - 1 - b)))} />
        </div>
      </LabInputs>

      <div className="m15-scroll">
        <table className="m15-tbl m15-tcam" aria-label="TCAM entries as written by software">
          <caption className="small">Entries as software wrote them (edit them)</caption>
          <thead><tr><th>#</th><th>pattern (MSB → LSB)</th><th>priority</th><th>action</th><th>exact entries it replaces</th><th /></tr></thead>
          <tbody>{entries.map((e, k) => (
            <tr key={k} className={invalid[k] ? 'bad' : ''}>
              <td>{k}</td>
              <td><input className="small mono m15-pat" value={e.pattern} aria-label={`pattern of entry ${k}`} aria-invalid={invalid[k]} onChange={ev => edit(k, { pattern: ev.target.value })} /></td>
              <td><input type="number" className="small m15-num" value={e.prio} aria-label={`priority of entry ${k}`} onChange={ev => edit(k, { prio: +ev.target.value || 0 })} /></td>
              <td><input className="small m15-act" value={e.action} aria-label={`action of entry ${k}`} onChange={ev => edit(k, { action: ev.target.value.slice(0, 20) })} /></td>
              <td className="mono">{invalid[k] ? '8 chars of 0/1/x' : expansion(parsePattern(e.pattern)!)}</td>
              <td><button className="small" aria-label={`remove entry ${k}`} onClick={() => setEntries(es => es.filter((_, j) => j !== k))} disabled={entries.length <= 1}>✕</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="m15-row">
        <button className="small" disabled={entries.length >= 8} onClick={() => setEntries(es => [...es, { pattern: 'xxxx0000', prio: 1, action: 'permit' }])}>Add entry</button>
        <button className="small" onClick={() => { setEntries(TCAM_EXAMPLE); setKey(0b10101100); }}>Restore the example</button>
      </div>

      {controls}
      <StepNote tone={st?.phase === 'encode' ? (st.winner === null ? 'warn' : 'ok') : undefined}>
        {st ? st.note : 'Press Next. First the software places entries into hardware rows, then the key is compared with every row.'}
      </StepNote>

      <div className="m15-scroll">
        <table className="m15-tbl m15-tcam" aria-label="TCAM rows in hardware order">
          <caption className="small">Hardware rows (order = priority order). Bits: green = equal, red ✕ = differs, gray x = ignored</caption>
          <thead><tr><th>row</th><th>bits b7 … b0</th><th>prio</th><th>action</th><th>result</th></tr></thead>
          <tbody>
            <tr className="m15-keyrow"><td>key</td><td><span className="m15-bits">{keyBits.map((b, j) => <span key={j} className="m15-bit key">{b}</span>)}</span></td><td /><td /><td /></tr>
            {tr.rows.map((r, k) => {
              const res = st ? st.results[k] : null;
              const mm = res !== null ? mismatchBits(key, r.t) : [];
              const p = patternOf(r.t);
              return (
                <tr key={k} className={`${st?.focus === k && st.phase === 'compare' ? 'focus' : ''} ${winner === k ? 'hit ok' : ''}`}>
                  <td>{k}{winner === k && <span aria-label="winner"> ◀</span>}</td>
                  <td><span className="m15-bits">{p.split('').map((c, j) => (
                    <span key={j} className={`m15-bit ${c === 'x' ? 'dc' : res === null ? '' : mm.includes(j) ? 'no' : 'yes'}`}>{c === 'x' ? 'x' : mm.includes(j) && res !== null ? '✕' : c}</span>
                  ))}</span></td>
                  <td>{r.prio}</td><td>{r.action}</td>
                  <td>{res === null ? '…' : res ? <b className="m15-ok">match</b> : <span className="m15-no">no</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="vals">
        <Val label="rows matching">{st ? st.results.filter(Boolean).length : '—'}</Val>
        <Val label="winner (priority encoder)">{winner === null || winner === undefined ? '—' : `row ${winner}: ${tr.rows[winner].action}`}</Val>
        <Val label="exact-match entries needed instead">{tr.rows.reduce((s, r) => s + expansion(r.t), 0)}</Val>
      </div>
    </LabFrame>
  );
}
