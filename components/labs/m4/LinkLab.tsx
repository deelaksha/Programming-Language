'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { ByteStrip } from '../../viz/Flow';
import * as D from '@/lib/viz/m4data';
import { Layout, MAIN_TEXT_SIZE, REAL_LAYOUT, RELOCS, REAL_PATCHED, RESOLUTION, SYMBOLS, applyReloc } from '@/lib/viz/m4link';
import { Listing, RealOut, hx, parseHex } from './kit';

type Phase = 'inputs' | 'symbols' | 'resolve' | 'layout' | 'reloc' | 'done';
const PHASES: { p: Phase; r?: number }[] = [
  { p: 'inputs' }, { p: 'symbols' }, { p: 'resolve' }, { p: 'layout' },
  ...RELOCS.map((_, r) => ({ p: 'reloc' as Phase, r })), { p: 'done' },
];
const FIELDS: { k: keyof Layout; label: string }[] = [
  { k: 'mainText', label: 'main.o .text →' }, { k: 'rodata', label: 'format string (.rodata) →' }, { k: 'counter', label: 'counter (.bss) →' }, { k: 'printfPlt', label: 'printf@plt →' },
];
const sameAsReal = (L: Layout) => (Object.keys(REAL_LAYOUT) as (keyof Layout)[]).every(k => L[k] === REAL_LAYOUT[k]);

export function LinkLab() {
  const [inp, setInp] = useState<Record<string, string>>(() => Object.fromEntries(FIELDS.map(f => [f.k, hx(REAL_LAYOUT[f.k])])));
  const L: Layout = useMemo(() => {
    const g = (k: keyof Layout) => parseHex(inp[k] ?? '') ?? REAL_LAYOUT[k];
    const mainText = g('mainText');
    return { mainText, utilText: mainText + MAIN_TEXT_SIZE, rodata: g('rodata'), counter: g('counter'), printfPlt: g('printfPlt') };
  }, [inp]);
  const real = sameAsReal(L);
  const { i, controls } = useStepper(PHASES.length - 1, 'link', 'step');
  const ph = PHASES[i];
  const r = ph.r !== undefined ? RELOCS[ph.r] : null;
  const patch = r ? applyReloc(r, L) : null;
  const doneRelocs = PHASES.slice(0, i + 1).filter(x => x.p === 'reloc').length - (ph.p === 'reloc' ? 1 : 0);

  const objLines = (obj: 'main.o' | 'util.o') => (obj === 'main.o' ? D.OBJDUMP_MAIN_O : D.OBJDUMP_UTIL_O).replace(/\n$/, '').split('\n');
  const curLine = (obj: 'main.o' | 'util.o') => {
    if (!r || r.obj !== obj) return null;
    const ls = objLines(obj); return ls.findIndex(l => new RegExp(`^\\s+${r.insnOff.toString(16)}:`).test(l));
  };

  let note: React.ReactNode;
  switch (ph.p) {
    case 'inputs': note = <>Two object files compiled separately with <code>gcc -std=c17 -O0 -c</code>. main.o calls add and reads counter, but they live in util.o; printf lives in libc. In each object, every address the compiler could not know is a hole of zeros plus a <b>relocation</b> record. Press Next.</>; break;
    case 'symbols': note = <>Step 1, read the symbol tables (<code>nm</code>). <b>T</b> = defined in .text, <b>B</b> = defined in .bss, <b>U</b> = undefined: used here, defined somewhere else. Values are offsets inside each object&apos;s own sections, so both start at 0.</>; break;
    case 'resolve': note = <>Step 2, symbol resolution: every U must match exactly one definition. add and counter are found in util.o. printf is not in any .o, so ld looks in the libraries on the command line (gcc adds -lc) and finds it in the shared libc.so.6. If a U matched nothing you would get &quot;undefined reference to …&quot;; two strong definitions give &quot;multiple definition of …&quot;.</>; break;
    case 'layout': note = <>Step 3, layout: ld concatenates same-named sections (main.o .text then util.o .text, after the C runtime&apos;s code) and gives every section, and so every symbol, its final address. {real ? 'These are the real addresses in prog.' : 'You changed the layout: this is a what-if model.'}</>; break;
    case 'reloc': note = <>Step 4, patch relocation {ph.r! + 1} of {RELOCS.length} ({r!.obj} + {hx(r!.off)}, {r!.type} against <b>{r!.sym}</b>). The field holds the distance from the end of the instruction to the target, so the code works at any load address: value = S + A − P = {hx(patch!.S)} + ({patch!.A}) − {hx(patch!.P)} = <b>{patch!.value}</b> ({patch!.value < 0 ? 'negative: the target is behind' : 'forward'}). {r!.type === 'R_X86_64_PLT32' && r!.sym === 'printf' ? 'For printf, S is the PLT stub printf@plt, not printf itself: the real address is only known at run time.' : ''}</>; break;
    case 'done': note = <>Done: no holes left. {real ? <>The patched bytes match <code>objdump -d prog</code> exactly, and the program prints {JSON.stringify(D.PROG_OUT.trim())}.</> : 'With your layout the bytes differ from the real prog, but the rule is the same.'} printf&apos;s final address is still unknown: the dynamic loader fills its GOT slot at run time (lab m4-plt).</>; break;
  }

  return (
    <LabFrame title="The linker: resolve symbols, then patch the holes" kind="real"
      objective="Follow ld as it matches undefined symbols to definitions, assigns addresses, and computes the bytes of each relocation.">
      <p className="small muted">Real output: gcc 13.3.0, GNU ld/objdump/nm/readelf 2.42, x86-64 Ubuntu 24.04 (<code>gcc main.o util.o -o prog</code>). Changing an address below turns it into a what-if model.</p>
      <LabInputs>
        {FIELDS.map(f => <label key={f.k} className="small">{f.label} <input className="m4-in mono" value={inp[f.k]} onChange={e => setInp(s => ({ ...s, [f.k]: e.target.value }))} aria-label={`${f.label} address (hex)`} style={{ width: 90 }} /></label>)}
        <button className="small" onClick={() => setInp(Object.fromEntries(FIELDS.map(f => [f.k, hx(REAL_LAYOUT[f.k])])))} disabled={real}>real layout</button>
        <span className={`m4-chip ${real ? 'm4-ok' : 'm4-warn'}`}>{real ? '✓ real addresses' : '⚠ what-if model'}</span>
      </LabInputs>
      {controls}
      <StepNote tone={ph.p === 'done' ? 'ok' : undefined}>{note}</StepNote>

      {(ph.p === 'inputs' || ph.p === 'symbols' || ph.p === 'resolve') && (
        <div className="m4-grid2">
          {(['main.o', 'util.o'] as const).map(obj => (
            <div key={obj} className="m4-col">
              <div className="m4-h"><span className="small"><b>{obj}</b> from {obj === 'main.o' ? 'main.c' : 'util.c'}</span></div>
              {ph.p === 'inputs'
                ? <Listing label={`${obj.replace('.o', '.c')} source`} text={obj === 'main.o' ? D.LINK_MAIN_SRC : D.LINK_UTIL_SRC} />
                : (
                  <table className="m4-table" aria-label={`Symbols of ${obj}`}>
                    <thead><tr><th>symbol</th><th>nm</th><th>meaning</th>{ph.p === 'resolve' && <th>resolved to</th>}</tr></thead>
                    <tbody>{SYMBOLS.filter(s => s.obj === obj).map(s => {
                      const res = RESOLUTION.find(x => x.name === s.name && x.from === obj);
                      return (
                        <tr key={s.name} className={s.type === 'U' ? 'm4-undef' : ''}>
                          <td className="mono">{s.name}</td><td className="mono"><b>{s.type}</b> {s.value === null ? '' : hx(s.value, 0)}</td><td className="small">{s.meaning}</td>
                          {ph.p === 'resolve' && <td className="small">{s.type === 'U' ? (res ? <span className="m4-chip m4-ok">✓ {res.definedIn}</span> : '—') : 'definition'}</td>}
                        </tr>);
                    })}</tbody>
                  </table>)}
            </div>))}
        </div>
      )}
      {ph.p === 'resolve' && <ul className="small m4-kv">{RESOLUTION.map(x => <li key={x.name}><b className="mono">{x.name}</b> {x.how}</li>)}</ul>}

      {(ph.p === 'layout' || ph.p === 'reloc' || ph.p === 'done') && (
        <table className="m4-table" aria-label="Final addresses">
          <thead><tr><th>what</th><th>from</th><th>final address in prog</th></tr></thead>
          <tbody>
            <tr><td className="mono">main</td><td>main.o .text + 0</td><td className="mono">{hx(L.mainText)}</td></tr>
            <tr><td className="mono">add</td><td>util.o .text + 0 (right after main.o&apos;s {MAIN_TEXT_SIZE} bytes)</td><td className="mono">{hx(L.utilText)}</td></tr>
            <tr><td className="mono">&quot;r=%d counter=%d\n&quot;</td><td>main.o .rodata + 0</td><td className="mono">{hx(L.rodata)}</td></tr>
            <tr><td className="mono">counter</td><td>util.o .bss + 0</td><td className="mono">{hx(L.counter)}</td></tr>
            <tr><td className="mono">printf@plt</td><td>PLT stub made by ld</td><td className="mono">{hx(L.printfPlt)}</td></tr>
          </tbody>
        </table>
      )}

      {r && patch && (
        <div className="m4-grid2">
          <div className="m4-col">
            <div className="m4-h"><span className="small"><b>{r.obj}</b> before linking (<code>objdump -dr</code>)</span></div>
            <Listing label={`${r.obj} disassembly with relocations`} lines={objLines(r.obj)} cur={curLine(r.obj)} maxH={300} />
          </div>
          <div className="m4-col">
            <div className="m4-h"><span className="small"><b>The arithmetic</b></span></div>
            <ul className="m4-kv small">
              <li><b>P</b> place = {r.obj} .text start + {hx(r.off)} = {hx(r.obj === 'main.o' ? L.mainText : L.utilText)} + {hx(r.off)} = <span className="mono">{hx(patch.P)}</span></li>
              <li><b>S</b> {r.sym === 'printf' ? 'printf@plt' : r.sym} = <span className="mono">{hx(patch.S)}</span></li>
              <li><b>A</b> addend = <span className="mono">{patch.A}</span> (the field is 4 bytes before the end of the instruction)</li>
              <li><b>S + A − P</b> = <span className="mono">{patch.value}</span> = <span className="mono">{hx(patch.value >>> 0, 8)}</span> as 32 bits{!patch.fits && <b className="m4-errt"> — does not fit in 32 bits: ld would fail with &quot;relocation truncated to fit&quot;</b>}</li>
              <li><b>CPU check</b> next instruction {hx(patch.P + 4)} + {patch.value} = <span className="mono">{hx(patch.target)}</span> = {r.sym === 'printf' ? 'printf@plt' : r.sym} ✓</li>
            </ul>
            <ByteStrip label="field before" base={patch.P} bytes={[0, 0, 0, 0]} />
            <ByteStrip label="field after (little-endian)" base={patch.P} bytes={patch.bytes} changed={Object.fromEntries(patch.bytes.map((b, k) => [k, 0]).filter(([k]) => patch.bytes[k as number] !== 0))} />
            {real && <p className="small"><span className="m4-chip m4-ok">✓ matches objdump -d prog</span> real bytes: <span className="mono">{REAL_PATCHED[ph.r!].map(b => b.toString(16).padStart(2, '0')).join(' ')}</span></p>}
          </div>
        </div>
      )}
      {ph.p !== 'inputs' && <p className="tiny muted">Relocations patched so far: {ph.p === 'done' ? RELOCS.length : doneRelocs} of {RELOCS.length}.</p>}
      {ph.p === 'done' && <RealOut title="objdump -d -M intel prog (main and add after linking)" text={D.OBJDUMP_PROG} open />}
      <RealOut title="readelf -rW main.o (relocation records)" text={D.READELF_R_MAIN_O} />
      <RealOut title="readelf -rW util.o" text={D.READELF_R_UTIL_O} />
      <RealOut title="nm main.o / nm util.o / nm prog" text={`$ nm main.o\n${D.NM_MAIN_O}$ nm util.o\n${D.NM_UTIL_O}$ nm prog | grep …\n${D.NM_PROG}`} />
    </LabFrame>
  );
}
