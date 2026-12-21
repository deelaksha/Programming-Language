'use client';
// Format specifiers, complete: step printf or scanf through a format, build one specification from its
// parts, and browse every conversion, flag and length modifier. All output comes from
// lib/cinterp/format.ts, whose results are compared with real glibc by tests/format.test.ts.
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { formatPrintf, parseArgList, printfView, scanInput, scanView, parseFormat, FArg } from '@/lib/cinterp/format';
import type { FmtArgView } from '@/lib/cinterp/types';
import { FormatDiagram, SPEC_PARTS } from '@/components/viz/Format';

type Mode = 'printf' | 'build' | 'ref' | 'scanf';
const unesc = (s: string) => s.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
const FMT_ARG: FmtArgView = { src: '"…"', type: 'const char *', cls: 'gp' };

const PRESETS: { label: string; fmt: string; args: string }[] = [
  { label: 'integers', fmt: '[%5d] [%-5d] [%05d] [%+d] [%x] [%#o] [%.3d]\\n', args: '42, 42, -42, 7, 255, 8, 7' },
  { label: 'floating point', fmt: '%.2f %e %g %g %a\\n', args: '2.675, 12345.678, 0.0001, 1e6, 0.1' },
  { label: 'strings, chars, *', fmt: '[%-8s|%.3s|%*d|%c]\\n', args: '"eth0", "Ethernet", 6, 42, 65' },
  { label: 'length modifiers', fmt: '%hhd %hu %ld %llx %zu\\n', args: '300, -1, -9000000000L, 255LL, 8UL' },
  { label: 'long double', fmt: '%.25Lf %La\\n', args: '0.1L, 0.1L' },
  { label: '%n and %%', fmt: 'rate %d%%%n done\\n', args: '50, &n' },
  { label: 'a mistake', fmt: 'avg %d\\n', args: '2.5' },
];
const SCAN_PRESETS: { label: string; fmt: string; input: string }[] = [
  { label: 'numbers', fmt: '%d %d', input: '  42   -7 rest' },
  { label: 'name and age', fmt: '%15s %d %lf', input: 'Ada 36 1.68' },
  { label: 'MAC address', fmt: '%hhx:%hhx:%hhx:%hhx:%hhx:%hhx', input: 'aa:bb:0c:dd:ee:ff' },
  { label: 'IPv4/prefix', fmt: '%d.%d.%d.%d/%d', input: '192.168.1.50/24' },
  { label: 'scanset', fmt: '%[^:]:%[0-9]', input: 'vlan:100' },
  { label: '%c vs " %c"', fmt: '%d%c', input: '5 x' },
  { label: 'matching failure', fmt: '%d %d', input: '12 abc' },
  { label: 'glibc quirk', fmt: '%lf%s', input: '1e+x' },
];

/** the conversions, each with examples run through the engine */
export const CONVERSIONS: { conv: string; arg: string; prints: string; ex: [string, string][] }[] = [
  { conv: 'd, i', arg: 'int', prints: 'signed decimal', ex: [['%d', '-42'], ['%i', '42']] },
  { conv: 'u', arg: 'unsigned int', prints: 'unsigned decimal', ex: [['%u', '3000000000u'], ['%u', '-1']] },
  { conv: 'o', arg: 'unsigned int', prints: 'unsigned octal', ex: [['%o', '8'], ['%#o', '8']] },
  { conv: 'x, X', arg: 'unsigned int', prints: 'unsigned hexadecimal, lower or upper case', ex: [['%x', '255'], ['%#X', '255']] },
  { conv: 'c', arg: 'int, converted to unsigned char', prints: 'one character', ex: [['%c', "'A'"], ['%c', '97']] },
  { conv: 's', arg: 'char * to a terminated string', prints: 'the bytes up to the \\0 (at most precision bytes)', ex: [['%s', '"eth0"'], ['%.3s', '"Ethernet"']] },
  { conv: 'p', arg: 'void *', prints: 'an address (glibc: like %#lx, (nil) for NULL)', ex: [['%p', '(void*)0x7ffc1234'], ['%p', 'NULL']] },
  { conv: 'f, F', arg: 'double', prints: 'decimal, precision digits after the point (default 6)', ex: [['%f', '3.14159'], ['%.2f', '2.675']] },
  { conv: 'e, E', arg: 'double', prints: 'd.ddde±dd scientific notation', ex: [['%e', '12345.678'], ['%.2E', '0.000123']] },
  { conv: 'g, G', arg: 'double', prints: '%e or %f, whichever suits the exponent; trailing zeros removed', ex: [['%g', '0.0001'], ['%g', '1e6']] },
  { conv: 'a, A', arg: 'double', prints: 'hexadecimal floating point, exact: 0x1.hhhp±d', ex: [['%a', '0.1'], ['%A', '3.0']] },
  { conv: 'n', arg: 'int *', prints: 'nothing: stores the count of characters printed so far', ex: [['ab%n', '&n']] },
  { conv: '%', arg: 'none', prints: 'a literal %', ex: [['100%%', '']] },
];
export const FLAGS: { flag: string; does: string; ex: [string, string][] }[] = [
  { flag: '-', does: 'left-justify within the width (pad on the right)', ex: [['[%-6d]', '42'], ['[%-6s]', '"ab"']] },
  { flag: '+', does: 'always print a sign for signed conversions', ex: [['%+d', '5'], ['%+.1f', '2.0']] },
  { flag: 'space', does: "a space where a '+' would go (ignored if + is also given)", ex: [['[% d]', '5'], ['[% d]', '-5']] },
  { flag: '#', does: 'alternate form: 0 for %o, 0x for %x, always a point for %f %e, keep zeros for %g', ex: [['%#x', '255'], ['%#.0f', '3.0'], ['%#g', '1.5']] },
  { flag: '0', does: 'pad with zeros after the sign/prefix (ignored with - and, for integers, with a precision)', ex: [['%05d', '-42'], ['%08.3f', '3.14159'], ['%05.3d', '7']] },
];
export const WIDTHS: { form: string; does: string; ex: [string, string][] }[] = [
  { form: 'width N', does: 'at least N characters; never truncates', ex: [['[%6d]', '42'], ['[%2d]', '12345']] },
  { form: 'width *', does: 'the width comes from an int argument before the value; negative means -', ex: [['[%*d]', '6, 42'], ['[%*d]', '-6, 42']] },
  { form: '.N on d i o u x', does: 'at least N digits (zero-filled); .0 with value 0 prints nothing', ex: [['%.4d', '7'], ['[%.0d]', '0']] },
  { form: '.N on f e', does: 'N digits after the point, rounded (ties to even on the exact value)', ex: [['%.1f', '0.25'], ['%.3e', '1234.5']] },
  { form: '.N on g', does: 'N significant digits', ex: [['%.3g', '3.14159'], ['%.10g', '0.1']] },
  { form: '.N on s', does: 'at most N bytes of the string', ex: [['%.2s', '"hello"'], ['%.*s', '3, "hello"']] },
];
export const LENGTHS: { len: string; ints: string; n: string; float: string }[] = [
  { len: '(none)', ints: 'int / unsigned int', n: 'int *', float: 'double' },
  { len: 'hh', ints: 'signed char / unsigned char (passed as int)', n: 'signed char *', float: '—' },
  { len: 'h', ints: 'short / unsigned short (passed as int)', n: 'short *', float: '—' },
  { len: 'l', ints: 'long / unsigned long', n: 'long *', float: 'double (no effect in printf; scanf: double *)' },
  { len: 'll', ints: 'long long / unsigned long long', n: 'long long *', float: '—' },
  { len: 'j', ints: 'intmax_t / uintmax_t', n: 'intmax_t *', float: '—' },
  { len: 'z', ints: 'size_t (and its signed type)', n: 'size_t *', float: '—' },
  { len: 't', ints: 'ptrdiff_t (and its unsigned type)', n: 'ptrdiff_t *', float: '—' },
  { len: 'L', ints: '—', n: '—', float: 'long double' },
];

function run(fmt: string, args: string): string {
  const a = parseArgList(args);
  if (typeof a === 'string') return a;
  return formatPrintf(fmt, a).out;
}
const Ex = ({ f, a, pick }: { f: string; a: string; pick: (f: string, a: string) => void }) => (
  <button className="fl-ex" onClick={() => pick(f, a)} title="Open in the stepper">
    <code>printf("{f}"{a ? ', ' + a : ''})</code> → <b className="mono">{JSON.stringify(run(f, a)).slice(1, -1)}</b>
  </button>
);

export function FormatLab({ mode: mode0 = 'printf', fmt: fmt0 = PRESETS[0].fmt, args: args0 = PRESETS[0].args, scanFmt: sf0 = SCAN_PRESETS[0].fmt, input: in0 = SCAN_PRESETS[0].input }:
  { mode?: Mode; fmt?: string; args?: string; scanFmt?: string; input?: string }) {
  const [mode, setMode] = useState<Mode>(mode0);
  const [fmtSrc, setFmt] = useState(fmt0);
  const [argSrc, setArgs] = useState(args0);
  const [sfmt, setSfmt] = useState(sf0);
  const [input, setInput] = useState(in0);
  // builder
  const [flags, setFlags] = useState<string[]>([]);
  const [width, setWidth] = useState('8');
  const [prec, setPrec] = useState('');
  const [len, setLen] = useState('');
  const [conv, setConv] = useState('f');
  const [val, setVal] = useState('3.14159');

  const fmt = unesc(fmtSrc);
  const args = useMemo(() => parseArgList(argSrc), [argSrc]);
  const pview = useMemo(() => {
    if (typeof args === 'string') return null;
    const r = formatPrintf(fmt, args);
    return printfView('printf', fmt, r, r.out.length, `the number of characters written (${r.out.length})`, args, [{ ...FMT_ARG, src: JSON.stringify(fmtSrc) }]);
  }, [fmt, args, fmtSrc]);
  const sview = useMemo(() => {
    const f = unesc(sfmt), inp = unesc(input);
    const r = scanInput(f, inp);
    const nptr = r.steps.filter(s => s.argIdx !== undefined).length;
    return scanView('sscanf', f, inp, 0, r, r.ret === -1 ? 'EOF: the input ended before the first conversion' : `the number of items assigned (${r.ret})`,
      Array.from({ length: nptr }, (_, i) => ({ src: `&v${i + 1}`, type: 'pointer', cls: 'gp' as const })), [{ src: JSON.stringify(input), type: 'const char *', cls: 'gp' }, { src: JSON.stringify(sfmt), type: 'const char *', cls: 'gp' }]);
  }, [sfmt, input]);

  const steps = mode === 'printf' ? pview?.pieces.length ?? 0 : mode === 'scanf' ? sview.pieces.filter(p => p.scan).length : 0;
  const { i, controls } = useStepper(steps, `${mode}|${fmtSrc}|${argSrc}|${sfmt}|${input}`, 'piece');
  const pick = (f: string, a: string) => { setFmt(f.replace(/\n/g, '\\n')); setArgs(a); setMode('printf'); };

  const builtSpec = `%${flags.join('')}${width}${prec !== '' ? '.' + prec : ''}${len}${conv}`;
  const bview = useMemo(() => {
    const a = parseArgList(val);
    if (typeof a === 'string') return a;
    const f = `[${builtSpec}]`;
    const r = formatPrintf(f, a);
    return printfView('printf', f, r, r.out.length, `${r.out.length} characters`, a, [{ ...FMT_ARG, src: JSON.stringify(f) }]);
  }, [builtSpec, val]);
  const badTok = parseFormat(fmt).find(t => t.kind === 'bad');

  const scanSteps = sview.pieces.map((p, k) => p.scan ? k : -1).filter(k => k >= 0);
  return (
    <LabFrame title="Format specifiers: inside printf and scanf" kind="sim"
      objective="See exactly how each conversion specification fetches an argument, converts it to characters and pads it — and how scanf turns characters back into values.">
      <div className="seg sm" role="tablist" aria-label="Lab mode">
        {([['printf', 'Step through printf'], ['build', 'Build a specification'], ['ref', 'Reference: every specifier'], ['scanf', 'Step through scanf']] as [Mode, string][]).map(([m, l]) =>
          <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{l}</button>)}
      </div>
      <p className="small muted">The engine behind this lab also runs printf and scanf in the Simulated playground. Its output is checked against real glibc on x86-64 for every conversion, flag, width, precision and length modifier shown here.</p>

      {mode === 'printf' && <>
        <LabInputs>
          <label className="small">format <input className="mono small" style={{ width: 'min(380px, 100%)' }} value={fmtSrc} onChange={e => setFmt(e.target.value.slice(0, 120))} aria-label="format string" /></label>
          <label className="small">arguments <input className="mono small" style={{ width: 'min(320px, 100%)' }} value={argSrc} onChange={e => setArgs(e.target.value.slice(0, 200))} aria-label="arguments, as C constants" /></label>
        </LabInputs>
        <div className="lab-inputs">{PRESETS.map(p => <button key={p.label} className="small" onClick={() => { setFmt(p.fmt); setArgs(p.args); }}>{p.label}</button>)}</div>
        <p className="small muted">Arguments are C constants: 42, -7L, 3u, 255LL, 2.5, 2.5f, 0.1L, 'c', "text", NULL, (void*)0x1234, &amp;n, (short)70000.</p>
        {typeof args === 'string' ? <StepNote tone="err">{args}</StepNote> : pview && <>
          {controls}
          <StepNote tone={i > 0 && (pview.pieces[i - 1]?.conv?.ub || pview.pieces[i - 1]?.kind === 'bad') ? 'err' : undefined}>
            {i === 0 ? 'printf reads the format from left to right. Literal text is copied; each % specification fetches the next argument with the type the specification names (va_arg), converts it, and pads it. Press Next.'
              : (() => { const p = pview.pieces[i - 1]; return p.kind === 'lit' ? `Copy the literal text ${JSON.stringify(p.raw)}.` : p.kind === 'bad' ? `${p.raw}: ${badTok?.kind === 'bad' ? badTok.why : 'invalid'} — undefined behaviour.` : p.conv?.ub ? p.conv.ub : `${p.raw}: ${p.conv?.fetched} → "${p.text}". Click any piece to see its internals.`; })()}
          </StepNote>
          <FormatDiagram key={`${fmtSrc}|${argSrc}|${i}`} view={pview} upto={i} focus={Math.max(0, i - 1)} />
        </>}
      </>}

      {mode === 'build' && <>
        <div className="fl-build">
          <span className="fm-box pct"><b>%</b><small>start</small></span>
          <fieldset className="fm-box"><legend className="small">flags</legend>{['-', '+', ' ', '#', '0'].map(f => <label key={f} className="small mono"><input type="checkbox" checked={flags.includes(f)} onChange={e => setFlags(x => e.target.checked ? [...x, f] : x.filter(y => y !== f))} />{f === ' ' ? 'space' : f}</label>)}</fieldset>
          <label className="fm-box"><small>width</small><input className="mono small m6-num" value={width} onChange={e => setWidth(e.target.value.replace(/[^0-9*]/g, '').slice(0, 3))} aria-label="width" /></label>
          <label className="fm-box"><small>.precision</small><input className="mono small m6-num" value={prec} placeholder="none" onChange={e => setPrec(e.target.value.replace(/[^0-9*]/g, '').slice(0, 3))} aria-label="precision" /></label>
          <label className="fm-box"><small>length</small><select className="small" value={len} onChange={e => setLen(e.target.value)} aria-label="length modifier">{['', 'hh', 'h', 'l', 'll', 'j', 'z', 't', 'L'].map(l => <option key={l} value={l}>{l || '(none)'}</option>)}</select></label>
          <label className="fm-box"><small>conversion</small><select className="small" value={conv} onChange={e => setConv(e.target.value)} aria-label="conversion">{'d i u o x X c s p f F e E g G a A'.split(' ').map(c => <option key={c}>{c}</option>)}</select></label>
          <label className="fm-box"><small>argument</small><input className="mono small" style={{ width: 150 }} value={val} onChange={e => setVal(e.target.value.slice(0, 80))} aria-label="argument" /></label>
        </div>
        <p className="mono">printf("[{builtSpec}]", {val})</p>
        {typeof bview === 'string' ? <StepNote tone="err">{bview}</StepNote> : <FormatDiagram key={builtSpec + val} view={bview} focus={1} />}
        <dl className="fl-docs">{SPEC_PARTS.map(s => <div key={s.key}><dt className="mono">{s.label}</dt><dd className="small">{s.doc}</dd></div>)}</dl>
      </>}

      {mode === 'ref' && <div className="fl-ref">
        <h4>Conversions (the letter at the end)</h4>
        <table className="fl-tab"><thead><tr><th>conversion</th><th>argument (after promotion)</th><th>prints</th><th>examples — click to step through</th></tr></thead>
          <tbody>{CONVERSIONS.map(c => <tr key={c.conv}><td className="mono"><b>%{c.conv.replace(/, /g, ' %')}</b></td><td>{c.arg}</td><td>{c.prints}</td><td>{c.ex.map(([f, a], k) => <Ex key={k} f={f} a={a} pick={pick} />)}</td></tr>)}</tbody></table>
        <h4>Flags (right after the %; any order)</h4>
        <table className="fl-tab"><thead><tr><th>flag</th><th>effect</th><th>examples</th></tr></thead>
          <tbody>{FLAGS.map(f => <tr key={f.flag}><td className="mono"><b>{f.flag}</b></td><td>{f.does}</td><td>{f.ex.map(([x, a], k) => <Ex key={k} f={x} a={a} pick={pick} />)}</td></tr>)}</tbody></table>
        <h4>Width and precision</h4>
        <table className="fl-tab"><thead><tr><th>form</th><th>effect</th><th>examples</th></tr></thead>
          <tbody>{WIDTHS.map(f => <tr key={f.form}><td className="mono"><b>{f.form}</b></td><td>{f.does}</td><td>{f.ex.map(([x, a], k) => <Ex key={k} f={x} a={a} pick={pick} />)}</td></tr>)}</tbody></table>
        <h4>Length modifiers (between precision and conversion)</h4>
        <table className="fl-tab"><thead><tr><th>modifier</th><th>with d i o u x X</th><th>with n</th><th>with f e g a</th></tr></thead>
          <tbody>{LENGTHS.map(l => <tr key={l.len}><td className="mono"><b>{l.len}</b></td><td>{l.ints}</td><td>{l.n}</td><td>{l.float}</td></tr>)}</tbody></table>
        <h4>scanf is different</h4>
        <ul className="small">
          <li>Every argument is a <b>pointer</b>: <code>scanf("%d", &amp;x)</code>. Without the &amp;, scanf stores to whatever address the value happens to be.</li>
          <li><code>%f</code> stores a <b>float</b>, <code>%lf</code> a double, <code>%Lf</code> a long double (printf has no such difference: a float argument is promoted to double).</li>
          <li>All conversions skip leading whitespace <b>except</b> <code>%c</code>, <code>%[…]</code> and <code>%n</code>. A space in the format skips any amount of whitespace, so <code>" %c"</code> skips a pending newline.</li>
          <li>The width is a <b>maximum</b> number of characters to read: <code>%15s</code> for a 16-byte array prevents overflow. <code>%s</code> without a width cannot know the array size.</li>
          <li><code>%*d</code> reads and discards (not counted). <code>%[a-z]</code> reads characters in a set, <code>%[^\n]</code> up to a newline. <code>%i</code> takes the base from the prefix (0x → 16, 0 → 8).</li>
          <li>It returns the number of items <b>assigned</b>, or EOF (−1) if the input ended before the first conversion. A matching failure stops it and leaves the bad character unread.</li>
        </ul>
        <h4>Not in C17, or not portable</h4>
        <ul className="small">
          <li><code>%b</code> / <code>%B</code> (binary output) and the <code>wN</code> / <code>wfN</code> length modifiers are new in <b>C23</b>; C17 code prints binary with a loop over the bits.</li>
          <li><code>%m</code> (strerror(errno)) and <code>%C</code> / <code>%S</code> are glibc extensions; <code>%n$</code> positional arguments are POSIX, not ISO C.</li>
          <li><code>%lc</code> / <code>%ls</code> print wide characters (wint_t, wchar_t *) and depend on the locale.</li>
          <li><code>&lt;inttypes.h&gt;</code> macros give the right specifier for fixed-width types: <code>printf("%" PRIu64 "\n", x)</code> expands to <code>"%lu"</code> on x86-64 Linux and <code>"%llu"</code> on 32-bit.</li>
        </ul>
      </div>}

      {mode === 'scanf' && <>
        <LabInputs>
          <label className="small">format <input className="mono small" style={{ width: 'min(300px, 100%)' }} value={sfmt} onChange={e => setSfmt(e.target.value.slice(0, 100))} aria-label="scanf format" /></label>
          <label className="small">input <input className="mono small" style={{ width: 'min(300px, 100%)' }} value={input} onChange={e => setInput(e.target.value.slice(0, 120))} aria-label="input text (\n for a newline)" /></label>
        </LabInputs>
        <div className="lab-inputs">{SCAN_PRESETS.map(p => <button key={p.label} className="small" onClick={() => { setSfmt(p.fmt); setInput(p.input); }}>{p.label}</button>)}</div>
        {controls}
        <StepNote tone={i > 0 && sview.pieces[scanSteps[i - 1]]?.scan?.failure ? 'warn' : undefined}>
          {i === 0 ? 'sscanf(input, format, …) walks the format and the input together: whitespace in the format skips whitespace in the input, a literal must match, and each % conversion reads one item and stores it through the next pointer. Press Next.'
            : sview.pieces[scanSteps[i - 1]]?.scan?.note}
        </StepNote>
        <FormatDiagram key={`${sfmt}|${input}|${i}`} view={sview} upto={i === 0 ? 0 : scanSteps[i - 1] + 1} focus={i === 0 ? 0 : scanSteps[i - 1]} />
      </>}
    </LabFrame>
  );
}
