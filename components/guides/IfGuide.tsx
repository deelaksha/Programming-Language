'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, num } from './kit';

/* if, else, else if, nesting, the ternary operator and the classic gotchas, as stacked live cards. */
export default function IfGuide() {
  return (
    <Guide nav={['Anatomy', 'True & False', 'if / else', 'else if', 'Nested if', 'Dangling else', 'Braces', '= vs ==', 'Ternary', 'Cheat Sheet']}>
      <Anatomy /><Truth /><IfElse /><Ladder /><Nested /><Dangling /><Braces /><Assign /><Ternary /><CheatSheet />
    </Guide>
  );
}

type Op = '>' | '<' | '>=' | '<=' | '==' | '!=';
const OPS: Op[] = ['>', '<', '>=', '<=', '==', '!='];
const cmp = (a: number, op: Op, b: number) =>
  op === '>' ? a > b : op === '<' ? a < b : op === '>=' ? a >= b : op === '<=' ? a <= b : op === '==' ? a === b : a !== b;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const bit = (b: boolean) => (b ? 1 : 0);

/** A flow box that is lit when its path runs and dimmed when it is skipped. */
const Box = ({ on, title, sub }: { on: boolean; title: ReactNode; sub?: ReactNode }) =>
  <div className={`ig-box ${on ? 'ig-g2-on' : 'ig-g2-off'}`}><b>{title}</b>{sub && <small>{sub}</small>}</div>;
const Arrow = () => <span className="ig-arrow">→</span>;

function Anatomy() {
  const [x, setX] = useState(7), [op, setOp] = useState<Op>('>'), [k, setK] = useState(5), [hasElse, setElse] = useState(true);
  const c = cmp(x, op, k);
  const code = `int x = ${x};\nif (x ${op} ${k}) {\n    printf("yes: x ${op} ${k}\\n");\n}${hasElse ? ` else {\n    printf("no\\n");\n}` : ''}\nprintf("done\\n");`;
  const out = (c ? `yes: x ${op} ${k}\n` : hasElse ? 'no\n' : '') + 'done\n';
  return (
    <Card n={1} title={<>The Anatomy of <code>if</code></>} badge="if (condition) { ... } else { ... }" tone="green">
      <Controls>
        <Ctrl label="int x:"><input type="range" min={-10} max={20} value={x} onChange={e => setX(+e.target.value)} /><span className="mono">{x}</span></Ctrl>
        <Ctrl label="operator:"><select value={op} onChange={e => setOp(e.target.value as Op)}>{OPS.map(o => <option key={o} value={o}>{o}</option>)}</select></Ctrl>
        <Ctrl label="compare to:"><input type="number" value={k} onChange={e => setK(clamp(num(e.target.value), -99, 99))} /></Ctrl>
        <Ctrl><input type="checkbox" checked={hasElse} onChange={e => setElse(e.target.checked)} /><b>else branch</b></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[['if', 'Keyword', ''], [`(x ${op} ${k})`, `Condition = ${bit(c)}`, 'blue'], ['{ … }', 'Then block', c ? '' : 'pink'], [hasElse ? 'else { … }' : '∅', 'Else block', 'amber']].map(([t, l, cl]) =>
          <div key={l} className={`ig-part ${cl}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="live condition"><Code src={code} /></Panel>
        <Panel title="stdout Output" aside={`x ${op} ${k} is ${c ? 'true (1)' : 'false (0)'}`}>
          <Out ret={c ? 'then block ran' : hasElse ? 'else block ran' : 'block skipped'}>{out}</Out>
          <div className="ig-path" style={{ marginTop: 10 }}>
            <Box on title={`x ${op} ${k} ?`} sub={c ? 'true' : 'false'} /><Arrow />
            <Box on={c} title="then" sub="yes: …" />
            {hasElse && <Box on={!c} title="else" sub="no" />}<Arrow />
            <Box on title="after" sub="done" />
          </div>
        </Panel>
      </Grid2>
      <Note>The condition is evaluated once. Exactly one of the two blocks runs, then the program carries on after the whole <code>if</code>. Without an <code>else</code>, a false condition simply skips the block.</Note>
    </Card>
  );
}

function Truth() {
  const [x, setX] = useState(2);
  const out = `x      = ${x}\n!x     = ${bit(!x)}\nx != 0 = ${bit(x !== 0)}\nx == 1 = ${bit(x === 1)}\n${x ? 'if (x) runs the then block' : 'if (x) runs the else block'}\n`;
  return (
    <Card n={2} title={<>Truth in C (<code>if (x)</code>, <code>!x</code>, <code>x != 0</code>)</>} badge="0 = false, non-zero = true">
      <Controls><Ctrl label="int x:"><input type="range" min={-5} max={5} value={clamp(x, -5, 5)} onChange={e => setX(+e.target.value)} />
        <input type="number" value={x} onChange={e => setX(clamp(num(e.target.value), -9999, 9999))} /></Ctrl></Controls>
      <Grid2>
        <Panel title="C Code" aside="comparisons give 0 or 1">
          <Code src={`int x = ${x};\nprintf("x      = %d\\n", x);\nprintf("!x     = %d\\n", !x);\nprintf("x != 0 = %d\\n", x != 0);\nprintf("x == 1 = %d\\n", x == 1);\nif (x)\n    printf("if (x) runs the then block\\n");\nelse\n    printf("if (x) runs the else block\\n");`} />
        </Panel>
        <Panel title="stdout Output" aside={x ? 'x is true' : 'x is false'}><Out ret="5 printf calls">{out}</Out></Panel>
      </Grid2>
      <Note>C has no special true value in an <code>if</code>: <b>0 is false and every other value is true</b>, negatives included. So <code>if (x)</code> means <code>if (x != 0)</code>. Testing <code>x == 1</code> is a gotcha: it is false for <code>x = 2</code>, even though 2 counts as true.</Note>
    </Card>
  );
}

function IfElse() {
  const [n, setN] = useState(-3), [bad, setBad] = useState(false);
  const r = n % 2;
  const even = bad ? r !== 1 : r === 0;
  const code = bad
    ? `int n = ${n};\nif (n % 2 == 1) {\n    printf("%d is odd\\n", n);\n} else {\n    printf("%d is even\\n", n);\n}\nprintf("n %% 2 = %d\\n", n % 2);`
    : `int n = ${n};\nif (n % 2 == 0) {\n    printf("%d is even\\n", n);\n} else {\n    printf("%d is odd\\n", n);\n}\nprintf("n %% 2 = %d\\n", n % 2);`;
  const out = `${n} is ${even ? 'even' : 'odd'}\nn % 2 = ${r}\n`;
  const wrong = bad && r === -1;
  return (
    <Card n={3} title={<>Two Branches (<code>if</code> … <code>else</code>)</>} badge="exactly one block runs" tone="pink">
      <Controls>
        <Ctrl label="int n:"><input type="range" min={-9} max={9} value={clamp(n, -9, 9)} onChange={e => setN(+e.target.value)} /><input type="number" value={n} onChange={e => setN(clamp(num(e.target.value), -9999, 9999))} /></Ctrl>
        <Ctrl><input type="checkbox" checked={bad} onChange={e => setBad(e.target.checked)} /><b>test n % 2 == 1 instead</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="% keeps the sign of n"><Code src={code} /></Panel>
        <Panel title="stdout Output" aside={wrong ? 'wrong answer' : 'correct'}><Out ret={`n % 2 is ${r}`}>{out}</Out></Panel>
      </Grid2>
      <Note warn={wrong}>In C the result of <code>%</code> takes the sign of the left operand, so <code>-3 % 2</code> is <code>-1</code>, not <code>1</code>. Testing <code>n % 2 == 0</code> works for every int; testing <code>n % 2 == 1</code> calls every negative odd number even.</Note>
    </Card>
  );
}

function Ladder() {
  const [t, setT] = useState(90), [wrongOrder, setWrong] = useState(false);
  const tests: [number, string][] = wrongOrder ? [[70, 'warning'], [85, 'critical']] : [[85, 'critical'], [70, 'warning']];
  let hit = -1;
  for (let i = 0; i < tests.length; i++) if (t > tests[i][0]) { hit = i; break; }
  const word = hit >= 0 ? tests[hit][1] : 'normal';
  const code = `int temp = ${t};\nif (temp > ${tests[0][0]}) {\n    printf("${tests[0][1]}\\n");\n} else if (temp > ${tests[1][0]}) {\n    printf("${tests[1][1]}\\n");\n} else {\n    printf("normal\\n");\n}`;
  const rows: ReactNode[][] = tests.map(([lim, w], i) => [<code key="c">temp &gt; {lim}</code>,
    hit >= 0 && i > hit ? <i key="v">not checked</i> : <code key="v">{t} &gt; {lim} → {bit(t > lim)}</code>,
    hit === i ? <b key="r">runs: {w}</b> : hit >= 0 && i > hit ? 'skipped' : 'false, go on']);
  rows.push([<code key="c">else</code>, hit >= 0 ? <i key="v">not reached</i> : 'every test was false', hit < 0 ? <b key="r">runs: normal</b> : 'skipped']);
  return (
    <Card n={4} title={<>The <code>else if</code> Ladder</>} badge="first true test wins">
      <Controls>
        <Ctrl label="int temp:"><input type="range" min={-10} max={120} value={t} onChange={e => setT(+e.target.value)} /><span className="mono">{t}</span></Ctrl>
        <Ctrl><input type="checkbox" checked={wrongOrder} onChange={e => setWrong(e.target.checked)} /><b>wrong order (&gt; 70 first)</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="tests run top to bottom"><Code src={code} /></Panel>
        <Panel title="stdout Output" aside="one line, always"><Out ret={`branch ${hit < 0 ? 3 : hit + 1} of 3 ran`}>{word + '\n'}</Out></Panel>
      </Grid2>
      <div style={{ marginTop: 12 }}><Cheat head={['Test', 'Evaluated', 'Result']} rows={rows} /></div>
      <Note warn={wrongOrder && t > 85}>The tests run from the top and <b>only the first true one runs</b>; the rest are never even evaluated. Put the most specific test first: with <code>temp &gt; 70</code> on top, a temperature of 90 prints <code>warning</code> and the <code>critical</code> branch can never run.</Note>
    </Card>
  );
}

function Nested() {
  const [li, setLi] = useState(true), [ad, setAd] = useState(false);
  const word = li ? (ad ? 'admin panel' : 'user home') : 'please log in';
  return (
    <Card n={5} title={<>Nested <code>if</code> (an <code>if</code> inside an <code>if</code>)</>} badge="inner test only runs if outer is true" tone="green">
      <Controls>
        <Ctrl><input type="checkbox" checked={li} onChange={e => setLi(e.target.checked)} /><b>logged_in = {bit(li)}</b></Ctrl>
        <Ctrl><input type="checkbox" checked={ad} onChange={e => setAd(e.target.checked)} /><b>is_admin = {bit(ad)}</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code: nested" aside="two levels">
          <Code src={`int logged_in = ${bit(li)}, is_admin = ${bit(ad)};\nif (logged_in) {\n    if (is_admin) {\n        printf("admin panel\\n");\n    } else {\n        printf("user home\\n");\n    }\n} else {\n    printf("please log in\\n");\n}`} />
        </Panel>
        <Panel title="stdout Output" aside="same for both versions">
          <Out ret={li ? 'outer true, inner tested' : 'outer false, inner never tested'}>{word + '\n'}</Out>
          <div className="ig-path" style={{ marginTop: 10 }}>
            <Box on title="logged_in ?" sub={li ? 'true' : 'false'} /><Arrow />
            <Box on={li} title="is_admin ?" sub={li ? (ad ? 'true' : 'false') : 'not tested'} /><Arrow />
            <Box on title={word} />
          </div>
          <div style={{ marginTop: 10 }}><Code src={`// the same logic, flattened with &&\nif (logged_in && is_admin)\n    printf("admin panel\\n");\nelse if (logged_in)\n    printf("user home\\n");\nelse\n    printf("please log in\\n");`} /></div>
        </Panel>
      </Grid2>
      <Note>Any statement can go inside an <code>if</code> block, including another <code>if</code>. Deep nesting gets hard to read; an <code>&amp;&amp;</code> or an <code>else if</code> ladder often says the same thing on one level.</Note>
    </Card>
  );
}

function Dangling() {
  const [a, setA] = useState(true), [b, setB] = useState(false), [braced, setBraced] = useState(false);
  const out = (braced ? (a ? (b ? 'X\n' : '') : 'Y\n') : (a ? (b ? 'X\n' : 'Y\n') : '')) + 'end\n';
  const code = braced
    ? `int a = ${bit(a)}, b = ${bit(b)};\nif (a) {\n    if (b)\n        printf("X\\n");\n} else {\n    printf("Y\\n");\n}\nprintf("end\\n");`
    : `int a = ${bit(a)}, b = ${bit(b)};\nif (a)\n    if (b)\n        printf("X\\n");\nelse                  // looks like it belongs to if (a)\n    printf("Y\\n");\nprintf("end\\n");`;
  return (
    <Card n={6} title={<>The Dangling <code>else</code></>} badge="else pairs with the nearest if" tone="pink">
      <Controls>
        <Ctrl><input type="checkbox" checked={a} onChange={e => setA(e.target.checked)} /><b>a = {bit(a)}</b></Ctrl>
        <Ctrl><input type="checkbox" checked={b} onChange={e => setB(e.target.checked)} /><b>b = {bit(b)}</b></Ctrl>
        <Ctrl><input type="checkbox" checked={braced} onChange={e => setBraced(e.target.checked)} /><b>add braces to if (a)</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={braced ? 'else belongs to if (a)' : 'else belongs to if (b)'}><Code src={code} /></Panel>
        <Panel title="stdout Output" aside={braced ? 'braces decide' : 'indentation is ignored'}><Out ret={braced ? 'no warning' : 'gcc -Wall warns'}>{out}</Out></Panel>
      </Grid2>
      <Note warn={!braced}>An <code>else</code> always attaches to the <b>closest</b> unmatched <code>if</code>, whatever the indentation says. Without braces, <code>a = 0</code> prints nothing and <code>a = 1, b = 0</code> prints <code>Y</code>. gcc <code>-Wall</code> says: <i>suggest explicit braces to avoid ambiguous &apos;else&apos;</i>.</Note>
    </Card>
  );
}

function Braces() {
  const [up, setUp] = useState(true), [form, setForm] = useState('none');
  const alarm = !up;
  const code = form === 'braces'
    ? `int up = ${bit(up)};\nif (up == 0) {\n    printf("ALARM: ");\n    printf("port down\\n");\n}\nprintf("check done\\n");`
    : form === 'semi'
      ? `int up = ${bit(up)};\nif (up == 0); {        // stray ;\n    printf("ALARM: ");\n    printf("port down\\n");\n}\nprintf("check done\\n");`
      : `int up = ${bit(up)};\nif (up == 0)\n    printf("ALARM: ");\n    printf("port down\\n");   // not in the if!\nprintf("check done\\n");`;
  const out = form === 'braces' ? (alarm ? 'ALARM: port down\n' : '') + 'check done\n'
    : form === 'semi' ? 'ALARM: port down\ncheck done\n'
      : (alarm ? 'ALARM: ' : '') + 'port down\ncheck done\n';
  const bug = !alarm && form !== 'braces';
  return (
    <Card n={7} title={<>Braces and the Stray Semicolon (<code>{'{ }'}</code>, <code>if (…);</code>)</>} badge="no braces = one statement">
      <Controls>
        <Ctrl><input type="checkbox" checked={up} onChange={e => setUp(e.target.checked)} /><b>port up (up = {bit(up)})</b></Ctrl>
        <Ctrl label="form:"><select value={form} onChange={e => setForm(e.target.value)}>
          <option value="none">no braces</option><option value="braces">with braces</option><option value="semi">stray ; after if</option></select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="indentation means nothing to C"><Code src={code} /></Panel>
        <Panel title="stdout Output" aside={bug ? 'false alarm' : 'correct'}><Out ret={bug ? 'bug: printed while port is up' : 'as intended'}>{out}</Out></Panel>
      </Grid2>
      <Note warn={bug}>Without braces, only the <b>one</b> statement right after <code>if (…)</code> belongs to it. A <code>;</code> right after the parentheses is itself that one (empty) statement, so the block below always runs. gcc <code>-Wall</code> flags both with <code>-Wmisleading-indentation</code>, and <code>-Wextra</code> adds <code>-Wempty-body</code> for the stray <code>;</code>. Always write the braces.</Note>
    </Card>
  );
}

function Assign() {
  const [x, setX] = useState(3), [op, setOp] = useState('=='), [k, setK] = useState(0);
  const isEq = op === '==';
  const c = isEq ? x === k : k !== 0;
  const after = isEq ? x : k;
  const out = `${c ? 'zero' : 'non-zero'}\nx is now ${after}\n`;
  return (
    <Card n={8} title={<>Assignment vs Comparison (<code>=</code> vs <code>==</code>)</>} badge="if (x = 0) is always false" tone="pink">
      <Controls>
        <Ctrl label="int x:"><input type="range" min={-5} max={5} value={x} onChange={e => setX(+e.target.value)} /><span className="mono">{x}</span></Ctrl>
        <Ctrl label="operator:"><select value={op} onChange={e => setOp(e.target.value)}><option value="==">== (compare)</option><option value="=">= (assign)</option></select></Ctrl>
        <Ctrl label="right side:"><input type="range" min={-3} max={3} value={k} onChange={e => setK(+e.target.value)} /><span className="mono">{k}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={isEq ? 'reads x' : 'overwrites x'}>
          <Code src={`int x = ${x};\nif (x ${op} ${k}) {\n    printf("zero\\n");\n} else {\n    printf("non-zero\\n");\n}\nprintf("x is now %d\\n", x);`} />
          <div className="ig-strip" style={{ marginTop: 10, marginBottom: 0 }}>
            <div className="ig-part blue"><div className="tok">{isEq ? `${x} == ${k}` : `x = ${k}`}</div><div className="lbl">what runs</div></div>
            <div className={`ig-part ${c ? '' : 'pink'}`}><div className="tok">{bit(c)}</div><div className="lbl">condition value</div></div>
          </div>
        </Panel>
        <Panel title="stdout Output" aside={isEq ? 'x unchanged' : `x replaced by ${k}`}><Out ret={isEq ? 'no warning' : 'gcc -Wall warns'}>{out}</Out></Panel>
      </Grid2>
      <Note warn={!isEq}><code>x = {k}</code> is an assignment: it stores {k} in <code>x</code> and its value is {k}, so the test only looks at the constant. <code>if (x = 0)</code> is always false and wipes <code>x</code>. gcc <code>-Wall</code> warns <i>suggest parentheses around assignment used as truth value</i>. Read the warning; never ignore it.</Note>
    </Card>
  );
}

function Ternary() {
  const [a, setA] = useState(4), [b, setB] = useState(9), [form, setForm] = useState('max');
  const forms: Record<string, { src: string; out: string; eq: string }> = {
    max: { src: `int r = a > b ? a : b;\nprintf("max = %d\\n", r);`, out: `max = ${a > b ? a : b}\n`, eq: `int r;\nif (a > b) r = a;\nelse       r = b;` },
    min: { src: `int r = a < b ? a : b;\nprintf("min = %d\\n", r);`, out: `min = ${a < b ? a : b}\n`, eq: `int r;\nif (a < b) r = a;\nelse       r = b;` },
    abs: { src: `int r = a < 0 ? -a : a;\nprintf("|a| = %d\\n", r);`, out: `|a| = ${Math.abs(a)}\n`, eq: `int r;\nif (a < 0) r = -a;\nelse       r = a;` },
    sign: { src: `const char *s = a > 0 ? "positive"\n              : a < 0 ? "negative"\n              : "zero";\nprintf("%d is %s\\n", a, s);`, out: `${a} is ${a > 0 ? 'positive' : a < 0 ? 'negative' : 'zero'}\n`, eq: `const char *s;\nif (a > 0)      s = "positive";\nelse if (a < 0) s = "negative";\nelse            s = "zero";` },
    plural: { src: `printf("%d file%s\\n", a, a == 1 ? "" : "s");`, out: `${a} file${a === 1 ? '' : 's'}\n`, eq: `if (a == 1) printf("%d file\\n", a);\nelse        printf("%d files\\n", a);` },
  };
  const f = forms[form];
  return (
    <Card n={9} title={<>The Ternary Operator (<code>cond ? a : b</code>)</>} badge="an if/else that gives a value" tone="green">
      <Controls>
        <Ctrl label="int a:"><input type="range" min={-20} max={20} value={a} onChange={e => setA(+e.target.value)} /><span className="mono">{a}</span></Ctrl>
        <Ctrl label="int b:"><input type="range" min={-20} max={20} value={b} onChange={e => setB(+e.target.value)} /><span className="mono">{b}</span></Ctrl>
        <Ctrl label="use:"><select value={form} onChange={e => setForm(e.target.value)}>
          <option value="max">max of a, b</option><option value="min">min of a, b</option><option value="abs">absolute value</option><option value="sign">sign (nested ?:)</option><option value="plural">plural &quot;s&quot;</option></select></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[['cond', 'Test', 'blue'], ['?', 'then', ''], ['a', 'value if true', ''], [':', 'else', 'pink'], ['b', 'value if false', 'amber']].map(([t, l, cl]) =>
          <div key={l} className={`ig-part ${cl}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="one expression"><Code src={`int a = ${a}${form === 'max' || form === 'min' ? `, b = ${b}` : ''};\n${f.src}`} /></Panel>
        <Panel title="stdout Output" aside="same as the if/else below">
          <Out ret={`returned ${f.out.length} bytes`}>{f.out}</Out>
          <div style={{ marginTop: 10 }}><Code src={`// the long way\n${f.eq}`} /></div>
        </Panel>
      </Grid2>
      <Note><code>?:</code> is the only C operator with three operands. It is an <b>expression</b>, so it can sit inside an assignment or a <code>printf</code> argument where an <code>if</code> statement cannot. Only the chosen side is evaluated. Nest it sparingly: one level is clear, three are not.</Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('if (c) { … }'), 'Run a block only when c is non-zero.', c('if (n > 0) { … }'), 'A false test simply skips the block.'],
    [c('if (c) { … } else { … }'), 'Pick one of two blocks.', c('if (n % 2 == 0)'), <>{c('-3 % 2')} is {c('-1')}: test {c('== 0')}, not {c('== 1')}.</>],
    [c('else if (c2)'), 'Pick one of many; first true test wins.', c('else if (t > 70)'), 'Put the most specific test first.'],
    ['nested if', 'An if inside an if block.', c('if (a) { if (b) … }'), <>Often clearer as {c('a && b')}.</>],
    ['dangling else', <>{c('else')} binds to the nearest {c('if')}.</>, c('if (a) if (b) X; else Y;'), 'Braces decide, indentation does not.'],
    ['braces', <>Without {c('{ }')}, only one statement belongs.</>, c('if (c) { s1; s2; }'), <>{c('if (c);')} has an empty body.</>],
    [<>{c('==')} vs {c('=')}</>, 'Compare vs assign.', c('if (x == 0)'), <>{c('if (x = 0)')} is always false and sets x to 0.</>],
    [c('c ? a : b'), 'An expression that picks a value.', c('int m = a > b ? a : b;'), 'Only the chosen side is evaluated.'],
    ['truth', '0 is false; anything else is true.', c('if (ptr)'), <>{c('x == 1')} is not the same as {c('if (x)')}.</>],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="if, else, ?:" tone="green">
      <Cheat head={['Form', 'Meaning', 'Example', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
