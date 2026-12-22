'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel } from './kit';

/* Comparison and logical operators, as stacked live cards. */
export default function LogicGuide() {
  return (
    <Guide nav={['Anatomy', 'Comparisons', 'AND &&', 'OR ||', 'NOT !', 'Truthiness', 'Short-Circuit', 'Results Are int', '= vs ==', 'Cheat Sheet']}>
      <Anatomy /><Compare /><And /><Or /><Not /><Truthy /><ShortCircuit /><IntResults /><AssignGotcha /><CheatSheet />
    </Guide>
  );
}

type Rel = '==' | '!=' | '<' | '>' | '<=' | '>=';
const RELS: Rel[] = ['==', '!=', '<', '>', '<=', '>='];
const rel = (a: number, op: Rel, b: number) => +(op === '==' ? a === b : op === '!=' ? a !== b : op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : a >= b);

const Path = ({ steps }: { steps: [string, string, boolean?][] }) => (
  <div className="ig-path">{steps.map(([b, s, dim], i) => (
    <span key={i} style={{ display: 'contents' }}>{i > 0 && <span className="ig-arrow">→</span>}
      <div className="ig-box" style={dim ? { opacity: 0.55, borderTopColor: 'var(--pink)' } : undefined}><b>{b}</b><small>{s}</small></div></span>))}</div>
);
const range = (label: string, v: number, set: (n: number) => void, min: number, max: number) =>
  <Ctrl label={label}><input type="range" min={min} max={max} value={v} onChange={e => set(+e.target.value)} style={{ width: 100 }} /><span className="mono">{v}</span></Ctrl>;
/** C's && and ||: always the int 0 or 1, never an operand's value. */
const cAnd = (a: number, b: number) => +(a !== 0 && b !== 0), cOr = (a: number, b: number) => +(a !== 0 || b !== 0);
const Bytes = (s: string) => `${s.length + 1} bytes`;

function Anatomy() {
  const [x, setX] = useState(15), [lo, setLo] = useState(10), [hi, setHi] = useState(20);
  const [op1, setOp1] = useState<Rel>('>='), [lg, setLg] = useState('&&'), [op2, setOp2] = useState<Rel>('<=');
  const L = rel(x, op1, lo), R = rel(x, op2, hi);
  const skipped = lg === '&&' ? L === 0 : L === 1;
  const r = lg === '&&' ? cAnd(L, R) : cOr(L, R);
  const out = `r = ${r}`;
  return (
    <Card n={1} title={<>The Anatomy of a Condition (<code>(x &gt;= lo) &amp;&amp; (x &lt;= hi)</code>)</>} badge="comparison, logical op, comparison" tone="green">
      <Controls>
        {range('x:', x, setX, 0, 30)}{range('lo:', lo, setLo, 0, 30)}{range('hi:', hi, setHi, 0, 30)}
        <Ctrl label="op 1:"><select value={op1} onChange={e => setOp1(e.target.value as Rel)}>{RELS.map(o => <option key={o}>{o}</option>)}</select></Ctrl>
        <Ctrl label="logic:"><select value={lg} onChange={e => setLg(e.target.value)}><option>&amp;&amp;</option><option>||</option></select></Ctrl>
        <Ctrl label="op 2:"><select value={op2} onChange={e => setOp2(e.target.value as Rel)}>{RELS.map(o => <option key={o}>{o}</option>)}</select></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[[`x ${op1} lo`, `Left: ${L}`, 'blue'], [lg, 'Logical', 'pink'], [`x ${op2} hi`, skipped ? 'Right: skipped' : `Right: ${R}`, skipped ? '' : 'blue'], [String(r), 'Result (int)', 'amber']].map(([t, l, c]) =>
          <div key={l + t} className={`ig-part ${c}`} style={l.endsWith('skipped') ? { opacity: 0.55 } : undefined}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="the answer is an int">
          <Code src={`int x = ${x}, lo = ${lo}, hi = ${hi};\nint r = (x ${op1} lo) ${lg} (x ${op2} hi);\nprintf("r = %d\\n", r);`} />
        </Panel>
        <Panel title="stdout Output" aside="1 = true, 0 = false"><Out ret={`returned ${Bytes(out)}`}>{out}</Out></Panel>
      </Grid2>
      <Note>A comparison answers a yes/no question with an <code>int</code>: 1 or 0. <code>&amp;&amp;</code> and <code>||</code> join two answers into one, and they read the left side first. If the left side already decides the result, the right side is never evaluated.</Note>
    </Card>
  );
}

function Compare() {
  const [a, setA] = useState(5), [b, setB] = useState(3);
  const out = RELS.map(o => `${a} ${o} ${b} -> ${rel(a, o, b)}`).join('\n');
  return (
    <Card n={2} title={<>Comparison Operators (<code>==</code>, <code>!=</code>, <code>&lt;</code>, <code>&gt;</code>, <code>&lt;=</code>, <code>&gt;=</code>)</>} badge="each gives 0 or 1">
      <Controls>{range('int a:', a, setA, -10, 10)}{range('int b:', b, setB, -10, 10)}</Controls>
      <div className="ig-tiles" style={{ marginBottom: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))' }}>{RELS.map(o => {
        const v = rel(a, o, b);
        return <div key={o} className="ig-tile" style={{ borderColor: v ? 'var(--green)' : 'var(--line)', background: v ? 'var(--green-soft)' : undefined, textAlign: 'center' }}>
          <code style={{ fontWeight: 700 }}>a {o} b</code><div className="mono" style={{ fontSize: 20, fontWeight: 700, color: v ? 'var(--green-ink)' : 'var(--soft)' }}>{v}</div></div>;
      })}</div>
      <Grid2>
        <Panel title="C Code" aside="six questions">
          <Code src={`int a = ${a}, b = ${b};\n${RELS.map(o => `printf("%d ${o} %d -> %d\\n", a, b, a ${o} b);`).join('\n')}`} />
        </Panel>
        <Panel title="stdout Output" aside="int 1 or int 0"><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note><code>==</code> tests, <code>=</code> stores: mixing them up is the classic C bug (card 9). Avoid <code>==</code> on floating values: <code>0.1 + 0.2 == 0.3</code> is 0 because neither side is stored exactly.</Note>
    </Card>
  );
}

function TruthTable({ op, a, b }: { op: '&&' | '||'; a: number; b: number }) {
  const rows: ReactNode[][] = [[0, 0], [0, 1], [1, 0], [1, 1]].map(([x, y]) => {
    const on = +!!a === x && +!!b === y;
    const v = op === '&&' ? +(x && y) : +(x || y);
    const skip = op === '&&' ? x === 0 : x === 1;
    const cell = (t: ReactNode) => on ? <b style={{ color: 'var(--green-ink)' }}>{t}</b> : t;
    return [cell(x ? 'true (non-zero)' : 'false (0)'), cell(y ? 'true (non-zero)' : 'false (0)'), cell(v), cell(skip ? 'skipped' : 'evaluated'), on ? <b style={{ color: 'var(--green-ink)' }}>◀ now</b> : ''];
  });
  return <Cheat head={['left', 'right', `left ${op} right`, 'right side', '']} rows={rows} />;
}

function And() {
  const [a, setA] = useState(7), [b, setB] = useState(2);
  const r = a ? 1 : 0, n = a ? 1 : 0;
  const out = `${cAnd(a, b)}\nr=${r} n=${n}`;
  return (
    <Card n={3} title={<>Logical AND (<code>&amp;&amp;</code>)</>} badge="1 only if both are true" tone="pink">
      <Controls>{range('int a:', a, setA, -3, 9)}{range('int b:', b, setB, -3, 9)}</Controls>
      <Grid2>
        <Panel title="C Code & Truth Table" aside="false left skips the right">
          <Code src={`int a = ${a}, b = ${b}, n = 0;\nprintf("%d\\n", a && b);\nint r = a && ++n;   // ++n runs only if a is true\nprintf("r=%d n=%d\\n", r, n);`} />
          <div style={{ marginTop: 10 }}><TruthTable op="&&" a={a} b={b} /></div>
        </Panel>
        <Panel title="stdout Output" aside={a ? 'right side ran' : 'right side skipped'}><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note><code>a &amp;&amp; b</code> is 1 when both sides are non-zero, else 0. It is never the value of <code>b</code>: <code>7 &amp;&amp; 2</code> is 1. When <code>a</code> is 0, C does not even look at the right side, so <code>++n</code> never runs and <code>n</code> stays 0.</Note>
    </Card>
  );
}

function Or() {
  const [a, setA] = useState(0), [b, setB] = useState(4);
  const n = a ? 0 : 1;
  const out = `${cOr(a, b)}\nr=1 n=${n}`;
  return (
    <Card n={4} title={<>Logical OR (<code>||</code>)</>} badge="1 if at least one is true">
      <Controls>{range('int a:', a, setA, -3, 9)}{range('int b:', b, setB, -3, 9)}</Controls>
      <Grid2>
        <Panel title="C Code & Truth Table" aside="true left skips the right">
          <Code src={`int a = ${a}, b = ${b}, n = 0;\nprintf("%d\\n", a || b);\nint r = a || ++n;   // ++n runs only if a is false\nprintf("r=%d n=%d\\n", r, n);`} />
          <div style={{ marginTop: 10 }}><TruthTable op="||" a={a} b={b} /></div>
        </Panel>
        <Panel title="stdout Output" aside={a ? 'right side skipped' : 'right side ran'}><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note><code>a || b</code> is 1 when at least one side is non-zero. Once the left side is true the answer is known, so the right side is skipped. Here <code>++n</code> is 1, which is true, so <code>r</code> is always 1; only <code>n</code> shows whether it ran.</Note>
    </Card>
  );
}

function Not() {
  const [x, setX] = useState(5);
  const out = `x = ${x}\n!x = ${+!x}\n!!x = ${+!!x}`;
  return (
    <Card n={5} title={<>Logical NOT (<code>!</code>, <code>!!</code>)</>} badge="0 becomes 1, anything else becomes 0" tone="green">
      <Controls>{range('int x:', x, setX, -5, 5)}</Controls>
      <div className="ig-path">
        <div className="ig-box"><b>x</b><small>{x}</small></div><span className="ig-arrow">→</span>
        <div className="ig-box"><b>!x</b><small>{+!x} ({x ? 'x was non-zero' : 'x was 0'})</small></div><span className="ig-arrow">→</span>
        <div className="ig-box"><b>!!x</b><small>{+!!x} (squashed to 0 or 1)</small></div>
      </div>
      <Grid2>
        <Panel title="C Code" aside="unary, binds tightly">
          <Code src={`int x = ${x};\nprintf("x = %d\\n", x);\nprintf("!x = %d\\n", !x);\nprintf("!!x = %d\\n", !!x);`} />
        </Panel>
        <Panel title="stdout Output" aside="always 0 or 1"><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note><code>!</code> flips truth: 0 becomes 1 and every non-zero value becomes 0. <code>!!x</code> turns any value into a clean 0 or 1. <code>!</code> binds tighter than <code>==</code>, so <code>!a == b</code> means <code>(!a) == b</code>.</Note>
    </Card>
  );
}

const TRUTHY: Record<string, { decl: (v: string) => string; vals: [string, number][]; eq1: boolean }> = {
  int: { decl: v => `int x = ${v};`, vals: [['-3', -3], ['-1', -1], ['0', 0], ['1', 1], ['2', 2], ['42', 42]], eq1: true },
  double: { decl: v => `double x = ${v};`, vals: [['0.0', 0], ['-0.0', 0], ['0.001', 0.001], ['1.0', 1], ['2.5', 2.5]], eq1: true },
  char: { decl: v => `char x = ${v};`, vals: [["'\\0'", 0], ["'0'", 48], ["' '", 32], ["'A'", 65]], eq1: true },
  pointer: { decl: v => v === 'NULL' ? 'int *x = NULL;' : `int n = 5;\nint *x = ${v};`, vals: [['NULL', 0], ['&n', 1]], eq1: false },
};

function Truthy() {
  const [kind, setKind] = useState('char'), [vi, setVi] = useState(1);
  const k = TRUTHY[kind], [lit, val] = k.vals[Math.min(vi, k.vals.length - 1)];
  const t = val !== 0, eq = val === 1 && kind !== 'pointer';
  const out = `if (x)      -> ${t}` + (k.eq1 ? `\nif (x == 1) -> ${eq}` : '');
  return (
    <Card n={6} title={<>Truthiness: 0 Is False, Non-Zero Is True (<code>if (x)</code>)</>} badge="any scalar can be a condition">
      <Controls>
        <Ctrl label="type:"><select value={kind} onChange={e => { setKind(e.target.value); setVi(0); }}>{Object.keys(TRUTHY).map(x => <option key={x}>{x}</option>)}</select></Ctrl>
        <Ctrl label="value:"><select value={Math.min(vi, k.vals.length - 1)} onChange={e => setVi(+e.target.value)}>{k.vals.map(([l], i) => <option key={l} value={i}>{l}</option>)}</select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="no == needed">
          <Code src={`${k.decl(lit)}\nif (x) printf("if (x)      -> true\\n");\nelse   printf("if (x)      -> false\\n");${k.eq1 ? `\nif (x == 1) printf("if (x == 1) -> true\\n");\nelse        printf("if (x == 1) -> false\\n");` : ''}`} />
        </Panel>
        <Panel title="stdout Output" aside={t ? 'non-zero: true' : 'zero: false'}><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note>A condition is false only when the value is zero: <code>0</code>, <code>0.0</code>, <code>-0.0</code>, <code>&apos;\0&apos;</code> or a null pointer. Everything else is true, including <code>-1</code> and the digit <code>&apos;0&apos;</code> (code 48). So write <code>if (x)</code>, not <code>if (x == 1)</code>: a true value is not always 1.</Note>
    </Card>
  );
}

function ShortCircuit() {
  const [count, setCount] = useState(0), [total, setTotal] = useState(100), [guardFirst, setGuardFirst] = useState(true);
  const guard = +(count !== 0), ratio = count ? Math.trunc(total / count) : 0, test = +(ratio > 5);
  const ub = !guardFirst && count === 0;
  const res = guard && test;
  const cond = guardFirst ? 'count != 0 && total / count > 5' : 'total / count > 5 && count != 0';
  const steps: [string, string, boolean?][] = guardFirst
    ? [['count != 0', `→ ${guard}`], ['total / count > 5', guard ? `${total} / ${count} = ${ratio} → ${test}` : 'skipped', !guard], ['branch', res ? 'high' : 'not high']]
    : [['total / count > 5', ub ? `${total} / 0: undefined` : `${total} / ${count} = ${ratio} → ${test}`], ['count != 0', ub ? 'never reached' : test ? `→ ${guard}` : 'skipped', ub || !test], ['branch', ub ? '?' : res ? 'high' : 'not high']];
  return (
    <Card n={7} title={<>Short-Circuit Evaluation (<code>count != 0 &amp;&amp; total / count &gt; 5</code>)</>} badge="the left side guards the right" tone="pink">
      <Controls>
        {range('count:', count, setCount, 0, 5)}{range('total:', total, setTotal, 0, 100)}
        <Ctrl><input type="checkbox" checked={guardFirst} onChange={e => setGuardFirst(e.target.checked)} /><b>guard on the left</b></Ctrl>
      </Controls>
      <Path steps={steps} />
      <Grid2>
        <Panel title="C Code" aside={guardFirst ? 'safe order' : 'unsafe order'}>
          <Code src={`int count = ${count}, total = ${total};\nif (${cond})\n    printf("high\\n");\nelse\n    printf("not high\\n");`} />
        </Panel>
        <Panel title="stdout Output" aside="one branch runs">
          {ub ? <Out head="no reliable output" ret="undefined">?</Out> : <Out ret={`returned ${Bytes(res ? 'high' : 'not high')}`}>{res ? 'high' : 'not high'}</Out>}
        </Panel>
      </Grid2>
      {ub
        ? <Note warn>With the division first and <code>count</code> 0, <code>total / count</code> divides by zero before the guard is ever checked. That is undefined behaviour; on x86-64 Linux the program dies with <code>SIGFPE</code>. Put the guard on the left.</Note>
        : <Note><code>&amp;&amp;</code> stops at the first false side and <code>||</code> stops at the first true side. Put the cheap or protective test on the left, so the risky one (a division, a pointer access) runs only when it is safe.</Note>}
    </Card>
  );
}

function IntResults() {
  const [a, setA] = useState(3), [b, setB] = useState(2), [c, setC] = useState(1);
  const pos = +(a > 0) + +(b > 0) + +(c > 0), chain = +(+(a < b) < c), real = +(a < b && b < c);
  const out = `positives = ${pos}\na && b = ${cAnd(a, b)}, a & b = ${a & b}\na < b < c      = ${chain}\na < b && b < c = ${real}`;
  return (
    <Card n={8} title={<>Results Are Plain <code>int</code>s (<code>(a &gt; 0) + (b &gt; 0)</code>, <code>&amp;&amp;</code> vs <code>&amp;</code>, <code>a &lt; b &lt; c</code>)</>} badge="0 and 1 you can add">
      <Controls>{range('int a:', a, setA, -5, 5)}{range('int b:', b, setB, -5, 5)}{range('int c:', c, setC, -5, 5)}</Controls>
      <Grid2>
        <Panel title="C Code" aside="gcc -Wall warns on line 4">
          <Code src={`int a = ${a}, b = ${b}, c = ${c};\nprintf("positives = %d\\n", (a > 0) + (b > 0) + (c > 0));\nprintf("a && b = %d, a & b = %d\\n", a && b, a & b);\nprintf("a < b < c      = %d\\n", a < b < c);\nprintf("a < b && b < c = %d\\n", a < b && b < c);`} />
          <div className="ig-path" style={{ marginTop: 10 }}>
            <div className="ig-box"><b>a &lt; b</b><small>{a} &lt; {b} → {+(a < b)}</small></div><span className="ig-arrow">→</span>
            <div className="ig-box" style={chain !== real ? { borderTopColor: 'var(--pink)' } : undefined}><b>(that) &lt; c</b><small>{+(a < b)} &lt; {c} → {chain}</small></div>
          </div>
        </Panel>
        <Panel title="stdout Output" aside={chain !== real ? 'chain gives the wrong answer' : 'same answer this time'}><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      <Note warn>Because every comparison is an <code>int</code> 0 or 1, you can add them to count how many are true. The same fact causes two bugs: <code>&amp;</code> works bit by bit, so <code>6 &amp; 1</code> is 0 while <code>6 &amp;&amp; 1</code> is 1; and <code>a &lt; b &lt; c</code> compares the 0/1 result of <code>a &lt; b</code> with <code>c</code>. Write <code>a &lt; b &amp;&amp; b &lt; c</code>.</Note>
    </Card>
  );
}

function AssignGotcha() {
  const [port, setPort] = useState(22), [typo, setTypo] = useState(true), [target, setTarget] = useState(8080);
  const after = typo ? target : port;
  const taken = typo ? target !== 0 : port === target;
  const line1 = taken ? `admin port ${after}` : `port ${after}`;
  const out = `${line1}\nport is now ${after}`;
  return (
    <Card n={9} title={<>Assignment vs Equality (<code>=</code> vs <code>==</code>)</>} badge="if (port = 8080) is always true" tone="green">
      <Controls>
        <Ctrl label="int port:"><select value={port} onChange={e => setPort(+e.target.value)}>{[0, 22, 80, 8080].map(p => <option key={p}>{p}</option>)}</select></Ctrl>
        <Ctrl label="compare with:"><select value={target} onChange={e => setTarget(+e.target.value)}>{[8080, 0].map(p => <option key={p}>{p}</option>)}</select></Ctrl>
        <Ctrl><input type="checkbox" checked={typo} onChange={e => setTypo(e.target.checked)} /><b>typo: = instead of ==</b></Ctrl>
      </Controls>
      <div className="ig-path">
        <div className="ig-box"><b>{typo ? `port = ${target}` : `port == ${target}`}</b><small>{typo ? `stores ${target}, value is ${target}` : `${port} == ${target} → ${+taken}`}</small></div><span className="ig-arrow">→</span>
        <div className="ig-box" style={typo ? { borderTopColor: 'var(--pink)' } : undefined}><b>condition</b><small>{taken ? 'non-zero: true' : 'zero: false'}</small></div><span className="ig-arrow">→</span>
        <div className="ig-box"><b>port afterwards</b><small>{after}{typo && after !== port ? ` (was ${port})` : ''}</small></div>
      </div>
      <Grid2>
        <Panel title="C Code" aside={typo ? 'compiles, with a warning' : 'correct'}>
          <Code src={`int port = ${port};\nif (port ${typo ? '=' : '=='} ${target}) {\n    printf("admin port %d\\n", port);\n} else {\n    printf("port %d\\n", port);\n}\nprintf("port is now %d\\n", port);`} />
        </Panel>
        <Panel title="stdout Output" aside={typo ? 'port was overwritten' : 'port unchanged'}><Out ret={`${out.length + 1} bytes in total`}>{out}</Out></Panel>
      </Grid2>
      {typo
        ? <Note warn><code>port = {target}</code> stores {target} and the condition becomes {target}, so the branch is {target ? 'always' : 'never'} taken and the old value is lost. gcc -Wall warns: <code>suggest parentheses around assignment used as truth value</code>.</Note>
        : <Note><code>==</code> only reads <code>port</code>, so its value is unchanged. Some people write the constant first (<code>8080 == port</code>), because <code>8080 = port</code> fails to compile.</Note>}
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [<>{c('==')} {c('!=')}</>, c('5 == 5'), c('1'), <>{c('=')} stores, {c('==')} tests.</>],
    [<>{c('<')} {c('>')} {c('<=')} {c('>=')}</>, c('3 > 5'), c('0'), <>{c('a < b < c')} does not test a range.</>],
    [c('&&'), c('7 && 2'), c('1'), 'Skips the right side if the left is 0.'],
    [c('||'), c('0 || 4'), c('1'), 'Skips the right side if the left is non-zero.'],
    [c('!'), c('!5'), c('0'), <>{c('!a == b')} means {c('(!a) == b')}.</>],
    [c('!!x'), c('!!-3'), c('1'), 'Turns any value into 0 or 1.'],
    [c('if (x)'), c("if ('0')"), 'true', <>Only zero is false. {c("'0'")} is 48.</>],
    [c('&'), c('6 & 1'), c('0'), <>Bitwise, not logical. Both sides always run.</>],
    [c('(a > 0) + (b > 0)'), c('(3 > 0) + (-2 > 0)'), c('1'), 'Results are ints, so they add.'],
    [c('x == 0.3'), c('0.1 + 0.2 == 0.3'), c('0'), 'Avoid == on floating values.'],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="results are int 0 or 1" tone="green">
      <Cheat head={['Operator', 'Example', 'Result', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
