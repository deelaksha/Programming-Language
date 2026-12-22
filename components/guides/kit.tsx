'use client';
/* Building blocks for the interactive guides: stacked numbered cards, a controls bar,
   code and output panels, character cells and notes. Styles live in app/guides.css. */
import type { ReactNode } from 'react';

export function Guide({ nav, children }: { nav: string[]; children: ReactNode }) {
  return (
    <div className="ig">
      <nav className="ig-nav" aria-label="Jump to section">
        {nav.map((t, i) => <a key={t} href={`#ig${i + 1}`}>{i + 1}. {t}</a>)}
      </nav>
      <div className="ig-stack">{children}</div>
    </div>
  );
}

export function Card({ n, title, badge, tone = 'blue', children }: { n: number; title: ReactNode; badge?: ReactNode; tone?: 'blue' | 'green' | 'pink'; children: ReactNode }) {
  return (
    <section className="ig-card" id={`ig${n}`}>
      <div className="ig-head">
        <div className="ig-title"><span className="ig-num">{n}</span><h2>{title}</h2></div>
        {badge && <span className={`ig-badge ${tone}`}>{badge}</span>}
      </div>
      {children}
    </section>
  );
}

export const Controls = ({ children }: { children: ReactNode }) => <div className="ig-controls">{children}</div>;
export const Ctrl = ({ label, children }: { label?: ReactNode; children: ReactNode }) => <label className="ig-ctrl">{label && <b>{label}</b>}{children}</label>;
export const Grid2 = ({ children }: { children: ReactNode }) => <div className="ig-grid2">{children}</div>;
export const Panel = ({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) => (
  <div className="ig-panel"><div className="ig-ptitle"><span>{title}</span>{aside && <span className="mono">{aside}</span>}</div>{children}</div>
);
export const Note = ({ warn, children }: { warn?: boolean; children: ReactNode }) => <p className={`ig-note ${warn ? 'warn' : ''}`}>{children}</p>;

/** The program's output, as a canvas: a head line (stream and return value) and the text. */
export function Out({ head = 'stdout', ret, children }: { head?: ReactNode; ret?: ReactNode; children: ReactNode }) {
  return (
    <div className="ig-out">
      <div className="ig-out-head"><span>{head}</span>{ret != null && <span className="ret">{ret}</span>}</div>
      <pre>{children}</pre>
    </div>
  );
}

const KW = new Set(['if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return', 'goto', 'sizeof', 'struct', 'union', 'enum', 'typedef', 'static', 'extern', 'const', 'volatile', 'register', 'auto', 'restrict', 'inline', 'void', 'NULL']);
const TY = new Set(['int', 'char', 'short', 'long', 'float', 'double', 'unsigned', 'signed', 'size_t', 'ssize_t', 'bool', 'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t', 'int8_t', 'int16_t', 'int32_t', 'int64_t', 'FILE', 'ptrdiff_t', 'uintptr_t']);
/** C source with keyword, type, function, string and comment colours. */
export function Code({ src }: { src: string }) {
  const parts = src.split(/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#\w+|\b[A-Za-z_]\w*\b(?=\s*\()|\b[A-Za-z_]\w*\b)/g);
  return (
    <pre className="ig-code">{parts.map((p, i) => {
      if (!p) return null;
      if (p.startsWith('//') || p.startsWith('/*')) return <span key={i} className="h-cm">{p}</span>;
      if (p[0] === '"' || p[0] === "'") return <span key={i} className="h-st">{p}</span>;
      if (p[0] === '#') return <span key={i} className="h-kw">{p}</span>;
      if (TY.has(p)) return <span key={i} className="h-ty">{p}</span>;
      if (KW.has(p)) return <span key={i} className="h-kw">{p}</span>;
      if (/^[A-Za-z_]\w*$/.test(p) && /^\s*\(/.test(parts.slice(i + 1).join(''))) return <span key={i} className="h-fn">{p}</span>;
      return p;
    })}</pre>
  );
}

export type CellKind = 'space' | 'zero' | 'sign' | 'null' | 'data' | 'plain';
/** One character per cell; spaces show as a dot. */
export function Cells({ text, kind }: { text: string; kind?: (ch: string, i: number) => CellKind }) {
  return (
    <div className="ig-cells">{[...text].map((ch, i) => {
      const k = kind ? kind(ch, i) : ch === ' ' ? 'space' : 'data';
      return <span key={i} className={`ig-cell ${k}`}>{ch === ' ' ? '·' : ch}</span>;
    })}</div>
  );
}

/** A table of rows; cells may hold markup. */
export function Cheat({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="ig-table"><table>
      <thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export const num = (v: string, d = 0) => { const n = parseInt(v, 10); return Number.isNaN(n) ? d : n; };
export const hex32 = (n: number) => '0x' + (n >>> 0).toString(16).padStart(8, '0');
export const bin32 = (n: number) => (n >>> 0).toString(2).padStart(32, '0').replace(/(.{8})(?!$)/g, '$1 ');

/** C's %.Nf: the exact decimal value of the double, rounded half to even (glibc). */
export function cF(x: number, p: number): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'nan' : x < 0 ? '-inf' : 'inf';
  const neg = x < 0 || Object.is(x, -0);
  const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, Math.abs(x));
  const hi = dv.getUint32(0), lo = dv.getUint32(4), be = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let e = -1074;
  if (be) { m |= 1n << 52n; e = be - 1075; }
  const t = m * 10n ** BigInt(p);
  let q: bigint;
  if (e >= 0) q = t << BigInt(e);
  else { const d = 1n << BigInt(-e); q = t / d; const r2 = (t % d) * 2n; if (r2 > d || (r2 === d && (q & 1n) === 1n)) q += 1n; }
  const s = q.toString().padStart(p + 1, '0');
  return (neg ? '-' : '') + (p ? s.slice(0, -p) + '.' + s.slice(-p) : s);
}

/** C's %.Ne: exact value rounded half to even to p+1 significant digits; exponent has a sign and at least two digits. */
export function cE(x: number, p: number): string {
  if (!Number.isFinite(x)) return cF(x, 0);
  const sign = x < 0 || Object.is(x, -0) ? '-' : '';
  let keep: string, X: number;
  if (x === 0) { keep = '0'.repeat(p + 1); X = 0; }
  else {
    const [ip, fp] = cF(Math.abs(x), 1074).split('.');
    const lead = ip !== '0' ? 0 : fp.length - fp.replace(/^0+/, '').length;
    X = ip !== '0' ? ip.length - 1 : -lead - 1;
    const digits = (ip !== '0' ? ip + fp : fp.slice(lead));
    keep = digits.slice(0, p + 1).padEnd(p + 1, '0');
    const rest = digits.slice(p + 1);
    if (rest[0] > '5' || (rest[0] === '5' && (/[1-9]/.test(rest.slice(1)) || Number(keep[keep.length - 1]) % 2 === 1))) {
      keep = (BigInt(keep) + 1n).toString();
      if (keep.length > p + 1) { keep = keep.slice(0, p + 1); X++; }
    }
  }
  return sign + keep[0] + (p ? '.' + keep.slice(1) : '') + 'e' + (X < 0 ? '-' : '+') + String(Math.abs(X)).padStart(2, '0');
}

/** C's %.Ng: %e style when the exponent is below -4 or at least the precision, else %f; trailing zeros dropped. */
export function cG(x: number, p: number): string {
  if (!Number.isFinite(x)) return cF(x, 0);
  const P = p === 0 ? 1 : p;
  const X = Number(cE(x, P - 1).split('e')[1]);
  const trim = (t: string) => t.includes('.') ? t.replace(/\.?0+$/, '') : t;
  if (X < -4 || X >= P) { const [m, e] = cE(x, P - 1).split('e'); return trim(m) + 'e' + e; }
  return trim(cF(x, P - 1 - X));
}
