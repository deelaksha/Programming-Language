'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { MAPPINGS, splitIova, translate } from '@/lib/viz/m14iommu';

const hx = (v: number, w = 8) => '0x' + (v >>> 0).toString(16).padStart(w, '0');
const PRESETS = [0xfffff123, 0xfffff800, 0xffffe040, 0xffffd010, 0x00400000];

export function IommuLab() {
  const [txt, setTxt] = useState('fffff123');
  const [access, setAccess] = useState<'read' | 'write'>('write');
  const [enabled, setEnabled] = useState(true);
  const [tlb, setTlb] = useState<number[]>([]);
  const iova = (parseInt(txt, 16) >>> 0) || 0;
  const r = useMemo(() => translate(iova, access, enabled, tlb), [iova, access, enabled, tlb]);
  const { i, controls } = useStepper(r.steps.length, `${iova}-${access}-${enabled}-${tlb.join()}`, 'step');
  const st = i === 0 ? null : r.steps[i - 1];
  const sp = splitIova(iova);
  const done = i >= r.steps.length;
  return (
    <LabFrame title="IOMMU: how a device's DMA address becomes a physical address" kind="sim"
      objective="Give the device an I/O virtual address and an access type, then step the translation: split, IOTLB, table walk, permission check, physical address or fault.">
      <p className="small muted">Toy IOMMU: 32-bit IOVAs, 4 KiB pages, two table levels (10 + 10 + 12 bits), a 4-entry IOTLB. Real IOMMUs (Intel VT-d, AMD-Vi, Arm SMMU) use the same idea with wider addresses and 4–5 levels. All addresses are examples. The course VM itself has no IOMMU enabled (/sys/class/iommu is empty).</p>
      <LabInputs>
        <label className="small">IOVA 0x<input className="mono m14-in" value={txt} maxLength={8} onChange={e => setTxt(e.target.value.replace(/[^0-9a-fA-F]/g, ''))} aria-label="I/O virtual address in hex" /></label>
        <div className="seg sm m14-seg" role="group" aria-label="Example addresses">
          {PRESETS.map(p => <button key={p} className={iova === p ? 'on' : ''} aria-pressed={iova === p} onClick={() => setTxt(p.toString(16))}>{hx(p)}</button>)}
        </div>
        <div className="seg sm m14-seg" role="group" aria-label="Device access">
          {(['read', 'write'] as const).map(a => <button key={a} className={access === a ? 'on' : ''} aria-pressed={access === a} onClick={() => setAccess(a)}>device {a}s</button>)}
        </div>
        <label className="small"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> IOMMU enabled</label>
      </LabInputs>
      <div className="m14-split" aria-label="IOVA bit fields">
        <span className="m14-f m14-f1"><small>L1 index (31–22)</small><b className="mono">{sp.l1}</b></span>
        <span className="m14-f m14-f2"><small>L2 index (21–12)</small><b className="mono">{sp.l2}</b></span>
        <span className="m14-f m14-f3"><small>offset (11–0)</small><b className="mono">{hx(sp.off, 3)}</b></span>
      </div>
      {controls}
      <StepNote tone={st?.tone}>{st ? <><b>{st.title}.</b> {st.note}</> : `Start: the device issues a DMA ${access} to ${hx(iova)}. That number is what the driver got from dma_map_single() and wrote into a descriptor.`}</StepNote>
      <div className="m14-two">
        <div>
          <h4 className="small">Mappings in this device's I/O page table (example)</h4>
          <table className="t m14-map" aria-label="IOMMU mappings">
            <thead><tr><th>IOVA page</th><th>→ physical</th><th>perm</th><th>what</th></tr></thead>
            <tbody>{MAPPINGS.map(m => (
              <tr key={m.iova} className={enabled && i >= 3 && (iova & 0xfffff000) >>> 0 === m.iova ? 'm14-hot' : ''}>
                <td className="mono">{hx(m.iova)}</td><td className="mono">{hx(m.pa)}</td><td className="mono">{m.perm}</td><td className="small">{m.what}</td></tr>))}</tbody>
          </table>
        </div>
        <div>
          <h4 className="small">IOTLB (most recent first)</h4>
          <ol className="m14-tlb" aria-label="IOTLB entries">{tlb.length ? tlb.map(p => <li key={p} className="mono">{hx(p)}</li>) : <li className="muted small">empty</li>}</ol>
          <div className="vals">
            <Val label="result">{done ? (r.fault ? `fault (${r.fault})` : hx(r.pa ?? 0)) : '…'}</Val>
          </div>
          <div className="m14-btns">
            <button className="sm" disabled={!done || r.tlb === tlb} onClick={() => setTlb(r.tlb)}>Keep in IOTLB, access again</button>
            <button className="sm ghost" onClick={() => setTlb([])}>Flush IOTLB</button>
          </div>
        </div>
      </div>
    </LabFrame>
  );
}
