// Names the operation a C source line performs, from its text alone (no execution data),
// for the workspace inspector: `n = n + 5;` → "Addition by 5". Returns null when unsure.

const OPS: Record<string, string> = {
  '+': 'Addition by', '-': 'Subtraction by', '*': 'Multiplication by', '/': 'Division by', '%': 'Remainder of division by',
  '<<': 'Left shift by', '>>': 'Right shift by', '&': 'Bitwise AND with', '|': 'Bitwise OR with', '^': 'Bitwise XOR with',
};
const LV = String.raw`[A-Za-z_][\w.\[\]>-]*|\*+[A-Za-z_]\w*`;   // x, a[i], p->n, s.f, *p
const TYPE = String.raw`(?:(?:const|static|volatile|register|extern|unsigned|signed|long|short)\s+)*(?:int|char|float|double|long|short|unsigned|signed|void|bool|_Bool|size_t|ssize_t|ptrdiff_t|u?int(?:8|16|32|64)_t|uintptr_t|struct\s+\w+|union\s+\w+|enum\s+\w+)\b`;

export function describeOp(line: string): string | null {
  const s = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '').trim();
  if (!s) return null;
  let m: RegExpExecArray | null;
  if (/^(for|while)\s*\(/.test(s)) return 'Loop: evaluate the loop condition';
  if (/^do\b/.test(s)) return 'Loop: enter the do-while body';
  if (/^(}\s*)?else\s+if\s*\(|^if\s*\(/.test(s)) return 'Condition check';
  if (/^switch\s*\(/.test(s)) return 'Switch: jump to the matching case';
  if (/^(case\b.*|default\s*):/.test(s)) return 'Case label';
  if (/^break\s*;/.test(s)) return 'Break out of the loop or switch';
  if (/^continue\s*;/.test(s)) return 'Continue with the next loop iteration';
  if ((m = /^return\s*(.*?);$/.exec(s))) return m[1] ? `Return ${m[1]} to the caller` : 'Return to the caller';
  if (/^}/.test(s)) return 'End of block';
  // x = x OP y;
  if ((m = new RegExp(String.raw`^(${LV})\s*=\s*(${LV})\s*(<<|>>|[-+*/%&|^])\s*(.+);$`).exec(s)) && m[1] === m[2]) return `${OPS[m[3]]} ${m[4].trim()}`;
  // x OP= y;
  if ((m = new RegExp(String.raw`^(${LV})\s*(<<|>>|[-+*/%&|^])=\s*(.+);$`).exec(s))) return `${OPS[m[2]]} ${m[3].trim()}`;
  if ((m = new RegExp(String.raw`^(?:\+\+\s*(${LV})|(${LV})\s*\+\+)\s*;$`).exec(s))) return 'Increment by 1';
  if ((m = new RegExp(String.raw`^(?:--\s*(${LV})|(${LV})\s*--)\s*;$`).exec(s))) return 'Decrement by 1';
  // declarations
  if ((m = new RegExp(String.raw`^${TYPE}[\s*]*([A-Za-z_]\w*)\s*(\[[^\]]*\])?\s*(=\s*(.+?))?\s*(,.*)?;$`).exec(s))) {
    const what = m[2] !== undefined ? `array ${m[1]}` : m[1];
    const init = m[4] ?? '';
    if (/\b(malloc|calloc|realloc)\s*\(/.test(init)) return `Declaration of ${what}, initialized with a heap allocation`;
    return m[3] ? `Declaration of ${what} with an initial value` : `Declaration of ${what} (no initializer)`;
  }
  if (/\b(printf|puts|putchar|fputs|fprintf|fwrite)\s*\(/.test(s)) return 'Output: write to the standard output';
  if (/\b(scanf|getchar|fgets|fread|getline)\s*\(/.test(s)) return 'Input: read from the standard input';
  if (/\bfree\s*\(/.test(s)) return 'Free a heap allocation';
  if (/\b(malloc|calloc|realloc)\s*\(/.test(s)) return 'Heap allocation';
  if ((m = new RegExp(String.raw`^(${LV})\s*=\s*(.+);$`).exec(s))) return `Assignment to ${m[1]}`;
  if ((m = /^([A-Za-z_]\w*)\s*\(.*\)\s*;$/.exec(s))) return `Call to ${m[1]}()`;
  return null;
}
