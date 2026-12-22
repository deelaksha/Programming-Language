'use client';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { runC } from '@/lib/cinterp/interp';
import type { RunResult, Snapshot, VarView } from '@/lib/cinterp/types';
import { update, useProgress } from '@/lib/progress';
import { highlightLine } from './highlight';
import MemoryView from './MemoryView';
import CallStackView from './CallStackView';
import { AddressSpaceView, HeapView } from './AddressSpace';
import { explainGcc } from '@/lib/gcc-explain';
import { explainToken, tokenize, type Ctx as TokCtx } from '@/lib/c-tokens';
import { breakdown } from '@/lib/expr-steps';
import { buildScene } from '@/lib/viz/scene';
import VisualCanvas from '@/components/viz/VisualCanvas';
import Icon from '../ui/Icon';
import { revealIn } from '@/lib/scroll';
import { BuildInfo, RegistersAsm, Syscalls } from './RealPanels';
import { realToSnapshots } from '@/lib/real/adapt';
import type { ExecHealth, RealResponse, RealResult } from '@/lib/real/types';
import { execHealth, recheckExecHealth } from '@/lib/real/health-client';
import { hasRecording, loadRecording } from '@/lib/real/recorded';
import { setUi, useUi, WORKSPACE_DEFAULTS } from '@/lib/ui-prefs';
import { toast } from '@/lib/toast';
import { describeOp } from '@/lib/describe-op';

type Tab = 'visual' | 'explain' | 'vars' | 'memory' | 'space' | 'heap' | 'stack' | 'changes' | 'warnings' | 'cpu' | 'syscalls' | 'build' | 'stats';
export type ExecMode = 'sim' | 'real';

interface Props {
  initialCode: string; storageKey?: string; note?: string; startInRun?: boolean;
  exec?: ExecMode;          // default execution mode
  realOnly?: boolean;       // the program uses C the simulator does not support
  stdin?: string;
  /** starter programs offered in a picker (the playground) */
  examples?: Example[];
  /** lesson whose recorded real run (public/recorded) may be replayed when live execution is unavailable */
  recordingId?: string;
  /** size the workspace so the whole of it, terminal included, fits in the window (the playground) */
  fitViewport?: boolean;
  /** initialCode came from a link ("Open in the playground"): use it instead of the saved code, and save it */
  fromUrl?: boolean;
}
export interface Example {
  id: string; title: string; code: string; mode: ExecMode; stdin?: string; about: string;
  level?: 'beginner' | 'intermediate' | 'advanced';
  /** the exact standard output of a correct run (checked by tests/playground-examples.test.ts) */
  expect?: string;
  /** a change to try after running it */
  challenge?: string;
  /** the curriculum lesson that explains it */
  lesson?: string;
}


const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n) + '…' : t);
const varKey = (v: VarView, scope: string) => `${scope}|${v.name}|${v.addr}`;
function flatVars(s: Snapshot): Map<string, VarView> {
  const m = new Map<string, VarView>();
  s.globals.filter(v => v.kind !== 'literal').forEach(v => m.set(varKey(v, 'g'), v));  // string literals are not variables
  s.frames.forEach(f => f.vars.forEach(v => m.set(varKey(v, `${f.func}#${f.id}`), v)));
  return m;
}

export default function CStepper({ initialCode, storageKey, note, startInRun = true, exec = 'sim', realOnly = false, stdin: stdin0 = '', examples, recordingId, fitViewport, fromUrl }: Props) {
  const prog = useProgress();
  const saved = storageKey ? prog.code[storageKey] : undefined;
  const [code, setCode] = useState(initialCode);
  const [loadedSaved, setLoadedSaved] = useState(false);
  // real-mode programs are only sent to the sandbox when the student presses Run
  const [mode, setMode] = useState<'edit' | 'run'>(startInRun && !realOnly && exec === 'sim' ? 'run' : 'edit');
  const [resultRaw, setResult] = useState<RunResult | null>(null);
  // the exact source the shown result belongs to: after an edit, the old trace is stale and is not shown
  const [ranCode, setRanCode] = useState<string | null>(null);
  /** the stdin text the current Simulated result was computed with */
  const [ranStdin, setRanStdin] = useState('');
  const [idx, setIdx] = useState(0);
  const [bps, setBps] = useState<Set<number>>(new Set());
  const [watch, setWatch] = useState('');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(600);
  const [tab, setTab] = useState<Tab>('visual');
  const ui = useUi();
  const [split, setSplit] = useState(ui.split);
  const splitRef = useRef(split);
  splitRef.current = split;
  useEffect(() => { setSplit(ui.split); }, [ui.split]);
  const [fs, setFs] = useState(false);
  const [clearedAt, setClearedAt] = useState(0);     // terminal "clear": hide output written before this offset
  const [termMax, setTermMax] = useState(false);
  const [stopReason, setStopReason] = useState('');
  const [execMode, setExecMode] = useState<ExecMode>(realOnly ? 'real' : exec);
  const [realRaw, setReal] = useState<{ result: RealResult; ms: number } | null>(null);
  const stale = ranCode !== null && code !== ranCode;
  const result = stale ? null : resultRaw;
  const real = stale ? null : realRaw;
  const [loading, setLoading] = useState(false);
  const [runError, setRunError] = useState('');
  const [localHelp, setLocalHelp] = useState(false);   // show how to run this program with your own gcc and gdb
  const [std, setStd] = useState<'c99' | 'c11' | 'c17' | 'c2x'>('c17');
  const [sanitize, setSanitize] = useState(false);
  const [stdinText, setStdinText] = useState(stdin0);
  const [health, setHealth] = useState<ExecHealth | null>(null);
  const available = health ? health.available : null;
  const [canReplay, setCanReplay] = useState(false);
  // set when the shown trace is a recording rather than a live run
  const [recorded, setRecorded] = useState<{ at: string; tool: string } | null>(null);
  // an edit makes the last run's messages stale too
  useEffect(() => { if (stale) { setRunError(''); setLocalHelp(false); setRecorded(null); setPlaying(false); setStopReason(''); } }, [stale]);
  const abortRef = useRef<AbortController | null>(null);
  const curEx = examples?.find(x => x.code === code);
  const recId = curEx ? (curEx.mode === 'real' ? `pg-${curEx.id}` : undefined) : recordingId;
  useEffect(() => { execHealth().then(setHealth); }, []);
  useEffect(() => { setCanReplay(false); if (recId) hasRecording(recId).then(setCanReplay); }, [recId]);
  const mainRef = useRef<HTMLDivElement>(null);
  const codeRef = useRef<HTMLDivElement>(null);

  // restore a saved experiment once progress has loaded — unless the learner already typed or loaded an example
  useEffect(() => {
    if (fromUrl) { if (!loadedSaved) { setLoadedSaved(true); save(initialCode); if (execMode==='sim') compile(initialCode, 'sim'); } return; }
    if (!loadedSaved && saved !== undefined) { setCode(saved); setLoadedSaved(true); if (startInRun && execMode === 'sim') compile(saved); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);

  const compile = useCallback(async (src: string, how: ExecMode = execMode) => {
    setRanCode(src);
    setIdx(0); setPlaying(false); setStopReason(''); setRunError(''); setClearedAt(0);
    if (how === 'sim') {
      const r = runC(src, { stdin: stdinText }); setRanStdin(stdinText);
      setReal(null); setResult(r); setMode('run');
      if (r.compileError) setTab('explain');
      return;
    }
    setLoading(true); setMode('run'); setResult(null); setRecorded(null); setLocalHelp(false);
    const ex0 = examples?.find(x => x.code === src);
    const unchanged = ex0 ? stdinText === (ex0.stdin ?? '') : src === initialCode && stdinText === stdin0;
    // ask directly: right after an example is picked, the canReplay state may not have caught up yet
    const replayable = canReplay || (!available && !!recId && await hasRecording(recId));
    const replay = !available && replayable && unchanged;
    const ac = new AbortController(); abortRef.current = ac;
    try {
      let j: RealResponse;
      if (replay) {
        const rec = await loadRecording(recId!);
        j = { ok: true, result: rec.result, ms: 0 };
        setRecorded({ at: rec.recordedAt, tool: rec.result.versions.find(v => /^gcc/.test(v)) ?? 'gcc' });
      } else if (!available) {
        setReal(null);
        setRunError(`Real execution is unavailable: ${health?.reason ?? 'the execution service has not answered yet'}.`
          + (replayable && !unchanged ? ' A recorded run exists for the original program only: press Reset to restore it, then Run.' : '')
          + (!realOnly ? ' Switch to Simulated to run this program in the browser.' : ''));
        setLocalHelp(true);
        return;
      } else {
        const res = await fetch('/api/run', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: src, std, sanitize, stdin: stdinText }) });
        j = await res.json();
        if (!j.ok && j.unavailable) recheckExecHealth().then(setHealth);
      }
      if (!j.ok) { setRunError(j.error); setReal(null); return; }
      setReal({ result: j.result, ms: j.ms });
      if (!j.result.compile.ok) {
        const m = /prog\.c:(\d+):\d+: error: ([^\n]*)/.exec(j.result.compile.output);
        setResult({ ok: false, compileError: { line: m ? +m[1] : 0, message: j.result.compile.output }, snapshots: [], output: '', exitCode: null, allWarnings: [] });
        setTab('explain');
        return;
      }
      const snaps = realToSnapshots(j.result, src);
      const warns = [...j.result.compile.output.matchAll(/prog\.c:(\d+):\d+: warning: ([^\n]*)/g)].map(m => ({ step: 0, line: +m[1], message: `gcc: ${m[2]}` }));
      setResult({ ok: true, snapshots: snaps, output: j.result.trace?.stdout ?? '', exitCode: j.result.trace?.exitCode ?? j.result.run?.exitCode ?? null, allWarnings: warns });
    } catch (e) {
      if ((e as Error).name === 'AbortError') { setRunError('Run cancelled.'); setMode('edit'); }
      else setRunError(`Could not reach the execution service: ${(e as Error).message}`);
    } finally { setLoading(false); abortRef.current = null; }
  }, [execMode, std, sanitize, stdinText, available, canReplay, health, initialCode, stdin0, recId, realOnly, examples]);
  const cancelRun = () => abortRef.current?.abort();

  useEffect(() => { if (startInRun && saved === undefined && execMode === 'sim') compile(initialCode); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // Simulated mode compiles and runs in the background while the learner edits: a short pause after typing
  // updates the output and the diagram. Real gcc runs use the sandbox, so they still wait for Run.
  // A change to the stdin text re-runs it too, in edit or run mode.
  useEffect(() => {
    if (execMode !== 'sim') return;
    const codeChanged = mode === 'edit' && code !== ranCode;
    const stdinChanged = ranCode === code && stdinText !== ranStdin;
    if (!codeChanged && !stdinChanged) return;
    const t = setTimeout(() => {
      // show the edited program's complete result: the last step, with all its output
      const r = runC(code, { stdin: stdinText });
      setRanCode(code); setRanStdin(stdinText); setIdx(Math.max(0, r.snapshots.length - 1)); setPlaying(false); setStopReason(''); setClearedAt(0); setReal(null); setResult(r);
    }, 700);
    return () => clearTimeout(t);
  }, [code, mode, execMode, ranCode, stdinText, ranStdin]);

  /** the program reads standard input: offer the stdin box in Simulated mode too */
  const wantsStdin = /\b(scanf|getchar|fgets|gets|getc|fgetc|fscanf)\s*\(/.test(code);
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
  // "Run to end": once the run's trace arrives, jump to its last step
  const toEnd = useRef(false);
  useEffect(() => { if (toEnd.current && snaps.length > 1) { toEnd.current = false; setIdx(snaps.length - 1); } }, [snaps]);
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
    if (e.key === 'Escape' && fs && !document.fullscreenElement) { setFocus(false); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+' || e.key === '-')) { e.preventDefault(); setUi({ codeFont: Math.max(12, Math.min(20, ui.codeFont + (e.key === '-' ? -1 : 1))) }); return; }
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
  // the whole-process views: always in the playground, in lessons with Advanced panels or a Real run
  const memoryTabs = !!examples || advanced || execMode === 'real';
  const running = mode === 'run' && !ce && snaps.length > 0;
  // tabs: essentials always; the full debugger set in Advanced mode; real-mode tabs whenever running for real
  const tabList: [Tab, string][] = [
    ['visual', 'Visual'], ['explain', 'Details'], ['vars', 'Variables'], ['memory', 'Memory'],
    ...(memoryTabs ? [['space', 'Address space'] as [Tab, string], ['heap', 'Heap'] as [Tab, string]] : []),
    ['stack', 'Call stack'],
    ...(advanced ? [['changes', 'Changes'] as [Tab, string]] : []),
    ['warnings', 'Warnings'],
    ...((execMode === 'real' || advanced) ? [['cpu', 'Registers / Asm'] as [Tab, string]] : []),
    ...(execMode === 'real' ? [['syscalls', 'System calls'] as [Tab, string], ['build', 'Build & run'] as [Tab, string]] : []),
    ...(advanced ? [['stats', 'Statistics'] as [Tab, string]] : []),
  ];
  useEffect(() => { if (!tabList.some(([t]) => t === tab)) setTab('visual'); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [advanced, execMode, memoryTabs]);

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
    const up = () => { el.classList.remove('drag'); setUi({ split: Math.round(splitRef.current) }); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
  };
  const splitKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { setUi({ split: Math.max(25, split - 3) }); e.preventDefault(); e.stopPropagation(); }
    if (e.key === 'ArrowRight') { setUi({ split: Math.min(80, split + 3) }); e.preventDefault(); e.stopPropagation(); }
  };

  const rootRef = useRef<HTMLDivElement>(null);
  // fitViewport: give the code/inspector area whatever height is left after everything else in the workspace
  const [fitH, setFitH] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!fitViewport) return;
    const measure = () => {
      const root = rootRef.current, main = mainRef.current; if (!root || !main) return;
      if (window.innerWidth < 1024) { setFitH(null); return; }          // stacked layout: the page scrolls
      const top = root.getBoundingClientRect().top + window.scrollY;
      const chrome = root.offsetHeight - main.offsetHeight;             // toolbar, strips, terminal
      const below = window.innerHeight - top - chrome - 12;
      // short windows: fill the window under the sticky top bar instead (scrolling to the workspace shows all of it)
      const bar = (document.querySelector('.topbar') as HTMLElement | null)?.offsetHeight ?? 0;
      setFitH(Math.floor(below >= 280 ? below : Math.max(240, window.innerHeight - bar - chrome - 16)));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [fitViewport, ui.termHeight, ui.termCollapsed, curEx?.id, mode, loading, runError, stale]);
  const setFocus = (on: boolean) => {
    setFs(on);
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (on) requestAnimationFrame(() => rootRef.current?.focus());
  };
  const toggleBrowserFs = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else rootRef.current?.requestFullscreen().catch(() => {}); };
  // the page behind focus mode must not scroll
  useEffect(() => { if (!fs) return; const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; }; }, [fs]);
  const dragTerm = (e: React.PointerEvent) => {
    const y0 = e.clientY, h0 = ui.termHeight; const el = e.currentTarget as HTMLElement; el.classList.add('drag');
    const move = (ev: PointerEvent) => setUi({ termHeight: Math.max(80, Math.min(window.innerHeight * 0.7, h0 - (ev.clientY - y0))) });
    const up = () => { el.classList.remove('drag'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); e.preventDefault();
  };

  const execSrc = execLine ? lines[execLine - 1]?.trim() ?? '' : '';
  // token explanations: the chosen token, explained from its context and the current step's variables
  const [tok, setTok] = useState<{ line: number; i: number } | null>(null);
  useEffect(() => { setTok(null); }, [code]);
  const tokCtx: TokCtx = {
    typedefs: new Set([...code.matchAll(/typedef\s+[^;]*?\b(\w+)\s*;/g)].map(m => m[1])),
    lookup: name => {
      if (!cur) return undefined;
      const v = [...[...cur.frames].reverse().flatMap(f => f.vars), ...cur.globals].find(x => x.name === name);
      return v && { type: v.type, addr: v.addr, display: v.initialized ? v.display : 'not set yet', isPointer: v.isPointer, pointsToDesc: v.pointsToDesc, kind: v.kind, real: execMode === 'real' };
    },
  };
  // explanatory micro-steps for an integer assignment, shown only if they reproduce the value actually stored
  const micro = useMemo(() => {
    if (!cur || !prev || !execSrc) return null;
    const SIGNED = /^(int|long|short|long long|int16_t|int32_t|int64_t)$/;
    const scope = (sn: Snapshot) => [...sn.globals, ...(sn.frames.at(-1)?.vars ?? [])];
    const before = new Map<string, number>();
    for (const v of scope(prev)) if (SIGNED.test(v.type) && v.initialized && /^-?\d+$/.test(v.display)) before.set(v.name, Number(v.display));
    const b = breakdown(execSrc, before);
    if (!b) return null;
    const stored = scope(cur).find(v => v.name === b.target);
    return stored && SIGNED.test(stored.type) && Number(stored.display) === b.result ? b : null;
  }, [cur, prev, execSrc]);
  // Visual Execution: the scene of this step and of the next one (for predictions)
  const scene = useMemo(() => cur ? buildScene({ before: prev, after: cur, line: execLine, lines, real: execMode === 'real', next: snaps[idx + 1] }) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cur, prev, execLine, code, execMode]);
  const ptrScene = useMemo(() => cur ? buildScene({ before: prev, after: cur, line: execLine, lines, real: execMode === 'real', everyPointer: true }) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cur, prev, execLine, code, execMode]);
  // after the program ends its frames are gone: keep showing the last step that still had objects in memory
  const lastLive = useMemo(() => {
    if (cur?.kind !== 'end') return -1;
    for (let i = idx - 1; i > 0; i--) if (snaps[i].frames.length || snaps[i].globals.length) return i;
    return -1;
  }, [cur, idx, snaps]);
  const lastScene = useMemo(() => lastLive > 0 ? buildScene({ before: snaps[lastLive - 1], after: snaps[lastLive], line: snaps[lastLive].line, lines, real: execMode === 'real' }) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lastLive, snaps, code, execMode]);
  const traceLines = useMemo(() => code.split('\n'), [code]);
  const trace = useMemo(() => ({ snaps, idx, lines: traceLines }), [snaps, idx, traceLines]);
  const nextScene = useMemo(() => {
    const n = snaps[idx + 1]; if (!n || !cur) return null;
    return buildScene({ before: cur, after: n, line: execMode === 'real' ? (n.kind === 'end' ? n.line : cur.line) : n.line, lines, real: execMode === 'real', next: snaps[idx + 2] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snaps, idx, cur, code, execMode]);
  const tokInfo = tok ? (() => { const ts = tokenize(lines[tok.line - 1] ?? ''); return ts[tok.i] ? { t: ts[tok.i], ...explainToken(ts, tok.i, tokCtx) } : null; })() : null;
  /** a click in the code: find the token under the pointer from the character offset in that line */
  const pickAt = (n: number, e: React.MouseEvent<HTMLSpanElement>) => {
    const host = e.currentTarget;
    const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
    let node: Node | null = null, off = 0;
    if (d.caretPositionFromPoint) { const p = d.caretPositionFromPoint(e.clientX, e.clientY); if (p) { node = p.offsetNode; off = p.offset; } }
    else if (document.caretRangeFromPoint) { const rg = document.caretRangeFromPoint(e.clientX, e.clientY); if (rg) { node = rg.startContainer; off = rg.startOffset; } }
    if (!node || !host.contains(node)) return;
    const pre = document.createRange(); pre.setStart(host, 0); pre.setEnd(node, off);
    const col = pre.toString().length;
    const ts = tokenize(lines[n - 1] ?? '');
    const i = ts.findIndex(t => col >= t.start && col <= t.start + t.text.length);
    if (i >= 0) setTok({ line: n, i });
  };
  const opName = execSrc ? describeOp(execSrc) : null;
  // pointers the executed line dereferences (*p, p->x, p[i]) and the object each one reached
  const ptrLinks = useMemo(() => {
    if (!cur || !execSrc) return [];
    const all = [...cur.frames.flatMap(f => f.vars), ...cur.globals];
    const names = new Set<string>();
    const code = execSrc.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
    for (const m of code.matchAll(/(^|[^\w)\]\s]|\breturn)\s*\*\s*([A-Za-z_]\w*)|([A-Za-z_]\w*)\s*(->|\[)/g)) names.add(m[2] ?? m[3]);
    return [...names].map(n => all.find(v => v.name === n && v.isPointer && v.pointsTo)).filter((v): v is VarView => !!v).slice(0, 3).map(p => {
      const t = all.find(o => o !== p && p.pointsTo! >= o.addr && p.pointsTo! < o.addr + Math.max(1, o.size));
      return { p, t, written: !!t && changedSet.has(t.addr), before: t && prev ? [...prev.frames.flatMap(f => f.vars), ...prev.globals].find(o => o.addr === t.addr)?.display : undefined };
    });
  }, [cur, prev, execSrc, changedSet]);
  const fullOut = ce ? '' : cur?.output ?? '';
  const shownOut = fullOut.length >= clearedAt ? fullOut.slice(clearedAt) : fullOut;
  const termText = () => {
    const parts = ['$ ./a.out'];
    if (ce) parts.push(ce.message); else parts.push(shownOut);
    if (cur?.error) parts.push(cur.error);
    if (cur?.kind === 'end') parts.push(`[exit status ${result?.exitCode}]`);
    return parts.join('\n');
  };
  const copyTerm = async () => {
    try { await navigator.clipboard.writeText(termText()); toast('Output copied'); } catch { toast('Copy failed: clipboard not available', 'err'); }
  };
  const ceLines = !ce ? [] : execMode === 'real' ? ce.message.split('\n') : [`prog.c:${ce.line}: error: ${ce.message.split('\n')[0]}`];
  const showInsp = !ui.inspCollapsed;
  const inComment = { v: false };
  return (
    <div ref={rootRef} className={`stepper ${fs ? 'fs' : ''} ${termMax ? 'term-max' : ''}`} tabIndex={0} onKeyDown={onKey} aria-label="C program workspace"
      style={{ '--code-fs': `${ui.codeFont}px`, '--term-h': `${ui.termHeight}px` } as React.CSSProperties}>
      <div className="st-bar" role="toolbar" aria-label="Workspace controls">
        <div className="tb-group">
          {mode === 'edit'
            ? <>
              <button className={`primary ${loading ? 'loading' : ''}`} onClick={() => { save(code); compile(code); requestAnimationFrame(() => rootRef.current?.focus({ preventScroll: true })); }} data-tip="Compile, then stop before the first line: Next runs one step at a time (Ctrl+Enter)"><Icon name="play" size={14} fill />Step through</button>
              <button onClick={() => { save(code); toEnd.current = true; compile(code); requestAnimationFrame(() => rootRef.current?.focus({ preventScroll: true })); }} disabled={loading} data-tip="Compile and run the whole program, then show the final state and output"><Icon name="cont" size={14} /><span className="lbl">Run to end</span></button>
            </>
            : <button onClick={() => { setMode('edit'); setPlaying(false); }} data-tip="Edit the source code"><Icon name="edit" size={14} /><span className="lbl">Edit</span></button>}
          {loading && <button className="ghost" onClick={cancelRun} data-tip="Stop this run and remove its sandbox"><Icon name="pause" size={14} /><span className="lbl">Stop</span></button>}
          {examples && <select className="small ex-pick" aria-label="Load an example program" value="" disabled={loading}
            onChange={e => { const ex = examples.find(x => x.id === e.target.value); if (!ex) return;
              if (code !== initialCode && !examples.some(x => x.code === code) && !confirm('Replace the code in the editor with this example?')) return;
              const m = ex.mode;   // a Real example stays Real: Run then explains if the service is unavailable
              setCode(ex.code); setLoadedSaved(true); setStdinText(ex.stdin ?? ''); setExecMode(m); save(ex.code); setMode('edit'); setResult(null); setReal(null);
              setTab('visual'); toast(`Loaded “${ex.title}”: ${ex.about}`); }}>
            <option value="">Examples…</option>
            {(['beginner', 'intermediate', 'advanced'] as const).map(lv => {
              const xs = examples.filter(x => (x.level ?? 'intermediate') === lv);
              return xs.length ? <optgroup key={lv} label={lv[0].toUpperCase() + lv.slice(1)}>{xs.map(x => <option key={x.id} value={x.id}>
                {x.title} — {x.mode === 'real' ? (available ? 'real gcc + gdb' : 'real gcc + gdb: recorded run only') : 'simulated in the browser'}</option>)}</optgroup> : null;
            })}</select>}
          {execMode === 'real' && mode === 'run' && <button className={`ghost ${loading ? '' : ''}`} onClick={() => compile(code)} disabled={loading} data-tip="Compile and run again in a fresh sandbox"><Icon name="restart" size={14} /><span className="lbl">Re-run</span></button>}
        </div>
        {running && <>
          <span className="sep" />
          <div className="tb-group" role="group" aria-label="Step controls">
            <button className="icon-btn" onClick={() => go(0)} disabled={idx === 0} data-tip="Restart" aria-label="Restart"><Icon name="restart" /></button>
            <button className="icon-btn" onClick={() => go(idx - 1)} disabled={idx === 0} data-tip="Previous step (←)" aria-label="Previous step"><Icon name="stepBack" /></button>
            <button className="primary" onClick={stepInto} disabled={idx >= last} data-tip={advanced ? 'Step into (F11 or →)' : 'Next step (→)'}>
              {advanced ? <><Icon name="stepInto" size={15} /><span className="lbl">Step into</span></> : <><span className="lbl">Next</span><Icon name="stepFwd" size={15} /></>}
            </button>
            {advanced && <>
              <button className="icon-btn" onClick={stepOver} disabled={idx >= last} data-tip="Step over (F10)" aria-label="Step over"><Icon name="stepOver" /></button>
              <button className="icon-btn" onClick={stepOut} disabled={idx >= last || !cur || cur.depth <= 1} data-tip="Step out (Shift+F11)" aria-label="Step out"><Icon name="stepOut" /></button>
            </>}
            <button className="icon-btn" onClick={() => setPlaying(p => !p)} disabled={idx >= last} data-tip={playing ? 'Pause' : 'Play automatically'} aria-label={playing ? 'Pause' : 'Play'} aria-pressed={playing}>
              <Icon name={playing ? 'pause' : 'play'} />
            </button>
            <button onClick={() => { setPlaying(false); go(last); }} disabled={idx >= last} data-tip="Skip to the end: the final state and all the output"><span className="lbl">To the end</span><Icon name="cont" size={14} /></button>
          </div>
          {advanced && <>
            <span className="sep" />
            <div className="tb-group" role="group" aria-label="Breakpoint navigation">
              <button className="icon-btn" onClick={reverseCont} disabled={idx === 0} data-tip="Back to the previous breakpoint" aria-label="Reverse continue"><Icon name="back" /></button>
              <button onClick={cont} disabled={idx >= last} data-tip="Continue to a breakpoint or watchpoint (F5)"><Icon name="cont" size={14} /><span className="lbl">Continue</span></button>
            </div>
          </>}
        </>}
        <span className="spacer" />
        <div className="tb-group">
          <div className="seg" role="group" aria-label="Execution mode">
            <button className={execMode === 'sim' ? 'on' : ''} aria-pressed={execMode === 'sim'} disabled={realOnly}
              title={realOnly ? 'This program uses C features the simulator does not support' : 'Educational interpreter: full explanations, illustrative addresses'}
              onClick={() => { setExecMode('sim'); compile(code, 'sim'); }}>Simulated</button>
            <button className={execMode === 'real' ? 'on' : ''} aria-pressed={execMode === 'real'} disabled={available === false && !canReplay}
              title={available === false ? `Live execution unavailable: ${health?.reason}${canReplay ? '. A recorded real run of the original program can be replayed.' : ''}` : 'gcc + gdb in an isolated container: real addresses, registers and system calls'}
              onClick={() => { setExecMode('real'); compile(code, 'real'); }}>Real gcc</button>
          </div>
          <button className="ghost icon-btn" onClick={resetCode} data-tip="Restore the original code" data-tip-pos="left" aria-label="Reset code"><Icon name="repeat" /></button>
          <div className="seg sm font-seg" role="group" aria-label="Code font size">
            <button onClick={() => setUi({ codeFont: Math.max(12, ui.codeFont - 1) })} disabled={ui.codeFont <= 12} aria-label="Smaller code font" data-tip="Smaller code (Ctrl −)">A−</button>
            <button onClick={() => setUi({ codeFont: Math.min(20, ui.codeFont + 1) })} disabled={ui.codeFont >= 20} aria-label="Larger code font" data-tip="Larger code (Ctrl +)">A+</button>
          </div>
          <button className="ghost icon-btn" onClick={() => { setUi(WORKSPACE_DEFAULTS); setSplit(WORKSPACE_DEFAULTS.split!); setTermMax(false); toast('Workspace layout restored'); }} data-tip="Restore default layout" data-tip-pos="left" aria-label="Restore default layout"><Icon name="layers" /></button>
          {fs && typeof document !== 'undefined' && document.fullscreenEnabled && <button className="ghost icon-btn" onClick={toggleBrowserFs} data-tip="Browser full screen" data-tip-pos="left" aria-label="Browser full screen"><Icon name="expand" /></button>}
          <div className="seg ws-mode" role="group" aria-label="Workspace mode">
            <button className={!fs && !advanced ? 'on' : ''} aria-pressed={!fs && !advanced} onClick={() => { update(p => { p.settings.advancedPanels = false; }); if (fs) setFocus(false); }}
              data-tip="Learn: next/previous step with the visual explanation" data-tip-pos="left">Learn</button>
            <button className={!fs && advanced ? 'on' : ''} aria-pressed={!fs && advanced} onClick={() => { update(p => { p.settings.advancedPanels = true; }); if (fs) setFocus(false); }}
              data-tip="Debug: breakpoints, step over/out, watchpoints, variables, memory and the call stack" data-tip-pos="left">Debug</button>
            <button className={fs ? 'on' : ''} aria-pressed={fs} onClick={() => setFocus(!fs)} data-tip={fs ? 'Leave focus mode (Esc)' : 'Focus: a distraction-free, screen-filling workspace'} data-tip-pos="left"><Icon name={fs ? 'shrink' : 'expand'} size={13} />Focus</button>
          </div>
        </div>
      </div>
      {(execMode === 'real' || running || wantsStdin) && (
        <div className="st-sub">
          <ExecStatus mode={execMode} health={health} recorded={recorded} canReplay={canReplay} />
          {execMode === 'real' && <>
            <label>Standard<select className="small" value={std} onChange={e => setStd(e.target.value as typeof std)} aria-label="C standard">{['c99', 'c11', 'c17', 'c2x'].map(x => <option key={x}>{x}</option>)}</select></label>
            <label title="Build a second copy with AddressSanitizer and UndefinedBehaviorSanitizer; reports appear in Build & run"><input type="checkbox" checked={sanitize} onChange={e => setSanitize(e.target.checked)} />ASan + UBSan</label>
          </>}
          {(execMode === 'real' || wantsStdin) && <label>stdin<input className="small" style={{ width: 160 }} placeholder="input text (\n = newline)" value={stdinText.replace(/\n/g, '\\n')} onChange={e => setStdinText(e.target.value.replace(/\\n/g, '\n'))} title="Text given to the program's standard input (scanf, getchar…). Type \n for a newline." /></label>}
          {running && <label>Speed<input type="range" min={100} max={1500} step={100} value={1600 - speed} onChange={e => setSpeed(1600 - +e.target.value)} style={{ width: 90 }} aria-label="Autoplay speed" /></label>}
          {advanced && running && <>
            <label title="Watchpoints: Continue and Play stop when one of these variables changes">Watch<input className="small" style={{ width: 130 }} placeholder="sum, i" value={watch} onChange={e => setWatch(e.target.value)} aria-label="Watch variables" /></label>
            {bps.size > 0 && <span className="faint">{bps.size} breakpoint{bps.size > 1 ? 's' : ''} · <button className="ghost small" onClick={() => setBps(new Set())}>clear</button></span>}
          </>}
        </div>
      )}
      {note && <div className="st-note"><Icon name="info" size={14} /><span>{note}</span></div>}

      {curEx && (curEx.challenge || curEx.lesson) && (
        <div className="ex-strip small">
          <b>{curEx.title}</b><span className="muted">{curEx.about}.</span>
          {curEx.expect && <span>Expected output: <code>{curEx.expect.trim()}</code></span>}
          {curEx.challenge && <span><b>Try:</b> {curEx.challenge}</span>}
          {curEx.lesson && <a href={`/learn/${curEx.lesson}`}>Lesson</a>}
        </div>
      )}
      <div className="st-main" ref={mainRef} style={{ gridTemplateColumns: showInsp ? `${split}% 6px minmax(0, 1fr)` : 'minmax(0, 1fr) 0 0', ...(fitH && !fs ? { height: fitH } : {}) }}>
        <div className="src-pane">
        <div className="st-file">
          <Icon name="file" size={14} /><span className="fname">prog.c</span>
          <span className="lang">C · {execMode === 'real' ? `gcc -std=${std}` : 'simulated'}</span>
          {mode === 'edit' && <span className="tiny faint">editing</span>}
          <span className="spacer" />
          <button className={`ghost icon-btn sm ${ui.wrap ? 'on' : ''}`} aria-pressed={ui.wrap} onClick={() => setUi({ wrap: !ui.wrap })} aria-label="Wrap long lines" data-tip="Wrap long lines"><Icon name="wrap" size={14} /></button>
          <button className="ghost icon-btn sm" onClick={() => setUi({ termCollapsed: !ui.termCollapsed })} aria-pressed={!ui.termCollapsed} aria-label={ui.termCollapsed ? 'Show terminal' : 'Hide terminal'} data-tip={ui.termCollapsed ? 'Show terminal' : 'Hide terminal'}>
            <Icon name={ui.termCollapsed ? 'panelBottomOpen' : 'panelBottomClose'} size={14} /></button>
          <button className="ghost icon-btn sm" onClick={() => setUi({ inspCollapsed: !ui.inspCollapsed })} aria-pressed={showInsp} aria-label={showInsp ? 'Hide inspector' : 'Show inspector'} data-tip={showInsp ? 'Hide inspector' : 'Show inspector'} data-tip-pos="left">
            <Icon name={showInsp ? 'panelRightClose' : 'panelRightOpen'} size={14} /></button>
        </div>
        {mode === 'edit' ? (
          <div className="editor-wrap">
            <div className="nums" aria-hidden>{lines.map((_, i) => i + 1).join('\n')}</div>
            <div className={`ed-stack ${ui.wrap ? 'wrap' : ''}`}>
            {/* syntax colors: the same text, highlighted, drawn under a transparent textarea */}
            <pre className="ed-hl" aria-hidden>{(() => { const ic = { v: false }; return lines.map((l, i) => <React.Fragment key={i}>{highlightLine(l, ic)}{'\n'}</React.Fragment>); })()}</pre>
            <textarea value={code} spellCheck={false} aria-label="C source code" rows={Math.max(16, lines.length + 1)} className={ui.wrap ? 'wrap' : ''}
              onChange={e => { setCode(e.target.value); setLoadedSaved(true); }}
              onKeyDown={e => {
                if (e.key === 'Tab') { e.preventDefault(); const t = e.currentTarget; const s = t.selectionStart; const v = code.slice(0, s) + '    ' + code.slice(t.selectionEnd); setCode(v); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 4; }); }
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { save(code); compile(code); }
              }} />
            </div>
          </div>
        ) : (
          <div className={`code ${ui.wrap ? 'wrap' : ''}`} ref={codeRef} aria-label="Source code with execution markers">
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
                    <span className="src tokens" onClick={e => pickAt(n, e)}>{highlightLine(l, inComment)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        </div>
        {showInsp && <><div className="splitter" onPointerDown={dragSplit} onKeyDown={splitKey} role="separator" aria-orientation="vertical" aria-label="Resize panels" aria-valuenow={Math.round(split)} aria-valuemin={25} aria-valuemax={80} tabIndex={0} />
        <div className="insp">
          <InspectorTabs list={tabList} tab={tab} setTab={setTab} warnCount={warnCount} />
          <div className={`tab-body ${tab === 'visual' ? 'vis' : ''}`} role="tabpanel">
            {loading && <div className="callout info" role="status"><Icon name="clock" /><div>{available ? 'Compiling with gcc and tracing with gdb in a fresh sandbox container… (usually 3–10 s)' : 'Loading the recorded run…'}</div></div>}
            {recorded && !loading && <div className="callout rec small" role="note"><Icon name="info" /><div><b>Recorded execution.</b> This is a genuine gcc + gdb trace of this lesson’s program, captured in the sandbox on {recorded.at} ({recorded.tool}). It is being replayed, not run now: live execution is unavailable{health?.reason ? ` (${health.reason})` : ''}. Addresses are from that run; edited code cannot be replayed.</div></div>}
            {runError && <div className="callout err" role="alert"><Icon name="warn" /><div>{runError}</div></div>}
            {localHelp && runError && <LocalRunHelp std={std} code={code} />}
            {!result && !loading && !runError && (
              <div className="empty"><p>Press <b>Step through</b> to {execMode === 'real' ? 'compile this program with gcc, trace it with gdb' : 'run this program'} and stop before the first line, or <b>Run to end</b> to see the final output at once.</p>
                <p className="small faint">Each step shows the line, the variables that changed, their bytes in memory, and the output it produced.</p></div>
            )}
            {result && !result.compileError && snaps.length === 0 && real && (
              <div className="callout"><Icon name="info" /><div>No step-by-step trace was recorded{real.result.trace?.stopReason ? ` (${real.result.trace.stopReason})` : ''}. The plain run’s output and exit status are in the Build &amp; run tab.</div></div>
            )}
            {ce && (
              <div className="callout err" role="alert"><Icon name="warn" /><div><b>Compile error, line {ce.line}:</b> <span style={{ whiteSpace: 'pre-wrap', fontFamily: execMode === 'real' ? 'var(--mono)' : undefined, fontSize: execMode === 'real' ? 12.5 : undefined }}>{ce.message}</span>
                {execMode === 'real' && explainGcc(ce.message) && <div className="ce-explain"><b>What this means:</b> {explainGcc(ce.message)!.split('`').map((t, i) => (i % 2 ? <code key={i}>{t}</code> : t))}</div>}
                <div className="small muted" style={{ marginTop: 4 }}>Press Edit, fix it, and run again.</div></div></div>
            )}
            {!ce && cur && tab === 'visual' && (
              lastScene ? <>
                <div className="callout ok end-note" role="status"><Icon name="check" /><div><b>The program has finished</b>{typeof result?.exitCode === 'number' ? ` with exit status ${result.exitCode}` : ''}. Its stack frames are gone; below is the last state of memory, at line {snaps[lastLive].line}. Press <kbd>←</kbd> to step back through the run.</div></div>
                <VisualCanvas scene={lastScene} beginner={!advanced} stepKey={`${ranCode?.length ?? 0}-${idx}-last`} frameNames={snaps[lastLive].frames.length > 1}
                  trace={{ snaps, idx: lastLive, lines: traceLines }} />
              </> :
              <VisualCanvas scene={scene} pointers={ptrScene} next={nextScene} beginner={!advanced} stepKey={`${ranCode?.length ?? 0}-${idx}`}
                onNext={idx < last ? stepInto : undefined} frameNames={cur.frames.length > 1} trace={trace} />
            )}
            {!ce && cur && tab === 'explain' && (
              <div className="explain" key={idx}>
                {execLine && (
                  <div className="tok-row" role="group" aria-label={`Tokens of line ${execLine}: choose one to explain it`}>
                    <span className="live-k">Tokens</span>
                    {tokenize(lines[execLine - 1] ?? '').map((t, i) => t.kind === 'cmt' ? null : (
                      <button key={i} className={`tok-chip k-${t.kind} ${tok?.line === execLine && tok.i === i ? 'on' : ''}`} onClick={() => setTok({ line: execLine, i })}
                        aria-pressed={tok?.line === execLine && tok.i === i}>{t.text.length > 24 ? t.text.slice(0, 22) + '…' : t.text}</button>))}
                  </div>
                )}
                {tokInfo && (
                  <div className="tok-explain" role="status">
                    <code>{tokInfo.t.text.length > 40 ? tokInfo.t.text.slice(0, 38) + '…' : tokInfo.t.text}</code> <b>{tokInfo.title}</b> <span className="faint">line {tok!.line}</span>
                    <p>{tokInfo.text.split('`').map((x, i) => (i % 2 ? <code key={i}>{x}</code> : x))}</p>
                    <button className="ghost small" onClick={() => setTok(null)}>Close</button>
                  </div>
                )}
                <div className="live" aria-label="What this step did">
                  <div className="live-row">
                    <span className="live-k">Line</span>
                    <div className="live-v">{execLine ? <code className="src-line"><span className="faint">{execLine}│</span> {execSrc}</code>
                      : <span className="none">{execMode === 'real' && idx === 0 ? 'nothing yet — stopped at the start of main' : 'program start-up'}</span>}</div>
                  </div>
                  {opName && <div className="live-row"><span className="live-k">Operation</span><div className="live-v"><b>{opName}</b></div></div>}
                  {micro && <div className="live-row"><span className="live-k">Micro-steps</span><div className="live-v">
                    <ol className="micro">{micro.steps.map((st, i) => <li key={i}>{st.text}{st.value !== undefined && !st.text.startsWith('Store') ? <> → <b>{st.value}</b></> : null}</li>)}</ol>
                    {micro.notes.map(n => <div key={n} className="tiny warn-text">{n}</div>)}
                    <div className="tiny faint">Explanatory steps showing how the value is formed, not the machine instructions gcc generates{execMode === 'real' ? ' (see Registers / Asm for those)' : ''}.</div>
                  </div></div>}
                  {ptrLinks.length > 0 && <div className="live-row"><span className="live-k">Through pointer</span><div className="live-v">
                    {ptrLinks.map(({ p, t, written, before }) => (
                      <div key={p.name} className={`ptr-link ${written ? 'pulse' : ''}`}>
                        <code>{p.name}</code> holds <code>0x{p.pointsTo!.toString(16)}</code> <span aria-hidden>→</span>{' '}
                        {t ? <><b>{p.pointsTo === t.addr ? t.name : `${t.name} + ${p.pointsTo! - t.addr} bytes`}</b> <span className="faint">({t.type}, {t.size} bytes at 0x{t.addr.toString(16)})</span>
                          {written ? <> · written through the pointer: {before ?? '?'} → <b>{t.display}</b></> : <> · read: {t.display}</>}</>
                          : <span className="faint">{p.pointsToDesc ?? 'memory not shown'}</span>}
                      </div>))}
                  </div></div>}
                  <div className="live-row">
                    <span className="live-k">Values</span>
                    <div className="live-v">
                      {diffs.length ? (
                        <table className="live-vals"><thead><tr><th>variable</th><th>previous</th><th>new</th></tr></thead><tbody>
                          {diffs.slice(0, 4).map((d, i) => (
                            <tr key={i} className="pulse"><td className="nm">{d.name}</td>
                              <td className="before">{d.before === '(did not exist)' ? <span className="tag data">new</span> : clip(d.before, 18)}</td>
                              <td className="after">{clip(d.after, 24)}{(() => { const v = [...cur.frames.flatMap(f => f.vars), ...cur.globals].find(x => x.name === d.name && x.isPointer && x.pointsTo); return v?.pointsToDesc ? <span className="faint"> → {clip(v.pointsToDesc, 22)}</span> : null; })()}</td></tr>
                          ))}
                        </tbody></table>
                      ) : <span className="none">no variable changed</span>}
                      {diffs.length > 4 && <div className="tiny faint">+{diffs.length - 4} more in Variables</div>}
                    </div>
                  </div>
                  <div className="live-row">
                    <span className="live-k">Memory</span>
                    <div className="live-v">
                      {changedObjs.length ? changedObjs.map(v => (
                        <div key={v.addr} className="mem-bytes pulse"><span className="addr">0x{v.addr.toString(16)}</span> <span className="nm">{v.name}</span> {v.bytes.slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(' ')}{v.bytes.length > 8 ? ' …' : ''}</div>
                      )) : <span className="none">no bytes written</span>}
                      {changedObjs.length > 0 && <div className="tiny faint">{execMode === 'real' ? 'Real addresses and bytes read by gdb.' : 'Simulated memory: addresses are illustrative.'}</div>}
                    </div>
                  </div>
                  {newOutput && <div className="live-row"><span className="live-k">Output</span><div className="live-v"><code className="out pulse">{JSON.stringify(newOutput).slice(1, -1)}</code></div></div>}
                  <div className="live-row why"><span className="live-k">Why</span><div className="live-v">{cur.explanation}</div></div>
                  <div className="live-row"><span className="live-k">Next</span><div className="live-v">{nextSnap ? (nextSnap.line ? <code className="src-line"><span className="faint">{nextSnap.line}│</span> {lines[nextSnap.line - 1]?.trim()}</code> : '—') : <span className="none">end of the program</span>}</div></div>
                </div>
                <details className="all-vars" open={!advanced}>
                  <summary className="small">All variables at this step</summary>
                  <VarsPanel snap={cur} changed={changedSet} />
                </details>
                {stopReason && <div className="callout info small" role="status"><Icon name="flag" /><div>{stopReason}</div></div>}
                {cur.error && <div className="callout err" role="alert"><Icon name="warn" /><div><b>Runtime error:</b> {cur.error}</div></div>}
                {cur.warnings.map((w, i) => <div key={i} className="callout"><Icon name="warn" /><div>{w}</div></div>)}
                {cur.kind === 'end' && result && <div className="callout ok"><Icon name="check" /><div>Process exit status: {result.exitCode}</div></div>}
                <dl className="kv">
                  <dt>Step</dt><dd>{idx} of {last}</dd>
                  {execMode === 'real' && cur.kind !== 'end' && <><dt>Stopped before</dt><dd>line {cur.line}: {lines[cur.line - 1]?.trim()}</dd></>}
                  <dt>Function</dt><dd>{cur.func}(){cur.frames.at(-1)?.args ? ` with ${cur.frames.at(-1)!.args}` : ''}</dd>
                  <dt>Called by</dt><dd>{cur.caller ? `${cur.caller}() at line ${cur.frames.at(-1)?.callLine}` : cur.func === 'main' ? 'C runtime (__libc_start_main)' : '—'}</dd>
                </dl>
              </div>
            )}
            {!ce && cur && tab === 'vars' && <VarsPanel snap={cur} changed={changedSet} />}
            {!ce && cur && tab === 'memory' && <MemoryView snap={cur} prev={prev} changed={changedSet} real={execMode === 'real'} />}
            {!ce && cur && tab === 'space' && <AddressSpaceView snap={cur} prev={prev} real={execMode === 'real'} />}
            {!ce && cur && tab === 'heap' && <HeapView snap={cur} real={execMode === 'real'} />}
            {!ce && cur && tab === 'stack' && (cur.frames.length
              ? <CallStackView snap={cur} prev={prev} real={execMode === 'real'} />
              : <p className="empty">No frames: the program has not entered main yet, or it has finished.</p>)}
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
        </div></>}
      </div>
      {!ui.termCollapsed && <div className="hsplitter" role="separator" aria-orientation="horizontal" aria-label="Resize terminal" tabIndex={0}
        aria-valuenow={ui.termHeight} aria-valuemin={80} aria-valuemax={800} onPointerDown={dragTerm}
        onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { setUi({ termHeight: Math.max(80, Math.min(800, ui.termHeight + (e.key === 'ArrowUp' ? 24 : -24))) }); e.preventDefault(); e.stopPropagation(); } }} />}
      {running && (
        <div className="timeline">
          <span className="muted small">Timeline</span>
          <input type="range" min={0} max={last} value={idx} onChange={e => go(+e.target.value)} aria-label="Execution timeline" />
          <span className="mono small">{idx}/{last}</span>
          {advanced && cur && <span className="stat">depth {cur.depth}</span>}
        </div>
      )}
      <div className={`term-wrap ${ui.termCollapsed ? 'collapsed' : ''}`}>
        <div className="term-head">
          <button className="ghost small term-toggle" onClick={() => setUi({ termCollapsed: !ui.termCollapsed })} aria-expanded={!ui.termCollapsed} aria-controls="term-body">
            <Icon name="chevronRight" size={13} className="chev" /><Icon name="terminal" size={13} />Terminal</button>
          {!ui.termCollapsed && <span className="term-legend" aria-hidden><i className="t-out">stdout</i><i className="t-err">stderr</i><i className="t-info">info</i></span>}
          <span className="spacer" />
          {!ui.termCollapsed && <>
            <button className="ghost icon-btn sm" onClick={copyTerm} aria-label="Copy output" data-tip="Copy output"><Icon name="copy" size={14} /></button>
            <button className="ghost icon-btn sm" onClick={() => setClearedAt(fullOut.length)} disabled={!shownOut} aria-label="Clear terminal" data-tip="Clear"><Icon name="eraser" size={14} /></button>
            <button className="ghost icon-btn sm" onClick={() => setTermMax(t => !t)} aria-pressed={termMax} aria-label={termMax ? 'Shrink terminal' : 'Enlarge terminal'} data-tip={termMax ? 'Shrink' : 'Enlarge'} data-tip-pos="left">
              <Icon name={termMax ? 'shrink' : 'expand'} size={14} /></button>
          </>}
        </div>
        {!ui.termCollapsed && (
          <div className={`term ${!fitViewport && !ce && !shownOut && !cur?.error && cur?.kind !== 'end' && !termMax ? 'quiet' : ''}`} id="term-body" aria-label="Terminal output" aria-live="polite">
            {ce ? ceLines.map((l, i) => <span key={i} className={/error:/.test(l) ? 't-err' : /warning:/.test(l) ? 't-warn' : /note:|^\s/.test(l) ? 't-info' : 't-err'}>{l}{'\n'}</span>)
              : <span className="t-out">{shownOut}</span>}
            {cur?.error && <span className="t-err">{'\n'}{cur.error.split(':')[0]}{'\n'}</span>}
            {cur?.kind === 'end' && <span className={result?.exitCode === 0 ? 't-info' : 't-warn'}>{'\n'}[process exited with status {result?.exitCode}]</span>}
            {cur && cur.kind !== 'end' && !cur.error && <span className="cursor">&nbsp;</span>}
            {!cur && !ce && <span className="t-info">{loading ? 'running…' : stale ? (execMode === 'sim' ? 'The source changed since the last run: updating…' : 'The source changed since the last run, so its output is no longer shown. Press Step through or Run to end to run this version.') : 'no output yet — press Step through or Run to end'}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

/** Which kind of execution the learner is looking at: never shows "real" unless it is. */
function ExecStatus({ mode, health, recorded, canReplay }: { mode: ExecMode; health: ExecHealth | null; recorded: { at: string; tool: string } | null; canReplay: boolean }) {
  if (mode === 'sim') return <span className="tag sim" data-tip="The in-browser interpreter: real C semantics, illustrative addresses">Simulated execution · illustrative addresses</span>;
  if (recorded) return <span className="tag rec" data-tip={`Captured with ${recorded.tool} and gdb in the sandbox on ${recorded.at}; replayed, not running now`}>Recorded execution · {recorded.at}</span>;
  if (!health) return <span className="tag">Checking the execution service…</span>;
  if (health.available) return <span className="tag real" data-tip={health.backend === 'local' ? 'Docker sandbox on this machine' : 'Remote sandbox execution service'}>Real execution available · gcc + gdb in a sandbox</span>;
  return <span className="tag unavail" data-tip={health.reason}>Execution service unavailable{canReplay ? ' · recorded run available' : ''}</span>;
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

const ESSENTIAL: Tab[] = ['visual', 'explain', 'vars', 'memory'];
/** Essential tabs stay in one row; everything else lives in one "More" menu, so the tab row never wraps. */
function InspectorTabs({ list, tab, setTab, warnCount }: { list: [Tab, string][]; tab: Tab; setTab: (t: Tab) => void; warnCount: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close); window.addEventListener('keydown', close);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', close); };
  }, [open]);
  const ess = list.filter(([t]) => ESSENTIAL.includes(t));
  const more = list.filter(([t]) => !ESSENTIAL.includes(t));
  const curMore = more.find(([t]) => t === tab);
  const badge = (t: Tab) => t === 'warnings' && warnCount > 0 ? <span className="badge" aria-label={`${warnCount} warnings`}>{warnCount}</span> : null;
  return (
    <div className="tabs" role="tablist" aria-label="Inspector">
      {ess.map(([t, label]) => (
        <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{label}</button>
      ))}
      {curMore && <button role="tab" aria-selected className="on">{curMore[1]}{badge(curMore[0])}</button>}
      {more.length > 0 && (
        <div className="tab-more" ref={ref}>
          <button aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)} className="tab-more-btn">
            More{warnCount > 0 && tab !== 'warnings' && <span className="badge" aria-label={`${warnCount} warnings`}>{warnCount}</span>}<Icon name="chevronDown" size={13} />
          </button>
          {open && (
            <div className="popover tab-menu" role="menu" aria-label="More inspector panels">
              {more.map(([t, label]) => (
                <button key={t} role="menuitemradio" aria-checked={tab === t} className={tab === t ? 'on' : ''} onClick={() => { setTab(t); setOpen(false); }}>
                  {label}{badge(t)}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Shown when live execution is unavailable: the same compile and debug steps, on the learner's own machine. */
function LocalRunHelp({ std, code }: { std: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <details className="local-help">
      <summary>Run it on your own computer with gcc and gdb</summary>
      <p className="small muted">Needs gcc and gdb (Linux, WSL on Windows, or a Linux VM). These are the same commands the sandbox runs.</p>
      <button type="button" className="ghost small" onClick={() => navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
        {copied ? 'Copied' : 'Copy this program'}
      </button>
      <pre className="local-help-cmds">{`# save the program as prog.c, then compile with debug info and no optimization
gcc -std=${std} -g -O0 -Wall -Wextra -fno-omit-frame-pointer -o prog prog.c
./prog

# step through it
gdb -q ./prog
(gdb) break main
(gdb) run
(gdb) next                # run one line (step enters a function call)
(gdb) info locals         # variables in this function
(gdb) print &x            # the address of a variable x
(gdb) x/8xb &x            # the 8 bytes at that address
(gdb) backtrace           # the call stack
(gdb) info registers rip rsp`}</pre>
    </details>
  );
}
