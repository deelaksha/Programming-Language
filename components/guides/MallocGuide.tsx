'use client';
import { useState } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel } from './kit';

/* Heap memory: malloc, sizeof in the size, NULL checks, calloc, block layout, realloc, free, leaks and UB. */
export default function MallocGuide() {
  return (
    <Guide nav={['Anatomy', 'sizeof in the Size', 'Check for NULL', 'calloc', 'Heap Blocks', 'realloc', 'free & Leaks', 'Dangling Pointers', 'Strings', 'Cheat Sheet']}>
      <Anatomy /><SizeofSize /><NullCheck /><Calloc /><Blocks /><Realloc /><Leaks /><Dangling /><Strings /><CheatSheet />
    </Guide>
  );
}

const SZ: Record<string, number> = { char: 1, short: 2, int: 4, long: 8, double: 8 };
const HEAP = 0x5555a2b0;
const ad = (n: number) => '0x' + n.toString(16);

/** A horizontal bar of segments, widths proportional to bytes. */
function Bar({ segs }: { segs: { label: string; bytes: number; tone: string }[] }) {
  const total = segs.reduce((s, x) => s + x.bytes, 0) || 1;
  return (
    <div className="ig-g4-bar">{segs.filter(s => s.bytes > 0).map((s, i) => (
      <div key={i} className={`ig-g4-seg ${s.tone}`} style={{ flexGrow: s.bytes / total, flexBasis: 0 }} title={`${s.label}: ${s.bytes} bytes`}>
        <b>{s.label}</b><small>{s.bytes} B</small></div>))}
    </div>
  );
}

function Anatomy() {
  const [t, setT] = useState('int'), [n, setN] = useState(5);
  const out = `bytes = ${n * SZ[t]}\n`;
  return (
    <Card n={1} title={<>The Anatomy of <code>malloc</code></>} badge="T *p = malloc(n * sizeof *p);" tone="green">
      <Controls>
        <Ctrl label="element type:"><select value={t} onChange={e => setT(e.target.value)}>{Object.keys(SZ).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
        <Ctrl label="n:"><input type="range" min={1} max={16} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[[`${t} *v`, 'Owner pointer', 'blue'], ['malloc(', 'Allocator', ''], ['n', 'Count', 'amber'], ['* sizeof *v', 'Bytes each', 'pink'], [')', 'void * or NULL', '']].map(([tk, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{tk}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="allocate, check, use, free">
          <Code src={`#include <stdio.h>\n#include <stdlib.h>\n\nint main(void) {\n    size_t n = ${n};\n    ${t} *v = malloc(n * sizeof *v);\n    if (v == NULL)\n        return 1;\n    printf("bytes = %zu\\n", n * sizeof *v);\n    free(v);\n    return 0;\n}`} />
          <div className="ig-bar" style={{ flexWrap: 'wrap' }}>{Array.from({ length: n * SZ[t] }, (_, i) => <span key={i} className="ig-slot" style={{ opacity: Math.floor(i / SZ[t]) % 2 ? 0.55 : 1 }} />)}</div>
        </Panel>
        <Panel title="stdout Output" aside={`${n} × ${SZ[t]} bytes`}><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Note><code>malloc</code> takes a size in <b>bytes</b> and returns a <code>void *</code> that converts to any object pointer without a cast in C. Writing <code>sizeof *v</code> instead of <code>sizeof(int)</code> keeps the size right if you later change v&apos;s type.</Note>
    </Card>
  );
}

const SIZES: Record<string, (n: number) => number> = { 'n * sizeof *v': n => 4 * n, 'n * sizeof(int)': n => 4 * n, 'n * sizeof v': n => 8 * n, n: n => n };

function SizeofSize() {
  const [form, setForm] = useState('n'), [n, setN] = useState(4);
  const got = SIZES[form](n), need = 4 * n, ub = got < need;
  const out = 'v: ' + Array.from({ length: n }, (_, i) => i * 10).join(' ') + '\n';
  return (
    <Card n={2} title={<>Sizes Are in Bytes (<code>malloc(n * sizeof *v)</code>)</>} badge="count × element size">
      <Controls>
        <Ctrl label="size argument:"><select value={form} onChange={e => setForm(e.target.value)}>{Object.keys(SIZES).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
        <Ctrl label="n:"><input type="range" min={1} max={8} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={`asks for ${got} bytes, needs ${need}`}>
          <Code src={`size_t n = ${n};\nint *v = malloc(${form});\nif (v == NULL) return 1;\nfor (size_t i = 0; i < n; i++)\n    v[i] = (int)(i * 10);\n\nprintf("v:");\nfor (size_t i = 0; i < n; i++)\n    printf(" %d", v[i]);\nprintf("\\n");\nfree(v);`} />
          <Bar segs={[{ label: 'block', bytes: Math.min(got, need), tone: 'ok' }, { label: ub ? 'written past the end' : 'unused', bytes: Math.abs(got - need), tone: ub ? 'bad' : 'idle' }]} />
        </Panel>
        <Panel title="stdout Output" aside={ub ? 'overflow' : 'fits'}>
          {ub ? <Out head="no defined output" ret="undefined behaviour">{'(see the note below)'}</Out> : <Out ret="exit status 0">{out}</Out>}
        </Panel>
      </Grid2>
      {ub ? <Note warn><code>malloc(n)</code> asks for {n} bytes, but {n} ints need {need}. The loop writes {need - got} bytes past the block: a heap overflow and undefined behaviour. It may seem to work, corrupt the allocator&apos;s data, or abort later in <code>free</code>.</Note>
        : <Note>Multiply the count by the element size. {form === 'n * sizeof v' ? <><code>sizeof v</code> is the pointer (8 bytes), so this asks for twice what an int array needs: no crash, just waste.</> : <><code>sizeof *v</code> follows v&apos;s type automatically.</>}</Note>}
    </Card>
  );
}

const NS: Record<string, string> = { '5': '20 bytes', '1000000': '4 MB', '1000000000000000000': '4 EB (impossible)' };

function NullCheck() {
  const [n, setN] = useState('1000000000000000000'), [check, setCheck] = useState(true);
  const fails = n === '1000000000000000000', ub = fails && !check;
  const bytes = BigInt(n) * 4n;
  return (
    <Card n={3} title={<>Checking the Result (<code>if (v == NULL)</code>, <code>perror</code>)</>} badge="malloc can fail" tone="pink">
      <Controls>
        <Ctrl label="n:"><select value={n} onChange={e => setN(e.target.value)}>{Object.entries(NS).map(([k, l]) => <option key={k} value={k}>{k} ({l})</option>)}</select></Ctrl>
        <Ctrl><input type="checkbox" checked={check} onChange={e => setCheck(e.target.checked)} /><b>check for NULL</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={`requests ${bytes} bytes`}>
          <Code src={`size_t n = ${n};\nint *v = malloc(n * sizeof *v);\n${check ? 'if (v == NULL) {\n    perror("malloc");\n    return 1;\n}\n' : ''}v[0] = 42;\nprintf("v[0] = %d\\n", v[0]);\nfree(v);`} />
        </Panel>
        <Panel title={fails && check ? 'stderr Output' : 'stdout Output'} aside={fails ? 'malloc returned NULL' : 'malloc succeeded'}>
          {ub ? <Out head="no defined output" ret="undefined behaviour">{'(see the note below)'}</Out>
            : fails ? <Out head="stderr" ret="exit status 1">{'malloc: Cannot allocate memory\n'}</Out>
              : <Out ret="exit status 0">{'v[0] = 42\n'}</Out>}
        </Panel>
      </Grid2>
      {ub ? <Note warn>Without the check, <code>v[0] = 42</code> writes through a null pointer: undefined behaviour, usually a SIGSEGV on Linux. Always test the result before using it.</Note>
        : <Note><code>malloc</code> returns <code>NULL</code> when it cannot supply the block and sets <code>errno</code> to <code>ENOMEM</code>, which <code>perror</code> turns into &quot;Cannot allocate memory&quot;. Linux overcommits, so a big but possible request often succeeds and only fails later when the pages are touched.</Note>}
    </Card>
  );
}

const COUNTS = ['4', '8', '4611686018427387904'];

function Calloc() {
  const [fn, setFn] = useState('calloc'), [count, setCount] = useState('4');
  const huge = count === COUNTS[2], k = Number(count);
  const wrapped = (BigInt(count) * 4n) % (1n << 64n);
  const src = fn === 'calloc'
    ? `size_t count = ${count};\nint *z = calloc(count, sizeof *z);\nif (z == NULL) {\n    printf("calloc returned NULL\\n");\n    return 1;\n}\nprintf("z:");\nfor (size_t i = 0; i < count; i++)\n    printf(" %d", z[i]);\nprintf("\\n");\nfree(z);`
    : `size_t count = ${count};\nint *z = malloc(count * sizeof *z);   // ${wrapped} bytes\nif (z == NULL) {\n    printf("malloc returned NULL\\n");\n    return 1;\n}\nprintf("z:");\nfor (size_t i = 0; i < count; i++)\n    printf(" %d", z[i]);  // never written\nprintf("\\n");\nfree(z);`;
  const ok = fn === 'calloc';
  return (
    <Card n={4} title={<>Zeroed Memory (<code>calloc(count, size)</code>)</>} badge="zero-filled, overflow-checked">
      <Controls>
        <Ctrl label="function:"><select value={fn} onChange={e => setFn(e.target.value)}><option>calloc</option><option>malloc</option></select></Ctrl>
        <Ctrl label="count:"><select value={count} onChange={e => setCount(e.target.value)}>{COUNTS.map(c => <option key={c}>{c}</option>)}</select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={ok ? 'count × size checked' : 'count × size can wrap'}>
          <Code src={src} />
          {!huge && <div className="ig-bytes" style={{ marginTop: 10 }}>{Array.from({ length: k }, (_, i) => <div key={i} className={`ig-byte ${ok ? 'hot' : 'null'}`}><div className="ch">{ok ? '0' : '??'}</div><div className="hx">z[{i}]</div></div>)}</div>}
        </Panel>
        <Panel title="stdout Output" aside={ok ? 'zeros' : 'indeterminate'}>
          {ok ? <Out ret={huge ? 'exit status 1' : 'exit status 0'}>{huge ? 'calloc returned NULL\n' : 'z:' + ' 0'.repeat(k) + '\n'}</Out>
            : <Out head="no defined output" ret="undefined behaviour">{'(see the note below)'}</Out>}
        </Panel>
      </Grid2>
      {ok ? <Note><code>calloc</code> fills the block with zero bytes and refuses a <code>count × size</code> that does not fit in <code>size_t</code>, returning <code>NULL</code> instead.</Note>
        : huge ? <Note warn><code>{count} * 4</code> wraps around to <code>{String(wrapped)}</code>, so <code>malloc(0)</code> succeeds with a block too small for anything. The loop then reads far past it: undefined behaviour. <code>calloc</code> catches this overflow.</Note>
          : <Note warn><code>malloc</code> does not clear the block. Reading <code>z[i]</code> before writing it gives indeterminate values: a fresh block often happens to be zero, a reused one holds old data. Use <code>calloc</code> or write every element first.</Note>}
    </Card>
  );
}

/** glibc x86-64: chunk = max(32, (req + 8 + 15) rounded down to 16); usable = chunk - 8. */
const chunk = (req: number) => Math.max(32, (req + 8 + 15) & ~15);

function Blocks() {
  const [a, setA] = useState(20), [b, setB] = useState(30);
  const ca = chunk(a), cb = chunk(b);
  const out = `a: asked ${a}, usable ${ca - 8}\nb: asked ${b}, usable ${cb - 8}\n`;
  return (
    <Card n={5} title={<>Inside a Heap Block (<code>malloc_usable_size</code>)</>} badge="glibc chunks: 16-byte steps" tone="green">
      <Controls>
        <Ctrl label="malloc(a):"><input type="range" min={1} max={120} value={a} onChange={e => setA(+e.target.value)} /><span className="mono">{a}</span></Ctrl>
        <Ctrl label="malloc(b):"><input type="range" min={1} max={120} value={b} onChange={e => setB(+e.target.value)} /><span className="mono">{b}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="#include <malloc.h> (glibc only)">
          <Code src={`char *a = malloc(${a});\nchar *b = malloc(${b});\nprintf("a: asked ${a}, usable %zu\\n", malloc_usable_size(a));\nprintf("b: asked ${b}, usable %zu\\n", malloc_usable_size(b));\nfree(b);\nfree(a);`} />
        </Panel>
        <Panel title="stdout Output" aside="glibc x86-64"><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Panel title="heap model" aside={`a at ${ad(HEAP)}, b at ${ad(HEAP + ca)} (example)`}>
        <Bar segs={[{ label: 'hdr', bytes: 8, tone: 'hdr' }, { label: 'a', bytes: a, tone: 'ok' }, { label: 'slack', bytes: ca - 8 - a, tone: 'idle' },
          { label: 'hdr', bytes: 8, tone: 'hdr' }, { label: 'b', bytes: b, tone: 'ok' }, { label: 'slack', bytes: cb - 8 - b, tone: 'idle' }]} />
      </Panel>
      <Note>The allocator keeps a hidden size header just before each block it hands out and rounds every chunk up to a multiple of 16 (minimum 32), so <code>malloc(1)</code> really uses 32 bytes of heap. Writing past your block tramples the next header, which is why heap overflows often crash later, inside <code>free</code> or <code>malloc</code>.</Note>
    </Card>
  );
}

function Realloc() {
  const [m, setM] = useState(8), [nextFree, setNextFree] = useState(false), [unsafe, setUnsafe] = useState(false);
  const n = 4, oldB = n * 4, newB = m * 4, moves = m > n && !nextFree;
  const out = 'v: ' + Array.from({ length: m }, (_, i) => i * 10).join(' ') + '\n';
  const grow = unsafe ? `v = realloc(v, ${m} * sizeof *v);   // risky\nif (v == NULL) return 1;` : `int *tmp = realloc(v, ${m} * sizeof *v);\nif (tmp == NULL) { free(v); return 1; }\nv = tmp;                          // the block may have moved`;
  return (
    <Card n={6} title={<>Resizing (<code>realloc(p, new_size)</code>)</>} badge="may move the block">
      <Controls>
        <Ctrl label="new count:"><input type="range" min={1} max={12} value={m} onChange={e => setM(+e.target.value)} /><span className="mono">{m}</span></Ctrl>
        <Ctrl><input type="checkbox" checked={nextFree} onChange={e => setNextFree(e.target.checked)} /><b>space after block is free</b></Ctrl>
        <Ctrl><input type="checkbox" checked={unsafe} onChange={e => setUnsafe(e.target.checked)} /><b>v = realloc(v, ...)</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={`${oldB} bytes → ${newB} bytes`}>
          <Code src={`int *v = malloc(4 * sizeof *v);\nif (v == NULL) return 1;\nfor (int i = 0; i < 4; i++) v[i] = i * 10;\n\n${grow}\nfor (int i = 4; i < ${m}; i++) v[i] = i * 10;\n\nprintf("v:");\nfor (int i = 0; i < ${m}; i++) printf(" %d", v[i]);\nprintf("\\n");\nfree(v);`} />
        </Panel>
        <Panel title="stdout Output" aside={`first ${Math.min(n, m)} kept`}><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <Panel title="heap model" aside={m <= n ? 'shrinks in place' : moves ? 'moves: allocate, copy, free old' : 'grows in place'}>
        <div className="ig-path">
          <div className="ig-box"><b>old block {ad(HEAP)}</b><small>{oldB} bytes: 0 10 20 30</small></div><span className="ig-arrow">→</span>
          <div className="ig-box"><b>new block {ad(moves ? HEAP + 0x40 : HEAP)}</b><small>{newB} bytes{moves ? ', old one freed' : ', same address'}</small></div>
        </div>
      </Panel>
      {unsafe ? <Note warn>If <code>realloc</code> fails it returns <code>NULL</code> and leaves the old block alive, but <code>v = realloc(v, ...)</code> has just overwritten your only pointer to it: a leak. Keep the result in a temporary until it passes the check.</Note>
        : <Note><code>realloc</code> keeps the first {Math.min(n, m)} elements. New elements are uninitialised, so the program writes them before printing. When the block moves, every old pointer into it dangles: re-derive pointers from <code>v</code> afterwards.</Note>}
    </Card>
  );
}

function Leaks() {
  const [k, setK] = useState(3), [size, setSize] = useState(64), [doFree, setDoFree] = useState(false);
  const out = Array.from({ length: k }, (_, i) => `msg ${i}`).join('\n') + '\n';
  return (
    <Card n={7} title={<>Releasing Memory (<code>free</code>) and Leaks</>} badge="one free per malloc" tone="pink">
      <Controls>
        <Ctrl label="iterations:"><input type="range" min={1} max={8} value={k} onChange={e => setK(+e.target.value)} /><span className="mono">{k}</span></Ctrl>
        <Ctrl label="bytes each:"><input type="range" min={16} max={256} step={16} value={size} onChange={e => setSize(+e.target.value)} /><span className="mono">{size}</span></Ctrl>
        <Ctrl><input type="checkbox" checked={doFree} onChange={e => setDoFree(e.target.checked)} /><b>free(buf) in the loop</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={doFree ? 'balanced' : 'leaks every iteration'}>
          <Code src={`for (int i = 0; i < ${k}; i++) {\n    char *buf = malloc(${size});\n    if (buf == NULL) return 1;\n    snprintf(buf, ${size}, "msg %d", i);\n    puts(buf);\n${doFree ? '    free(buf);\n' : '    // missing free(buf): the pointer dies here\n'}}`} />
        </Panel>
        <Panel title="stdout Output" aside="same output either way"><Out ret="exit status 0">{out}</Out></Panel>
      </Grid2>
      <div className="ig-tiles" style={{ marginTop: 12 }}>
        <div className="ig-tile"><b>malloc calls</b><div className="mono" style={{ fontSize: 20 }}>{k}</div></div>
        <div className="ig-tile"><b>free calls</b><div className="mono" style={{ fontSize: 20 }}>{doFree ? k : 0}</div></div>
        <div className="ig-tile"><b>leaked at exit</b><div className="mono" style={{ fontSize: 20, color: doFree ? 'var(--green-ink)' : 'var(--pink)' }}>{doFree ? 0 : k * size} bytes in {doFree ? 0 : k} blocks</div></div>
      </div>
      <Note>A leak prints nothing and does not crash: the output is identical. The bytes simply stay allocated with no pointer left to free them, and a long-running program grows until it runs out. <code>valgrind --leak-check=full</code> reports such blocks as &quot;definitely lost&quot;.</Note>
    </Card>
  );
}

const SCEN: Record<string, { src: string; out?: string; warn?: string }> = {
  'free, then p = NULL': { src: 'int *p = malloc(sizeof *p);\nif (p == NULL) return 1;\n*p = 7;\nprintf("*p = %d\\n", *p);\nfree(p);\np = NULL;          // no dangling pointer left\nfree(p);           // free(NULL) does nothing\nprintf("p is %s\\n", p == NULL ? "NULL" : "set");', out: '*p = 7\np is NULL\n' },
  'use after free': { src: 'int *p = malloc(sizeof *p);\nif (p == NULL) return 1;\n*p = 7;\nfree(p);\nprintf("*p = %d\\n", *p);   // p dangles', warn: 'p still holds the old address, but the block belongs to the allocator again. Reading or writing it is undefined behaviour: it may print 7, print allocator bookkeeping, or corrupt a block someone else now owns. gcc 13 -Wall can warn "pointer \'p\' used after \'free\'" in simple cases like this.' },
  'double free': { src: 'int *p = malloc(sizeof *p);\nif (p == NULL) return 1;\nfree(p);\nfree(p);           // second free of the same block', warn: 'Freeing a block twice is undefined behaviour and can corrupt the heap. Current glibc usually detects this exact case and aborts with "free(): double free detected in tcache 2", but you cannot rely on that. gcc -Wall also warns here.' },
  'free a stack address': { src: 'int x = 7;\nint *p = &x;\nfree(p);           // x was never malloc\'d', warn: 'Only pass free a pointer that malloc, calloc or realloc returned (or NULL). Freeing anything else is undefined behaviour; gcc warns "\'free\' called on unallocated object \'x\'", and glibc usually aborts with "free(): invalid pointer".' },
};

function Dangling() {
  const [s, setS] = useState('use after free');
  const sc = SCEN[s];
  return (
    <Card n={8} title={<>Dangling Pointers (use after free, double free)</>} badge="undefined behaviour">
      <Controls>
        <Ctrl label="scenario:"><select value={s} onChange={e => setS(e.target.value)}>{Object.keys(SCEN).map(k => <option key={k}>{k}</option>)}</select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={sc.out ? 'safe' : 'bug'}><Code src={sc.src} /></Panel>
        <Panel title="stdout Output" aside={sc.out ? 'defined' : 'anything can happen'}>
          {sc.out ? <Out ret="exit status 0">{sc.out}</Out> : <Out head="no defined output" ret="undefined behaviour">{'(see the note below)'}</Out>}
        </Panel>
      </Grid2>
      {sc.warn ? <Note warn>{sc.warn}</Note>
        : <Note>After <code>free(p)</code>, p is a dangling pointer: same address, no object. Setting it to <code>NULL</code> right away turns a later accidental <code>free(p)</code> into a harmless no-op and makes a later <code>*p</code> fail loudly instead of silently.</Note>}
    </Card>
  );
}

function Strings() {
  const [text, setText] = useState('eth0'), [plus, setPlus] = useState(true);
  const s = text.replace(/["\\]/g, '').slice(0, 12);
  const got = s.length + (plus ? 1 : 0);
  return (
    <Card n={9} title={<>Copying a String to the Heap (<code>malloc(strlen(s) + 1)</code>)</>} badge="room for the \0" tone="green">
      <Controls>
        <Ctrl label="s:"><input type="text" maxLength={12} value={text} onChange={e => setText(e.target.value)} /></Ctrl>
        <Ctrl><input type="checkbox" checked={plus} onChange={e => setPlus(e.target.checked)} /><b>+ 1 for \0</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="#include <string.h>">
          <Code src={`const char *s = "${s}";\nchar *copy = malloc(strlen(s)${plus ? ' + 1' : ''});\nif (copy == NULL) return 1;\nstrcpy(copy, s);\nprintf("%s (%zu bytes)\\n", copy, strlen(copy) + 1);\nfree(copy);`} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {[...s].map((c, i) => <div key={i} className="ig-byte hot"><div className="ch">{c}</div><div className="hx">+{i}</div></div>)}
            <div className={`ig-byte ${plus ? 'null' : ''}`} style={plus ? undefined : { borderStyle: 'dashed', borderColor: 'var(--pink)' }}><div className="ch">\0</div><div className="hx">{plus ? `+${s.length}` : 'outside'}</div></div>
          </div>
        </Panel>
        <Panel title="stdout Output" aside={`block: ${got} bytes`}>
          {plus ? <Out ret="exit status 0">{`${s} (${s.length + 1} bytes)\n`}</Out> : <Out head="no defined output" ret="undefined behaviour">{'(see the note below)'}</Out>}
        </Panel>
      </Grid2>
      {plus ? <Note><code>strlen</code> counts the characters but not the terminating <code>\0</code>, so a copy needs <code>strlen(s) + 1</code> bytes. POSIX <code>strdup(s)</code> does the malloc and copy in one call; you still free the result.</Note>
        : <Note warn>Without <code>+ 1</code>, <code>strcpy</code> writes the <code>\0</code> one byte past the block: a heap overflow and undefined behaviour. It often seems to work because of the allocator&apos;s slack bytes, which is what makes this bug easy to miss.</Note>}
    </Card>
  );
}

function CheatSheet() {
  const c = (x: string) => <code>{x}</code>;
  const rows: React.ReactNode[][] = [
    [c('malloc(n * sizeof *p)'), 'n uninitialised elements', <>Size is in bytes; {c('malloc(n)')} is n bytes.</>],
    [c('calloc(n, sizeof *p)'), 'n zeroed elements', <>Returns {c('NULL')} if n × size overflows.</>],
    [c('realloc(p, size)'), 'Resize, keep contents', <>May move; use a temporary, not {c('p = realloc(p, ...)')}.</>],
    [c('free(p)'), 'Release the block', 'Exactly once, only on pointers the allocator returned.'],
    [c('if (p == NULL)'), 'Check every allocation', <>{c('perror')} prints the reason (ENOMEM).</>],
    [c('p = NULL;'), 'After free', <>Makes a repeat {c('free(p)')} harmless.</>],
    [c('free(NULL)'), 'Does nothing', 'Keeps cleanup paths simple.'],
    [c('malloc(strlen(s) + 1)'), 'Room for a string copy', <>Forgetting {c('+ 1')} overflows by one byte.</>],
    ['use after free', 'Undefined behaviour', 'May seem to work; may corrupt other data.'],
    ['double free', 'Undefined behaviour', 'glibc usually aborts the program.'],
    ['leak', 'No pointer left to free', <>Silent; find with {c('valgrind --leak-check=full')}.</>],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="<stdlib.h>" tone="green">
      <Cheat head={['Call / Pattern', 'Meaning', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
