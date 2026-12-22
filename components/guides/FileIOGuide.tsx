'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel, num } from './kit';

/* stdio files: FILE *, fopen modes, writing, reading, EOF, binary I/O, buffering, position and errors. */
export default function FileIOGuide() {
  return (
    <Guide nav={['Anatomy', 'fopen Modes', 'Writing', 'fgets', 'fgetc & EOF', 'fread & fwrite', 'Streams & Buffering', 'Position', 'Errors', 'Cheat Sheet']}>
      <Anatomy /><Modes /><Writing /><Lines /><Chars /><Binary /><Buffering /><Position /><Errors /><CheatSheet />
    </Guide>
  );
}

/** Text typed in a box: the two characters \n and \t stand for a newline and a tab. Non-ASCII is dropped. */
const decode = (s: string) => s.replace(/[^\x20-\x7e]/g, '').replace(/\\n/g, '\n').replace(/\\t/g, '\t');
/** A C string literal body for s. */
const lit = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
const vis = (c: string) => c === '\n' ? '\\n' : c === '\t' ? '\\t' : c === ' ' ? '·' : c;
const OPEN_FAIL = (name = 'fopen') => `if (fp == NULL) {\n    perror("${name}");\n    return 1;\n}`;

/** A file's bytes as boxes: index, character and hex. hot marks a range, cur marks the read/write position. */
function FileBytes({ text, hot = [0, 0], cur, eof }: { text: string; hot?: [number, number]; cur?: number; eof?: boolean }) {
  return (
    <div className="ig-bytes">
      {[...text].map((c, i) => <div key={i} className={`ig-byte ${i >= hot[0] && i < hot[1] ? 'hot' : ''} ${i === cur ? 'ig-g5-cur' : ''}`}><div className="ch">{vis(c)}</div><div className="hx">{c.charCodeAt(0).toString(16).padStart(2, '0')} [{i}]</div></div>)}
      {eof && <div className={`ig-byte null ${cur === text.length ? 'ig-g5-cur' : ''}`}><div className="ch">EOF</div><div className="hx">-1</div></div>}
      {!text.length && !eof && <span className="mono" style={{ color: 'var(--soft)', fontSize: 13 }}>(empty file)</span>}
    </div>
  );
}

/* ---------- 1. anatomy ---------- */
const MODE_TEXT: Record<string, string> = { r: 'reading', w: 'writing (emptied)', a: 'appending', 'r+': 'reading and writing', 'w+': 'reading and writing (emptied)', 'a+': 'reading and appending' };
function anatomyProg(name: string, mode: string, exists: boolean) {
  const code = `FILE *fp = fopen("${name}", "${mode}");\n${OPEN_FAIL()}\nprintf("opened ${name} for ${MODE_TEXT[mode]}\\n");\nfclose(fp);\nprintf("closed\\n");`;
  const fails = !exists && mode[0] === 'r';
  return { code, out: fails ? 'fopen: No such file or directory\n' : `opened ${name} for ${MODE_TEXT[mode]}\nclosed\n`, status: fails ? 1 : 0 };
}
function Anatomy() {
  const [rawName, setName] = useState('notes.txt'), [mode, setMode] = useState('r'), [exists, setExists] = useState(true);
  const name = rawName.replace(/[^A-Za-z0-9._-]/g, '') || 'notes.txt';
  const p = anatomyProg(name, mode, exists);
  return (
    <Card n={1} title={<>The Anatomy of <code>fopen</code> and <code>FILE *</code></>} badge='FILE *fp = fopen(path, mode);' tone="green">
      <Controls>
        <Ctrl label="path:"><input type="text" maxLength={20} value={rawName} onChange={e => setName(e.target.value)} /></Ctrl>
        <Ctrl label="mode:"><select value={mode} onChange={e => setMode(e.target.value)}>{Object.keys(MODE_TEXT).map(m => <option key={m} value={m}>&quot;{m}&quot;</option>)}</select></Ctrl>
        <Ctrl><input type="checkbox" checked={exists} onChange={e => setExists(e.target.checked)} /><b>{name} exists</b></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[['FILE *', 'Stream type', 'blue'], ['fp', 'Your handle', ''], ['fopen', 'Opens it', 'pink'], [`"${name}"`, 'Path', 'amber'], [`"${mode}"`, 'Mode', 'blue']].map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok" style={{ fontSize: 15 }}>{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <div className="ig-path" aria-label="What fp points to">
        <div className="ig-box"><b>Your code</b><small>FILE *fp</small></div><span className="ig-arrow">→</span>
        <div className="ig-box"><b>FILE object (libc)</b><small>buffer · position · error/EOF flags</small></div><span className="ig-arrow">→</span>
        <div className="ig-box"><b>File descriptor</b><small>usually 3 (0, 1, 2 are taken)</small></div><span className="ig-arrow">→</span>
        <div className="ig-box"><b>Kernel &amp; disk</b><small>{name}</small></div>
      </div>
      <Grid2>
        <Panel title="C Code" aside="always check for NULL"><Code src={p.code} /></Panel>
        <Panel title="Terminal" aside="stdout + stderr"><Out head="./a.out" ret={`exit status ${p.status}`}>{p.out}</Out></Panel>
      </Grid2>
      <Note><code>fopen</code> returns a pointer to a <code>FILE</code> object that libc manages: it holds a buffer, the current position and the error and end-of-file flags. On failure it returns <code>NULL</code> and sets <code>errno</code>; <code>perror</code> prints your text plus the reason. Every successful <code>fopen</code> needs one <code>fclose</code>, which also writes out whatever is still in the buffer.</Note>
    </Card>
  );
}

/* ---------- 2. modes ---------- */
function modesProg(mode: string, exists: boolean, content: string) {
  const code = `FILE *fp = fopen("notes.txt", "${mode}");\n${OPEN_FAIL()}\nif (fputs("NEW", fp) == EOF)\n    printf("fputs failed\\n");\nelse\n    printf("fputs ok\\n");\nfclose(fp);`;
  if (!exists && mode[0] === 'r') return { code, out: 'fopen: No such file or directory\n', status: 1, after: null as string | null };
  const before = exists ? content : '';
  const after = mode === 'r' ? before : mode[0] === 'w' ? 'NEW' : mode[0] === 'a' ? before + 'NEW' : 'NEW' + before.slice(3);
  return { code, out: mode === 'r' ? 'fputs failed\n' : 'fputs ok\n', status: 0, after };
}
const MODES: [string, string, string, string, string, string][] = [
  ['"r"', 'yes', 'no', 'fails (NULL)', 'kept', 'start'],
  ['"w"', 'no', 'yes', 'created', 'emptied', 'start'],
  ['"a"', 'no', 'yes', 'created', 'kept', 'every write goes to the end'],
  ['"r+"', 'yes', 'yes', 'fails (NULL)', 'kept', 'start'],
  ['"w+"', 'yes', 'yes', 'created', 'emptied', 'start'],
  ['"a+"', 'yes', 'yes', 'created', 'kept', 'reads from start, writes at the end'],
];
function Modes() {
  const [mode, setMode] = useState('r+'), [exists, setExists] = useState(true), [raw, setRaw] = useState('abcdef');
  const content = decode(raw), p = modesProg(mode, exists, content);
  return (
    <Card n={2} title={<>The Mode String (<code>&quot;r&quot;</code>, <code>&quot;w&quot;</code>, <code>&quot;a&quot;</code>, <code>&quot;r+&quot;</code>, <code>&quot;w+&quot;</code>, <code>&quot;a+&quot;</code>)</>} badge="what happens to the old bytes">
      <Controls>
        <Ctrl label="mode:"><select value={mode} onChange={e => setMode(e.target.value)}>{Object.keys(MODE_TEXT).map(m => <option key={m} value={m}>&quot;{m}&quot;</option>)}</select></Ctrl>
        <Ctrl><input type="checkbox" checked={exists} onChange={e => setExists(e.target.checked)} /><b>notes.txt exists</b></Ctrl>
        {exists && <Ctrl label="it contains:"><input type="text" maxLength={16} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="write 3 bytes, then close"><Code src={p.code} /></Panel>
        <Panel title="Terminal & notes.txt" aside="file shown after fclose">
          <Out head="./a.out" ret={`exit status ${p.status}`}>{p.out}</Out>
          <div className="ig-g5-filehead">notes.txt before</div>{exists ? <FileBytes text={content} /> : <span className="mono" style={{ fontSize: 13, color: 'var(--soft)' }}>(does not exist)</span>}
          <div className="ig-g5-filehead">notes.txt after</div>{p.after === null ? <span className="mono" style={{ fontSize: 13, color: 'var(--soft)' }}>(still does not exist)</span> : <FileBytes text={p.after} hot={mode === 'r' ? [0, 0] : mode[0] === 'a' ? [p.after.length - 3, p.after.length] : [0, 3]} />}
        </Panel>
      </Grid2>
      <div style={{ marginTop: 12 }}><Cheat head={['Mode', 'Read', 'Write', 'If missing', 'If it exists', 'Position']} rows={MODES.map(r => r.map((c, j) => j === 0 && c === `"${mode}"` ? <b key={j} style={{ color: 'var(--green-ink)' }}>{c} ← now</b> : c))} /></div>
      <Note warn><code>&quot;w&quot;</code> empties an existing file the moment <code>fopen</code> succeeds, before you write anything. Use <code>&quot;a&quot;</code> to add to the end, <code>&quot;r+&quot;</code> to overwrite in place. Writing to a stream opened <code>&quot;r&quot;</code> fails: <code>fputs</code> returns <code>EOF</code>. Add <code>b</code> (<code>&quot;rb&quot;</code>, <code>&quot;wb&quot;</code>) for binary data; on Linux it changes nothing, on Windows it stops newline translation.</Note>
    </Card>
  );
}

/* ---------- 3. writing ---------- */
function writingProg(name: string, score: number) {
  const line = `${name} scored ${score}\n`;
  const code = `FILE *fp = fopen("out.txt", "w");\n${OPEN_FAIL()}\nint a = fprintf(fp, "%s scored %d\\n", "${lit(name)}", ${score});\nfputs("done", fp);\nint c = fputc('\\n', fp);\nfclose(fp);\nprintf("fprintf returned %d\\n", a);\nprintf("fputc returned %d\\n", c);`;
  return { code, out: `fprintf returned ${line.length}\nfputc returned 10\n`, file: line + 'done\n', first: line.length };
}
function Writing() {
  const [raw, setRaw] = useState('Ada'), [score, setScore] = useState(42);
  const name = raw.replace(/[^\x20-\x7e]/g, ''), p = writingProg(name, score);
  return (
    <Card n={3} title={<>Writing (<code>fprintf</code>, <code>fputs</code>, <code>fputc</code>)</>} badge="the stream comes first, except in fputs/fputc">
      <Controls>
        <Ctrl label="name:"><input type="text" maxLength={14} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        <Ctrl label="score:"><input type="number" value={score} onChange={e => setScore(num(e.target.value) | 0)} /></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="three ways to write"><Code src={p.code} /></Panel>
        <Panel title="Terminal & out.txt" aside="green = written by fprintf">
          <Out head="./a.out" ret="exit status 0">{p.out}</Out>
          <div className="ig-g5-filehead">out.txt ({p.file.length} bytes)</div><FileBytes text={p.file} hot={[0, p.first]} />
        </Panel>
      </Grid2>
      <Note><code>fprintf(fp, ...)</code> is <code>printf</code> aimed at a stream and returns the number of characters written. <code>fputs(s, fp)</code> writes a string with <b>no</b> added newline (unlike <code>puts</code>). <code>fputc(ch, fp)</code> writes one byte and returns it, or <code>EOF</code> on error. Note the argument order: the stream is first in <code>fprintf</code> and last in <code>fputs</code> and <code>fputc</code>.</Note>
    </Card>
  );
}

/* ---------- 4. fgets ---------- */
function linesProg(content: string, size: number) {
  const chunks: string[] = [];
  for (let pos = 0; pos < content.length;) {
    let end = pos;
    while (end < content.length && end - pos < size - 1) { end++; if (content[end - 1] === '\n') break; }
    chunks.push(content.slice(pos, end)); pos = end;
  }
  const code = `char buf[${size}];\nFILE *fp = fopen("in.txt", "r");\n${OPEN_FAIL()}\nwhile (fgets(buf, sizeof buf, fp) != NULL)\n    printf("[%s]\\n", buf);\nfclose(fp);`;
  return { code, out: chunks.map(c => `[${c}]\n`).join(''), chunks };
}
function Lines() {
  const [raw, setRaw] = useState('first line\\nsecond\\nlast'), [size, setSize] = useState(8);
  const content = decode(raw), p = linesProg(content, size);
  return (
    <Card n={4} title={<>Reading Lines (<code>fgets(buf, size, fp)</code>)</>} badge="at most size - 1 bytes + '\0'" tone="pink">
      <Controls>
        <Ctrl label="in.txt:"><input type="text" maxLength={40} value={raw} onChange={e => setRaw(e.target.value)} style={{ width: 220 }} /></Ctrl>
        <Ctrl label="buf size:"><input type="range" min={2} max={24} value={size} onChange={e => setSize(+e.target.value)} /><span className="mono">{size}</span></Ctrl>
      </Controls>
      <div className="ig-g5-filehead">in.txt ({content.length} bytes)</div><FileBytes text={content} eof />
      <Grid2>
        <Panel title="C Code" aside="the loop ends when fgets returns NULL"><Code src={p.code} /></Panel>
        <Panel title="stdout" aside={`${p.chunks.length} call${p.chunks.length === 1 ? '' : 's'} returned buf`}><Out head="./a.out" ret={`${p.chunks.length + 1} fgets calls`}>{p.out}</Out></Panel>
      </Grid2>
      <div style={{ marginTop: 12 }}><Cheat head={['Call', 'buf holds', 'Ends with \\n?']} rows={[...p.chunks.map((c, i) => [String(i + 1), <code key="b">&quot;{[...c].map(vis).join('')}\0&quot;</code>, c.endsWith('\n') ? 'yes: a whole line' : 'no: buffer full or last line']), [String(p.chunks.length + 1), '(unchanged)', 'returns NULL: end of file']]} /></div>
      <Note><code>fgets</code> stops after a newline, after <code>size - 1</code> bytes, or at end of file, and always adds <code>\0</code>. The newline is <b>kept</b> in <code>buf</code>, which is why <code>]</code> lands on the next line. A long line arrives in pieces. Strip the newline with <code>buf[strcspn(buf, &quot;\n&quot;)] = &apos;\0&apos;;</code>.</Note>
    </Card>
  );
}

/* ---------- 5. fgetc ---------- */
function charsProg(content: string) {
  const code = `FILE *fp = fopen("in.txt", "r");\n${OPEN_FAIL()}\nint c;                       // int, so it can hold EOF (-1)\nlong chars = 0, lines = 0;\nwhile ((c = fgetc(fp)) != EOF) {\n    chars++;\n    if (c == '\\n')\n        lines++;\n}\nprintf("chars=%ld lines=%ld\\n", chars, lines);\nprintf("feof=%d ferror=%d\\n", feof(fp) != 0, ferror(fp) != 0);\nfclose(fp);`;
  const lines = [...content].filter(c => c === '\n').length;
  return { code, out: `chars=${content.length} lines=${lines}\nfeof=1 ferror=0\n` };
}
function Chars() {
  const [raw, setRaw] = useState('hi\\nyou\\n');
  const content = decode(raw), p = charsProg(content);
  return (
    <Card n={5} title={<>One Byte at a Time (<code>fgetc</code>, <code>EOF</code>, <code>feof</code>)</>} badge="int c, never char c">
      <Controls><Ctrl label="in.txt:"><input type="text" maxLength={30} value={raw} onChange={e => setRaw(e.target.value)} style={{ width: 200 }} /></Ctrl></Controls>
      <div className="ig-g5-filehead">What fgetc returns, call by call</div><FileBytes text={content} eof hot={[0, content.length]} />
      <Grid2>
        <Panel title="C Code" aside="assign, then compare"><Code src={p.code} /></Panel>
        <Panel title="stdout" aside={`${content.length + 1} fgetc calls`}><Out head="./a.out" ret="exit status 0">{p.out}</Out></Panel>
      </Grid2>
      <Note warn><code>fgetc</code> returns a byte as a value from 0 to 255, or <code>EOF</code> (-1) when there is nothing left. Store it in an <code>int</code>: in a <code>char</code>, a real 0xFF byte would look like <code>EOF</code> and end the loop early. <code>EOF</code> is not a character in the file; it is a signal. <code>feof</code> only becomes true <b>after</b> a read has failed, so test the read result, not <code>while (!feof(fp))</code>.</Note>
    </Card>
  );
}

/* ---------- 6. binary ---------- */
const VALS = [10, 20, 300, -1];
function binaryProg(nw: number, nr: number) {
  const code = `int out[4] = {10, 20, 300, -1};\nint in[6] = {0};\nFILE *fp = fopen("data.bin", "wb");\n${OPEN_FAIL()}\nsize_t w = fwrite(out, sizeof(int), ${nw}, fp);\nfclose(fp);\nfp = fopen("data.bin", "rb");\n${OPEN_FAIL()}\nsize_t r = fread(in, sizeof(int), ${nr}, fp);\nprintf("wrote %zu, read %zu, feof=%d\\n", w, r, feof(fp) != 0);\nfor (int i = 0; i < 6; i++)\n    printf("%d ", in[i]);\nprintf("\\n");\nfclose(fp);`;
  const r = Math.min(nw, nr);
  const ins = Array.from({ length: 6 }, (_, i) => i < r ? VALS[i] : 0);
  return { code, out: `wrote ${nw}, read ${r}, feof=${nr > nw ? 1 : 0}\n${ins.map(v => v + ' ').join('')}\n`, r };
}
const le = (v: number) => [0, 8, 16, 24].map(s => ((v >>> s) & 0xff).toString(16).padStart(2, '0'));
function Binary() {
  const [nw, setNw] = useState(3), [nr, setNr] = useState(4);
  const p = binaryProg(nw, nr);
  return (
    <Card n={6} title={<>Binary I/O (<code>fwrite</code>, <code>fread</code>)</>} badge="returns items, not bytes" tone="green">
      <Controls>
        <Ctrl label="ints written:"><input type="range" min={0} max={4} value={nw} onChange={e => setNw(+e.target.value)} /><span className="mono">{nw}</span></Ctrl>
        <Ctrl label="ints asked to read:"><input type="range" min={0} max={6} value={nr} onChange={e => setNr(+e.target.value)} /><span className="mono">{nr}</span></Ctrl>
      </Controls>
      <div className="ig-g5-filehead">data.bin ({nw * 4} bytes, little-endian)</div>
      <div className="ig-bytes">{VALS.slice(0, nw).map((v, i) => <div key={i} className="ig-g5-int">{le(v).map((b, j) => <div key={j} className={`ig-byte ${i < p.r ? 'hot' : ''}`}><div className="ch">{b}</div><div className="hx">[{i * 4 + j}]</div></div>)}<small>out[{i}] = {v}</small></div>)}
        {!nw && <span className="mono" style={{ color: 'var(--soft)', fontSize: 13 }}>(empty file)</span>}</div>
      <Grid2>
        <Panel title="C Code" aside="same bytes as in memory"><Code src={p.code} /></Panel>
        <Panel title="stdout" aside="in[] after fread"><Out head="./a.out" ret={`fread returned ${p.r}`}>{p.out}</Out></Panel>
      </Grid2>
      <Note><code>fwrite(ptr, size, count, fp)</code> copies the raw bytes from memory, so <code>300</code> is stored as <code>2c 01 00 00</code> on x86-64, not as the text &quot;300&quot;. Both functions return how many whole <b>items</b> they moved. A short <code>fread</code> means end of file or an error; check <code>feof</code> and <code>ferror</code> to tell which. The file is only readable by a machine with the same <code>int</code> size and byte order.</Note>
    </Card>
  );
}

/* ---------- 7. buffering ---------- */
function bufferingProg(tty: boolean, flush: boolean) {
  const stmts: [string, 'out' | 'err' | 'flush' | 'exit', string][] = [
    ['printf("one ");', 'out', 'one '], ...(flush ? [['fflush(stdout);', 'flush', ''] as [string, 'flush', string]] : []),
    ['fprintf(stderr, "two ");', 'err', 'two '], ['printf("three\\n");', 'out', 'three\n'], ['fprintf(stderr, "four\\n");', 'err', 'four\n'],
    ['printf("five ");', 'out', 'five '], ['return 0;', 'exit', ''],
  ];
  let buf = '', shown = '';
  const rows = stmts.map(([s, k, t]) => {
    let now = '';
    if (k === 'err') now = t;
    else if (k === 'out') { buf += t; if (tty && t.includes('\n')) { now = buf; buf = ''; } }
    else { now = buf; buf = ''; }
    shown += now;
    return { s, buf, now };
  });
  const code = stmts.map(([s, k]) => s + (k === 'flush' ? '        // push "one " out now' : k === 'exit' ? '              // exit flushes stdout' : '')).join('\n');
  return { code, out: shown, rows };
}
function Buffering() {
  const [tty, setTty] = useState(true), [flush, setFlush] = useState(false);
  const p = bufferingProg(tty, flush);
  const show = (t: string) => t ? <code>&quot;{[...t].map(c => c === '\n' ? '\\n' : c).join('')}&quot;</code> : <span style={{ color: 'var(--soft)' }}>-</span>;
  return (
    <Card n={7} title={<>Standard Streams &amp; Buffering (<code>stdin</code>, <code>stdout</code>, <code>stderr</code>, <code>fflush</code>)</>} badge="when do the bytes really leave?" tone="pink">
      <Controls>
        <Ctrl label="stdout goes to:"><select value={tty ? 'tty' : 'file'} onChange={e => setTty(e.target.value === 'tty')}><option value="tty">the terminal</option><option value="file">a file (./a.out &gt; log.txt 2&gt;&amp;1)</option></select></Ctrl>
        <Ctrl><input type="checkbox" checked={flush} onChange={e => setFlush(e.target.checked)} /><b>fflush(stdout) after &quot;one &quot;</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="stdout and stderr interleaved"><Code src={p.code} /></Panel>
        <Panel title={tty ? 'Terminal' : 'log.txt'} aside={tty ? 'stdout is line buffered' : 'stdout is fully buffered'}><Out head={tty ? './a.out' : './a.out > log.txt 2>&1'} ret={`${p.out.length} bytes`}>{p.out}</Out></Panel>
      </Grid2>
      <div style={{ marginTop: 12 }}><Cheat head={['Statement', 'stdout buffer after it', 'Appears now']} rows={p.rows.map(r => [<code key="s">{r.s}</code>, show(r.buf), show(r.now)])} /></div>
      <div style={{ marginTop: 12 }}><Cheat head={['Stream', 'fd', 'Default buffering', 'Use it for']} rows={[[<code key="a">stdin</code>, '0', 'line (terminal) or full', 'input: scanf, fgets(buf, n, stdin)'], [<code key="b">stdout</code>, '1', 'line on a terminal, full in a file or pipe', 'normal output: printf, puts'], [<code key="c">stderr</code>, '2', 'unbuffered', <>errors and diagnostics: {<code key="p">perror</code>}, {<code key="f">fprintf(stderr, ...)</code>}</>]]} /></div>
      <Note><code>printf</code> does not write to the screen; it copies into a buffer. On a terminal, <code>stdout</code> is sent at each newline; into a file or pipe, only when the buffer fills (4096 bytes or more), on <code>fflush</code>, or at exit. <code>stderr</code> is never buffered. That is why the order changes when you redirect, and why output is lost if the program crashes. A crash skips the exit flush.</Note>
    </Card>
  );
}

/* ---------- 8. position ---------- */
function positionProg(content: string, off: number, whence: string) {
  const len = content.length, p0 = Math.min(2, len);
  const target = (whence === 'SEEK_SET' ? 0 : whence === 'SEEK_CUR' ? p0 : len) + off;
  const ok = target >= 0, pos = ok ? target : p0;
  const c = pos < len ? content[pos] : null;
  const code = `FILE *fp = fopen("in.txt", "r");\n${OPEN_FAIL()}\nfgetc(fp);\nfgetc(fp);                       // position is now ${p0}\nint s = fseek(fp, ${off}, ${whence});\nlong pos = ftell(fp);\nint c = fgetc(fp);\nprintf("fseek returned %d, ftell = %ld\\n", s, pos);\nif (c == EOF)\n    printf("fgetc: EOF\\n");\nelse\n    printf("fgetc: '%c'\\n", c);\nrewind(fp);\nprintf("after rewind: ftell = %ld\\n", ftell(fp));\nfclose(fp);`;
  return { code, out: `fseek returned ${ok ? 0 : -1}, ftell = ${pos}\n${c === null ? 'fgetc: EOF' : `fgetc: '${c}'`}\nafter rewind: ftell = 0\n`, ok, pos, p0, target };
}
function Position() {
  const [raw, setRaw] = useState('ABCDEFGHIJ'), [off, setOff] = useState(3), [whence, setWhence] = useState('SEEK_SET');
  const content = decode(raw), p = positionProg(content, off, whence);
  return (
    <Card n={8} title={<>File Position (<code>fseek</code>, <code>ftell</code>, <code>rewind</code>)</>} badge="SEEK_SET · SEEK_CUR · SEEK_END">
      <Controls>
        <Ctrl label="in.txt:"><input type="text" maxLength={16} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        <Ctrl label="offset:"><input type="range" min={-12} max={12} value={off} onChange={e => setOff(+e.target.value)} /><span className="mono">{off}</span></Ctrl>
        <Ctrl label="whence:"><select value={whence} onChange={e => setWhence(e.target.value)}><option>SEEK_SET</option><option>SEEK_CUR</option><option>SEEK_END</option></select></Ctrl>
      </Controls>
      <div className="ig-g5-filehead">in.txt: the outlined box is the position after fseek (fgetc reads it)</div>
      <FileBytes text={content} eof cur={p.pos} hot={[p.p0, p.p0]} />
      <Grid2>
        <Panel title="C Code" aside={`${whence} counts from ${whence === 'SEEK_SET' ? 'byte 0' : whence === 'SEEK_CUR' ? `the current position (${p.p0})` : `the end (${content.length})`}`}><Code src={p.code} /></Panel>
        <Panel title="stdout" aside={`target = ${p.target}`}><Out head="./a.out" ret={p.ok ? 'fseek ok' : 'fseek failed'}>{p.out}</Out></Panel>
      </Grid2>
      {p.ok ? <Note>The position is a byte offset from the start of the file. <code>fseek</code> moves it and returns 0, <code>ftell</code> reports it as a <code>long</code>, and <code>rewind(fp)</code> goes back to 0 and clears the error flag. Seeking past the end is allowed: the next read just returns <code>EOF</code>. Always <code>fseek</code> (or <code>fflush</code>) when you switch between reading and writing on a <code>&quot;+&quot;</code> stream.</Note>
        : <Note warn>A target before byte 0 is an error: <code>fseek</code> returns -1, sets <code>errno</code> to <code>EINVAL</code>, and the position does not move.</Note>}
    </Card>
  );
}

/* ---------- 9. errors ---------- */
const SCEN: Record<string, { label: string; setup: string; code: string; out: string; status: number }> = {
  missing: { label: 'file does not exist', setup: 'missing.txt does not exist',
    code: `FILE *fp = fopen("missing.txt", "r");\nif (fp == NULL) {\n    int err = errno;             // save it before other calls\n    perror("missing.txt");\n    printf("errno = %d (%s)\\n", err, strerror(err));\n    return 1;\n}\nfclose(fp);`,
    out: 'missing.txt: No such file or directory\nerrno = 2 (No such file or directory)\n', status: 1 },
  perm: { label: 'no permission', setup: 'secret.txt exists with mode 000 (chmod 000 secret.txt), run as a normal user',
    code: `FILE *fp = fopen("secret.txt", "r");\nif (fp == NULL) {\n    int err = errno;             // save it before other calls\n    perror("secret.txt");\n    printf("errno = %d (%s)\\n", err, strerror(err));\n    return 1;\n}\nfclose(fp);`,
    out: 'secret.txt: Permission denied\nerrno = 13 (Permission denied)\n', status: 1 },
  isdir: { label: 'path is a directory', setup: '/tmp is a directory',
    code: `FILE *fp = fopen("/tmp", "w");\nif (fp == NULL) {\n    int err = errno;             // save it before other calls\n    perror("/tmp");\n    printf("errno = %d (%s)\\n", err, strerror(err));\n    return 1;\n}\nfclose(fp);`,
    out: '/tmp: Is a directory\nerrno = 21 (Is a directory)\n', status: 1 },
  readonly: { label: 'write to an "r" stream', setup: 'notes.txt exists and holds "hello\\n"',
    code: `FILE *fp = fopen("notes.txt", "r");\n${OPEN_FAIL('notes.txt')}\nif (fputs("x", fp) == EOF)\n    perror("fputs");\nprintf("ferror=%d feof=%d\\n", ferror(fp) != 0, feof(fp) != 0);\nfclose(fp);`,
    out: 'fputs: Bad file descriptor\nferror=1 feof=0\n', status: 0 },
  eof: { label: 'read to the end', setup: 'notes.txt exists and holds "hello\\n"',
    code: `FILE *fp = fopen("notes.txt", "r");\n${OPEN_FAIL('notes.txt')}\nwhile (fgetc(fp) != EOF)\n    ;\nif (ferror(fp))\n    perror("read");\nprintf("ferror=%d feof=%d\\n", ferror(fp) != 0, feof(fp) != 0);\nfclose(fp);`,
    out: 'ferror=0 feof=1\n', status: 0 },
};
function Errors() {
  const [k, setK] = useState('missing');
  const s = SCEN[k];
  return (
    <Card n={9} title={<>Error Checking (<code>NULL</code>, <code>errno</code>, <code>perror</code>, <code>ferror</code>, <code>feof</code>)</>} badge="#include <errno.h> <string.h>">
      <Controls>
        <Ctrl label="scenario:"><select value={k} onChange={e => setK(e.target.value)}>{Object.entries(SCEN).map(([key, v]) => <option key={key} value={key}>{v.label}</option>)}</select></Ctrl>
        <Ctrl label="setup:"><span className="mono">{s.setup}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="check every call that can fail"><Code src={s.code} /></Panel>
        <Panel title="Terminal" aside="stdout + stderr"><Out head="./a.out" ret={`exit status ${s.status}`}>{s.out}</Out></Panel>
      </Grid2>
      <Note>A failing call returns a marker (<code>NULL</code>, <code>EOF</code>, a short count) and sets <code>errno</code>. <code>perror(&quot;text&quot;)</code> prints <code>text: reason</code> on <code>stderr</code>; <code>strerror(errno)</code> gives the reason as a string. Read <code>errno</code> right away: any later library call may change it. After a loop ends, <code>ferror</code> says a read failed and <code>feof</code> says the data ran out. Running as root skips the permission check.</Note>
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('fopen(path, mode)'), c('FILE *'), c('NULL'), <>{c('"w"')} empties the file at once.</>],
    [c('fclose(fp)'), c('int'), c('EOF'), 'Flushes the buffer; close every file you open.'],
    [c('fprintf(fp, fmt, ...)'), 'chars written', 'negative', <>Stream first; {c('fprintf(stderr, ...)')} for errors.</>],
    [c('fputs(s, fp)'), 'non-negative', c('EOF'), <>No newline added (unlike {c('puts')}).</>],
    [c('fputc(ch, fp)'), 'the byte', c('EOF'), ''],
    [c('fgets(buf, n, fp)'), c('buf'), c('NULL'), <>Keeps the {c('\\n')}; reads at most n - 1 bytes.</>],
    [c('fgetc(fp)'), '0..255', c('EOF'), <>Store in {c('int')}, not {c('char')}.</>],
    [c('fread(p, size, n, fp)'), 'items read', 'short count', <>Then check {c('feof')} / {c('ferror')}.</>],
    [c('fwrite(p, size, n, fp)'), 'items written', 'short count', 'Raw bytes: same int size and byte order needed.'],
    [c('fflush(fp)'), c('int'), c('EOF'), 'Pushes buffered output to the OS now.'],
    [c('fseek(fp, off, whence)'), '0', '-1', <>{c('SEEK_SET')}, {c('SEEK_CUR')}, {c('SEEK_END')}.</>],
    [c('ftell(fp)'), c('long'), '-1', <>{c('rewind(fp)')} goes back to 0.</>],
    [<>{c('feof(fp)')} / {c('ferror(fp)')}</>, 'non-zero if set', '-', <>True only after a read failed; do not loop on {c('!feof')}.</>],
    [c('perror(s)'), c('void'), '-', <>Prints {c('s: reason')} from {c('errno')} to stderr.</>],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="stdio.h file functions" tone="green">
      <Cheat head={['Function', 'Returns on success', 'On failure', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
