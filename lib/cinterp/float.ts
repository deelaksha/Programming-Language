// IEEE 754 helpers for the simulator: exact decimal expansion of a double, printf's %f %e %g with
// round-half-even on the exact binary value (as glibc does), the shortest text that reads back as the same
// float or double, and bit patterns.

/** x = m × 2^e exactly (x finite, x ≥ 0) */
function decompose(x: number): { m: bigint; e: number } {
  const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, x);
  const bits = dv.getBigUint64(0);
  const exp = Number((bits >> 52n) & 0x7ffn); const frac = bits & ((1n << 52n) - 1n);
  return exp === 0 ? { m: frac, e: -1074 } : { m: frac | (1n << 52n), e: exp - 1075 };
}

/** round(|x| × 10^p) to an integer, ties to even, computed exactly */
function scaled(x: number, p: number): bigint {
  const { m, e } = decompose(Math.abs(x));
  let num = m, den = 1n;
  if (e >= 0) num <<= BigInt(e); else den <<= BigInt(-e);
  if (p >= 0) num *= 10n ** BigInt(p); else den *= 10n ** BigInt(-p);
  const q = num / den, r2 = 2n * (num % den);
  return r2 > den || (r2 === den && (q & 1n) === 1n) ? q + 1n : q;
}

const special = (x: number, upper: boolean) => {
  const s = Number.isNaN(x) ? 'nan' : (x < 0 ? '-inf' : 'inf');
  return upper ? s.toUpperCase() : s;
};
const neg = (x: number) => x < 0 || Object.is(x, -0);

export function fmtF(x: number, prec: number, upper = false): string {
  if (!Number.isFinite(x)) return special(x, upper);
  const d = scaled(x, prec).toString().padStart(prec + 1, '0');
  return (neg(x) ? '-' : '') + (prec ? `${d.slice(0, -prec)}.${d.slice(-prec)}` : d);
}

/** digits and decimal exponent of x rounded to prec+1 significant digits */
function sci(x: number, prec: number): { digits: string; exp: number } {
  if (x === 0) return { digits: '0'.repeat(prec + 1), exp: 0 };
  let X = Math.floor(Math.log10(Math.abs(x)));
  for (let k = 0; k < 4; k++) {
    const q = scaled(x, prec - X);
    const s = q.toString();
    if (s.length > prec + 1) { X++; continue; }
    if (s.length < prec + 1) { X--; continue; }
    return { digits: s, exp: X };
  }
  const s = scaled(x, prec - X).toString();
  return { digits: s.slice(0, prec + 1), exp: X };
}

export function fmtE(x: number, prec: number, upper = false): string {
  if (!Number.isFinite(x)) return special(x, upper);
  const { digits, exp } = sci(x, prec);
  const mant = digits[0] + (prec ? '.' + digits.slice(1) : '');
  const e = `${upper ? 'E' : 'e'}${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`;
  return (neg(x) ? '-' : '') + mant + e;
}

export function fmtG(x: number, prec: number, upper = false, alt = false): string {
  if (!Number.isFinite(x)) return special(x, upper);
  const P = prec === 0 ? 1 : prec;
  const X = x === 0 ? 0 : sci(x, P - 1).exp;
  let s = P > X && X >= -4 ? fmtF(x, P - 1 - X, upper) : fmtE(x, P - 1, upper);
  if (!alt) {
    const m = /^(-?[0-9.]*?)(\.?0*)([eE].*)?$/.exec(s);
    if (m && s.includes('.')) s = m[1].replace(/\.$/, '') + (m[3] ?? '');
  }
  return s;
}

/** the shortest decimal text that reads back as the same value (as gdb and most debuggers print it) */
export function shortest(x: number, size: 4 | 8): string {
  if (!Number.isFinite(x)) return special(x, false);
  let s: string;
  if (size === 8) s = String(x);
  else {
    s = String(x);
    for (let p = 1; p <= 9; p++) { const t = x.toPrecision(p); if (Math.fround(parseFloat(t)) === x) { s = String(parseFloat(t)); break; } }
  }
  if (/e/.test(s)) s = s.replace(/e\+?/, 'e');
  else if (!s.includes('.')) s += '.0';
  return Object.is(x, -0) ? '-0.0' : s;
}

/** every digit of the value actually stored (a double or float holds an exact binary fraction) */
export function exactDecimal(x: number): string {
  if (!Number.isFinite(x)) return special(x, false);
  const { e } = decompose(Math.abs(x));
  const p = Math.max(0, -e);
  let s = fmtF(x, p);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '.0');
  return s;
}

export function floatBits(x: number, size: 4 | 8): bigint {
  const dv = new DataView(new ArrayBuffer(8));
  if (size === 4) { dv.setFloat32(0, x); return BigInt(dv.getUint32(0)); }
  dv.setFloat64(0, x); return dv.getBigUint64(0);
}

export function bitsToFloat(bits: bigint, size: 4 | 8): number {
  const dv = new DataView(new ArrayBuffer(8));
  if (size === 4) { dv.setUint32(0, Number(bits & 0xffffffffn)); return dv.getFloat32(0); }
  dv.setBigUint64(0, BigInt.asUintN(64, bits)); return dv.getFloat64(0);
}
