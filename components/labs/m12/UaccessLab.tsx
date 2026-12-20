'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { simulateCopy, parseAddr, EXAMPLE_PAGES, PAGE, TASK_SIZE_MAX, Dir } from '@/lib/viz/m12-uaccess';
import { KernelListings } from './Listing';

const PRESETS: { label: string; dir: Dir; addr: string; len: number }[] = [
  { label: 'fits in one page', dir: 'to_user', addr: '0x5f00', len: 64 },
  { label: 'runs into a read-only page', dir: 'to_user', addr: '0x5ff0', len: 32 },
  { label: 'read crosses into unmapped', dir: 'from_user', addr: '0x6ff8', len: 16 },
  { label: 'kernel address', dir: 'to_user', addr: '0xffff888000001000', len: 8 },
];

export function UaccessLab({ listing }: { listing?: string | string[] }) {
  const [dir, setDir] = useState<Dir>('to_user');
  const [addrText, setAddrText] = useState('0x5ff0');
  const [len, setLen] = useState(32);
  const addr = parseAddr(addrText);
  const res = useMemo(() => addr === null ? null : simulateCopy(dir, addr, Math.max(0, Math.min(len, 8192))), [dir, addr, len]);
  const { i, controls } = useStepper(res ? res.steps.length - 1 : 0, `${dir}-${addrText}-${len}`, 'step');
  const st = res?.steps[Math.min(i, (res?.steps.length ?? 1) - 1)];
  const lo = addr ?? 0n, hi = lo + BigInt(len);
  const need = dir === 'to_user' ? 'write' : 'read';
  return (
    <LabFrame title="Crossing the user/kernel boundary safely" kind="sim"
      objective="Choose a direction, a user address and a length. Step through the range check, the page-by-page copy and what happens on a fault, and see what the function returns.">
      <p className="small muted">Model with example addresses: three 4 KiB user pages at 0x5000–0x7fff stand in for a real process. The range limit {`0x${TASK_SIZE_MAX.toString(16)}`} is the real end of user space on x86-64 with 4-level paging.</p>
      <LabInputs>
        <div className="seg sm" role="group" aria-label="Direction">
          <button className={dir === 'to_user' ? 'on' : ''} aria-pressed={dir === 'to_user'} onClick={() => setDir('to_user')}>copy_to_user (driver read)</button>
          <button className={dir === 'from_user' ? 'on' : ''} aria-pressed={dir === 'from_user'} onClick={() => setDir('from_user')}>copy_from_user (driver write)</button>
        </div>
        <label className="small">user address <input className="mono small m12-in" value={addrText} onChange={e => setAddrText(e.target.value)} aria-label="user address" /></label>
        <label className="small">length <input className="mono small m12-in-s" type="number" min={0} max={8192} value={len} onChange={e => setLen(Math.max(0, Math.min(8192, +e.target.value || 0)))} aria-label="length in bytes" /></label>
      </LabInputs>
      <div className="m12-scen" role="group" aria-label="Presets">
        {PRESETS.map(p => <button key={p.label} className="m12-chip" onClick={() => { setDir(p.dir); setAddrText(p.addr); setLen(p.len); }}>{p.label}</button>)}
      </div>
      {addr === null ? <StepNote tone="err">Type an address in hex (0x5ff0) or decimal.</StepNote> : res && st && (<>
        {controls}
        <div className="m12-pages" role="list" aria-label="User pages">
          {EXAMPLE_PAGES.map(p => {
            const inRange = hi > BigInt(p.base) && lo < BigInt(p.base + PAGE);
            const cur = st.page === p.base;
            const ok = p.perm === 'rw' || (p.perm === 'r' && dir === 'from_user');
            return (
              <div key={p.base} role="listitem" className={`m12-page ${p.perm} ${inRange ? 'hit' : ''} ${cur ? 'cur' : ''}`}>
                <span className="mono">0x{p.base.toString(16)}</span>
                <b>{p.label}</b>
                <span className="tiny">{inRange ? (ok ? `✓ can ${need}` : `✗ cannot ${need}`) : 'not touched'}{cur ? ' · current' : ''}</span>
              </div>
            );
          })}
        </div>
        <StepNote tone={st.tone}><b>{st.title}.</b> {st.note}</StepNote>
        <div className="vals">
          <Val label="bytes copied so far">{st.copied}</Val>
          <Val label="function returns (not copied)">{i === res.steps.length - 1 ? res.notCopied : '…'}</Val>
          <Val label="driver returns">{i === res.steps.length - 1 ? res.ret : '…'}</Val>
        </div>
      </>)}
      <KernelListings keys={listing} />
    </LabFrame>
  );
}
