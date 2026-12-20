'use client';
import { useEffect, useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { CPP_PRESETS, CppPreset, GUARDED_POINT_H, UNGUARDED_POINT_H, NOGUARD_GCC_ERROR, TARGETS, X86_64_PREDEF_TEXT, preprocess, stripComments } from '@/lib/viz/m4cpp';
import { Listing, RealOut, Seg } from './kit';

type PresetId = CppPreset['id'];

export function CppLab({ preset = 'macros' }: { preset?: PresetId }) {
  const [pid, setPid] = useState<PresetId>(preset);
  const p = CPP_PRESETS.find(x => x.id === pid)!;
  const [src, setSrc] = useState(p.main);
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [val, setVal] = useState('');
  const [useVal, setUseVal] = useState(true);
  const [guard, setGuard] = useState(true);
  const [target, setTarget] = useState('x86_64');
  useEffect(() => {
    setSrc(p.main); setOn(Object.fromEntries(p.toggles.map(t => [t.def, t.on]))); setVal(p.value?.def ?? ''); setUseVal(true); setGuard(true); setTarget('x86_64');
  }, [p]);

  const files = useMemo(() => ({ ...p.files, ...(p.id === 'guards' ? { 'point.h': guard ? GUARDED_POINT_H : UNGUARDED_POINT_H } : {}), 'main.c': src }), [p, src, guard]);
  const defines = useMemo(() => [...p.toggles.filter(t => on[t.def]).map(t => t.def), ...(p.value && useVal && val.trim() ? [`${p.value.name}=${val.trim()}`] : [])], [p, on, val, useVal]);
  const tgt = TARGETS.find(t => t.id === target)!;
  const res = useMemo(() => preprocess(files, 'main.c', { defines, predefined: p.id === 'target' ? tgt.predef : undefined }), [files, defines, p.id, tgt]);
  const key = JSON.stringify([files, defines, target]);
  const { i, controls } = useStepper(res.steps.length, key, 'step');
  const st = i === 0 ? null : res.steps[i - 1];
  const curFile = st && st.kind !== 'end' ? st.file : 'main.c';
  const fileLines = stripComments(files[curFile as keyof typeof files] ?? '').split('\n');
  const rawLines = (files[curFile as keyof typeof files] ?? '').replace(/\n$/, '').split('\n');
  const out = st ? st.out : [];
  const emittedFrom = st ? out.length - st.emitted.length : out.length;
  const cmd = `gcc -E -P${defines.map(d => ` -D${d}`).join('')} main.c`;
  const dupStruct = p.id === 'guards' && !guard;

  return (
    <LabFrame title="The preprocessor, one line at a time" kind="sim"
      objective="Watch #include, #define, macro expansion and #if/#ifdef turn a source file into the plain C the compiler proper receives.">
      <p className="small muted">A teaching model of cpp (no __VA_ARGS__, system headers are not expanded). For these presets its output matches real <code>gcc -E -P</code> (gcc 13.3.0) apart from blank lines and spacing; the tests check this.</p>
      <Seg label="Example" value={pid} onChange={setPid} options={CPP_PRESETS.map(x => [x.id, x.title] as [PresetId, string])} />
      <p className="small">{p.explain}</p>
      <LabInputs>
        {p.toggles.map(t => (
          <label key={t.def} className="small"><input type="checkbox" checked={!!on[t.def]} onChange={e => setOn(o => ({ ...o, [t.def]: e.target.checked }))} /> {t.label}</label>
        ))}
        {p.value && (
          <label className="small"><input type="checkbox" checked={useVal} onChange={e => setUseVal(e.target.checked)} aria-label={`pass -D ${p.value.name}`} /> {p.value.label}
            <input className="m4-in mono" value={val} onChange={e => setVal(e.target.value)} disabled={!useVal} aria-label={`${p.value.name} value`} style={{ width: 60 }} /></label>
        )}
        {p.id === 'guards' && <label className="small"><input type="checkbox" checked={guard} onChange={e => setGuard(e.target.checked)} /> point.h has an include guard</label>}
        {p.id === 'target' && (
          <label className="small">target <select value={target} onChange={e => setTarget(e.target.value)} aria-label="Target">
            {TARGETS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
        )}
      </LabInputs>
      <div className="m4-cmd"><span className="small muted">command</span><code>{cmd}</code></div>
      {controls}
      <StepNote tone={st?.kind === 'error' ? 'err' : st?.kind === 'end' ? (res.errors.length || dupStruct ? 'warn' : 'ok') : undefined}>
        {st ? <><b>{st.kind === 'end' ? 'Result' : `${st.file}:${st.line} — ${st.action}`}.</b> {st.note}</> : 'Start: nothing has been output yet. Press Next to process the first line that matters (blank lines are skipped).'}
      </StepNote>
      <div className="m4-grid2">
        <div className="m4-col">
          <div className="m4-h">
            <span className="small"><b>Input</b>: {curFile}</span>
            {st && st.includeStack.length > 1 && <span className="tiny muted">included from {st.includeStack.slice(0, -1).reverse().join(' ← ')}</span>}
          </div>
          {curFile === 'main.c' && i === 0
            ? <textarea className="m4-src mono" value={src} onChange={e => setSrc(e.target.value)} spellCheck={false} aria-label="main.c source (editable)" rows={Math.min(22, src.split('\n').length + 1)} />
            : <Listing label={`${curFile} source`} lines={rawLines} cur={st && st.kind !== 'end' ? st.line - 1 : null} numbered maxH={360}
                mark={fileLines.map((l, k) => (/^\s*#/.test(l) ? k : -1)).filter(k => k >= 0)} />}
          {i === 0 && curFile === 'main.c' && <p className="tiny muted">Edit main.c, then press Next. • marks directive lines; ▶ is the line being processed.</p>}
        </div>
        <div className="m4-col">
          <div className="m4-h"><span className="small"><b>State</b></span></div>
          <table className="m4-table" aria-label="Macro table">
            <thead><tr><th>macro</th><th>replacement</th><th>from</th></tr></thead>
            <tbody>
              {(st?.macros ?? []).length === 0 && <tr><td colSpan={3} className="muted small">no macros defined yet</td></tr>}
              {(st?.macros ?? []).map(m => (
                <tr key={m.name} className={st?.replacements.some(r => r.name === m.name) ? 'm4-hot' : ''}>
                  <td className="mono">{m.name}{m.params ? `(${m.params.join(',')})` : ''}</td><td className="mono">{m.body || <i className="muted">(empty)</i>}</td><td className="tiny muted">{m.origin}</td>
                </tr>))}
            </tbody>
          </table>
          <div className="m4-stack" aria-label="Open conditionals">
            <span className="tiny muted">open #if blocks:</span>
            {(st?.stack ?? []).length === 0 ? <span className="tiny muted"> none</span> : st!.stack.map((f, k) => (
              <span key={k} className={`m4-chip ${f.taking ? 'm4-ok' : 'm4-off'}`}>{f.taking ? '✓ keep' : '✗ skip'} <span className="mono">{f.directive}</span></span>))}
          </div>
          {st && st.replacements.length > 0 && (
            <ol className="m4-reps" aria-label="Macro replacements on this line">
              {st.replacements.map((r, k) => <li key={k}><span className="mono">{r.from}</span> <span aria-hidden>→</span><span className="sr-only">becomes</span> <span className="mono m4-to">{r.to || '(nothing)'}</span></li>)}
            </ol>
          )}
        </div>
      </div>
      <div>
        <div className="m4-h"><span className="small"><b>Output</b> (what the compiler sees, {out.length} lines)</span></div>
        <Listing label="Preprocessed output" lines={out.length ? out : ['(empty)']} mark={out.map((_, k) => (k >= emittedFrom ? k : -1)).filter(k => k >= 0)} maxH={260} />
      </div>
      {st?.kind === 'end' && res.errors.length > 0 && <StepNote tone="err">{res.errors.join(' • ')}</StepNote>}
      {st?.kind === 'end' && dupStruct && (
        <StepNote tone="warn">Without the guard, struct point appears twice in the output. The preprocessor does not care, but the compiler does. Real gcc 13.3.0 (<code>gcc -std=c17 -Wall -c main.c</code>) says:
          <pre className="m4-pre m4-err">{NOGUARD_GCC_ERROR}</pre></StepNote>
      )}
      {p.id === 'target' && (
        tgt.captured
          ? <RealOut title="Real: gcc -dM -E - < /dev/null | grep … (gcc 13.3.0, x86-64; 401 macros in total)" text={X86_64_PREDEF_TEXT} />
          : <p className="small muted">The {tgt.label} values are the documented ABI values for that target; they were not captured here because no cross-compiler is installed on the machine that produced this lab.</p>
      )}
    </LabFrame>
  );
}
