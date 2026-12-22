'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cells, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, num } from './kit';

/* Arithmetic and assignment operators, as stacked live cards. */
export default function ArithGuide() {
  return (
    <Guide nav={['Anatomy', '+ - *', 'Integer Division', 'Remainder %', 'int vs double', 'Compound =', '++ and --', 'Precedence', 'Order Matters', 'Cheat Sheet']}>
      <Anatomy /><AddSubMul /><IntDiv /><Remainder /><FloatDiv /><Compound /><IncDec /><Precedence /><Percent /><CheatSheet />
    </Guide>
  );
}

const INT_MIN = -2147483648, INT_MAX = 2147483647;
const clampInt = (n: number) => Math.max(INT_MIN, Math.min(INT_MAX, n));
const fits = (n: number) => n >= INT_MIN && n <= INT_MAX;

type Op = '+' | '-' | '*' | '/' | '%';
/** C int arithmetic on two ints. Returns null where C says the behaviour is undefined (overflow, divide by zero). */
function cOp(a: number, op: Op, b: number): number | null {
  if (op === '+') return fits(a + b) ? a + b : null;
  if (op === '-') return fits(a - b) ? a - b : null;
  if (op === '*') { const p = BigInt(a) * BigInt(b); return p >= BigInt(INT_MIN) && p <= BigInt(INT_MAX) ? Number(p) : null; }
  if (b === 0 || (a === INT_MIN && b === -1)) return null;
  return op === '/' ? Math.trunc(a / b) : a % b;
}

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

const Strip = ({ parts }: { parts: [string, string, string][] }) => (
  <div className="ig-strip">{parts.map(([t, l, c]) => <div key={l} className={`ig-part ${c}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}</div>
);
const Path = ({ steps }: { steps: [string, string][] }) => (
  <div className="ig-path">{steps.map(([b, s], i) => (
    <span key={i} style={{ display: 'contents' }}>{i > 0 && <span className="ig-arrow">→</span>}<div className="ig-box"><b>{b}</b><small>{s}</small></div></span>))}</div>
);

function Anatomy() {
  const [a, setA] = useState(17), [b, setB] = useState(5), [op, setOp] = useState<Op>('/');
  const r = cOp(a, op, b);
  return (
    <Card n={1} title={<>The Anatomy of an Arithmetic Statement (<code>int r = a / b;</code>)</>} badge="target = operand operator operand;" tone="green">
      <Controls>
        <Ctrl label="int a:"><input type="number" value={a} onChange={e => setA(clampInt(num(e.target.value)))} /></Ctrl>
        <Ctrl label="operator:"><select value={op} onChange={e => setOp(e.target.value as Op)}>{['+', '-', '*', '/', '%'].map(o => <option key={o}>{o}</option>)}</select></Ctrl>
        <Ctrl label="int b:"><input type="number" value={b} onChange={e => setB(clampInt(num(e.target.value)))} /></Ctrl>
      </Controls>
      <Strip parts={[['int r', 'Target', 'blue'], ['=', 'Assign', ''], [String(a), 'Left operand', 'amber'], [op, 'Operator', 'pink'], [String(b), 'Right operand', 'amber'], [';', 'End', '']]} />
      <Grid2>
        <Panel title="C Code" aside="right side first, then store">
          <Code src={`int a = ${a}, b = ${b};\nint r = a ${op} b;\nprintf("r = %d\\n", r);`} />
        </Panel>
        <Panel title="stdout Output" aside="int op int gives int">
          {r === null ? <Out head="no reliable output" ret="undefined">?</Out> : <Out ret={`returned ${`r = ${r}\n`.length} bytes`}>{`r = ${r}`}</Out>}
        </Panel>
      </Grid2>
      {r === null
        ? <Note warn>{b === 0 && (op === '/' || op === '%') ? <>Dividing by zero is undefined behaviour. On x86-64 the CPU faults and Linux kills the program with <code>SIGFPE</code>.</> : <>The true result does not fit in a 32-bit <code>int</code>. Signed overflow is undefined behaviour, so there is no output to show.</>}</Note>
        : <Note>The right side is worked out first, then the result is stored in the target. With two <code>int</code> operands the result is an <code>int</code>, so <code>/</code> drops any fraction.</Note>}
    </Card>
  );
}

function AddSubMul() {
  const [a, setA] = useState(17), [b, setB] = useState(5);
  const lines = (['+', '-', '*'] as Op[]).map(o => [o, cOp(a, o, b)] as const);
  const bad = lines.some(([, v]) => v === null) || a === INT_MIN;
  const out = lines.map(([o, v]) => `${a} ${o} ${b} = ${v}`).join('\n') + `\n-a = ${-a}`;
  return (
    <Card n={2} title={<>Add, Subtract, Multiply (<code>+</code>, <code>-</code>, <code>*</code>, unary <code>-</code>)</>} badge="32-bit int results">
      <Controls>
        <Ctrl label="int a:"><input type="range" min={-50} max={50} value={Math.max(-50, Math.min(50, a))} onChange={e => setA(+e.target.value)} /><input type="number" value={a} onChange={e => setA(clampInt(num(e.target.value)))} /></Ctrl>
        <Ctrl label="int b:"><input type="range" min={-50} max={50} value={Math.max(-50, Math.min(50, b))} onChange={e => setB(+e.target.value)} /><input type="number" value={b} onChange={e => setB(clampInt(num(e.target.value)))} /></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="one printf per operator">
          <Code src={`int a = ${a}, b = ${b};\nprintf("%d + %d = %d\\n", a, b, a + b);\nprintf("%d - %d = %d\\n", a, b, a - b);\nprintf("%d * %d = %d\\n", a, b, a * b);\nprintf("-a = %d\\n", -a);`} />
        </Panel>
        <Panel title="stdout Output" aside="exact while it fits">{bad ? <Out head="no reliable output" ret="undefined">?</Out> : <Out ret={`${out.length + 1} bytes in total`}>{out}</Out>}</Panel>
      </Grid2>
      {bad
        ? <Note warn>One of these results is outside the <code>int</code> range (-2147483648 to 2147483647). Signed overflow is undefined behaviour: the program may print anything. Use a wider type such as <code>long</code> when values can grow this big.</Note>
        : <Note>Whole-number arithmetic is exact as long as the result fits in the type. Subtraction can go negative, and <code>a - b - c</code> is worked out left to right.</Note>}
    </Card>
  );
}

function IntDiv() {
  const [a, setA] = useState(7), [b, setB] = useState(2);
  const combos: [number, number][] = [[a, b], [-a, b], [a, -b], [-a, -b]];
  const out = combos.map(([x, y]) => `${x} / ${y} = ${Math.trunc(x / y)}`).join('\n');
  return (
    <Card n={3} title={<>Integer Division (<code>/</code> truncates toward zero)</>} badge="7 / 2 is 3, -7 / 2 is -3" tone="pink">
      <Controls>
        <Ctrl label="a:"><input type="range" min={0} max={50} value={a} onChange={e => setA(+e.target.value)} /><span className="mono">{a}</span></Ctrl>
        <Ctrl label="b:"><input type="range" min={1} max={12} value={b} onChange={e => setB(+e.target.value)} /><span className="mono">{b}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="all four sign combinations">
          <Code src={combos.map(([x, y]) => `printf("%d / %d = %d\\n", ${x}, ${y}, ${x} / ${y});`).join('\n')} />
          <div style={{ marginTop: 10 }}><Cheat head={['Expression', 'Real quotient', 'C int result']} rows={combos.map(([x, y]) => [<code key="e">{x} / {y}</code>, (x / y).toFixed(3), <b key="r">{Math.trunc(x / y)}</b>])} /></div>
        </Panel>
        <Panel title="stdout Output" aside="fraction dropped"><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note>When both operands are integers, <code>/</code> throws away the fraction. It cuts toward zero, so <code>-7 / 2</code> is <code>-3</code>, not <code>-4</code>. Dividing by zero is undefined behaviour, which is why <code>b</code> here never reaches 0.</Note>
    </Card>
  );
}

function Remainder() {
  const [a, setA] = useState(17), [b, setB] = useState(5), [negA, setNegA] = useState(false), [negB, setNegB] = useState(false);
  const A = negA ? -a : a, B = negB ? -b : b;
  const q = Math.trunc(A / B), r = A % B;
  const out = `${A} / ${B} = ${q}\n${A} % ${B} = ${r}\ncheck: ${q * B + r}`;
  const full = Math.abs(q) * b;
  return (
    <Card n={4} title={<>Remainder (<code>%</code>, sign follows the left operand)</>} badge="(a / b) * b + a % b == a">
      <Controls>
        <Ctrl label="a:"><input type="range" min={0} max={40} value={a} onChange={e => setA(+e.target.value)} /><span className="mono">{a}</span></Ctrl>
        <Ctrl label="b:"><input type="range" min={1} max={10} value={b} onChange={e => setB(+e.target.value)} /><span className="mono">{b}</span></Ctrl>
        <Ctrl><input type="checkbox" checked={negA} onChange={e => setNegA(e.target.checked)} /><b>negative a</b></Ctrl>
        <Ctrl><input type="checkbox" checked={negB} onChange={e => setNegB(e.target.checked)} /><b>negative b</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="%% prints one %">
          <Code src={`int a = ${A}, b = ${B};\nprintf("%d / %d = %d\\n", a, b, a / b);\nprintf("%d %% %d = %d\\n", a, b, a % b);\nprintf("check: %d\\n", (a / b) * b + a % b);`} />
          <div className="ig-ptitle" style={{ marginTop: 10 }}><span>{a} items in groups of {b}</span><span className="mono">{Math.abs(q)} groups, {Math.abs(r)} left</span></div>
          <Cells text={'●'.repeat(a)} kind={(_, i) => i >= full ? 'zero' : Math.floor(i / b) % 2 ? 'plain' : 'data'} />
        </Panel>
        <Panel title="stdout Output" aside="quotient and remainder"><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note><code>%</code> gives what is left after integer division, and its sign always follows the left operand: <code>-17 % 5</code> is <code>-2</code>. Inside a <code>printf</code> format, write <code>%%</code> to print the <code>%</code> sign itself. <code>n % 2 == 0</code> is the usual even-number test.</Note>
    </Card>
  );
}

function FloatDiv() {
  const [x, setX] = useState(3), [y, setY] = useState(4);
  const d1 = Math.trunc(x / y), d2 = x / y, d3 = Math.trunc((x + y) / 2), d4 = (x + y) / 2;
  const out = `x / y           = ${cF(d1, 6)}\nx / (double)y   = ${cF(d2, 6)}\n(x + y) / 2     = ${cF(d3, 6)}\n(x + y) / 2.0   = ${cF(d4, 6)}`;
  return (
    <Card n={5} title={<>Integer vs Floating Division (<code>x / y</code>, <code>(double)x / y</code>, <code>/ 2.0</code>)</>} badge="one double operand is enough" tone="green">
      <Controls>
        <Ctrl label="int x:"><input type="range" min={0} max={20} value={x} onChange={e => setX(+e.target.value)} /><span className="mono">{x}</span></Ctrl>
        <Ctrl label="int y:"><input type="range" min={1} max={20} value={y} onChange={e => setY(+e.target.value)} /><span className="mono">{y}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="the type of the operands decides">
          <Code src={`int x = ${x}, y = ${y};\ndouble d1 = x / y;          // int division, then stored\ndouble d2 = x / (double)y;  // double division\ndouble d3 = (x + y) / 2;    // int division\ndouble d4 = (x + y) / 2.0;  // double division\nprintf("x / y           = %f\\n", d1);\nprintf("x / (double)y   = %f\\n", d2);\nprintf("(x + y) / 2     = %f\\n", d3);\nprintf("(x + y) / 2.0   = %f\\n", d4);`} />
        </Panel>
        <Panel title="stdout Output" aside="%f shows 6 decimals"><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note>Storing into a <code>double</code> does not help: <code>x / y</code> is already finished as <code>int</code> division before the store, so the fraction is lost. Make one operand a <code>double</code> first, with a cast or a literal such as <code>2.0</code>.</Note>
    </Card>
  );
}

function Compound() {
  const [s, setS] = useState(10), [add, setAdd] = useState(5), [mul, setMul] = useState(2), [sub, setSub] = useState(3), [div, setDiv] = useState(4), [mod, setMod] = useState(7);
  const steps: [string, string, (v: number) => number][] = [
    [`total += ${add};`, `total = total + ${add}`, v => v + add], [`total *= ${mul};`, `total = total * ${mul}`, v => v * mul],
    [`total -= ${sub};`, `total = total - ${sub}`, v => v - sub], [`total /= ${div};`, `total = total / ${div}`, v => Math.trunc(v / div)],
    [`total %= ${mod};`, `total = total % ${mod}`, v => v % mod],
  ];
  let v = s;
  const rows: ReactNode[][] = [[<code key="c">int total = {s};</code>, '', <b key="v">{s}</b>]];
  for (const [st, long, f] of steps) { v = f(v); rows.push([<code key="c">{st}</code>, <code key="l">{long}</code>, <b key="v">{v}</b>]); }
  const sl = (label: string, val: number, set: (n: number) => void, min: number, max: number) =>
    <Ctrl label={label}><input type="range" min={min} max={max} value={val} onChange={e => set(+e.target.value)} style={{ width: 80 }} /><span className="mono">{val}</span></Ctrl>;
  return (
    <Card n={6} title={<>Compound Assignment (<code>+=</code>, <code>-=</code>, <code>*=</code>, <code>/=</code>, <code>%=</code>)</>} badge="x op= y means x = x op y">
      <Controls>
        {sl('start:', s, setS, -20, 20)}{sl('+=', add, setAdd, 0, 20)}{sl('*=', mul, setMul, -5, 5)}{sl('-=', sub, setSub, 0, 20)}{sl('/=', div, setDiv, 1, 9)}{sl('%=', mod, setMod, 1, 9)}
      </Controls>
      <Grid2>
        <Panel title="C Code & Trace" aside="value after each line">
          <Code src={`int total = ${s};\n${steps.map(x => x[0]).join('\n')}\nprintf("total = %d\\n", total);`} />
          <div style={{ marginTop: 10 }}><Cheat head={['Line', 'Long form', 'total']} rows={rows} /></div>
        </Panel>
        <Panel title="stdout Output" aside="only the final value"><Out ret={`returned ${`total = ${v}\n`.length} bytes`}>{`total = ${v}`}</Out></Panel>
      </Grid2>
      <Note><code>total += 5</code> is short for <code>total = total + 5</code>. Each line works on the value left by the line before, so the order matters. <code>/=</code> and <code>%=</code> on an <code>int</code> follow the same integer rules as <code>/</code> and <code>%</code>.</Note>
    </Card>
  );
}

function IncDec() {
  const [i0, setI0] = useState(5), [form, setForm] = useState('i++');
  const post = form.startsWith('i');
  const delta = form.includes('++') ? 1 : -1;
  const iAfter = i0 + delta, a = post ? i0 : iAfter;
  const out = `i=${iAfter} a=${a}`;
  const steps: [string, string][] = post
    ? [[`a gets old i`, `a = ${i0}`], [`then i ${delta > 0 ? '+' : '-'}= 1`, `i = ${iAfter}`]]
    : [[`i ${delta > 0 ? '+' : '-'}= 1 first`, `i = ${iAfter}`], [`a gets new i`, `a = ${a}`]];
  return (
    <Card n={7} title={<>Increment &amp; Decrement (<code>i++</code>, <code>++i</code>, <code>i--</code>, <code>--i</code>)</>} badge="postfix: old value, prefix: new value" tone="pink">
      <Controls>
        <Ctrl label="int i:"><input type="range" min={-10} max={20} value={i0} onChange={e => setI0(+e.target.value)} /><span className="mono">{i0}</span></Ctrl>
        <Ctrl label="form:"><select value={form} onChange={e => setForm(e.target.value)}>{['i++', '++i', 'i--', '--i'].map(f => <option key={f}>{f}</option>)}</select></Ctrl>
      </Controls>
      <Path steps={steps} />
      <Grid2>
        <Panel title="C Code" aside={post ? 'postfix' : 'prefix'}>
          <Code src={`int i = ${i0};\nint a = ${form};\nprintf("i=%d a=%d\\n", i, a);`} />
        </Panel>
        <Panel title="stdout Output" aside="i always changes"><Out ret={`returned ${out.length + 1} bytes`}>{out}</Out></Panel>
      </Grid2>
      <Note warn>Both forms change <code>i</code> by one; they differ only in the value they hand back. As a statement on its own (<code>i++;</code>) there is no difference. Never change the same variable twice in one expression, as in <code>i++ + i++</code>: that is undefined behaviour.</Note>
    </Card>
  );
}

type Ex = { e: string; f: (a: number, b: number, c: number) => [string, string][] };
const EXPRS: Ex[] = [
  { e: 'a + b * c', f: (a, b, c) => [['b * c', `${b} * ${c} = ${b * c}`], ['a + ...', `${a} + ${b * c} = ${a + b * c}`]] },
  { e: '(a + b) * c', f: (a, b, c) => [['(a + b)', `${a} + ${b} = ${a + b}`], ['... * c', `${a + b} * ${c} = ${(a + b) * c}`]] },
  { e: 'a - b - c', f: (a, b, c) => [['a - b', `${a} - ${b} = ${a - b}`], ['... - c', `${a - b} - ${c} = ${a - b - c}`]] },
  { e: 'a - (b - c)', f: (a, b, c) => [['(b - c)', `${b} - ${c} = ${b - c}`], ['a - ...', `${a} - ${b - c} = ${a - (b - c)}`]] },
  { e: 'a / b * c', f: (a, b, c) => [['a / b', `${a} / ${b} = ${Math.trunc(a / b)}`], ['... * c', `${Math.trunc(a / b)} * ${c} = ${Math.trunc(a / b) * c}`]] },
  { e: 'a * c / b', f: (a, b, c) => [['a * c', `${a} * ${c} = ${a * c}`], ['... / b', `${a * c} / ${b} = ${Math.trunc(a * c / b)}`]] },
  { e: 'a + b % c', f: (a, b, c) => [['b % c', `${b} % ${c} = ${b % c}`], ['a + ...', `${a} + ${b % c} = ${a + b % c}`]] },
  { e: '-a + b * c', f: (a, b, c) => [['-a', `-${a} = ${-a}`], ['b * c', `${b} * ${c} = ${b * c}`], ['... + ...', `${-a} + ${b * c} = ${-a + b * c}`]] },
];

function Precedence() {
  const [ei, setEi] = useState(0), [a, setA] = useState(2), [b, setB] = useState(3), [c, setC] = useState(4);
  const steps = EXPRS[ei].f(a, b, c);
  const result = steps[steps.length - 1][1].split(' = ').pop()!;
  return (
    <Card n={8} title={<>Precedence &amp; Associativity (<code>* / %</code> before <code>+ -</code>, left to right)</>} badge="parentheses win">
      <Controls>
        <Ctrl label="expression:"><select value={ei} onChange={e => setEi(+e.target.value)}>{EXPRS.map((x, i) => <option key={x.e} value={i}>{x.e}</option>)}</select></Ctrl>
        <Ctrl label="a:"><input type="range" min={1} max={12} value={a} onChange={e => setA(+e.target.value)} style={{ width: 80 }} /><span className="mono">{a}</span></Ctrl>
        <Ctrl label="b:"><input type="range" min={1} max={12} value={b} onChange={e => setB(+e.target.value)} style={{ width: 80 }} /><span className="mono">{b}</span></Ctrl>
        <Ctrl label="c:"><input type="range" min={1} max={12} value={c} onChange={e => setC(+e.target.value)} style={{ width: 80 }} /><span className="mono">{c}</span></Ctrl>
      </Controls>
      <Path steps={steps.map(([x, y], i) => [`Step ${i + 1}: ${x}`, y])} />
      <Grid2>
        <Panel title="C Code" aside="grouping shown above">
          <Code src={`int a = ${a}, b = ${b}, c = ${c};\nint r = ${EXPRS[ei].e};\nprintf("%d\\n", r);`} />
        </Panel>
        <Panel title="stdout Output" aside="one int"><Out ret={`returned ${result.length + 1} bytes`}>{result}</Out></Panel>
      </Grid2>
      <Note>Unary <code>-</code> binds tightest, then <code>*</code>, <code>/</code>, <code>%</code>, then <code>+</code> and <code>-</code>. Operators of the same level group left to right, so <code>a / b * c</code> is <code>(a / b) * c</code>. When in doubt, add parentheses.</Note>
    </Card>
  );
}

function Percent() {
  const [used, setUsed] = useState(30), [total, setTotal] = useState(120);
  const p1 = Math.trunc(used / total) * 100, p2 = Math.trunc(used * 100 / total), p3 = cF(100.0 * used / total, 1);
  const out = `${p1}%\n${p2}%\n${p3}%`;
  return (
    <Card n={9} title={<>Order Matters: the Percentage Bug (<code>used / total * 100</code>)</>} badge="multiply before you divide" tone="green">
      <Controls>
        <Ctrl label="used:"><input type="range" min={0} max={200} value={used} onChange={e => setUsed(+e.target.value)} /><span className="mono">{used}</span></Ctrl>
        <Ctrl label="total:"><input type="range" min={1} max={200} value={total} onChange={e => setTotal(+e.target.value)} /><span className="mono">{total}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="same maths, three orders">
          <Code src={`int used = ${used}, total = ${total};\nprintf("%d%%\\n", used / total * 100);   // ${used} / ${total} = ${Math.trunc(used / total)} first\nprintf("%d%%\\n", used * 100 / total);   // ${used * 100} / ${total}\nprintf("%.1f%%\\n", 100.0 * used / total); // double maths`} />
        </Panel>
        <Panel title="stdout Output" aside="first line is the bug"><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note warn>With integers, <code>used / total</code> is 0 whenever <code>used</code> is smaller than <code>total</code>, and 0 times 100 is still 0. Multiply first, or switch to <code>double</code> with a literal such as <code>100.0</code>.</Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('a + b'), c('17 + 5'), c('22'), 'Signed overflow is undefined behaviour.'],
    [c('a - b'), c('5 - 17'), c('-12'), <>{c('a - b - c')} is {c('(a - b) - c')}.</>],
    [c('a * b'), c('17 * 5'), c('85'), 'Binds tighter than + and -.'],
    [c('a / b'), <>{c('7 / 2')}, {c('-7 / 2')}</>, <>{c('3')}, {c('-3')}</>, 'int / int drops the fraction, toward zero.'],
    [c('a % b'), <>{c('17 % 5')}, {c('-17 % 5')}</>, <>{c('2')}, {c('-2')}</>, 'Sign follows the left operand. ints only.'],
    [c('x / 2.0'), c('7 / 2.0'), c('3.500000'), 'One double operand makes it double division.'],
    [<>{c('+=')} {c('-=')} {c('*=')} {c('/=')} {c('%=')}</>, c('x += 5'), c('x = x + 5'), 'Updates x in place.'],
    [c('i++'), c('a = i++'), 'a = old i', 'i still goes up by one.'],
    [c('++i'), c('a = ++i'), 'a = new i', 'Same as i++ when used alone.'],
    [c('( )'), c('(2 + 3) * 4'), c('20'), <>Without them: {c('2 + 3 * 4')} is 14.</>],
    [c('x / 0'), c('7 / 0'), '(none)', <>Undefined behaviour; {c('SIGFPE')} on x86-64.</>],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="int arithmetic" tone="green">
      <Cheat head={['Operator', 'Example', 'Result', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
