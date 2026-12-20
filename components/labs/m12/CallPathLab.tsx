'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { FlowDiagram, FlowEdge, FlowNode } from '../../viz/Flow';
import { DEVS, Dev, readPath, OPEN_PATH } from '@/lib/viz/m12-callpath';
import { KernelListings } from './Listing';

const W = 760;
const nodes = (dev: Dev): FlowNode[] => [
  { id: 'app', x: 10, y: 14, w: 170, h: 50, label: 'your program', sub: 'read(fd, buf, n)', kind: 'io' },
  { id: 'libc', x: 200, y: 14, w: 170, h: 50, label: 'glibc', sub: 'syscall instruction', kind: 'io' },
  { id: 'entry', x: 390, y: 14, w: 170, h: 50, label: 'syscall entry', sub: 'arch/x86/entry/', kind: 'ctl' },
  { id: 'ksys', x: 580, y: 14, w: 170, h: 50, label: 'ksys_read', sub: 'fs/read_write.c', kind: 'cpu' },
  { id: 'vfs', x: 580, y: 110, w: 170, h: 50, label: 'vfs_read', sub: 'f_op->read(...)', kind: 'cpu' },
  { id: 'drv', x: 390, y: 110, w: 170, h: 50, label: dev === 'null' ? 'read_null' : dev === 'zero' ? 'read_zero' : 'b2h_read', sub: dev === 'b2h' ? 'chardev.c (example)' : 'drivers/char/mem.c', kind: 'data' },
  { id: 'ret', x: 10, y: 110, w: 170, h: 50, label: 'return value', sub: 'rax → read()', kind: 'io' },
];
const EDGES: FlowEdge[] = [
  { id: 'e-libc', from: 'app', to: 'libc' }, { id: 'e-entry', from: 'libc', to: 'entry', label: 'user→kernel' }, { id: 'e-ksys', from: 'entry', to: 'ksys' },
  { id: 'e-vfs', from: 'ksys', to: 'vfs' }, { id: 'e-drv', from: 'vfs', to: 'drv', label: 'f_op' }, { id: 'e-ret', from: 'drv', to: 'ret', label: 'kernel→user' },
];

export function CallPathLab({ dev: initial = 'zero', listing, showOpen = true }: { dev?: Dev; listing?: string | string[]; showOpen?: boolean }) {
  const [dev, setDev] = useState<Dev>(initial);
  const [count, setCount] = useState(16);
  const steps = useMemo(() => readPath(dev, count), [dev, count]);
  const { i, controls } = useStepper(steps.length - 1, `${dev}-${count}`, 'step');
  const st = steps[Math.min(i, steps.length - 1)];  // i can lag one render behind a scenario change
  const ns = useMemo(() => nodes(dev), [dev]);
  const edgeIn = EDGES.find(e => e.to === st.node);
  return (
    <LabFrame title="read() on a character device: from your program to the driver and back" kind="sim"
      objective="Pick a device and a byte count, then follow one read() call through glibc, the system call entry, the VFS and the driver's file_operations, and see the value that comes back.">
      <p className="small muted">Model of x86-64 Linux 6.x/7.0, simplified (security, tracing and notification hooks left out). The kernel function names were checked in /proc/kallsyms on 7.0.0-43-generic. /dev/b2h0 is the example driver from the listing.</p>
      <LabInputs>
        <div className="seg sm" role="group" aria-label="Device">
          {DEVS.map(d => <button key={d.id} className={d.id === dev ? 'on' : ''} aria-pressed={d.id === dev} onClick={() => setDev(d.id)}>{d.label}</button>)}
        </div>
        <label className="small">count <input className="mono small m12-in-s" type="number" min={0} max={65536} value={count} onChange={e => setCount(Math.max(0, Math.min(65536, +e.target.value || 0)))} aria-label="bytes to read" /></label>
      </LabInputs>
      {controls}
      <FlowDiagram nodes={ns} edges={EDGES} width={W} height={176} stepKey={`${dev}-${i}`}
        state={{ active: [st.node], edges: edgeIn ? [edgeIn.id] : [], packet: edgeIn ? { edge: edgeIn.id, label: st.node === 'ret' ? `${st.ret}` : st.node === 'drv' ? 'f_op->read' : 'args' } : undefined,
          values: st.ret !== undefined ? { [st.node]: `= ${st.ret}` } : {} }}
        label={`read path, current step: ${st.fn}`} />
      <StepNote tone={st.tone}><b className="mono">{st.fn}</b> <span className="muted">({st.src})</span> — {st.note}</StepNote>
      {showOpen && (
        <details className="m12-details">
          <summary>How open() connected this fd to the driver</summary>
          <ol className="small m12-ol">{OPEN_PATH.map(t => <li key={t}>{t}</li>)}</ol>
        </details>
      )}
      <KernelListings keys={listing} />
    </LabFrame>
  );
}
