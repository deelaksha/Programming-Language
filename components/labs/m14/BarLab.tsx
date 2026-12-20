'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { CAPTURED_CONFIG, CAPTURED_SIZES, decodeBars, decodeHeader, sizingSteps, fmtSize, Bar } from '@/lib/viz/m14pci';

const SIZES = [0x20, 0x100, 0x1000, 0x4000, 0x10000, 0x100000, 0x1000000];
type Src = 'cap1' | 'cap4' | 'custom';

const hx = (v: number, w = 8) => '0x' + (v >>> 0).toString(16).padStart(w, '0');
function kindText(b: Bar) {
  if (b.kind === 'unused') return 'not implemented (reads 0)';
  if (b.kind === 'mem64-upper') return `upper 32 bits of BAR ${b.index - 1}`;
  if (b.kind === 'io') return 'I/O space';
  return `${b.kind === 'mem64' ? '64-bit' : '32-bit'} memory, ${b.prefetch ? 'prefetchable' : 'non-prefetchable'}`;
}

export function BarLab() {
  const header = useMemo(() => decodeHeader(CAPTURED_CONFIG), []);
  const bars = useMemo(() => decodeBars(CAPTURED_CONFIG), []);
  const [hover, setHover] = useState<number | null>(null);
  const [src, setSrc] = useState<Src>('cap1');
  const [ckind, setCkind] = useState<'mem32' | 'mem64' | 'io'>('mem32');
  const [csize, setCsize] = useState(0x10000);
  const [cpref, setCpref] = useState(false);
  const steps = useMemo(() => {
    if (src === 'cap1') return sizingSteps('mem32', CAPTURED_SIZES[1], bars[1].raw);
    if (src === 'cap4') return sizingSteps('mem64', CAPTURED_SIZES[4], bars[4].raw, bars[4].prefetch);
    const io = ckind === 'io';
    const size = io ? Math.min(csize, 0x100) : csize;
    const orig = io ? (0xc000 | 1) : ((0xf0000000 & ~(size - 1)) | (ckind === 'mem64' ? 4 : 0) | (cpref ? 8 : 0)) >>> 0;
    return sizingSteps(ckind, size, orig, cpref && !io);
  }, [src, ckind, csize, cpref, bars]);
  const { i, controls } = useStepper(steps.length, `${src}-${ckind}-${csize}-${cpref}`, 'step');
  const st = i === 0 ? null : steps[i - 1];
  const fieldAt = (o: number) => header.find(f => o >= f.off && o < f.off + f.len)?.name ?? (o >= 0x10 && o < 0x28 ? `BAR ${(o - 0x10) >> 2}` : undefined);
  return (
    <LabFrame title="PCI configuration space and BAR sizing" kind="real"
      objective="Decode the first 64 bytes of a real device's configuration space, then step through how the kernel finds out how big each BAR is.">
      <p className="small muted">Captured data: the first 64 bytes of /sys/bus/pci/devices/0000:01:00.0/config (a virtio-net device on the course's QEMU VM, Linux 7.0.0-43-generic), read without root; non-root users get only these 64 bytes. The sizing read-back values are not read from the device (that needs root and briefly disables it): they are computed from the sizes the kernel reports in sysfs, which is exactly what a real read-back would produce.</p>
      <div className="m14-cfg" role="table" aria-label="Configuration space bytes 0x00 to 0x3f, little-endian">
        {Array.from({ length: 4 }, (_, row) => (
          <div key={row} role="row" className="m14-cfg-row">
            <span className="mono tiny muted m14-cfg-off">{hx(row * 16, 2)}</span>
            {CAPTURED_CONFIG.slice(row * 16, row * 16 + 16).map((b, k) => {
              const o = row * 16 + k; const f = fieldAt(o);
              const isBar = o >= 0x10 && o < 0x28;
              return <span key={k} role="cell" tabIndex={0} className={`mono m14-cfg-b ${isBar ? 'm14-cfg-bar' : f ? 'm14-cfg-f' : ''} ${hover !== null && fieldAt(hover) === f && f ? 'm14-cur' : ''}`}
                onMouseEnter={() => setHover(o)} onFocus={() => setHover(o)} aria-label={`offset ${hx(o, 2)}: ${hx(b, 2)}${f ? ', ' + f : ''}`}>{b.toString(16).padStart(2, '0')}</span>;
            })}
          </div>
        ))}
      </div>
      <p className="small">{hover !== null ? <>Offset <b className="mono">{hx(hover, 2)}</b>: {fieldAt(hover) ?? 'reserved / unused in this header'}{(() => { const f = header.find(x => x.name === fieldAt(hover)); return f ? <> = <span className="mono">{hx(f.value, f.len * 2)}</span> — {f.meaning}</> : null; })()}</> : 'Point at (or tab to) a byte to see which field it belongs to. Multi-byte fields are little-endian: bytes f4 1a at offset 0 are the vendor ID 0x1af4.'}</p>
      <div className="table-scroll">
        <table className="t m14-bars" aria-label="Decoded BARs">
          <thead><tr><th>BAR</th><th>raw value</th><th>type</th><th>address</th><th>size (sysfs)</th></tr></thead>
          <tbody>{bars.map(b => (
            <tr key={b.index}><th className="mono">{b.index} <span className="muted tiny">({hx(0x10 + 4 * b.index, 2)})</span></th><td className="mono">{hx(b.raw)}</td><td>{kindText(b)}</td>
              <td className="mono">{b.kind === 'mem32' || b.kind === 'mem64' || b.kind === 'io' ? '0x' + b.address.toString(16) : '—'}</td>
              <td className="mono">{CAPTURED_SIZES[b.index] ? fmtSize(CAPTURED_SIZES[b.index]) : '—'}</td></tr>))}</tbody>
        </table>
      </div>
      <p className="tiny muted">Same device in lspci -v (pciutils 3.10.0, as a normal user): "Memory at fe880000 (32-bit, non-prefetchable) [size=4K]", "Memory at 386800000000 (64-bit, prefetchable) [size=16K]", "Capabilities: &lt;access denied&gt;".</p>
      <div className="lab-sub">
        <h4>Size a BAR</h4>
        <LabInputs>
          <div className="seg sm m14-seg" role="group" aria-label="Which BAR">
            <button className={src === 'cap1' ? 'on' : ''} aria-pressed={src === 'cap1'} onClick={() => setSrc('cap1')}>captured BAR 1</button>
            <button className={src === 'cap4' ? 'on' : ''} aria-pressed={src === 'cap4'} onClick={() => setSrc('cap4')}>captured BAR 4 (64-bit)</button>
            <button className={src === 'custom' ? 'on' : ''} aria-pressed={src === 'custom'} onClick={() => setSrc('custom')}>example BAR</button>
          </div>
          {src === 'custom' && <>
            <label className="small">type <select value={ckind} onChange={e => setCkind(e.target.value as 'mem32')} aria-label="BAR type">
              <option value="mem32">32-bit memory</option><option value="mem64">64-bit memory</option><option value="io">I/O ports</option></select></label>
            <label className="small">size <select value={csize} onChange={e => setCsize(+e.target.value)} aria-label="BAR size">
              {SIZES.filter(z => ckind !== 'io' || z <= 0x100).map(z => <option key={z} value={z}>{fmtSize(z)}</option>)}</select></label>
            {ckind !== 'io' && <label className="small"><input type="checkbox" checked={cpref} onChange={e => setCpref(e.target.checked)} /> prefetchable</label>}
          </>}
        </LabInputs>
        {controls}
        <ol className="m14-steps" aria-label="Sizing steps">
          {steps.map((x, k) => (
            <li key={k} className={k === i - 1 ? 'm14-cur' : k < i - 1 ? 'm14-done' : ''}>
              <b>{x.title}</b>{x.write && <span className="mono small"> write {x.write}</span>}{x.readBack && k < i && <span className="mono small"> → {x.readBack}</span>}
            </li>))}
        </ol>
        <StepNote tone={i === steps.length ? 'ok' : undefined}>{st ? st.note : `Start: the kernel's PCI core (drivers/pci/probe.c) sizes every BAR once, while enumerating the bus. ${src === 'custom' ? 'This example BAR is not from a real device.' : 'This is a captured BAR of the virtio-net device.'}`}</StepNote>
      </div>
    </LabFrame>
  );
}
