'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, num } from './kit';

/* for, while and do-while loops, break, continue, nesting and the classic loop bugs, as stacked live cards. */
export default function LoopsGuide() {
  return (
    <Guide nav={['Anatomy', 'Iteration Table', 'while', 'do-while', 'break', 'continue', 'Nested', 'Off-by-one', 'Infinite', 'Cheat Sheet']}>
      <Anatomy /><Iterations /><While /><DoWhile /><Break /><Continue /><Nested /><OffByOne /><Infinite /><CheatSheet />
    </Guide>
  );
}

type Op = '<' | '<=' | '>' | '>=' | '!=';
const cmp = (a: number, op: Op, b: number) => op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : a !== b;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const INT_MIN = -2147483648, INT_MAX = 2147483647;

const Chip = ({ k, children }: { k: 'yes' | 'no' | 'run' | 'hot' | 'skip' | ''; children: ReactNode }) => <span className={`ig-g2-chip ${k}`}>{children}</span>;

/** A table whose rows can be highlighted (hot = current/true, bad = false or out of bounds). */
function Tbl({ head, rows, kind }: { head: string[]; rows: ReactNode[][]; kind?: (i: number) => '' | 'hot' | 'bad' }) {
  return (
    <div className="ig-table ig-g2-tbl"><table>
      <thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className={kind && kind(i) ? `ig-g2-${kind(i)}` : undefined}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

function Anatomy() {
  const [n, setN] = useState(3);
  const chips: [string, 'yes' | 'no' | 'run' | 'hot'][] = [['int i = 0', 'hot']];
  for (let i = 0; ; i++) {
    if (!(i < n)) { chips.push([`${i} < ${n} ✗ exit`, 'no']); break; }
    chips.push([`${i} < ${n} ✓`, 'yes'], [`body (i=${i})`, 'run'], [`i++ → ${i + 1}`, 'hot']);
  }
  const out = Array.from({ length: n }, (_, i) => `i = ${i}\n`).join('') + 'after the loop\n';
  return (
    <Card n={1} title={<>The Anatomy of <code>for</code></>} badge="for (init; condition; update) { body }" tone="green">
      <Controls><Ctrl label="n:"><input type="range" min={0} max={5} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl></Controls>
      <div className="ig-strip">
        {[['int i = 0;', '1. Init (once)', 'amber'], [`i < ${n};`, '2. Condition', 'blue'], ['{ body }', '3. Body', ''], ['i++', '4. Update', 'pink']].map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside={`body runs ${n} time${n === 1 ? '' : 's'}`}>
          <Code src={`for (int i = 0; i < ${n}; i++) {\n    printf("i = %d\\n", i);\n}\nprintf("after the loop\\n");`} />
        </Panel>
        <Panel title="stdout Output" aside="i is gone after the loop"><Out ret={`${n} iteration${n === 1 ? '' : 's'}`}>{out}</Out></Panel>
      </Grid2>
      <div className="ig-g2-flow">{chips.map(([t, k], i) => <Chip key={i} k={k}>{t}</Chip>)}</div>
      <Note>The order never changes: <b>init once</b>, then <b>condition → body → update</b> again and again, and the loop ends when the condition is false. After every body comes the update, then the test. With <code>n = 0</code> the first test fails and the body never runs.</Note>
    </Card>
  );
}

const UPDATES: { src: string; d: number }[] = [{ src: 'i++', d: 1 }, { src: 'i--', d: -1 }, { src: 'i += 2', d: 2 }, { src: 'i += 3', d: 3 }, { src: 'i -= 2', d: -2 }];

function Iterations() {
  const [start, setStart] = useState(0), [op, setOp] = useState<Op>('<'), [end, setEnd] = useState(5), [u, setU] = useState(0);
  const d = UPDATES[u].d;
  const rows: { i: number; ok: boolean }[] = [];
  let i = start, done = false;
  for (let c = 0; c < 60; c++) { const ok = cmp(i, op, end); rows.push({ i, ok }); if (!ok) { done = true; break; } i += d; }
  const body = rows.filter(r => r.ok);
  const out = body.map(r => `${r.i} `).join('') + `\nbody ran ${body.length} times\n`;
  const shown = done ? rows : rows.slice(0, 8);
  const tRows: ReactNode[][] = shown.map((r, k) => [k + 1, <code key="i">{r.i}</code>, <code key="c">{r.i} {op} {end}</code>, r.ok ? 'true' : 'false',
    r.ok ? <>body, then <code>{UPDATES[u].src}</code> → {r.i + d}</> : 'exit the loop']);
  if (!done) tRows.push(['…', '…', '…', 'true', 'never ends']);
  return (
    <Card n={2} title={<>Iteration Table (every step of <code>i</code> and the condition)</>} badge="one row per condition check">
      <Controls>
        <Ctrl label="start:"><input type="range" min={-5} max={10} value={start} onChange={e => setStart(+e.target.value)} /><span className="mono">{start}</span></Ctrl>
        <Ctrl label="test:"><select value={op} onChange={e => setOp(e.target.value as Op)}>{(['<', '<=', '>', '>=', '!='] as Op[]).map(o => <option key={o} value={o}>i {o}</option>)}</select></Ctrl>
        <Ctrl label="limit:"><input type="range" min={-5} max={15} value={end} onChange={e => setEnd(+e.target.value)} /><span className="mono">{end}</span></Ctrl>
        <Ctrl label="update:"><select value={u} onChange={e => setU(+e.target.value)}>{UPDATES.map((x, k) => <option key={x.src} value={k}>{x.src}</option>)}</select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={done ? `${rows.length} condition checks` : 'condition never false'}>
          <Code src={`int count = 0;\nfor (int i = ${start}; i ${op} ${end}; ${UPDATES[u].src}) {\n    printf("%d ", i);\n    count++;\n}\nprintf("\\nbody ran %d times\\n", count);`} />
        </Panel>
        <Panel title="stdout Output" aside={done ? 'loop ended' : 'no final output'}>
          {done ? <Out ret={`${body.length} iterations`}>{out}</Out> : <Out head="stdout" ret="never finishes">(the loop does not end normally; see the warning below)</Out>}
        </Panel>
      </Grid2>
      <Tbl head={['Check', 'i', 'Condition', 'Value', 'Then']} rows={tRows} kind={k => k < shown.length && !shown[k].ok ? 'bad' : ''} />
      {done
        ? <Note>The condition is checked <b>one more time than the body runs</b>: the last check is the one that comes out false. Counting from 0 with <code>&lt; n</code> gives exactly n iterations.</Note>
        : <Note warn>Here <code>i</code> moves away from the limit, or jumps over it with <code>!=</code>, so the condition never becomes false. <code>i</code> eventually passes <code>INT_MAX</code> (or <code>INT_MIN</code>); signed overflow is <b>undefined behaviour</b>, so there is no output to show.</Note>}
    </Card>
  );
}

function While() {
  const [raw, setRaw] = useState('40960');
  const n0 = clamp(num(raw), INT_MIN, INT_MAX);
  const steps: number[] = [];
  let n = n0;
  while (n > 0) { n = Math.trunc(n / 10); steps.push(n); }
  const out = steps.map((v, k) => `n=${v} digits=${k + 1}\n`).join('') + `digits = ${steps.length}\n`;
  const rows: ReactNode[][] = [n0, ...steps].map((v, k) => [k + 1, <code key="n">{v}</code>, <code key="c">{v} &gt; 0</code>, v > 0 ? 'true: run body' : 'false: exit']);
  return (
    <Card n={3} title={<>The <code>while</code> Loop (test first)</>} badge="while (condition) { body }" tone="pink">
      <Controls>
        <Ctrl label="int n:"><input type="number" value={raw} onChange={e => setRaw(e.target.value)} style={{ width: 130 }} /></Ctrl>
        {['40960', '7', '0', '-25', '2147483647'].map(v => <button key={v} type="button" className="ig-g2-btn" onClick={() => setRaw(v)}>{v}</button>)}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="count the digits">
          <Code src={`int n = ${n0};\nint digits = 0;\nwhile (n > 0) {\n    n = n / 10;\n    digits++;\n    printf("n=%d digits=%d\\n", n, digits);\n}\nprintf("digits = %d\\n", digits);`} />
        </Panel>
        <Panel title="stdout Output" aside={`${steps.length} iteration${steps.length === 1 ? '' : 's'}`}><Out ret={`digits = ${steps.length}`}>{out}</Out></Panel>
      </Grid2>
      <Tbl head={['Check', 'n', 'Condition', 'Result']} rows={rows} kind={k => k === steps.length ? 'bad' : ''} />
      <Note warn={n0 <= 0}><code>while</code> tests <b>before</b> the body, so if the condition is false at the start the body never runs. That is why <code>n = 0</code> reports <code>0</code> digits (and so does any negative n). Something in the body must move toward making the condition false; here <code>n / 10</code> does.</Note>
    </Card>
  );
}

function DoWhile() {
  const [t0, setT0] = useState(5), [lim, setLim] = useState(3);
  let out = '';
  for (let t = t0; t < lim; t++) out += `while ${t}\n`;
  let d = t0;
  do { out += `do ${d}\n`; d++; } while (d < lim);
  const whileRuns = Math.max(0, lim - t0), doRuns = Math.max(1, lim - t0);
  return (
    <Card n={4} title={<>The <code>do</code> … <code>while</code> Loop (test after)</>} badge="body runs at least once" tone="green">
      <Controls>
        <Ctrl label="start:"><input type="range" min={0} max={6} value={t0} onChange={e => setT0(+e.target.value)} /><span className="mono">{t0}</span></Ctrl>
        <Ctrl label="limit:"><input type="range" min={0} max={6} value={lim} onChange={e => setLim(+e.target.value)} /><span className="mono">{lim}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="same start, same test">
          <Code src={`int t = ${t0};\nwhile (t < ${lim}) {\n    printf("while %d\\n", t);\n    t++;\n}\n\nint d = ${t0};\ndo {\n    printf("do %d\\n", d);\n    d++;\n} while (d < ${lim});   // note the ;`} />
        </Panel>
        <Panel title="stdout Output" aside={`while: ${whileRuns}x, do: ${doRuns}x`}>
          <Out ret={whileRuns === doRuns ? 'same count' : 'do-while ran once more'}>{out}</Out>
          <div className="ig-path" style={{ marginTop: 10 }}>
            <div className="ig-box"><b>while</b><small>test → body → test …</small></div>
            <div className="ig-box"><b>do-while</b><small>body → test → body …</small></div>
          </div>
        </Panel>
      </Grid2>
      <Note>A <code>do</code> … <code>while</code> runs the body <b>first</b> and checks afterwards, so it always runs at least once. When the start already fails the test, <code>while</code> prints nothing and <code>do</code> prints one line. Do not forget the <code>;</code> after <code>while (…)</code>.</Note>
    </Card>
  );
}

const ARR = [4, 8, 15, 16, 23, 42];

function Break() {
  const [target, setTarget] = useState(16);
  let i = 0;
  for (; i < 6; i++) if (ARR[i] === target) break;
  const found = i < 6;
  const out = found ? `found ${target} at index ${i}\n` : `${target} not found (i = ${i})\n`;
  return (
    <Card n={5} title={<>Leaving Early (<code>break</code>)</>} badge="exit the innermost loop now">
      <Controls>
        <Ctrl label="target:"><input type="number" value={target} onChange={e => setTarget(clamp(num(e.target.value), -999, 999))} /></Ctrl>
        {ARR.concat([7]).map(v => <button key={v} type="button" className="ig-g2-btn" onClick={() => setTarget(v)}>{v}</button>)}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="i is declared outside, so it survives">
          <Code src={`int a[6] = {4, 8, 15, 16, 23, 42};\nint target = ${target};\nint i;\nfor (i = 0; i < 6; i++) {\n    if (a[i] == target)\n        break;\n}\nif (i < 6)\n    printf("found %d at index %d\\n", target, i);\nelse\n    printf("%d not found (i = %d)\\n", target, i);`} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {ARR.map((v, k) => <div key={k} className={`ig-byte ${found && k === i ? 'null' : k < i ? 'hot' : ''}`}><div className="ch">{v}</div><div className="hx">a[{k}]</div></div>)}
          </div>
        </Panel>
        <Panel title="stdout Output" aside={`compared ${found ? i + 1 : 6} of 6`}><Out ret={found ? `break at i = ${i}` : 'ran to the end'}>{out}</Out></Panel>
      </Grid2>
      <Note><code>break</code> jumps out of the loop at once: no update, no more tests. Green slots were checked and did not match; the pink slot is where it stopped. When nothing matches the loop ends normally with <code>i == 6</code>, which is how the code after the loop tells the two cases apart.</Note>
    </Card>
  );
}

function Continue() {
  const [n, setN] = useState(10), [k, setK] = useState(3), [kind, setKind] = useState('for');
  const keep = Array.from({ length: n }, (_, j) => j + 1).filter(v => v % k !== 0);
  const hangs = kind === 'bug' && k <= n;
  const out = keep.map(v => `${v} `).join('') + '\n';
  const src = kind === 'for'
    ? `for (int i = 1; i <= ${n}; i++) {\n    if (i % ${k} == 0)\n        continue;\n    printf("%d ", i);\n}\nprintf("\\n");`
    : kind === 'top'
      ? `int i = 0;\nwhile (i < ${n}) {\n    i++;\n    if (i % ${k} == 0)\n        continue;\n    printf("%d ", i);\n}\nprintf("\\n");`
      : `int i = 1;\nwhile (i <= ${n}) {\n    if (i % ${k} == 0)\n        continue;     // skips i++ below!\n    printf("%d ", i);\n    i++;\n}\nprintf("\\n");`;
  const stuck = Array.from({ length: k - 1 }, (_, j) => `${j + 1} `).join('');
  return (
    <Card n={6} title={<>Skipping an Iteration (<code>continue</code>)</>} badge="jump to the next check" tone="pink">
      <Controls>
        <Ctrl label="up to n:"><input type="range" min={1} max={12} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
        <Ctrl label="skip multiples of:"><input type="range" min={2} max={5} value={k} onChange={e => setK(+e.target.value)} /><span className="mono">{k}</span></Ctrl>
        <Ctrl label="loop:"><select value={kind} onChange={e => setKind(e.target.value)}>
          <option value="for">for</option><option value="top">while, i++ at the top</option><option value="bug">while, i++ at the bottom</option></select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={kind === 'for' ? 'continue still runs i++' : kind === 'top' ? 'i++ before continue' : 'i++ after continue'}><Code src={src} /></Panel>
        <Panel title="stdout Output" aside={hangs ? 'hangs' : `${keep.length} printed, ${n - keep.length} skipped`}>
          {hangs
            ? <Out ret="never ends">{`(nothing appears: "${stuck}" waits in the stdout buffer\n while i stays ${k} forever)`}</Out>
            : <Out ret={`${n - keep.length} continue${n - keep.length === 1 ? '' : 's'}`}>{out}</Out>}
          <div className="ig-g2-flow">{Array.from({ length: n }, (_, j) => j + 1).map(v => <Chip key={v} k={v % k === 0 ? (hangs ? 'no' : 'skip') : hangs && v > k ? '' : 'yes'}>{v}</Chip>)}</div>
        </Panel>
      </Grid2>
      <Note warn={hangs}><code>continue</code> skips the rest of the body. In a <code>for</code> loop the <b>update still runs</b>; in a <code>while</code> loop control jumps straight to the condition, so an <code>i++</code> written after <code>continue</code> is skipped too and <code>i</code> gets stuck. On a terminal, stdout is line-buffered, so the numbers printed before the hang never even show up.</Note>
    </Card>
  );
}

function Nested() {
  const [rows, setRows] = useState(3), [cols, setCols] = useState(4), [shape, setShape] = useState('rect'), [brk, setBrk] = useState(false);
  const lines: string[] = [];
  let count = 0;
  for (let i = 1; i <= rows; i++) {
    let line = '';
    const lim = shape === 'tri' ? i : cols;
    for (let j = 1; j <= lim; j++) {
      if (brk && j === 3) break;
      line += shape === 'table' ? String(i * j).padStart(4, ' ') : '*';
      count++;
    }
    lines.push(line);
  }
  const inner = shape === 'tri' ? 'j <= i' : `j <= ${cols}`;
  const body = shape === 'table' ? 'printf("%4d", i * j);' : 'printf("*");';
  return (
    <Card n={7} title={<>Nested Loops (a loop inside a loop)</>} badge="inner loop runs fully for each outer step" tone="green">
      <Controls>
        <Ctrl label="rows:"><input type="range" min={1} max={6} value={rows} onChange={e => setRows(+e.target.value)} /><span className="mono">{rows}</span></Ctrl>
        {shape !== 'tri' && <Ctrl label="cols:"><input type="range" min={1} max={8} value={cols} onChange={e => setCols(+e.target.value)} /><span className="mono">{cols}</span></Ctrl>}
        <Ctrl label="shape:"><select value={shape} onChange={e => setShape(e.target.value)}><option value="rect">rectangle</option><option value="tri">triangle (j &lt;= i)</option><option value="table">times table</option></select></Ctrl>
        <Ctrl><input type="checkbox" checked={brk} onChange={e => setBrk(e.target.checked)} /><b>break when j == 3</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={`outer ${rows}x`}>
          <Code src={`for (int i = 1; i <= ${rows}; i++) {\n    for (int j = 1; ${inner}; j++) {\n${brk ? '        if (j == 3)\n            break;     // leaves the inner loop only\n' : ''}        ${body}\n    }\n    printf("\\n");\n}`} />
        </Panel>
        <Panel title="stdout Output" aside={`inner printf ran ${count} times`}><Out ret={`${rows} lines`}>{lines.map(l => l + '\n').join('')}</Out></Panel>
      </Grid2>
      <Note>For every single step of the outer loop, the inner loop starts again from <code>j = 1</code> and runs to the end, so the inner body runs rows × cols times. A <code>break</code> leaves only the <b>innermost</b> loop: the outer loop carries on with the next row.</Note>
    </Card>
  );
}

const SCORES = [90, 80, 70, 60, 50];

function OffByOne() {
  const [s, setS] = useState(0), [op, setOp] = useState<'<' | '<='>('<');
  const last = op === '<' ? 4 : 5;
  const idx = Array.from({ length: last - s + 1 }, (_, k) => s + k);
  const ub = last === 5;
  const out = idx.map(k => `${k}: ${SCORES[k]}\n`).join('');
  return (
    <Card n={8} title={<>Off-by-One Errors (<code>&lt;</code> vs <code>&lt;=</code>, start at 0 vs 1)</>} badge="valid indexes: 0 to n-1" tone="pink">
      <Controls>
        <Ctrl label="start i at:"><select value={s} onChange={e => setS(+e.target.value)}><option value={0}>0</option><option value={1}>1</option></select></Ctrl>
        <Ctrl label="test:"><select value={op} onChange={e => setOp(e.target.value as '<' | '<=')}><option value="<">i &lt; 5</option><option value="<=">i &lt;= 5</option></select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code & Array Slots" aside={`i visits ${idx.join(', ')}`}>
          <Code src={`int scores[5] = {90, 80, 70, 60, 50};\nfor (int i = ${s}; i ${op} 5; i++) {\n    printf("%d: %d\\n", i, scores[i]);\n}`} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {[0, 1, 2, 3, 4, 5].map(k => <div key={k} className={`ig-byte ${k === 5 ? (ub ? 'null' : '') : idx.includes(k) ? 'hot' : ''}`} style={k === 5 ? { borderStyle: 'dashed' } : undefined}>
              <div className="ch">{k === 5 ? '??' : SCORES[k]}</div><div className="hx">[{k}]{k === 5 ? ' past end' : ''}</div></div>)}
          </div>
        </Panel>
        <Panel title="stdout Output" aside={ub ? 'undefined behaviour' : `${idx.length} lines`}>
          {ub ? <Out ret="no reliable output">(reads scores[5]: undefined behaviour, see the warning)</Out>
            : <Out ret={s === 0 ? 'all 5 visited' : 'scores[0] missed'}>{out}</Out>}
        </Panel>
      </Grid2>
      <Note warn={ub || s === 1}>An array of 5 has indexes <code>0</code> to <code>4</code>. <code>i &lt;= 5</code> runs one extra time and reads <code>scores[5]</code>, past the end: that is <b>undefined behaviour</b>, so it may print junk, crash or appear to work. Starting at 1 silently skips <code>scores[0]</code>. The safe pattern is <code>for (int i = 0; i &lt; n; i++)</code>.</Note>
    </Card>
  );
}

function Infinite() {
  const [form, setForm] = useState('for'), [k, setK] = useState(4);
  let src = '', out = '', head = 'stdout', ret = '', ends = true, warn = '';
  if (form === 'for' || form === 'while1') {
    src = `int n = 0;\n${form === 'for' ? 'for (;;) {' : 'while (1) {'}\n    n++;\n    if (n == ${k})\n        break;\n    printf("%d ", n);\n}\nprintf("\\nstopped at n = %d\\n", n);`;
    out = Array.from({ length: k - 1 }, (_, j) => `${j + 1} `).join('') + `\nstopped at n = ${k}\n`;
    ret = `left by break after ${k} passes`;
  } else if (form === 'noupdate') {
    src = `int n = ${k};\nwhile (n < 3) {\n    printf("%d\\n", n);    // n never changes\n}\nprintf("after\\n");`;
    ends = k >= 3;
    out = ends ? 'after\n' : `${k}\n`.repeat(6);
    head = ends ? 'stdout' : 'stdout (first 6 lines of an endless stream)';
    ret = ends ? 'test false at once' : 'never ends';
  } else if (form === 'semi') {
    src = `int n = ${k};\nwhile (n > 0);         // the ; is the whole body\n{\n    n--;\n    printf("n = %d\\n", n);\n}\nprintf("after\\n");`;
    ends = false; out = '(nothing is printed: the program hangs on the while line)'; ret = 'hangs'; warn = 'semi';
  } else {
    src = `for (unsigned u = ${k}; u >= 0; u--) {\n    printf("%u\\n", u);\n}`;
    ends = false;
    out = Array.from({ length: k + 4 }, (_, j) => `${(k - j) >>> 0}\n`).join('');
    head = `stdout (first ${k + 4} lines of an endless stream)`; ret = 'u >= 0 is always true'; warn = 'unsigned';
  }
  return (
    <Card n={9} title={<>Infinite Loops (<code>for (;;)</code>, <code>while (1)</code> and the accidental ones)</>} badge="a condition that never turns false">
      <Controls>
        <Ctrl label="form:"><select value={form} onChange={e => setForm(e.target.value)}>
          <option value="for">for (;;) + break</option><option value="while1">while (1) + break</option><option value="noupdate">bug: missing update</option>
          <option value="semi">bug: stray ; after while</option><option value="unsigned">bug: unsigned u &gt;= 0</option></select></Ctrl>
        <Ctrl label="k:"><input type="range" min={1} max={6} value={k} onChange={e => setK(+e.target.value)} /><span className="mono">{k}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={ends ? 'terminates' : 'runs forever'}><Code src={src} /></Panel>
        <Panel title="stdout Output" aside={ends ? 'finished' : 'press Ctrl+C to stop it'}><Out head={head} ret={ret}>{out}</Out></Panel>
      </Grid2>
      <Note warn={!ends}>
        {form === 'for' || form === 'while1'
          ? <><code>for (;;)</code> and <code>while (1)</code> are deliberate infinite loops: an empty condition in a <code>for</code> counts as true. They are fine as long as a <code>break</code> (or <code>return</code>) inside gets you out.</>
          : warn === 'semi' ? <>The <code>;</code> right after <code>while (n &gt; 0)</code> is an empty body. The block below is not part of the loop, so <code>n</code> never changes and the test stays true forever.</>
            : warn === 'unsigned' ? <>An <code>unsigned</code> can never be negative: after 0, <code>u--</code> wraps to <code>4294967295</code> (well defined for unsigned), so <code>u &gt;= 0</code> is always true. <code>gcc -Wall -Wextra</code> warns: <i>comparison of unsigned expression in &apos;&gt;= 0&apos; is always true</i>.</>
              : <>Nothing in the body changes <code>n</code>, so <code>n &lt; 3</code> stays true and the same line prints forever. Every loop body must move the variable the condition tests.</>}
      </Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('for (init; cond; upd)'), 'Counted loop: init once, then cond, body, upd.', c('for (int i = 0; i < n; i++)'), <>{c('<=')} runs one extra time.</>],
    [c('while (cond)'), 'Test first; body may run 0 times.', c('while (n > 0) n /= 10;'), 'The body must change what cond tests.'],
    [c('do { } while (cond);'), 'Test after; body runs at least once.', c('do { … } while (again);'), <>Needs the {c(';')} at the end.</>],
    [c('break;'), 'Leave the innermost loop (or switch).', c('if (a[i] == t) break;'), 'Only one level: the outer loop goes on.'],
    [c('continue;'), 'Skip to the next iteration.', c('if (i % 2) continue;'), <>In a {c('while')}, an {c('i++')} after it is skipped.</>],
    ['nested loops', 'Inner loop runs fully per outer step.', c('for (i…) for (j…)'), 'Total work is rows × cols.'],
    [c('for (;;)'), 'Deliberate infinite loop.', c('while (1) { … break; }'), <>Always have a {c('break')} or {c('return')}.</>],
    ['stray ;', 'An empty loop body.', c('while (n > 0);'), 'Hangs: the block below is not the body.'],
    ['unsigned countdown', <>{c('u >= 0')} is always true.</>, c('for (unsigned u = n; u >= 0; u--)'), <>Never ends; {c('-Wextra')} warns. Use {c('u-- > 0')}.</>],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="for, while, do-while" tone="green">
      <Cheat head={['Form', 'Meaning', 'Example', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
