'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { layout, byteOwners, sortByAlign, containerOf, PRESETS, STRUCTS, StructDef, Layout } from '@/lib/viz/m7d-layout';

const TONES = ['m7-f0', 'm7-f1', 'm7-f2', 'm7-f3', 'm7-f4'];
const BASE = 0x55d0c0a012a0n;   // example address of the struct object
const hx = (n: bigint | number) => '0x' + n.toString(16);

function declText(def: StructDef, packed: boolean) {
  const nested = Array.from(new Set(def.fields.map(f => f.type).filter(t => STRUCTS[t])));
  const sub = nested.map(t => `${t} { ${STRUCTS[t].fields.map(f => `${f.type} ${f.name};`).join(' ')} };`);
  return { sub, head: `${def.name} {`, tail: `}${packed ? ' __attribute__((packed))' : ''};` };
}

function ByteGrid({ l, upto, focus, marks, dimBefore }: { l: Layout; upto: number; focus: number | null; marks?: Record<number, string>; dimBefore?: number }) {
  const owners = byteOwners(l);
  return (
    <div className="m7-bytes" role="list" aria-label={`${l.size} bytes of ${l.name}, by offset`}>
      {owners.map((o, b) => {
        const placed = o >= 0 && o < upto;
        const padShown = o === -1 && (upto > l.fields.length || l.fields.some((f, k) => k < upto && f.offset > b));
        const name = o >= 0 ? l.fields[o].name : 'pad';
        const cls = placed ? TONES[o % TONES.length] : padShown ? 'm7-pad' : 'm7-free';
        return (
          <span key={b} role="listitem" className={`m7-byte ${cls} ${focus !== null && o === focus ? 'm7-cur' : ''} ${dimBefore !== undefined && b < dimBefore ? 'm7-span' : ''}`}
            aria-label={`offset ${b}: ${placed ? name : padShown ? 'padding' : 'not placed yet'}${marks?.[b] ? ', ' + marks[b] : ''}`}>
            {marks?.[b] && <em className="m7-mark">{marks[b]}</em>}
            <small>{b}</small><b>{placed || padShown ? name : '·'}</b>
          </span>
        );
      })}
    </div>
  );
}

export function LayoutLab({ preset = 'stats', mode = 'layout' }: { preset?: string; mode?: 'layout' | 'containerof' }) {
  const [key, setKey] = useState(preset);
  const [packed, setPacked] = useState(false);
  const [sorted, setSorted] = useState(false);
  const def = useMemo(() => (sorted ? sortByAlign(PRESETS[key], STRUCTS) : PRESETS[key]), [key, sorted]);
  const l = useMemo(() => layout(def, STRUCTS, packed), [def, packed]);
  const [member, setMember] = useState(PRESETS[preset].fields.length > 2 ? PRESETS[preset].fields[2].name : PRESETS[preset].fields[0].name);
  const mf = l.fields.find(f => f.name === member) ?? l.fields[l.fields.length - 1];
  const co = mode === 'containerof';
  const total = co ? 4 : l.steps.length;
  const { i, controls } = useStepper(total, `${key}-${packed}-${sorted}-${mode}-${member}`, co ? 'step' : 'member');
  const d = declText(def, packed);
  const cur = !co && i > 0 ? l.steps[i - 1] : null;
  const memberAddr = BASE + BigInt(mf.offset);
  const coNotes = [
    `Start: a list walk hands you p, a pointer to the ${mf.name} member inside some ${l.name} (example address ${hx(memberAddr)}). You need the whole object.`,
    `p = ${hx(memberAddr)} points at offset ${mf.offset} of the object, not at its start.`,
    `offsetof(${l.name}, ${mf.name}) = ${mf.offset}: a constant the compiler knows from the layout. The highlighted bytes 0..${Math.max(0, mf.offset - 1)} are the distance back to the start.`,
    `(char *)p - ${mf.offset} = ${hx(memberAddr)} - ${mf.offset} = ${hx(containerOf(memberAddr, mf.offset))}. The cast to char * makes the subtraction count bytes, not ${mf.type}s.`,
    `Cast the result to ${l.name} *: obj = ${hx(containerOf(memberAddr, mf.offset))}, the start of the object. obj->${l.fields[0].name} is readable again. This is exactly what container_of(p, ${l.name}, ${mf.name}) expands to.`,
  ];
  const marks: Record<number, string> = {};
  if (co) { if (i >= 1) marks[mf.offset] = 'p'; if (i >= 4) marks[0] = (marks[0] ? marks[0] + ' ' : '') + 'obj'; }
  return (
    <LabFrame title={co ? 'container_of: from a member back to its struct' : 'Struct layout: offsets, padding and packing'} kind="sim"
      objective={co ? 'Follow the pointer arithmetic container_of does: member address minus offsetof gives the address of the enclosing struct.'
        : 'Place each member at the next offset that satisfies its alignment, see where padding appears, then pack or reorder the struct and compare sizeof.'}>
      <p className="small muted">Model of the x86-64 Linux (System V) rules: each scalar is aligned to its size, a struct to its strictest member. Sizes and offsets match gcc 13.3 for these presets.{co && ' Addresses are examples.'}</p>
      <LabInputs>
        <label className="small">struct <select className="small" value={key} onChange={e => { setKey(e.target.value); setMember(PRESETS[e.target.value].fields[Math.min(2, PRESETS[e.target.value].fields.length - 1)].name); }} aria-label="Choose a struct">
          {Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.name}</option>)}
        </select></label>
        <label className="small"><input type="checkbox" checked={packed} onChange={e => setPacked(e.target.checked)} /> __attribute__((packed))</label>
        {!co && <label className="small"><input type="checkbox" checked={sorted} onChange={e => setSorted(e.target.checked)} /> largest alignment first</label>}
        {co && <label className="small">member p points to <select className="small" value={mf.name} onChange={e => setMember(e.target.value)} aria-label="Member">
          {l.fields.map(f => <option key={f.name} value={f.name}>{f.name}</option>)}</select></label>}
      </LabInputs>
      {controls}
      <pre className="m7-decl mono" aria-label="declaration">
        {d.sub.map(s => <div key={s} className="muted">{s}</div>)}
        <div>{d.head}</div>
        {def.fields.map((f, k) => (
          <div key={f.name} className={`${!co && cur?.field === k ? 'm7-decl-cur' : ''} ${co && f.name === mf.name && i > 0 ? 'm7-decl-cur' : ''}`}>
            {'    '}{f.type} {f.name}{f.count ? `[${f.count}]` : ''};<span className="muted">{'  '}// offset {l.fields[k].offset}, {l.fields[k].size} B</span>
          </div>
        ))}
        <div>{d.tail}</div>
      </pre>
      <StepNote tone={(!co && i >= total) || (co && i >= 4) ? 'ok' : undefined}>
        {co ? coNotes[i] : cur ? cur.note : `Start at offset 0 with ${l.fields.length} members to place. Press Next to place the first one.`}
      </StepNote>
      <ByteGrid l={l} upto={co ? l.fields.length + 1 : cur ? (cur.field === null ? l.fields.length + 1 : cur.field + 1) : 0}
        focus={co ? (i >= 1 && i < 4 ? l.fields.indexOf(mf) : null) : cur?.field ?? null} marks={marks} dimBefore={co && i >= 2 && i < 4 ? mf.offset : undefined} />
      <div className="vals">
        <Val label="sizeof">{!co && i < total ? '?' : l.size}</Val>
        <Val label="alignment">{!co && i < total ? '?' : l.align}</Val>
        <Val label="padding bytes">{!co && i < total ? '?' : byteOwners(l).filter(x => x === -1).length}</Val>
        {co && <Val label={`offsetof(…, ${mf.name})`}>{i >= 2 ? mf.offset : '?'}</Val>}
        {co && <Val label="obj (container_of)">{i >= 3 ? hx(containerOf(memberAddr, mf.offset)) : '?'}</Val>}
      </div>
    </LabFrame>
  );
}
