'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, hex32 } from './kit';

/* Arrays as stacked live cards. Each card's C and stdout come from a pure model below. */
export default function ArraysGuide() {
  return (
    <Guide nav={['Anatomy', 'Initialisers', 'Designated', 'Indexing', 'sizeof', 'Count & Loop', '2D Arrays', 'Passing', 'Out of Bounds', 'Cheat Sheet']}>
      <Anatomy /><Inits /><Designated /><Indexing /><Sizeof /><Traverse /><TwoD /><Decay /><Bounds /><CheatSheet />
    </Guide>
  );
}

type Model = { src: string; out: string | null };
const BASE = 0x7ffd1000;
const addr = (off: number) => hex32(BASE + off);

/** Element types used across cards: size in bytes, a sample value for index i, its C literal and printf spec. */
const TYPES = {
  char: { size: 1, spec: '%c', lit: (i: number) => `'${String.fromCharCode(97 + i)}'`, show: (i: number) => String.fromCharCode(97 + i) },
  short: { size: 2, spec: '%d', lit: (i: number) => String((i + 1) * 10), show: (i: number) => String((i + 1) * 10) },
  int: { size: 4, spec: '%d', lit: (i: number) => String((i + 1) * 10), show: (i: number) => String((i + 1) * 10) },
  long: { size: 8, spec: '%ld', lit: (i: number) => String((i + 1) * 10), show: (i: number) => String((i + 1) * 10) },
  double: { size: 8, spec: '%.1f', lit: (i: number) => ((i + 1) * 1.5).toFixed(1), show: (i: number) => ((i + 1) * 1.5).toFixed(1) },
};
type TName = keyof typeof TYPES;
const TypeSelect = ({ v, set }: { v: TName; set: (t: TName) => void }) => (
  <Ctrl label="type:"><select value={v} onChange={e => set(e.target.value as TName)}>{Object.keys(TYPES).map(t => <option key={t} value={t}>{t}</option>)}</select></Ctrl>
);

const RESERVED = new Set('auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while main printf'.split(' '));
const ident = (s: string, d: string) => /^[A-Za-z_]\w{0,15}$/.test(s) && !RESERVED.has(s) ? s : d;

export function anatomyModel(t: TName, name: string, n: number): Model {
  return {
    src: `${t} ${name}[${n}];\nprintf("%zu elements, %zu bytes\\n",\n       sizeof ${name} / sizeof ${name}[0], sizeof ${name});`,
    out: `${n} elements, ${n * TYPES[t].size} bytes\n`,
  };
}

function Anatomy() {
  const [t, setT] = useState<TName>('int'), [raw, setRaw] = useState('scores'), [n, setN] = useState(5);
  const name = ident(raw, 'a'), size = TYPES[t].size;
  const m = anatomyModel(t, name, n);
  return (
    <Card n={1} title={<>The Anatomy of an Array (<code>type name[size];</code>)</>} badge="contiguous, index from 0" tone="green">
      <Controls>
        <TypeSelect v={t} set={setT} />
        <Ctrl label="name:"><input type="text" maxLength={16} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        <Ctrl label="size:"><input type="range" min={1} max={8} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[[t, 'Element type', 'blue'], [name, 'Name', ''], [`[${n}]`, 'Size (constant)', 'amber'], [';', 'No initialiser', 'pink']].map(([tok, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{tok}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="size is fixed forever">
          <Code src={m.src} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {Array.from({ length: n }, (_, i) => <div key={i} className="ig-byte"><div className="ch">{name}[{i}]</div><div className="hx">+{i * size}</div></div>)}
          </div>
        </Panel>
        <Panel title="stdout Output" aside={`${n} × ${size} bytes`}><Out ret={`${n * size} bytes reserved`}>{m.out}</Out></Panel>
      </Grid2>
      <Note>An array is a row of same-type boxes, side by side with no gaps. The size must be known when the array is created and never changes. Without an initialiser, a local array holds garbage until you write to it.</Note>
    </Card>
  );
}

export function initModel(n: number, k: number, unsized: boolean, zero: boolean): Model & { vals: number[]; listed: number } {
  const listed = zero ? 1 : k;
  const size = unsized ? listed : n;
  const lits = zero ? [0] : Array.from({ length: k }, (_, i) => (i + 1) * 10);
  const vals = Array.from({ length: size }, (_, i) => i < lits.length ? lits[i] : 0);
  return {
    src: `int a[${unsized ? '' : n}] = {${lits.join(', ')}};\nfor (int i = 0; i < ${size}; i++)\n    printf("a[%d] = %d\\n", i, a[i]);`,
    out: vals.map((v, i) => `a[${i}] = ${v}\n`).join(''),
    vals, listed,
  };
}

function Inits() {
  const [n, setN] = useState(5), [k, setK] = useState(2), [unsized, setU] = useState(false), [zero, setZero] = useState(false);
  const kk = unsized ? k : Math.min(k, n);
  const m = initModel(n, kk, unsized, zero);
  return (
    <Card n={2} title={<>Initialisers (<code>= {'{1, 2, 3}'}</code>, partial, <code>{'{0}'}</code>, <code>[]</code>)</>} badge="missing elements become 0">
      <Controls>
        <Ctrl label="size:"><input type="range" min={1} max={8} value={n} disabled={unsized} onChange={e => setN(+e.target.value)} /><span className="mono">{unsized ? '-' : n}</span></Ctrl>
        <Ctrl label="values listed:"><input type="range" min={1} max={unsized ? 8 : n} value={kk} disabled={zero} onChange={e => setK(+e.target.value)} /><span className="mono">{zero ? 1 : kk}</span></Ctrl>
        <Ctrl><input type="checkbox" checked={unsized} onChange={e => setU(e.target.checked)} /><b>omit size: a[]</b></Ctrl>
        <Ctrl><input type="checkbox" checked={zero} onChange={e => setZero(e.target.checked)} /><b>write {'{0}'}</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="brace list">
          <Code src={m.src} />
        </Panel>
        <Panel title="stdout Output" aside="green = listed, amber = filled"><Out ret={`${m.vals.length} elements`}>{m.out}</Out>
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {m.vals.map((v, i) => <div key={i} className={`ig-byte ${i < m.listed ? 'hot' : 'ig-g3-fill'}`}><div className="ch">{v}</div><div className="hx">[{i}]</div></div>)}
          </div>
        </Panel>
      </Grid2>
      <Note>List fewer values than the size and the rest are set to 0, so <code>int a[100] = {'{0}'};</code> zeroes all 100. With <code>a[]</code> the compiler counts the values for you. Listing more values than the size is a mistake: GCC warns and drops the extras.</Note>
    </Card>
  );
}

export function designatedModel(n: number, p: number, q: number, extra: boolean): Model & { vals: number[]; set: Set<number> } {
  const vals = Array(n).fill(0) as number[], set = new Set<number>();
  vals[p] = 7; set.add(p);
  vals[q] = 9; set.add(q);
  const useExtra = extra && q + 1 < n;
  if (useExtra) { vals[q + 1] = 4; set.add(q + 1); }
  return {
    src: `int a[${n}] = {[${p}] = 7, [${q}] = 9${useExtra ? ', 4' : ''}};\nfor (int i = 0; i < ${n}; i++)\n    printf("%d ", a[i]);\nprintf("\\n");`,
    out: vals.join(' ') + ' \n', vals, set,
  };
}

function Designated() {
  const [n, setN] = useState(6), [p, setP] = useState(1), [q, setQ] = useState(3), [extra, setExtra] = useState(true);
  const pp = Math.min(p, n - 1), qq = Math.min(q, n - 1);
  const m = designatedModel(n, pp, qq, extra);
  return (
    <Card n={3} title={<>Designated Initialisers (<code>{'{[2] = 7}'}</code>)</>} badge="C99: pick the index" tone="pink">
      <Controls>
        <Ctrl label="size:"><input type="range" min={2} max={8} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
        <Ctrl label="[p] = 7:"><input type="range" min={0} max={n - 1} value={pp} onChange={e => setP(+e.target.value)} /><span className="mono">{pp}</span></Ctrl>
        <Ctrl label="[q] = 9:"><input type="range" min={0} max={n - 1} value={qq} onChange={e => setQ(+e.target.value)} /><span className="mono">{qq}</span></Ctrl>
        <Ctrl><input type="checkbox" checked={extra} onChange={e => setExtra(e.target.checked)} /><b>then a plain 4</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="index = value">
          <Code src={m.src} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {m.vals.map((v, i) => <div key={i} className={`ig-byte ${m.set.has(i) ? 'hot' : 'ig-g3-fill'}`}><div className="ch">{v}</div><div className="hx">[{i}]</div></div>)}
          </div>
        </Panel>
        <Panel title="stdout Output" aside="unnamed slots are 0"><Out ret={`${n} values`}>{m.out}</Out></Panel>
      </Grid2>
      <Note>A designator <code>[i] =</code> jumps to that index. A plain value after it goes to the next index ({extra && qq + 1 >= n ? 'here there is no room after the last slot, so the 4 is left out' : <>here <code>[{qq + 1}]</code></>}). If two designators name the same index, the later one wins.</Note>
    </Card>
  );
}

export function indexModel(t: TName, i: number): Model {
  const T = TYPES[t];
  return {
    src: `${t} a[5] = {${[0, 1, 2, 3, 4].map(T.lit).join(', ')}};\nint i = ${i};\nprintf("a[%d] = ${T.spec}\\n", i, a[i]);\nprintf("offset = %td bytes\\n", (char *)&a[i] - (char *)a);`,
    out: `a[${i}] = ${T.show(i)}\noffset = ${i * T.size} bytes\n`,
  };
}

function Indexing() {
  const [t, setT] = useState<TName>('int'), [i, setI] = useState(2);
  const T = TYPES[t], m = indexModel(t, i);
  return (
    <Card n={4} title={<>Indexing and Byte Addresses (<code>a[i]</code>, <code>&amp;a[i]</code>)</>} badge="address = base + i × sizeof">
      <Controls>
        <TypeSelect v={t} set={setT} />
        <Ctrl label="i:"><input type="range" min={0} max={4} value={i} onChange={e => setI(+e.target.value)} /><span className="mono">{i}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code & RAM" aside="elements side by side">
          <Code src={m.src} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {[0, 1, 2, 3, 4].map(j => <div key={j} className={`ig-byte ${j === i ? 'hot' : ''}`}><div className="ch">a[{j}] = {T.show(j)}</div><div className="hx">{addr(j * T.size)}</div></div>)}
          </div>
          <div className="ig-mem"><div className="ig-mem-meta"><span style={{ color: 'var(--blue)' }}>&amp;a[{i}]</span><span>{addr(0)} + {i} × {T.size} = {addr(i * T.size)}</span></div></div>
        </Panel>
        <Panel title="stdout Output" aside="offset from a[0]"><Out ret={`a[${i}] is ${i * T.size} bytes in`}>{m.out}</Out></Panel>
      </Grid2>
      <Note>Index <code>i</code> means &quot;skip <code>i</code> elements&quot;, which is <code>i × sizeof(element)</code> bytes. That is why the first index is 0. The addresses are examples; a real run prints different ones, but the gaps between them are always the element size.</Note>
    </Card>
  );
}

export function sizeofModel(t: TName, n: number): Model {
  const s = TYPES[t].size;
  return {
    src: `${t} a[${n}];\nprintf("sizeof a    = %zu\\n", sizeof a);\nprintf("sizeof a[0] = %zu\\n", sizeof a[0]);\nprintf("count       = %zu\\n", sizeof a / sizeof a[0]);`,
    out: `sizeof a    = ${n * s}\nsizeof a[0] = ${s}\ncount       = ${n}\n`,
  };
}

function Sizeof() {
  const [t, setT] = useState<TName>('double'), [n, setN] = useState(4);
  const s = TYPES[t].size, m = sizeofModel(t, n);
  return (
    <Card n={5} title={<>Whole Array vs One Element (<code>sizeof a</code>, <code>sizeof a[0]</code>)</>} badge="count = sizeof a / sizeof a[0]" tone="green">
      <Controls>
        <TypeSelect v={t} set={setT} />
        <Ctrl label="size:"><input type="range" min={1} max={8} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="sizeof is in bytes">
          <Code src={m.src} />
          <div className="ig-tiles" style={{ marginTop: 10 }}>
            <div className="ig-tile"><code style={{ fontWeight: 700, color: 'var(--green-ink)' }}>sizeof a = {n * s}</code>
              <div className="ig-g3-bytebar">{Array.from({ length: n * s }, (_, b) => <span key={b} className={`ig-slot ${b < s ? '' : 'ig-g3-dim'}`} />)}</div>
              <div style={{ fontSize: 12.5, color: 'var(--soft)' }}>{n} elements × {s} bytes; the first {s} {s > 1 ? 'are' : 'is'} <code>a[0]</code></div></div>
          </div>
        </Panel>
        <Panel title="stdout Output" aside="%zu for size_t"><Out ret={`${n} elements`}>{m.out}</Out></Panel>
      </Grid2>
      <Note><code>sizeof a</code> is the whole array in bytes, not the number of elements. Divide by <code>sizeof a[0]</code> to get the count. Print it with <code>%zu</code>, because <code>sizeof</code> gives a <code>size_t</code>.</Note>
    </Card>
  );
}

export function parseVals(raw: string): number[] {
  const v = raw.split(',').map(s => parseInt(s.trim(), 10)).filter(x => !Number.isNaN(x)).slice(0, 8).map(x => Math.max(-9999, Math.min(9999, x)));
  return v.length ? v : [0];
}
export function traverseModel(v: number[]): Model & { rows: { i: number; x: number; sum: number; max: number }[] } {
  let sum = 0, max = v[0];
  const rows = v.map((x, i) => { sum += x; if (x > max) max = x; return { i, x, sum, max }; });
  return {
    src: `int a[] = {${v.join(', ')}};\nsize_t n = sizeof a / sizeof a[0];\nint sum = 0, max = a[0];\nfor (size_t i = 0; i < n; i++) {\n    sum += a[i];\n    if (a[i] > max) max = a[i];\n}\nprintf("n = %zu, sum = %d, max = %d\\n", n, sum, max);`,
    out: `n = ${v.length}, sum = ${sum}, max = ${max}\n`, rows,
  };
}

function Traverse() {
  const [raw, setRaw] = useState('3, 9, 4, 7');
  const v = parseVals(raw), m = traverseModel(v);
  return (
    <Card n={6} title={<>Counting and Looping (<code>for (i = 0; i &lt; n; i++)</code>)</>} badge="i < n, never i <= n">
      <Controls><Ctrl label="values (up to 8):"><input type="text" value={raw} onChange={e => setRaw(e.target.value)} style={{ width: 220 }} /></Ctrl></Controls>
      <Grid2>
        <Panel title="C Code" aside="count computed, not typed"><Code src={m.src} /></Panel>
        <Panel title="stdout Output" aside="one pass over the array"><Out ret={`${v.length} iterations`}>{m.out}</Out>
          <div style={{ marginTop: 10 }}><Cheat head={['i', 'a[i]', 'sum', 'max']} rows={m.rows.map(r => [r.i, r.x, r.sum, r.max].map((x, j) => <code key={j}>{x}</code>))} /></div>
        </Panel>
      </Grid2>
      <Note>Compute <code>n</code> with <code>sizeof</code> in the same scope as the array, then loop with <code>i &lt; n</code>. Writing <code>i &lt;= n</code> reads one element past the end.</Note>
    </Card>
  );
}

export function twoDModel(R: number, C: number, r: number, c: number): Model {
  return {
    src: `int m[${R}][${C}];\nfor (int r = 0; r < ${R}; r++)\n    for (int c = 0; c < ${C}; c++)\n        m[r][c] = r * 10 + c;\nprintf("m[${r}][${c}] = %d\\n", m[${r}][${c}]);\nprintf("offset = %td bytes\\n", (char *)&m[${r}][${c}] - (char *)m);\nprintf("sizeof m = %zu, sizeof m[0] = %zu\\n", sizeof m, sizeof m[0]);`,
    out: `m[${r}][${c}] = ${r * 10 + c}\noffset = ${(r * C + c) * 4} bytes\nsizeof m = ${R * C * 4}, sizeof m[0] = ${C * 4}\n`,
  };
}

function TwoD() {
  const [R, setR] = useState(3), [C, setC] = useState(4), [r0, setRow] = useState(1), [c0, setCol] = useState(2);
  const r = Math.min(r0, R - 1), c = Math.min(c0, C - 1), m = twoDModel(R, C, r, c);
  const flat = r * C + c;
  return (
    <Card n={7} title={<>Two-Dimensional Arrays (<code>int m[rows][cols]</code>)</>} badge="row-major: rows stored one after another" tone="pink">
      <Controls>
        <Ctrl label="rows:"><input type="range" min={1} max={4} value={R} onChange={e => setR(+e.target.value)} /><span className="mono">{R}</span></Ctrl>
        <Ctrl label="cols:"><input type="range" min={1} max={5} value={C} onChange={e => setC(+e.target.value)} /><span className="mono">{C}</span></Ctrl>
        <Ctrl label="r:"><input type="range" min={0} max={R - 1} value={r} onChange={e => setRow(+e.target.value)} /><span className="mono">{r}</span></Ctrl>
        <Ctrl label="c:"><input type="range" min={0} max={C - 1} value={c} onChange={e => setCol(+e.target.value)} /><span className="mono">{c}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="offset = (r × cols + c) × 4"><Code src={m.src} /></Panel>
        <Panel title="stdout Output" aside="int is 4 bytes"><Out ret={`element ${flat} of ${R * C}`}>{m.out}</Out></Panel>
      </Grid2>
      <div className="ig-g3-row">
        <Panel title="As you picture it" aside="m[r][c]">
          <div className="ig-g3-grid" style={{ gridTemplateColumns: `repeat(${C}, minmax(0, 52px))` }}>
            {Array.from({ length: R * C }, (_, k) => <span key={k} className={`ig-g3-gc ${k === flat ? 'hot' : Math.floor(k / C) === r ? 'row' : ''}`}>{Math.floor(k / C) * 10 + k % C}</span>)}
          </div>
        </Panel>
        <Panel title="As it sits in memory" aside="one flat row">
          <div className="ig-bytes">
            {Array.from({ length: R * C }, (_, k) => <div key={k} className={`ig-byte ${k === flat ? 'hot' : ''}`}><div className="ch">{Math.floor(k / C) * 10 + k % C}</div><div className="hx">+{k * 4}</div></div>)}
          </div>
        </Panel>
      </div>
      <Note>A 2D array is an array of rows. All of row 0 comes first, then all of row 1, and so on. <code>m[{r}]</code> is a whole row of {C} ints ({C * 4} bytes), so loop with the row outside and the column inside to walk memory in order.</Note>
    </Card>
  );
}

type ParamForm = 'int a[]' | 'int *a' | 'int a[4]';
export function decayModel(form: ParamForm, modify: boolean): Model {
  return {
    src: `void show(${form}, size_t n) {\n    printf("in show: sizeof a = %zu, n = %zu\\n", sizeof a, n);\n${modify ? '    a[0] = 99;\n' : ''}}\n\nint main(void) {\n    int a[4] = {1, 2, 3, 4};\n    printf("in main: sizeof a = %zu\\n", sizeof a);\n    show(a, sizeof a / sizeof a[0]);\n    printf("after:   a[0] = %d\\n", a[0]);\n    return 0;\n}`,
    out: `in main: sizeof a = 16\nin show: sizeof a = 8, n = 4\nafter:   a[0] = ${modify ? 99 : 1}\n`,
  };
}

function Decay() {
  const [form, setForm] = useState<ParamForm>('int a[]'), [modify, setModify] = useState(true);
  const m = decayModel(form, modify);
  return (
    <Card n={8} title={<>Passing an Array to a Function (<code>f(int a[], size_t n)</code>)</>} badge="the array decays to a pointer">
      <Controls>
        <Ctrl label="parameter:"><select value={form} onChange={e => setForm(e.target.value as ParamForm)}>
          <option>int a[]</option><option>int *a</option><option>int a[4]</option></select></Ctrl>
        <Ctrl><input type="checkbox" checked={modify} onChange={e => setModify(e.target.checked)} /><b>show() writes a[0] = 99</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="all three forms mean int *a"><Code src={m.src} /></Panel>
        <Panel title="stdout Output" aside="16 bytes vs an 8-byte pointer"><Out ret="show() got an address">{m.out}</Out>
          <div className="ig-path" style={{ marginTop: 10 }}>
            <div className="ig-box"><b>main: int a[4]</b><small>16 bytes at {addr(0)}</small></div><span className="ig-arrow">→</span>
            <div className="ig-box"><b>show: a</b><small>8-byte pointer = {addr(0)}</small></div>
          </div>
        </Panel>
      </Grid2>
      <Note>A function never receives a copy of an array, only the address of its first element. Inside, <code>sizeof a</code> is the pointer size (8), so pass the count as a separate parameter. Writes through <code>a</code> change the caller&apos;s array. GCC warns about <code>sizeof</code> on an array parameter for exactly this reason.</Note>
    </Card>
  );
}

export function boundsModel(i: number, check: boolean): Model {
  const ok = i >= 0 && i < 5;
  const src = `int a[5] = {10, 20, 30, 40, 50};\nint i = ${i};\n` + (check
    ? `if (i >= 0 && i < 5)\n    printf("a[%d] = %d\\n", i, a[i]);\nelse\n    printf("index %d is out of range 0..4\\n", i);`
    : `printf("a[%d] = %d\\n", i, a[i]);  // no check`);
  return { src, out: ok ? `a[${i}] = ${(i + 1) * 10}\n` : check ? `index ${i} is out of range 0..4\n` : null };
}

function Bounds() {
  const [i, setI] = useState(5), [check, setCheck] = useState(false);
  const m = boundsModel(i, check), ok = i >= 0 && i < 5;
  return (
    <Card n={9} title={<>Out of Bounds (<code>a[5]</code> on a 5-element array)</>} badge="C does not check indexes" tone="pink">
      <Controls>
        <Ctrl label="i:"><input type="range" min={-1} max={7} value={i} onChange={e => setI(+e.target.value)} /><span className="mono">{i}</span></Ctrl>
        <Ctrl><input type="checkbox" checked={check} onChange={e => setCheck(e.target.checked)} /><b>check the index first</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code & RAM" aside="valid indexes 0..4">
          <Code src={m.src} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {[-1, 0, 1, 2, 3, 4, 5, 6, 7].map(j => {
              const inside = j >= 0 && j < 5;
              return <div key={j} className={`ig-byte ${j === i ? (inside ? 'hot' : 'null') : ''} ${inside ? '' : 'ig-g3-out'}`}><div className="ch">{inside ? (j + 1) * 10 : '?'}</div><div className="hx">[{j}]</div></div>;
            })}
          </div>
        </Panel>
        <Panel title="stdout Output" aside={ok ? 'in range' : check ? 'caught by the check' : 'undefined behaviour'}>
          {m.out !== null ? <Out ret={ok ? 'defined' : 'rejected safely'}>{m.out}</Out> : <Out head="no defined output" ret="UB">{'(the C standard says nothing about what happens)'}</Out>}
        </Panel>
      </Grid2>
      {m.out === null
        ? <Note warn><b>Undefined behaviour.</b> <code>a[{i}]</code> is outside the array. C does not stop you: the program may print a neighbour&apos;s bytes, crash, or seem fine today and break later. Writing out of bounds is a buffer overflow, a classic security hole. Tick the check.</Note>
        : <Note>Valid indexes run from <code>0</code> to <code>size - 1</code>. The compiler does not add bounds checks, so you write them yourself whenever an index comes from input or arithmetic.</Note>}
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('int a[5];'), 'Five ints, 20 bytes, uninitialised if local.', <>Size must be a constant here; it never changes.</>],
    [c('int a[5] = {1, 2};'), c('1 2 0 0 0'), 'Missing elements become 0.'],
    [c('int a[5] = {0};'), 'All zero.', <>A common idiom for clearing a local array.</>],
    [c('int a[] = {1, 2, 3};'), 'Size 3, counted by the compiler.', <>Handy, but still fixed after creation.</>],
    [c('int a[5] = {[3] = 7};'), c('0 0 0 7 0'), 'Designated initialiser (C99).'],
    [c('a[i]'), <>Element at byte offset {c('i * sizeof a[0]')}</>, <>First is {c('a[0]')}, last is {c('a[n - 1]')}.</>],
    [c('sizeof a / sizeof a[0]'), 'Number of elements.', 'Works only where a is the real array, not a parameter.'],
    [c('int m[3][4];'), '3 rows of 4 ints, row-major.', <>{c('m[r][c]')} is at {c('(r * 4 + c) * 4')} bytes.</>],
    [c('void f(int a[], size_t n)'), <>Receives {c('int *')}.</>, <>Pass the count; writes change the caller&apos;s array.</>],
    [c('a[5]'), 'Out of bounds on a 5-element array.', 'Undefined behaviour; nothing checks it for you.'],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="arrays at a glance" tone="green">
      <Cheat head={['Code', 'Meaning', 'Gotcha']} rows={rows} />
    </Card>
  );
}
