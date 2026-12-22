'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, num } from './kit';

/* The bitwise operators & | ^ ~ << >>, as stacked live cards with bit grids. */
export default function BitwiseGuide() {
  return (
    <Guide nav={['Anatomy', '& | ^', 'NOT ~', 'Shifts', 'Signed Shifts', 'One Bit', 'Masks & Fields', 'Flags', 'Bit Tricks', 'Cheat Sheet']}>
      <Anatomy /><Logic /><Not /><Shifts /><SignedShifts /><OneBit /><Fields /><Flags /><Tricks /><CheatSheet />
    </Guide>
  );
}

const hx = (v: number, w: number) => (v >>> 0).toString(16).padStart(w, '0');
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Bytes of a hex text box, as an unsigned 32-bit value. */
const parseHex = (s: string) => { const t = s.replace(/^0x/i, '').replace(/[^0-9a-f]/gi, '').slice(-8); return t ? parseInt(t, 16) >>> 0 : 0; };

/** One row of bits, high bit first. hl marks bits in pink; onFlip makes them clickable. */
function Bits({ v, n = 8, label, hl = 0, onFlip }: { v: number; n?: 8 | 16 | 32; label: ReactNode; hl?: number; onFlip?: (bit: number) => void }) {
  const groups: number[][] = [];
  for (let b = n - 1; b >= 0; b -= 8) groups.push(Array.from({ length: 8 }, (_, i) => b - i));
  return (
    <div className="ig-g5-bits">
      <span className="ig-g5-lbl">{label}</span>
      {groups.map(g => <span key={g[0]} className="ig-g5-byte">{g.map(b => {
        const on = ((v >>> b) & 1) === 1, h = ((hl >>> b) & 1) === 1;
        const cls = `ig-g5-bit ${on ? 'on' : ''} ${h ? 'hl' : ''}`;
        return onFlip ? <button key={b} type="button" className={cls} title={`bit ${b}`} onClick={() => onFlip(b)}>{on ? 1 : 0}</button>
          : <span key={b} className={cls} title={`bit ${b}`}>{on ? 1 : 0}</span>;
      })}</span>)}
      <span className="ig-g5-val">0x{hx(v, n / 4)}</span>
    </div>
  );
}
/** The bit numbers, as a header row for Bits. */
function BitIdx({ n = 8 }: { n?: 8 | 16 | 32 }) {
  const groups: number[][] = [];
  for (let b = n - 1; b >= 0; b -= 8) groups.push(Array.from({ length: 8 }, (_, i) => b - i));
  return (
    <div className="ig-g5-bits idx">
      <span className="ig-g5-lbl">bit</span>
      {groups.map(g => <span key={g[0]} className="ig-g5-byte">{g.map(b => <span key={b} className="ig-g5-bit idx">{b}</span>)}</span>)}
      <span className="ig-g5-val" />
    </div>
  );
}
const Grid = ({ children }: { children: ReactNode }) => <div className="ig-g5-grid">{children}</div>;

function Anatomy() {
  const [a, setA] = useState(0xca), [b, setB] = useState(0x0f), [op, setOp] = useState('&');
  const shift = op === '<<' || op === '>>', unary = op === '~';
  const bb = shift ? clamp(b, 0, 7) : b;
  const r = (op === '&' ? a & bb : op === '|' ? a | bb : op === '^' ? a ^ bb : op === '~' ? ~a : op === '<<' ? a << bb : a >> bb) & 0xff;
  const expr = unary ? '~a' : `a ${op} ${shift ? 'n' : 'b'}`;
  const code = `uint8_t a = 0x${hx(a, 2)};\n${unary ? '' : shift ? `int n = ${bb};\n` : `uint8_t b = 0x${hx(bb, 2)};\n`}uint8_t r = ${expr};   // kept to 8 bits\nprintf("r = %d (0x%02x)\\n", r, r);`;
  const out = `r = ${r} (0x${hx(r, 2)})\n`;
  return (
    <Card n={1} title={<>The Anatomy of a Bitwise Expression</>} badge="result = a OP b, bit by bit" tone="green">
      <Controls>
        <Ctrl label="a:"><input type="range" min={0} max={255} value={a} onChange={e => setA(+e.target.value)} /><span className="mono">{a}</span></Ctrl>
        <Ctrl label="operator:"><select value={op} onChange={e => setOp(e.target.value)}>
          <option value="&">&amp; (AND)</option><option value="|">| (OR)</option><option value="^">^ (XOR)</option><option value="~">~ (NOT)</option><option value="<<">&lt;&lt; (left shift)</option><option value=">>">&gt;&gt; (right shift)</option></select></Ctrl>
        {!unary && <Ctrl label={shift ? 'n:' : 'b:'}><input type="range" min={0} max={shift ? 7 : 255} value={bb} onChange={e => setB(+e.target.value)} /><span className="mono">{bb}</span></Ctrl>}
      </Controls>
      <div className="ig-strip">
        {(unary ? [['~', 'Operator', 'pink'], ['a', 'Operand', 'blue'], ['=', 'Gives', ''], [String(r), 'Result', 'amber']] : [['a', 'Left', 'blue'], [op, 'Operator', 'pink'], [shift ? 'n' : 'b', shift ? 'Shift count' : 'Right', 'blue'], ['=', 'Gives', ''], [String(r), 'Result', 'amber']]).map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="#include <stdint.h>"><Code src={code} /></Panel>
        <Panel title="Bit Grid & stdout" aside="8 bits, bit 7 on the left">
          <Grid><BitIdx /><Bits v={a} label="a" />{!unary && !shift && <Bits v={bb} label="b" />}<Bits v={r} label={expr} hl={r} /></Grid>
          <div style={{ marginTop: 10 }}><Out ret={`printed ${out.length} bytes`}>{out}</Out></div>
        </Panel>
      </Grid2>
      <Note>A bitwise operator works on <b>every bit at once</b>: bit 0 of the result depends only on bit 0 of the inputs, bit 1 on bit 1, and so on. The shifts move the whole row instead. In C the operands are first promoted to <code>int</code>; storing into <code>uint8_t</code> keeps the low 8 bits.</Note>
    </Card>
  );
}

function Logic() {
  const [a, setA] = useState(0b11001010), [b, setB] = useState(0b10100110);
  const code = `unsigned a = 0x${hx(a, 2)}, b = 0x${hx(b, 2)};\nprintf("a & b  = 0x%02x\\n", a & b);\nprintf("a | b  = 0x%02x\\n", a | b);\nprintf("a ^ b  = 0x%02x\\n", a ^ b);\nprintf("a && b = %d\\n", a && b);`;
  const out = `a & b  = 0x${hx(a & b, 2)}\na | b  = 0x${hx(a | b, 2)}\na ^ b  = 0x${hx(a ^ b, 2)}\na && b = ${a && b ? 1 : 0}\n`;
  return (
    <Card n={2} title={<>AND, OR, XOR (<code>&amp;</code>, <code>|</code>, <code>^</code>)</>} badge="click a bit to flip it">
      <Controls>
        <Ctrl label="a:"><input type="range" min={0} max={255} value={a} onChange={e => setA(+e.target.value)} /><span className="mono">{a}</span></Ctrl>
        <Ctrl label="b:"><input type="range" min={0} max={255} value={b} onChange={e => setB(+e.target.value)} /><span className="mono">{b}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="Bit Grid" aside="pink = result bit is 1">
          <Grid><BitIdx /><Bits v={a} label="a" onFlip={k => setA(a ^ (1 << k))} /><Bits v={b} label="b" onFlip={k => setB(b ^ (1 << k))} />
            <Bits v={a & b} label="a & b" hl={a & b} /><Bits v={a | b} label="a | b" hl={a | b} /><Bits v={a ^ b} label="a ^ b" hl={a ^ b} /></Grid>
          <div className="ig-g5-truth">
            {[['a', 'b', '&', '|', '^'], ['0', '0', '0', '0', '0'], ['0', '1', '0', '1', '1'], ['1', '0', '0', '1', '1'], ['1', '1', '1', '1', '0']].map((r, i) => <div key={i} className={i ? '' : 'head'}>{r.map((c, j) => <span key={j}>{c}</span>)}</div>)}
          </div>
        </Panel>
        <Panel title="C Code & stdout" aside="&& is not &"><Code src={code} /><div style={{ marginTop: 10 }}><Out ret={`printed ${out.length} bytes`}>{out}</Out></div></Panel>
      </Grid2>
      <Note><code>&amp;</code> keeps a bit only where <b>both</b> have it (use it to mask), <code>|</code> keeps a bit where <b>either</b> has it (use it to combine), and <code>^</code> keeps a bit where they <b>differ</b> (use it to flip; <code>x ^ x</code> is 0). Logical <code>&amp;&amp;</code> only asks &quot;are both non-zero?&quot; and gives 0 or 1: <code>6 &amp; 1</code> is 0 but <code>6 &amp;&amp; 1</code> is 1.</Note>
    </Card>
  );
}

function Not() {
  const [x, setX] = useState(15);
  const code = `unsigned char uc = ${x};\nunsigned int ui = ${x};\nint si = ${x};\nprintf("~uc            = %d\\n", ~uc);\nprintf("(uint8_t)~uc   = %d\\n", (uint8_t)~uc);\nprintf("~ui            = %u (0x%08x)\\n", ~ui, ~ui);\nprintf("~si            = %d\\n", ~si);\nprintf("!si            = %d\\n", !si);`;
  const nu = (~x) >>> 0;
  const out = `~uc            = ${~x}\n(uint8_t)~uc   = ${~x & 0xff}\n~ui            = ${nu} (0x${hx(nu, 8)})\n~si            = ${~x}\n!si            = ${x ? 0 : 1}\n`;
  return (
    <Card n={3} title={<>Bitwise NOT (<code>~</code>) and Integer Promotion</>} badge="flips all 32 bits of an int" tone="pink">
      <Controls>
        <Ctrl label="x:"><input type="range" min={0} max={255} value={x} onChange={e => setX(+e.target.value)} /><input type="number" min={0} max={255} value={x} onChange={e => setX(clamp(num(e.target.value), 0, 255))} /></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="same x, three types"><Code src={code} /></Panel>
        <Panel title="stdout" aside="~ works on the promoted int"><Out ret={`printed ${out.length} bytes`}>{out}</Out></Panel>
      </Grid2>
      <Grid><BitIdx n={32} /><Bits v={x} n={32} label="x" /><Bits v={nu} n={32} label="~x" hl={nu} /></Grid>
      <Note warn><code>~</code> flips every bit, but of the <b>promoted</b> value. An <code>unsigned char</code> becomes a 32-bit <code>int</code> first, so <code>~uc</code> is a negative <code>int</code> (<code>~x</code> equals <code>-x - 1</code>), not <code>255 - x</code>. Cast or store back to 8 bits to get that. <code>!</code> is logical NOT: it only gives 0 or 1.</Note>
    </Card>
  );
}

function Shifts() {
  const [raw, setRaw] = useState('0x000000b5'), [n, setN] = useState(4);
  const x = parseHex(raw);
  const l = (x << n) >>> 0, r = x >>> n;
  const code = `uint32_t x = 0x${hx(x, 8)};\nprintf("x << ${n} = 0x%08x (%u)\\n", x << ${n}, x << ${n});\nprintf("x >> ${n} = 0x%08x (%u)\\n", x >> ${n}, x >> ${n});`;
  const out = `x << ${n} = 0x${hx(l, 8)} (${l})\nx >> ${n} = 0x${hx(r, 8)} (${r})\n`;
  const lost = n === 0 ? 0 : (x >>> (32 - n)) << (32 - n) >>> 0;
  return (
    <Card n={4} title={<>Shifts on Unsigned Values (<code>&lt;&lt;</code>, <code>&gt;&gt;</code>)</>} badge="uint32_t, n from 0 to 31">
      <Controls>
        <Ctrl label="uint32_t x (hex):"><input type="text" maxLength={10} value={raw} onChange={e => setRaw(e.target.value)} style={{ width: 120 }} /></Ctrl>
        <Ctrl label="n:"><input type="range" min={0} max={31} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
      </Controls>
      <Grid><BitIdx n={32} /><Bits v={x} n={32} label="x" hl={lost} /><Bits v={l} n={32} label={`x << ${n}`} /><Bits v={r} n={32} label={`x >> ${n}`} /></Grid>
      <Grid2>
        <Panel title="C Code" aside="#include <stdint.h>"><Code src={code} /></Panel>
        <Panel title="stdout" aside="zeros shift in"><Out ret={`printed ${out.length} bytes`}>{out}</Out></Panel>
      </Grid2>
      <Note><code>x &lt;&lt; n</code> moves every bit n places left and fills with zeros; bits pushed past bit 31 are lost (pink in the top row). For unsigned values it is <code>x * 2ⁿ</code> wrapped to 32 bits, and <code>x &gt;&gt; n</code> is <code>x / 2ⁿ</code> rounded down. Shifting by 32 or more, or by a negative count, is <b>undefined behaviour</b>, so the slider stops at 31.</Note>
    </Card>
  );
}

function SignedShifts() {
  const [x, setX] = useState(-20), [n, setN] = useState(2);
  const u = x >>> 0, sr = x >> n, ur = u >>> n, div = Math.trunc(x / 2 ** n);
  const code = `int x = ${x};\nunsigned u = (unsigned)x;   // 0x${hx(u, 8)}\nprintf("x >> ${n} = %d\\n", x >> ${n});\nprintf("x / ${2 ** n} = %d\\n", x / ${2 ** n});\nprintf("u >> ${n} = %u\\n", u >> ${n});`;
  const out = `x >> ${n} = ${sr}\nx / ${2 ** n} = ${div}\nu >> ${n} = ${ur}\n`;
  return (
    <Card n={5} title={<>Signed vs Unsigned Right Shift (<code>int &gt;&gt; n</code>, <code>unsigned &gt;&gt; n</code>)</>} badge="arithmetic vs logical" tone="pink">
      <Controls>
        <Ctrl label="int x:"><input type="range" min={-300} max={300} value={clamp(x, -300, 300)} onChange={e => setX(+e.target.value)} /><input type="number" value={x} onChange={e => setX(num(e.target.value) | 0)} /></Ctrl>
        <Ctrl label="n:"><input type="range" min={0} max={30} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
      </Controls>
      <Grid><BitIdx n={32} /><Bits v={x} n={32} label="x" hl={x < 0 ? 0x80000000 : 0} /><Bits v={sr} n={32} label={`x >> ${n}`} /><Bits v={ur} n={32} label={`u >> ${n}`} /></Grid>
      <Grid2>
        <Panel title="C Code" aside="same 32 bits, two types"><Code src={code} /></Panel>
        <Panel title="stdout" aside="gcc, x86-64"><Out ret={`printed ${out.length} bytes`}>{out}</Out></Panel>
      </Grid2>
      <Note warn>For a negative <code>int</code>, <code>&gt;&gt;</code> is <b>implementation-defined</b>. gcc copies the sign bit (pink) into the gap, an arithmetic shift, so the value stays negative and rounds toward minus infinity: <code>-21 &gt;&gt; 2</code> is -6 while <code>-21 / 4</code> is -5. An <code>unsigned</code> always shifts in zeros. <b>Left</b>-shifting a negative <code>int</code>, or shifting a 1 into the sign bit, is undefined behaviour: do bit work on unsigned types.</Note>
    </Card>
  );
}

const OPS: Record<string, { stmt: (n: number) => string; f: (x: number, n: number) => number; mask: (n: number) => number; mlabel: (n: number) => string }> = {
  set: { stmt: n => `x |= 1u << ${n};`, f: (x, n) => x | (1 << n), mask: n => 1 << n, mlabel: n => `1u << ${n}` },
  clear: { stmt: n => `x &= ~(1u << ${n});`, f: (x, n) => x & ~(1 << n), mask: n => ~(1 << n) & 0xff, mlabel: n => `~(1u << ${n})` },
  toggle: { stmt: n => `x ^= 1u << ${n};`, f: (x, n) => x ^ (1 << n), mask: n => 1 << n, mlabel: n => `1u << ${n}` },
  test: { stmt: () => '', f: x => x, mask: n => 1 << n, mlabel: n => `1u << ${n}` },
};
function OneBit() {
  const [x, setX] = useState(0b00100101), [n, setN] = useState(3), [op, setOp] = useState('set');
  const o = OPS[op], after = o.f(x, n) & 0xff, bit = (x >> n) & 1;
  const code = op === 'test' ? `unsigned x = 0x${hx(x, 2)};\nprintf("bit ${n} is %u\\n", (x >> ${n}) & 1u);\nif (x & (1u << ${n}))\n    printf("set\\n");\nelse\n    printf("clear\\n");`
    : `unsigned x = 0x${hx(x, 2)};\n${o.stmt(n)}\nprintf("x = 0x%02x\\n", x);`;
  const out = op === 'test' ? `bit ${n} is ${bit}\n${bit ? 'set' : 'clear'}\n` : `x = 0x${hx(after, 2)}\n`;
  return (
    <Card n={6} title={<>One Bit: Set, Clear, Toggle, Test (<code>|=</code>, <code>&amp;= ~</code>, <code>^=</code>, <code>&gt;&gt; n &amp; 1</code>)</>} badge="build a mask with 1u << n" tone="green">
      <Controls>
        <Ctrl label="operation:"><select value={op} onChange={e => setOp(e.target.value)}><option value="set">set bit n</option><option value="clear">clear bit n</option><option value="toggle">toggle bit n</option><option value="test">test bit n</option></select></Ctrl>
        <Ctrl label="n:"><input type="range" min={0} max={7} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
        <Ctrl label="x:"><span className="mono">click the bits below</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="Bit Grid" aside="low 8 bits shown">
          <Grid><BitIdx /><Bits v={x} label="x" hl={1 << n} onFlip={k => setX(x ^ (1 << k))} /><Bits v={o.mask(n)} label={o.mlabel(n)} hl={1 << n} />{op !== 'test' && <Bits v={after} label="x after" hl={1 << n} />}</Grid>
        </Panel>
        <Panel title="C Code & stdout" aside={op === 'test' ? 'x is unchanged' : 'x changes in place'}><Code src={code} /><div style={{ marginTop: 10 }}><Out ret={`printed ${out.length} bytes`}>{out}</Out></div></Panel>
      </Grid2>
      <Note>Four idioms cover almost all bit work. Set with <code>|</code> a mask, clear with <code>&amp;</code> the inverted mask, toggle with <code>^</code>, and test by shifting the bit down and masking with 1. Write <code>1u</code>, not <code>1</code>: <code>1 &lt;&lt; 31</code> on a signed <code>int</code> is undefined behaviour.</Note>
    </Card>
  );
}

function Fields() {
  const [oct, setOct] = useState([192, 168, 1, 10]), [sel, setSel] = useState(16);
  const ip = ((oct[0] << 24) | (oct[1] << 16) | (oct[2] << 8) | oct[3]) >>> 0;
  const raw = ip >>> sel, masked = (ip >>> sel) & 0xff;
  const code = `uint32_t ip = (${oct[0]}u << 24) | (${oct[1]}u << 16) | (${oct[2]}u << 8) | ${oct[3]}u;\nprintf("ip = 0x%08x\\n", ip);\nprintf("ip >> ${sel} = %u\\n", ip >> ${sel});\nprintf("(ip >> ${sel}) & 0xff = %u\\n", (ip >> ${sel}) & 0xff);\nprintf("%u.%u.%u.%u\\n", ip >> 24, (ip >> 16) & 0xff, (ip >> 8) & 0xff, ip & 0xff);`;
  const out = `ip = 0x${hx(ip, 8)}\nip >> ${sel} = ${raw}\n(ip >> ${sel}) & 0xff = ${masked}\n${oct.join('.')}\n`;
  return (
    <Card n={7} title={<>Masks &amp; Fields: Pack and Unpack (<code>(x &gt;&gt; pos) &amp; 0xff</code>)</>} badge="an IPv4 address in one uint32_t">
      <Controls>
        {oct.map((o, i) => <Ctrl key={i} label={`octet ${i + 1}:`}><input type="number" min={0} max={255} value={o} onChange={e => setOct(oct.map((v, j) => j === i ? clamp(num(e.target.value), 0, 255) : v))} /></Ctrl>)}
        <Ctrl label="extract shift:"><select value={sel} onChange={e => setSel(+e.target.value)}>{[24, 16, 8, 0].map(s => <option key={s} value={s}>{s}</option>)}</select></Ctrl>
      </Controls>
      <Grid><BitIdx n={32} /><Bits v={ip} n={32} label="ip" hl={(0xff << sel) >>> 0} /><Bits v={raw} n={32} label={`ip >> ${sel}`} hl={raw > 0xff ? (raw & ~0xff) >>> 0 : 0} /><Bits v={masked} n={32} label="& 0xff" hl={masked} /></Grid>
      <Grid2>
        <Panel title="C Code" aside="shift down, then mask"><Code src={code} /></Panel>
        <Panel title="stdout" aside="the mask removes the higher octets"><Out ret={`printed ${out.length} bytes`}>{out}</Out></Panel>
      </Grid2>
      <Note>To read a field, shift it down to bit 0 and AND with a mask of its width: <code>(x &gt;&gt; pos) &amp; ((1u &lt;&lt; len) - 1)</code>. Forgetting the mask is the classic bug: <code>ip &gt;&gt; 16</code> still carries the octets above (pink in the middle row). To pack, shift each field up and OR them together.</Note>
    </Card>
  );
}

const FLAGS = ['F_EXEC', 'F_WRITE', 'F_READ', 'F_HIDDEN'];
function Flags() {
  const [init, setInit] = useState([false, true, true, false]), [act, setAct] = useState('revoke'), [tgt, setTgt] = useState(1), [test, setTest] = useState(1);
  const p0 = init.reduce((m, on, i) => on ? m | (1 << i) : m, 0);
  const p1 = act === 'grant' ? p0 | (1 << tgt) : act === 'revoke' ? p0 & ~(1 << tgt) : p0 ^ (1 << tgt);
  const pop = (v: number) => v.toString(2).split('').filter(c => c === '1').length;
  const initExpr = FLAGS.filter((_, i) => init[i]).reverse().join(' | ') || '0';
  const stmt = act === 'grant' ? `perms |= ${FLAGS[tgt]};` : act === 'revoke' ? `perms &= ~${FLAGS[tgt]};` : `perms ^= ${FLAGS[tgt]};`;
  const code = `enum { F_EXEC = 1 << 0, F_WRITE = 1 << 1, F_READ = 1 << 2, F_HIDDEN = 1 << 3 };\nunsigned perms = ${initExpr};\nprintf("perms = 0x%x\\n", perms);\n${stmt}\nprintf("perms = 0x%x\\n", perms);\nprintf("${FLAGS[test]}? %s\\n", (perms & ${FLAGS[test]}) ? "yes" : "no");\nprintf("flags on: %d\\n", __builtin_popcount(perms));`;
  const out = `perms = 0x${p0.toString(16)}\nperms = 0x${p1.toString(16)}\n${FLAGS[test]}? ${p1 & (1 << test) ? 'yes' : 'no'}\nflags on: ${pop(p1)}\n`;
  return (
    <Card n={8} title={<>Flag Words (<code>enum</code> of <code>1 &lt;&lt; k</code>, <code>|=</code>, <code>&amp;= ~</code>, <code>if (perms &amp; F)</code>)</>} badge="one switch per bit">
      <Controls>
        {FLAGS.map((f, i) => <Ctrl key={f}><input type="checkbox" checked={init[i]} onChange={e => setInit(init.map((v, j) => j === i ? e.target.checked : v))} /><b>{f}</b></Ctrl>)}
        <Ctrl label="then:"><select value={act} onChange={e => setAct(e.target.value)}><option value="grant">grant</option><option value="revoke">revoke</option><option value="toggle">toggle</option></select>
          <select value={tgt} onChange={e => setTgt(+e.target.value)}>{FLAGS.map((f, i) => <option key={f} value={i}>{f}</option>)}</select></Ctrl>
        <Ctrl label="test:"><select value={test} onChange={e => setTest(+e.target.value)}>{FLAGS.map((f, i) => <option key={f} value={i}>{f}</option>)}</select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="__builtin_popcount is a gcc builtin"><Code src={code} /></Panel>
        <Panel title="Flag Bits & stdout" aside="bit 3 ... bit 0">
          <div className="ig-g5-flags">{FLAGS.map((f, i) => FLAGS.length - 1 - i).map(i => <div key={i} className={`ig-g5-flag ${p1 & (1 << i) ? 'on' : ''} ${i === test ? 'hl' : ''}`}><b>{FLAGS[i]}</b><small>bit {i} = {(p1 >> i) & 1}</small></div>)}</div>
          <div style={{ marginTop: 10 }}><Out ret={`printed ${out.length} bytes`}>{out}</Out></div>
        </Panel>
      </Grid2>
      <Note>A flag word stores many yes/no settings in one integer, one bit each, so they can be combined with <code>|</code> and passed around as one value (this is how <code>open()</code> takes <code>O_CREAT | O_TRUNC</code>). Test with <code>&amp;</code>, never with <code>==</code>: <code>perms == F_READ</code> is false as soon as any other flag is also on.</Note>
    </Card>
  );
}

function Tricks() {
  const [x, setX] = useState(40);
  const a = x & (x - 1), b = x & -x, pop = x.toString(2).split('').filter(c => c === '1').length, p2 = x && !(x & (x - 1)) ? 1 : 0;
  const code = `unsigned x = ${x};\nprintf("x & (x - 1) = %u\\n", x & (x - 1));\nprintf("x & -x      = %u\\n", x & -x);\nprintf("popcount    = %d\\n", __builtin_popcount(x));\nprintf("power of 2? %d\\n", x && !(x & (x - 1)));`;
  const out = `x & (x - 1) = ${a}\nx & -x      = ${b}\npopcount    = ${pop}\npower of 2? ${p2}\n`;
  return (
    <Card n={9} title={<>Bit Tricks (<code>x &amp; (x - 1)</code>, <code>x &amp; -x</code>, popcount, power of two)</>} badge="unsigned arithmetic wraps, so these are safe">
      <Controls>
        <Ctrl label="unsigned x:"><input type="range" min={0} max={255} value={x} onChange={e => setX(+e.target.value)} /><input type="number" min={0} max={255} value={x} onChange={e => setX(clamp(num(e.target.value), 0, 255))} /></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="Bit Grid" aside="low 8 bits shown">
          <Grid><BitIdx /><Bits v={x} label="x" hl={b} /><Bits v={(x - 1) & 0xff} label="x - 1" /><Bits v={a} label="x & (x-1)" /><Bits v={-x & 0xff} label="-x" /><Bits v={b} label="x & -x" hl={b} /></Grid>
        </Panel>
        <Panel title="C Code & stdout" aside="pink = lowest set bit"><Code src={code} /><div style={{ marginTop: 10 }}><Out ret={`printed ${out.length} bytes`}>{out}</Out></div></Panel>
      </Grid2>
      <Note>Subtracting 1 flips the lowest set bit and every zero below it, so <code>x &amp; (x - 1)</code> clears the lowest set bit. A power of two has exactly one bit set, so that gives 0. <code>-x</code> on an unsigned is <code>2³² - x</code>, which shares only the lowest set bit with <code>x</code>. Counting set bits is a <b>popcount</b>; x86-64 has one instruction for it.</Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('a & b'), 'AND: 1 where both are 1', c('0xCA & 0x0F == 0x0A'), <>Not {c('&&')}: {c('6 & 1')} is 0, {c('6 && 1')} is 1.</>],
    [c('a | b'), 'OR: 1 where either is 1', c('0xF0 | 0x0F == 0xFF'), 'Combine flags; never use + for that.'],
    [c('a ^ b'), 'XOR: 1 where they differ', c('x ^ x == 0'), <>Not a power operator: {c('2 ^ 3')} is 1.</>],
    [c('~a'), 'NOT: flip every bit', c('~0u == 0xFFFFFFFF'), <>Works on the promoted {c('int')}: {c('~(uint8_t)15')} is -16.</>],
    [c('a << n'), 'shift left, zeros in', c('1u << 4 == 16'), <>n must be 0..31 for 32-bit; use {c('1u')}, not {c('1')}.</>],
    [c('a >> n'), 'shift right', c('0xF0u >> 4 == 0x0F'), 'Signed negative: sign copies in (gcc). Prefer unsigned.'],
    [c('x |= 1u << n'), 'set bit n', '', ''],
    [c('x &= ~(1u << n)'), 'clear bit n', '', <>Forgetting {c('~')} keeps only bit n.</>],
    [c('x ^= 1u << n'), 'toggle bit n', '', ''],
    [c('(x >> n) & 1u'), 'test bit n', '', 'Gives 0 or 1.'],
    [c('(x >> p) & ((1u << L) - 1)'), 'read an L-bit field at p', c('(ip >> 8) & 0xff'), 'Shift first, then mask.'],
    [c('x & (x - 1)'), 'clear lowest set bit', c('40 & 39 == 32'), 'Zero means x was a power of two (or 0).'],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="& | ^ ~ << >>" tone="green">
      <Cheat head={['Expression', 'Meaning', 'Example', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
