'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runC } from '@/lib/cinterp/interp';
import type { RunResult, Snapshot, VarView } from '@/lib/cinterp/types';
import { update, useProgress } from '@/lib/progress';
import { highlightLine } from './highlight';
import MemoryView from './MemoryView';
import Icon from '../ui/Icon';
import { revealIn } from '@/lib/scroll';
import { BuildInfo, RegistersAsm, Syscalls } from './RealPanels';
import { realToSnapshots } from '@/lib/real/adapt';
import type { RealResponse, RealResult } from '@/lib/real/types';

type Tab = 'explain' | 'vars' | 'memory' | 'stack' | 'changes' | 'warnings' | 'cpu' | 'syscalls' | 'build' | 'stats';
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

const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n) + '…' : t);
const varKey = (v: VarView, scope: string) => `${scope}|${v.name}|${v.addr}`;
function flatVars(s: Snapshot): Map<string, VarView> {
  const m = new Map<string, VarView>();
  s.globals.filter(v => v.kind !== 'literal').forEach(v => m.set(varKey(v, 'g'), v));  // string literals are not variables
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
    revealIn(codeRef.current, codeRef.current?.querySelector('.ln.cur'));
  }, [idx, mode]);

  const onKey = (e: React.KeyboardEvent) => {
    if (mode !== 'run' || (e.target as HTMLElement).tagName === 'INPUT') return;
    const map: Record<string, () => void> = { F10: stepOver, F11: e.shiftKey ? stepOut : stepInto, F5: cont, ArrowRight: stepInto, ArrowLeft: () => go(idx - 1) };
    const f = map[e.key]; if (f) { e.preventDefault(); f(); }
  };

  const save = (src: string) => { if (storageKey) update(p => { p.code[storageKey] = src; }); };
  const resetCode = () => { setCode(initialCode); if (storageKey) update(p => { delete p.code[storageKey]; }); compile(initialCode); };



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

  const advanced = prog.settings.advancedPanels;
  const running = mode === 'run' && !ce && snaps.length > 0;
  // tabs: essentials always; the full debugger set in Advanced mode; real-mode tabs whenever running for real
  const tabList: [Tab, string][] = [
    ['explain', 'What happened'], ['vars', 'Variables'], ['memory', 'Memory'], ['stack', 'Call stack'],
    ...(advanced ? [['changes', 'Changes'] as [Tab, string]] : []),
    ['warnings', 'Warnings'],
    ...((execMode === 'real' || advanced) ? [['cpu', 'Registers / Asm'] as [Tab, string]] : []),
    ...(execMode === 'real' ? [['syscalls', 'System calls'] as [Tab, string], ['build', 'Build & run'] as [Tab, string]] : []),
    ...(advanced ? [['stats', 'Statistics'] as [Tab, string]] : []),
  ];
  useEffect(() => { if (!tabList.some(([t]) => t === tab)) setTab('explain'); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [advanced, execMode]);

  const stats = useMemo(() => {
    if (!snaps.length) return null;
    const funcs = new Map<string, number>();
    snaps.forEach((s, j) => { if (j > 0 && s.depth > snaps[j - 1].depth) funcs.set(s.func, (funcs.get(s.func) ?? 0) + 1); });
    return {
      steps: last, maxDepth: Math.max(...snaps.map(s => s.depth)), calls: [...funcs.values()].reduce((x, y) => x + y, 0),
      funcs, lines: new Set(snaps.map(s => s.line).filter(Boolean)).size, out: snaps[last].output.length, warns: warnCount,
    };
  }, [snaps, last, warnCount]);

  // the bytes of each changed object in this step, for the live flow strip
  const changedObjs = useMemo(() => {
    if (!cur) return [];
    const all = [...cur.frames.flatMap(f => f.vars), ...cur.globals];
    return all.filter(v => changedSet.has(v.addr)).slice(0, 3);
  }, [cur, changedSet]);
  const newOutput = cur && prev ? cur.output.slice(prev.output.length) : '';
  // simulation snapshots are taken AFTER a line runs; gdb stops BEFORE the highlighted line
  const execLine = execMode === 'real' ? (cur?.kind === 'end' ? cur.line : prev?.line) : cur?.line;

  const dragSplit = (e: React.PointerEvent) => {
    const host = mainRef.current; if (!host) return;
    const rect = host.getBoundingClientRect();
    const el = e.currentTarget as HTMLElement; el.classList.add('drag');
    const move = (ev: PointerEvent) => setSplit(Math.min(80, Math.max(25, ((ev.clientX - rect.left) / rect.width) * 100)));
    const up = () => { el.classList.remove('drag'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
  };
  const splitKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { setSplit(x => Math.max(25, x - 3)); e.preventDefault(); e.stopPropagation(); }
    if (e.key === 'ArrowRight') { setSplit(x => Math.min(80, x + 3)); e.preventDefault(); e.stopPropagation(); }
  };

  const inComment = { v: false };
  return (
    <div className={`stepper ${fs ? 'fs' : ''}`} tabIndex={0} onKeyDown={onKey} aria-label="C program workspace">
      <div className="st-bar" role="toolbar" aria-label="Workspace controls">
        <div className="tb-group">
          {mode === 'edit'
            ? <button className={`primary ${loading ? 'loading' : ''}`} onClick={() => { save(code); compile(code); }} title="Compile and run (Ctrl+Enter)"><Icon name="play" size={14} fill />Run</button>
            : <button onClick={() => { setMode('edit'); setPlaying(false); }} title="Edit the source code"><Icon name="edit" size={14} /><span className="lbl">Edit</span></button>}
          {execMode === 'real' && mode === 'run' && <button className={`ghost ${loading ? '' : ''}`} onClick={() => compile(code)} disabled={loading} title="Compile and run again in a fresh sandbox"><Icon name="restart" size={14} /><span className="lbl">Re-run</span></button>}
        </div>
        {running && <>
          <span className="sep" />
          <div className="tb-group" role="group" aria-label="Step controls">
            <button className="icon-btn" onClick={() => go(0)} disabled={idx === 0} title="Restart: go to the first step" aria-label="Restart"><Icon name="restart" /></button>
            <button className="icon-btn" onClick={() => go(idx - 1)} disabled={idx === 0} title="Previous step (←)" aria-label="Previous step"><Icon name="stepBack" /></button>
            <button className="primary" onClick={stepInto} disabled={idx >= last} title={advanced ? 'Step into: next step, entering function calls (F11 or →)' : 'Next step (→)'}>
              {advanced ? <><Icon name="stepInto" size={15} /><span className="lbl">Step into</span></> : <><span className="lbl">Next</span><Icon name="stepFwd" size={15} /></>}
            </button>
            {advanced && <>
              <button className="icon-btn" onClick={stepOver} disabled={idx >= last} title="Step over: run calls without stopping inside them (F10)" aria-label="Step over"><Icon name="stepOver" /></button>
              <button className="icon-btn" onClick={stepOut} disabled={idx >= last || !cur || cur.depth <= 1} title="Step out: finish the current function (Shift+F11)" aria-label="Step out"><Icon name="stepOut" /></button>
            </>}
            <button className="icon-btn" onClick={() => setPlaying(p => !p)} disabled={idx >= last} title={playing ? 'Pause' : 'Play: run step after step automatically'} aria-label={playing ? 'Pause' : 'Play'} aria-pressed={playing}>
              <Icon name={playing ? 'pause' : 'play'} />
            </button>
          </div>
          {advanced && <>
            <span className="sep" />
            <div className="tb-group" role="group" aria-label="Breakpoint navigation">
              <button className="icon-btn" onClick={reverseCont} disabled={idx === 0} title="Back to the previous breakpoint" aria-label="Reverse continue"><Icon name="back" /></button>
              <button onClick={cont} disabled={idx >= last} title="Continue to the next breakpoint or watchpoint (F5)"><Icon name="cont" size={14} /><span className="lbl">Continue</span></button>
            </div>
          </>}
        </>}
        <span className="spacer" />
        <div className="tb-group">
          <div className="seg" role="group" aria-label="Execution mode">
            <button className={execMode === 'sim' ? 'on' : ''} aria-pressed={execMode === 'sim'} disabled={realOnly}
              title={realOnly ? 'This program uses C features the simulator does not support' : 'Educational interpreter: full explanations, illustrative addresses'}
              onClick={() => { setExecMode('sim'); compile(code, 'sim'); }}>Simulated</button>
            <button className={execMode === 'real' ? 'on' : ''} aria-pressed={execMode === 'real'} disabled={available === false}
              title={available === false ? 'The sandbox is not available on this server' : 'gcc + gdb in an isolated container: real addresses, registers and system calls'}
              onClick={() => { setExecMode('real'); compile(code, 'real'); }}>Real gcc</button>
          </div>
          <button className="ghost icon-btn" onClick={resetCode} title="Reset: restore the lesson's original code" aria-label="Reset code"><Icon name="repeat" /></button>
          <button className="ghost icon-btn" onClick={() => setFs(f => !f)} title={fs ? 'Exit full screen' : 'Full screen'} aria-label={fs ? 'Exit full screen' : 'Full screen'}><Icon name={fs ? 'shrink' : 'expand'} /></button>
        </div>
      </div>
      {(execMode === 'real' || (advanced && running)) && (
        <div className="st-sub">
          <span className={`tag ${execMode === 'sim' ? 'sim' : 'real'}`}>{execMode === 'sim' ? 'Simulation · illustrative addresses' : 'Real execution · gcc + gdb in a sandbox'}</span>
          {execMode === 'real' && <>
            <label>Standard<select className="small" value={std} onChange={e => setStd(e.target.value as typeof std)} aria-label="C standard">{['c99', 'c11', 'c17', 'c2x'].map(x => <option key={x}>{x}</option>)}</select></label>
            <label title="Build a second copy with AddressSanitizer and UndefinedBehaviorSanitizer; reports appear in Build & run"><input type="checkbox" checked={sanitize} onChange={e => setSanitize(e.target.checked)} />ASan + UBSan</label>
            <label>stdin<input className="small" style={{ width: 120 }} placeholder="input text" value={stdinText} onChange={e => setStdinText(e.target.value)} title="Text given to the program's standard input (scanf, getchar…)" /></label>
          </>}
          {advanced && running && <>
            <label>Speed<input type="range" min={100} max={1500} step={100} value={1600 - speed} onChange={e => setSpeed(1600 - +e.target.value)} style={{ width: 90 }} aria-label="Autoplay speed" /></label>
            <label title="Watchpoints: Continue and Play stop when one of these variables changes">Watch<input className="small" style={{ width: 130 }} placeholder="sum, i" value={watch} onChange={e => setWatch(e.target.value)} aria-label="Watch variables" /></label>
            {bps.size > 0 && <span className="faint">{bps.size} breakpoint{bps.size > 1 ? 's' : ''} · <button className="ghost small" onClick={() => setBps(new Set())}>clear</button></span>}
          </>}
        </div>
      )}
      {note && <div className="st-note"><Icon name="info" size={14} /><span>{note}</span></div>}

      <div className="st-main" ref={mainRef} style={{ gridTemplateColumns: `${split}% 6px minmax(0, 1fr)` }}>
        {mode === 'edit' ? (
          <div className="editor-wrap">
            <div className="nums" aria-hidden>{lines.map((_, i) => i + 1).join('\n')}</div>
            <textarea value={code} spellCheck={false} aria-label="C source code" rows={Math.max(16, lines.length + 1)}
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
                  <div key={i} className={`ln ${isCur ? 'cur' : ''} ${isNext ? 'next' : ''} ${isErr ? 'errl' : ''}`} aria-current={isCur ? 'step' : undefined}>
                    <span className="gutter" onClick={() => setBps(b => { const c = new Set(b); c.has(n) ? c.delete(n) : c.add(n); return c; })}
                      title={bps.has(n) ? 'Remove breakpoint' : 'Set a breakpoint on this line'}>
                      <span className={`bp ${bps.has(n) ? 'set' : ''}`} />{n}
                    </span>
                    <span className="marker" aria-hidden>{isCur ? '➜' : isNext ? '·' : ''}</span>
                    <span className="src">{highlightLine(l, inComment)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div className="splitter" onPointerDown={dragSplit} onKeyDown={splitKey} role="separator" aria-orientation="vertical" aria-label="Resize panels" aria-valuenow={Math.round(split)} aria-valuemin={25} aria-valuemax={80} tabIndex={0} />
        <div className="insp">
          <div className="tabs" role="tablist" aria-label="Inspector">
            {tabList.map(([t, label]) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
                {label}{t === 'warnings' && warnCount > 0 && <span className="badge" aria-label={`${warnCount} warnings`}>{warnCount}</span>}
              </button>
            ))}
          </div>
          <div className="tab-body" role="tabpanel">
            {loading && <div className="callout info" role="status"><Icon name="clock" /><div>Compiling with gcc and tracing with gdb in a fresh sandbox container… (usually 3–10 s)</div></div>}
            {runError && <div className="callout err" role="alert"><Icon name="warn" /><div>{runError}</div></div>}
            {!result && !loading && !runError && (
              <div className="empty"><p>Press <b>Run</b> to {execMode === 'real' ? 'compile this program with gcc and trace it with gdb' : 'execute this program'} step by step.</p>
                <p className="small faint">Each step shows the line, the variables that changed, their bytes in memory, and the output it produced.</p></div>
            )}
            {result && !result.compileError && snaps.length === 0 && real && (
              <div className="callout"><Icon name="info" /><div>No step-by-step trace was recorded{real.result.trace?.stopReason ? ` (${real.result.trace.stopReason})` : ''}. The plain run’s output and exit status are in the Build &amp; run tab.</div></div>
            )}
            {ce && (
              <div className="callout err" role="alert"><Icon name="warn" /><div><b>Compile error, line {ce.line}:</b> <span style={{ whiteSpace: 'pre-wrap', fontFamily: execMode === 'real' ? 'var(--mono)' : undefined, fontSize: execMode === 'real' ? 12.5 : undefined }}>{ce.message}</span>
                <div className="small muted" style={{ marginTop: 4 }}>Press Edit, fix it, and run again.</div></div></div>
            )}
            {!ce && cur && tab === 'explain' && (
              <div className="explain" key={idx}>
                <div className="flow" aria-label="What this step did">
                  <div><h5><Icon name="code" size={12} />Line executed</h5>
                    <div className="src-line">{execLine ? <><span className="faint">{execLine}│</span> {lines[execLine - 1]?.trim()}</> : <span className="none">{execMode === 'real' && idx === 0 ? 'nothing yet — stopped at main' : 'program start-up'}</span>}</div></div>
                  <div><h5><Icon name="layers" size={12} />Values</h5>
                    {diffs.length ? diffs.slice(0, 4).map((d, i) => (
                      <div key={i} className="chg-item pulse"><span className="nm">{d.name}</span>{' '}
                        {d.before === '(did not exist)' ? <span className="tag data" style={{ fontSize: 10, padding: '0 5px' }}>new</span> : <span className="before">{clip(d.before, 16)}</span>}
                        {' → '}<span className="after">{clip(d.after, 22)}</span></div>
                    )) : <span className="none">nothing changed</span>}
                    {diffs.length > 4 && <div className="tiny faint">+{diffs.length - 4} more (Variables)</div>}
                  </div>
                  <div><h5><Icon name="memory" size={12} />Memory</h5>
                    {changedObjs.length ? changedObjs.map(v => (
                      <div key={v.addr} className="mem-bytes pulse"><span>0x{v.addr.toString(16)}</span> {v.bytes.slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(' ')}{v.bytes.length > 8 ? ' …' : ''}</div>
                    )) : <span className="none">no bytes written</span>}
                  </div>
                  <div><h5><Icon name="terminal" size={12} />Output</h5>
                    {newOutput ? <div className="out pulse">{JSON.stringify(newOutput).slice(1, -1)}</div> : <span className="none">none</span>}
                  </div>
                </div>
                {stopReason && <div className="callout info small" role="status"><Icon name="flag" /><div>{stopReason}</div></div>}
                <p>{cur.explanation}</p>
                {cur.error && <div className="callout err" role="alert"><Icon name="warn" /><div><b>Runtime error:</b> {cur.error}</div></div>}
                {cur.warnings.map((w, i) => <div key={i} className="callout"><Icon name="warn" /><div>{w}</div></div>)}
                {cur.kind === 'end' && result && <div className="callout ok"><Icon name="check" /><div>Process exit status: {result.exitCode}</div></div>}
                <dl className="kv" style={{ marginTop: 12 }}>
                  <dt>Step</dt><dd>{idx} of {last}</dd>
                  {execMode === 'real' && cur.kind !== 'end' && <><dt>Stopped before</dt><dd>line {cur.line}: {lines[cur.line - 1]?.trim()}</dd></>}
                  <dt>Function</dt><dd>{cur.func}(){cur.frames.at(-1)?.args ? ` with ${cur.frames.at(-1)!.args}` : ''}</dd>
                  <dt>Called by</dt><dd>{cur.caller ? `${cur.caller}() at line ${cur.frames.at(-1)?.callLine}` : cur.func === 'main' ? 'C runtime (__libc_start_main)' : '—'}</dd>
                  <dt>Next stop</dt><dd>{nextSnap ? (nextSnap.line ? `line ${nextSnap.line}: ${lines[nextSnap.line - 1]?.trim()}` : '') : '(end)'}</dd>
                </dl>
              </div>
            )}
            {!ce && cur && tab === 'vars' && <VarsPanel snap={cur} changed={changedSet} />}
            {!ce && cur && tab === 'memory' && <MemoryView snap={cur} changed={changedSet} real={execMode === 'real'} />}
            {!ce && cur && tab === 'stack' && (
              <div>
                <p className="small muted">Top of the stack first. Each active call has its own frame; it is created when the function is called and removed when it returns.</p>
                {cur.frames.length === 0 && <p className="empty">No frames: the program has not entered main yet, or it has finished.</p>}
                {[...cur.frames].reverse().map((f, i) => (
                  <div key={f.id} className={`frame ${i === 0 ? 'top enter' : ''}`}>
                    <div className="fh"><b>#{i} {f.func}({f.args})</b><span className="muted">{f.callLine ? `called from line ${f.callLine}` : 'called by the C runtime'}</span></div>
                    <div className="small" style={{ padding: '6px 12px' }}>{f.vars.length} local object(s) · frame near {f.vars[0] ? '0x' + Math.max(...f.vars.map(v => v.addr)).toString(16) : '—'}</div>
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
              ) : <p className="empty">No variable changed in this step.{cur.output !== prev?.output ? ' (Output was produced — see the terminal.)' : ''}</p>
            )}
            {!ce && tab === 'warnings' && (
              warnCount ? <ul className="warnlist tight">{result!.allWarnings.map((w, i) => <li key={i}><a href="#" onClick={e => { e.preventDefault(); go(w.step); setTab('explain'); }}>step {w.step}, line {w.line}</a>: {w.message}</li>)}</ul>
                : <p className="empty">{result ? 'No warnings for the whole run.' : 'Run the program to see warnings.'}</p>
            )}
            {tab === 'stats' && stats && (
              <div>
                <div className="stats">
                  <div><b>{stats.steps}</b><span>recorded steps</span></div>
                  <div><b>{stats.lines}</b><span>distinct lines run</span></div>
                  <div><b>{stats.calls}</b><span>function calls</span></div>
                  <div><b>{stats.maxDepth}</b><span>max stack depth</span></div>
                  <div><b>{stats.out}</b><span>output bytes</span></div>
                  <div><b>{stats.warns}</b><span>warnings</span></div>
                </div>
                {stats.funcs.size > 0 && <p className="small muted" style={{ marginTop: 12 }}>Calls per function: {[...stats.funcs].map(([f, c]) => `${f}() ×${c}`).join(', ')}</p>}
                <p className="small faint">Counted from the recorded {execMode === 'real' ? 'gdb trace' : 'simulation'} snapshots.</p>
              </div>
            )}
            {tab === 'stats' && !stats && <p className="empty">Run the program to see statistics.</p>}
            {tab === 'cpu' && execMode === 'real' && real && cur && <RegistersAsm result={real.result} snap={cur} prev={prev} />}
            {tab === 'syscalls' && real && <Syscalls result={real.result} />}
            {tab === 'build' && real && <BuildInfo result={real.result} ms={real.ms} std={std} sanitize={sanitize} />}
            {(tab === 'syscalls' || tab === 'build' || (tab === 'cpu' && execMode === 'real')) && !real && !loading && <p className="empty">Run the program to see this.</p>}
            {tab === 'cpu' && execMode === 'sim' && (
              <div className="callout info"><Icon name="cpu" />
                <div><b>Not available in simulation mode.</b> This interpreter executes C statements directly, so there are no real CPU registers or
                assembly instructions to show, and the platform will not invent them. Switch to <b>Real gcc</b> in the toolbar to see real registers, disassembly and debugger addresses.</div>
              </div>
            )}
          </div>
        </div>
      </div>
      {running && (
        <div className="timeline">
          <span className="muted small">Timeline</span>
          <input type="range" min={0} max={last} value={idx} onChange={e => go(+e.target.value)} aria-label="Execution timeline" />
          <span className="mono small">{idx}/{last}</span>
          {advanced && cur && <span className="stat">depth {cur.depth}</span>}
        </div>
      )}
      <div className="term" aria-label="Terminal output" aria-live="polite">
        <span className="prompt">$ ./a.out{'\n'}</span>
        {ce ? <span className="err">prog.c:{ce.line}: error: {ce.message.split('\n')[0]}{'\n'}</span> : cur?.output}
        {cur?.error && <span className="err">{'\n'}{cur.error.split(':')[0]}{'\n'}</span>}
        {cur?.kind === 'end' && <span className="exit">{'\n'}[exit status {result?.exitCode}]</span>}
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
