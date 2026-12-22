'use client';
import { useState } from 'react';
import { Card, Cells, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, bin32, cE, cF, cG, hex32, num } from './kit';

/* printf and the other output functions, as stacked live cards. */
export default function PrintfGuide() {
  return (
    <Guide nav={['Anatomy', 'Integers', 'Floats', 'Chars & Strings', 'Pointers & Return', 'Length Modifiers', 'Width & Padding', 'Escape Sequences', 'Other Functions', 'Cheat Sheet']}>
      <Anatomy /><Integers /><Floats /><Strings /><Pointers /><Lengths /><Width /><Escapes /><OtherFns /><CheatSheet />
    </Guide>
  );
}

function Anatomy() {
  const [left, setLeft] = useState(false), [plus, setPlus] = useState(false), [zeroF, setZero] = useState(false), [hash, setHash] = useState(false);
  const [width, setWidth] = useState(8), [prec, setPrec] = useState(2), [spec, setSpec] = useState('d'), [raw, setRaw] = useState('42');
  const zero = zeroF && !left;
  const v = Number.isNaN(parseFloat(raw)) ? 0 : parseFloat(raw);
  const flags = (left ? '-' : '') + (plus ? '+' : '') + (zero ? '0' : '') + (hash ? '#' : '');
  const precStr = spec === 'f' ? `.${prec}` : '';
  const wStr = width > 0 ? String(width) : '';
  const fmt = `%${flags}${wStr}${precStr}${spec}`;
  let body = '', prefix = '';
  if (spec === 'd') { const iv = Math.trunc(v); prefix = iv < 0 ? '-' : plus ? '+' : ''; body = String(Math.abs(iv)); }
  else if (spec === 'x' || spec === 'o') { const uv = Math.trunc(v) >>> 0; if (hash && uv !== 0) prefix = spec === 'x' ? '0x' : '0'; body = uv.toString(spec === 'x' ? 16 : 8); }
  else { prefix = v < 0 ? '-' : plus ? '+' : ''; body = cF(Math.abs(v), prec); }
  let out = prefix + body;
  if (out.length < width) { const need = width - out.length; out = left ? out + ' '.repeat(need) : zero ? prefix + '0'.repeat(need) + body : ' '.repeat(need) + out; }
  const padEnd = out.length - body.length;
  return (
    <Card n={1} title={<>The Anatomy of <code>printf</code></>} badge="%[flags][width][.precision][length]specifier" tone="green">
      <Controls>
        <Ctrl><input type="checkbox" checked={left} onChange={e => setLeft(e.target.checked)} /><b>- (left)</b></Ctrl>
        <Ctrl><input type="checkbox" checked={plus} onChange={e => setPlus(e.target.checked)} /><b>+ (sign)</b></Ctrl>
        <Ctrl><input type="checkbox" checked={zeroF} onChange={e => setZero(e.target.checked)} /><b>0 (zero-pad)</b></Ctrl>
        <Ctrl><input type="checkbox" checked={hash} onChange={e => setHash(e.target.checked)} /><b># (alt 0x/0)</b></Ctrl>
        <Ctrl label="width:"><input type="range" min={0} max={14} value={width} onChange={e => setWidth(+e.target.value)} /><span className="mono">{width}</span></Ctrl>
        <Ctrl label=".prec:"><input type="range" min={0} max={6} value={prec} onChange={e => setPrec(+e.target.value)} /><span className="mono">{prec}</span></Ctrl>
        <Ctrl label="spec:"><select value={spec} onChange={e => setSpec(e.target.value)}>
          <option value="d">%d (int)</option><option value="x">%x (hex)</option><option value="o">%o (octal)</option><option value="f">%f (double)</option></select></Ctrl>
        <Ctrl label="value:"><input type="number" value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[['%', 'Start', ''], [flags || '∅', 'Flags', 'blue'], [wStr || '∅', 'Width', 'amber'], [precStr || '∅', '.Precision', 'pink'], [spec, 'Specifier', '']].map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="live format string">
          <Code src={`${spec === 'f' ? 'double' : 'int'} v = ${spec === 'f' ? v : Math.trunc(v)};\nint n = printf("${fmt}", v);`} />
        </Panel>
        <Panel title="stdout Output Grid" aside="· = space">
          <Out ret={`returned ${out.length} bytes`}>{out}</Out>
          <Cells text={out} kind={(ch, i) => ch === ' ' ? 'space' : ch === '0' && zero && i >= prefix.length && i < padEnd ? 'zero' : (ch === '+' || ch === '-') && prefix && i === out.indexOf(prefix) ? 'sign' : 'data'} />
        </Panel>
      </Grid2>
      <Note>Every <code>%</code> placeholder is a recipe for how <code>printf</code> should read the next argument and format it into ASCII bytes. Notice that <code>-</code> (left-align) overrides <code>0</code> (zero-pad).</Note>
    </Card>
  );
}

function Integers() {
  const [n, setN] = useState(-42);
  const u = n >>> 0;
  const out = `%d (signed)   : ${n}\n%i (integer)  : ${n}\n%u (unsigned) : ${u}\n%o (octal)    : ${u.toString(8)}\n%x (hex low)  : ${u.toString(16)}\n%X (hex high) : ${u.toString(16).toUpperCase()}`;
  return (
    <Card n={2} title={<>Integer Specifiers (<code>%d</code>, <code>%i</code>, <code>%u</code>, <code>%o</code>, <code>%x</code>, <code>%X</code>)</>} badge="32-bit two's complement">
      <Controls><Ctrl label="int n:"><input type="range" min={-100} max={255} value={Math.max(-100, Math.min(255, n))} onChange={e => setN(+e.target.value)} />
        <input type="number" value={n} onChange={e => setN(num(e.target.value) | 0)} /></Ctrl></Controls>
      <Grid2>
        <Panel title="C Code" aside="same bytes, different view">
          <Code src={`int n = ${n};\nprintf("%d | %u | %o | %x | %X", n, n, n, n, n);`} />
          <div className="ig-mem"><div className="ig-mem-meta"><span style={{ color: 'var(--soft)' }}>0x7ffd1000 (4 bytes)</span><span style={{ color: 'var(--blue)' }}>int n</span><span>{n} ({hex32(n)})</span></div>
            <div className="ig-mem-bin">{bin32(n)}</div></div>
        </Panel>
        <Panel title="stdout Output" aside="all 6 specifiers"><Out ret={`returned ${out.length} bytes`}>{out}</Out></Panel>
      </Grid2>
      <Note>The same 32 bits in memory produce different text depending on the specifier. Negative numbers use <b>two&apos;s complement</b>, which is why <code>-42</code> printed with <code>%u</code> becomes <code>4294967254</code>.</Note>
    </Card>
  );
}

function Floats() {
  const [raw, setRaw] = useState('1234.5678'), [p, setP] = useState(2);
  const x = Number.isNaN(parseFloat(raw)) ? 0 : parseFloat(raw);
  const sig = Math.max(1, p);
  const g = cG(x, sig);
  const out = `%.${p}f (fixed)      : ${cF(x, p)}\n%.${p}e (scientific) : ${cE(x, p)}\n%.${p}E (SCI upper)  : ${cE(x, p).toUpperCase()}\n%.${sig}g (shortest)   : ${g}\n%.${sig}G (SHORT up)   : ${g.toUpperCase()}`;
  return (
    <Card n={3} title={<>Floating-Point Specifiers (<code>%f</code>, <code>%e</code>, <code>%E</code>, <code>%g</code>, <code>%G</code>)</>} badge="IEEE 754 double (8 bytes)">
      <Controls>
        <Ctrl label="double x:"><input type="number" step={0.1} value={raw} onChange={e => setRaw(e.target.value)} style={{ width: 120 }} /></Ctrl>
        <Ctrl label="precision:"><input type="range" min={0} max={8} value={p} onChange={e => setP(+e.target.value)} /><span className="mono">{p}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="float promotes to double"><Code src={`double x = ${x};\nprintf("%.${p}f | %.${p}e | %.${sig}g", x, x, x);`} /></Panel>
        <Panel title="stdout Output" aside="fixed · scientific · shortest"><Out ret={`returned ${out.length} bytes`}>{out}</Out></Panel>
      </Grid2>
      <Note>When passed to <code>printf</code>, a 4-byte <code>float</code> is promoted to an 8-byte <code>double</code>. Use <code>%g</code>/<code>%G</code> when you want C to pick the shorter clean output between <code>%f</code> and <code>%e</code>.</Note>
    </Card>
  );
}

function Strings() {
  const [code, setCode] = useState(65), [s, setS] = useState('Hello'), [t, setT] = useState(3);
  const ch = String.fromCharCode(code);
  const out = `${ch} | ${s} | ${s.slice(0, t)} | 100%`;
  return (
    <Card n={4} title={<>Characters &amp; Strings (<code>%c</code>, <code>%s</code>, <code>%%</code>)</>} badge="ends at \0 (0x00)" tone="pink">
      <Controls>
        <Ctrl label="ASCII code:"><input type="range" min={32} max={126} value={code} onChange={e => setCode(+e.target.value)} /><span className="mono">{code} (&apos;{ch}&apos;)</span></Ctrl>
        <Ctrl label="string:"><input type="text" maxLength={14} value={s} onChange={e => setS(e.target.value)} /></Ctrl>
        <Ctrl label="%.Ns:"><input type="range" min={1} max={14} value={t} onChange={e => setT(+e.target.value)} /><span className="mono">{t}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code & RAM Byte Strip" aside="null-terminated">
          <Code src={`char ch = ${code};  // '${ch}'\nchar s[] = "${s}";\nprintf("%c | %s | %.${t}s | 100%%", ch, s, s);`} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {[...s].map((c, i) => <div key={i} className="ig-byte"><div className="ch">{c}</div><div className="hx">0x{c.charCodeAt(0).toString(16).padStart(2, '0')}</div></div>)}
            <div className="ig-byte null"><div className="ch">\0</div><div className="hx">0x00</div></div>
          </div>
        </Panel>
        <Panel title="stdout Output" aside="literal % needs %%"><Out ret={`returned ${out.length} bytes`}>{out}</Out></Panel>
      </Grid2>
      <Note><code>%s</code> does not know the length of an array. It reads one byte at a time until it hits the <code>\0</code> (<code>0x00</code>) terminator. To print a literal percent sign, write <code>%%</code>.</Note>
    </Card>
  );
}

function Pointers() {
  const [x, setX] = useState(99), [w, setW] = useState('count');
  const word = w || 'count';
  const line1 = `${word}=${x}\n`;
  const out = `${line1}addr: 0x7ffd1000\nn = ${line1.length}`;
  return (
    <Card n={5} title={<>Pointers &amp; Return Value (<code>%p</code>, <code>int n = printf(...)</code>, <code>%n</code>)</>} badge="address + byte count">
      <Controls>
        <Ctrl label="int x:"><input type="number" value={x} onChange={e => setX(num(e.target.value) | 0)} /></Ctrl>
        <Ctrl label="label:"><input type="text" maxLength={12} value={w} onChange={e => setW(e.target.value)} /></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="cast pointer to (void *)">
          <Code src={`int x = ${x};\nint n = printf("${word}=%d\\n", x);\nprintf("addr: %p\\n", (void *)&x);\nprintf("n = %d", n);`} />
          <div className="ig-mem"><div className="ig-mem-meta"><span style={{ color: 'var(--blue)' }}>&amp;x = 0x7ffd1000</span><span>value = {x} ({hex32(x)})</span></div>
            <div className="ig-mem-bin">{bin32(x)}</div></div>
        </Panel>
        <Panel title="stdout Output" aside="printf returns int"><Out ret={`first printf returned ${line1.length} bytes`}>{out}</Out></Panel>
      </Grid2>
      <Note warn><b>Security note on <code>%n</code>:</b> <code>%n</code> writes the number of bytes printed so far through an <code>int *</code>. Untrusted format strings with <code>%n</code> can corrupt memory, so compilers warn about it and some platforms disable it. The address shown is an example; a real run prints a different one.</Note>
    </Card>
  );
}

function Lengths() {
  const [v, setV] = useState(200);
  const mods = [
    { m: '%hhd', t: 'signed char', b: 1, r: (v << 24) >> 24 }, { m: '%hd', t: 'short', b: 2, r: (v << 16) >> 16 }, { m: '%d', t: 'int', b: 4, r: v | 0 },
    { m: '%ld', t: 'long (64-bit)', b: 8, r: v }, { m: '%lld', t: 'long long', b: 8, r: v }, { m: '%zu', t: 'size_t', b: 8, r: v < 0 ? String(2n ** 64n + BigInt(v)) : v },
  ];
  return (
    <Card n={6} title={<>Length Modifiers (<code>%hhd</code>, <code>%hd</code>, <code>%d</code>, <code>%ld</code>, <code>%lld</code>, <code>%zu</code>)</>} badge="match sizeof(var)">
      <Controls><Ctrl label="sample value:"><input type="number" value={v} onChange={e => setV(num(e.target.value))} /></Ctrl></Controls>
      <div className="ig-tiles">{mods.map(it => (
        <div key={it.m} className="ig-tile">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><code style={{ fontWeight: 700, color: 'var(--green-ink)' }}>{it.m}</code>
            <span className="mono" style={{ fontSize: 12, color: 'var(--soft)' }}>{it.b} byte{it.b > 1 ? 's' : ''}</span></div>
          <div className="ig-bar">{Array.from({ length: 8 }, (_, i) => <span key={i} className={`ig-slot ${i < it.b ? '' : 'empty'}`} />)}</div>
          <div style={{ fontSize: 12.5, color: 'var(--soft)' }}>{it.t} → <b className="mono" style={{ color: 'var(--ink)' }}>{it.r}</b></div>
        </div>))}
      </div>
      <Note>Length modifiers tell <code>printf</code> how many bytes to take from the argument. Passing a <code>size_t</code> to <code>%d</code> instead of <code>%zu</code> is a classic bug on 64-bit systems. <code>long</code> is 8 bytes on 64-bit Linux and 4 bytes on 64-bit Windows.</Note>
    </Card>
  );
}

function Width() {
  const [n, setN] = useState(42), [w, setW] = useState(10);
  const abs = String(Math.abs(n)), sgn = n < 0 ? '-' : '', hx = (n >>> 0).toString(16);
  const rows = [
    { l: `%${w}d (right-align)`, s: (sgn + abs).padStart(w, ' '), pad: ' ' },
    { l: `%-${w}d (left-align)`, s: (sgn + abs).padEnd(w, ' '), pad: ' ' },
    { l: `%0${w}d (zero-pad)`, s: sgn + abs.padStart(Math.max(0, w - sgn.length), '0'), pad: '0' },
    { l: `%+${w}d (always sign)`, s: ((n < 0 ? '-' : '+') + abs).padStart(w, ' '), pad: ' ' },
    { l: `%#${w}x (hex prefix)`, s: ((n ? '0x' : '') + hx).padStart(w, ' '), pad: ' ' },
  ];
  return (
    <Card n={7} title={<>Width, Padding &amp; Alignment (<code>%10d</code>, <code>%-10d</code>, <code>%010d</code>, <code>%+d</code>, <code>%#x</code>)</>} badge="character-slot grid" tone="green">
      <Controls>
        <Ctrl label="int n:"><input type="range" min={-999} max={999} value={Math.max(-999, Math.min(999, n))} onChange={e => setN(+e.target.value)} /><input type="number" value={n} onChange={e => setN(num(e.target.value) | 0)} /></Ctrl>
        <Ctrl label="width:"><input type="range" min={4} max={14} value={w} onChange={e => setW(+e.target.value)} /><span className="mono">{w}</span></Ctrl>
      </Controls>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{rows.map(r => (
        <Panel key={r.l} title={<code>{r.l}</code>} aside={`${r.s.length} chars`}>
          <Cells text={r.s} kind={ch => ch === ' ' ? 'space' : ch === '0' && r.pad === '0' ? 'zero' : '+-xX'.includes(ch) ? 'sign' : 'data'} />
        </Panel>))}
      </div>
      <Note>Blue cells are padding spaces, amber cells are leading zeros, pink cells are signs and prefixes, and green cells are the digits.</Note>
    </Card>
  );
}

function Escapes() {
  const [w, setW] = useState('HELLO'), [o, setO] = useState('HI');
  const word = w || 'HELLO', over = o || 'HI';
  const out = `Line1\nLine2\tTabbed\n${over + word.slice(over.length)}\nQuote: "C" \\ slash\n${word.slice(0, -1)}!\nABC`;
  return (
    <Card n={8} title={<>Escape Sequences (<code>\n</code>, <code>\t</code>, <code>\r</code>, <code>\\</code>, <code>\&quot;</code>, <code>\b</code>, <code>\0</code>)</>} badge="cursor control">
      <Controls>
        <Ctrl label="word:"><input type="text" maxLength={10} value={w} onChange={e => setW(e.target.value)} /></Ctrl>
        <Ctrl label="overwrite (\r):"><input type="text" maxLength={10} value={o} onChange={e => setO(e.target.value)} /></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="Raw String in Source" aside="backslash escapes">
          <Code src={`printf("Line1\\nLine2\\tTabbed\\n");\nprintf("${word}\\r${over}\\n");\nprintf("Quote: \\"C\\" \\\\ slash\\n");\nprintf("${word}\\b!\\n");\nprintf("ABC\\0DEF");`} />
        </Panel>
        <Panel title="What the terminal shows" aside="stdout"><Out ret="cursor simulation">{out}</Out></Panel>
      </Grid2>
      <Note><code>\r</code> moves the cursor back to column 0 of the <b>same</b> line (handy for progress bars), <code>\b</code> steps left by one character, and <code>\0</code> ends the string, so <code>DEF</code> is never printed.</Note>
    </Card>
  );
}

function OtherFns() {
  const fns: [string, string, string[], React.ReactNode][] = [
    ['putchar(ch)', "putchar('A');", ['dest: stdout', 'auto \\n: No'], 'Writes a single character to standard output.'],
    ['puts(str)', 'puts("Hello C");', ['dest: stdout', 'auto \\n: Yes'], <>Prints a plain string with no format parsing and adds <code>\n</code>.</>],
    ['fprintf(stream, ...)', 'fprintf(stderr, "Err %d\\n", 42);', ['dest: any FILE*', 'auto \\n: No'], <>Same formatting as <code>printf</code>, sent to <code>stderr</code> or an open file.</>],
    ['sprintf / snprintf', 'snprintf(buf, sizeof(buf), "x=%d", 7);', ['dest: char buf[]', 'auto \\n: No'], <>Formats into a buffer in memory instead of the screen. Prefer <code>snprintf</code>: it never writes past the size you give.</>],
    ['write(fd, buf, len)', 'write(1, "Hi\\n", 3);', ['dest: raw fd 1', 'unbuffered syscall'], <>POSIX system call (<code>&lt;unistd.h&gt;</code>) that skips the C library&apos;s buffer and hands bytes straight to the kernel.</>],
  ];
  return (
    <Card n={9} title="Other C Output Functions" badge="stdio.h & unistd.h">
      <div className="ig-path" aria-label="Output path">
        <div className="ig-box"><b>Your program</b><small>printf / puts / sprintf</small></div><span className="ig-arrow">→</span>
        <div className="ig-box"><b>libc (stdio)</b><small>formats bytes &amp; buffers</small></div><span className="ig-arrow">→</span>
        <div className="ig-box"><b>System call</b><small>write(fd=1, buf, len)</small></div><span className="ig-arrow">→</span>
        <div className="ig-box"><b>Terminal / File</b><small>stdout / stderr</small></div>
      </div>
      <div className="ig-cards">{fns.map(([h, c, tags, p]) => (
        <div key={h} className="ig-fcard"><h3>{h}</h3><Code src={c} /><div className="ig-tags">{tags.map(t => <span key={t} className="ig-tag">{t}</span>)}</div><p>{p}</p></div>))}
      </div>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: React.ReactNode[][] = [
    [<>{c('%d')} / {c('%i')}</>, c('int'), c('-42'), <>Identical in printf; never use for {c('size_t')}.</>],
    [c('%u'), c('unsigned int'), c('4294967254'), 'Negative values wrap around via two\'s complement.'],
    [c('%o'), c('unsigned int'), c('52'), <>Add {c('#')} ({c('%#o')}) to prefix with {c('0')}.</>],
    [<>{c('%x')} / {c('%X')}</>, c('unsigned int'), <>{c('2a')} / {c('2A')}</>, <>Add {c('#')} ({c('%#x')}) to prefix with {c('0x')}.</>],
    [c('%f'), c('double'), c('3.140000'), <>Default precision is 6 digits; {c('float')} promotes to {c('double')}.</>],
    [<>{c('%e')} / {c('%E')}</>, c('double'), c('3.14e+00'), 'Good for very large or tiny numbers.'],
    [<>{c('%g')} / {c('%G')}</>, c('double'), c('3.14'), <>Picks the shorter of {c('%f')}/{c('%e')} and drops trailing zeros.</>],
    [c('%c'), <>{c('int')} (as {c('char')})</>, c('A'), <>Use single quotes {c("'A'")}, not {c('"A"')}.</>],
    [c('%s'), c('char *'), c('Hello'), <>Must end in {c('\\0')}; use {c('%.Ns')} to cap the length.</>],
    [c('%p'), c('void *'), c('0x7ffd1000'), <>Cast the pointer: {c('(void *)&x')}.</>],
    [c('%%'), '(none)', c('%'), 'Takes no argument; prints a literal percent sign.'],
    [c('%zu'), c('size_t'), c('8'), <>Use for {c('sizeof(...)')} and {c('strlen(...)')}.</>],
    [c('%lld'), c('long long'), c('9000000000'), '64-bit signed integers on every platform.'],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="all common specifiers" tone="green">
      <Cheat head={['Specifier', 'Expected Type', 'Example Output', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
