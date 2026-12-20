// Struct layout calculator for module 5: sizeof, offsetof, alignment and padding as gcc computes them for
// x86-64 Linux (System V ABI, LP64). tests/m5-labs.test.ts checks every preset against real gcc output.

export type Tone = 'ok' | 'warn' | 'err';
export interface Prim { size: number; align: number }
export const PRIMS: Record<string, Prim> = {
  char: { size: 1, align: 1 }, 'signed char': { size: 1, align: 1 }, 'unsigned char': { size: 1, align: 1 }, _Bool: { size: 1, align: 1 },
  uint8_t: { size: 1, align: 1 }, int8_t: { size: 1, align: 1 },
  short: { size: 2, align: 2 }, 'unsigned short': { size: 2, align: 2 }, uint16_t: { size: 2, align: 2 }, int16_t: { size: 2, align: 2 },
  int: { size: 4, align: 4 }, unsigned: { size: 4, align: 4 }, 'unsigned int': { size: 4, align: 4 }, float: { size: 4, align: 4 },
  uint32_t: { size: 4, align: 4 }, int32_t: { size: 4, align: 4 },
  long: { size: 8, align: 8 }, 'unsigned long': { size: 8, align: 8 }, 'long long': { size: 8, align: 8 }, double: { size: 8, align: 8 },
  size_t: { size: 8, align: 8 }, uint64_t: { size: 8, align: 8 }, int64_t: { size: 8, align: 8 },
  'long double': { size: 16, align: 16 },
};

export interface Field { type: string; name: string; count: number; size: number; align: number }
export interface Placed extends Field { offset: number; padBefore: number }
export interface Layout { fields: Placed[]; size: number; align: number; tailPad: number; padTotal: number; error?: string }
export interface LayoutStep { note: string; tone?: Tone; upto: number; offset: number }

/** Parses "char a; int b; double c[2]; char *name;" into fields. */
export function parseFields(src: string): { fields: Field[]; error?: string } {
  const fields: Field[] = [];
  const parts = src.split(';').map(x => x.trim()).filter(Boolean);
  for (const p of parts) {
    const m = /^((?:const\s+)?[A-Za-z_][\w ]*?)\s*(\*+)?\s*([A-Za-z_]\w*)\s*(?:\[\s*(\d+)\s*\])?$/.exec(p.replace(/\s+/g, ' '));
    if (!m) return { fields, error: `cannot read "${p}". Write fields like: int id; char name[8]; double *v;` };
    const base = m[1].replace(/^const\s+/, '').trim();
    const count = m[4] ? parseInt(m[4], 10) : 1;
    if (count < 1 || count > 64) return { fields, error: `array length in "${p}" must be 1..64` };
    let pr: Prim | undefined = m[2] ? { size: 8, align: 8 } : PRIMS[base];
    if (!pr) return { fields, error: `unknown type "${base}". Known: ${Object.keys(PRIMS).join(', ')}, and any pointer (T *).` };
    fields.push({ type: base + (m[2] ? ' ' + m[2] : ''), name: m[3], count, size: pr.size * count, align: pr.align });
  }
  if (!fields.length) return { fields, error: 'a struct needs at least one field' };
  if (fields.length > 12) return { fields: fields.slice(0, 12), error: 'at most 12 fields' };
  return { fields };
}

const up = (x: number, a: number) => Math.ceil(x / a) * a;

export function layout(fields: Field[], packed = false): Layout {
  let off = 0, maxA = 1, pad = 0;
  const placed: Placed[] = [];
  for (const f of fields) {
    const a = packed ? 1 : f.align;
    const o = up(off, a);
    placed.push({ ...f, offset: o, padBefore: o - off });
    pad += o - off;
    off = o + f.size;
    maxA = Math.max(maxA, a);
  }
  const size = up(off, maxA);
  return { fields: placed, size, align: maxA, tailPad: size - off, padTotal: pad + size - off };
}

export function layoutSteps(fields: Field[], packed = false): LayoutStep[] {
  const L = layout(fields, packed);
  const steps: LayoutStep[] = [];
  steps.push({ upto: 0, offset: 0, note: `Start at offset 0. The struct itself will be aligned to its strictest member, so offset 0 is always correctly aligned for any member.` });
  L.fields.forEach((f, i) => {
    const before = f.offset - f.padBefore;
    const al = packed ? 1 : f.align;
    steps.push({
      upto: i + 1, offset: f.offset + f.size, tone: f.padBefore ? 'warn' : undefined,
      note: `${f.type} ${f.name}${f.count > 1 ? `[${f.count}]` : ''}: size ${f.size}, alignment ${al}. The next free offset is ${before}` +
        (f.padBefore ? `, not a multiple of ${al}, so the compiler inserts ${f.padBefore} PADDING byte${f.padBefore > 1 ? 's' : ''} and places it at offset ${f.offset}.` : `, already a multiple of ${al}: placed at offset ${f.offset}.`) +
        ` It occupies bytes ${f.offset}..${f.offset + f.size - 1}.`,
    });
  });
  const end = L.size - L.tailPad;
  steps.push({
    upto: L.fields.length, offset: L.size, tone: 'ok',
    note: `The members end at ${end}. sizeof must be a multiple of the struct's alignment (${L.align}) so that every element of an ARRAY of these structs is aligned too` +
      (L.tailPad ? `: ${L.tailPad} byte${L.tailPad > 1 ? 's' : ''} of TAIL padding make sizeof = ${L.size}.` : `: it already is, so sizeof = ${L.size}.`) +
      ` Padding in total: ${L.padTotal} of ${L.size} bytes.`,
  });
  return steps;
}

/** Same fields sorted by decreasing alignment: a common way to remove most padding. */
export function reorderBySize(fields: Field[]): Field[] {
  return fields.map((f, i) => ({ f, i })).sort((a, b) => b.f.align - a.f.align || a.i - b.i).map(x => x.f);
}

export const PRESETS: { name: string; src: string }[] = [
  { name: 'char, int, char', src: 'char a; int b; char c;' },
  { name: 'reordered', src: 'int b; char a; char c;' },
  { name: 'char, double, short', src: 'char flag; double value; short id;' },
  { name: 'port record', src: 'char name[10]; int ifindex; char *alias; short vlan; char up;' },
  { name: 'pointer + byte', src: 'char *next; char tag;' },
  { name: 'long double', src: 'char c; long double x;' },
];
