import React from 'react';

const KW = /^(int|char|short|long|unsigned|signed|void|const|static|volatile|register|auto|extern|if|else|while|do|for|return|break|continue|switch|case|default|sizeof|struct|union|enum|typedef|goto|float|double|uint8_t|uint16_t|uint32_t|uint64_t|int8_t|int16_t|int32_t|int64_t|size_t|bool)$/;

/** Minimal C syntax highlighter for one line. Block comments spanning lines are handled by the caller's state. */
export function highlightLine(line: string, inComment: { v: boolean }): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let i = 0, k = 0;
  const push = (cls: string, s: string) => out.push(cls ? <span key={k++} className={cls}>{s}</span> : <React.Fragment key={k++}>{s}</React.Fragment>);
  if (inComment.v) {
    const end = line.indexOf('*/');
    if (end < 0) { push('tk-cmt', line); return out; }
    push('tk-cmt', line.slice(0, end + 2)); i = end + 2; inComment.v = false;
  }
  if (/^\s*#/.test(line)) { push('tk-pp', line); return out; }
  while (i < line.length) {
    const rest = line.slice(i);
    let m: RegExpMatchArray | null;
    if (rest.startsWith('//')) { push('tk-cmt', rest); break; }
    if (rest.startsWith('/*')) {
      const end = rest.indexOf('*/', 2);
      if (end < 0) { push('tk-cmt', rest); inComment.v = true; break; }
      push('tk-cmt', rest.slice(0, end + 2)); i += end + 2; continue;
    }
    if ((m = rest.match(/^"(\\.|[^"\\])*"?/)) || (m = rest.match(/^'(\\.|[^'\\])*'?/))) { push('tk-str', m[0]); i += m[0].length; continue; }
    if ((m = rest.match(/^(0[xX][0-9a-fA-F]+|0[bB][01]+|\d+)[uUlL]*/))) { push('tk-num', m[0]); i += m[0].length; continue; }
    if ((m = rest.match(/^[A-Za-z_]\w*/))) {
      const w = m[0];
      const isFn = /^\s*\(/.test(line.slice(i + w.length));
      push(KW.test(w) ? 'tk-kw' : isFn ? 'tk-fn' : '', w); i += w.length; continue;
    }
    push('', line[i]); i++;
  }
  return out;
}
