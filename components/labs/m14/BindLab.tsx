'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { FlowDiagram, FlowEdge, FlowNode, PhaseBar } from '../../viz/Flow';
import { bindTrace, DEVICES, DRIVERS, matchDriver, ProbeResult } from '@/lib/viz/m14bind';

const NODES: FlowNode[] = [
  { id: 'hw', x: 10, y: 14, w: 150, h: 50, label: 'Hardware', sub: 'config space', kind: 'io' },
  { id: 'bus', x: 190, y: 14, w: 160, h: 50, label: 'PCI bus core', sub: 'enumerate, match', kind: 'ctl' },
  { id: 'core', x: 380, y: 14, w: 160, h: 50, label: 'Driver core', sub: 'device_add, probe', kind: 'ctl' },
  { id: 'udev', x: 570, y: 14, w: 150, h: 50, label: 'udev / modprobe', sub: 'user space', kind: 'neutral' },
  { id: 'drv', x: 380, y: 110, w: 160, h: 50, label: 'Driver module', sub: 'id_table, probe()', kind: 'cpu' },
  { id: 'sysfs', x: 190, y: 110, w: 160, h: 50, label: 'sysfs', sub: '/sys/bus/pci/…', kind: 'data' },
];
const EDGES: FlowEdge[] = [
  { id: 'hw-bus', from: 'hw', to: 'bus' }, { id: 'bus-core', from: 'bus', to: 'core' }, { id: 'core-udev', from: 'core', to: 'udev', label: 'uevent' },
  { id: 'udev-drv', from: 'udev', to: 'drv', label: 'modprobe', via: [[645, 135]] }, { id: 'drv-core', from: 'drv', to: 'core', bidir: true },
  { id: 'core-sysfs', from: 'core', to: 'sysfs' },
];
const STAGE_FLOW: Record<string, { active: string[]; edges: string[] }> = {
  discover: { active: ['hw', 'bus'], edges: ['hw-bus'] }, add: { active: ['bus', 'core', 'sysfs'], edges: ['bus-core', 'core-sysfs'] },
  uevent: { active: ['core', 'udev'], edges: ['core-udev'] }, register: { active: ['udev', 'drv', 'core'], edges: ['udev-drv', 'drv-core'] },
  match: { active: ['bus', 'core'], edges: ['bus-core'] }, probe: { active: ['core', 'drv'], edges: ['drv-core'] }, fail: { active: ['drv', 'core'], edges: ['drv-core'] },
  defer: { active: ['drv', 'core'], edges: ['drv-core'] }, retry: { active: ['core', 'drv'], edges: ['drv-core'] }, bound: { active: ['core', 'sysfs'], edges: ['core-sysfs'] },
  unbind: { active: ['sysfs', 'core'], edges: ['core-sysfs'] }, remove: { active: ['core', 'drv'], edges: ['drv-core'] }, unbound: { active: ['core', 'sysfs'], edges: ['core-sysfs'] },
};
const PHASES = ['discover', 'announce', 'load', 'match', 'probe', 'bound'];
const phaseOf = (stage: string) => ({ discover: 0, add: 1, uevent: 1, register: 2, match: 3, probe: 4, fail: 4, defer: 4, retry: 4, bound: 5, unbind: 5, remove: 5, unbound: 5 } as Record<string, number>)[stage] ?? 0;

export function BindLab() {
  const [dev, setDev] = useState(0);
  const [result, setResult] = useState<ProbeResult>('ok');
  const [remove, setRemove] = useState(false);
  const steps = useMemo(() => bindTrace(DEVICES[dev], result, remove), [dev, result, remove]);
  const { i, controls } = useStepper(steps.length, `${dev}-${result}-${remove}`, 'step');
  const st = i === 0 ? null : steps[i - 1];
  const bound = steps.slice(0, i).reduce<string | null>((b, x) => x.bound !== undefined ? x.bound : b, null);
  const m = matchDriver(DEVICES[dev].id);
  return (
    <LabFrame title="Discovery, matching, probe and remove in the Linux device model" kind="sim"
      objective="Pick a device and what its driver's probe() returns, then follow how the kernel finds the device, loads the module, matches the ID table, probes and binds, and later removes.">
      <p className="small muted">A model of the sequence; function names are the kernel's (drivers/base/dd.c, drivers/pci/). The first two devices and their drivers were captured from the course VM's sysfs; the others are examples.</p>
      <LabInputs>
        <label className="small">device <select className="m14-sel" value={dev} onChange={e => setDev(+e.target.value)} aria-label="Device">
          {DEVICES.map((d, k) => <option key={d.bdf} value={k}>{d.bdf} {d.id.vendor.toString(16).padStart(4, '0')}:{d.id.device.toString(16).padStart(4, '0')} — {d.what}</option>)}</select></label>
        <div className="seg sm m14-seg" role="group" aria-label="What probe returns">
          {([['ok', 'probe → 0'], ['enodev', 'probe → -ENODEV'], ['defer', 'probe → -EPROBE_DEFER']] as [ProbeResult, string][]).map(([v, t]) =>
            <button key={v} className={result === v ? 'on' : ''} aria-pressed={result === v} onClick={() => setResult(v)}>{t}</button>)}
        </div>
        <label className="small"><input type="checkbox" checked={remove} onChange={e => setRemove(e.target.checked)} /> then unbind (remove)</label>
      </LabInputs>
      {controls}
      <PhaseBar phases={PHASES} current={st ? phaseOf(st.stage) : -1} />
      <StepNote tone={st?.tone}>{st ? <><b>{st.title}</b> <span className="muted">({st.where})</span>. {st.note}</> : 'Start: the device is powered and answers config-space reads, but the kernel knows nothing about it yet.'}</StepNote>
      {st?.code && <pre className="code m14-code">{st.code}</pre>}
      <FlowDiagram nodes={NODES} edges={EDGES} width={730} height={170} stepKey={i} state={{ ...(st ? STAGE_FLOW[st.stage] : { active: [], edges: [] }), values: { sysfs: bound ? `driver → ${bound}` : 'no driver' } }}
        label={`Device model diagram. Current stage: ${st ? st.stage : 'start'}`} />
      <div className="vals">
        <Val label="bound driver">{bound ?? 'none'}</Val>
        <Val label="matching ID table">{m ? `${m.name} (${m.module}.ko)` : 'none of: ' + DRIVERS.map(d => d.name).join(', ')}</Val>
      </div>
    </LabFrame>
  );
}
