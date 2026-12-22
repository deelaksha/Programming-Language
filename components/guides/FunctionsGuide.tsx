'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, num } from './kit';

/* Functions as stacked live cards. Each card's C and stdout come from a pure model below. */
export default function FunctionsGuide() {
  return (
    <Guide nav={['Anatomy', 'Prototype', 'By Value', 'Return', 'void', 'Call Stack', 'Recursion', 'Scope', 'Pointers', 'Cheat Sheet']}>
      <Anatomy /><Prototype /><ByValue /><Return /><Void /><Stack /><Recursion /><Scope /><Swap /><CheatSheet />
    </Guide>
  );
}

type Model = { src: string; out: string };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const RESERVED = new Set('auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while main printf putchar'.split(' '));
const ident = (s: string, d: string) => /^[A-Za-z_]\w{0,15}$/.test(s) && !RESERVED.has(s) ? s : d;

/** A pile of stack frames, newest on top. */
type Frame = { fn: string; vars: string; note?: string };
function Frames({ frames, title = 'Call stack' }: { frames: Frame[]; title?: string }) {
  return (
    <div className="ig-g3-stack" aria-label={title}>
      {[...frames].reverse().map((f, i) => (
        <div key={frames.length - i} className={`ig-g3-frame ${i === 0 ? 'top' : ''}`}>
          <b>{f.fn}</b><span className="mono">{f.vars}</span>{f.note && <small>{f.note}</small>}
        </div>))}
      <div className="ig-g3-base">bottom of the stack</div>
    </div>
  );
}
const IntIn = ({ label, v, set, lo = -1000, hi = 1000 }: { label: string; v: number; set: (n: number) => void; lo?: number; hi?: number }) => (
  <Ctrl label={label}><input type="number" min={lo} max={hi} value={v} onChange={e => set(clamp(num(e.target.value), lo, hi))} /></Ctrl>
);

export function anatomyModel(name: string, x: number, y: number): Model {
  return {
    src: `int ${name}(int a, int b) {\n    return a + b;\n}\n\nint main(void) {\n    printf("${name}(%d, %d) = %d\\n", ${x}, ${y}, ${name}(${x}, ${y}));\n    return 0;\n}`,
    out: `${name}(${x}, ${y}) = ${x + y}\n`,
  };
}

function Anatomy() {
  const [raw, setRaw] = useState('add'), [x, setX] = useState(2), [y, setY] = useState(3);
  const name = ident(raw, 'add'), m = anatomyModel(name, x, y);
  return (
    <Card n={1} title={<>The Anatomy of a Function (<code>type name(params) {'{ body }'}</code>)</>} badge="definition = header + body" tone="green">
      <Controls>
        <Ctrl label="name:"><input type="text" maxLength={16} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        <IntIn label="argument 1:" v={x} set={setX} />
        <IntIn label="argument 2:" v={y} set={setY} />
      </Controls>
      <div className="ig-strip">
        {[['int', 'Return type', 'blue'], [name, 'Name', ''], ['(int a, int b)', 'Parameters', 'amber'], ['{ return a + b; }', 'Body', 'pink']].map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="define once, call anywhere below"><Code src={m.src} /></Panel>
        <Panel title="stdout Output" aside="the call becomes its value"><Out ret={`${name} returned ${x + y}`}>{m.out}</Out>
          <div className="ig-path" style={{ marginTop: 10 }}>
            <div className="ig-box"><b>arguments</b><small>{x}, {y}</small></div><span className="ig-arrow">→</span>
            <div className="ig-box"><b>parameters</b><small>a = {x}, b = {y}</small></div><span className="ig-arrow">→</span>
            <div className="ig-box"><b>return a + b</b><small>{x + y}</small></div>
          </div>
        </Panel>
      </Grid2>
      <Note><b>Parameters</b> are the names in the header (<code>a</code>, <code>b</code>). <b>Arguments</b> are the values in the call (<code>{x}</code>, <code>{y}</code>). They are matched by position, and <code>return</code> sends one value back to the caller.</Note>
    </Card>
  );
}

type Order = 'above' | 'below';
export function prototypeModel(order: Order, proto: boolean, x: number): Model & { diag: string | null } {
  const def = `int square(int n) {        // definition\n    return n * n;\n}\n`;
  const main = `int main(void) {\n    printf("square(%d) = %d\\n", ${x}, square(${x}));\n    return 0;\n}\n`;
  const src = (proto ? 'int square(int n);         // prototype\n\n' : '') + (order === 'above' ? def + '\n' + main : main + '\n' + def);
  return {
    src: src.trimEnd(), out: `square(${x}) = ${x * x}\n`,
    diag: order === 'below' && !proto ? 'warning: implicit declaration of function ‘square’ [-Wimplicit-function-declaration]' : null,
  };
}

function Prototype() {
  const [order, setOrder] = useState<Order>('below'), [proto, setProto] = useState(true), [x, setX] = useState(7);
  const m = prototypeModel(order, proto, x);
  return (
    <Card n={2} title={<>Declaration vs Definition (prototype <code>int square(int n);</code>)</>} badge="declare before you call">
      <Controls>
        <Ctrl label="definition:"><select value={order} onChange={e => setOrder(e.target.value as Order)}><option value="above">above main</option><option value="below">below main</option></select></Ctrl>
        <Ctrl><input type="checkbox" checked={proto} onChange={e => setProto(e.target.checked)} /><b>prototype at the top</b></Ctrl>
        <IntIn label="x:" v={x} set={setX} lo={-46340} hi={46340} />
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="the compiler reads top to bottom"><Code src={m.src} /></Panel>
        <Panel title="Compiler, then stdout" aside="gcc -std=c17 -Wall">
          <Out head="gcc" ret={m.diag ? '1 warning' : 'clean build'}>{m.diag ?? '(no diagnostics)'}</Out>
          <div style={{ marginTop: 8 }}><Out ret={`square returned ${x * x}`}>{m.out}</Out></div>
        </Panel>
      </Grid2>
      {m.diag
        ? <Note warn>The call comes before the compiler has seen <code>square</code>. GCC 13 guesses a declaration and warns; GCC 14 and later reject it as an error. Never rely on the guess: add the prototype or move the definition up.</Note>
        : <Note>A <b>prototype</b> (declaration) tells the compiler the name, return type and parameter types. The <b>definition</b> adds the body. With a prototype at the top, the definition can go anywhere, even in another <code>.c</code> file.</Note>}
    </Card>
  );
}

export function byValueModel(n: number, k: number, ret: boolean): Model {
  return {
    src: ret
      ? `int bump(int x) {\n    x = x + ${k};\n    printf("inside bump: x = %d\\n", x);\n    return x;\n}\n\nint main(void) {\n    int n = ${n};\n    n = bump(n);\n    printf("after bump:  n = %d\\n", n);\n    return 0;\n}`
      : `void bump(int x) {\n    x = x + ${k};\n    printf("inside bump: x = %d\\n", x);\n}\n\nint main(void) {\n    int n = ${n};\n    bump(n);\n    printf("after bump:  n = %d\\n", n);\n    return 0;\n}`,
    out: `inside bump: x = ${n + k}\nafter bump:  n = ${ret ? n + k : n}\n`,
  };
}

function ByValue() {
  const [n, setN] = useState(5), [k, setK] = useState(10), [ret, setRet] = useState(false);
  const m = byValueModel(n, k, ret);
  return (
    <Card n={3} title={<>Parameters Are Copies (pass by value)</>} badge="the callee gets its own x" tone="pink">
      <Controls>
        <IntIn label="int n:" v={n} set={setN} />
        <IntIn label="bump adds:" v={k} set={setK} />
        <Ctrl><input type="checkbox" checked={ret} onChange={e => setRet(e.target.checked)} /><b>return x and assign n = bump(n)</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="x starts as a copy of n"><Code src={m.src} /></Panel>
        <Panel title="stdout Output" aside={ret ? 'caller stores the result' : 'n is untouched'}><Out ret={ret ? `bump returned ${n + k}` : 'bump returned nothing'}>{m.out}</Out>
          <div style={{ marginTop: 10 }}><Frames frames={[{ fn: 'main', vars: `n = ${n}` }, { fn: 'bump', vars: `x = ${n} → ${n + k}`, note: 'a separate box' }]} /></div>
        </Panel>
      </Grid2>
      <Note>The call copies the value of <code>n</code> into the new variable <code>x</code>. Changing <code>x</code> never changes <code>n</code>. To get a result back, return it and assign it, or pass a pointer (card 9).</Note>
    </Card>
  );
}

export function returnModel(v: number, lo: number, hi: number): Model & { line: number } {
  const line = v < lo ? 1 : v > hi ? 2 : 3;
  const r = line === 1 ? lo : line === 2 ? hi : v;
  return {
    src: `int clamp(int v, int lo, int hi) {\n    if (v < lo) return lo;   // exit 1\n    if (v > hi) return hi;   // exit 2\n    return v;                // exit 3\n}\n\nint main(void) {\n    int r = clamp(${v}, ${lo}, ${hi});\n    printf("clamp = %d, doubled = %d\\n", r, clamp(${v}, ${lo}, ${hi}) * 2);\n    return 0;\n}`,
    out: `clamp = ${r}, doubled = ${r * 2}\n`, line,
  };
}

function Return() {
  const [v, setV] = useState(42), [lo, setLo] = useState(0), [hi, setHi] = useState(10);
  const m = returnModel(v, lo, hi);
  return (
    <Card n={4} title={<>Return Values (<code>return expr;</code>)</>} badge="first return reached ends the call">
      <Controls>
        <Ctrl label="v:"><input type="range" min={-20} max={60} value={clamp(v, -20, 60)} onChange={e => setV(+e.target.value)} /><span className="mono">{v}</span></Ctrl>
        <IntIn label="lo:" v={lo} set={setLo} />
        <IntIn label="hi:" v={hi} set={setHi} />
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="three possible exits"><Code src={m.src} /></Panel>
        <Panel title="stdout Output" aside="a call is an expression"><Out ret={`left through exit ${m.line}`}>{m.out}</Out>
          <div className="ig-path" style={{ marginTop: 10 }}>
            {['v < lo', 'v > hi', 'otherwise'].map((t, i) => <div key={t} className={`ig-box ${m.line === i + 1 ? 'ig-g3-on' : ''}`}><b>exit {i + 1}</b><small>{t}</small></div>)}
          </div>
        </Panel>
      </Grid2>
      <Note>The value after <code>return</code> is converted to the declared return type and handed to the caller; the code after it does not run. A call can sit anywhere a value can, like <code>clamp(...) * 2</code>. Reaching the closing brace of a non-<code>void</code> function and then using the result is undefined behaviour.</Note>
    </Card>
  );
}

export function voidModel(n: number, ch: string): Model {
  return {
    src: `void hello(void) {\n    printf("hello\\n");\n}\n\nvoid line(int n, char ch) {\n    for (int i = 0; i < n; i++)\n        putchar(ch);\n    putchar('\\n');\n    return;      // optional\n}\n\nint main(void) {\n    hello();\n    line(${n}, '${ch}');\n    return 0;\n}`,
    out: `hello\n${ch.repeat(n)}\n`,
  };
}

function Void() {
  const [n, setN] = useState(12), [c, setC] = useState('=');
  const ch = /^[ -~]$/.test(c) && c !== "'" && c !== '\\' ? c : '=';
  const m = voidModel(n, ch);
  return (
    <Card n={5} title={<>Functions Without a Value (<code>void f(void)</code>)</>} badge="do something, return nothing" tone="green">
      <Controls>
        <Ctrl label="n:"><input type="range" min={0} max={30} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
        <Ctrl label="ch:"><input type="text" maxLength={1} value={c} onChange={e => setC(e.target.value)} style={{ width: 44 }} /></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="void in two places"><Code src={m.src} /></Panel>
        <Panel title="stdout Output" aside={`${n} × '${ch}'`}><Out ret="no return values">{m.out}</Out></Panel>
      </Grid2>
      <Note><code>void</code> as the return type means the function gives nothing back, so <code>int x = hello();</code> is a compile error. <code>(void)</code> as the parameter list means it takes no arguments. A bare <code>return;</code> leaves early.</Note>
    </Card>
  );
}

export function stackModel(x: number): Model & { lines: string[] } {
  const lines = ['main calls f', ` f(${x}) calls g`, `  g(${x + 1}) running`, ` f got ${(x + 1) * 2} back`, `main got ${(x + 1) * 2 + 1}`];
  return {
    src: `int g(int z) {\n    printf("  g(%d) running\\n", z);\n    return z * 2;\n}\n\nint f(int y) {\n    printf(" f(%d) calls g\\n", y);\n    int r = g(y + 1);\n    printf(" f got %d back\\n", r);\n    return r + 1;\n}\n\nint main(void) {\n    printf("main calls f\\n");\n    int v = f(${x});\n    printf("main got %d\\n", v);\n    return 0;\n}`,
    out: lines.map(l => l + '\n').join(''), lines,
  };
}

function Stack() {
  const [x, setX] = useState(4), [step, setStep] = useState(2);
  const m = stackModel(x), y = x, z = x + 1, r = z * 2, v = r + 1;
  const main: Frame = { fn: 'main', vars: `v = ${step >= 4 ? v : '?'}` };
  const f: Frame = { fn: 'f', vars: `y = ${y}, r = ${step >= 3 ? r : '?'}`, note: 'returns into main' };
  const g: Frame = { fn: 'g', vars: `z = ${z}`, note: 'returns into f' };
  const frames = [[main], [main, f], [main, f, g], [main, f], [main]][step];
  const labels = ['main is running', 'main paused in f(...)', 'main and f paused, g on top', 'g returned, its frame is gone', 'f returned, back in main'];
  return (
    <Card n={6} title={<>The Call Stack (nested calls <code>main → f → g</code>)</>} badge="one frame per active call">
      <Controls>
        <IntIn label="x:" v={x} set={setX} />
        <Ctrl label="pause after line:"><input type="range" min={0} max={4} value={step} onChange={e => setStep(+e.target.value)} /><span className="mono">{step + 1} of 5</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="each call pauses its caller"><Code src={m.src} /></Panel>
        <Panel title="stdout so far & the stack" aside={labels[step]}>
          <Out ret={`${step + 1} of 5 lines`}>{m.lines.slice(0, step + 1).map(l => l + '\n').join('')}</Out>
          <div style={{ marginTop: 10 }}><Frames frames={frames} /></div>
        </Panel>
      </Grid2>
      <Note>Only the top frame runs. Each frame holds that call&apos;s parameters, locals and the return address in its caller. When a function returns, its frame is popped and the caller resumes on the same line. A debugger&apos;s backtrace prints exactly this pile.</Note>
    </Card>
  );
}

const fact = (n: number): number => n <= 1 ? 1 : n * fact(n - 1);
export function recursionModel(n: number): Model {
  const calls = Array.from({ length: Math.max(n, 1) }, (_, i) => `call factorial(${n - i})\n`).join('');
  return {
    src: `int factorial(int n) {\n    printf("call factorial(%d)\\n", n);\n    if (n <= 1)\n        return 1;                 // base case\n    return n * factorial(n - 1);  // smaller problem\n}\n\nint main(void) {\n    printf("%d! = %d\\n", ${n}, factorial(${n}));\n    return 0;\n}`,
    out: calls + `${n}! = ${fact(n)}\n`,
  };
}

function Recursion() {
  const [n, setN] = useState(4);
  const m = recursionModel(n), depth = Math.max(n, 1);
  const frames: Frame[] = [{ fn: 'main', vars: `waits for factorial(${n})` },
    ...Array.from({ length: depth }, (_, i) => { const k = n - i; return { fn: `factorial(${k})`, vars: `n = ${k}`, note: k <= 1 ? 'base case: returns 1' : `returns ${k} × ${fact(k - 1)} = ${fact(k)}` }; })];
  return (
    <Card n={7} title={<>Recursion (<code>factorial(n) = n × factorial(n - 1)</code>)</>} badge={`depth ${depth} frames`} tone="pink">
      <Controls><Ctrl label="n:"><input type="range" min={0} max={12} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl></Controls>
      <Grid2>
        <Panel title="C Code" aside="base case checked first"><Code src={m.src} /></Panel>
        <Panel title="stdout Output & the deepest stack" aside="calls go down, values come up"><Out ret={`factorial(${n}) returned ${fact(n)}`}>{m.out}</Out>
          <div style={{ marginTop: 10 }}><Frames frames={frames} /></div>
        </Panel>
      </Grid2>
      <Note>Every call gets its own frame with its own <code>n</code>, so the stack grows one frame per level until the base case returns. Without a reachable base case it grows until the stack runs out and the program crashes. With 32-bit <code>int</code>, <code>13!</code> already overflows, which is why the slider stops at 12.</Note>
    </Card>
  );
}

export function scopeModel(stat: boolean, shadow: boolean, calls: number): Model {
  let out = `x = 10\ninner x = ${shadow ? 5 : 10}\n`;
  for (let i = 1; i <= calls; i++) out += `call ${i}: c = ${stat ? i : 1}\n`;
  return {
    src: `int x = 10;                  // global: whole file, whole run\n\nint counter(void) {\n    ${stat ? 'static int c = 0;        // made once, kept' : 'int c = 0;               // made fresh each call'}\n    c++;\n    return c;\n}\n\nint main(void) {\n    printf("x = %d\\n", x);\n    {\n${shadow ? '        int x = 5;               // hides the global here\n' : ''}        printf("inner x = %d\\n", x);\n    }\n    for (int i = 1; i <= ${calls}; i++)\n        printf("call %d: c = %d\\n", i, counter());\n    return 0;\n}`,
    out,
  };
}

function Scope() {
  const [stat, setStat] = useState(true), [shadow, setShadow] = useState(true), [calls, setCalls] = useState(3);
  const m = scopeModel(stat, shadow, calls);
  return (
    <Card n={8} title={<>Scope and Lifetime (global, local, <code>static</code>, shadowing)</>} badge="where a name works vs how long it lives">
      <Controls>
        <Ctrl><input type="checkbox" checked={stat} onChange={e => setStat(e.target.checked)} /><b>static int c</b></Ctrl>
        <Ctrl><input type="checkbox" checked={shadow} onChange={e => setShadow(e.target.checked)} /><b>inner int x = 5</b></Ctrl>
        <Ctrl label="calls:"><input type="range" min={1} max={6} value={calls} onChange={e => setCalls(+e.target.value)} /><span className="mono">{calls}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="{ } makes a block"><Code src={m.src} /></Panel>
        <Panel title="stdout Output" aside={stat ? 'c survives between calls' : 'c restarts at 0'}><Out ret={`${calls} call${calls > 1 ? 's' : ''} to counter`}>{m.out}</Out>
          <div className="ig-tags" style={{ marginTop: 10 }}>
            <span className="ig-tag">x (global): file scope, whole run</span>
            {shadow && <span className="ig-tag">x (inner): this block only</span>}
            <span className="ig-tag">c: name only in counter, {stat ? 'lives the whole run' : 'dies at each return'}</span>
          </div>
        </Panel>
      </Grid2>
      <Note><b>Scope</b> is where a name can be used; <b>lifetime</b> is how long the memory exists. A local is created on each call and destroyed on return. A <code>static</code> local is initialised once and keeps its value. An inner name hides an outer one with the same name until its block ends.</Note>
    </Card>
  );
}

export function swapModel(a: number, b: number, ptr: boolean): Model {
  return {
    src: ptr
      ? `void swap(int *p, int *q) {\n    int t = *p;\n    *p = *q;\n    *q = t;\n}\n\nint main(void) {\n    int a = ${a}, b = ${b};\n    swap(&a, &b);\n    printf("a = %d, b = %d\\n", a, b);\n    return 0;\n}`
      : `void swap(int p, int q) {\n    int t = p;\n    p = q;\n    q = t;       // swaps the copies only\n}\n\nint main(void) {\n    int a = ${a}, b = ${b};\n    swap(a, b);\n    printf("a = %d, b = %d\\n", a, b);\n    return 0;\n}`,
    out: ptr ? `a = ${b}, b = ${a}\n` : `a = ${a}, b = ${b}\n`,
  };
}

function Swap() {
  const [a, setA] = useState(1), [b, setB] = useState(2), [ptr, setPtr] = useState(true);
  const m = swapModel(a, b, ptr);
  return (
    <Card n={9} title={<>Changing the Caller&apos;s Variables (<code>swap(&amp;a, &amp;b)</code>)</>} badge="pass the address">
      <Controls>
        <IntIn label="a:" v={a} set={setA} />
        <IntIn label="b:" v={b} set={setB} />
        <Ctrl><input type="checkbox" checked={ptr} onChange={e => setPtr(e.target.checked)} /><b>pass pointers</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={ptr ? 'p and q hold addresses' : 'p and q hold copies'}><Code src={m.src} /></Panel>
        <Panel title="stdout Output" aside={ptr ? 'swapped' : 'unchanged'}><Out ret={ptr ? 'main sees the swap' : 'main sees no change'}>{m.out}</Out>
          <div style={{ marginTop: 10 }}><Frames frames={[{ fn: 'main', vars: `a = ${a}, b = ${b} (before)`, note: 'at 0x7ffd1000 and 0x7ffd1004' },
            { fn: 'swap', vars: ptr ? 'p = 0x7ffd1000, q = 0x7ffd1004' : `p = ${a}, q = ${b}`, note: ptr ? '*p and *q are main\'s a and b' : 'its own copies' }]} /></div>
        </Panel>
      </Grid2>
      <Note>C always passes by value, but the value can be an address. With <code>&amp;a</code> the function receives where <code>a</code> lives and <code>*p</code> reaches back into the caller. This is how <code>scanf</code> fills your variables. The addresses shown are examples; a real run prints different ones.</Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('int add(int a, int b);'), 'Prototype (declaration)', 'Put it above the first call, often in a .h file.'],
    [c('int add(int a, int b) { return a + b; }'), 'Definition', 'Exactly one per program.'],
    [c('add(2, 3)'), 'Call; the expression is worth 5', 'Arguments match parameters by position.'],
    [c('void hello(void)'), 'No result, no parameters', <>{c('()')} without {c('void')} means &quot;unspecified&quot; before C23.</>],
    [c('return x;'), 'Ends the call, hands x back', 'Missing return in a non-void function is a bug.'],
    [c('f(n)'), 'f gets a copy of n', 'Changing the parameter never changes n.'],
    [c('f(&n)'), <>f gets {c('int *p')}; {c('*p = 1')} changes n</>, 'How a function changes the caller\'s variables.'],
    [c('f(arr)'), 'f gets a pointer to arr[0]', 'Pass the length too; writes reach the caller.'],
    [c('static int c = 0;'), 'Local name, lives all run', 'Initialised once, keeps its value.'],
    [c('factorial(n - 1)'), 'Recursion: one frame per level', 'Needs a base case or the stack overflows.'],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="functions at a glance" tone="green">
      <Cheat head={['Code', 'Meaning', 'Gotcha']} rows={rows} />
    </Card>
  );
}
