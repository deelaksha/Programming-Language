'use client';
import { useState } from 'react';
import { Card, Cells, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, num } from './kit';

/* Structures: definition, initialisers, . and ->, copying, layout and padding, nesting, arrays and typedef. */
export default function StructGuide() {
  return (
    <Guide nav={['Anatomy', 'Initialisers', '. and ->', 'Copy & Pass', 'Layout & Padding', 'Reordering', 'Nested', 'Arrays of Structs', 'typedef', 'Cheat Sheet']}>
      <Anatomy /><Inits /><Access /><CopyPass /><Layout /><Reorder /><Nested /><ArrayOf /><Typedef /><CheatSheet />
    </Guide>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const hx2 = (b: number) => '0x' + b.toString(16).padStart(2, '0');
const le32 = (v: number) => [0, 8, 16, 24].map(s => (v >>> s) & 255);

/** size and alignment on x86-64 Linux (System V ABI). */
const TY: Record<string, { size: number; align: number }> = {
  char: { size: 1, align: 1 }, short: { size: 2, align: 2 }, int: { size: 4, align: 4 }, float: { size: 4, align: 4 },
  long: { size: 8, align: 8 }, double: { size: 8, align: 8 }, 'char[3]': { size: 3, align: 1 }, 'char *': { size: 8, align: 8 },
};
type M = { t: string; n: string };
const decl = (m: M) => m.t === 'char[3]' ? `char ${m.n}[3];` : m.t === 'char *' ? `char *${m.n};` : `${m.t} ${m.n};`;

/** Each member starts at the next multiple of its alignment; the size rounds up to the largest alignment. */
function layout(ms: M[]) {
  let off = 0, maxA = 1;
  const rows = ms.map(m => { const { size, align } = TY[m.t]; off = Math.ceil(off / align) * align; maxA = Math.max(maxA, align); const r = { ...m, off, size }; off += size; return r; });
  const size = Math.ceil(off / maxA) * maxA;
  const bytes = Array.from({ length: size }, (_, i) => rows.find(r => i >= r.off && i < r.off + r.size)?.n ?? ' ');
  return { rows, size, maxA, pad: size - rows.reduce((s, r) => s + r.size, 0), bytes: bytes.join('') };
}
const memberKind = (names: string[]) => (ch: string) => ch === ' ' ? 'space' as const : names.indexOf(ch) % 2 ? 'sign' as const : 'data' as const;

function Anatomy() {
  const [name, setName] = useState('eth0'), [rx, setRx] = useState(10), [tx, setTx] = useState(4);
  const nm = name.replace(/[^A-Za-z0-9_]/g, '').slice(0, 7);
  const out = `${nm} rx=${rx} tx=${tx}\nsizeof eth0 = 16\n`;
  const bytes = [...Array.from({ length: 8 }, (_, i) => i < nm.length ? nm.charCodeAt(i) : 0), ...le32(rx), ...le32(tx)];
  return (
    <Card n={1} title={<>The Anatomy of a <code>struct</code></>} badge="struct tag { members }; " tone="green">
      <Controls>
        <Ctrl label="name:"><input type="text" maxLength={7} value={name} onChange={e => setName(e.target.value)} /></Ctrl>
        <Ctrl label="rx:"><input type="number" value={rx} onChange={e => setRx(clamp(num(e.target.value), 0, 99999))} /></Ctrl>
        <Ctrl label="tx:"><input type="number" value={tx} onChange={e => setTx(clamp(num(e.target.value), 0, 99999))} /></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[['struct', 'Keyword', 'pink'], ['packet_stats', 'Tag', 'blue'], ['{ ... };', 'Members', ''], ['eth0', 'Variable', 'amber'], ['= { ... }', 'Initialiser', '']].map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="define the type, then a variable">
          <Code src={`struct packet_stats {\n    char name[8];\n    int  rx;\n    int  tx;\n};                      // the ; is required\n\nstruct packet_stats eth0 = { "${nm}", ${rx}, ${tx} };\nprintf("%s rx=%d tx=%d\\n", eth0.name, eth0.rx, eth0.tx);\nprintf("sizeof eth0 = %zu\\n", sizeof eth0);`} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {bytes.map((b, i) => <div key={i} className={`ig-byte ${i < 8 ? (b ? '' : 'null') : 'hot'}`}><div className="ch">{i < 8 ? (b ? String.fromCharCode(b) : '\\0') : hx2(b)}</div><div className="hx">+{i}</div></div>)}
          </div>
        </Panel>
        <Panel title="stdout Output" aside="name +0, rx +8, tx +12"><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Note>A struct groups named members of different types into one object. The definition only describes the type; no memory exists until you declare a variable such as <code>eth0</code>. Unused bytes of <code>name</code> are filled with <code>\0</code> by the initialiser.</Note>
    </Card>
  );
}

const INITS: Record<string, (x: number, y: number, z: number) => { src: string; v: [number, number, number]; set: boolean[] }> = {
  positional: (x, y, z) => ({ src: `{ ${x}, ${y}, ${z} }`, v: [x, y, z], set: [true, true, true] }),
  designated: (x, _y, z) => ({ src: `{ .z = ${z}, .x = ${x} }`, v: [x, 0, z], set: [true, false, true] }),
  partial: x => ({ src: `{ ${x} }`, v: [x, 0, 0], set: [true, false, false] }),
  zero: () => ({ src: '{ 0 }', v: [0, 0, 0], set: [false, false, false] }),
};

function Inits() {
  const [form, setForm] = useState('designated'), [x, setX] = useState(3), [y, setY] = useState(4), [z, setZ] = useState(5);
  const r = INITS[form](x, y, z);
  const out = `x=${r.v[0]} y=${r.v[1]} z=${r.v[2]}\n`;
  return (
    <Card n={2} title={<>Initialisers (<code>{'{ 1, 2, 3 }'}</code>, <code>{'{ .z = 5 }'}</code>, <code>{'{ 0 }'}</code>)</>} badge="missing members become 0">
      <Controls>
        <Ctrl label="form:"><select value={form} onChange={e => setForm(e.target.value)}>{Object.keys(INITS).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
        {[['x', x, setX], ['y', y, setY], ['z', z, setZ]].map(([l, v, s]) =>
          <Ctrl key={l as string} label={`${l}:`}><input type="range" min={-9} max={9} value={v as number} onChange={e => (s as (n: number) => void)(+e.target.value)} /><span className="mono">{v as number}</span></Ctrl>)}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={form}>
          <Code src={`struct vec3 { int x; int y; int z; };\n\nstruct vec3 v = ${r.src};\nprintf("x=%d y=%d z=%d\\n", v.x, v.y, v.z);`} />
          <Cells text={r.v.map(String).join(' ')} kind={(_c, i) => { const k = r.v.map(String).join(' ').slice(0, i).split(' ').length - 1; return _c === ' ' ? 'space' : r.set[k] ? 'data' : 'zero'; }} />
        </Panel>
        <Panel title="stdout Output" aside="amber = filled with 0"><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Note>Positional values fill members in declaration order. Designated initialisers (<code>.z = 5</code>) name the member, so order does not matter. Any member you leave out is set to zero, which is why <code>{'{ 0 }'}</code> clears the whole struct.</Note>
    </Card>
  );
}

const ACCESS: Record<string, { stmt: string; err?: string }> = {
  's.rx': { stmt: 's.rx += N;' }, 'p->rx': { stmt: 'p->rx += N;' }, '(*p).rx': { stmt: '(*p).rx += N;' },
  'p.rx': { stmt: 'p.rx += N;', err: "error: 'p' is a pointer; did you mean to use '->'?" },
  's->rx': { stmt: 's->rx += N;', err: "error: invalid type argument of '->' (have 'struct packet_stats')" },
};

function Access() {
  const [form, setForm] = useState('p->rx'), [n, setN] = useState(5);
  const f = ACCESS[form];
  const out = f.err ? f.err + '\n' : `s.rx = ${10 + n}, p->rx = ${10 + n}\n`;
  return (
    <Card n={3} title={<>Member Access (<code>s.rx</code>, <code>p-&gt;rx</code>, <code>(*p).rx</code>)</>} badge="-> means (*p)." tone="pink">
      <Controls>
        <Ctrl label="access:"><select value={form} onChange={e => setForm(e.target.value)}>{Object.keys(ACCESS).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
        <Ctrl label="N:"><input type="range" min={0} max={50} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="s is a struct, p is a pointer">
          <Code src={`struct packet_stats s = { "eth0", 10, 4 };\nstruct packet_stats *p = &s;\n\n${f.stmt.replace('N', String(n))}\nprintf("s.rx = %d, p->rx = %d\\n", s.rx, p->rx);`} />
        </Panel>
        <Panel title={f.err ? 'gcc Output' : 'stdout Output'} aside={f.err ? 'does not compile' : 'same member, two routes'}>
          <Out head={f.err ? 'gcc' : 'stdout'} ret={f.err ? 'compile error' : 'exit status 0'}>{out}</Out>
        </Panel>
      </Grid2>
      <Note>Use <code>.</code> on a struct and <code>-&gt;</code> on a pointer to a struct. <code>p-&gt;rx</code> is shorthand for <code>(*p).rx</code>; the parentheses matter because <code>.</code> binds tighter than <code>*</code>, so <code>*p.rx</code> means <code>*(p.rx)</code> and does not compile.</Note>
    </Card>
  );
}

function CopyPass() {
  const [mode, setMode] = useState('value'), [k, setK] = useState(3);
  const progs: Record<string, { src: string; out: string }> = {
    copy: { src: `struct counter a = { 7 };\nstruct counter b = a;          // copies every byte\nfor (int i = 0; i < ${k}; i++)\n    b.n++;\nprintf("a.n = %d, b.n = %d\\n", a.n, b.n);`, out: `a.n = 7, b.n = ${7 + k}\n` },
    value: { src: `void bump(struct counter c) { c.n++; }     // gets a copy\n\nstruct counter a = { 7 };\nfor (int i = 0; i < ${k}; i++)\n    bump(a);\nprintf("a.n = %d\\n", a.n);`, out: 'a.n = 7\n' },
    pointer: { src: `void bump(struct counter *c) { c->n++; }  // gets the address\n\nstruct counter a = { 7 };\nfor (int i = 0; i < ${k}; i++)\n    bump(&a);\nprintf("a.n = %d\\n", a.n);`, out: `a.n = ${7 + k}\n` },
  };
  const p = progs[mode];
  return (
    <Card n={4} title={<>Copying and Passing Structs (<code>b = a</code>, <code>f(a)</code>, <code>f(&amp;a)</code>)</>} badge="structs copy by value">
      <Controls>
        <Ctrl label="mode:"><select value={mode} onChange={e => setMode(e.target.value)}>
          <option value="copy">b = a (assignment)</option><option value="value">bump(a) by value</option><option value="pointer">bump(&amp;a) by pointer</option></select></Ctrl>
        <Ctrl label="times:"><input type="range" min={0} max={9} value={k} onChange={e => setK(+e.target.value)} /><span className="mono">{k}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="struct counter { int n; };"><Code src={p.src} /></Panel>
        <Panel title="stdout Output" aside={mode === 'value' ? 'the copies changed, a did not' : 'a changed'}><Out ret="exit status 0">{p.out}</Out></Panel>
      </Grid2>
      <Note><code>=</code> copies a whole struct, and so does passing it to a function. To let a function change the caller&apos;s struct, or to avoid copying a large one, pass a pointer. Structs cannot be compared with <code>==</code>; compare member by member.</Note>
    </Card>
  );
}

const SLOT_TYPES = ['(none)', ...Object.keys(TY)];

function Layout() {
  const [ts, setTs] = useState(['char', 'double', 'char', '(none)']);
  const ms = ts.map((t, i) => ({ t, n: 'abcd'[i] })).filter(m => m.t !== '(none)');
  const L = layout(ms);
  const out = L.rows.map(r => `offsetof ${r.n} = ${r.off}`).join('\n') + `\nsizeof = ${L.size}\n`;
  return (
    <Card n={5} title={<>Layout, Alignment and Padding (<code>offsetof</code>, <code>sizeof</code>)</>} badge="x86-64 alignment rules" tone="green">
      <Controls>
        {ts.map((t, i) => <Ctrl key={i} label={`${'abcd'[i]}:`}><select value={t} onChange={e => setTs(ts.map((u, j) => j === i ? e.target.value : u))}>{SLOT_TYPES.filter(o => i > 0 || o !== '(none)').map(o => <option key={o}>{o}</option>)}</select></Ctrl>)}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="#include <stddef.h> for offsetof">
          <Code src={`struct s {\n${ms.map(m => '    ' + decl(m)).join('\n')}\n};\n\n${ms.map(m => `printf("offsetof ${m.n} = %zu\\n", offsetof(struct s, ${m.n}));`).join('\n')}\nprintf("sizeof = %zu\\n", sizeof(struct s));`} />
        </Panel>
        <Panel title="stdout Output" aside={`${L.pad} padding byte${L.pad === 1 ? '' : 's'}`}><Out ret={`aligned to ${L.maxA}`}>{out}</Out></Panel>
      </Grid2>
      <Panel title="Byte map" aside="· = padding"><Cells text={L.bytes} kind={memberKind(ms.map(m => m.n))} /></Panel>
      <Note>Each member starts at a multiple of its own alignment (char 1, short 2, int 4, double and pointers 8), so the compiler inserts padding before it. The total size is then rounded up to the largest alignment, adding tail padding so every element of an array stays aligned.</Note>
    </Card>
  );
}

const PRESETS: Record<string, M[]> = {
  'char, double, char': [{ t: 'char', n: 'a' }, { t: 'double', n: 'b' }, { t: 'char', n: 'c' }],
  'char, int, char, short': [{ t: 'char', n: 'a' }, { t: 'int', n: 'b' }, { t: 'char', n: 'c' }, { t: 'short', n: 'd' }],
  'char, long, int, short, char': [{ t: 'char', n: 'a' }, { t: 'long', n: 'b' }, { t: 'int', n: 'c' }, { t: 'short', n: 'd' }, { t: 'char', n: 'e' }],
};

function Reorder() {
  const [pre, setPre] = useState('char, double, char');
  const orig = PRESETS[pre], sorted = [...orig].sort((x, y) => TY[y.t].align - TY[x.t].align);
  const A = layout(orig), B = layout(sorted);
  const body = (ms: M[]) => ms.map(m => decl(m)).join(' ');
  const out = `sizeof(struct before) = ${A.size}\nsizeof(struct after)  = ${B.size}\n`;
  return (
    <Card n={6} title={<>Reordering Members to Shrink a Struct</>} badge="largest alignment first">
      <Controls>
        <Ctrl label="members:"><select value={pre} onChange={e => setPre(e.target.value)}>{Object.keys(PRESETS).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="same members, new order">
          <Code src={`struct before { ${body(orig)} };\nstruct after  { ${body(sorted)} };\n\nprintf("sizeof(struct before) = %zu\\n", sizeof(struct before));\nprintf("sizeof(struct after)  = %zu\\n", sizeof(struct after));`} />
        </Panel>
        <Panel title="stdout Output" aside={`saves ${A.size - B.size} bytes`}><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Panel title={<>before: {A.size} bytes</>} aside={`${A.pad} padding`}><Cells text={A.bytes} kind={memberKind(orig.map(m => m.n))} /></Panel>
      <div style={{ height: 10 }} />
      <Panel title={<>after: {B.size} bytes</>} aside={`${B.pad} padding`}><Cells text={B.bytes} kind={memberKind(orig.map(m => m.n))} /></Panel>
      <Note>Sorting members from largest alignment to smallest packs the small ones into the gaps. The saving multiplies in arrays: a million <code>struct before</code> elements waste {A.size - B.size} MB more than the reordered type.</Note>
    </Card>
  );
}

function Nested() {
  const [t, setT] = useState('int'), [x, setX] = useState(3), [y, setY] = useState(4);
  const { size, align } = TY[t];
  const isD = t === 'double', fmt = isD ? '%.1f' : '%d', show = (v: number) => isD ? v.toFixed(1) : String(v);
  const pt = 2 * size, posOff = align, itemSize = Math.ceil((posOff + pt) / align) * align;
  const lit = (v: number) => isD ? v.toFixed(1) : String(v);
  const out = `it.pos.x = ${show(x)}, it.pos.y = ${show(y)}\noffsetof pos   = ${posOff}\noffsetof pos.y = ${posOff + size}\nsizeof(struct point) = ${pt}\nsizeof(struct item)  = ${itemSize}\n`;
  const bytes = Array.from({ length: itemSize }, (_, i) => i === 0 ? 't' : i >= posOff && i < posOff + size ? 'x' : i >= posOff + size && i < posOff + pt ? 'y' : ' ').join('');
  return (
    <Card n={7} title={<>Nested Structs (<code>it.pos.x</code>)</>} badge="inner struct keeps its alignment" tone="pink">
      <Controls>
        <Ctrl label="coordinate type:"><select value={t} onChange={e => setT(e.target.value)}>{['short', 'int', 'double'].map(o => <option key={o}>{o}</option>)}</select></Ctrl>
        <Ctrl label="x:"><input type="range" min={-9} max={9} value={x} onChange={e => setX(+e.target.value)} /><span className="mono">{x}</span></Ctrl>
        <Ctrl label="y:"><input type="range" min={-9} max={9} value={y} onChange={e => setY(+e.target.value)} /><span className="mono">{y}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="chain the dots">
          <Code src={`struct point { ${t} x; ${t} y; };\nstruct item  { char tag; struct point pos; };\n\nstruct item it = { 'A', { ${lit(x)}, ${lit(y)} } };\nprintf("it.pos.x = ${fmt}, it.pos.y = ${fmt}\\n", it.pos.x, it.pos.y);\nprintf("offsetof pos   = %zu\\n", offsetof(struct item, pos));\nprintf("offsetof pos.y = %zu\\n", offsetof(struct item, pos.y));\nprintf("sizeof(struct point) = %zu\\n", sizeof(struct point));\nprintf("sizeof(struct item)  = %zu\\n", sizeof(struct item));`} />
        </Panel>
        <Panel title="stdout Output" aside="tag, padding, then pos"><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Panel title="struct item byte map" aside="t = tag, · = padding"><Cells text={bytes} kind={ch => ch === ' ' ? 'space' : ch === 't' ? 'sign' : 'data'} /></Panel>
      <Note>A struct member can itself be a struct. Access goes one dot per level (<code>it.pos.x</code>, or <code>ip-&gt;pos.x</code> through a pointer). The inner struct is aligned like its strictest member, so a <code>char</code> before it is followed by padding.</Note>
    </Card>
  );
}

function ArrayOf() {
  const [n, setN] = useState(3), [iRaw, setI] = useState(1), [step, setStep] = useState(100);
  const i = Math.min(iRaw, n - 1);
  const init = Array.from({ length: n }, (_, j) => `{${j + 1}, ${(j + 1) * step}}`).join(', ');
  const total = step * n * (n + 1) / 2;
  const out = `ports[${i}].id = ${i + 1}, rx = ${(i + 1) * step}\n&ports[${i}] is ${i * 8} bytes after ports\ntotal rx = ${total}\nsizeof ports = ${8 * n}\n`;
  return (
    <Card n={8} title={<>Arrays of Structs (<code>ports[i].rx</code>, <code>p++</code>)</>} badge="elements sizeof(struct) apart">
      <Controls>
        <Ctrl label="N:"><input type="range" min={1} max={6} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
        <Ctrl label="i:"><input type="range" min={0} max={n - 1} value={i} onChange={e => setI(+e.target.value)} /><span className="mono">{i}</span></Ctrl>
        <Ctrl label="rx step:"><input type="number" value={step} onChange={e => setStep(clamp(num(e.target.value), 0, 10000))} /></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="struct port { int id; int rx; };">
          <Code src={`struct port ports[${n}] = { ${init} };\n\nstruct port *p = &ports[${i}];\nprintf("ports[${i}].id = %d, rx = %d\\n", p->id, p->rx);\nprintf("&ports[${i}] is %td bytes after ports\\n",\n       (char *)p - (char *)ports);\n\nint total = 0;\nfor (int i = 0; i < ${n}; i++)\n    total += ports[i].rx;\nprintf("total rx = %d\\n", total);\nprintf("sizeof ports = %zu\\n", sizeof ports);`} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {Array.from({ length: n }, (_, j) => <div key={j} className={`ig-byte ${j === i ? 'hot' : ''}`}><div className="ch">{`{${j + 1}, ${(j + 1) * step}}`}</div><div className="hx">+{j * 8}</div></div>)}
          </div>
        </Panel>
        <Panel title="stdout Output" aside={`${n} × 8 bytes`}><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Note>An array of structs stores whole structs back to back, each <code>sizeof(struct port)</code> bytes apart, so <code>p + 1</code> or <code>p++</code> on a <code>struct port *</code> jumps to the next element. Write <code>ports[i].rx</code>, not <code>ports.rx[i]</code>.</Note>
    </Card>
  );
}

const TDEFS: Record<string, { def: string; use: string }> = {
  'struct tag': { def: 'struct point { int x; int y; };', use: 'struct point' },
  'typedef with tag': { def: 'typedef struct point { int x; int y; } Point;', use: 'Point' },
  'anonymous typedef': { def: 'typedef struct { int x; int y; } Point;', use: 'Point' },
};

function Typedef() {
  const [form, setForm] = useState('typedef with tag'), [bare, setBare] = useState(false), [x, setX] = useState(1), [y, setY] = useState(2);
  const f = TDEFS[form], use = bare ? 'point' : f.use;
  const out = bare ? `error: unknown type name 'point'; ${form === 'anonymous typedef' ? "did you mean 'Point'?" : "use 'struct' keyword to refer to the type"}\nerror: request for member 'x' in something not a structure or union\nerror: request for member 'y' in something not a structure or union\n` : `p.x = ${x}, p.y = ${y}\n`;
  return (
    <Card n={9} title={<>Naming Struct Types (<code>typedef struct ... Point;</code>)</>} badge="an alias, not a new type" tone="green">
      <Controls>
        <Ctrl label="form:"><select value={form} onChange={e => setForm(e.target.value)}>{Object.keys(TDEFS).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
        <Ctrl><input type="checkbox" checked={bare} onChange={e => setBare(e.target.checked)} /><b>write just point p</b></Ctrl>
        <Ctrl label="x:"><input type="range" min={-9} max={9} value={x} onChange={e => setX(+e.target.value)} /><span className="mono">{x}</span></Ctrl>
        <Ctrl label="y:"><input type="range" min={-9} max={9} value={y} onChange={e => setY(+e.target.value)} /><span className="mono">{y}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={`type name: ${f.use}`}>
          <Code src={`${f.def}\n\n${use} p = { ${x}, ${y} };\nprintf("p.x = %d, p.y = %d\\n", p.x, p.y);`} />
        </Panel>
        <Panel title={bare ? 'gcc Output' : 'stdout Output'} aside={bare ? 'does not compile' : 'same layout every way'}>
          <Out head={bare ? 'gcc' : 'stdout'} ret={bare ? 'compile error' : 'exit status 0'}>{out}</Out>
        </Panel>
      </Grid2>
      <Note>In C the tag alone is not a type name: you must write <code>struct point</code>, unless a <code>typedef</code> gives the type a one-word alias such as <code>Point</code>. Keep the tag if the struct points to itself (<code>struct node *next;</code>), because the alias does not exist yet inside the braces.</Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: React.ReactNode[][] = [
    [c('struct t { int a; };'), 'Define a struct type', 'The closing ; is required.'],
    [c('struct t v = { 1 };'), 'Positional initialiser', 'Members you leave out become 0.'],
    [c('{ .a = 1 }'), 'Designated initialiser', 'Any order; others are zeroed.'],
    [c('v.a'), 'Member of a struct', <>Not on a pointer: use {c('->')}.</>],
    [c('p->a'), 'Member through a pointer', <>Same as {c('(*p).a')}; {c('*p.a')} is wrong.</>],
    [c('b = a;'), 'Copy every member', <>{c('a == b')} does not compile.</>],
    [c('f(&v)'), 'Let f change v', 'Passing v copies the whole struct.'],
    [c('offsetof(t, m)'), 'Byte offset of a member', <>From {c('<stddef.h>')}; print with {c('%zu')}.</>],
    [c('sizeof(struct t)'), 'Size with padding', 'Often more than the sum of the members.'],
    ['largest first', 'Reorder to cut padding', 'Sort members by alignment, 8 then 4, 2, 1.'],
    [c('v.inner.x'), 'Nested member', 'One dot per level.'],
    [c('arr[i].a'), 'Array of structs', <>Elements are {c('sizeof(struct t)')} apart.</>],
    [c('typedef struct t T;'), 'One-word alias', <>The bare tag {c('t')} is still not a type name.</>],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="struct syntax" tone="green">
      <Cheat head={['Syntax', 'Meaning', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
