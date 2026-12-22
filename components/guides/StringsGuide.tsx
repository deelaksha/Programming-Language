'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel } from './kit';

/* C strings as stacked live cards. Each card's C and stdout come from a pure model below. */
export default function StringsGuide() {
  return (
    <Guide nav={['Anatomy', 'The \\0', 'Literals', 'strlen', 'Char Codes', 'strcpy', 'strcat', 'strcmp', 'Size vs Length', 'Cheat Sheet']}>
      <Anatomy /><Terminator /><Literals /><Strlen /><Codes /><Strcpy /><Strcat /><Strcmp /><SizeLen /><CheatSheet />
    </Guide>
  );
}

type Model = { src: string; out: string | null };

/** Printable ASCII that is safe inside a C string literal: no quote, no backslash, no ?? (trigraphs). */
export function clean(s: string, max = 12) {
  let t = [...s].filter(c => c >= ' ' && c <= '~' && c !== '"' && c !== '\\').join('');
  while (t.includes('??')) t = t.replace('??', '?');
  return t.slice(0, max);
}
const hx = (c: string) => '0x' + c.charCodeAt(0).toString(16).padStart(2, '0');

/** Byte strip: the characters, the terminator, then any spare bytes. hot = indexes to highlight. */
function Bytes({ s, size, hot, noNull }: { s: string; size?: number; hot?: (i: number) => boolean; noNull?: boolean }) {
  const total = size ?? s.length + 1;
  return (
    <div className="ig-bytes" style={{ marginTop: 10 }}>
      {Array.from({ length: total }, (_, i) => {
        const isChar = i < s.length, isNull = i === s.length && !noNull;
        const cls = isChar ? (hot?.(i) ? 'hot' : '') : isNull ? 'null' : 'ig-g3-fill';
        return <div key={i} className={`ig-byte ${cls}`}><div className="ch">{isChar ? s[i] : '\\0'}</div><div className="hx">[{i}] {isChar ? hx(s[i]) : '0x00'}</div></div>;
      })}
    </div>
  );
}
const Text = ({ label, v, set, max = 12 }: { label: string; v: string; set: (s: string) => void; max?: number }) => (
  <Ctrl label={label}><input type="text" maxLength={max} value={v} onChange={e => set(clean(e.target.value, max))} /></Ctrl>
);

export function anatomyModel(text: string, size: number): Model {
  const n = size || text.length + 1;
  return {
    src: `char s[${size || ''}] = "${text}";\nprintf("[%s] sizeof = %zu\\n", s, sizeof s);`,
    out: n > text.length ? `[${text}] sizeof = ${n}\n` : null,
  };
}

function Anatomy() {
  const [text, setText] = useState('eth0'), [size, setSize] = useState(0);
  const sz = size && Math.max(size, text.length);
  const m = anatomyModel(text, sz), n = sz || text.length + 1;
  return (
    <Card n={1} title={<>The Anatomy of a String (<code>char s[] = &quot;eth0&quot;;</code>)</>} badge="chars + \0 (0x00)" tone="green">
      <Controls>
        <Text label="text:" v={text} set={setText} />
        <Ctrl label="array size:"><input type="range" min={0} max={16} value={sz} onChange={e => setSize(+e.target.value)} /><span className="mono">{sz || 'auto []'}</span></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[['char', 'Element type', 'blue'], ['s', 'Name', ''], [`[${sz || ''}]`, 'Size (bytes)', 'amber'], [`"${text}"`, 'Literal', ''], ['\\0', 'Added for you', 'pink']].map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code & RAM Byte Strip" aside={`${n} bytes`}>
          <Code src={m.src} />
          <Bytes s={text} size={n} noNull={n === text.length} />
        </Panel>
        <Panel title="stdout Output" aside="%s stops at \0">
          {m.out !== null ? <Out ret={`${text.length} chars in ${n} bytes`}>{m.out}</Out> : <Out head="no defined output" ret="UB">(no room for the \0)</Out>}
        </Panel>
      </Grid2>
      {m.out === null
        ? <Note warn><b>Undefined behaviour.</b> <code>char s[{n}]</code> holds exactly {n} characters and no terminator. This is legal C, but <code>%s</code> keeps reading past the end looking for a <code>\0</code>. Make the array at least {text.length + 1} bytes.</Note>
        : <Note>C has no string type. A string is a <code>char</code> array whose text ends with a <code>\0</code> byte. With <code>[]</code> the compiler sizes the array as length + 1. Spare bytes in a bigger array are filled with <code>\0</code>.</Note>}
    </Card>
  );
}

export function terminatorModel(text: string, k: number): Model {
  return {
    src: `char s[] = "${text}";\ns[${k}] = '\\0';\nprintf("[%s] strlen = %zu, sizeof = %zu\\n", s, strlen(s), sizeof s);`,
    out: `[${text.slice(0, k)}] strlen = ${k}, sizeof = ${text.length + 1}\n`,
  };
}

function Terminator() {
  const [text, setText] = useState('Hello'), [k0, setK] = useState(3);
  const k = Math.min(k0, text.length), m = terminatorModel(text, k);
  const after = text.slice(0, k) + '\0' + text.slice(k + 1);
  return (
    <Card n={2} title={<>The Null Terminator (<code>&apos;\0&apos;</code>, byte 0)</>} badge="end-of-text marker" tone="pink">
      <Controls>
        <Text label="text:" v={text} set={setText} />
        <Ctrl label="put \0 at index:"><input type="range" min={0} max={text.length} value={k} onChange={e => setK(+e.target.value)} /><span className="mono">{k}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code & RAM" aside="pink = a \0 byte">
          <Code src={m.src} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {[...after, '\0'].map((c, i) => <div key={i} className={`ig-byte ${c === '\0' ? 'null' : i < k ? 'hot' : 'ig-g3-fill'}`}><div className="ch">{c === '\0' ? '\\0' : c}</div><div className="hx">[{i}]</div></div>)}
          </div>
        </Panel>
        <Panel title="stdout Output" aside="the array did not shrink"><Out ret={`stopped at index ${k}`}>{m.out}</Out></Panel>
      </Grid2>
      <Note>Every string function stops at the first <code>\0</code>. The bytes after it are still in the array (grey) but invisible to <code>%s</code> and <code>strlen</code>. <code>&apos;\0&apos;</code> is the byte 0, not the character <code>&apos;0&apos;</code> (which is 48).</Note>
    </Card>
  );
}

export function literalModel(text: string, ch: string, writeP: boolean): Model {
  return {
    src: `char a[] = "${text}";       // array: your own copy\n${writeP ? '' : 'const '}char *p = "${text}"; // points at a read-only literal\na[0] = '${ch}';\n${writeP ? `p[0] = '${ch}';          // writes to read-only memory\n` : ''}printf("%s %s\\n", a, p);\nprintf("sizeof a = %zu, sizeof p = %zu\\n", sizeof a, sizeof p);`,
    out: writeP ? null : `${ch + text.slice(1)} ${text}\nsizeof a = ${text.length + 1}, sizeof p = 8\n`,
  };
}

function Literals() {
  const [t, setT] = useState('hello'), [c, setC] = useState('J'), [writeP, setW] = useState(false);
  const text = t || 'hi', ch = /^[A-Za-z0-9]$/.test(c) ? c : 'J';
  const m = literalModel(text, ch, writeP);
  return (
    <Card n={3} title={<>String Literals (<code>char a[] = &quot;..&quot;</code> vs <code>char *p = &quot;..&quot;</code>)</>} badge="copy vs read-only">
      <Controls>
        <Text label="literal:" v={t} set={setT} />
        <Ctrl label="a[0] = :"><input type="text" maxLength={1} value={c} onChange={e => setC(e.target.value)} style={{ width: 44 }} /></Ctrl>
        <Ctrl><input type="checkbox" checked={writeP} onChange={e => setW(e.target.checked)} /><b>also write p[0]</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="same text, two kinds of storage">
          <Code src={m.src} />
          <div className="ig-path" style={{ marginTop: 10 }}>
            <div className="ig-box"><b>a (stack, writable)</b><small>{text.length + 1} bytes: &quot;{ch + text.slice(1)}&quot;</small></div>
            <div className="ig-box"><b>p (8-byte pointer)</b><small>to &quot;{text}&quot; in .rodata</small></div>
          </div>
        </Panel>
        <Panel title="stdout Output" aside={writeP ? 'crash on Linux' : 'sizeof a vs sizeof p'}>
          {m.out !== null ? <Out ret="a changed, p did not">{m.out}</Out> : <Out head="Segmentation fault (typical)" ret="UB">(no defined output)</Out>}
        </Panel>
      </Grid2>
      {writeP
        ? <Note warn><b>Undefined behaviour.</b> Modifying a string literal is not allowed. On Linux the literal sits in read-only memory, so the write usually crashes with SIGSEGV. Declare the pointer <code>const char *</code> and the compiler stops you instead.</Note>
        : <Note>A literal used to initialise an array is copied into it, so you may change the copy. A pointer to a literal only points at the original. <code>sizeof p</code> is the pointer size (8), not the text length.</Note>}
    </Card>
  );
}

export function strlenModel(text: string): Model {
  return {
    src: `size_t my_strlen(const char *s) {\n    size_t n = 0;\n    while (s[n] != '\\0')\n        n++;\n    return n;\n}\n\nint main(void) {\n    char s[] = "${text}";\n    printf("my_strlen = %zu, strlen = %zu\\n", my_strlen(s), strlen(s));\n    return 0;\n}`,
    out: `my_strlen = ${text.length}, strlen = ${text.length}\n`,
  };
}

function Strlen() {
  const [text, setText] = useState('eth0');
  const m = strlenModel(text);
  const rows: ReactNode[][] = [...text, '\0'].map((c, n) => [<code key="n">{n}</code>, <code key="c">{c === '\0' ? "'\\0'" : `'${c}'`}</code>, <code key="h">{c.charCodeAt(0)}</code>, c === '\0' ? <b key="t">0: stop, return {n}</b> : <span key="t">not 0: n++</span>]);
  return (
    <Card n={4} title={<>Measuring Length (<code>strlen</code> from scratch)</>} badge="walk until \0" tone="green">
      <Controls><Text label="text:" v={text} set={setText} /></Controls>
      <Grid2>
        <Panel title="C Code" aside="one loop, one counter"><Code src={m.src} /></Panel>
        <Panel title="stdout Output" aside={`${text.length + 1} bytes checked`}><Out ret={`returned ${text.length}`}>{m.out}</Out>
          <div style={{ marginTop: 10 }}><Cheat head={['n', 's[n]', 'code', 'test']} rows={rows} /></div>
        </Panel>
      </Grid2>
      <Note><code>strlen</code> counts the characters before the <code>\0</code> and does not count the terminator. It has to look at every byte, so it takes longer for longer strings. Call it once before a loop, not in the loop condition.</Note>
    </Card>
  );
}

export function codesModel(text: string, up: boolean): Model {
  const [lo, hi] = up ? ['a', 'z'] : ['A', 'Z'];
  const conv = (c: string) => c >= lo && c <= hi ? String.fromCharCode(c.charCodeAt(0) + (up ? -32 : 32)) : c;
  return {
    src: `char s[] = "${text}";\nfor (size_t i = 0; s[i] != '\\0'; i++)\n    printf("%c=%d ", s[i], s[i]);\nprintf("\\n");\nfor (size_t i = 0; s[i] != '\\0'; i++)\n    if (s[i] >= '${lo}' && s[i] <= '${hi}')\n        s[i] = s[i] - '${lo}' + '${up ? 'A' : 'a'}';\nprintf("%s\\n", s);`,
    out: [...text].map(c => `${c}=${c.charCodeAt(0)} `).join('') + '\n' + [...text].map(conv).join('') + '\n',
  };
}

function Codes() {
  const [text, setText] = useState('Ab3!'), [up, setUp] = useState(true);
  const m = codesModel(text, up);
  return (
    <Card n={5} title={<>Character Codes (<code>&apos;A&apos; == 65</code>, <code>c - &apos;a&apos; + &apos;A&apos;</code>)</>} badge="a char is a small integer">
      <Controls>
        <Text label="text:" v={text} set={setText} />
        <Ctrl label="convert:"><select value={up ? 'up' : 'low'} onChange={e => setUp(e.target.value === 'up')}><option value="up">to UPPER</option><option value="low">to lower</option></select></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="arithmetic on letters">
          <Code src={m.src} />
          <Bytes s={text} />
        </Panel>
        <Panel title="stdout Output" aside="%c vs %d of the same byte"><Out ret={`${text.length} chars`}>{m.out}</Out></Panel>
      </Grid2>
      <Note>A <code>char</code> holds a number; <code>%c</code> shows it as a letter and <code>%d</code> as its code. Letters are consecutive, so <code>&apos;a&apos;</code> is 97 and <code>&apos;A&apos;</code> is 65, exactly 32 apart. Digits work the same way: <code>&apos;7&apos; - &apos;0&apos;</code> is the number 7.</Note>
    </Card>
  );
}

export function strcpyModel(n: number, src: string): Model {
  return {
    src: `char dst[${n}] = "";\nstrcpy(dst, "${src}");\nprintf("[%s] strlen = %zu, sizeof = %zu\\n", dst, strlen(dst), sizeof dst);`,
    out: src.length + 1 <= n ? `[${src}] strlen = ${src.length}, sizeof = ${n}\n` : null,
  };
}

function Strcpy() {
  const [n, setN] = useState(8), [src, setSrc] = useState('router');
  const m = strcpyModel(n, src), fits = m.out !== null;
  return (
    <Card n={6} title={<>Copying (<code>strcpy(dst, src)</code>)</>} badge="needs strlen(src) + 1 bytes" tone="pink">
      <Controls>
        <Ctrl label="sizeof dst:"><input type="range" min={1} max={16} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
        <Text label="src:" v={src} set={setSrc} />
      </Controls>
      <Grid2>
        <Panel title="C Code & dst after the copy" aside={`${src.length + 1} of ${n} bytes`}>
          <Code src={m.src} />
          {fits ? <Bytes s={src} size={n} /> : <div className="ig-bytes" style={{ marginTop: 10 }}>{[...src, '\\0'].map((c, i) => <div key={i} className={`ig-byte ${i < n ? 'hot' : 'null'} ${i < n ? '' : 'ig-g3-out'}`}><div className="ch">{c}</div><div className="hx">[{i}]</div></div>)}</div>}
        </Panel>
        <Panel title="stdout Output" aside={fits ? 'copied with the \\0' : 'overflow'}>
          {fits ? <Out ret={`returns dst`}>{m.out}</Out> : <Out head="no defined output" ret="UB">(wrote {src.length + 1 - n} byte{src.length + 1 - n > 1 ? 's' : ''} past the end of dst)</Out>}
        </Panel>
      </Grid2>
      {fits
        ? <Note>You cannot assign arrays with <code>=</code>; copy them with <code>strcpy</code>. It copies the characters and the <code>\0</code>, and it trusts you that <code>dst</code> is big enough.</Note>
        : <Note warn><b>Undefined behaviour: buffer overflow.</b> <code>strcpy</code> does not know the size of <code>dst</code> and keeps writing into whatever memory follows. Use <code>snprintf(dst, sizeof dst, &quot;%s&quot;, src)</code> when the length is not known.</Note>}
    </Card>
  );
}

export function strcatModel(n: number, a: string, b: string): Model {
  return {
    src: `char dst[${n}] = "${a}";\nstrcat(dst, "${b}");\nprintf("[%s] strlen = %zu, sizeof = %zu\\n", dst, strlen(dst), sizeof dst);`,
    out: a.length + b.length + 1 <= n ? `[${a + b}] strlen = ${a.length + b.length}, sizeof = ${n}\n` : null,
  };
}

function Strcat() {
  const [n0, setN] = useState(12), [a, setA] = useState('eth'), [b, setB] = useState('0/1');
  const n = Math.max(n0, a.length + 1), m = strcatModel(n, a, b), fits = m.out !== null;
  return (
    <Card n={7} title={<>Appending (<code>strcat(dst, src)</code>)</>} badge="writes from dst's \0 onward">
      <Controls>
        <Ctrl label="sizeof dst:"><input type="range" min={a.length + 1} max={16} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
        <Text label="dst starts as:" v={a} set={setA} max={8} />
        <Text label="src:" v={b} set={setB} max={8} />
      </Controls>
      <Grid2>
        <Panel title="C Code & dst after the append" aside={`${a.length + b.length + 1} of ${n} bytes`}>
          <Code src={m.src} />
          {fits ? <Bytes s={a + b} size={n} hot={i => i >= a.length} /> : <div className="ig-bytes" style={{ marginTop: 10 }}>{[...(a + b), '\\0'].map((c, i) => <div key={i} className={`ig-byte ${i < n ? 'hot' : 'null'} ${i < n ? '' : 'ig-g3-out'}`}><div className="ch">{c}</div><div className="hx">[{i}]</div></div>)}</div>}
        </Panel>
        <Panel title="stdout Output" aside={fits ? 'green = appended' : 'overflow'}>
          {fits ? <Out ret={`${a.length} + ${b.length} chars`}>{m.out}</Out> : <Out head="no defined output" ret="UB">(needs {a.length + b.length + 1} bytes, dst has {n})</Out>}
        </Panel>
      </Grid2>
      {fits
        ? <Note><code>strcat</code> finds the <code>\0</code> already in <code>dst</code>, writes <code>src</code> over it, then adds a new <code>\0</code>. So <code>dst</code> must already be a valid string, and it needs room for both texts plus one.</Note>
        : <Note warn><b>Undefined behaviour: buffer overflow.</b> The joined text needs {a.length + b.length + 1} bytes but <code>dst</code> has {n}. <code>strcat</code> never checks.</Note>}
    </Card>
  );
}

export function strcmpModel(a: string, b: string, eq: boolean): Model {
  const r = a < b ? -1 : a > b ? 1 : 0; // plain ASCII: JS code-unit order equals unsigned char order
  return {
    src: `char a[] = "${a}", b[] = "${b}";\n` + (eq
      ? `if (a == b)   // compares two addresses\n    printf("same\\n");\nelse\n    printf("different\\n");`
      : `int r = strcmp(a, b);\nif (r < 0)\n    printf("%s comes before %s\\n", a, b);\nelse if (r > 0)\n    printf("%s comes after %s\\n", a, b);\nelse\n    printf("%s equals %s\\n", a, b);`),
    out: eq ? 'different\n' : `${a} ${r < 0 ? 'comes before' : r > 0 ? 'comes after' : 'equals'} ${b}\n`,
  };
}

function Strcmp() {
  const [a, setA] = useState('apple'), [b, setB] = useState('apricot'), [eq, setEq] = useState(false);
  const m = strcmpModel(a, b, eq);
  let d = 0;
  while (d < a.length && d < b.length && a[d] === b[d]) d++;
  const ca = d < a.length ? a.charCodeAt(d) : 0, cb = d < b.length ? b.charCodeAt(d) : 0;
  return (
    <Card n={8} title={<>Comparing (<code>strcmp(a, b)</code>: &lt;0, 0, &gt;0)</>} badge="first differing byte decides" tone="green">
      <Controls>
        <Text label="a:" v={a} set={setA} />
        <Text label="b:" v={b} set={setB} />
        <Ctrl><input type="checkbox" checked={eq} onChange={e => setEq(e.target.checked)} /><b>use a == b instead</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code & byte-by-byte comparison" aside={ca === cb ? 'all bytes match' : `index ${d}: ${ca} vs ${cb}`}>
          <Code src={m.src} />
          <Bytes s={a} hot={i => i < d} />
          <Bytes s={b} hot={i => i < d} />
        </Panel>
        <Panel title="stdout Output" aside={eq ? 'addresses, not text' : 'only the sign is guaranteed'}><Out ret={eq ? 'a == b is false' : `strcmp ${ca === cb ? '== 0' : ca < cb ? '< 0' : '> 0'}`}>{m.out}</Out></Panel>
      </Grid2>
      <Note>{eq
        ? <><code>a == b</code> compares where the two arrays live, and two different arrays never share an address, so it is false even for equal text. GCC warns about it. Always use <code>strcmp</code> for text.</>
        : <><code>strcmp</code> walks both strings until the bytes differ or both end. It returns a negative number, 0, or a positive number; rely only on the sign. Uppercase letters sort before lowercase ones because their codes are smaller.</>}</Note>
    </Card>
  );
}

export function sizeLenModel(n: number, src: string): Model {
  const kept = src.slice(0, n - 1);
  return {
    src: `char buf[${n}];\nint r = snprintf(buf, sizeof buf, "%s", "${src}");\nprintf("[%s] strlen = %zu, sizeof = %zu, r = %d\\n",\n       buf, strlen(buf), sizeof buf, r);\nif ((size_t)r >= sizeof buf)\n    printf("truncated\\n");`,
    out: `[${kept}] strlen = ${kept.length}, sizeof = ${n}, r = ${src.length}\n` + (src.length >= n ? 'truncated\n' : ''),
  };
}

function SizeLen() {
  const [n, setN] = useState(6), [src, setSrc] = useState('Ethernet8');
  const m = sizeLenModel(n, src), kept = src.slice(0, n - 1);
  return (
    <Card n={9} title={<>Buffer Size vs String Length (<code>sizeof</code>, <code>strlen</code>, <code>snprintf</code>)</>} badge="size = room, length = text">
      <Controls>
        <Ctrl label="sizeof buf:"><input type="range" min={1} max={16} value={n} onChange={e => setN(+e.target.value)} /><span className="mono">{n}</span></Ctrl>
        <Text label="text:" v={src} set={setSrc} />
      </Controls>
      <Grid2>
        <Panel title="C Code & buf" aside="snprintf always ends with \0">
          <Code src={m.src} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {Array.from({ length: n }, (_, i) => i < kept.length
              ? <div key={i} className="ig-byte hot"><div className="ch">{kept[i]}</div><div className="hx">[{i}]</div></div>
              : i === kept.length ? <div key={i} className="ig-byte null"><div className="ch">\0</div><div className="hx">[{i}]</div></div>
                : <div key={i} className="ig-byte ig-g3-fill"><div className="ch">?</div><div className="hx">[{i}]</div></div>)}
          </div>
        </Panel>
        <Panel title="stdout Output" aside="r = length it wanted"><Out ret={src.length >= n ? `lost ${src.length - kept.length} chars` : 'fits'}>{m.out}</Out></Panel>
      </Grid2>
      <Note>A buffer of size <code>n</code> holds at most <code>n - 1</code> characters plus the <code>\0</code>. <code>snprintf</code> never writes past <code>sizeof buf</code> and returns the length it wanted, so <code>r &gt;= sizeof buf</code> means the text was cut. Bytes after the <code>\0</code> (shown as ?) are never set here. GCC warns when it can see at compile time that the text will be cut.</Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('char s[] = "eth0";'), '5 bytes: e t h 0 \\0', 'Size is length + 1.'],
    [c('char s[16] = "eth0";'), '16 bytes, rest are \\0', <>Room to grow; {c('strlen')} is still 4.</>],
    [c('const char *p = "eth0";'), 'Pointer to a read-only literal', <>Writing {c('p[0]')} is undefined behaviour.</>],
    [c('strlen(s)'), <>Chars before the {c('\\0')}</>, <>Returns {c('size_t')}; print with {c('%zu')}.</>],
    [c('sizeof s'), 'Whole array in bytes', 'On a pointer or parameter it is 8.'],
    [c('strcpy(d, s)'), <>Copies {c('s')} and its {c('\\0')} into {c('d')}</>, <>Needs {c('strlen(s) + 1')} bytes in {c('d')}.</>],
    [c('strcat(d, s)'), <>Appends {c('s')} at {c('d')}&apos;s {c('\\0')}</>, <>Needs {c('strlen(d) + strlen(s) + 1')} bytes.</>],
    [c('strcmp(a, b)'), '<0, 0 or >0', <>Never compare text with {c('==')}.</>],
    [c('snprintf(d, sizeof d, "%s", s)'), 'Safe, truncating copy', <>Return value {c('>= sizeof d')} means it was cut.</>],
    [c("'A'"), <>65, a {c('char')} constant</>, <>{c("'A'")} is one byte; {c('"A"')} is two (A and {c('\\0')}).</>],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="string.h essentials" tone="green">
      <Cheat head={['Code', 'Meaning', 'Gotcha']} rows={rows} />
    </Card>
  );
}
