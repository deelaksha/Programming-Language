'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { ELF_FILES, FLAG_MEANING, SECTION_ROLE, Section, loadSteps, loads, offToVaddr, sectionLoad, vaddrToOff, pageDown, pageUp } from '@/lib/viz/m4elf';
import { RealOut, Seg, hx, parseHex } from './kit';

const kindOf = (s: { flags: string; type: string }) => s.flags.includes('X') ? 'x' : s.flags.includes('W') ? 'w' : s.flags.includes('A') ? 'r' : 'n';
const KIND_TEXT: Record<string, string> = { x: 'code (R+X)', w: 'writable data (R+W)', r: 'read-only data (R)', n: 'not loaded' };
const PERM = (f: string) => f.split('').map(c => ({ R: 'read', W: 'write', E: 'execute' } as Record<string, string>)[c]).join(' + ');

export function ElfLab({ file = 'exe' }: { file?: 'exe' | 'obj' }) {
  const [fid, setFid] = useState<'exe' | 'obj'>(file);
  const f = ELF_FILES[fid];
  const steps = useMemo(() => loadSteps(f), [f]);
  const { i, controls } = useStepper(steps.length, fid, 'step');
  const st = i === 0 ? null : steps[i - 1];
  const [sel, setSel] = useState<string>('.text');
  const sec = f.sections.find(s => s.name === sel) ?? f.sections.find(s => s.name === '.text')!;
  const segOf = sectionLoad(f, sec);
  const [q, setQ] = useState('0x1149');
  const [qMode, setQMode] = useState<'off' | 'vaddr'>('vaddr');
  const [baseS, setBaseS] = useState('0x555555554000');
  const base = parseHex(baseS) ?? 0;
  const qv = parseHex(q);
  const LOADS = loads(f);
  const activeSeg = st?.seg;

  // ---- file bar: regions in file-offset order
  const regions = useMemo(() => {
    const r: { name: string; off: number; size: number; kind: string; sec?: Section }[] = [{ name: 'ELF header', off: 0, size: 64, kind: 'h' }];
    if (f.phnum) r.push({ name: 'program headers', off: f.phoff, size: f.phnum * f.phentsize, kind: 'h' });
    for (const s of f.sections) if (s.type !== 'NOBITS' && s.size) r.push({ name: s.name, off: s.off, size: s.size, kind: kindOf(s), sec: s });
    r.push({ name: 'section headers', off: f.shoff, size: f.shnum * f.shentsize, kind: 'h' });
    return r.sort((a, b) => a.off - b.off);
  }, [f]);
  const W = 1000, scale = (x: number) => (x / f.fileSize) * W;

  // ---- memory view (exe only): vaddr 0 .. end of last LOAD rounded up
  const memEnd = LOADS.length ? pageUp(Math.max(...LOADS.map(s => s.vaddr + s.memsz))) : 1;
  const mx = (v: number) => (v / memEnd) * W;

  let conv: React.ReactNode = <span className="muted">enter a hex number</span>;
  if (qv !== null && fid === 'exe') {
    if (qMode === 'off') {
      const r = offToVaddr(f, qv);
      conv = r ? <>offset {hx(qv)} is in LOAD {r.seg.flags} (file {hx(r.seg.off)}…, vaddr {hx(r.seg.vaddr)}…): vaddr = {hx(r.seg.vaddr)} + ({hx(qv)} − {hx(r.seg.off)}) = <b>{hx(r.vaddr)}</b>; at run time base + vaddr = <b>{hx(base + r.vaddr)}</b></>
        : <>offset {hx(qv)} is not inside any LOAD segment&apos;s file bytes (for example .symtab, .strtab or the section headers): it is never mapped.</>;
    } else {
      const r = vaddrToOff(f, qv);
      conv = r ? (r.off === null ? <>vaddr {hx(qv)} is in LOAD {r.seg.flags} but beyond FileSiz: it is .bss, zero-filled memory with <b>no bytes in the file</b>.</>
        : <>vaddr {hx(qv)} is in LOAD {r.seg.flags}: offset = {hx(r.seg.off)} + ({hx(qv)} − {hx(r.seg.vaddr)}) = <b>{hx(r.off)}</b> in the file; at run time it lives at <b>{hx(base + qv)}</b></>)
        : <>vaddr {hx(qv)} is not covered by any LOAD segment: touching it would crash (SIGSEGV).</>;
    }
  }

  return (
    <LabFrame title="Inside an ELF file: sections, segments and addresses" kind="real"
      objective="See how the linker's sections are grouped into the segments the kernel maps, and convert file offsets to virtual addresses.">
      <p className="small muted">Real data from <code>readelf -hW / -SW / -lW</code> (GNU binutils 2.42) for hello.c from the pipeline lab, built by gcc 13.3.0 on x86-64 Ubuntu 24.04: <code>gcc -std=c17 -O0 -c hello.c</code> then <code>gcc hello.o -o hello</code>.</p>
      <Seg label="File" value={fid} onChange={v => { setFid(v); setSel('.text'); }} options={[['exe', `hello — executable (${ELF_FILES.exe.fileSize} bytes)`], ['obj', `hello.o — object file (${ELF_FILES.obj.fileSize} bytes)`]]} />
      <div className="m4-facts small">
        <span>type <b className="mono">{f.kind}</b></span>
        <span>entry <b className="mono">{hx(f.entry)}</b>{fid === 'obj' && ' (none)'}</span>
        <span>{f.sections.length + 1} sections</span><span>{f.phnum} program headers (segments)</span>
      </div>
      {controls}
      <StepNote tone={fid === 'obj' ? 'warn' : undefined}>{st ? <><b>{st.title}.</b> {st.note}</> : fid === 'exe'
        ? 'Start: the file on disk. Sections (top bar) are the linker\'s view; LOAD segments (bands below it) are the loader\'s view. Press Next to load it the way the kernel and ld.so do. Click any section for details.'
        : 'Start: a relocatable object. Press Next.'}</StepNote>

      <div className="m4-h"><span className="small"><b>File layout</b> by offset (0 … {f.fileSize}); width ∝ size</span>
        <span className="m4-legend tiny">{['x', 'r', 'w', 'n'].map(k => <span key={k}><i className={`m4-sw m4-k-${k}`} aria-hidden />{KIND_TEXT[k]}</span>)}<span><i className="m4-sw m4-k-h" aria-hidden />headers</span></span></div>
      <svg className="m4-svg" viewBox={`0 0 ${W} ${fid === 'exe' ? 118 : 64}`} role="img" aria-label={`File layout of ${f.name}: ${regions.length} regions${fid === 'exe' ? ` and ${LOADS.length} LOAD segments` : ''}`}>
        {regions.map(r => {
          const on = r.sec && r.sec.name === sec.name; const inSeg = activeSeg && r.sec && activeSeg.sections.includes(r.sec.name);
          return (
            <g key={r.name + r.off} className={`m4-reg m4-k-${r.kind} ${on ? 'm4-sel' : ''} ${inSeg ? 'm4-act' : ''}`} onClick={() => r.sec && setSel(r.sec.name)}
              role={r.sec ? 'button' : undefined} tabIndex={r.sec ? 0 : undefined} aria-label={`${r.name}: offset ${hx(r.off)}, ${r.size} bytes`}
              onKeyDown={e => { if (r.sec && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSel(r.sec.name); } }}>
              <rect x={scale(r.off)} y={8} width={Math.max(2, scale(r.size))} height={34} />
              {scale(r.size) > 46 && <text x={scale(r.off) + 4} y={30} className="m4-svg-t">{r.name}</text>}
            </g>);
        })}
        {fid === 'exe' && LOADS.map((s, k) => (
          <g key={k} className={`m4-seg-band ${activeSeg === s ? 'm4-act' : ''}`}>
            <rect x={scale(s.off)} y={52 + (k % 2) * 30} width={Math.max(3, scale(s.filesz))} height={24} />
            <text x={scale(s.off) + 4} y={68 + (k % 2) * 30} className="m4-svg-t">LOAD {s.flags}</text>
          </g>))}
      </svg>

      {fid === 'exe' && (<>
        <div className="m4-h"><span className="small"><b>Memory</b> after loading: virtual addresses 0 … {hx(memEnd)} (+ load base). Each LOAD starts on a 4 KiB page.</span></div>
        <svg className="m4-svg" viewBox={`0 0 ${W} 70`} role="img" aria-label="Virtual memory layout of the LOAD segments">
          {Array.from({ length: memEnd / 0x1000 + 1 }, (_, k) => <g key={k}><line x1={mx(k * 0x1000)} x2={mx(k * 0x1000)} y1={4} y2={50} className="m4-page" /><text x={mx(k * 0x1000) + 3} y={64} className="m4-svg-s">{hx(k * 0x1000)}</text></g>)}
          {LOADS.map((s, k) => {
            const mapped = i > 0 && steps.slice(0, i).some(x => x.seg === s);
            return (
              <g key={k} className={`m4-mem m4-perm-${s.flags} ${activeSeg === s ? 'm4-act' : ''} ${mapped ? '' : 'm4-unmapped'}`}>
                <rect x={mx(s.vaddr)} y={10} width={Math.max(3, mx(s.filesz))} height={34} />
                {s.memsz > s.filesz && <rect className="m4-bss" x={mx(s.vaddr + s.filesz)} y={10} width={Math.max(3, mx(s.memsz - s.filesz))} height={34} />}
                <text x={mx(s.vaddr) + 3} y={31} className="m4-svg-t">{s.flags}{mapped ? '' : ' (not yet)'}</text>
              </g>);
          })}
        </svg>
        <p className="tiny muted">Solid = bytes copied from the file; the small hatched tail of the RW segment is .bss (MemSiz − FileSiz = {hx(LOADS[3].memsz - LOADS[3].filesz)} bytes of zeros). Grey = not mapped yet in this step.</p>
      </>)}

      <div className="m4-grid2">
        <div className="m4-col">
          <div className="m4-h"><span className="small"><b>Sections</b> ({f.sections.length}) — click one</span></div>
          <div className="m4-scroll" style={{ maxHeight: 300 }}>
            <table className="m4-table m4-click" aria-label="Section headers">
              <thead><tr><th>name</th><th>addr</th><th>off</th><th>size</th><th>flags</th>{fid === 'exe' && <th>segment</th>}</tr></thead>
              <tbody>{f.sections.map(s => {
                const sg = sectionLoad(f, s);
                return (
                  <tr key={s.nr} className={`${s.name === sec.name ? 'm4-hot' : ''} ${activeSeg?.sections.includes(s.name) ? 'm4-actrow' : ''}`} onClick={() => setSel(s.name)} tabIndex={0}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(s.name); } }} aria-selected={s.name === sec.name}>
                    <td className="mono"><i className={`m4-sw m4-k-${kindOf(s)}`} aria-hidden />{s.name}</td><td className="mono">{s.addr ? hx(s.addr) : '0'}</td><td className="mono">{hx(s.off)}</td>
                    <td className="mono">{s.size}{s.type === 'NOBITS' ? ' *' : ''}</td><td className="mono">{s.flags || '–'}</td>{fid === 'exe' && <td className="mono">{sg ? `LOAD ${sg.flags}` : '—'}</td>}
                  </tr>);
              })}</tbody>
            </table>
          </div>
          <p className="tiny muted">* NOBITS: .bss takes memory but no bytes in the file.</p>
        </div>
        <div className="m4-col">
          <div className="m4-h"><span className="small"><b>{sec.name}</b> ({sec.type})</span></div>
          <ul className="m4-kv small">
            <li><b>holds</b> {SECTION_ROLE[sec.name] ?? '—'}</li>
            <li><b>file</b> <span className="mono">{hx(sec.off)} … {hx(sec.off + (sec.type === 'NOBITS' ? 0 : sec.size))}</span> ({sec.type === 'NOBITS' ? '0 bytes in the file' : `${sec.size} bytes`})</li>
            <li><b>address</b> <span className="mono">{sec.addr ? hx(sec.addr) : '0'}</span>{fid === 'obj' && ' — not assigned yet: the linker decides'}</li>
            <li><b>flags</b> {sec.flags ? sec.flags.split('').map(c => <span key={c} className="m4-chip"><b className="mono">{c}</b> {FLAG_MEANING[c] ?? c}</span>) : 'none: not loaded into memory'}</li>
            {fid === 'exe' && <li><b>segment</b> {segOf ? <>LOAD {segOf.flags} ({PERM(segOf.flags)}). vaddr − offset = {hx(segOf.vaddr - segOf.off)} for every byte of this segment.</> : 'none: kept in the file only (for linkers, debuggers, nm)'}</li>}
          </ul>
          {fid === 'exe' && (<>
            <div className="m4-h"><span className="small"><b>Offset ↔ address</b></span></div>
            <LabInputs>
              <Seg label="Convert from" value={qMode} onChange={setQMode} options={[['vaddr', 'virtual address'], ['off', 'file offset']]} />
              <input className="m4-in mono" value={q} onChange={e => setQ(e.target.value)} aria-label={qMode === 'off' ? 'file offset (hex)' : 'virtual address (hex)'} style={{ width: 110 }} />
              <label className="small">load base <input className="m4-in mono" value={baseS} onChange={e => setBaseS(e.target.value)} aria-label="load base (hex)" style={{ width: 150 }} /></label>
            </LabInputs>
            <p className="small m4-conv" aria-live="polite">{conv}</p>
            <p className="tiny muted">0x555555554000 is the base gdb uses (it turns ASLR off). Normally the kernel picks a random page-aligned base for a PIE every run. main is at 0x1149; try 0x4010 (.bss) or offset 0x3040 (.symtab).</p>
          </>)}
        </div>
      </div>
      {fid === 'exe' && activeSeg && <p className="small">Page rounding: this segment is mapped from page {hx(pageDown(activeSeg.vaddr))} to {hx(pageUp(activeSeg.vaddr + activeSeg.memsz))}.</p>}
      <RealOut title={`readelf -SW ${f.name}`} text={f.sectionText} />
      {fid === 'exe' && <RealOut title="readelf -lW hello (program headers and section-to-segment mapping)" text={f.segmentText} />}
      <RealOut title={`readelf -hW ${f.name}`} text={f.header} />
    </LabFrame>
  );
}
