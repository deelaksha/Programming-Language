'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, num } from './kit';

/* switch, case, default, break and fall-through, as stacked live cards. */
export default function SwitchGuide() {
  return (
    <Guide nav={['Anatomy', 'Jump vs if-chain', 'break', 'Fall-through', 'Grouped cases', 'char cases', 'enum cases', 'default', 'Allowed values', 'Cheat Sheet']}>
      <Anatomy /><JumpVsIf /><Breaks /><FallThrough /><Grouped /><Chars /><Enums /><Default /><Allowed /><CheatSheet />
    </Guide>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** One case label as a chip: lit when it is the entry point, green when its code ran, dim when skipped. */
const Chip = ({ s, label }: { s: 'entry' | 'ran' | 'skip'; label: ReactNode }) => <span className={`ig-g2-chip ${s === 'entry' ? 'hot' : s === 'ran' ? 'yes' : 'skip'}`}>{label}</span>;

/** Runs a switch body made of labelled sections: jump to the matching label (or default), then run down until a break. */
function runSwitch(sections: { label: string; match: boolean; isDefault?: boolean; text: string; brk: boolean }[]) {
  let start = sections.findIndex(s => s.match);
  if (start < 0) start = sections.findIndex(s => s.isDefault);
  const ran = new Set<number>();
  let out = '';
  if (start >= 0) for (let i = start; i < sections.length; i++) { ran.add(i); out += sections[i].text; if (sections[i].brk) break; }
  return { start, ran, out };
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function Anatomy() {
  const [day, setDay] = useState(3);
  const hit = day >= 1 && day <= 3;
  const word = hit ? DAYS[day - 1] : 'not Mon to Wed';
  return (
    <Card n={1} title={<>The Anatomy of <code>switch</code></>} badge="switch (expr) { case K: … break; default: … }" tone="green">
      <Controls><Ctrl label="int day:"><input type="range" min={0} max={8} value={day} onChange={e => setDay(+e.target.value)} /><span className="mono">{day}</span></Ctrl></Controls>
      <div className="ig-strip">
        {[['switch (day)', 'Integer value', 'blue'], ['case 1:', 'Label (constant)', ''], ['printf(…);', 'Statements', ''], ['break;', 'Leave switch', 'pink'], ['default:', 'No match', 'amber']].map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok" style={{ fontSize: 15 }}>{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="labels are entry points">
          <Code src={`int day = ${day};\nswitch (day) {\ncase 1:\n    printf("Monday\\n");\n    break;\ncase 2:\n    printf("Tuesday\\n");\n    break;\ncase 3:\n    printf("Wednesday\\n");\n    break;\ndefault:\n    printf("not Mon to Wed\\n");\n    break;\n}\nprintf("done\\n");`} />
        </Panel>
        <Panel title="stdout Output" aside={hit ? `jumped to case ${day}` : 'jumped to default'}>
          <Out ret={hit ? `entered at case ${day}:` : 'entered at default:'}>{`${word}\ndone\n`}</Out>
          <div className="ig-path" style={{ marginTop: 10 }}>
            <div className="ig-box"><b>switch (day)</b><small>day = {day}</small></div><span className="ig-arrow">→</span>
            <div className="ig-box"><b>{hit ? `case ${day}:` : 'default:'}</b><small>{word}</small></div><span className="ig-arrow">→</span>
            <div className="ig-box"><b>break;</b><small>jump out</small></div><span className="ig-arrow">→</span>
            <div className="ig-box"><b>after {"}"}</b><small>done</small></div>
          </div>
        </Panel>
      </Grid2>
      <Note><code>switch</code> evaluates its expression once and <b>jumps</b> straight to the <code>case</code> with an equal value. Cases above the match are never visited. <code>default:</code> catches every value that has no case.</Note>
    </Card>
  );
}

function JumpVsIf() {
  const [v, setV] = useState(6);
  const hit = v >= 1 && v <= 7;
  const word = hit ? DAYS[v - 1] : 'invalid';
  const tests = hit ? v : 7;
  const ifSrc = DAYS.map((d, i) => `${i ? 'else if' : 'if'} (day == ${i + 1}) printf("${d}\\n");`).join('\n') + '\nelse printf("invalid\\n");';
  return (
    <Card n={2} title={<><code>switch</code> vs an <code>if</code>/<code>else if</code> Chain</>} badge="jump table vs one test per line">
      <Controls><Ctrl label="int day:"><input type="range" min={-2} max={10} value={v} onChange={e => setV(+e.target.value)} /><span className="mono">{v}</span></Ctrl></Controls>
      <Grid2>
        <Panel title="C Code: switch" aside="one jump">
          <Code src={`int day = ${v};\nswitch (day) {\n${DAYS.map((d, i) => `case ${i + 1}: printf("${d}\\n"); break;`).join('\n')}\ndefault: printf("invalid\\n");\n}`} />
        </Panel>
        <Panel title="C Code: if chain" aside={`${tests} comparison${tests > 1 ? 's' : ''}`}>
          <Code src={`int day = ${v};\n${ifSrc}`} />
          <div style={{ marginTop: 10 }}><Out head="stdout (both programs)" ret={`if chain tested ${tests}x`}>{word + '\n'}</Out></div>
        </Panel>
      </Grid2>
      <div className="ig-g2-flow">{DAYS.map((d, i) => <Chip key={d} s={i + 1 === v ? 'entry' : i + 1 < v || !hit ? 'ran' : 'skip'} label={`day == ${i + 1}`} />)}</div>
      <Note>Both programs print the same thing. The <code>if</code> chain tests each condition in turn (green chips are tests it had to make). For dense case values gcc usually compiles a <code>switch</code> into a <b>jump table</b>: one bounds check, then one indexed jump, however many cases there are.</Note>
    </Card>
  );
}

function Breaks() {
  const [s, setS] = useState(0), [brk, setBrk] = useState([false, true, true]);
  const names = ['DOWN', 'TESTING', 'UP'];
  const secs = [...names.map((n, i) => ({ label: `case ${i}:`, match: s === i, text: n + '\n', brk: brk[i] })), { label: 'default:', match: false, isDefault: true, text: 'UNKNOWN\n', brk: false }];
  const r = runSwitch(secs);
  const src = `int s = ${s};\nswitch (s) {\n` + names.map((n, i) => `case ${i}:\n    printf("${n}\\n");\n${brk[i] ? '    break;\n' : '    // no break!\n'}`).join('') + `default:\n    printf("UNKNOWN\\n");\n}\nprintf("done\\n");`;
  const extra = r.ran.size > 1;
  return (
    <Card n={3} title={<>Leaving a Case (<code>break</code>)</>} badge="no break = run into the next case" tone="pink">
      <Controls>
        <Ctrl label="int s:"><input type="range" min={0} max={4} value={s} onChange={e => setS(+e.target.value)} /><span className="mono">{s}</span></Ctrl>
        {names.map((n, i) => <Ctrl key={n}><input type="checkbox" checked={brk[i]} onChange={e => setBrk(brk.map((b, j) => j === i ? e.target.checked : b))} /><b>break after case {i}</b></Ctrl>)}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="toggle each break"><Code src={src} /></Panel>
        <Panel title="stdout Output" aside={extra ? `${r.ran.size} sections ran` : 'one section ran'}>
          <Out ret={extra ? 'fell through' : 'stopped at break'}>{r.out + 'done\n'}</Out>
          <div className="ig-g2-flow">{secs.map((x, i) => <Chip key={x.label} s={i === r.start ? 'entry' : r.ran.has(i) ? 'ran' : 'skip'} label={x.label} />)}</div>
        </Panel>
      </Grid2>
      <Note warn={extra}>A <code>case</code> label is only an entry point. From there, execution runs <b>down</b> through every following label until a <code>break</code> (or the closing brace). Forgetting <code>break</code> is the classic switch bug. <code>-Wall</code> stays quiet about it; <code>-Wextra</code> turns on <code>-Wimplicit-fallthrough</code>, which warns.</Note>
    </Card>
  );
}

function FallThrough() {
  const [lv, setLv] = useState(2);
  const secs = [
    { label: 'case 3:', match: lv === 3, text: 'full access\n', brk: false },
    { label: 'case 2:', match: lv === 2, text: 'write access\n', brk: false },
    { label: 'case 1:', match: lv === 1, text: 'read access\n', brk: true },
    { label: 'default:', match: false, isDefault: true, text: 'no access\n', brk: false },
  ];
  const r = runSwitch(secs);
  return (
    <Card n={4} title={<>Deliberate Fall-Through (<code>{'// fall through'}</code>)</>} badge="each level adds the ones below">
      <Controls><Ctrl label="int level:"><input type="range" min={0} max={4} value={lv} onChange={e => setLv(+e.target.value)} /><span className="mono">{lv}</span></Ctrl></Controls>
      <Grid2>
        <Panel title="C Code" aside="breaks left out on purpose">
          <Code src={`int level = ${lv};\nswitch (level) {\ncase 3:\n    printf("full access\\n");\n    // fall through\ncase 2:\n    printf("write access\\n");\n    // fall through\ncase 1:\n    printf("read access\\n");\n    break;\ndefault:\n    printf("no access\\n");\n}`} />
        </Panel>
        <Panel title="stdout Output" aside={`${r.ran.size} section${r.ran.size > 1 ? 's' : ''} ran`}>
          <Out ret={`entered at ${secs[r.start].label}`}>{r.out}</Out>
          <div className="ig-g2-flow">{secs.map((x, i) => <Chip key={x.label} s={i === r.start ? 'entry' : r.ran.has(i) ? 'ran' : 'skip'} label={x.label} />)}</div>
        </Panel>
      </Grid2>
      <Note>Fall-through is sometimes exactly what you want: a higher level runs its own line and then every line below it. Mark it with a <code>{'// fall through'}</code> comment. gcc&apos;s <code>-Wimplicit-fallthrough</code> recognises that comment and stays quiet, and so does the next reader.</Note>
    </Card>
  );
}

function Grouped() {
  const [m, setM] = useState(2), [leap, setLeap] = useState(false);
  const days = [1, 3, 5, 7, 8, 10, 12].includes(m) ? 31 : [4, 6, 9, 11].includes(m) ? 30 : m === 2 ? (leap ? 29 : 28) : 0;
  const group = days === 31 ? 0 : days === 30 ? 1 : m === 2 ? 2 : 3;
  return (
    <Card n={5} title={<>Grouped Cases (<code>case 1: case 3: …</code>)</>} badge="several labels, one block" tone="green">
      <Controls>
        <Ctrl label="int month:"><input type="range" min={0} max={13} value={m} onChange={e => setM(+e.target.value)} /><span className="mono">{m}</span></Ctrl>
        <Ctrl><input type="checkbox" checked={leap} onChange={e => setLeap(e.target.checked)} /><b>leap = {leap ? 1 : 0}</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="empty labels fall into the next">
          <Code src={`int month = ${m}, leap = ${leap ? 1 : 0};\nint days;\nswitch (month) {\ncase 1: case 3: case 5: case 7:\ncase 8: case 10: case 12:\n    days = 31;\n    break;\ncase 4: case 6: case 9: case 11:\n    days = 30;\n    break;\ncase 2:\n    days = leap ? 29 : 28;\n    break;\ndefault:\n    days = 0;\n}\nprintf("month %d has %d days\\n", month, days);`} />
        </Panel>
        <Panel title="stdout Output" aside={['31-day group', '30-day group', 'February', 'default'][group]}>
          <Out ret={`days = ${days}`}>{`month ${m} has ${days} days\n`}</Out>
          <div className="ig-g2-flow">{['1 3 5 7 8 10 12 → 31', '4 6 9 11 → 30', '2 → 28 / 29', 'default → 0'].map((t, i) => <Chip key={t} s={i === group ? 'entry' : 'skip'} label={t} />)}</div>
        </Panel>
      </Grid2>
      <Note>A label with no statements is not ignored: it falls straight into the next label&apos;s code. Stacking labels this way is the clean, intended use of fall-through, and no compiler warns about it.</Note>
    </Card>
  );
}

function Chars() {
  const [a, setA] = useState(17), [b, setB] = useState(5), [op, setOp] = useState('/');
  let res: string;
  if (op === '+') res = `${a} + ${b} = ${a + b}`;
  else if (op === '-') res = `${a} - ${b} = ${a - b}`;
  else if (op === '*') res = `${a} * ${b} = ${a * b}`;
  else if (op === '/' || op === '%') res = b === 0 ? 'divide by zero' : `${a} ${op} ${b} = ${op === '/' ? Math.trunc(a / b) : a % b}`;
  else res = `unknown op '${op}'`;
  return (
    <Card n={6} title={<>Character Cases (<code>case &apos;+&apos;:</code>)</>} badge="a char literal is an int" tone="pink">
      <Controls>
        <Ctrl label="int a:"><input type="range" min={-30} max={30} value={a} onChange={e => setA(+e.target.value)} /><span className="mono">{a}</span></Ctrl>
        <Ctrl label="int b:"><input type="range" min={-10} max={10} value={b} onChange={e => setB(+e.target.value)} /><span className="mono">{b}</span></Ctrl>
        <Ctrl label="char op:"><select value={op} onChange={e => setOp(e.target.value)}>{['+', '-', '*', '/', '%', '^'].map(o => <option key={o} value={o}>&apos;{o}&apos; ({o.charCodeAt(0)})</option>)}</select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={`'${op}' is the int ${op.charCodeAt(0)}`}>
          <Code src={`int a = ${a}, b = ${b};\nchar op = '${op}';\nswitch (op) {\ncase '+': printf("%d + %d = %d\\n", a, b, a + b); break;\ncase '-': printf("%d - %d = %d\\n", a, b, a - b); break;\ncase '*': printf("%d * %d = %d\\n", a, b, a * b); break;\ncase '/':\ncase '%':\n    if (b == 0) {\n        printf("divide by zero\\n");\n        break;\n    }\n    if (op == '/') printf("%d / %d = %d\\n", a, b, a / b);\n    else           printf("%d %% %d = %d\\n", a, b, a % b);\n    break;\ndefault:\n    printf("unknown op '%c'\\n", op);\n}`} />
        </Panel>
        <Panel title="stdout Output" aside="integer arithmetic"><Out ret={['+', '-', '*', '/', '%'].includes(op) ? `matched case '${op}'` : 'matched default'}>{res + '\n'}</Out></Panel>
      </Grid2>
      <Note><code>&apos;+&apos;</code> is just the integer 43, so characters make perfect case labels. Integer <code>/</code> truncates toward zero (<code>-17 / 5</code> is <code>-3</code>) and <code>%</code> takes the sign of <code>a</code>. A <code>break</code> inside an <code>if</code> still leaves the switch, not the <code>if</code>.</Note>
    </Card>
  );
}

function Enums() {
  const [s, setS] = useState(2), [hasUp, setHasUp] = useState(true), [hasDef, setHasDef] = useState(false);
  const names = ['DOWN', 'TESTING', 'UP'];
  const matched = s < 2 || hasUp;
  const out = (matched ? names[s] + '\n' : hasDef ? 'other\n' : '') + `s = ${s}\n`;
  const warn = !hasUp && !hasDef;
  return (
    <Card n={7} title={<>Enum Cases (<code>enum</code> + <code>switch</code>)</>} badge="named integer constants">
      <Controls>
        <Ctrl label="enum state s:"><select value={s} onChange={e => setS(+e.target.value)}>{names.map((n, i) => <option key={n} value={i}>{n} ({i})</option>)}</select></Ctrl>
        <Ctrl><input type="checkbox" checked={hasUp} onChange={e => setHasUp(e.target.checked)} /><b>handle case UP</b></Ctrl>
        <Ctrl><input type="checkbox" checked={hasDef} onChange={e => setHasDef(e.target.checked)} /><b>add default</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="DOWN = 0, TESTING = 1, UP = 2">
          <Code src={`enum state { DOWN, TESTING, UP };\nenum state s = ${names[s]};\nswitch (s) {\ncase DOWN:    printf("DOWN\\n");    break;\ncase TESTING: printf("TESTING\\n"); break;\n${hasUp ? 'case UP:      printf("UP\\n");      break;\n' : ''}${hasDef ? 'default:      printf("other\\n");   break;\n' : ''}}\nprintf("s = %d\\n", s);`} />
        </Panel>
        <Panel title="stdout Output" aside={matched ? `case ${names[s]}` : hasDef ? 'default' : 'no match'}>
          <Out ret={warn ? 'gcc -Wall warns' : 'no warning'}>{out}</Out>
        </Panel>
      </Grid2>
      <Note warn={warn}>Enum constants are integer constants, so they work as case labels and read far better than bare numbers. Leave one out with no <code>default</code> and gcc <code>-Wall</code> (<code>-Wswitch</code>) warns: <i>enumeration value &apos;UP&apos; not handled in switch</i>. Adding a <code>default</code> silences it, but also hides the next value you add to the enum.</Note>
    </Card>
  );
}

function Default() {
  const [v, setV] = useState(0), [pos, setPos] = useState('first'), [brk, setBrk] = useState(false);
  const one = { label: 'case 1:', match: v === 1, text: 'one\n', brk: true }, two = { label: 'case 2:', match: v === 2, text: 'two\n', brk: true };
  const def = { label: 'default:', match: false, isDefault: true, text: 'other\n', brk: brk || pos === 'last' };
  const secs = pos === 'first' ? [def, one, two] : pos === 'last' ? [one, two, def] : [one, two];
  const r = runSwitch(secs);
  const line = (x: { label: string; text: string; brk: boolean }) => `${x.label}\n    printf("${x.text.trim()}\\n");\n${x.brk ? '    break;\n' : ''}`;
  const src = `int v = ${v};\nswitch (v) {\n${secs.map(line).join('')}}\nprintf("end\\n");`;
  return (
    <Card n={8} title={<><code>default</code>: Placement and No Match</>} badge="matching ignores the order" tone="green">
      <Controls>
        <Ctrl label="int v:"><input type="range" min={0} max={3} value={v} onChange={e => setV(+e.target.value)} /><span className="mono">{v}</span></Ctrl>
        <Ctrl label="default:"><select value={pos} onChange={e => setPos(e.target.value)}><option value="first">first</option><option value="last">last</option><option value="none">none</option></select></Ctrl>
        {pos === 'first' && <Ctrl><input type="checkbox" checked={brk} onChange={e => setBrk(e.target.checked)} /><b>break after default</b></Ctrl>}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside={pos === 'none' ? 'no default' : `default ${pos}`}><Code src={src} /></Panel>
        <Panel title="stdout Output" aside={r.start < 0 ? 'whole switch skipped' : `entered at ${secs[r.start].label}`}>
          <Out ret={r.ran.size > 1 ? 'fell through' : r.start < 0 ? 'nothing matched' : 'one section'}>{r.out + 'end\n'}</Out>
          <div className="ig-g2-flow">{secs.map((x, i) => <Chip key={x.label} s={i === r.start ? 'entry' : r.ran.has(i) ? 'ran' : 'skip'} label={x.label} />)}</div>
        </Panel>
      </Grid2>
      <Note warn={pos === 'first' && !brk && r.start === 0}><code>default</code> is chosen only when no case matches, wherever it is written. With no match and no <code>default</code>, the whole switch is skipped; that is legal, not an error. A <code>default</code> placed first still falls through into the next case if it has no <code>break</code>.</Note>
    </Card>
  );
}

const ALLOWED: { key: string; label: string; src: string; ok: boolean; out: string }[] = [
  { key: 'int', label: 'int expression', ok: true, src: 'int n = 2;\nswitch (n * 2) {\ncase 4: printf("four\\n"); break;\n}', out: 'four\n' },
  { key: 'long', label: 'long long expression', ok: true, src: 'long long big = 5000000000LL;\nswitch (big) {\ncase 5000000000LL: printf("5e9\\n"); break;\n}', out: '5e9\n' },
  { key: 'expr', label: 'constant expression label', ok: true, src: '#define BASE 10\nint n = 13;\nswitch (n) {\ncase BASE + 3: printf("thirteen\\n"); break;\n}', out: 'thirteen\n' },
  { key: 'range', label: 'GNU range case a ... b', ok: true, src: "char c = 'q';\nswitch (c) {\ncase 'a' ... 'z': printf(\"lower\\n\"); break;\n}", out: 'lower\n' },
  { key: 'dbl', label: 'double expression', ok: false, src: 'double x = 1.0;\nswitch (x) {\ncase 1: printf("one\\n"); break;\n}', out: "error: switch quantity not an integer\n" },
  { key: 'str', label: 'string expression', ok: false, src: 'const char *s = "up";\nswitch (s) {\ncase "up": printf("up\\n"); break;\n}', out: 'error: switch quantity not an integer\nerror: pointers are not permitted as case values\n' },
  { key: 'var', label: 'variable as label', ok: false, src: 'int n = 3, k = 3;\nswitch (n) {\ncase k: printf("k\\n"); break;\n}', out: 'error: case label does not reduce to an integer constant\n' },
  { key: 'flt', label: 'floating label', ok: false, src: 'int n = 2;\nswitch (n) {\ncase 2.5: printf("2.5\\n"); break;\n}', out: 'error: case label does not reduce to an integer constant\n' },
  { key: 'dup', label: 'duplicate label', ok: false, src: 'int n = 1;\nswitch (n) {\ncase 1: printf("a\\n"); break;\ncase 1: printf("b\\n"); break;\n}', out: 'error: duplicate case value\n' },
];

function Allowed() {
  const [k, setK] = useState('int');
  const it = ALLOWED.find(a => a.key === k) ?? ALLOWED[0];
  return (
    <Card n={9} title={<>What a <code>switch</code> Accepts (integer types only)</>} badge="labels: integer constant expressions" tone="pink">
      <Controls><Ctrl label="try:"><select value={k} onChange={e => setK(e.target.value)}>{ALLOWED.map(a => <option key={a.key} value={a.key}>{a.ok ? 'OK' : 'error'}: {a.label}</option>)}</select></Ctrl></Controls>
      <Grid2>
        <Panel title="C Code" aside={it.ok ? 'compiles' : 'does not compile'}><Code src={it.src} /></Panel>
        <Panel title={it.ok ? 'stdout Output' : 'gcc -std=c17 -Wall'} aside={it.ok ? 'program runs' : 'compile error'}>
          <Out head={it.ok ? 'stdout' : 'stderr (gcc, file:line trimmed)'} ret={it.ok ? 'compiled and ran' : 'no program built'}>{it.out}</Out>
        </Panel>
      </Grid2>
      <div style={{ marginTop: 12 }}><Cheat head={['Use', 'Allowed?']} rows={ALLOWED.map(a => [a.label, a.ok ? <b key="o">yes</b> : <span key="o" style={{ color: 'var(--pink)' }}>no</span>])} /></div>
      <Note>The switch value must have an <b>integer type</b>: <code>char</code>, <code>short</code>, <code>int</code>, <code>long</code>, <code>long long</code> or an <code>enum</code>. Each label must be an <b>integer constant expression</b> known at compile time (in C even a <code>const int</code> variable is rejected), and no value may appear twice. Compare strings and doubles with an <code>if</code> chain instead. The <code>a ... b</code> range is a GNU extension, not standard C.</Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('switch (expr) { … }'), 'Jump to the case equal to expr.', c('switch (day)'), 'expr must have an integer type.'],
    [c('case K:'), 'An entry point for one constant value.', c("case 3:  case 'a':"), 'K must be a compile-time constant.'],
    [c('break;'), 'Leave the switch now.', c('case 1: …; break;'), 'Forgetting it runs the next case too.'],
    [c('default:'), 'Runs when no case matches.', c('default: printf("?");'), 'Order does not matter; it can still fall through.'],
    ['fall-through', 'Running on into the next label.', c('// fall through'), <>Enable {c('-Wimplicit-fallthrough')} ({c('-Wextra')}).</>],
    ['grouped cases', 'Stacked labels share one block.', c('case 4: case 6: …'), 'Empty labels fall into the next one.'],
    ['enum cases', 'Named constants as labels.', c('case UP:'), <>{c('-Wall')} warns about unhandled values.</>],
    ['no match', 'No case, no default: skip it all.', c('switch (7) { case 1: … }'), 'Legal C, not an error.'],
    ['not allowed', 'double, strings, variables as labels.', c('case k:'), <>Use an {c('if')} / {c('else if')} chain.</>],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="switch, case, default, break" tone="green">
      <Cheat head={['Form', 'Meaning', 'Example', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
