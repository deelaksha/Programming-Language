'use client';
import { useState } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, num } from './kit';

/* Pointers: & and *, pointer types, arithmetic, arrays, pointer to pointer, NULL, functions and const. */
export default function PointersGuide() {
  return (
    <Guide nav={['Anatomy', 'Dereference', 'Types & Sizes', 'Arithmetic', 'Arrays', 'Pointer to Pointer', 'NULL', 'Functions', 'const', 'Cheat Sheet']}>
      <Anatomy /><Deref /><Types /><Arith /><Arrays /><PtrPtr /><Null /><Funcs /><Const /><CheatSheet />
    </Guide>
  );
}

const BASE = 0x7ffd1000;
const ad = (n: number) => '0x' + n.toString(16);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A row of boxes joined by arrows: each box is a variable with its address and value. */
function Chain({ boxes }: { boxes: { name: string; at: number; val: string }[] }) {
  return (
    <div className="ig-path" style={{ marginTop: 10 }}>
      {boxes.map((b, i) => (
        <span key={b.name} style={{ display: 'contents' }}>
          {i > 0 && <span className="ig-arrow">→</span>}
          <div className="ig-box"><b>{b.name} = {b.val}</b><small>at {ad(b.at)}</small></div>
        </span>))}
    </div>
  );
}

const SIZE: Record<string, number> = { char: 1, short: 2, int: 4, long: 8, float: 4, double: 8 };

/** The little-endian bytes of a value of type t. */
function leBytes(t: string, v: number): number[] {
  const dv = new DataView(new ArrayBuffer(8));
  if (t === 'double') dv.setFloat64(0, v, true);
  else if (t === 'float') dv.setFloat32(0, v, true);
  else if (t === 'long') dv.setBigInt64(0, BigInt(v), true);
  else dv.setInt32(0, v, true);
  return Array.from({ length: SIZE[t] }, (_, i) => dv.getUint8(i));
}
const hx2 = (b: number) => '0x' + b.toString(16).padStart(2, '0');

function Anatomy() {
  const [x, setX] = useState(10);
  const out = `x  = ${x}\n&x = ${ad(BASE)}\np  = ${ad(BASE)}\n*p = ${x}\n`;
  return (
    <Card n={1} title={<>The Anatomy of a Pointer (<code>int *p = &amp;x;</code>)</>} badge="& gives an address, * follows it" tone="green">
      <Controls>
        <Ctrl label="int x:"><input type="range" min={-100} max={100} value={clamp(x, -100, 100)} onChange={e => setX(+e.target.value)} />
          <input type="number" value={x} onChange={e => setX(clamp(num(e.target.value), -99999, 99999))} /></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[['int', 'Pointee type', 'blue'], ['*', 'Is a pointer', 'pink'], ['p', 'Name', ''], ['=', 'Initialise', ''], ['&x', 'Address of x', 'amber']].map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="declare, then use">
          <Code src={`int x = ${x};\nint *p = &x;      // p holds the address of x\n\nprintf("x  = %d\\n", x);\nprintf("&x = %p\\n", (void *)&x);\nprintf("p  = %p\\n", (void *)p);\nprintf("*p = %d\\n", *p);  // the int at that address`} />
          <Chain boxes={[{ name: 'p', at: BASE + 8, val: ad(BASE) }, { name: 'x', at: BASE, val: String(x) }]} />
        </Panel>
        <Panel title="stdout Output" aside="example addresses"><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Note>In a declaration, <code>*</code> means &quot;p is a pointer&quot;. In an expression, <code>*p</code> means &quot;the object p points to&quot;. The addresses on this page are examples; a real run prints different ones, such as <code>0x7ffc8a2e4b5c</code>.</Note>
    </Card>
  );
}

const OPS: Record<string, (x: number, v: number) => [number, number]> = {
  '*p = v;': (_x, v) => [v, 0], '*p += v;': (x, v) => [x + v, 0], '(*p)++;': x => [x + 1, 0], '*p++;': x => [x, 1],
};

function Deref() {
  const [x, setX] = useState(10), [v, setV] = useState(5), [op, setOp] = useState('*p = v;');
  const [nx, moved] = OPS[op](x, v);
  const out = `x = ${nx}\np - &x = ${moved}\n`;
  return (
    <Card n={2} title={<>Reading and Writing Through a Pointer (<code>*p</code>, <code>*p = v</code>, <code>(*p)++</code>)</>} badge="*p IS x">
      <Controls>
        <Ctrl label="int x:"><input type="range" min={-50} max={50} value={x} onChange={e => setX(+e.target.value)} /><span className="mono">{x}</span></Ctrl>
        <Ctrl label="v:"><input type="range" min={-50} max={50} value={v} onChange={e => setV(+e.target.value)} /><span className="mono">{v}</span></Ctrl>
        <Ctrl label="statement:"><select value={op} onChange={e => setOp(e.target.value)}>{Object.keys(OPS).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="x is never named in the write">
          <Code src={`int x = ${x}${op.includes('v') ? `, v = ${v}` : ''};\nint *p = &x;\n${op}${op === '*p++;' ? '            // moves p, x untouched' : ''}\n\nprintf("x = %d\\n", x);\nprintf("p - &x = %td\\n", p - &x);`} />
          <Chain boxes={[{ name: 'p', at: BASE + 8, val: ad(BASE + 4 * moved) }, { name: 'x', at: BASE, val: String(nx) }]} />
        </Panel>
        <Panel title="stdout Output" aside="after the statement"><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      {op === '*p++;'
        ? <Note warn><code>*p++</code> parses as <code>*(p++)</code>: it moves the pointer and throws the value away (gcc warns &quot;value computed is not used&quot;). p now points one past x, so reading <code>*p</code> would be undefined behaviour. Write <code>(*p)++</code> to add 1 to x.</Note>
        : <Note>After <code>int *p = &amp;x;</code>, the expression <code>*p</code> names x itself, so assigning to <code>*p</code> changes x. Watch the precedence: <code>*p++</code> is not <code>(*p)++</code>.</Note>}
    </Card>
  );
}

function Types() {
  const [t, setT] = useState('double'), [iv, setIv] = useState(42), [fq, setFq] = useState(10), [cc, setCc] = useState(65);
  const isF = t === 'float' || t === 'double', isC = t === 'char';
  const val = isC ? cc : isF ? fq / 4 : t === 'short' ? clamp(iv, -32768, 32767) : iv;
  const lit = isC ? `'${String.fromCharCode(cc)}'` : isF ? (Number.isInteger(val) ? val + '.0' : String(val)) + (t === 'float' ? 'f' : '') : String(val);
  const fmt = isC ? '%c' : isF ? '%f' : t === 'short' ? '%hd' : t === 'long' ? '%ld' : '%d';
  const shown = isC ? String.fromCharCode(cc) : isF ? val.toFixed(6) : String(val);
  const out = `sizeof p  = 8\nsizeof *p = ${SIZE[t]}\n*p = ${shown}\n`;
  const bytes = leBytes(t, val);
  return (
    <Card n={3} title={<>Pointer Types and Sizes (<code>char *</code>, <code>int *</code>, <code>double *</code>)</>} badge="every pointer is 8 bytes" tone="pink">
      <Controls>
        <Ctrl label="type:"><select value={t} onChange={e => setT(e.target.value)}>{Object.keys(SIZE).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
        {isC ? <Ctrl label="char x:"><input type="range" min={65} max={90} value={cc} onChange={e => setCc(+e.target.value)} /><span className="mono">&apos;{String.fromCharCode(cc)}&apos;</span></Ctrl>
          : isF ? <Ctrl label={`${t} x:`}><input type="range" min={-40} max={40} value={fq} onChange={e => setFq(+e.target.value)} /><span className="mono">{val}</span></Ctrl>
            : <Ctrl label={`${t} x:`}><input type="range" min={-300} max={300} value={iv} onChange={e => setIv(+e.target.value)} /><span className="mono">{val}</span></Ctrl>}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="the type says how many bytes *p reads">
          <Code src={`${t} x = ${lit};\n${t} *p = &x;\n\nprintf("sizeof p  = %zu\\n", sizeof p);\nprintf("sizeof *p = %zu\\n", sizeof *p);\nprintf("*p = ${fmt}\\n", *p);`} />
          <div className="ig-mem"><div className="ig-mem-meta"><span style={{ color: 'var(--soft)' }}>{ad(BASE)} ({SIZE[t]} byte{SIZE[t] > 1 ? 's' : ''}, little-endian)</span><span style={{ color: 'var(--blue)' }}>{t} x</span></div>
            <div className="ig-bytes">{bytes.map((b, i) => <div key={i} className="ig-byte hot"><div className="ch">{hx2(b)}</div><div className="hx">+{i}</div></div>)}</div></div>
        </Panel>
        <Panel title="stdout Output" aside={`${t} *`}><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Note>On x86-64 Linux every object pointer is 8 bytes, whatever it points to. The pointee type tells <code>*p</code> how many bytes to read and how to decode them: 1 for <code>char</code>, 4 for <code>int</code>, 8 for <code>double</code>.</Note>
    </Card>
  );
}

const ARR: Record<string, { vals: string[]; fmt: string; show: (i: number) => string }> = {
  char: { vals: ["'A'", "'B'", "'C'", "'D'", "'E'"], fmt: '%c', show: i => 'ABCDE'[i] },
  short: { vals: ['10', '20', '30', '40', '50'], fmt: '%hd', show: i => String((i + 1) * 10) },
  int: { vals: ['10', '20', '30', '40', '50'], fmt: '%d', show: i => String((i + 1) * 10) },
  long: { vals: ['10', '20', '30', '40', '50'], fmt: '%ld', show: i => String((i + 1) * 10) },
  double: { vals: ['1.5', '2.5', '3.5', '4.5', '5.5'], fmt: '%f', show: i => (i + 1.5).toFixed(6) },
};

function Arith() {
  const [t, setT] = useState('int'), [k, setK] = useState(3);
  const sz = SIZE[t], a = ARR[t];
  const out = `p = ${ad(BASE)}\nq = ${ad(BASE + k * sz)}\nq - p = ${k}\nbytes apart = ${k * sz}\n*q = ${a.show(k)}\n`;
  return (
    <Card n={4} title={<>Pointer Arithmetic (<code>p + k</code>, <code>p++</code>, <code>q - p</code>)</>} badge="k × sizeof(*p) bytes">
      <Controls>
        <Ctrl label="element type:"><select value={t} onChange={e => setT(e.target.value)}>{Object.keys(ARR).map(x => <option key={x}>{x}</option>)}</select></Ctrl>
        <Ctrl label="k:"><input type="range" min={0} max={4} value={k} onChange={e => setK(+e.target.value)} /><span className="mono">{k}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="p + k moves k elements">
          <Code src={`${t} a[5] = {${a.vals.join(', ')}};\n${t} *p = a;\n${t} *q = p + ${k};\n\nprintf("p = %p\\n", (void *)p);\nprintf("q = %p\\n", (void *)q);\nprintf("q - p = %td\\n", q - p);\nprintf("bytes apart = %td\\n", (char *)q - (char *)p);\nprintf("*q = ${a.fmt}\\n", *q);`} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {a.vals.map((v, i) => <div key={i} className={`ig-byte ${i === k ? 'hot' : ''}`}><div className="ch">{v}</div><div className="hx">+{i * sz}</div></div>)}
            <div className="ig-byte null"><div className="ch">end</div><div className="hx">+{5 * sz}</div></div>
          </div>
        </Panel>
        <Panel title="stdout Output" aside={`${k} × ${sz} = ${k * sz} bytes`}><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Note>The compiler scales <code>k</code> by the element size, so <code>q - p</code> counts elements and only a <code>char *</code> counts bytes. <code>a + 5</code> (one past the end) may be computed and compared but not dereferenced; going further, or below <code>a</code>, is undefined behaviour.</Note>
    </Card>
  );
}

function Arrays() {
  const [n, setN] = useState(5), [iRaw, setI] = useState(2);
  const i = Math.min(iRaw, n - 1), v = (i + 1) * 10;
  const init = Array.from({ length: n }, (_, j) => (j + 1) * 10).join(', ');
  const out = `a[${i}]     = ${v}\n*(a + ${i}) = ${v}\np[${i}]     = ${v}\nsizeof a = ${4 * n}\nsizeof p = 8\n`;
  return (
    <Card n={5} title={<>Arrays and Pointers (<code>a[i]</code>, <code>*(a + i)</code>, <code>p[i]</code>)</>} badge="a decays to &a[0]" tone="green">
      <Controls>
        <Ctrl label="length N:"><input type="range" min={2} max={8} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
        <Ctrl label="index i:"><input type="range" min={0} max={n - 1} value={i} onChange={e => setI(+e.target.value)} /><span className="mono">{i}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="three spellings, one access">
          <Code src={`int a[${n}] = {${init}};\nint *p = a;          // same as p = &a[0]\n\nprintf("a[${i}]     = %d\\n", a[${i}]);\nprintf("*(a + ${i}) = %d\\n", *(a + ${i}));\nprintf("p[${i}]     = %d\\n", p[${i}]);\nprintf("sizeof a = %zu\\n", sizeof a);\nprintf("sizeof p = %zu\\n", sizeof p);`} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {Array.from({ length: n }, (_, j) => <div key={j} className={`ig-byte ${j === i ? 'hot' : ''}`}><div className="ch">{(j + 1) * 10}</div><div className="hx">a[{j}]</div></div>)}
          </div>
        </Panel>
        <Panel title="stdout Output" aside="sizeof differs"><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Note>In most expressions an array name turns into a pointer to its first element, and <code>a[i]</code> is defined as <code>*(a + i)</code>. The exception is <code>sizeof</code>: <code>sizeof a</code> is the whole array ({n} × 4 bytes) but <code>sizeof p</code> is just the pointer (8).</Note>
    </Card>
  );
}

function PtrPtr() {
  const [v, setV] = useState(99), [re, setRe] = useState(false);
  const x = re ? 10 : v, y = re ? v : 20;
  const out = `x = ${x}, y = ${y}\n*p = ${v}, **pp = ${v}\npp = ${ad(BASE + 16)}, *pp = ${ad(re ? BASE + 4 : BASE)}\n`;
  return (
    <Card n={6} title={<>Pointer to Pointer (<code>int **pp</code>, <code>*pp</code>, <code>**pp</code>)</>} badge="two arrows">
      <Controls>
        <Ctrl label="**pp = "><input type="number" value={v} onChange={e => setV(clamp(num(e.target.value), -99999, 99999))} /></Ctrl>
        <Ctrl><input type="checkbox" checked={re} onChange={e => setRe(e.target.checked)} /><b>*pp = &amp;y first</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="* once: p, * twice: the int">
          <Code src={`int x = 10, y = 20;\nint *p = &x;\nint **pp = &p;       // address of the pointer\n${re ? '*pp = &y;            // changes p itself\n' : ''}**pp = ${v};\n\nprintf("x = %d, y = %d\\n", x, y);\nprintf("*p = %d, **pp = %d\\n", *p, **pp);\nprintf("pp = %p, *pp = %p\\n", (void *)pp, (void *)*pp);`} />
          <Chain boxes={[{ name: 'pp', at: BASE + 16, val: ad(BASE + 8) }, { name: 'p', at: BASE + 8, val: ad(re ? BASE + 4 : BASE) }, { name: re ? 'y' : 'x', at: re ? BASE + 4 : BASE, val: String(v) }]} />
        </Panel>
        <Panel title="stdout Output" aside="example addresses"><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Note>A pointer is a variable too, so it has an address of its own. <code>*pp</code> is p; <code>**pp</code> is the int p points to. Functions take an <code>int **</code> when they must change the caller&apos;s pointer, for example to hand back a new allocation.</Note>
    </Card>
  );
}

function Null() {
  const [set, setSet] = useState(false), [check, setCheck] = useState(true);
  const ub = !set && !check;
  const out = set ? `p = ${ad(BASE)}\n*p = 42\n` : 'p = (nil)\np points nowhere\n';
  const body = check ? `if (p != NULL)\n    printf("*p = %d\\n", *p);\nelse\n    printf("p points nowhere\\n");` : `printf("*p = %d\\n", *p);   // no check`;
  return (
    <Card n={7} title={<>The Null Pointer (<code>NULL</code>, <code>if (p != NULL)</code>)</>} badge="points to no object" tone="pink">
      <Controls>
        <Ctrl><input type="checkbox" checked={set} onChange={e => setSet(e.target.checked)} /><b>p = &amp;x</b></Ctrl>
        <Ctrl><input type="checkbox" checked={check} onChange={e => setCheck(e.target.checked)} /><b>check before *p</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="test, then dereference">
          <Code src={`int x = 42;\nint *p = ${set ? '&x' : 'NULL'};\n\nprintf("p = %p\\n", (void *)p);\n${body}`} />
          <Chain boxes={[{ name: 'p', at: BASE + 8, val: set ? ad(BASE) : 'NULL' }, ...(set ? [{ name: 'x', at: BASE, val: '42' }] : [])]} />
        </Panel>
        <Panel title="stdout Output" aside="glibc prints NULL as (nil)">
          {ub ? <Out head="no defined output" ret="undefined behaviour">{'(see the note below)'}</Out> : <Out ret="exit status 0">{(check || set) ? out : ''}</Out>}
        </Panel>
      </Grid2>
      {ub ? <Note warn>Dereferencing a null pointer is undefined behaviour. On Linux page 0 is never mapped, so the program usually dies with SIGSEGV after the first line, but the compiler is allowed to assume it never happens.</Note>
        : <Note><code>NULL</code> means &quot;points nowhere on purpose&quot;. Initialise a pointer to <code>NULL</code> when you have nothing better, and test it before every <code>*p</code>. <code>if (p)</code> is the same test as <code>if (p != NULL)</code>.</Note>}
    </Card>
  );
}

function Funcs() {
  const [mode, setMode] = useState('pointer'), [a, setA] = useState(3), [b, setB] = useState(7);
  const src = mode === 'value'
    ? `void set(int n) {\n    n = 100;         // changes the copy only\n}\n\nint main(void) {\n    int a = ${a};\n    set(a);\n    printf("a = %d\\n", a);\n    return 0;\n}`
    : mode === 'pointer'
      ? `void set(int *n) {\n    *n = 100;        // writes the caller's int\n}\n\nint main(void) {\n    int a = ${a};\n    set(&a);\n    printf("a = %d\\n", a);\n    return 0;\n}`
      : `void swap(int *x, int *y) {\n    int t = *x;\n    *x = *y;\n    *y = t;\n}\n\nint main(void) {\n    int a = ${a}, b = ${b};\n    swap(&a, &b);\n    printf("a = %d, b = %d\\n", a, b);\n    return 0;\n}`;
  const out = mode === 'value' ? `a = ${a}\n` : mode === 'pointer' ? 'a = 100\n' : `a = ${b}, b = ${a}\n`;
  const callee = mode === 'value' ? `set: n = 100 (a copy)` : mode === 'pointer' ? `set: n = ${ad(BASE)}` : `swap: x = ${ad(BASE)}, y = ${ad(BASE + 4)}`;
  return (
    <Card n={8} title={<>Passing Pointers to Functions (<code>f(&amp;a)</code>, <code>swap</code>)</>} badge="C passes by value">
      <Controls>
        <Ctrl label="call:"><select value={mode} onChange={e => setMode(e.target.value)}>
          <option value="value">set(a) by value</option><option value="pointer">set(&amp;a) by pointer</option><option value="swap">swap(&amp;a, &amp;b)</option></select></Ctrl>
        <Ctrl label="a:"><input type="number" value={a} onChange={e => setA(clamp(num(e.target.value), -99999, 99999))} /></Ctrl>
        {mode === 'swap' && <Ctrl label="b:"><input type="number" value={b} onChange={e => setB(clamp(num(e.target.value), -99999, 99999))} /></Ctrl>}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="#include <stdio.h> omitted"><Code src={src} /></Panel>
        <Panel title="stdout Output" aside="what main sees after the call">
          <Out ret="exit status 0">{out}</Out>
          <div className="ig-path" style={{ marginTop: 10 }}>
            <div className="ig-box"><b>main frame</b><small>a at {ad(BASE)}{mode === 'swap' ? `, b at ${ad(BASE + 4)}` : ''}</small></div><span className="ig-arrow">→</span>
            <div className="ig-box"><b>callee frame</b><small>{callee}</small></div>
          </div>
        </Panel>
      </Grid2>
      <Note>Every argument is copied into the callee. Pass the value and the callee changes its own copy; pass the address and the callee can write the caller&apos;s variable through <code>*n</code>. This is how <code>scanf(&quot;%d&quot;, &amp;a)</code> fills <code>a</code>.</Note>
    </Card>
  );
}

const CONSTS: Record<string, { decl: string; w: boolean; r: boolean }> = {
  'int *p': { decl: 'int *p = &x;', w: true, r: true },
  'const int *p': { decl: 'const int *p = &x;', w: false, r: true },
  'int *const p': { decl: 'int *const p = &x;', w: true, r: false },
  'const int *const p': { decl: 'const int *const p = &x;', w: false, r: false },
};

function Const() {
  const [form, setForm] = useState('const int *p'), [wr, setWr] = useState(true), [rp, setRp] = useState(false);
  const f = CONSTS[form];
  const errs = [...(wr && !f.w ? [`error: assignment of read-only location '${f.r ? '*p' : '*(const int *)p'}'`] : []), ...(rp && !f.r ? ["error: assignment of read-only variable 'p'"] : [])];
  const x = wr ? 5 : 1, star = rp ? 2 : x;
  const out = errs.length ? errs.join('\n') + '\n' : `x = ${x}, y = 2, *p = ${star}\n`;
  return (
    <Card n={9} title={<>const and Pointers (<code>const int *p</code>, <code>int *const p</code>)</>} badge="read right to left" tone="green">
      <Controls>
        <Ctrl label="declaration:"><select value={form} onChange={e => setForm(e.target.value)}>{Object.keys(CONSTS).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
        <Ctrl><input type="checkbox" checked={wr} onChange={e => setWr(e.target.checked)} /><b>*p = 5;</b></Ctrl>
        <Ctrl><input type="checkbox" checked={rp} onChange={e => setRp(e.target.checked)} /><b>p = &amp;y;</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={`pointee ${f.w ? 'writable' : 'locked'}, pointer ${f.r ? 'movable' : 'locked'}`}>
          <Code src={`int x = 1, y = 2;\n${f.decl}\n${wr ? '*p = 5;           // write the pointee\n' : ''}${rp ? 'p = &y;           // re-point\n' : ''}printf("x = %d, y = %d, *p = %d\\n", x, y, *p);`} />
        </Panel>
        <Panel title={errs.length ? 'gcc Output' : 'stdout Output'} aside={errs.length ? 'does not compile' : 'compiles and runs'}>
          <Out head={errs.length ? 'gcc' : 'stdout'} ret={errs.length ? 'compile error' : 'exit status 0'}>{out}</Out>
        </Panel>
      </Grid2>
      <Note>Read the declaration from the name outwards: <code>const int *p</code> is a pointer to a const int (no <code>*p = ...</code>); <code>int *const p</code> is a const pointer (no <code>p = ...</code>). const on the pointee only blocks writes through p: x can still change through its own name.</Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: React.ReactNode[][] = [
    [c('int *p;'), 'Declare a pointer to int', <>{c('int *p, n;')} makes n a plain {c('int')}.</>],
    [c('p = &x;'), 'Store the address of x', <>Only an lvalue has an address: {c('&5')} does not compile.</>],
    [c('*p'), 'The object p points to', 'Uninitialised, NULL or freed p: undefined behaviour.'],
    [c('(*p)++'), 'Add 1 to the pointee', <>{c('*p++')} moves p instead.</>],
    [c('p + k'), 'Move k elements', <>Scaled by {c('sizeof *p')}; stay within the array or one past it.</>],
    [c('q - p'), <>Elements between, as {c('ptrdiff_t')}</>, <>Print with {c('%td')}; both must point into the same array.</>],
    [<>{c('a[i]')} / {c('*(a + i)')}</>, 'Same access', <>{c('sizeof a')} is the array, {c('sizeof p')} is 8.</>],
    [c('int **pp = &p;'), 'Pointer to a pointer', <>{c('*pp')} is p, {c('**pp')} is the int.</>],
    [c('p = NULL;'), 'Points nowhere', <>Test {c('if (p != NULL)')} before {c('*p')}; {c('%p')} prints {c('(nil)')} in glibc.</>],
    [c('f(&x)'), 'Let f change x', <>Inside f, write {c('*param = ...')}.</>],
    [c('const int *p'), 'Pointee read-only through p', <>{c('p = &y')} is fine, {c('*p = 1')} is not.</>],
    [c('int *const p'), 'Pointer itself fixed', <>{c('*p = 1')} is fine, {c('p = &y')} is not.</>],
    [c('%p'), 'Print an address', <>Cast first: {c('(void *)p')}.</>],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="pointer syntax" tone="green">
      <Cheat head={['Syntax', 'Meaning', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
