'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { runSigScript, SIG_PRESETS, SIGNALS, initialSig, SigStep, EvKind } from '@/lib/viz/m9sig';
import { ScriptBox } from './kit';

const KIND_TEXT: Record<EvKind, string> = {
  setup: 'set up', send: 'now pending', deliver: 'delivered', merge: 'merged (lost)', discard: 'discarded', block: 'mask changed', die: 'process killed', error: 'refused',
};
const KIND_SHAPE: Record<EvKind, string> = { setup: '⚙', send: '◷', deliver: '●', merge: '⊘', discard: '○', block: '▣', die: '✖', error: '!' };

export function SigLab({ preset = 'basics' }: { preset?: string }) {
  const [cur, setCur] = useState(SIG_PRESETS[preset] ? preset : 'basics');
  const [script, setScript] = useState(SIG_PRESETS[cur].script);
  const run = useMemo(() => runSigScript(script), [script]);
  const { i, controls } = useStepper(run.steps.length, script, 'event');
  const step: SigStep | undefined = i > 0 ? run.steps[i - 1] : undefined;
  const st = step?.st ?? initialSig();
  const used = SIGNALS.filter(s => run.steps.some(x => x.sig === s.name));
  const shown = run.steps.slice(0, i);

  return (
    <LabFrame title="Signal delivery timeline" kind="sim"
      objective="Send signals to a process and see, step by step, whether each one runs a handler, waits as pending, merges with an earlier one, is discarded, or kills the process.">
      <p className="small muted">A model of Linux's rules for one single-threaded process. Signal numbers are the x86-64 Linux ones.</p>
      <ScriptBox presets={SIG_PRESETS} preset={cur} script={script} error={run.error}
        onRun={(s, k) => { setScript(s); setCur(k); }}
        help={<>handle SIG · ignore SIG · default SIG · block SIG · unblock SIG · send SIG [count]. Signals: {SIGNALS.map(s => s.name).join(', ')}.</>} />
      {controls}
      <StepNote tone={step?.tone}>{step ? step.note : 'Start: the process is running, no handlers are installed, nothing is blocked or pending.'}</StepNote>
      <div className="m9-cols m9-cols-2">
        <section aria-label="Timeline">
          <h4 className="m9-h">Timeline</h4>
          <ol className="m9-timeline">
            <li className="m9-ev start"><span className="m9-t mono">t0</span><span className="m9-lane s-running" aria-hidden /><span>process starts</span></li>
            {shown.map((e, k) => (
              <li key={k} className={`m9-ev k-${e.kind} ${k === i - 1 ? 'on' : ''}`} aria-current={k === i - 1 ? 'step' : undefined}>
                <span className="m9-t mono">t{k + 1}</span>
                <span className={`m9-lane s-${e.st.proc}`} title={e.st.proc} aria-hidden />
                <code>{e.text}</code>
                <span className="m9-evk"><span aria-hidden>{KIND_SHAPE[e.kind]} </span>{KIND_TEXT[e.kind]}{e.deliveries.length ? `: ${e.deliveries.map(d => 'SIG' + d).join(', ')}` : ''}</span>
              </li>
            ))}
          </ol>
          <p className="tiny muted">The coloured bar is the process state after the event, also written in the panel: green = running, orange = stopped, red = dead.</p>
        </section>
        <section aria-label="Process signal state">
          <h4 className="m9-h">Process state: <span className={st.proc === 'dead' ? 'err-text' : st.proc === 'stopped' ? 'warn-text' : 'ok-text'}>{st.proc === 'dead' ? st.death : st.proc}</span></h4>
          <table className="m9-tbl m9-sigtbl" aria-label="Per-signal state">
            <thead><tr><th>signal</th><th>disposition</th><th>blocked</th><th>pending</th><th>handler ran</th></tr></thead>
            <tbody>
              {used.map(s => {
                const d = st.disp[s.name] ?? 'default';
                return (
                  <tr key={s.name} className={step?.sig === s.name ? 'hl' : ''}>
                    <th className="mono" title={s.what}>SIG{s.name} <span className="muted">({s.num})</span></th>
                    <td>{d === 'default' ? `default: ${s.def}` : d === 'ignore' ? 'SIG_IGN' : 'handler'}</td>
                    <td>{st.mask.includes(s.name) ? <b>yes</b> : 'no'}</td>
                    <td>{st.pending[s.name] ? <b className="warn-text">{st.pending[s.name] > 1 ? `${st.pending[s.name]} queued` : 'yes'}</b> : '—'}</td>
                    <td className="mono">{st.handled[s.name] ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {used.length > 0 && <ul className="tiny muted m9-plain">{used.map(s => <li key={s.name}><b>SIG{s.name}</b>: {s.what}.</li>)}</ul>}
        </section>
      </div>
    </LabFrame>
  );
}
