'use client';
import Link from 'next/link';
import { CAPSTONES, MODULES, readyLessons } from '@/content/curriculum';
import { resetAll, useProgress } from '@/lib/progress';

const CHAIN = ['Binary', 'C source', 'Compiler', 'Assembly', 'Machine code', 'CPU', 'Memory', 'Libraries', 'System calls', 'Linux kernel', 'Device drivers', 'Hardware', 'ASIC'];

export default function HomeView() {
  const prog = useProgress();
  const ready = readyLessons();
  const done = ready.filter(l => prog.completed[l.id]).length;
  const nextUp = ready.find(l => !prog.completed[l.id]);
  const due = Object.entries(prog.review).filter(([, r]) => r.due <= Date.now()).length;
  return (
    <div className="content">
      <div className="hero">
        <h1>Binary to Hardware</h1>
        <p className="muted" style={{ maxWidth: 760 }}>An interactive engineering laboratory. You start without knowing what a bit is, and learn to trace any operation through every layer — by running, stepping, changing and breaking things, not by reading.</p>
        <div className="chain">{CHAIN.map((c, i) => <span key={c}>{i ? ' → ' : ''}<b>{c}</b></span>)}</div>
        <div className="row" style={{ marginTop: 16 }}>
          {nextUp && <Link href={`/learn/${nextUp.id}`}><button className="primary">{done ? 'Continue' : 'Start'}: {nextUp.title} →</button></Link>}
          <Link href="/playground"><button>Open the C playground</button></Link>
          {due > 0 && <Link href="/review"><button>Review due: {due}</button></Link>}
          <span className="muted small">{done} of {ready.length} built lessons completed</span>
        </div>
      </div>

      <h2 style={{ marginTop: 26 }}>Three learning modes — always labeled</h2>
      <div className="modes" style={{ marginTop: 10 }}>
        <div className="mode"><span className="tag sim">Mode 1 · available</span><h3>Educational simulation</h3><p className="small">Deterministic models: the bit labs and the step-through C interpreter with full timeline navigation. Addresses are illustrative and say so.</p></div>
        <div className="mode"><span className="tag">Mode 2 · planned (Stage 2)</span><h3>Real C execution</h3><p className="small">GCC/Clang in an isolated, resource-limited container, GDB/MI for real registers, addresses and frames, and strace for real system calls. Never fabricated.</p></div>
        <div className="mode"><span className="tag">Mode 3 · planned (Stage 5)</span><h3>Kernel & hardware lab</h3><p className="small">Disposable QEMU/KVM virtual machines for kernel modules, kernel logs, virtual networking and emulated devices.</p></div>
      </div>

      <h2 style={{ marginTop: 26 }}>Curriculum</h2>
      <div className="mods">
        {MODULES.map(m => {
          const r = m.lessons.filter(l => l.status === 'ready');
          const d = r.filter(l => prog.completed[l.id]).length;
          const planned = m.lessons.length - r.length;
          return (
            <div className="mod-card" key={m.n}>
              <div className="row"><span className="mono muted">Module {m.n}</span><span style={{ flex: 1 }} />{r.length ? <span className="tag real">{r.length} built</span> : <span className="tag">Stage {m.stage}</span>}</div>
              <h3>{m.title}</h3>
              <p className="small muted" style={{ margin: 0 }}>{m.blurb}</p>
              {r.length > 0 && <><div className="bar"><div style={{ width: `${(d / r.length) * 100}%` }} /></div><span className="small muted">{d}/{r.length} completed{planned ? ` · ${planned} more planned` : ''}</span>
                <Link className="small" href={`/learn/${(r.find(l => !prog.completed[l.id]) ?? r[0]).id}`}>Open →</Link></>}
              {!r.length && <span className="small muted">{planned} topics planned</span>}
            </div>
          );
        })}
      </div>

      <h2 style={{ marginTop: 26 }}>Capstone projects <span className="tag">planned</span></h2>
      <ol className="small">{CAPSTONES.map(c => <li key={c}>{c}</li>)}</ol>
      <p className="small muted">Progress is stored in this browser only. <button className="small" onClick={() => { if (confirm('Erase all progress, notes and saved code in this browser?')) resetAll(); }}>Reset progress</button></p>
    </div>
  );
}
