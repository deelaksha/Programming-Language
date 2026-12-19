'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runC } from '@/lib/cinterp/interp';
import type { RunResult, Snapshot, VarView } from '@/lib/cinterp/types';
import { update, useProgress } from '@/lib/progress';
import { highlightLine } from './highlight';
import MemoryView from './MemoryView';
import { BuildInfo, RegistersAsm, Syscalls } from './RealPanels';
import { realToSnapshots } from '@/lib/real/adapt';
import type { RealResponse, RealResult } from '@/lib/real/types';

type Tab = 'explain' | 'vars' | 'memory' | 'stack' | 'changes' | 'warnings' | 'cpu' | 'syscalls' | 'build';
export type ExecMode = 'sim' | 'real';

interface Props {
  initialCode: string; storageKey?: string; note?: string; startInRun?: boolean;
  exec?: ExecMode;          // default execution mode
  realOnly?: boolean;       // the program uses C the simulator does not support
  stdin?: string;
}

let sandboxCheck: Promise<boolean> | null = null;
function checkSandbox() {
  sandboxCheck ??= fetch('/api/run').then(r => r.json()).then(j => !!j.available).catch(() => false);
  return sandboxCheck;
}

const varKey = (v: VarView, scope: string) => `${scope}|${v.name}|${v.addr}`;
function flatVars(s: Snapshot): Map<string, VarView> {
  const m = new Map<string, VarView>();
  s.globals.forEach(v => m.set(varKey(v, 'g'), v));
  s.frames.forEach(f => f.vars.forEach(v => m.set(varKey(v, `${f.func}#${f.id}`), v)));
  return m;
}

export default function CStepper({ initialCode, storageKey, note, startInRun = true, exec = 'sim', realOnly = false, stdin: stdin0 = '' }: Props) {
  const prog = useProgress();
  const saved = storageKey ? prog.code[storageKey] : undefined;
  const [code, setCode] = useState(initialCode);
  const [loadedSaved, setLoadedSaved] = useState(false);
  // real-mode programs are only sent to the sandbox when the student presses Run
  const [mode, setMode] = useState<'edit' | 'run'>(startInRun && !realOnly && exec === 'sim' ? 'run' : 'edit');
  const [result, setResult] = useState<RunResult | null>(null);
  const [idx, setIdx] = useState(0);
  const [bps, setBps] = useState<Set<number>>(new Set());
  const [watch, setWatch] = useState('');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(600);
  const [tab, setTab] = useState<Tab>('explain');
  const [split, setSplit] = useState(52);
  const [fs, setFs] = useState(false);
  const [stopReason, setStopReason] = useState('');
  const [execMode, setExecMode] = useState<ExecMode>(realOnly ? 'real' : exec);
  const [real, setReal] = useState<{ result: RealResult; ms: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [runError, setRunError] = useState('');
  const [std, setStd] = useState<'c99' | 'c11' | 'c17' | 'c2x'>('c17');
  const [sanitize, setSanitize] = useState(false);
  const [stdinText, setStdinText] = useState(stdin0);
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => { checkSandbox().then(setAvailable); }, []);
  const mainRef = useRef<HTMLDivElement>(null);
  const codeRef = useRef<HTMLDivElement>(null);

  // restore a saved experiment once progress has loaded
  useEffect(() => {
    if (!loadedSaved && saved !== undefined) { setCode(saved); setLoadedSaved(true); if (startInRun && execMode === 'sim') compile(saved); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);

  const compile = useCallback(async (src: string, how: ExecMode = execMode) => {
    setIdx(0); setPlaying(false); setStopReason(''); setRunError('');
    if (how === 'sim') {
      const r = runC(src);
      setReal(null); setResult(r); setMode('run');
      if (r.compileError) setTab('explain');
      return;
    }
    setLoading(true); setMode('run'); setResult(null);
    try {
      const res = await fetch('/api/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: src, std, sanitize, stdin: stdinText }) });
      const j: RealResponse = await res.json();
      if (!j.ok) { setRunError(j.error); setReal(null); return; }
      setReal({ result: j.result, ms: j.ms });
      if (!j.result.compile.ok) {
        const m = /prog\.c:(\d+):\d+: error: ([^\n]*)/.exec(j.result.compile.output);
        setResult({ ok: false, compileError: { line: m ? +m[1] : 0, message: j.result.compile.output }, snapshots: [], output: '', exitCode: null, allWarnings: [] });
        setTab('explain');
        return;
      }
      const snaps = realToSnapshots(j.result);
      const warns = [...j.result.compile.output.matchAll(/prog\.c:(\d+):\d+: warning: ([^\n]*)/g)].map(m => ({ step: 0, line: +m[1], message: `gcc: ${m[2]}` }));
      setResult({ ok: true, snapshots: snaps, output: j.result.trace?.stdout ?? '', exitCode: j.result.trace?.exitCode ?? j.result.run?.exitCode ?? null, allWarnings: warns });
    } catch (e) {
      setRunError(`Could not reach the execution service: ${(e as Error).message}`);
    } finally { setLoading(false); }
  }, [execMode, std, sanitize, stdinText]);

  useEffect(() => { if (startInRun && saved === undefined && execMode === 'sim') compile(initialCode); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const snaps = result?.snapshots ?? [];
  const cur = snaps[idx];
  const prev = idx > 0 ? snaps[idx - 1] : undefined;
  const nextSnap = snaps[idx + 1];
  const last = snaps.length - 1;
  const lines = code.split('\n');

  const watchNames = useMemo(() => watch.split(',').map(s => s.trim()).filter(Boolean), [watch]);
  const watchVal = (s: Snapshot, name: string) => {
    for (let i = s.frames.length - 1; i >= 0; i--) { const v = s.frames[i].vars.find(x => x.name === name); if (v) return v.display; }
    return s.globals.find(x => x.name === name || x.name.startsWith(name + ' (static'))?.display;
  };

  const go = (j: number, reason = '') => { setIdx(Math.max(0, Math.min(last, j))); setStopReason(reason); };
  const find = (from: number, pred: (s: Snapshot, j: number) => boolean, dir = 1) => {
    for (let j = from + dir; j >= 0 && j <= last; j += dir) if (pred(snaps[j], j)) return j;
    return -1;
  };
  const stepInto = () => go(idx + 1);
  // at start-up there is no frame yet (depth 0): stepping "over" would skip main entirely, so enter it
  const stepOver = () => { if (!cur) return; if (cur.depth === 0) return go(idx + 1); const j = find(idx, s => s.depth <= cur.depth); go(j < 0 ? last : j); };
  const stepOut = () => { if (!cur) return; const j = find(idx, s => s.depth < cur.depth); go(j < 0 ? last : j, j < 0 ? 'Reached the end' : `Returned from ${cur.func}()`); };
  const hitStop = (s: Snapshot, j: number): string => {
    if (bps.has(s.line)) return `Breakpoint at line ${s.line}`;
    for (const w of watchNames) {
      const a = watchVal(snaps[j - 1], w), b = watchVal(s, w);
      if (a !== undefined && b !== undefined && a !== b) return `Watchpoint: ${w} changed ${a} → ${b}`;
    }
    if (s.error) return 'Program stopped with an error';
    return '';
  };
  const cont = () => {
    for (let j = idx + 1; j <= last; j++) { const r = hitStop(snaps[j], j); if (r) return go(j, r); }
    go(last, 'Reached the end of the program');
  };
  const reverseCont = () => {
    for (let j = idx - 1; j > 0; j--) { if (bps.has(snaps[j].line)) return go(j, `Breakpoint at line ${snaps[j].line} (going backwards through recorded snapshots)`); }
    go(0, 'Reached the start');
  };

  // autoplay
  useEffect(() => {
    if (!playing) return;
    if (idx >= last) { setPlaying(false); return; }
    const t = setTimeout(() => {
      const r = hitStop(snaps[idx + 1], idx + 1);
      go(idx + 1, r);
      if (r) setPlaying(false);
    }, speed);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, idx, speed, last]);

  // keep current line visible
  useEffect(() => {
    const el = codeRef.current?.querySelector('.ln.cur');
    el?.scrollIntoView({ block: 'nearest' });
  }, [idx, mode]);

  const onKey = (e: React.KeyboardEvent) => {
    if (mode !== 'run' || (e.target as HTMLElement).tagName === 'INPUT') return;
    const map: Record<string, () => void> = { F10: stepOver, F11: e.shiftKey ? stepOut : stepInto, F5: cont, ArrowRight: stepInto, ArrowLeft: () => go(idx - 1) };
    const f = map[e.key]; if (f) { e.preventDefault(); f(); }
  };

  const save = (src: string) => { if (storageKey) update(p => { p.code[storageKey] = src; }); };
  const resetCode = () => { setCode(initialCode); if (storageKey) update(p => { delete p.code[storageKey]; }); compile(initialCode); };

  const dragSplit = (e: React.MouseEvent) => {
    const host = mainRef.current; if (!host) return;
    const rect = host.getBoundingClientRect();
    const move = (ev: MouseEvent) => setSplit(Math.min(80, Math.max(25, ((ev.clientX - rect.left) / rect.width) * 100)));
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    e.preventDefault();
  };

  // diff between previous and current step
  const diffs = useMemo(() => {
    if (!cur || !prev) return [] as { name: string; scope: string; before: string; after: string }[];
    const a = flatVars(prev), b = flatVars(cur); const out: { name: string; scope: string; before: string; after: string }[] = [];
    b.forEach((v, k) => { const o = a.get(k); if (!o) out.push({ name: v.name, scope: k.split('|')[0], before: '(did not exist)', after: v.display }); else if (o.display !== v.display) out.push({ name: v.name, scope: k.split('|')[0], before: o.display, after: v.display }); });
    a.forEach((v, k) => { if (!b.has(k)) out.push({ name: v.name, scope: k.split('|')[0], before: v.display, after: '(destroyed — lifetime ended)' }); });
    return out;
  }, [cur, prev]);
  const changedSet = useMemo(() => new Set(cur?.changed ?? []), [cur]);
  const warnCount = result?.allWarnings.length ?? 0;
  const ce = result?.compileError;

  const inComment = { v: false };
  return (
    <div className={`stepper ${fs ? 'fs' : ''}`} tabIndex={0} onKeyDown={onKey} aria-label="C program stepper">
      <div className="st-bar">
        <span className="row" style={{ gap: 0 }} role="group" aria-label="Execution mode">
          <button className={`small ${execMode === 'sim' ? 'on' : ''}`} disabled={realOnly} title={realOnly ? 'This program uses C features the simulator does not support' : 'Educational interpreter: full explanations, illustrative addresses'}
            onClick={() => { setExecMode('sim'); compile(code, 'sim'); }}>Simulation</button>
          <button className={`small ${execMode === 'real' ? 'on' : ''}`} disabled={available === false} title={available === false ? 'The sandbox is not available on this server' : 'gcc + gdb in an isolated container: real addresses, registers and system calls'}
            onClick={() => { setExecMode('real'); compile(code, 'real'); }}>Real (gcc + gdb)</button>
        </span>
        <span className={`tag ${execMode === 'sim' ? 'sim' : 'real'}`}>{execMode === 'sim' ? 'Simulation mode' : 'Real execution'}</span>
        {execMode === 'real' && <>
          <select className="small" value={std} onChange={e => setStd(e.target.value as typeof std)} aria-label="C standard">{['c99', 'c11', 'c17', 'c2x'].map(x => <option key={x}>{x}</option>)}</select>
          <label className="small row" style={{ gap: 3 }}><input type="checkbox" checked={sanitize} onChange={e => setSanitize(e.target.checked)} />ASan+UBSan</label>
          <input className="small" style={{ width: 90 }} placeholder="stdin" value={stdinText} onChange={e => setStdinText(e.target.value)} title="Text given to the program's standard input (for scanf, getchar…)" />
        </>}
        {mode === 'edit'
          ? <button className="primary" onClick={() => { save(code); compile(code); }}>▶ Compile &amp; run</button>
          : <button onClick={() => { setMode('edit'); setPlaying(false); }}>✎ Edit code</button>}
        <button onClick={resetCode} title="Restore the lesson's original code">Reset</button>
        {execMode === 'real' && mode === 'run' && <button className="small" onClick={() => compile(code)} disabled={loading}>↻ Re-run</button>}
        {mode === 'run' && !ce && snaps.length > 0 && <>
          <span className="sep" />
          <button onClick={() => go(0)} disabled={idx === 0} title="Restart (go to the first step)">⏮</button>
          <button onClick={() => go(idx - 1)} disabled={idx === 0} title="Previous step (←)">◀ Prev</button>
          <button onClick={stepInto} disabled={idx >= last} title="Step into: next step, entering function calls (F11 or →)">Step into</button>
          <button onClick={stepOver} disabled={idx >= last} title="Step over: run calls without stopping inside them (F10)">Step over</button>
          <button onClick={stepOut} disabled={idx >= last || !cur || cur.depth <= 1} title="Step out: finish the current function (Shift+F11)">Step out</button>
          <button onClick={reverseCont} disabled={idx === 0} title="Go back to the previous breakpoint">⇤ Back</button>
          <button onClick={cont} disabled={idx >= last} title="Continue to the next breakpoint or watchpoint (F5)">Continue ⇥</button>
          <button onClick={() => setPlaying(p => !p)} disabled={idx >= last}>{playing ? '⏸ Pause' : '⏵ Play'}</button>
          <label className="small muted row" style={{ gap: 4 }}>speed<input type="range" min={100} max={1500} step={100} value={1600 - speed} onChange={e => setSpeed(1600 - +e.target.value)} style={{ width: 80 }} /></label>
          <input className="small" style={{ width: 130 }} placeholder="watch: sum, i" value={watch} onChange={e => setWatch(e.target.value)} title="Watchpoints: Continue/Play stop when one of these variables changes" />
        </>}
        <span style={{ flex: 1 }} />
        <button className="small" onClick={() => setFs(f => !f)}>{fs ? 'Exit full screen' : '⛶ Full screen'}</button>
      </div>
      {note && <div className="small muted" style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)' }}>{note}</div>}

      <div className="st-main" ref={mainRef} style={{ gridTemplateColumns: `${split}% 6px 1fr` }}>
        {mode === 'edit' ? (
          <div className="editor-wrap">
            <div className="nums">{lines.map((_, i) => i + 1).join('\n')}</div>
            <textarea value={code} spellCheck={false} aria-label="C source code"
              onChange={e => setCode(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Tab') { e.preventDefault(); const t = e.currentTarget; const s = t.selectionStart; const v = code.slice(0, s) + '    ' + code.slice(t.selectionEnd); setCode(v); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 4; }); }
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { save(code); compile(code); }
              }} />
          </div>
        ) : (
          <div className="code" ref={codeRef} aria-label="Source code with execution markers">
            <div style={{ padding: '8px 0' }}>
              {lines.map((l, i) => {
                const n = i + 1;
                const isCur = !ce && cur && cur.line === n;
                const isNext = !ce && nextSnap && nextSnap.line === n && !isCur;
                const isErr = (ce && ce.line === n) || (cur?.error && cur.line === n);
                return (
                  <div key={i} className={`ln ${isCur ? 'cur' : ''} ${isNext ? 'next' : ''} ${isErr ? 'errl' : ''}`}>
                    <span className="gutter" onClick={() => setBps(b => { const c = new Set(b); c.has(n) ? c.delete(n) : c.add(n); return c; })} title="Click to toggle a breakpoint">
                      <span className={`bp ${bps.has(n) ? 'set' : ''}`} />{n}
                    </span>
                    <span className="marker">{isCur ? '➜' : isNext ? '·' : ''}</span>
                    <span className="src">{highlightLine(l, inComment)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div className="splitter" onMouseDown={dragSplit} role="separator" aria-orientation="vertical" />
        <div className="insp">
          <div className="tabs" role="tablist">
            {([['explain', 'Explanation'], ['vars', 'Variables'], ['memory', 'Memory'], ['stack', 'Call stack'], ['changes', 'Changes'], ['warnings', `Warnings`]] as [Tab, string][]).map(([t, label]) => (
              <button key={t} role="tab" className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{label}{t === 'warnings' && warnCount > 0 && <span className="badge">{warnCount}</span>}</button>
            ))}
            {(execMode === 'real' || prog.settings.advancedPanels) && <button className={tab === 'cpu' ? 'on' : ''} onClick={() => setTab('cpu')}>Registers / Asm</button>}
            {execMode === 'real' && <button className={tab === 'syscalls' ? 'on' : ''} onClick={() => setTab('syscalls')}>System calls</button>}
            {execMode === 'real' && <button className={tab === 'build' ? 'on' : ''} onClick={() => setTab('build')}>Build &amp; run</button>}
          </div>
          <div className="tab-body">
            {loading && <div className="callout info">Compiling with gcc and tracing with gdb in a fresh sandbox container… (usually 3–10 s)</div>}
            {runError && <div className="callout err">{runError}</div>}
            {!result && !loading && !runError && <p className="muted">Press <b>▶ Compile &amp; run</b> to execute this program step by step.</p>}
            {result && !result.compileError && snaps.length === 0 && real && (
              <div className="callout">No step-by-step trace was recorded{real.result.trace?.stopReason ? ` (${real.result.trace.stopReason})` : ''}. The plain run’s output and exit status are in the Build &amp; run tab.</div>
            )}
            {ce && (
              <div className="callout err"><b>Compile error, line {ce.line}:</b> <span style={{ whiteSpace: 'pre-wrap', fontFamily: execMode === 'real' ? 'var(--mono)' : undefined }}>{ce.message}</span>
                <div className="small muted" style={{ marginTop: 4 }}>Press “Edit code”, fix it, and run again.</div></div>
            )}
            {!ce && cur && tab === 'explain' && (
              <div className="explain fade-in" key={idx}>
                <dl className="kv">
                  <dt>Step</dt><dd>{idx} of {last}</dd>
                  <dt>{execMode === 'real' ? 'Stopped before' : 'Just executed'}</dt><dd>{cur.line ? `line ${cur.line}: ${lines[cur.line - 1]?.trim()}` : '(program start-up)'}</dd>
                  <dt>Next stop</dt><dd>{nextSnap ? (nextSnap.line ? `line ${nextSnap.line}: ${lines[nextSnap.line - 1]?.trim()}` : '') : '(end)'}</dd>
                  <dt>Previous</dt><dd>{prev ? (prev.line ? `line ${prev.line}` : 'start-up') : '—'}</dd>
                  <dt>Function</dt><dd>{cur.func}(){cur.frames.at(-1)?.args ? ` with ${cur.frames.at(-1)!.args}` : ''}</dd>
                  <dt>Called by</dt><dd>{cur.caller ? `${cur.caller}() at line ${cur.frames.at(-1)?.callLine}` : cur.func === 'main' ? 'C runtime (__libc_start_main)' : '—'}</dd>
                </dl>
                {stopReason && <div className="callout info small">{stopReason}</div>}
                <p>{cur.explanation}</p>
                {cur.error && <div className="callout err"><b>Runtime error:</b> {cur.error}</div>}
                {cur.warnings.map((w, i) => <div key={i} className="callout">⚠ {w}</div>)}
                {cur.kind === 'end' && result && <div className="callout ok">Process exit status: {result.exitCode}</div>}
              </div>
            )}
            {!ce && cur && tab === 'vars' && <VarsPanel snap={cur} changed={changedSet} />}
            {!ce && cur && tab === 'memory' && <MemoryView snap={cur} changed={changedSet} real={execMode === 'real'} />}
            {!ce && cur && tab === 'stack' && (
              <div>
                <p className="small muted">Top of the stack first. Each active call has its own frame.</p>
                {[...cur.frames].reverse().map((f, i) => (
                  <div key={f.id} className={`frame ${i === 0 ? 'top' : ''}`}>
                    <div className="fh"><b>#{i} {f.func}({f.args})</b><span className="muted">{f.callLine ? `called from line ${f.callLine}` : 'called by the C runtime'}</span></div>
                    <div className="small" style={{ padding: '4px 10px' }}>{f.vars.length} local object(s) · frame near {f.vars[0] ? '0x' + Math.max(...f.vars.map(v => v.addr)).toString(16) : '—'}</div>
                  </div>
                ))}
                <div className="small muted">Like gdb’s <code>bt</code> (backtrace).</div>
              </div>
            )}
            {!ce && cur && tab === 'changes' && (
              diffs.length ? (
                <table className="vars"><tbody>
                  {diffs.map((d, i) => <tr key={i} className="chg"><td className="nm">{d.name}</td><td className="ty">{d.scope === 'g' ? 'global/static' : d.scope.split('#')[0] + '()'}</td><td>{d.before} → <b>{d.after}</b></td></tr>)}
                </tbody></table>
              ) : <p className="muted">No variable changed in this step.{cur.output !== prev?.output ? ' (Output was produced — see the terminal.)' : ''}</p>
            )}
            {!ce && tab === 'warnings' && (
              warnCount ? <ul className="warnlist tight">{result!.allWarnings.map((w, i) => <li key={i}><a href="#" onClick={e => { e.preventDefault(); go(w.step); setTab('explain'); }}>step {w.step}, line {w.line}</a>: {w.message}</li>)}</ul>
                : <p className="muted">No warnings for the whole run.</p>
            )}
            {tab === 'cpu' && execMode === 'real' && real && cur && <RegistersAsm result={real.result} snap={cur} prev={prev} />}
            {tab === 'syscalls' && real && <Syscalls result={real.result} />}
            {tab === 'build' && real && <BuildInfo result={real.result} ms={real.ms} std={std} sanitize={sanitize} />}
            {tab === 'cpu' && execMode === 'sim' && (
              <div className="callout info">
                <b>Not available in simulation mode.</b> This interpreter executes C statements directly, so there are no real CPU registers or
                assembly instructions to show, and the platform will not invent them. Real registers, disassembly and debugger addresses come from
                <b> Real (gcc + gdb)</b> mode — switch with the button in the toolbar.
              </div>
            )}
          </div>
        </div>
      </div>
      {mode === 'run' && !ce && snaps.length > 0 && (
        <div className="timeline">
          <span className="muted">Timeline</span>
          <input type="range" min={0} max={last} value={idx} onChange={e => go(+e.target.value)} aria-label="Execution timeline" />
          <span className="mono">{idx}/{last}</span>
        </div>
      )}
      <div className="term" aria-label="Terminal output">
        <span className="muted">$ ./a.out{'\n'}</span>
        {ce ? <span style={{ color: '#ff8a8a' }}>prog.c:{ce.line}: error: {ce.message}{'\n'}</span> : cur?.output}
        {cur?.error && <span style={{ color: '#ff8a8a' }}>{'\n'}{cur.error.split(':')[0]}{'\n'}</span>}
        {cur?.kind === 'end' && <span className="muted">{'\n'}[exit status {result?.exitCode}]</span>}
        {cur && cur.kind !== 'end' && !cur.error && <span className="cursor">&nbsp;</span>}
      </div>
    </div>
  );
}

function VarsPanel({ snap, changed }: { snap: Snapshot; changed: Set<number> }) {
  const row = (v: VarView) => (
    <tr key={v.addr + v.name} className={changed.has(v.addr) ? 'chg' : ''}>
      <td className="nm">{v.name}</td>
      <td className="ty">{v.type}</td>
      <td>
        {v.elements && v.elements.length <= 32 && !v.type.startsWith('char') ? (
          <div className="cells">{v.elements.map((e, i) => <span key={i}><small>[{i}]</small>{e}</span>)}</div>
        ) : v.display}
        {v.isPointer && <span className="muted"> → {v.pointsToDesc}</span>}
        {v.note && <span className="muted small"> ({v.note})</span>}
      </td>
    </tr>
  );
  const globals = snap.globals.filter(g => g.kind !== 'literal');
  return (
    <div>
      {[...snap.frames].reverse().map((f, i) => (
        <div key={f.id} className={`frame ${i === 0 ? 'top' : ''}`}>
          <div className="fh"><b>{f.func}()</b><span className="muted">{i === 0 ? 'running' : 'waiting for a call to return'}</span></div>
          {f.vars.length ? <table className="vars"><tbody>{f.vars.map(row)}</tbody></table> : <div className="small muted" style={{ padding: '4px 10px' }}>no local variables yet</div>}
        </div>
      ))}
      {globals.length > 0 && (
        <div className="frame"><div className="fh"><b>Globals &amp; statics</b><span className="muted">exist for the whole program</span></div>
          <table className="vars"><tbody>{globals.map(row)}</tbody></table></div>
      )}
    </div>
  );
}
