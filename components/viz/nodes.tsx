'use client';
// Diagram nodes shared by all visualizations: a memory object (variable, pointer, array, string, heap block),
// its bytes, and its bits. Colours carry meaning (teal memory, amber pointers, purple functions, green
// changes, red errors) and every meaning is also written as text or a symbol.
import React from 'react';
import type { SceneObj } from '@/lib/viz/scene';
import { useAnchor } from './Diagram';

export const hex = (n: number) => '0x' + n.toString(16);
const hx2 = (b: number) => b.toString(16).toUpperCase().padStart(2, '0');

/** the bytes of an object, lowest address first; changed bytes show their old value */
export function ByteCells({ bytes, before, changed, base, max = 16, label = true }: {
  bytes: number[]; before?: number[]; changed: number[]; base: number; max?: number; label?: boolean;
}) {
  const shown = bytes.slice(0, max);
  return (
    <div className="vz-bytes" role="list" aria-label={`bytes from ${hex(base)}, lowest address first`}>
      {shown.map((b, i) => {
        const ch = changed.includes(i);
        return (
          <div key={i} className={`vz-byte ${ch ? 'changed' : ''}`} role="listitem"
            aria-label={`byte at ${hex(base + i)}: ${hx2(b)}${ch && before ? `, was ${hx2(before[i])}` : ''}`}>
            {ch && before && before[i] !== undefined && <span className="vz-was">{hx2(before[i])}</span>}
            <b>{hx2(b)}</b>
            {label && <span className="vz-off">+{i}</span>}
          </div>
        );
      })}
      {bytes.length > max && <div className="vz-byte more">+{bytes.length - max} more</div>}
    </div>
  );
}

/** the binary value of an integer object, most significant byte first, one group per byte */
export function BitGroups({ bytes, changed = [] }: { bytes: number[]; changed?: number[] }) {
  const order = bytes.map((b, i) => ({ b, i })).reverse();   // little-endian: the highest address holds the most significant byte
  return (
    <div className="vz-bits" aria-label="value in binary, most significant byte first">
      {order.map(({ b, i }) => (
        <span key={i} className={`vz-bitgrp ${changed.includes(i) ? 'changed' : ''}`} title={`byte +${i}`}>
          {b.toString(2).padStart(8, '0').replace(/(\d{4})(\d{4})/, '$1 $2')}
        </span>
      ))}
    </div>
  );
}

const isArr = (o: SceneObj) => !!o.v.elements && /\[\d*\]$/.test(o.v.type);

/** one memory object: name, type and size, its value (with the old value when it changed), address and bytes */
export function ObjectNode({ o, selected, onSelect, beginner, showBits, highlightIndex, outOfBounds, frameLabel }: {
  o: SceneObj; selected?: boolean; onSelect?: (k: string) => void; beginner?: boolean; showBits?: boolean;
  highlightIndex?: number; outOfBounds?: number; frameLabel?: string | null;
}) {
  const anchor = useAnchor();
  const v = o.v;
  const ptr = v.isPointer;
  const heap = o.heap;
  const tone = heap ? (heap.freed ? 'err' : 'heap') : ptr ? 'ptr' : v.region === 'text' ? 'fn' : 'mem';
  const changedVal = o.changed && o.before && o.before.display !== v.display;
  const cls = `vz-node ${tone} ${isArr(o) ? 'arr' : ''} ${o.changed ? 'is-changed' : ''} ${o.isNew ? 'is-new' : ''} ${selected ? 'selected' : ''} ${o.role}`;
  const name = heap ? (v.fields ? v.type : 'heap block') : v.name;
  const aria = `${name}, ${v.type}, ${v.size} bytes at ${hex(v.addr)}${ptr ? `, stores the address ${v.display}` : `, value ${v.display}`}${changedVal ? `, was ${o.before!.display}` : ''}`;
  return (
    <div className={cls} ref={anchor(o.key)} data-key={o.key}>
      <button className="vz-head" onClick={() => onSelect?.(o.key)} aria-pressed={!!selected} aria-label={aria}>
        <span className="vz-name">{name}</span>
        <span className="vz-type">{heap ? (v.fields ? `on the heap · ${v.size} bytes` : 'malloc') : v.type}{heap && !v.fields ? ` · ${heap.size !== null ? `${heap.size} usable bytes` : 'size unknown'}` : !heap ? ` · ${v.size} byte${v.size === 1 ? '' : 's'}` : ''}</span>
        {frameLabel && <span className="vz-frame-tag">{frameLabel}</span>}
        {o.isNew && <span className="vz-badge new">{heap ? 'allocated' : 'new'}</span>}
        {heap?.freed && <span className="vz-badge err">released by free()</span>}
        {o.changed && !o.isNew && <span className="vz-badge ok">changed</span>}
      </button>

      {v.fields ? (
        <Fields o={o} />
      ) : isArr(o) ? (
        <ArrayCells o={o} highlight={highlightIndex} oob={outOfBounds} />
      ) : ptr ? (
        <div className="vz-ptr-body">
          <div className="vz-row"><span className="vz-k">own address</span><code>{hex(v.addr)}</code></div>
          <div className="vz-stored" ref={anchor(`${o.key}#out`)}>
            <span className="vz-k">stores the address</span>
            {changedVal && <s className="vz-old">{o.before!.display}</s>}
            <b className={v.pointsTo ? '' : 'null'}>{v.pointsTo ? v.display : v.display === '0x0' || v.display === '(nil)' ? 'NULL (0x0)' : v.display}</b>
          </div>
        </div>
      ) : heap ? (
        <div className="vz-ptr-body">
          <div className="vz-row"><span className="vz-k">starts at</span><code>{hex(v.addr)}</code></div>
          <div className="vz-row"><span className="vz-k">contents</span><span className="faint">not captured by the trace</span></div>
        </div>
      ) : (
        <div className="vz-val-row">
          {changedVal && <><s className="vz-old">{o.before!.display}</s><span className="vz-to" aria-hidden>→</span></>}
          <b className={`vz-val ${changedVal ? 'flash' : ''}`}>{v.initialized || v.display ? v.display : '?'}</b>
          {!v.initialized && <span className="vz-badge warn">not set yet</span>}
        </div>
      )}

      {heap && v.fields && <div className="vz-row vz-addr"><span className="vz-k">address</span><code>{hex(v.addr)}</code></div>}
      {v.region === 'text' && <div className="vz-row vz-addr"><span className="vz-k">code starts at</span><code>{hex(v.addr)}</code></div>}
      {!heap && !isArr(o) && !ptr && v.region !== 'text' && <div className="vz-row vz-addr"><span className="vz-k">address</span><code>{hex(v.addr)}</code>{!beginner && <span className="faint"> – {hex(v.addr + v.size - 1)}</span>}</div>}
      {!heap && v.region !== 'text' && v.bytes.length > 0 && (!beginner || (!isArr(o) && !ptr && !v.fields)) && (
        <ByteCells bytes={v.bytes} before={o.before?.bytes} changed={o.changedBytes} base={v.addr} max={isArr(o) ? 24 : 16} />
      )}
      {showBits && !ptr && !heap && !isArr(o) && v.bytes.length <= 8 && <BitGroups bytes={v.bytes} changed={o.changedBytes} />}
    </div>
  );
}

/** struct or union members: name, value, offset; pointer members are arrow start points */
function Fields({ o }: { o: SceneObj }) {
  const anchor = useAnchor();
  const before = new Map((o.before?.fields ?? []).map(f => [f.name, f]));
  return (
    <div className="vz-fields" role="list" aria-label="members">
      {o.v.fields!.map(f => {
        const was = before.get(f.name);
        const ch = !!was && was.display !== f.display;
        const ptr = f.pointsTo !== undefined;
        return (
          <div key={f.name} className={`vz-field ${ptr ? 'ptr' : ''} ${ch ? 'changed' : ''}`} role="listitem" ref={ptr ? anchor(`${o.key}#f${f.name}`) : undefined}
            aria-label={`${f.name}: ${f.display}${ch ? `, was ${was!.display}` : ''}, offset ${f.offset}, ${f.size} bytes`}>
            <span className="vz-fname">.{f.name}</span>
            <span className="vz-fval">{ch && <s className="vz-old">{was!.display}</s>} <b className={ptr && !f.pointsTo ? 'null' : ''}>{ptr && !f.pointsTo ? 'NULL' : f.display}</b></span>
            <span className="vz-off">+{f.offset}{f.bits ? ` (${f.bits} bits)` : ''}</span>
          </div>
        );
      })}
    </div>
  );
}

/** array elements as cells with their index; strings show characters */
function ArrayCells({ o, highlight, oob }: { o: SceneObj; highlight?: number; oob?: number }) {
  const marks = o.markers ?? [];
  const at = (i: number) => marks.filter(m => m.i === i);
  const past = marks.filter(m => m.i === (o.v.elements?.length ?? 0));
  const outside = marks.filter(m => m.i < 0 || m.i > (o.v.elements?.length ?? 0));
  // a search range (lo..hi, left..right): the cells outside it are already ruled out
  const lo = marks.find(m => /^(lo|low|left|l|start|first)$/.test(m.name)), hi = marks.find(m => /^(hi|high|right|r|last)$/.test(m.name));
  const ruledOut = (i: number) => !!lo && !!hi && (i < lo.i || i > hi.i);
  const anchor = useAnchor();
  const els = o.v.elements ?? [];
  const es = els.length ? o.v.size / els.length : o.v.size;
  const isStr = /^char/.test(o.v.type);
  return (
    <div className="vz-array" role="list" aria-label={`${els.length} elements of ${es} byte${es === 1 ? '' : 's'}`}>
      {els.map((e, i) => {
        const ch = o.changedElems.includes(i);
        const m = isStr ? e.match(/'(.*)'$/) : null;
        const shown = isStr ? (m ? m[1] : e) : e;
        const was = ch && o.before?.elements ? o.before.elements[i] : undefined;
        return (
          <div key={i} className={`vz-cell ${ch ? 'changed' : ''} ${highlight === i ? 'active' : ''} ${at(i).length ? 'marked' : ''} ${ruledOut(i) ? 'out' : ''} ${isStr && shown === '\\0' ? 'nul' : ''}`}
            ref={anchor(`${o.key}#e${i}`)} role="listitem" aria-label={`[${i}] = ${e}${was ? `, was ${was}` : ''}${at(i).length ? `, ${at(i).map(m => m.name).join(' and ')} here` : ''}${ruledOut(i) ? ', ruled out' : ''}, at ${hex(o.v.addr + i * es)}`}>
            <span className="vz-idx">[{i}]</span>
            {was !== undefined && <s className="vz-old">{isStr ? (was.match(/'(.*)'$/)?.[1] ?? was) : was}</s>}
            <b>{shown}</b>
            {isStr && m && <span className="vz-off">{e.split(' ')[0]}</span>}
            <span className="vz-off">{hex(o.v.addr + i * es).slice(-4)}</span>
            {at(i).map(m => <span key={m.name} className="vz-mark">{m.name}</span>)}
          </div>
        );
      })}
      {past.length > 0 && oob === undefined && (
        <div className="vz-cell past" role="listitem" aria-label={`${past.map(m => m.name).join(', ')} = ${past[0].i}: one past the last element`}>
          <span className="vz-idx">[{past[0].i}]</span><b>·</b><span className="vz-off">end</span>
          {past.map(m => <span key={m.name} className="vz-mark">{m.name}</span>)}
        </div>
      )}
      {outside.length > 0 && <div className="vz-mark-note">{outside.map(m => `${m.name} = ${m.i}`).join(', ')} (outside the array{outside.some(m => m.i === -1) ? '; -1 usually means “none” or “empty”' : ''})</div>}
      {oob !== undefined && oob >= els.length && (
        <div className="vz-cell oob" ref={anchor(`${o.key}#e${oob}`)} role="listitem" aria-label={`[${oob}] is outside the array, at ${hex(o.v.addr + oob * es)}`}>
          <span className="vz-idx">[{oob}]</span><b>✕</b><span className="vz-off">outside {o.v.name}</span><span className="vz-off">{hex(o.v.addr + oob * es).slice(-4)}</span>
        </div>
      )}
    </div>
  );
}
