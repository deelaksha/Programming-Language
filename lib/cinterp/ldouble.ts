// long double on x86-64: the x87 80-bit extended format (1 sign bit, 15 exponent bits, an explicit integer
// bit and 63 fraction bits) stored in 16 bytes, 6 of them padding. Values are carried exactly as XF
// (significand × 2^exponent) and every operation computes the exact result and rounds it once to 64
// significant bits, ties to even: what the x87 unit does in its default precision control.

import { XF, xfRound, xfFromDouble, xfToDouble, formatPrintf, xfFromText } from './format';

const bitLen = (n: bigint) => n === 0n ? 0 : n.toString(2).length;
/** the "default NaN" an x86 FPU produces for an invalid operation (0/0, inf − inf) has its sign bit set: printf shows -nan */
const DEFAULT_NAN: XF = { neg: true, m: 0n, e: 0, sp: 'nan' };
const isZero = (x: XF) => !x.sp && x.m === 0n;

export const ldFromInt = (v: bigint): XF => v === 0n ? { neg: false, m: 0n, e: 0 } : xfRound(v < 0n, v < 0n ? -v : v, 1n, 64);
export const ldFromDouble = (x: number): XF => xfFromDouble(x);     // every double is exactly a long double
export const ldToDouble = (x: XF): number => xfToDouble(x);
/** to float with one rounding (not via double, which could round twice) */
export function ldToFloat(x: XF): number {
  if (x.sp || x.m === 0n) return Math.fround(xfToDouble(x));
  return Math.fround(xfToDouble(xfRound(x.neg, x.m, 1n, 24, x.e)));
}
/** truncation toward zero (the caller checks the range) */
export function ldTrunc(x: XF): bigint {
  const v = x.e >= 0 ? x.m << BigInt(x.e) : x.m >> BigInt(-x.e);
  return x.neg ? -v : v;
}
export const ldIsZero = isZero;
export const ldNeg = (x: XF): XF => ({ ...x, neg: !x.neg });

/** a and b scaled to one exponent, as signed integers */
function align(a: XF, b: XF): { A: bigint; B: bigint; e: number } {
  const e = Math.min(a.e, b.e);
  const A = a.m << BigInt(a.e - e), B = b.m << BigInt(b.e - e);
  return { A: a.neg ? -A : A, B: b.neg ? -B : B, e };
}

export function ldAdd(a: XF, b: XF): XF {
  if (a.sp === 'nan') return a; if (b.sp === 'nan') return b;
  if (a.sp === 'inf' && b.sp === 'inf') return a.neg === b.neg ? a : DEFAULT_NAN;
  if (a.sp) return a; if (b.sp) return b;
  if (isZero(a) && isZero(b)) return { neg: a.neg && b.neg, m: 0n, e: 0 };   // -0 + -0 = -0, otherwise +0
  const { A, B, e } = align(a, b);
  const S = A + B;
  if (S === 0n) return { neg: false, m: 0n, e: 0 };
  return xfRound(S < 0n, S < 0n ? -S : S, 1n, 64, e);
}
export const ldSub = (a: XF, b: XF): XF => ldAdd(a, ldNeg(b));
export function ldMul(a: XF, b: XF): XF {
  const neg = a.neg !== b.neg;
  if (a.sp === 'nan') return a; if (b.sp === 'nan') return b;
  if (a.sp || b.sp) return (isZero(a) || isZero(b)) ? DEFAULT_NAN : { neg, m: 0n, e: 0, sp: 'inf' };
  if (isZero(a) || isZero(b)) return { neg, m: 0n, e: 0 };
  return xfRound(neg, a.m * b.m, 1n, 64, a.e + b.e);
}
export function ldDiv(a: XF, b: XF): XF {
  const neg = a.neg !== b.neg;
  if (a.sp === 'nan') return a; if (b.sp === 'nan') return b;
  if (a.sp && b.sp) return DEFAULT_NAN;
  if (a.sp) return { neg, m: 0n, e: 0, sp: 'inf' };
  if (b.sp) return { neg, m: 0n, e: 0 };
  if (isZero(b)) return isZero(a) ? DEFAULT_NAN : { neg, m: 0n, e: 0, sp: 'inf' };
  if (isZero(a)) return { neg, m: 0n, e: 0 };
  return xfRound(neg, a.m, b.m, 64, a.e - b.e);
}
/** -1, 0, 1, or null when either is NaN (unordered) */
export function ldCmp(a: XF, b: XF): -1 | 0 | 1 | null {
  if (a.sp === 'nan' || b.sp === 'nan') return null;
  const val = (x: XF) => x.sp === 'inf' ? (x.neg ? -2 : 2) : 0;
  if (a.sp || b.sp) { const d = val(a) - val(b); if (d !== 0 || a.sp) return d < 0 ? -1 : d > 0 ? 1 : 0; }
  if (isZero(a) && isZero(b)) return 0;
  const { A, B } = align(a, b);
  return A < B ? -1 : A > B ? 1 : 0;
}

/* ---------------- the x87 bit layout ---------------- */

/** the 80 meaningful bits (bytes 10–15 of the 16-byte object are padding) */
export function ldToX87(x: XF): bigint {
  const sign = x.neg ? 1n << 79n : 0n;
  if (x.sp === 'nan') return sign | (0x7fffn << 64n) | 0xc000000000000000n;
  if (x.sp === 'inf') return sign | (0x7fffn << 64n) | 0x8000000000000000n;
  if (x.m === 0n) return sign;
  // normalise: integer bit at position 63, value = m × 2^e = 1.f × 2^(e + 63)
  const sh = 64 - bitLen(x.m);
  let m = x.m << BigInt(sh), e = x.e - sh;
  let biased = e + 63 + 16383;
  if (biased <= 0) { m >>= BigInt(1 - biased); biased = 0; }      // denormal: exponent field 0, no integer bit
  return sign | (BigInt(biased) << 64n) | m;
}
export function ldFromX87(bits: bigint): XF {
  const neg = ((bits >> 79n) & 1n) === 1n;
  const exp = Number((bits >> 64n) & 0x7fffn), m = bits & ((1n << 64n) - 1n);
  if (exp === 0x7fff) return { neg, m: 0n, e: 0, sp: (m << 1n) & ((1n << 64n) - 1n) ? 'nan' : 'inf' };
  if (exp === 0) return { neg, m, e: -16445 };
  return { neg, m, e: exp - 16383 - 63 };
}

/** the shortest %Lg text that reads back as the same long double (what gdb prints), with ".0" on integers */
export function ldShortest(x: XF): string {
  if (x.sp) return (x.neg ? '-' : '') + x.sp;
  const arg = [{ src: 'x', type: 'long double', k: 'ldbl' as const, x }];
  for (let p = 1; p <= 21; p++) {
    const s = formatPrintf(`%.${p}Lg`, arg).out;
    const back = xfFromText(s, 64);
    if (back && ldCmp(back, x) === 0) return /[.en]/.test(s) ? s : s + '.0';
  }
  return formatPrintf('%.21Lg', arg).out;
}
