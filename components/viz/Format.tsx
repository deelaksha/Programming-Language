'use client';
// The printf / scanf diagram: one call, piece by piece. Used by the playground (Simulated mode records a
// FmtView for every printf-family and scanf-family call) and by the format-specifier lab. Everything shown
// comes from lib/cinterp/format.ts, the same engine that produced the program's output.
import React, { useState } from 'react';
import type { FmtView, FmtPieceView } from '@/lib/cinterp/types';

/** what each part of a conversion specification does */
export const SPEC_PARTS: { key: string; label: string; doc: string }[] = [
  { key: 'pos', label: 'n$', doc: 'POSIX positional argument: use argument n (counting from 1) instead of the next one. All or none of the conversions must be numbered.' },
  { key: 'flags', label: 'flags', doc: '- left-justify · + always a sign · space: a space where + would go · # alternate form (0x, 0, keep the point) · 0 pad with zeros' },
  { key: 'width', label: 'width', doc: 'Minimum number of characters. Shorter output is padded (spaces on the left by default). * takes it from the argument list; a negative * width means -.' },
  { key: 'prec', label: '.precision', doc: 'Integers: minimum digits. %f %e: digits after the point. %g: significant digits. %s: maximum bytes. "." alone means 0.' },
  { key: 'len', label: 'length', doc: 'Size of the argument: hh char, h short, l long, ll long long, j intmax_t, z size_t, t ptrdiff_t, L long double.' },
  { key: 'conv', label: 'conversion', doc: 'What to print and how: d i u o x X c s p f F e E g G a A n %.' },
];

const GP = ['rdi', 'rsi', 'rdx', 'rcx', 'r8', 'r9'];
/** where each argument travels in the x86-64 System V calling convention */
export function argLocations(view: FmtView): string[] {
  let g = 0, x = 0, stack = 0;
  return view.args.map(a => {
    if (a.cls === 'gp' && g < 6) return GP[g++];
    if (a.cls === 'sse' && x < 8) return `xmm${x++}`;
    if (a.cls === 'mem') stack = Math.ceil(stack / 16) * 16;     // a long double is 16-byte aligned on the stack
    const at = `stack [rsp+${8 + stack}]`;
    stack += a.cls === 'mem' ? 16 : 8;
    return at;
  });
}

function Cells({ text, cls, title }: { text: string; cls?: string; title?: string }) {
  return <>{[...text].map((c, i) => <span key={i} className={`fm-ch ${cls ?? ''}`} title={title}>{c === ' ' ? '·' : c === '\n' ? '↵' : c === '\t' ? '⇥' : c}</span>)}</>;
}

/** split the exact decimal at the last digit kept by the conversion */
function cut(exact: string, conv: string, digits: string, exp10: number | undefined, gStyle?: string): [string, string] | null {
  const neg = exact.startsWith('-'); const s = neg ? exact.slice(1) : exact;
  if (/[a-z]/.test(s)) return null;
  const dot = s.indexOf('.') < 0 ? s.length : s.indexOf('.');
  let at: number;
  if ('fF'.includes(conv) || ('gG'.includes(conv) && gStyle === 'f')) {
    const decimals = digits.length - (dot === 0 ? 1 : dot === 1 && s[0] === '0' ? 1 : dot);
    at = dot + (decimals > 0 ? 1 + decimals : 0);
  } else {
    // %e: the first `digits.length` significant digits
    let n = 0; at = s.length;
    for (let i = 0; i < s.length; i++) { if (/[1-9]/.test(s[i]) || (n > 0 && /\d/.test(s[i]))) n++; if (n === digits.length) { at = i + 1; break; } }
    if (exp10 === undefined) return null;
  }
  return [(neg ? '-' : '') + s.slice(0, at), s.slice(at)];
}

function Pipeline({ p, loc }: { p: FmtPieceView; loc: string[] }) {
  const c = p.conv!;
  const parts = c.parts;
  const stage = (n: number, title: string, body: React.ReactNode) => <li className="fm-stage"><span className="fm-num">{n}</span><div><b>{title}</b>{body}</div></li>;
  let n = 0;
  const intDigits = c.int && c.int.steps.length > 0;
  const f = c.flt;
  const k = cut(f?.exact ?? '', c.conv, f?.digits ?? '', f?.exp10, f?.gStyle);
  return (
    <ol className="fm-pipe">
      {c.conv !== '%' && stage(++n, 'Fetch the argument', <>
        <p className="small">The format says the next argument is <b>{c.wants}</b>, so printf executes <code>{c.fetched}</code>.</p>
        {c.argIdx.length > 0 && <p className="small">Read from: {c.argIdx.map(i => <span key={i} className={`fm-loc ${c.reg}`}>{loc[i] ?? 'nothing (missing argument)'}</span>)}
          {c.reg === 'sse' ? ' — a double travels in an SSE register' : c.reg === 'mem' ? ' — a long double always travels on the stack' : ' — integers and pointers travel in general-purpose registers'}</p>}
      </>)}
      {c.converted && stage(++n, 'Apply the length modifier', <p className="small mono">{c.converted}</p>)}
      {intDigits && stage(++n, `Generate the digits: repeated division by ${c.int!.base}`, <>
        <table className="fm-div"><thead><tr><th>value</th><th>÷ {c.int!.base}</th><th>remainder → digit</th></tr></thead>
          <tbody>{c.int!.steps.map(([nn, q, r], i) => <tr key={i}><td className="mono">{nn}</td><td className="mono">{q}</td><td className="mono"><b>{r}</b></td></tr>)}</tbody></table>
        <p className="small">The remainders are the digits from the <b>right</b>; read them bottom-up: <b className="mono">{[...c.int!.steps].reverse().map(s => s[2]).join('')}</b>. (glibc's <code>_itoa_word</code> fills a buffer backwards the same way; for base 10 the compiler turns ÷10 into a multiplication.)</p>
      </>)}
      {f && !f.hex && stage(++n, 'Round the exact stored value', <>
        <p className="small">A {c.len === 'L' ? 'long double' : 'double'} holds an exact binary fraction. Every decimal digit of it:</p>
        {k ? <p className="fm-exact mono"><span className="keep">{k[0]}</span><span className="drop">{k[1].slice(0, 60)}{k[1].length > 60 ? '…' : ''}</span></p> : <p className="fm-exact mono">{f.exact}</p>}
        <p className="small">{'eE'.includes(c.conv) || f.gStyle === 'e' ? `Keep ${f.digits.length} significant digit(s)` : `Keep ${c.prec ? c.prec.replace(/^\./, '').replace(/^\* \(= (.*)\)$/, '$1') : 'the default 6'} digit(s) after the point`}; the rest is {f.dropped === 'exact' ? 'zero: nothing to round' : f.dropped === 'below' ? <>below one half of the last kept digit: <b>round down</b></> : f.dropped === 'above' ? <>above one half: <b>round up</b></> : <>exactly one half: <b>ties to even</b> — {f.roundedUp ? 'the last digit was odd, so it rounds up' : 'the last digit is even, so it stays'}</>}.
          Result digits: <b className="mono">{f.digits}</b>{f.exp10 !== undefined && ('eE'.includes(c.conv) || f.gStyle === 'e') ? <>, exponent <b className="mono">{f.exp10}</b></> : null}.</p>
        {f.gP !== undefined && <p className="small">%g rule: precision P = {f.gP}, the %e exponent X = {f.exp10}. {f.gStyle === 'f' ? `P > X ≥ −4 (${f.gP} > ${f.exp10} ≥ −4), so it uses %f style with P − 1 − X = ${f.gP - 1 - (f.exp10 ?? 0)} decimals` : `X < −4 or X ≥ P, so it uses %e style with P − 1 = ${f.gP - 1} decimals`}, then {c.flags.includes('#') ? 'keeps trailing zeros (#)' : 'removes trailing zeros'}.</p>}
      </>)}
      {f?.hex && stage(++n, 'Write the significand in hexadecimal', <>
        <p className="small">%a prints the binary significand 4 bits per hex digit, and the power of two in decimal{c.len === 'L' ? ' (an x87 long double shows its 64-bit significand as one leading digit of 4 bits and 15 more)' : ''}:</p>
        <div className="fm-hex">
          <span className="fm-hd lead"><b className="mono">{f.hex.lead}</b><small>{parseInt(f.hex.lead, 16).toString(2).padStart(c.len === 'L' ? 4 : 1, '0')}</small></span><span className="mono">.</span>
          {[...f.hex.frac].map((d, i) => <span key={i} className="fm-hd"><b className="mono">{d}</b><small>{parseInt(d, 16).toString(2).padStart(4, '0')}</small></span>)}
          <span className="mono">p{f.hex.exp >= 0 ? '+' : ''}{f.hex.exp}</span>
        </div>
        <p className="small">value = 0x{f.hex.lead}.{f.hex.frac || '0'} × 2<sup>{f.hex.exp}</sup>{f.dropped !== 'exact' ? ` — the dropped bits were ${f.dropped === 'half' ? 'exactly half: ties to even' : f.dropped === 'above' ? 'more than half: rounded up' : 'less than half: rounded down'}` : ''}. No decimal rounding happens: %a is exact.</p>
      </>)}
      {stage(++n, 'Assemble sign, prefix, zeros and digits', <div className="fm-parts">
        {(['sign', 'prefix', 'zeros', 'body'] as const).map(key => parts[key] ? <span key={key} className={`fm-part ${key}`}><small>{key === 'zeros' ? 'zeros' : key === 'body' ? (c.conv === 's' ? 'string' : c.conv === 'c' ? 'character' : 'digits') : key}</small><span className="mono"><Cells text={parts[key]} /></span></span> : null)}
      </div>)}
      {stage(++n, 'Pad to the width', <>
        <div className="fm-line"><Cells text={parts.padL} cls="pad" /><Cells text={parts.sign} cls="sign" /><Cells text={parts.prefix} cls="prefix" /><Cells text={parts.zeros} cls="zeros" /><Cells text={parts.body} cls="body" /><Cells text={parts.padR} cls="pad" /></div>
        <p className="small">{c.width ? `Width ${c.width.replace(/^\* \(= (.*)\)$/, '$1')}: ` : 'No width: '}{p.text?.length ?? 0} character(s) written.</p>
      </>)}
      {c.notes.length > 0 && <li className="fm-notes"><ul>{c.notes.map((x, i) => <li key={i}>{x}</li>)}</ul></li>}
    </ol>
  );
}

function Anatomy({ p }: { p: FmtPieceView }) {
  const c = p.conv!;
  const vals: Record<string, string | undefined> = { pos: c.pos !== undefined ? `${c.pos}$` : undefined, flags: c.flags || undefined, width: c.width, prec: c.prec, len: c.len || undefined, conv: c.conv };
  return (
    <div className="fm-anat" aria-label={`Parts of ${p.raw}`}>
      <span className="fm-box pct"><b>%</b><small>start</small></span>
      {SPEC_PARTS.map(s => <span key={s.key} className={`fm-box ${vals[s.key] ? '' : 'none'}`} title={s.doc}><b className="mono">{vals[s.key] ?? '—'}</b><small>{s.label}</small></span>)}
    </div>
  );
}

export function FormatDiagram({ view, focus: focus0, upto, compact }: { view: FmtView; focus?: number; upto?: number; compact?: boolean }) {
  const specIdx = view.pieces.map((p, i) => (p.kind === 'spec' || p.kind === 'bad') ? i : -1).filter(i => i >= 0);
  const [sel, setSel] = useState<number | null>(null);
  const focus = sel ?? focus0 ?? specIdx[0] ?? 0;
  const shown = upto ?? view.pieces.length;
  const loc = argLocations(view);
  const p = view.pieces[focus];
  const ret = shown >= view.pieces.length;
  const input = view.input;
  const owner: number[] = [];               // scanf: which piece consumed each input character
  const skipped: boolean[] = [];
  if (input) view.pieces.forEach((pc, i) => {
    if (!pc.scan || i >= shown) return;
    for (let k = pc.scan.skipped[0]; k < pc.scan.skipped[1]; k++) skipped[k] = true;
    for (let k = pc.scan.item[0]; k < pc.scan.item[1]; k++) owner[k] = i;
  });
  const lastPos = input ? Math.max(input.from, ...view.pieces.slice(0, shown).map(pc => pc.scan?.item[1] ?? input.from)) : 0;
  const varArgs = view.args.slice(view.nFixed);
  return (
    <div className={`fm ${compact ? 'compact' : ''}`}>
      <p className="fm-call mono">{view.fn}({view.args.slice(0, view.nFixed).map(a => a.src).join(', ')}{varArgs.length ? ', ' + varArgs.map(a => a.src).join(', ') : ''})</p>
      <div className="fm-row">
        <span className="fm-label">format string — {view.dir === 'out' ? 'literal text is copied, each % specification converts one argument' : 'whitespace skips input, a literal must match, each % specification reads one item'}</span>
        <div className="fm-toks" role="list">
          {view.pieces.map((pc, i) => (
            <button key={i} role="listitem" className={`fm-tok ${pc.kind} ${i === focus ? 'cur' : ''} ${i < shown ? 'done' : 'todo'} ${pc.conv?.ub || pc.scan?.failure ? 'bad' : ''}`}
              onClick={() => setSel(i)} aria-pressed={i === focus}>
              {pc.kind === 'ws' ? '␣' : pc.raw.replace(/\n/g, '\\n').replace(/\t/g, '\\t')}
            </button>
          ))}
        </div>
      </div>
      {view.dir === 'out' ? (
        <div className="fm-row">
          <span className="fm-label">output — · is a space, ↵ a newline; colours: <i className="fm-key pad">padding</i> <i className="fm-key sign">sign</i> <i className="fm-key prefix">prefix</i> <i className="fm-key zeros">zeros</i> <i className="fm-key body">digits / text</i></span>
          <div className="fm-line out" aria-label={`output: ${view.out}`}>
            {view.pieces.slice(0, shown).map((pc, i) => pc.conv ? (
              <span key={i} className={`fm-seg ${i === focus ? 'cur' : ''}`} onClick={() => setSel(i)}>
                <Cells text={pc.conv.parts.padL} cls="pad" /><Cells text={pc.conv.parts.sign} cls="sign" /><Cells text={pc.conv.parts.prefix} cls="prefix" /><Cells text={pc.conv.parts.zeros} cls="zeros" />
                <Cells text={pc.conv.ub ? (pc.text ?? '') : pc.conv.parts.body} cls={pc.conv.ub ? 'ub' : 'body'} /><Cells text={pc.conv.parts.padR} cls="pad" />
              </span>
            ) : <span key={i} className={`fm-seg lit ${i === focus ? 'cur' : ''}`} onClick={() => setSel(i)}><Cells text={pc.text ?? ''} /></span>)}
            {shown < view.pieces.length && <span className="fm-caret" aria-hidden>▏</span>}
          </div>
        </div>
      ) : input && (
        <div className="fm-row">
          <span className="fm-label">input — <i className="fm-key old">read by earlier calls</i> <i className="fm-key skip">whitespace skipped</i> <i className="fm-key body">consumed by a directive</i> <i className="fm-key unread">still unread</i></span>
          <div className="fm-line in" aria-label={`input: ${input.text}`}>
            {[...input.text].map((ch, k) => {
              const o = owner[k];
              const cls = k < input.from ? 'old' : o !== undefined ? `item c${o % 6} ${o === focus ? 'cur' : ''}` : skipped[k] ? 'skip' : 'unread';
              return <React.Fragment key={k}>{k === lastPos && <span className="fm-caret" aria-label="scanf stops here">▏</span>}<span className={`fm-ch ${cls}`} onClick={o !== undefined ? () => setSel(o) : undefined}>{ch === ' ' ? '·' : ch === '\n' ? '↵' : ch === '\t' ? '⇥' : ch}</span></React.Fragment>;
            })}
            {lastPos >= input.text.length && <span className="fm-caret" aria-label="the input is exhausted">▏<small>end</small></span>}
          </div>
        </div>
      )}
      {p && p.kind === 'spec' && p.conv && !compact && <div className="fm-focus">
        <h4 className="mono">{p.raw}</h4>
        <Anatomy p={p} />
        {p.conv.ub ? <p className="calc-callout ub">⚠ {p.conv.ub}</p> : <Pipeline p={p} loc={loc.slice(view.nFixed)} />}
      </div>}
      {p && p.scan && !compact && <div className="fm-focus">
        <h4 className="mono">{p.kind === 'ws' ? 'whitespace' : p.raw}</h4>
        <p className="small">{p.scan.note}</p>
        {p.kind === 'spec' && <p className="small">Stores into: <b>{p.scan.wants}</b>{p.scan.argIdx !== undefined ? <> — argument <code>{view.args[view.nFixed + p.scan.argIdx]?.src ?? '(missing)'}</code>, passed in <span className="fm-loc gp">{loc[view.nFixed + p.scan.argIdx] ?? '?'}</span></> : null}</p>}
        {p.scan.stored && <p className="small">Written: <b className="mono">{p.scan.stored}</b></p>}
        {p.scan.failure && <p className={`calc-callout ${p.scan.failure === 'input' ? 'note' : 'ub'}`}>{p.scan.failure === 'input' ? 'Input failure: the input ended. scanf stops; it returns EOF only if nothing had been converted yet.' : 'Matching failure: the input does not fit. scanf stops here and leaves the offending character unread for the next input call.'}</p>}
      </div>}
      {p && p.kind === 'bad' && <p className="calc-callout ub">⚠ {view.issues.find(x => x.startsWith(p.raw)) ?? `${p.raw} is not a valid conversion specification: undefined behaviour.`}</p>}
      {p && p.kind === 'lit' && !compact && <p className="small fm-focus">{view.dir === 'out' ? <>Literal text: printf copies <b className="mono">{JSON.stringify(p.raw)}</b> to the output unchanged.</> : p.scan?.note}</p>}
      {!compact && <details className="fm-regs" open={false}>
        <summary>How the arguments reach {view.fn} (x86-64 System V calling convention)</summary>
        <table className="fm-argtab"><thead><tr><th>#</th><th>argument</th><th>type</th><th>travels in</th></tr></thead>
          <tbody>{view.args.map((a, i) => <tr key={i} className={p?.conv?.argIdx.includes(i - view.nFixed) || p?.scan?.argIdx === i - view.nFixed ? 'cur' : ''}>
            <td>{i < view.nFixed ? 'fixed' : i - view.nFixed + 1}</td><td className="mono">{a.src}</td><td>{a.type}</td><td><span className={`fm-loc ${a.cls}`}>{loc[i]}</span></td></tr>)}</tbody></table>
        <p className="small">Integers and pointers take rdi, rsi, rdx, rcx, r8, r9; doubles take xmm0–xmm7; anything more, and every long double, goes on the stack. Because {view.fn} is variadic, the caller also sets <b>al = {view.args.filter(a => a.cls === 'sse').length > 8 ? 8 : view.args.filter(a => a.cls === 'sse').length}</b>, the number of xmm registers used. Inside, <code>va_start</code> copies the six integer and eight xmm registers into a register save area; <code>va_list</code> keeps <code>gp_offset</code> and <code>fp_offset</code> into it and an <code>overflow_arg_area</code> pointer to the stack. Each <code>va_arg(ap, int)</code> reads at gp_offset and adds 8; <code>va_arg(ap, double)</code> reads at fp_offset and adds 16. Nothing checks that the type matches what the caller passed — which is why a wrong specifier reads the wrong register.</p>
      </details>}
      {ret && <p className="fm-ret"><b>{view.fn} returns {view.ret}</b> — {view.retNote}</p>}
      {view.issues.length > 0 && !compact && <ul className="fm-issues">{view.issues.map((x, i) => <li key={i}>⚠ {x}</li>)}</ul>}
    </div>
  );
}
