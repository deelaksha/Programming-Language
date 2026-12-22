'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, bin32, hex32, num } from './kit';

/* Variables, identifiers, data types and sizeof, as stacked live cards. */
export default function VarsGuide() {
  return (
    <Guide nav={['Anatomy', 'Identifiers', 'Integer Types', 'Bytes in Memory', 'Floating Types', 'char Is a Number', 'Init & Assign', 'const & Literals', 'sizeof', 'Cheat Sheet']}>
      <Anatomy /><Identifiers /><IntTypes /><MemBytes /><Floats /><Chars /><InitAssign /><ConstLit /><Sizeof /><CheatSheet />
    </Guide>
  );
}

const INT_MIN = -2147483648, INT_MAX = 2147483647;
const clampInt = (n: number) => Math.max(INT_MIN, Math.min(INT_MAX, n));

const KEYWORDS = new Set(['auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do', 'double', 'else', 'enum', 'extern', 'float', 'for', 'goto', 'if', 'inline', 'int', 'long', 'register', 'restrict', 'return', 'short', 'signed', 'sizeof', 'static', 'struct', 'switch', 'typedef', 'union', 'unsigned', 'void', 'volatile', 'while', '_Alignas', '_Alignof', '_Atomic', '_Bool', '_Complex', '_Generic', '_Imaginary', '_Noreturn', '_Static_assert', '_Thread_local']);

/** The rules a name must pass, each with whether it passes. `printf` is checked because these demos call it. */
function nameRules(s: string): { rule: ReactNode; ok: boolean; hard: boolean }[] {
  return [
    { rule: 'Not empty', ok: s.length > 0, hard: true },
    { rule: <>Only letters, digits and <code>_</code></>, ok: /^[A-Za-z0-9_]*$/.test(s), hard: true },
    { rule: 'Does not start with a digit', ok: !/^[0-9]/.test(s), hard: true },
    { rule: <>Not a keyword (<code>int</code>, <code>return</code>, …)</>, ok: !KEYWORDS.has(s), hard: true },
    { rule: <>Does not hide <code>printf</code>, which this program calls</>, ok: s !== 'printf', hard: true },
    { rule: <>Not reserved (<code>__x</code> or <code>_X</code> belong to the compiler)</>, ok: !/^_[A-Z_]/.test(s), hard: false },
  ];
}
const validName = (s: string) => nameRules(s).every(r => r.ok || !r.hard);

/** C's %.Nf: exact decimal value of the double, rounded half to even (glibc). */
function cF(x: number, p: number): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'nan' : x < 0 ? '-inf' : 'inf';
  const neg = x < 0 || Object.is(x, -0);
  const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, Math.abs(x));
  const hi = dv.getUint32(0), lo = dv.getUint32(4), be = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let e = -1074;
  if (be) { m |= 1n << 52n; e = be - 1075; }
  const t = m * 10n ** BigInt(p);
  let q: bigint;
  if (e >= 0) q = t << BigInt(e);
  else { const d = 1n << BigInt(-e); q = t / d; const r2 = (t % d) * 2n; if (r2 > d || (r2 === d && (q & 1n) === 1n)) q += 1n; }
  const s = q.toString().padStart(p + 1, '0');
  return (neg ? '-' : '') + (p ? s.slice(0, -p) + '.' + s.slice(-p) : s);
}

/** Bytes of a value in memory order (x86-64 is little-endian), as two-digit hex. */
function leBytes(kind: 'i32' | 'f32' | 'f64', v: number): string[] {
  const n = kind === 'f64' ? 8 : 4, dv = new DataView(new ArrayBuffer(n));
  if (kind === 'i32') dv.setInt32(0, v, true); else if (kind === 'f32') dv.setFloat32(0, v, true); else dv.setFloat64(0, v, true);
  return Array.from({ length: n }, (_, i) => dv.getUint8(i).toString(16).padStart(2, '0'));
}

/** A C double literal that keeps the sign of -0. */
const dLit = (x: number) => Object.is(x, -0) ? '-0.0' : String(x);

/** A C character literal for a printable ASCII code. */
const charLit = (c: number) => c === 39 ? "'\\''" : c === 92 ? "'\\\\'" : `'${String.fromCharCode(c)}'`;

function Anatomy() {
  const [isConst, setConst] = useState(false), [type, setType] = useState('int'), [name, setName] = useState('age'), [raw, setRaw] = useState('30');
  const T: Record<string, { min: number; max: number; spec: string; size: number }> = {
    char: { min: -128, max: 127, spec: '%d', size: 1 }, short: { min: -32768, max: 32767, spec: '%d', size: 2 },
    int: { min: INT_MIN, max: INT_MAX, spec: '%d', size: 4 }, long: { min: -Number.MAX_SAFE_INTEGER, max: Number.MAX_SAFE_INTEGER, spec: '%ld', size: 8 },
    double: { min: -1e15, max: 1e15, spec: '%f', size: 8 },
  };
  const t = T[type];
  const parsed = type === 'double' ? parseFloat(raw) : parseInt(raw, 10);
  const v = Math.max(t.min, Math.min(t.max, Number.isNaN(parsed) ? 0 : parsed));
  const lit = type === 'double' ? dLit(v) : String(v);
  const ok = validName(name);
  const shown = type === 'double' ? cF(v, 6) : String(v);
  const out = `${name} = ${shown}`;
  return (
    <Card n={1} title={<>The Anatomy of a Declaration (<code>const int age = 30;</code>)</>} badge="[qualifier] type name = value;" tone="green">
      <Controls>
        <Ctrl><input type="checkbox" checked={isConst} onChange={e => setConst(e.target.checked)} /><b>const</b></Ctrl>
        <Ctrl label="type:"><select value={type} onChange={e => setType(e.target.value)}>{Object.keys(T).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
        <Ctrl label="name:"><input type="text" maxLength={16} value={name} onChange={e => setName(e.target.value)} /></Ctrl>
        <Ctrl label="value:"><input type="number" value={raw} onChange={e => setRaw(e.target.value)} style={{ width: 120 }} /></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[[isConst ? 'const' : '∅', 'Qualifier', 'pink'], [type, 'Type', 'blue'], [name || '∅', 'Identifier', ''], [`= ${lit}`, 'Initializer', 'amber'], [';', 'End', '']].map(([tok, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{tok}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside={`${t.size}-byte box`}>
          <Code src={`${isConst ? 'const ' : ''}${type} ${name} = ${lit};\nprintf("${name} = ${t.spec}\\n", ${name});`} />
        </Panel>
        <Panel title="stdout Output" aside={`printf uses ${t.spec}`}>
          {ok ? <Out ret={`sizeof(${type}) = ${t.size}`}>{out}</Out> : <Out head="gcc" ret="compile error">(does not compile: see card 2 for the naming rules)</Out>}
        </Panel>
      </Grid2>
      <Note>A declaration asks for a box of the type&apos;s size, gives it a name, and (with <code>=</code>) puts a first value in it. The type also decides the <code>printf</code> specifier: <code>%d</code> for <code>int</code>, <code>%ld</code> for <code>long</code>, <code>%f</code> for <code>double</code>.</Note>
    </Card>
  );
}

function Identifiers() {
  const [name, setName] = useState('port_count');
  const rules = nameRules(name);
  const ok = validName(name);
  const other = [name.toUpperCase(), name.toLowerCase()].find(o => o !== name && validName(o));
  const src = other ? `int ${name} = 1;\nint ${other} = 2;   // a different variable\nprintf("%d %d\\n", ${name}, ${other});` : `int ${name} = 1;\nprintf("%d\\n", ${name});`;
  return (
    <Card n={2} title={<>Identifiers: Naming Rules (<code>[A-Za-z_][A-Za-z0-9_]*</code>)</>} badge="case-sensitive">
      <Controls><Ctrl label="name:"><input type="text" maxLength={20} value={name} onChange={e => setName(e.target.value)} /></Ctrl>
        <span className="mono" style={{ fontSize: 12.5, color: 'var(--soft)' }}>try: 2fast, my-count, int, Int, _Total, count2</span></Controls>
      <Grid2>
        <Panel title="Rule Check" aside={ok ? 'valid name' : 'rejected'}>
          <Cheat head={['Rule', 'Result']} rows={rules.map(r => [r.rule, <b key="r" style={{ color: r.ok ? 'var(--green-ink)' : r.hard ? 'var(--pink)' : 'var(--amber)' }}>{r.ok ? 'pass' : r.hard ? 'FAIL' : 'avoid'}</b>])} />
        </Panel>
        <Panel title="C Code & Output" aside="case matters">
          <Code src={src} />
          <div style={{ marginTop: 10 }}>{ok ? <Out>{other ? '1 2' : '1'}</Out> : <Out head="gcc" ret="compile error">(does not compile)</Out>}</div>
        </Panel>
      </Grid2>
      <Note>A name may use letters, digits and <code>_</code>, must not start with a digit and must not be a keyword. C is case-sensitive, so <code>count</code> and <code>COUNT</code> are two separate variables. <code>Int</code> is a legal name; only lowercase <code>int</code> is the keyword.</Note>
    </Card>
  );
}

type IT = { t: string; b: number; signed: boolean; minM: string; maxM: string; spec: string; maxSpec: string };
const ITYPES: IT[] = [
  { t: 'char', b: 1, signed: true, minM: 'CHAR_MIN', maxM: 'CHAR_MAX', spec: '%d', maxSpec: '%d' },
  { t: 'unsigned char', b: 1, signed: false, minM: '', maxM: 'UCHAR_MAX', spec: '%d', maxSpec: '%d' },
  { t: 'short', b: 2, signed: true, minM: 'SHRT_MIN', maxM: 'SHRT_MAX', spec: '%d', maxSpec: '%d' },
  { t: 'unsigned short', b: 2, signed: false, minM: '', maxM: 'USHRT_MAX', spec: '%d', maxSpec: '%d' },
  { t: 'int', b: 4, signed: true, minM: 'INT_MIN', maxM: 'INT_MAX', spec: '%d', maxSpec: '%d' },
  { t: 'unsigned int', b: 4, signed: false, minM: '', maxM: 'UINT_MAX', spec: '%u', maxSpec: '%u' },
  { t: 'long', b: 8, signed: true, minM: 'LONG_MIN', maxM: 'LONG_MAX', spec: '%ld', maxSpec: '%ld' },
  { t: 'unsigned long', b: 8, signed: false, minM: '', maxM: 'ULONG_MAX', spec: '%lu', maxSpec: '%lu' },
  { t: 'long long', b: 8, signed: true, minM: 'LLONG_MIN', maxM: 'LLONG_MAX', spec: '%lld', maxSpec: '%lld' },
];
const LL_MAX = (1n << 63n) - 1n;
const range = (it: IT) => it.signed ? [-(1n << BigInt(it.b * 8 - 1)), (1n << BigInt(it.b * 8 - 1)) - 1n] : [0n, (1n << BigInt(it.b * 8)) - 1n];

function IntTypes() {
  const [ti, setTi] = useState(4), [raw, setRaw] = useState('300');
  const it = ITYPES[ti];
  let v = /^-?\d+$/.test(raw.trim()) ? BigInt(raw.trim()) : 0n;
  if (v > LL_MAX) v = LL_MAX; if (v < -LL_MAX) v = -LL_MAX;
  const stored = it.signed ? BigInt.asIntN(it.b * 8, v) : BigInt.asUintN(it.b * 8, v);
  const [lo, hi] = range(it);
  const rangeLine = it.signed ? `printf("range: ${it.maxSpec} .. ${it.maxSpec}\\n", ${it.minM}, ${it.maxM});` : `printf("range: 0 .. ${it.maxSpec}\\n", ${it.maxM});`;
  const out = `sizeof(${it.t}) = ${it.b}\nrange: ${lo} .. ${hi}\nx = ${stored}`;
  return (
    <Card n={3} title={<>Integer Types (<code>char</code>, <code>short</code>, <code>int</code>, <code>long</code>, <code>long long</code>, <code>unsigned</code>)</>} badge="size decides range" tone="pink">
      <Controls>
        <Ctrl label="type:"><select value={ti} onChange={e => setTi(+e.target.value)}>{ITYPES.map((t, i) => <option key={t.t} value={i}>{t.t}</option>)}</select></Ctrl>
        <Ctrl label="store value:"><input type="text" value={raw} onChange={e => setRaw(e.target.value)} style={{ width: 170 }} /></Ctrl>
      </Controls>
      <div className="ig-tiles" style={{ marginBottom: 14 }}>{ITYPES.filter(t => t.signed).map(t => (
        <div key={t.t} className="ig-tile" style={t.t === it.t || 'unsigned ' + t.t === it.t ? { borderColor: 'var(--green)' } : undefined}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><code style={{ fontWeight: 700, color: 'var(--green-ink)' }}>{t.t}</code>
            <span className="mono" style={{ fontSize: 12, color: 'var(--soft)' }}>{t.b} byte{t.b > 1 ? 's' : ''}</span></div>
          <div className="ig-bar">{Array.from({ length: 8 }, (_, i) => <span key={i} className={`ig-slot ${i < t.b ? '' : 'empty'}`} />)}</div>
          <div className="mono" style={{ fontSize: 11.5, color: 'var(--soft)' }}>{String(range(t)[0])} .. {String(range(t)[1])}</div>
        </div>))}
      </div>
      <Grid2>
        <Panel title="C Code" aside="#include <limits.h>">
          <Code src={`${it.t} x = ${v};\nprintf("sizeof(${it.t}) = %zu\\n", sizeof(${it.t}));\n${rangeLine}\nprintf("x = ${it.spec}\\n", x);`} />
        </Panel>
        <Panel title="stdout Output" aside={stored === v ? 'value fits' : 'value wrapped'}><Out ret={`${it.b * 8} bits`}>{out}</Out></Panel>
      </Grid2>
      {stored === v
        ? <Note>Each extra byte multiplies the range by 256. <code>unsigned</code> gives up negative numbers to double the top of the range. <code>long</code> is 8 bytes on 64-bit Linux but 4 bytes on 64-bit Windows.</Note>
        : <Note warn>{String(v)} does not fit in <code>{it.t}</code>, so only the low {it.b * 8} bits are kept and <code>x</code> becomes {String(stored)}. For unsigned types this wrap is defined by C. For signed types it is implementation-defined; gcc wraps the same way. gcc warns about it but still compiles.</Note>}
    </Card>
  );
}

function MemBytes() {
  const [x, setX] = useState(1000);
  const bytes = leBytes('i32', x);
  return (
    <Card n={4} title={<>Variables in Memory (<code>&amp;x</code>, bytes, little-endian)</>} badge="4 bytes = 32 bits">
      <Controls><Ctrl label="int x:"><input type="range" min={-1000} max={70000} step={1} value={Math.max(-1000, Math.min(70000, x))} onChange={e => setX(+e.target.value)} />
        <input type="number" value={x} onChange={e => setX(clampInt(num(e.target.value)))} style={{ width: 120 }} /></Ctrl></Controls>
      <Grid2>
        <Panel title="C Code" aside="read x one byte at a time">
          <Code src={`int x = ${x};\nunsigned char *p = (unsigned char *)&x;\nprintf("%02x %02x %02x %02x\\n", p[0], p[1], p[2], p[3]);`} />
          <div className="ig-mem"><div className="ig-mem-meta"><span style={{ color: 'var(--soft)' }}>0x7ffd1000 (4 bytes)</span><span style={{ color: 'var(--blue)' }}>int x</span><span>{x} ({hex32(x)})</span></div>
            <div className="ig-mem-bin">{bin32(x)}</div></div>
        </Panel>
        <Panel title="stdout Output & RAM" aside="lowest address first">
          <Out ret="4 bytes">{bytes.join(' ')}</Out>
          <div className="ig-bytes" style={{ marginTop: 10 }}>{bytes.map((b, i) => (
            <div key={i} className={`ig-byte ${b !== '00' ? 'hot' : ''}`}><div className="ch">{b}</div><div className="hx">0x7ffd100{i}</div></div>))}</div>
        </Panel>
      </Grid2>
      <Note>A variable is a run of bytes at an address. x86-64 stores the <b>low</b> byte first (little-endian), so 1000 = <code>0x000003e8</code> sits in memory as <code>e8 03 00 00</code>. The addresses are examples; a real run uses different ones.</Note>
    </Card>
  );
}

function Floats() {
  const [raw, setRaw] = useState('0.1'), [p, setP] = useState(10);
  const parsed = parseFloat(raw);
  const x = Math.max(-1e30, Math.min(1e30, Number.isNaN(parsed) ? 0 : parsed));
  const f = Math.fround(x);
  const out = `float : ${cF(f, p)}\ndouble: ${cF(x, p)}\nsizes : 4 8`;
  const fb = leBytes('f32', x), db = leBytes('f64', x);
  return (
    <Card n={5} title={<>Floating Types (<code>float</code>, <code>double</code>)</>} badge="IEEE 754: 4 and 8 bytes" tone="green">
      <Controls>
        <Ctrl label="value:"><input type="number" step={0.1} value={raw} onChange={e => setRaw(e.target.value)} style={{ width: 120 }} /></Ctrl>
        <Ctrl label="%.Nf digits:"><input type="range" min={1} max={20} value={p} onChange={e => setP(+e.target.value)} /><span className="mono">{p}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="float promotes to double">
          <Code src={`float  f = ${dLit(x)};\ndouble d = ${dLit(x)};\nprintf("float : %.${p}f\\n", f);\nprintf("double: %.${p}f\\n", d);\nprintf("sizes : %zu %zu\\n", sizeof f, sizeof d);`} />
          <div className="ig-ptitle" style={{ marginTop: 10 }}><span>float f bytes</span></div>
          <div className="ig-bytes">{fb.map((b, i) => <div key={i} className="ig-byte hot"><div className="ch">{b}</div><div className="hx">+{i}</div></div>)}</div>
          <div className="ig-ptitle" style={{ marginTop: 8 }}><span>double d bytes</span></div>
          <div className="ig-bytes">{db.map((b, i) => <div key={i} className="ig-byte"><div className="ch">{b}</div><div className="hx">+{i}</div></div>)}</div>
        </Panel>
        <Panel title="stdout Output" aside="same number, two precisions"><Out ret={`%.${p}f`}>{out}</Out></Panel>
      </Grid2>
      <Note>Most decimal fractions such as <code>0.1</code> have no exact binary form, so the stored value is the nearest one the type can hold. <code>float</code> keeps about 7 significant digits, <code>double</code> about 15 to 16. Prefer <code>double</code> unless memory is tight.</Note>
    </Card>
  );
}

function Chars() {
  const [c, setC] = useState(65);
  const ch = String.fromCharCode(c), next = String.fromCharCode(c + 1);
  const digit = c >= 48 && c <= 57;
  const out = `${ch}\n${c}\n${next} ${c + 1}${digit ? `\n${c - 48}` : ''}`;
  return (
    <Card n={6} title={<>A <code>char</code> Is a Small Number (<code>%c</code> vs <code>%d</code>)</>} badge="1 byte, ASCII code" tone="pink">
      <Controls><Ctrl label="char c:"><input type="range" min={32} max={125} value={c} onChange={e => setC(+e.target.value)} /><span className="mono">{charLit(c)} = {c}</span></Ctrl>
        <span className="mono" style={{ fontSize: 12.5, color: 'var(--soft)' }}>try a digit like &apos;7&apos;</span></Controls>
      <Grid2>
        <Panel title="C Code" aside="'A' is just 65">
          <Code src={`char c = ${charLit(c)};      // stored as ${c}\nprintf("%c\\n", c);\nprintf("%d\\n", c);\nprintf("%c %d\\n", c + 1, c + 1);${digit ? `\nprintf("%d\\n", c - '0');   // digit to number` : ''}`} />
          <div className="ig-mem"><div className="ig-mem-meta"><span style={{ color: 'var(--soft)' }}>0x7ffd1000 (1 byte)</span><span style={{ color: 'var(--blue)' }}>char c</span><span>{c} (0x{c.toString(16)})</span></div>
            <div className="ig-mem-bin">{c.toString(2).padStart(8, '0')}</div></div>
        </Panel>
        <Panel title="stdout Output" aside="same byte, two views"><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note>A <code>char</code> holds the character&apos;s code, not a picture of it. <code>%c</code> prints the character, <code>%d</code> prints the number, and you can do arithmetic on it: <code>&apos;A&apos; + 1</code> is <code>&apos;B&apos;</code>, and <code>&apos;7&apos; - &apos;0&apos;</code> is 7. Single quotes make a character; double quotes make a string.</Note>
    </Card>
  );
}

function InitAssign() {
  const [init, setInit] = useState(true), [a0, setA0] = useState(5), [a1, setA1] = useState(9);
  const rows: ReactNode[][] = [
    [<code key="c">{init ? `int a = ${a0};` : 'int a;'}</code>, init ? String(a0) : '? (leftover bytes)', '(not yet)'],
    [<code key="c">int b = a;</code>, init ? String(a0) : '?', init ? String(a0) : '? (copied garbage)'],
    [<code key="c">a = {a1};</code>, String(a1), init ? String(a0) : '?'],
  ];
  return (
    <Card n={7} title={<>Initialization vs Assignment (<code>int a = 5;</code>, <code>a = 9;</code>)</>} badge="copy, not link">
      <Controls>
        <Ctrl><input type="checkbox" checked={init} onChange={e => setInit(e.target.checked)} /><b>initialize a</b></Ctrl>
        <Ctrl label="first value:"><input type="number" value={a0} onChange={e => setA0(clampInt(num(e.target.value)))} /></Ctrl>
        <Ctrl label="later value:"><input type="number" value={a1} onChange={e => setA1(clampInt(num(e.target.value)))} /></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={init ? 'initialized' : 'no initializer'}>
          <Code src={`${init ? `int a = ${a0};      // initialization` : 'int a;          // declared, never given a value'}\nint b = a;      // b gets a copy\na = ${a1};          // assignment\nprintf("a=%d b=%d\\n", a, b);`} />
          <div style={{ marginTop: 10 }}><Cheat head={['After line', 'a', 'b']} rows={rows} /></div>
        </Panel>
        <Panel title="stdout Output" aside="b keeps the old copy">
          {init ? <Out ret={`returned ${`a=${a1} b=${a0}\n`.length} bytes`}>{`a=${a1} b=${a0}`}</Out> : <Out head="no reliable output" ret="undefined">?</Out>}
        </Panel>
      </Grid2>
      {init
        ? <Note><code>int b = a;</code> copies the value at that moment. Changing <code>a</code> later does not touch <code>b</code>: the two boxes are not linked.</Note>
        : <Note warn>A local variable with no initializer is <b>not</b> 0. It holds whatever bytes were already there, and reading it is undefined behaviour, so there is no output to show. Only globals and <code>static</code> variables start at 0.</Note>}
    </Card>
  );
}

function ConstLit() {
  const [v, setV] = useState(65), [form, setForm] = useState('hex'), [modify, setModify] = useState(false);
  const lit = form === 'dec' ? String(v) : form === 'hex' ? '0x' + v.toString(16) : form === 'oct' ? '0' + v.toString(8) : charLit(v);
  return (
    <Card n={8} title={<>Literals &amp; <code>const</code> (<code>42</code>, <code>0x2a</code>, <code>052</code>, <code>&apos;*&apos;</code>)</>} badge="read-only after init" tone="green">
      <Controls>
        <Ctrl label="value:"><input type="range" min={32} max={126} value={v} onChange={e => setV(+e.target.value)} /><span className="mono">{v}</span></Ctrl>
        <Ctrl label="write it as:"><select value={form} onChange={e => setForm(e.target.value)}>
          <option value="dec">decimal</option><option value="hex">hex 0x</option><option value="oct">octal 0</option><option value="chr">char &apos; &apos;</option></select></Ctrl>
        <Ctrl><input type="checkbox" checked={modify} onChange={e => setModify(e.target.checked)} /><b>try LIMIT = 5;</b></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[[String(v), 'Decimal', ''], ['0x' + v.toString(16), 'Hex', 'blue'], ['0' + v.toString(8), 'Octal', 'amber'], [charLit(v), 'Char', 'pink']].map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="four spellings, one value">
          <Code src={`const int LIMIT = ${lit};\n${modify ? 'LIMIT = 5;      // not allowed\n' : ''}printf("%d %x %o %c\\n", LIMIT, LIMIT, LIMIT, LIMIT);`} />
        </Panel>
        <Panel title={modify ? 'gcc Output' : 'stdout Output'} aside={modify ? 'rejected at compile time' : '%d %x %o %c'}>
          {modify ? <Out head="gcc -Wall" ret="compile error">{"error: assignment of read-only variable 'LIMIT'"}</Out>
            : <Out>{`${v} ${v.toString(16)} ${v.toString(8)} ${String.fromCharCode(v)}`}</Out>}
        </Panel>
      </Grid2>
      <Note>A <b>literal</b> is a value written straight into the code. A leading <code>0</code> means octal, so <code>010</code> is 8, not 10. <code>const</code> makes a variable read-only: the compiler refuses any later assignment to it.</Note>
    </Card>
  );
}

function Sizeof() {
  const T: [string, number][] = [['char', 1], ['short', 2], ['int', 4], ['long', 8], ['float', 4], ['double', 8]];
  const [ti, setTi] = useState(2), [n, setN] = useState(5);
  const [t, b] = T[ti];
  const out = `${b}\n${b * n}\n${n}\n4 8`;
  return (
    <Card n={9} title={<>Measuring With <code>sizeof</code> (<code>sizeof(type)</code>, <code>sizeof x</code>, <code>%zu</code>)</>} badge="compile-time, size_t">
      <Controls>
        <Ctrl label="element type:"><select value={ti} onChange={e => setTi(+e.target.value)}>{T.map(([k], i) => <option key={k} value={i}>{k}</option>)}</select></Ctrl>
        <Ctrl label="N:"><input type="range" min={1} max={12} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="sizeof gives bytes">
          <Code src={`${t} arr[${n}];\nprintf("%zu\\n", sizeof(${t}));\nprintf("%zu\\n", sizeof arr);\nprintf("%zu\\n", sizeof arr / sizeof arr[0]);\nprintf("%zu %zu\\n", sizeof('A'), sizeof(int *));`} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>{Array.from({ length: n }, (_, i) => (
            <div key={i} className="ig-byte hot" style={{ minWidth: 30 + b * 9 }}><div className="ch">arr[{i}]</div><div className="hx">+{i * b}</div></div>))}</div>
        </Panel>
        <Panel title="stdout Output" aside="%zu for size_t"><Out ret={`${n} × ${b} = ${n * b} bytes`}>{out}</Out></Panel>
      </Grid2>
      <Note><code>sizeof</code> is worked out by the compiler from the type; it never reads the variable. Print it with <code>%zu</code>. <code>sizeof arr / sizeof arr[0]</code> counts the elements, but only where <code>arr</code> is a real array, not a pointer. In C, <code>sizeof(&apos;A&apos;)</code> is 4 because a character literal has type <code>int</code>.</Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('char'), '1', '-128 .. 127', c('%c / %d'), <>Holds a code: {c("'A'")} is 65.</>],
    [c('short'), '2', '-32768 .. 32767', c('%hd / %d'), 'Promoted to int when passed to printf.'],
    [c('int'), '4', '-2147483648 .. 2147483647', c('%d'), 'The default whole-number type.'],
    [c('unsigned int'), '4', '0 .. 4294967295', c('%u'), 'Out-of-range values wrap around.'],
    [c('long'), '8', <>about ±9.2 × 10<sup>18</sup></>, c('%ld'), '4 bytes on 64-bit Windows.'],
    [c('long long'), '8', <>about ±9.2 × 10<sup>18</sup></>, c('%lld'), '64 bits on every platform.'],
    [c('float'), '4', '~7 significant digits', c('%f'), <>Becomes {c('double')} inside printf.</>],
    [c('double'), '8', '~15 to 16 significant digits', <>{c('%f')} / {c('%lf')}</>, <>{c('0.1')} is stored as an approximation.</>],
    [c('const int X = 5;'), '4', '(same as int)', c('%d'), 'Assigning to X later is a compile error.'],
    [c('sizeof(x)'), '-', <>a {c('size_t')}</>, c('%zu'), 'Computed at compile time.'],
    [c('int x;'), '4', '(indeterminate)', '-', 'Not 0. Initialize before reading.'],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="x86-64 Linux, gcc" tone="green">
      <Cheat head={['Declaration', 'Bytes', 'Range', 'printf', 'Gotcha']} rows={rows} />
    </Card>
  );
}
