'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, Val, useStepper } from '../common';
import { KMALLOC_CLASSES, kmallocClass, pageOrder, parseOps, runOps, slabKind } from '@/lib/viz/m12-slab';
import { KernelListings } from './Listing';

function SizeClasses() {
  const [size, setSize] = useState(100);
  const c = kmallocClass(size);
  const order = pageOrder(size);
  return (
    <div className="lab-sub">
      <h4>kmalloc(size): which cache serves it?</h4>
      <label className="small">size = <b className="mono">{size}</b> bytes{' '}
        <input type="range" min={1} max={20000} value={size} onChange={e => setSize(+e.target.value)} aria-label="request size in bytes" />
        <input className="mono small m12-in-s" type="number" min={1} max={1000000} value={size} onChange={e => setSize(Math.max(1, +e.target.value || 1))} aria-label="request size, exact" />
      </label>
      <div className="m12-classes" role="list" aria-label="kmalloc size classes">
        {KMALLOC_CLASSES.map(k => (
          <span key={k} role="listitem" className={`m12-class ${k === c ? 'on' : ''} ${c !== null && k < c ? 'small' : ''}`}>
            kmalloc-{k >= 1024 ? `${k / 1024}k` : k}{k === c ? ' ◀' : ''}
          </span>
        ))}
      </div>
      <div className="vals">
        <Val label="served by">{c ? `kmalloc-${c >= 1024 ? `${c / 1024}k` : c}` : 'page allocator'}</Val>
        <Val label="bytes wasted by rounding">{c ? c - size : `${(4096 << order) - size}`}</Val>
        {c === null && <Val label="pages (order)">{`${1 << order} (order ${order})`}</Val>}
      </div>
      <StepNote tone={c ? undefined : 'warn'}>
        {c ? `${size} bytes are rounded up to the ${c}-byte size class: the object comes from the kmalloc-${c >= 1024 ? `${c / 1024}k` : c} slab cache, and ${c - size} bytes of it are unused (internal fragmentation).`
          : `Above 8192 bytes (2 pages) kmalloc skips the slab caches and asks the page allocator for 2^${order} = ${1 << order} contiguous pages (${4096 << order} bytes). Large orders can fail on a fragmented system even when plenty of memory is free; that is when vmalloc is the better choice.`}
      </StepNote>
    </div>
  );
}

function CacheSim({ objSize: initial }: { objSize: number }) {
  const [objSize, setObjSize] = useState(initial);
  const [opsText, setOpsText] = useState('a a a a a f2 a f4 f1 a');
  const ops = parseOps(opsText);
  const ev = useMemo(() => { const o = parseOps(opsText); return o ? runOps(objSize, o) : []; }, [objSize, opsText]);
  const { i, controls } = useStepper(ev.length, `${objSize}-${opsText}`, 'operation');
  const e = i === 0 ? null : ev[i - 1];
  const st = e?.state;
  return (
    <div className="lab-sub">
      <h4>A slab cache: alloc and free, step by step</h4>
      <div className="lab-inputs">
        <label className="small">object size <select className="small" value={objSize} onChange={e => setObjSize(+e.target.value)} aria-label="object size">
          {[512, 1024, 2048].map(s => <option key={s} value={s}>{s} bytes ({4096 / s} per slab)</option>)}
        </select></label>
        <label className="small">operations <input className="mono small m12-in" value={opsText} onChange={e => setOpsText(e.target.value)} aria-label="operations: a = alloc, f3 = free object 3" /></label>
      </div>
      <p className="tiny muted">a = allocate one object, f3 = free object #3. Model: one 4096-byte slab per page; real SLUB picks larger slabs for many caches.</p>
      {!ops ? <StepNote tone="err">Use only "a" and "f" followed by an object number, separated by spaces.</StepNote> : (<>
        {controls}
        <StepNote tone={e?.tone === 'err' ? 'err' : undefined}>{e ? <><b>{e.op}.</b> {e.note}</> : 'Start: the cache exists but owns no slabs yet. Press Next to run the first operation.'}</StepNote>
        <div className="m12-slabs" aria-label="Slabs">
          {(st?.slabs ?? []).map(s => (
            <div key={s.id} className={`m12-slab ${slabKind(s)}`}>
              <div className="tiny"><b>slab {s.id}</b> · {slabKind(s)} · freelist: {s.free.length ? s.free.map(x => `slot ${x}`).join(' → ') : 'empty'}</div>
              <div className="m12-objs">
                {s.objs.map((h, k) => (
                  <span key={k} className={`m12-obj ${h ? 'used' : 'free'} ${e?.slab === s.id && e.slot === k ? 'cur' : ''}`}
                    aria-label={`slot ${k}: ${h ? `object #${h}` : 'free'}`}>
                    <small>slot {k}</small>{h ? `#${h}` : 'free'}
                  </span>
                ))}
              </div>
            </div>
          ))}
          {!st?.slabs.length && <p className="small muted">(no slabs)</p>}
        </div>
      </>)}
    </div>
  );
}

export function SlabLab({ objSize = 1024, listing }: { objSize?: number; listing?: string | string[] }) {
  return (
    <LabFrame title="Slab allocation: size classes, slabs and freelists" kind="sim"
      objective="See which cache serves a kmalloc request and how much is wasted, then run allocations and frees against a slab cache and watch slabs go from empty to partial to full.">
      <p className="small muted">The size-class list is the real set of kmalloc caches in /sys/kernel/slab on Linux 7.0.0-43-generic (x86-64, 4 KiB pages). The slab behaviour below is a simplified SLUB model.</p>
      <SizeClasses />
      <CacheSim objSize={objSize} />
      <KernelListings keys={listing} />
    </LabFrame>
  );
}
