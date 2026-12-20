// Pointer arithmetic for the module 5 lab: what p + k means for an array of T, byte by byte.
// Sizes are the x86-64 Linux (LP64) sizes gcc uses. The base address is an example value.

export type Tone = 'ok' | 'warn' | 'err';
export interface ElemType { name: string; size: number }
export const ELEM_TYPES: ElemType[] = [
  { name: 'char', size: 1 },
  { name: 'short', size: 2 },
  { name: 'int', size: 4 },
  { name: 'long', size: 8 },
  { name: 'double', size: 8 },
  { name: 'int *', size: 8 },
  { name: 'struct rgb { char r, g, b; }', size: 3 },
  { name: 'struct pt { int x, y, z; }', size: 12 },
];
export const EXAMPLE_BASE = 0x7ffe3a10;   // example address of a[0], 16-byte aligned
export const MAX_BYTES = 64;              // the drawing shows at most this many bytes of the array

export interface PtrStep {
  note: string;
  tone?: Tone;
  code: string;          // the C expression this step evaluates
  elems: number[];       // element indices highlighted
  bytes: [number, number] | null;   // byte range [from, to) highlighted, relative to a[0]
  marks: { name: string; byte: number }[];   // named pointers, by byte offset from a[0]
}
export interface PtrResult { n: number; k: number; size: number; addr: number; where: 'inside' | 'one-past' | 'outside'; steps: PtrStep[] }

export const hex = (v: number) => '0x' + v.toString(16);

/** Largest array length that fits in the drawing for an element size. */
export const maxLen = (size: number) => Math.max(1, Math.floor(MAX_BYTES / size));

export function ptrArith(t: ElemType, nIn: number, kIn: number, base = EXAMPLE_BASE): PtrResult {
  const size = t.size;
  const n = Math.max(1, Math.min(maxLen(size), Math.trunc(nIn) || 1));
  const k = Math.max(-n, Math.min(2 * n, Math.trunc(kIn) || 0));
  const off = k * size;
  const addr = base + off;
  const where: PtrResult['where'] = k >= 0 && k < n ? 'inside' : k === n ? 'one-past' : 'outside';
  const T = t.name;
  const steps: PtrStep[] = [];
  steps.push({
    code: `${T} a[${n}]; ${T} *p = a;`,
    note: `The array a holds ${n} elements of ${size} byte${size > 1 ? 's' : ''} each: ${n * size} bytes in a row, from ${hex(base)} (example address) to ${hex(base + n * size - 1)}. ` +
      `"p = a" makes p hold the address of a[0]. The type of p (${T} *) tells the compiler that each element is ${size} byte${size > 1 ? 's' : ''} wide.`,
    elems: [0], bytes: [0, size], marks: [{ name: 'p', byte: 0 }],
  });
  steps.push({
    code: `p + ${k}`,
    note: `Pointer arithmetic counts in ELEMENTS, not bytes. The compiler multiplies the integer by sizeof(${T}): ${k} × ${size} = ${off} bytes. ` +
      `(At the machine level this is one lea or add instruction with the scaled offset.)`,
    elems: [], bytes: null, marks: [{ name: 'p', byte: 0 }],
  });
  if (where === 'outside') {
    steps.push({
      code: `p + ${k}  →  ${hex(base)} + ${off} = ${hex(addr)}`,
      tone: 'err',
      note: `The result would be ${hex(addr)}, but that is ${k < 0 ? 'before the start' : 'beyond one-past-the-end'} of a. In C17 (6.5.6) merely COMPUTING a pointer outside [a, a + ${n}] is undefined behaviour. ` +
        `gcc at -O0 typically just does the addition, and a dereference then reads or overwrites whatever object happens to live there, or crashes if the page is not mapped. Nothing checks it for you; AddressSanitizer can.`,
      elems: [], bytes: null, marks: [{ name: 'p', byte: 0 }, { name: `p+${k}`, byte: off }],
    });
    return { n, k, size, addr, where, steps };
  }
  steps.push({
    code: `p + ${k}  →  ${hex(base)} + ${off} = ${hex(addr)}`,
    tone: where === 'one-past' ? 'warn' : undefined,
    note: where === 'one-past'
      ? `p + ${k} = ${hex(addr)} is the ONE-PAST-THE-END pointer. C allows you to compute it and compare with it (loops use it as the stop marker), but not to dereference it: there is no element ${k}.`
      : `p + ${k} = ${hex(addr)}: exactly the first byte of a[${k}]. Every element starts at base + index × size.`,
    elems: where === 'inside' ? [k] : [], bytes: where === 'inside' ? [off, off + size] : null, marks: [{ name: 'p', byte: 0 }, { name: `p+${k}`, byte: off }],
  });
  if (where === 'inside') {
    steps.push({
      code: `*(p + ${k})  ==  a[${k}]  ==  p[${k}]`,
      tone: 'ok',
      note: `Dereferencing reads sizeof(${T}) = ${size} byte${size > 1 ? 's' : ''} starting at ${hex(addr)}. a[${k}] is DEFINED by the standard as *(a + ${k}), so all three expressions are the same access.`,
      elems: [k], bytes: [off, off + size], marks: [{ name: 'p', byte: 0 }, { name: `p+${k}`, byte: off }],
    });
  }
  if (size > 1) {
    const cb = k;   // (char *)p + k moves k BYTES
    const inside = cb >= 0 && cb < n * size;
    steps.push({
      code: `(char *)p + ${k}`,
      note: `Compare: after a cast to char * the same + ${k} moves only ${k} byte${k === 1 ? '' : 's'} (sizeof(char) is 1), landing at ${hex(base + cb)}` +
        (inside ? `, which is byte ${cb % size} INSIDE a[${Math.floor(cb / size)}]. The scale factor comes from the pointer's type, not from the memory.` : '.'),
      elems: inside ? [Math.floor(cb / size)] : [], bytes: inside ? [cb, cb + 1] : null, marks: [{ name: 'p', byte: 0 }, { name: `(char*)p+${k}`, byte: cb }],
    });
  }
  steps.push({
    code: `(p + ${k}) - p  ==  ${k}`,
    tone: 'ok',
    note: `Subtracting two pointers into the same array gives the distance in elements, type ptrdiff_t: the byte difference ${off} divided by ${size} is ${k}. ` +
      `Subtracting pointers into DIFFERENT objects is undefined behaviour.`,
    elems: where === 'inside' ? [k] : [], bytes: null, marks: [{ name: 'p', byte: 0 }, { name: `p+${k}`, byte: off }],
  });
  return { n, k, size, addr, where, steps };
}
