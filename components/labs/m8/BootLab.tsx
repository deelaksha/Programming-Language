'use client';
import { useState } from 'react';
import { LabFrame, StepNote, Val, useStepper } from '../common';
import { FlowDiagram, FlowEdge, FlowNode, FlowKind } from '../../viz/Flow';
import { bootStages, Firmware, MACHINE, Who } from '@/lib/viz/m8-boot';

const KIND: Record<Who, FlowKind> = { firmware: 'ctl', loader: 'data', kernel: 'cpu', user: 'io' };
const WHO: Record<Who, string> = { firmware: 'firmware (flash chip on the board)', loader: 'boot loader (from the disk)', kernel: 'Linux kernel (ring 0)', user: 'user space (ring 3)' };
const COLS = 3, W = 176, H = 54, GX = 200, GY = 84;

export function BootLab({ part = 'firmware', firmware = 'bios' }: { part?: 'firmware' | 'kernel' | 'all'; firmware?: Firmware }) {
  const [fw, setFw] = useState<Firmware>(firmware);
  const stages = bootStages(fw, part);
  const { i, controls } = useStepper(stages.length, `${fw}-${part}`, 'stage');
  const cur = i === 0 ? null : stages[i - 1];
  // snake layout: row 0 left→right, row 1 right→left … so consecutive stages are always neighbours
  const nodes: FlowNode[] = stages.map((s, k) => {
    const row = Math.floor(k / COLS), c = k % COLS, col = row % 2 ? COLS - 1 - c : c;
    return { id: s.id, x: 12 + col * GX, y: 14 + row * GY, w: W, h: H, label: s.label, sub: s.sub, kind: KIND[s.who] };
  });
  const edges: FlowEdge[] = stages.slice(1).map((s, k) => ({ id: `e${k}`, from: stages[k].id, to: s.id }));
  const rows = Math.ceil(stages.length / COLS);
  return (
    <LabFrame title={part === 'kernel' ? 'Linux boot: from vmlinuz to systemd' : 'Firmware and boot loaders: from power-on to the kernel'} kind="sim"
      objective={part === 'kernel' ? 'Follow the kernel from its first instruction to PID 1, with the real log lines this machine printed at each stage.'
        : 'Step through what runs between pressing the power button and the kernel\'s first instruction, and compare legacy BIOS with UEFI.'}>
      <p className="small muted">A model of the boot order. Lines under &quot;captured&quot; are real, from {MACHINE}; that machine booted the legacy BIOS way.</p>
      {part !== 'kernel' && (
        <div className="lab-inputs" role="group" aria-label="Firmware type">
          <span className="small">Firmware:</span>
          <div className="seg sm">
            {(['bios', 'uefi'] as Firmware[]).map(f => <button key={f} className={fw === f ? 'on' : ''} aria-pressed={fw === f} onClick={() => setFw(f)}>{f === 'bios' ? 'Legacy BIOS (MBR / GPT)' : 'UEFI'}</button>)}
          </div>
        </div>
      )}
      {controls}
      <FlowDiagram nodes={nodes} edges={edges} width={12 + COLS * GX} height={14 + rows * GY} stepKey={`${fw}-${i}`}
        state={{ active: cur ? [cur.id] : [], edges: i > 1 ? [`e${i - 2}`] : [], packet: i > 1 ? { edge: `e${i - 2}`, label: 'jump' } : undefined }}
        label={`Boot stages${cur ? `, current: ${cur.label}` : ''}`} />
      <div className="vals m8-vals">
        <Val label="stage">{cur ? `${i}. ${cur.label}` : '—'}</Val>
        <Val label="who runs">{cur ? WHO[cur.who] : '—'}</Val>
        <Val label="CPU mode">{cur ? cur.cpuMode : '—'}</Val>
      </div>
      <StepNote tone={i === stages.length ? 'ok' : undefined}>
        {cur ? <>{cur.what} <span className="muted">Why: {cur.why}</span></>
          : part === 'kernel' ? 'The boot loader has loaded vmlinuz and initrd.img into RAM and jumped to the kernel. Press Next.' : 'The machine is off. Press Next to apply power.'}
      </StepNote>
      {cur && (cur.real?.length
        ? <div className="m8-real"><div className="small"><b>Captured on this machine</b> <span className="muted">(journalctl -k / lsblk / systemd-analyze)</span></div>
            <pre className="m8-pre" aria-label="Captured log lines">{cur.real.join('\n')}</pre></div>
        : <p className="small muted">{fw === 'uefi' ? 'No capture: the course machine has no UEFI firmware (/sys/firmware/efi does not exist there).' : 'Nothing is logged at this stage: no OS is running yet to keep a log.'}</p>)}
    </LabFrame>
  );
}
