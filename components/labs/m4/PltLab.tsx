'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { FlowDiagram, FlowEdge, FlowNode } from '../../viz/Flow';
import * as D from '@/lib/viz/m4data';
import { BASE, Where, hex, lazySteps, nowSteps } from '@/lib/viz/m4plt';
import { RealOut, Seg } from './kit';

const NODES: FlowNode[] = [
  { id: 'main', x: 10, y: 20, w: 150, h: 54, label: 'main', sub: 'call puts@plt', kind: 'cpu' },
  { id: 'plt.sec', x: 200, y: 20, w: 170, h: 54, label: 'puts@plt', sub: '.plt.sec stub', kind: 'ctl' },
  { id: 'libc', x: 410, y: 20, w: 170, h: 54, label: 'puts', sub: 'libc.so.6', kind: 'io' },
  { id: 'plt0', x: 200, y: 130, w: 170, h: 54, label: 'PLT0 + entry', sub: '.plt', kind: 'ctl' },
  { id: 'resolver', x: 410, y: 130, w: 170, h: 54, label: '_dl_runtime_resolve', sub: 'ld-linux-x86-64.so.2', kind: 'cpu' },
  { id: 'loader', x: 10, y: 130, w: 150, h: 54, label: 'dynamic loader', sub: 'before main', kind: 'cpu' },
];
const EDGES: FlowEdge[] = [
  { id: 'm-p', from: 'main', to: 'plt.sec' },
  { id: 'p-l', from: 'plt.sec', to: 'libc', label: 'jmp *GOT' },
  { id: 'p-0', from: 'plt.sec', to: 'plt0' },
  { id: '0-r', from: 'plt0', to: 'resolver' },
  { id: 'r-l', from: 'resolver', to: 'libc' },
];
const EDGE_INTO: Partial<Record<Where, string>> = { 'plt.sec': 'm-p', plt0: 'p-0', resolver: '0-r' };

export function PltLab({ mode = 'lazy' }: { mode?: 'lazy' | 'now' }) {
  const [m, setM] = useState<'lazy' | 'now'>(mode);
  const steps = useMemo(() => (m === 'lazy' ? lazySteps() : nowSteps()), [m]);
  const { i, controls } = useStepper(steps.length, m, 'step');
  const st = i === 0 ? null : steps[i - 1];
  const prev = i > 1 ? steps[i - 2] : null;
  const got = st?.got ?? steps[0].got;
  let edge: string | undefined;
  if (st && prev) {
    if (st.where === 'libc') edge = prev.where === 'resolver' ? 'r-l' : 'p-l';
    else if (st.where !== prev.where) edge = EDGE_INTO[st.where];
  }
  return (
    <LabFrame title="Calling a shared-library function: PLT and GOT" kind="real"
      objective="Follow puts from main through the PLT stub and the GOT, with lazy binding (resolve on first call) and with BIND_NOW (resolve at load time).">
      <p className="small muted">Real values: <code>plt.c</code> built by gcc 13.3.0 / ld 2.42 ({m === 'lazy' ? <code>gcc -O0 -g -Wl,-z,lazy plt.c</code> : <code>gcc -O0 -g plt.c</code>}), read with objdump 2.42 and gdb 15.1 on glibc 2.39. gdb disables ASLR, so the program is loaded at base {hex(BASE)}; in a normal run every base is random.</p>
      <Seg label="Binding mode" value={m} onChange={setM} options={[['lazy', 'lazy binding (-z lazy)'], ['now', 'BIND_NOW (Ubuntu default)']]} />
      {controls}
      <StepNote tone={st && i === steps.length ? 'ok' : undefined}>{st ? <><b>{st.title}.</b> {st.note}</> : m === 'lazy'
        ? 'Start: main is about to call puts for the first time. Watch the GOT slot for puts (right) change. Press Next.'
        : 'Start: the program has just been loaded. Ubuntu builds use BIND_NOW (readelf -d: FLAGS BIND_NOW), so lookups happen before main. Press Next.'}</StepNote>
      <div className="m4-grid2 m4-wide-left">
        <div className="m4-col">
          <FlowDiagram nodes={NODES} edges={EDGES} width={590} height={200} stepKey={i}
            state={{ active: st ? [st.where] : [], edges: edge ? [edge] : [], packet: edge ? { edge, label: st!.where === 'libc' ? 'puts' : 'jump' } : undefined, changed: st?.changed !== undefined ? ['resolver'] : [] }}
            label={`Call path. Current place: ${st?.where ?? 'none'}`} />
          {st?.code && <p className="small"><span className="muted">executing {st.addr ? <span className="mono">{hex(st.addr)}</span> : ''}</span> <code>{st.code}</code></p>}
        </div>
        <div className="m4-col">
          <div className="m4-h"><span className="small"><b>{m === 'lazy' ? '.got.plt' : '.got (slot for puts)'}</b> at run time</span></div>
          <table className="m4-table" aria-label="GOT entries">
            <thead><tr><th>slot</th><th>address</th><th>value</th></tr></thead>
            <tbody>{got.map((g, k) => (
              <tr key={g.off} className={`${st?.active === k ? 'm4-hot' : ''} ${st?.changed === k ? 'm4-chg' : ''}`}>
                <td className="small">{g.name}{st?.changed === k && <b> ← written</b>}</td>
                <td className="mono">{hex(BASE + g.off)}</td>
                <td className="mono">{g.value === null ? '—' : hex(g.value)}<div className="tiny muted">{g.note}</div></td>
              </tr>))}</tbody>
          </table>
          <p className="tiny muted">Address = base + link-time offset (for example {hex(BASE)} + 0x4000).</p>
        </div>
      </div>
      {m === 'lazy' ? (<>
        <RealOut title="objdump -d -M intel -j .plt -j .plt.sec plt_lazy" text={D.PLT_DIS} />
        <RealOut title="objdump -d main (two calls to the same stub)" text={D.PLT_MAIN} />
        <RealOut title="readelf -rW (the JUMP_SLOT relocation) and objdump -s -j .got.plt" text={D.PLT_RELA + '\n' + D.PLT_GOTPLT} />
        <RealOut title="gdb session: the slot before the first and before the second call" text={D.GDB_LAZY} />
        <RealOut title="gdb: GOT[0..3] before the first call" text={D.GDB_GOT} />
        <RealOut title="readelf -d plt_lazy | grep -i flags" text={D.PLT_FLAGS_LAZY} />
      </>) : (<>
        <RealOut title="objdump -d -j .plt.sec plt_now" text={D.PLT_NOW_SEC} />
        <RealOut title="readelf -rW plt_now (rela.plt)" text={D.PLT_NOW_RELA} />
        <RealOut title="gdb: the slot is already filled at the first call" text={D.GDB_NOW} />
        <RealOut title="readelf -d plt_now | grep -i flags" text={D.PLT_FLAGS_NOW} />
      </>)}
      <RealOut title="plt.c" text={D.PLT_SRC} />
    </LabFrame>
  );
}
