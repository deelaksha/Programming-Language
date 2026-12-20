// Pure helpers behind the Module 1 laboratories. Kept framework-free so they can be unit-tested.

export const mask = (bits: number) => (bits >= 32 ? 0xffffffff : (1 << bits) - 1) >>> 0;

export function toUnsigned(v: number, bits: number): number {
  return bits >= 32 ? v >>> 0 : (v & mask(bits)) >>> 0;
}

export function toSigned(v: number, bits: number): number {
  const u = toUnsigned(v, bits);
  const sign = 2 ** (bits - 1);
  return u >= sign ? u - 2 ** bits : u;
}

export function bitsOf(v: number, bits: number): number[] {
  // index 0 = most significant bit (display order)
  const u = toUnsigned(v, bits);
  return Array.from({ length: bits }, (_, i) => Math.floor(u / 2 ** (bits - 1 - i)) % 2);
}

export function fromBits(b: number[]): number {
  return b.reduce((acc, bit) => acc * 2 + bit, 0);
}

export function toBase(v: number, base: number, width = 0): string {
  return v.toString(base).toUpperCase().padStart(width, '0');
}

export function group(s: string, n = 4, sep = ' '): string {
  const out: string[] = [];
  for (let i = s.length; i > 0; i -= n) out.unshift(s.slice(Math.max(0, i - n), i));
  return out.join(sep);
}

export function parseInBase(text: string, base: number): number | null {
  const t = text.trim().replace(/^0[xob]/i, '').replace(/[\s_]/g, '');
  if (!t) return null;
  const digits = '0123456789ABCDEF'.slice(0, base);
  if (![...t.toUpperCase()].every(c => digits.includes(c))) return null;
  const v = parseInt(t, base);
  return Number.isSafeInteger(v) ? v : null;
}

/** Repeated division trace: decimal → base. Each step: value / base = quotient remainder r */
export function divisionTrace(v: number, base: number) {
  const steps: { value: number; quotient: number; remainder: number }[] = [];
  let n = Math.floor(Math.abs(v));
  if (n === 0) return [{ value: 0, quotient: 0, remainder: 0 }];
  while (n > 0) { steps.push({ value: n, quotient: Math.floor(n / base), remainder: n % base }); n = Math.floor(n / base); }
  return steps;
}

/** Ripple-carry addition trace, LSB first. */
export function addTrace(a: number, b: number, bits: number) {
  const A = bitsOf(a, bits).reverse(), B = bitsOf(b, bits).reverse();
  const steps: { pos: number; a: number; b: number; carryIn: number; sum: number; carryOut: number }[] = [];
  let carry = 0;
  for (let i = 0; i < bits; i++) {
    const s = A[i] + B[i] + carry;
    steps.push({ pos: i, a: A[i], b: B[i], carryIn: carry, sum: s % 2, carryOut: s >> 1 });
    carry = s >> 1;
  }
  const result = toUnsigned(a + b, bits);
  const sa = toSigned(a, bits), sb = toSigned(b, bits), sr = toSigned(result, bits);
  return {
    steps, result,
    carryFlag: carry === 1,                                   // unsigned overflow
    overflowFlag: (sa < 0) === (sb < 0) && (sr < 0) !== (sa < 0), // signed overflow
    zeroFlag: result === 0,
    signFlag: sr < 0,
  };
}

/** Column-by-column subtraction a - b with borrows, LSB first (what a CPU's sub computes, flags included). */
export function subTrace(a: number, b: number, bits: number) {
  const A = bitsOf(a, bits).reverse(), B = bitsOf(b, bits).reverse();
  const steps: { pos: number; a: number; b: number; borrowIn: number; diff: number; borrowOut: number }[] = [];
  let borrow = 0;
  for (let i = 0; i < bits; i++) {
    let d = A[i] - B[i] - borrow;
    const out = d < 0 ? 1 : 0;
    if (d < 0) d += 2;
    steps.push({ pos: i, a: A[i], b: B[i], borrowIn: borrow, diff: d, borrowOut: out });
    borrow = out;
  }
  const result = toUnsigned(a - b, bits);
  const sa = toSigned(a, bits), sb = toSigned(b, bits), sr = toSigned(result, bits);
  return {
    steps, result,
    carryFlag: borrow === 1,                                   // x86 sets CF on an unsigned borrow (a < b)
    overflowFlag: (sa < 0) !== (sb < 0) && (sr < 0) !== (sa < 0),
    zeroFlag: result === 0,
    signFlag: sr < 0,
  };
}

export function twosComplementSteps(v: number, bits: number) {
  const original = toUnsigned(v, bits);
  const inverted = toUnsigned(~original, bits);
  const result = toUnsigned(inverted + 1, bits);
  return { original, inverted, result };
}

export function ranges(bits: number) {
  return {
    unsignedMin: 0, unsignedMax: 2 ** bits - 1,
    signedMin: -(2 ** (bits - 1)), signedMax: 2 ** (bits - 1) - 1,
  };
}

export type Gate = 'AND' | 'OR' | 'XOR' | 'NOT' | 'NAND' | 'NOR' | 'XNOR';
export function gate(g: Gate, a: number, b: number): number {
  switch (g) {
    case 'AND': return a & b;
    case 'OR': return a | b;
    case 'XOR': return a ^ b;
    case 'NOT': return a ? 0 : 1;
    case 'NAND': return (a & b) ? 0 : 1;
    case 'NOR': return (a | b) ? 0 : 1;
    case 'XNOR': return (a ^ b) ? 0 : 1;
  }
}

export function bytesOf(v: number, size: number, endian: 'little' | 'big'): number[] {
  const out: number[] = [];
  let u = toUnsigned(v, size * 8);
  for (let i = 0; i < size; i++) { out.push(u % 256); u = Math.floor(u / 256); }
  return endian === 'little' ? out : out.reverse();
}

/** UTF-8 encode a single code point, returning bytes. */
export function utf8(cp: number): number[] {
  if (cp < 0x80) return [cp];
  if (cp < 0x800) return [0xc0 | (cp >> 6), 0x80 | (cp & 63)];
  if (cp < 0x10000) return [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
  return [0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
}

/** IEEE 754 binary32 decomposition. */
export function float32Parts(x: number) {
  const buf = new DataView(new ArrayBuffer(4));
  buf.setFloat32(0, x);
  const u = buf.getUint32(0);
  const sign = u >>> 31, exponent = (u >>> 23) & 0xff, mantissa = u & 0x7fffff;
  let kind: 'zero' | 'subnormal' | 'normal' | 'infinity' | 'NaN' = 'normal';
  if (exponent === 0) kind = mantissa === 0 ? 'zero' : 'subnormal';
  else if (exponent === 255) kind = mantissa === 0 ? 'infinity' : 'NaN';
  return { bits: u, sign, exponent, mantissa, stored: buf.getFloat32(0), kind };
}
export function float32FromBits(u: number): number {
  const buf = new DataView(new ArrayBuffer(4));
  buf.setUint32(0, u >>> 0);
  return buf.getFloat32(0);
}

export const ETHERTYPES: Record<number, { name: string; desc: string }> = {
  0x0800: { name: 'IPv4', desc: 'Internet Protocol version 4 — payload is an IPv4 header + data' },
  0x0806: { name: 'ARP', desc: 'Address Resolution Protocol — maps IPv4 addresses to MAC addresses' },
  0x8100: { name: '802.1Q VLAN tag', desc: 'A 4-byte VLAN tag follows: 3-bit PCP, 1-bit DEI, 12-bit VLAN ID, then the real EtherType' },
  0x86dd: { name: 'IPv6', desc: 'Internet Protocol version 6' },
  0x88cc: { name: 'LLDP', desc: 'Link Layer Discovery Protocol' },
  0x8809: { name: 'Slow Protocols (LACP)', desc: 'Link aggregation control' },
};

export function decodeEtherType(v: number) {
  if (v <= 1500) return { kind: 'length' as const, text: `Value ${v} ≤ 1500: this field is an IEEE 802.3 LENGTH, not an EtherType.` };
  if (v < 0x0600) return { kind: 'invalid' as const, text: `Values 1501–1535 (0x05DD–0x05FF) are undefined.` };
  const e = ETHERTYPES[v];
  return e ? { kind: 'type' as const, text: `${e.name}: ${e.desc}` } : { kind: 'unknown' as const, text: 'An EtherType not in this lab\'s table (see the IEEE registry).' };
}

export function decodeVlanTci(tci: number) {
  return { pcp: (tci >> 13) & 0x7, dei: (tci >> 12) & 0x1, vid: tci & 0xfff };
}
