// Plain-language explanations of the gcc and ld errors beginners meet most. Each rule matches the first
// error line; gcc quotes names with ‘…’ (UTF-8 locale) or '…' (C locale), so both are accepted.
const Q = `[‘'"]`; const E = `[’'"]`;
const name = `${Q}([^’'"]+)${E}`;

const RULES: { re: RegExp; explain: (m: RegExpExecArray) => string }[] = [
  { re: new RegExp(`${name} undeclared`), explain: m => `\`${m[1]}\` is used here but was never declared. Declare it before this line (for example \`int ${m[1]} = 0;\`), or check the spelling: C is case-sensitive.` },
  { re: new RegExp(`implicit declaration of function ${name}`), explain: m => `\`${m[1]}\` is called, but no declaration of it is visible yet. Include the header that declares it (printf → \`#include <stdio.h>\`, malloc → \`#include <stdlib.h>\`, strlen → \`#include <string.h>\`), or declare your own function above the call.` },
  { re: new RegExp(`expected (${Q},${E} or )?${Q};${E}( before|$| at end)`), explain: () => 'A statement is missing its semicolon. gcc notices only at the next token, so the missing `;` is usually at the end of the previous line.' },
  { re: /expected declaration or statement at end of input/, explain: () => 'The file ended while a block was still open: a `{` has no matching `}`. Count the braces of the last function.' },
  { re: new RegExp(`expected ${Q}\\)${E}`), explain: () => 'A parenthesis is not closed, or something between the parentheses is not valid there (a missing comma between arguments, for example).' },
  { re: /lvalue required as left operand of assignment/, explain: () => 'Only something that names memory (a variable, `*p`, `a[i]`) can be on the left of `=`. If you meant to compare, use `==`.' },
  { re: new RegExp(`too (few|many) arguments to function ${name}`), explain: m => `\`${m[2]}\` is called with too ${m[1]} arguments. Compare the call with the function's declaration: the number and order of parameters must match.` },
  { re: new RegExp(`conflicting types for ${name}`), explain: m => `\`${m[1]}\` is declared twice with different types. Often the function is used before its definition (so C assumes it returns \`int\`): declare it above its first use.` },
  { re: new RegExp(`redefinition of ${name}`), explain: m => `\`${m[1]}\` is defined twice in the same scope. Rename one of them, or remove the duplicate.` },
  { re: new RegExp(`${name} is a pointer; did you mean to use ${Q}->${E}`), explain: m => `\`${m[1]}\` is a pointer to a struct, so its members are reached with \`->\`: \`${m[1]}->member\` is \`(*${m[1]}).member\`.` },
  { re: new RegExp(`request for member ${name} in something not a structure or union`), explain: m => `\`.${m[1]}\` is used on something that is not a struct. If it is a pointer to a struct, use \`->${m[1]}\` (which is \`(*p).${m[1]}\`).` },
  { re: /subscripted value is neither array nor pointer/, explain: () => '`[ ]` is used on a plain value. Indexing works only on an array or a pointer.' },
  { re: /invalid operands to binary/, explain: () => 'The two sides of this operator have types it cannot combine (for example adding two pointers, or comparing a struct). Check what type each side has.' },
  { re: /incompatible types when (assigning|initializing|returning)/, explain: () => 'The value has a type C cannot convert to the destination automatically (for example a struct into an int). Check both types.' },
  { re: /missing terminating ["'] character/, explain: () => 'A string or character literal is not closed: add the closing quote on the same line.' },
  { re: /stray ['‘]\\/, explain: () => 'A backslash or unusual character is outside a string. It often comes from copying code with smart quotes or from a broken escape sequence.' },
  { re: new RegExp(`undefined reference to ${Q}?\`?([^’'"\`]+)`), explain: m => `The linker found a call to \`${m[1].trim()}\` but no definition of it. Define the function, check its spelling, or link the library that provides it (\`-lm\` for math functions).` },
  { re: /storage size of .* isn.t known/, explain: () => 'A variable of a struct type is declared before the struct is fully defined. Define the struct (with its members) above this line.' },
  { re: /void value not ignored as it ought to be/, explain: () => 'The result of a `void` function is used as a value. A `void` function returns nothing.' },
];

/** The plain-language explanation for the first error in gcc's output, or null if no rule matches. */
export function explainGcc(output: string): string | null {
  const first = output.split('\n').find(l => /\berror\b|undefined reference/.test(l)) ?? '';
  for (const r of RULES) { const m = r.re.exec(first); if (m) return r.explain(m); }
  return null;
}
