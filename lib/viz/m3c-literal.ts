// Literal / escape decoder for the module 3 "literals in depth" lab.
// Decodes one C17 literal as gcc does on x86-64 Linux (LP64, UTF-8 execution character set, char signed):
// an integer constant, a character constant, or one or more adjacent string literals.

export interface Piece {
  start: number; end: number;        // range in the source text
  bytes: number[];                   // bytes this piece adds (strings) or the value it contributes (char constants)
  note: string;
  warn?: string;
}
export interface Decoded {
  kind: 'int' | 'char' | 'string';
  error?: string;
  pieces: Piece[];
  type: string;
  size: number;                      // sizeof the literal
  value?: string;                    // decimal value (int and char constants)
  bytes: number[];                   // object representation, lowest address first
  warnings: string[];
}

const SIMPLE: Record<string, [number, string]> = {
  "'": [39, "single quote"], '"': [34, 'double quote'], '?': [63, 'question mark (avoids ??x trigraphs)'], '\\': [92, 'backslash'],
  a: [7, 'alert (bell)'], b: [8, 'backspace'], f: [12, 'form feed'], n: [10, 'newline (line feed)'], r: [13, 'carriage return'],
  t: [9, 'horizontal tab'], v: [11, 'vertical tab'],
};
const hex2 = (b: number) => '0x' + b.toString(16).padStart(2, '0');
const isOct = (c: string) => c >= '0' && c <= '7';
const isHex = (c: string) => /^[0-9a-fA-F]$/.test(c);

/** Decodes the character or escape sequence at s[i] (inside quotes). Returns one or more bytes (UTF-8 for non-ASCII). */
export function decodeUnit(s: string, i: number): Piece & { error?: string } {
  const c = s[i];
  if (c !== '\\') {
    const cp = s.codePointAt(i)!;
    const len = cp > 0xffff ? 2 : 1;
    const bytes = [...new TextEncoder().encode(String.fromCodePoint(cp))];
    return { start: i, end: i + len, bytes, note: bytes.length === 1 ? `'${c}' is an ordinary character: ASCII ${bytes[0]} = ${hex2(bytes[0])}.`
      : `'${String.fromCodePoint(cp)}' is not ASCII: gcc stores it as ${bytes.length} UTF-8 bytes.` };
  }
  const d = s[i + 1];
  if (d === undefined) return { start: i, end: i + 1, bytes: [], note: '', error: 'a backslash at the end: the escape sequence is incomplete' };
  if (SIMPLE[d]) {
    const [v, name] = SIMPLE[d];
    return { start: i, end: i + 2, bytes: [v], note: `\\${d} is the ${name}: one byte, ${v} = ${hex2(v)}.` };
  }
  if (isOct(d)) {
    let j = i + 1, v = 0;
    while (j < s.length && j < i + 4 && isOct(s[j])) v = v * 8 + Number(s[j++]);
    const digits = s.slice(i + 1, j);
    let note = `\\${digits} is an octal escape: ${digits} in base 8 = ${v}.`;
    let warn: string | undefined;
    if (v > 255) { warn = 'octal escape sequence out of range'; note += ` That does not fit in a byte: gcc warns and keeps the low 8 bits, ${hex2(v & 255)}.`; v &= 255; }
    else note += ` One byte, ${hex2(v)}.`;
    if (j - i - 1 === 3 && /[0-9]/.test(s[j] ?? '')) note += ` An octal escape stops after 3 digits, so the next '${s[j]}' is an ordinary character.`;
    else if (/[89]/.test(s[j] ?? '')) note += ` '${s[j]}' is not an octal digit, so the escape ends here.`;
    return { start: i, end: j, bytes: [v], note, warn };
  }
  if (d === 'x') {
    let j = i + 2;
    while (j < s.length && isHex(s[j])) j++;
    const digits = s.slice(i + 2, j);
    if (!digits) return { start: i, end: i + 2, bytes: [], note: '', error: '\\x used with no following hex digits' };
    const big = BigInt('0x' + digits);
    const v = Number(big & 255n);
    if (big > 255n) return { start: i, end: j, bytes: [v], warn: 'hex escape sequence out of range',
      note: `\\x${digits}: a hex escape takes EVERY hex digit that follows, so the value is 0x${digits} = ${big}. That does not fit in a byte: gcc warns and keeps the low 8 bits, ${hex2(v)}.` };
    return { start: i, end: j, bytes: [v], note: `\\x${digits} is a hex escape: 0x${digits} = ${v}. One byte, ${hex2(v)}.` };
  }
  if (d === 'e' || d === 'E') return { start: i, end: i + 2, bytes: [27], warn: `\\${d} is not standard C`,
    note: `\\${d} is not in the C standard. gcc accepts it as an extension meaning ESC (27 = 0x1b); write \\x1b or \\033 to be portable.` };
  if (d === 'u' || d === 'U') return { start: i, end: i + 2, bytes: [], note: '', error: 'universal character names (\\u, \\U) are not covered by this lab' };
  const code = d.charCodeAt(0);
  return { start: i, end: i + 2, bytes: [code], warn: `unknown escape sequence: '\\${d}'`,
    note: `\\${d} is not a defined escape sequence (undefined behaviour in C17). gcc warns and uses '${d}' itself, ${hex2(code)}.` };
}

// ---------------------------------------------------------------- integer constants
const LIM = { int: 2n ** 31n - 1n, uint: 2n ** 32n - 1n, long: 2n ** 63n - 1n, ulong: 2n ** 64n - 1n };
const TYPES: Record<string, [bigint, number]> = {
  'int': [LIM.int, 4], 'unsigned int': [LIM.uint, 4], 'long': [LIM.long, 8], 'unsigned long': [LIM.ulong, 8],
  'long long': [LIM.long, 8], 'unsigned long long': [LIM.ulong, 8],
};

/** The candidate list of C17 6.4.4.1 for a suffix and base; the literal gets the first type that can hold it. */
export function intCandidates(suffix: string, decimal: boolean): string[] {
  const u = /u/i.test(suffix), ll = /ll/i.test(suffix), l = !ll && /l/i.test(suffix);
  if (u) return ll ? ['unsigned long long'] : l ? ['unsigned long', 'unsigned long long'] : ['unsigned int', 'unsigned long', 'unsigned long long'];
  if (ll) return decimal ? ['long long'] : ['long long', 'unsigned long long'];
  if (l) return decimal ? ['long', 'long long'] : ['long', 'unsigned long', 'long long', 'unsigned long long'];
  return decimal ? ['int', 'long', 'long long'] : ['int', 'unsigned int', 'long', 'unsigned long', 'long long', 'unsigned long long'];
}

const leBytes = (v: bigint, n: number) => Array.from({ length: n }, (_, k) => Number((v >> BigInt(8 * k)) & 255n));

function decodeInt(src: string): Decoded {
  const m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|0[0-9]*|[1-9][0-9]*)([uU](?:ll|LL|l|L)?|(?:ll|LL|l|L)[uU]?)?$/.exec(src);
  const fail = (error: string): Decoded => ({ kind: 'int', error, pieces: [], type: '', size: 0, bytes: [], warnings: [] });
  if (!m) return fail('not a valid integer constant (check the digits and the suffix: u, l, ul, ll, ull in any case)');
  const [, body, suffix = ''] = m;
  const pieces: Piece[] = [];
  const warnings: string[] = [];
  let base = 10, digits = body, pre = '';
  if (/^0[xX]/.test(body)) { base = 16; pre = body.slice(0, 2); digits = body.slice(2); }
  else if (/^0[bB]/.test(body)) { base = 2; pre = body.slice(0, 2); digits = body.slice(2); }
  else if (body.length > 1 && body[0] === '0') { base = 8; pre = '0'; digits = body.slice(1); }
  else if (body === '0') base = 8;
  if (base === 8) {
    const bad = digits.split('').find(c => c > '7');
    if (bad) return fail(`invalid digit "${bad}" in octal constant: a leading 0 makes the number octal`);
  }
  if (pre) {
    const what = base === 16 ? 'hexadecimal (base 16)' : base === 2 ? 'binary (base 2)' : 'octal (base 8): a leading 0 is all it takes';
    const p: Piece = { start: 0, end: pre.length, bytes: [], note: `Prefix "${pre}": the constant is ${what}.` };
    if (base === 2) { p.warn = 'binary constants are a C23 feature (gcc accepts them in C17 as an extension)'; warnings.push(p.warn); }
    pieces.push(p);
  } else if (body === '0') {
    pieces.push({ start: 0, end: 1, bytes: [], note: 'A lone 0 is, by the grammar, an octal constant. Its value is zero either way.' });
  }
  let v = 0n;
  if (digits) {
    v = BigInt(base === 10 ? digits : (base === 16 ? '0x' : base === 2 ? '0b' : '0o') + digits);
    const terms = digits.length <= 6 ? ' = ' + digits.split('').map((c, k) => `${parseInt(c, base)}×${base}^${digits.length - 1 - k}`).join(' + ') : '';
    pieces.push({ start: pre.length, end: pre.length + digits.length, bytes: [], note: `Digits "${digits}" in base ${base}${terms} = ${v}.` });
  }
  const cands = intCandidates(suffix, base === 10);
  if (suffix) pieces.push({ start: body.length, end: src.length, bytes: [],
    note: `Suffix "${suffix}": ${/u/i.test(suffix) ? 'u means unsigned' : ''}${/u/i.test(suffix) && /l/i.test(suffix) ? ', ' : ''}${/ll/i.test(suffix) ? 'll means at least long long' : /l/i.test(suffix) ? 'l means at least long' : ''}. Candidate types: ${cands.join(', ')}.` });
  else pieces.push({ start: src.length, end: src.length, bytes: [],
    note: `No suffix, ${base === 10 ? 'decimal' : 'not decimal'}: the candidate types are ${cands.join(', ')}.${base === 10 ? ' A decimal constant without u never becomes unsigned.' : ' Octal, hex and binary constants may become unsigned.'}` });
  let type = cands.find(t => v <= TYPES[t][0]);
  if (!type) {
    if (v > LIM.ulong) return fail('integer constant is too large for its type: it does not fit in 64 bits');
    // a decimal constant without u that only fits an unsigned type: no standard type (C17 6.4.4.1p6)
    type = '__int128';
    const w = 'integer constant is so large that it is unsigned';
    warnings.push(w);
    pieces.push({ start: 0, end: src.length, bytes: [], warn: w,
      note: `${v} does not fit any candidate. C17 gives it no standard type; gcc warns and uses its extended type __int128 (16 bytes).` });
    return { kind: 'int', pieces, type, size: 16, value: v.toString(), bytes: leBytes(v, 16), warnings };
  }
  const size = TYPES[type][1];
  const skipped = cands.slice(0, cands.indexOf(type));
  pieces.push({ start: 0, end: src.length, bytes: leBytes(v, size),
    note: `${skipped.length ? `${v} does not fit in ${skipped.join(' or ')}. ` : ''}The first candidate that can hold ${v} is ${type} (${size} bytes on x86-64 Linux). Stored little-endian: lowest byte first.` });
  return { kind: 'int', pieces, type, size, value: v.toString(), bytes: leBytes(v, size), warnings };
}

// ---------------------------------------------------------------- character constants
function decodeChar(src: string): Decoded {
  const fail = (error: string): Decoded => ({ kind: 'char', error, pieces: [], type: 'int', size: 4, bytes: [], warnings: [] });
  if (src.length < 2 || !src.endsWith("'") || (src.length >= 3 && src[src.length - 2] === '\\' && src[src.length - 3] !== '\\'))
    return fail('missing terminating \' character');
  const pieces: Piece[] = [{ start: 0, end: 1, bytes: [], note: "An opening ' starts a character constant. Its type is int, not char." }];
  const warnings: string[] = [];
  const vals: number[] = [];
  let i = 1;
  while (i < src.length - 1) {
    const u = decodeUnit(src, i);
    if (u.error) return fail(u.error);
    if (u.warn) warnings.push(u.warn);
    pieces.push({ start: u.start, end: u.end, bytes: u.bytes, note: u.note, warn: u.warn });
    vals.push(...u.bytes);
    i = u.end;
  }
  if (!vals.length) return fail('empty character constant');
  let v: number;
  if (vals.length === 1) {
    v = vals[0] > 127 ? vals[0] - 256 : vals[0];
    pieces.push({ start: src.length - 1, end: src.length, bytes: leBytes(BigInt.asUintN(32, BigInt(v)), 4),
      note: vals[0] > 127
        ? `One byte ${hex2(vals[0])}. Its value is that byte read as a char; char is signed on x86-64 (implementation-defined), so the int value is ${v}.`
        : `One byte, so the value is simply ${v}. As an int it occupies 4 bytes: sizeof('x') is 4 in C (it is 1 in C++).` });
  } else {
    const w = vals.length > 4 ? 'character constant too long for its type' : 'multi-character character constant';
    warnings.push(w);
    v = vals.slice(-4).reduce((a, b) => (a * 256 + b) >>> 0, 0) | 0;
    pieces.push({ start: src.length - 1, end: src.length, bytes: leBytes(BigInt.asUintN(32, BigInt(v)), 4), warn: w,
      note: `${vals.length} characters in one constant: the value is implementation-defined. gcc warns and packs the bytes, first one highest: ${v} (0x${(v >>> 0).toString(16)}).${vals.length > 4 ? ' Only the last 4 fit in an int.' : ''}` });
  }
  return { kind: 'char', pieces, type: 'int', size: 4, value: String(v), bytes: leBytes(BigInt.asUintN(32, BigInt(v)), 4), warnings };
}

// ---------------------------------------------------------------- string literals
function decodeString(src: string): Decoded {
  const fail = (error: string): Decoded => ({ kind: 'string', error, pieces: [], type: '', size: 0, bytes: [], warnings: [] });
  const pieces: Piece[] = [];
  const warnings: string[] = [];
  const bytes: number[] = [];
  let i = 0, parts = 0;
  while (i < src.length) {
    if (/\s/.test(src[i])) { i++; continue; }
    if (src[i] !== '"') return fail(src[i] === 'u' || src[i] === 'L' || src[i] === 'U'
      ? 'prefixed literals (u8"", u"", U"", L"") are not covered by this lab' : `expected " but found ${src[i]}: only adjacent string literals may follow`);
    const open = i++;
    pieces.push({ start: open, end: open + 1, bytes: [], note: parts === 0
      ? 'An opening " starts a string literal: an array of char.'
      : `Another literal right after the first: translation phase 6 joins adjacent string literals into one array. No byte is added between them, and the first literal's \\0 is not kept.` });
    while (i < src.length && src[i] !== '"') {
      const u = decodeUnit(src, i);
      if (u.error) return fail(u.error);
      if (u.warn) warnings.push(u.warn);
      pieces.push({ start: u.start, end: u.end, bytes: u.bytes, note: u.note, warn: u.warn });
      bytes.push(...u.bytes);
      i = u.end;
    }
    if (i >= src.length) return fail('missing terminating " character');
    i++; parts++;
  }
  if (!parts) return fail('empty input');
  bytes.push(0);
  pieces.push({ start: src.length, end: src.length, bytes: [0],
    note: `The compiler appends one terminating \\0 byte. The literal has type char[${bytes.length}], so sizeof is ${bytes.length}; strlen stops at the first 0 byte${bytes.indexOf(0) < bytes.length - 1 ? ` (here at index ${bytes.indexOf(0)}, earlier than the end)` : ''}.` });
  return { kind: 'string', pieces, type: `char[${bytes.length}]`, size: bytes.length, bytes, warnings };
}

export function decodeLiteral(text: string): Decoded {
  const src = text.trim();
  if (src.startsWith("'")) return decodeChar(src);
  if (src.startsWith('"') || /^(u8|u|U|L)"/.test(src)) return decodeString(src);
  if (/^[0-9]/.test(src)) return decodeInt(src);
  return { kind: 'int', error: src ? 'start with a digit, a \' or a "' : 'type a literal', pieces: [], type: '', size: 0, bytes: [], warnings: [] };
}
