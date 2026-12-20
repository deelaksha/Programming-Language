'use client';
import { useEffect, useState } from 'react';
import type { FrameView, Snapshot } from '@/lib/cinterp/types';

/**
 * Graphical call stack: one card per active frame (top = running). A frame pushed in this step slides in;
 * a frame popped in this step is shown fading out with its return. Any frame can be selected to inspect it.
 */
export default function CallStackView({ snap, prev, real }: { snap: Snapshot; prev?: Snapshot; real: boolean }) {
  const frames = [...snap.frames].reverse();                     // top first
  const pushed = prev && snap.frames.length > prev.frames.length ? snap.frames[snap.frames.length - 1].id : null;
  const popped = prev && snap.frames.length < prev.frames.length ? prev.frames[prev.frames.length - 1] : null;
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => { setSel(null); }, [snap.frames.length]);
  const selected = frames.find(f => f.id === sel) ?? frames[0];
  return (
    <div className="cs">
      <p className="cs-note small">
        {pushed !== null ? <><b>Frame created:</b> {snap.frames[snap.frames.length - 1].func}() was called{snap.caller ? <> by {snap.caller}()</> : null}. Its parameters received copies of the arguments, and it has its own locals.</>
          : popped ? <><b>Frame removed:</b> {popped.func}() returned to {snap.func}(). Its parameters and locals no longer exist.</>
          : <>Top card = the function running now. Each call adds a card; each return removes one.</>}
      </p>
      <div className="cs-grid">
        <ol className="cs-stack" aria-label="Call stack, running function first">
          {popped && <li className="cs-frame popped" aria-label={`${popped.func} returned`}><div className="cs-fh"><b>{popped.func}()</b><span>returned</span></div></li>}
          {frames.map((f, i) => (
            <li key={f.id} className={`cs-frame ${i === 0 ? 'top' : ''} ${f.id === pushed ? 'pushed' : ''} ${selected?.id === f.id ? 'sel' : ''}`}>
              <button className="cs-fh" onClick={() => setSel(f.id)} aria-pressed={selected?.id === f.id}>
                <b>{f.func}({f.args})</b>
                <span>{i === 0 ? 'running' : `waiting at line ${frames[i - 1].callLine ?? '?'}`}</span>
              </button>
            </li>
          ))}
          <li className="cs-base">{real ? 'called by the C runtime (_start → __libc_start_main)' : 'called by the C runtime'}</li>
        </ol>
        {selected && <FrameDetail f={selected} isTop={selected.id === frames[0]?.id} real={real} />}
      </div>
    </div>
  );
}

function FrameDetail({ f, isTop, real }: { f: FrameView; isTop: boolean; real: boolean }) {
  const params = f.vars.filter(v => v.kind === 'param'), locals = f.vars.filter(v => v.kind !== 'param');
  const [lo, hi] = frameRange(f.vars);
  const row = (v: FrameView['vars'][number]) => (
    <tr key={v.name + v.addr}><td className="mono cs-n">{v.name}</td><td className="muted">{v.type}</td><td className="mono">{v.initialized ? v.display : <span className="warn-text">not set</span>}</td>
      <td className="mono muted">0x{v.addr.toString(16)}</td></tr>
  );
  return (
    <div className="cs-detail" aria-live="polite">
      <h5>{f.func}() {isTop ? '— running' : '— paused'}</h5>
      <p className="small muted">{f.callLine ? `Called from line ${f.callLine}.` : 'Called by the C runtime.'} {f.vars.length ? `Its named objects occupy 0x${lo.toString(16)}–0x${hi.toString(16)} (${hi - lo + 1} bytes, both ends inclusive; the frame itself also holds the return address and saved registers)${real ? ', from gdb.' : ', illustrative addresses.'}` : 'It has no named objects.'}</p>
      {params.length > 0 && <><div className="cs-sub">parameters</div><table className="cs-t"><tbody>{params.map(row)}</tbody></table></>}
      {locals.length > 0 && <><div className="cs-sub">local variables</div><table className="cs-t"><tbody>{locals.map(row)}</tbody></table></>}
      {!f.vars.length && <p className="small muted">No parameters or locals.</p>}
      <p className="tiny muted">The C standard does not require a stack. Compilers may keep some of these values in registers instead; this view shows the objects as the {real ? 'debugger' : 'simulator'} reports them.</p>
    </div>
  );
}

/** Inclusive [first byte, last byte] covered by a frame's named objects: lowest start to the end of the highest object. */
export function frameRange(vars: { addr: number; size: number }[]): [number, number] {
  if (!vars.length) return [0, 0];
  return [Math.min(...vars.map(v => v.addr)), Math.max(...vars.map(v => v.addr + Math.max(1, v.size) - 1))];
}
