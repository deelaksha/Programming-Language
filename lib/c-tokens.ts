// Explanations of the tokens of one C source line, resolved from their syntactic context: `*` is a pointer
// declarator, a dereference or a multiplication depending on what surrounds it; `&` is address-of or
// bitwise AND; `=` initializes in a declaration and assigns elsewhere. Explanations never guess: a token
// whose role cannot be determined from the line is described with the possibilities named.

export type TokKind = 'kw' | 'type' | 'ident' | 'num' | 'char' | 'str' | 'op' | 'punct' | 'pp' | 'cmt';
export interface Tok { text: string; kind: TokKind; start: number }

const TYPES = new Set(['int', 'char', 'short', 'long', 'unsigned', 'signed', 'void', 'float', 'double', '_Bool', 'bool',
  'size_t', 'ssize_t', 'ptrdiff_t', 'intptr_t', 'uintptr_t', 'FILE',
  'int8_t', 'int16_t', 'int32_t', 'int64_t', 'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t']);
const QUALS = new Set(['const', 'volatile', 'static', 'extern', 'register', 'auto', 'restrict', 'inline']);
const KWS = new Set(['if', 'else', 'while', 'do', 'for', 'return', 'break', 'continue', 'switch', 'case', 'default', 'sizeof',
  'struct', 'union', 'enum', 'typedef', 'goto', '_Alignas', '_Alignof', '_Atomic', '_Generic', '_Noreturn', '_Static_assert', '_Thread_local', '_Complex', '_Imaginary', ...QUALS]);
const OPS = ['<<=', '>>=', '...', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
  '+', '-', '*', '/', '%', '<', '>', '=', '!', '~', '&', '|', '^', '?', ':', '.'];

/** Tokens of one line (comments and preprocessor lines are single tokens). */
export function tokenize(line: string): Tok[] {
  const out: Tok[] = [];
  if (/^\s*#/.test(line)) return [{ text: line.trim(), kind: 'pp', start: line.indexOf('#') }];
  let i = 0;
  while (i < line.length) {
    const rest = line.slice(i); let m: RegExpMatchArray | null;
    if (/^\s/.test(rest)) { i++; continue; }
    if (rest.startsWith('//') || rest.startsWith('/*')) {
      const end=rest.startsWith('/*')?rest.indexOf('*/',2):-1;
      const text=end<0?rest:rest.slice(0,end+2);
      out.push({text,kind:'cmt',start:i}); i+=text.length; continue;
    }
    if ((m = rest.match(/^"(\\.|[^"\\])*"?/))) { out.push({ text: m[0], kind: 'str', start: i }); i += m[0].length; continue; }
    if ((m = rest.match(/^'(\\.|[^'\\])*'?/))) { out.push({ text: m[0], kind: 'char', start: i }); i += m[0].length; continue; }
    if ((m = rest.match(/^(0[xX][0-9a-fA-F]+|0[bB][01]+|(?:\d+\.\d*|\.\d+)(?:[eE][-+]?\d+)?|\d+[eE][-+]?\d+|\d+)[uUlLfF]*/))) { out.push({ text: m[0], kind: 'num', start: i }); i += m[0].length; continue; }
    if ((m = rest.match(/^[A-Za-z_]\w*/))) { const w = m[0]; out.push({ text: w, kind: TYPES.has(w) ? 'type' : KWS.has(w) ? 'kw' : 'ident', start: i }); i += w.length; continue; }
    const op = OPS.find(o => rest.startsWith(o));
    if (op) { out.push({ text: op, kind: 'op', start: i }); i += op.length; continue; }
    out.push({ text: line[i], kind: 'punct', start: i }); i++;
  }
  return out;
}

/** What the explainer may know about a name at the current step. */
export interface NameInfo { type: string; addr?: number; display?: string; isPointer?: boolean; pointsToDesc?: string; kind?: string; real?: boolean }
export interface Ctx { lookup?: (name: string) => NameInfo | undefined; typedefs?: Set<string> }

const isTypeTok = (t: Tok | undefined, ctx: Ctx) => !!t && (t.kind === 'type' || (t.kind === 'ident' && !!ctx.typedefs?.has(t.text)));
/** a token that ends an operand: after it, a binary operator follows */
const endsOperand = (t: Tok | undefined) => !!t && (t.kind === 'ident' || t.kind === 'num' || t.kind === 'char' || t.kind === 'str' || t.text === ')' || t.text === ']' || t.text === '++' || t.text === '--');

/** Is token i inside a declaration (the line starts with a type, possibly after qualifiers or struct X)? */
function inDeclaration(toks: Tok[], i: number, ctx: Ctx): boolean {
  let j = 0;
  while (toks[j] && QUALS.has(toks[j].text)) j++;
  if (toks[j]?.text === 'for' && toks[j + 1]?.text === '(') j += 2;   // for (int i = 0; …)
  if (toks[j]?.text === 'struct' || toks[j]?.text === 'union' || toks[j]?.text === 'enum') j += 2;
  else if (isTypeTok(toks[j], ctx)) { while (isTypeTok(toks[j], ctx)) j++; }
  else return false;
  // the declaration part ends at the first `=` at depth 0 for the declarator under consideration
  return i >= j;
}

function nameInfo(name: string, ctx: Ctx): string {
  const v = ctx.lookup?.(name);
  if (!v) return '';
  const where = v.addr !== undefined ? ` at 0x${v.addr.toString(16)}${v.real ? '' : ' (illustrative address)'}` : '';
  const val = v.display !== undefined ? `, value now ${v.display}` : '';
  const ptr = v.isPointer && v.pointsToDesc ? ` → ${v.pointsToDesc}` : '';
  return ` Right now: ${v.kind ? v.kind + ' ' : ''}\`${name}\` is a ${v.type}${where}${val}${ptr}.`;
}

const KW_TEXT: Record<string, string> = {
  _Alignas:'Requests a specific alignment for a declared object.',
  _Alignof:'Gives the alignment requirement of a type in bytes.',
  _Atomic:'Marks a type for atomic operations.',
  _Generic:'Selects an expression according to the type of the controlling expression.',
  _Noreturn:'Declares that a function never returns to its caller.',
  _Static_assert:'Stops compilation if a constant condition is false.',
  _Thread_local:'Gives each thread its own copy of an object.',
  _Complex:'A number with real and imaginary components.',
  _Imaginary:'An optional purely imaginary type. GCC uses complex types instead.',
  _Bool:'Stores 0 for false or 1 for true.', bool:'The C17 stdbool.h name for _Bool.',
  auto:'Automatic storage duration for a local variable.',
  register:'A local variable whose address cannot be taken.',
  inline:'Suggests that calls may be replaced by the function body.',
  restrict:'A promise about which pointer is used to access a modified object.',
  int: 'Data type: a signed integer, 4 bytes on x86-64 Linux (range −2 147 483 648 to 2 147 483 647).',
  char: 'Data type: one byte. Used for characters (their code numbers) and small integers.',
  short: 'Data type: a short integer, 2 bytes on x86-64 Linux.',
  long: 'Data type: a long integer, 8 bytes on x86-64 Linux.',
  unsigned: 'Type modifier: the integer has no sign; its values run from 0 upward and arithmetic wraps around modulo 2ⁿ.',
  signed: 'Type modifier: the integer can be negative (the default for int).',
  void: 'No type: a function returning void returns nothing; void * is a pointer to memory of unknown type.',
  float: 'Data type: a 4-byte IEEE 754 floating-point number (about 7 significant digits).',
  double: 'Data type: an 8-byte IEEE 754 floating-point number (about 16 significant digits).',
  size_t: 'Data type: an unsigned integer big enough for any object size (8 bytes on x86-64). sizeof and strlen return it.',
  const: 'Qualifier: the object must not be modified through this name.',
  static: 'Storage class: inside a function, the variable keeps its value between calls (static storage, not the stack); at file level, the name is private to this file.',
  extern: 'Storage class: declares a name defined elsewhere (usually another file); no storage is created here.',
  volatile: 'Qualifier: every read and write must really happen (the compiler may not keep it in a register); used for hardware registers.',
  if: 'Keyword: runs the next statement only when the condition in ( ) is non-zero (true).',
  else: 'Keyword: the statement that runs when the matching if condition was zero (false).',
  while: 'Keyword: repeats the body as long as the condition is non-zero; the condition is checked before each pass.',
  do: 'Keyword: do … while repeats the body and checks the condition after each pass, so the body runs at least once.',
  for: 'Keyword: a loop with three parts: initialization; condition (checked before each pass); update (after each pass).',
  return: 'Keyword: ends the function; the value after it (if any) is converted to the function\'s return type and handed to the caller.',
  break: 'Keyword: leaves the innermost loop or switch immediately.',
  continue: 'Keyword: skips the rest of this loop pass and goes to the next one (in a for loop, the update part runs first).',
  switch: 'Keyword: jumps to the case label equal to the value, or to default.',
  case: 'Keyword: a label inside switch; execution starts here when the value matches, and falls through to the next case unless break.',
  default: 'Keyword: the switch label used when no case matches.',
  sizeof: 'Operator: the size in bytes of a type or of an expression\'s type, computed by the compiler (the expression is not evaluated).',
  struct: 'Keyword: a structure type: named members stored one after another (with padding for alignment).',
  union: 'Keyword: a union type: all members share the same bytes.',
  enum: 'Keyword: an enumeration: named integer constants.',
  typedef: 'Keyword: gives an existing type a new name; it creates no new type.',
  goto: 'Keyword: jumps to a label in the same function.',
};

/** The explanation of token i of the line, from its context. */
export function explainToken(toks: Tok[], i: number, ctx: Ctx = {}): { title: string; text: string } {
  const t = toks[i]; const prev = toks[i - 1]; const next = toks[i + 1];
  const decl = inDeclaration(toks, i, ctx);
  // the `=` of a declaration: everything before the first top-level `=` is the declarator
  const firstEq = toks.findIndex(x => x.text === '=');
  const inDeclarator = decl && (firstEq < 0 || i < firstEq);
  switch (t.kind) {
    case 'pp': return { title: 'Preprocessor directive', text: /^#\s*include/.test(t.text) ? 'Before compiling, the preprocessor replaces this line with the whole content of the named header (declarations of library functions such as printf).' : /^#\s*define/.test(t.text) ? 'Defines a macro: before compiling, the preprocessor replaces every later use of the name with this text.' : 'A line for the preprocessor, handled before the compiler sees the code.' };
    case 'cmt': return { title: 'Comment', text: 'Ignored by the compiler.' };
    case 'str': return { title: 'String literal', text: `${t.text.length - 2} character${t.text.length === 3 ? '' : 's'} between the quotes (escape sequences such as \\n count as one), stored with a terminating 0 byte in read-only memory (.rodata). In an expression it becomes the address of its first character.` };
    case 'char': return { title: 'Character constant', text: 'An integer: the character\'s code number (ASCII for these characters). Its type in C is int.' };
    case 'num':
      if (/^0b/i.test(t.text)) return {title:'Binary integer',text:'Binary constant '+t.text+' = '+parseInt(t.text.slice(2),2)+' in decimal. C17 requires a compiler extension for this spelling.'};
      if (!/^0x/i.test(t.text) && /[.eE]/.test(t.text)) return {title:'Floating constant',text:'Floating-point value of type '+(/f$/i.test(t.text)?'float':/l$/i.test(t.text)?'long double':'double')+'.'};
      return { title: 'Integer or floating constant', text: /^0[xX]/.test(t.text) ? `Hexadecimal constant: ${t.text} = ${Number.parseInt(t.text.replace(/[uUlL]+$/, ''), 16)} in decimal.` : /\./.test(t.text) ? 'A floating-point constant (type double unless it ends in f).' : /^0\d/.test(t.text) ? `Octal constant (leading 0): ${t.text} = ${Number.parseInt(t.text.replace(/[uUlL]+$/, ''), 8)} in decimal.` : `Decimal constant ${t.text}${/[uU]/.test(t.text) ? ' (unsigned)' : ''}${/[lL]/.test(t.text) ? ' (long)' : ''}.` };
    case 'type': return { title: `${t.text}`, text: KW_TEXT[t.text] ?? `Data type ${t.text}.` };
    case 'kw': return { title: t.text, text: KW_TEXT[t.text] ?? `Keyword ${t.text}.` };
    case 'ident': {
      if (ctx.typedefs?.has(t.text)) return { title: t.text, text: `A type name created with typedef.` };
      if (next?.text === '(') {
        const definition = i > 0 && isTypeTok(toks[i - 1], ctx) || (prev?.text === '*' && decl);
        return { title: `${t.text}()`, text: definition ? `Function ${t.text}: this line declares or defines it; the parentheses hold its parameters.` : `Call of the function ${t.text}: the arguments in ( ) are evaluated, copied into its parameters, and execution continues inside it until it returns.${LIBC[t.text] ? ' ' + LIBC[t.text] : ''}` };
      }
      if (prev?.text === '.' || prev?.text === '->') return { title: t.text, text: `Member ${t.text} of the structure${prev.text === '->' ? ' that the pointer on the left points to' : ' on the left'}.` };
      if (inDeclarator && (isTypeTok(prev, ctx) || prev?.text === '*' || prev?.text === ',')) return { title: t.text, text: `Identifier: declares a new variable named ${t.text}.${nameInfo(t.text, ctx)}` };
      const info = nameInfo(t.text, ctx);
      return { title: t.text, text: `Identifier: refers to ${info ? 'the object' : 'a variable, function or constant'} named ${t.text}.${info}` };
    }
    case 'op': return explainOp(t.text, toks, i, ctx, inDeclarator, decl);
    default: return { title: t.text, text: PUNCT[t.text]?.(toks, i, ctx, decl) ?? 'Punctuation.' };
  }
}

const LIBC: Record<string, string> = {
  printf: 'printf formats text and writes it to stdout\'s buffer; the C library calls write() later (at a newline when stdout is a terminal, or when the buffer fills or the program exits).',
  scanf: 'scanf reads from stdin\'s buffer and stores converted values through the pointers you pass.',
  malloc: 'malloc returns the address of a new heap block of at least the requested size (its bytes are not initialized), or NULL.',
  calloc: 'calloc allocates a zero-filled heap block for count × size bytes.',
  realloc: 'realloc resizes a heap block, possibly moving it; the old pointer must not be used afterwards.',
  free: 'free returns the block to the allocator; the pointer still holds the old address (it is now dangling).',
  strlen: 'strlen counts characters until the first 0 byte (the 0 is not counted).',
  strcpy: 'strcpy copies characters up to and including the 0 byte; the destination must be large enough.',
  strcmp: 'strcmp compares two strings byte by byte: negative, 0 or positive.',
  memcpy: 'memcpy copies n bytes; the two regions must not overlap (use memmove if they might).',
  memset: 'memset fills n bytes with one byte value.',
};

const PUNCT: Record<string, (toks: Tok[], i: number, ctx: Ctx, decl: boolean) => string> = {
  ';': (_t, _i, _c, decl) => decl ? 'Ends the declaration.' : 'Ends the statement.',
  ',': (toks, i) => (toks.slice(0, i).some(x => x.text === '(') ? 'Separates arguments or parameters.' : 'Separates declarators (or, in an expression, the comma operator: evaluate left, then right).'),
  '{': () => 'Opens a block: variables declared inside live until the matching }.',
  '}': () => 'Closes the block: variables declared in it reach the end of their lifetime here.',
  '(': (toks, i) => (toks[i - 1]?.kind === 'ident' ? 'Opens the argument (or parameter) list.' : toks[i - 1]?.kind === 'kw' ? 'Opens the condition or loop header.' : 'Groups a subexpression: it is evaluated as one operand (grouping fixes how operators combine, not the order operands are evaluated).'),
  ')': () => 'Closes the parentheses.',
  '[': (toks, i, ctx, decl) => (decl && toks.findIndex(x => x.text === '=') > i || (decl && !toks.some(x => x.text === '=')) ? 'Array declarator: the number inside is the element count.' : 'Subscript: a[i] means *(a + i), the element i positions after the start (no bounds check).'),
  ']': () => 'Closes the subscript or array size.',
};

function explainOp(op: string, toks: Tok[], i: number, ctx: Ctx, inDeclarator: boolean, decl: boolean): { title: string; text: string } {
  const prev = toks[i - 1]; const next = toks[i + 1];
  const binary = endsOperand(prev);
  const operand = next?.kind === 'ident' ? next.text : '';
  switch (op) {
    case '*':
      if (inDeclarator && !binary) return { title: '* (pointer declarator)', text: `In this declaration, * makes ${operand || 'the name'} a pointer: it will hold the address of an object of the type on the left. It does not read memory here.` };
      if (inDeclarator && isTypeTok(prev, ctx)) return { title: '* (pointer declarator)', text: `In this declaration, * makes ${operand || 'the name'} a pointer to ${prev!.text}.` };
      if (binary) return { title: '* (multiplication)', text: 'Multiplies the operands on its left and right. Between integers the result keeps the (promoted) integer type; overflowing a signed int is undefined behavior.' };
      return { title: '* (dereference)', text: `Reads or writes the object whose address ${operand || 'the pointer'} holds.${operand ? nameInfo(operand, ctx) : ''} Dereferencing NULL, a freed block or an uninitialized pointer is undefined behavior.` };
    case '&':
      if (binary) return { title: '& (bitwise AND)', text: 'Bitwise AND: each result bit is 1 only where both operands have a 1.' };
      return { title: '& (address-of)', text: `Gives the address of ${operand || 'the object that follows'}, not its value.${operand ? nameInfo(operand, ctx) : ''}` };
    case '=':
      return decl && inDeclaratorEq(toks, i) ? { title: '= (initialization)', text: 'In a declaration, = gives the new variable its first value. (It is an initializer, not an assignment statement.)' }
        : { title: '= (assignment)', text: 'Evaluates the right side, converts it to the type of the left side, and stores it in the object on the left. The value of the whole expression is the stored value.' };
    case '-': return binary ? { title: '- (subtraction)', text: 'Subtracts the right operand from the left. With a pointer on the left and an integer on the right, it moves the address back by that many elements.' } : { title: '- (negation)', text: 'Unary minus: the negative of the operand.' };
    case '+': return binary ? { title: '+ (addition)', text: 'Adds the operands. With a pointer and an integer, it moves the address by that many elements (not bytes): p + 1 adds sizeof(*p).' } : { title: '+ (unary plus)', text: 'Unary plus: the operand\'s value after integer promotion.' };
    case '/': return { title: '/ (division)', text: 'Divides. When both operands are integers the result is truncated toward zero (7 / 2 is 3); dividing by zero is undefined behavior.' };
    case '%': return { title: '% (remainder)', text: 'The remainder of integer division (7 % 2 is 1); its sign follows the left operand.' };
    case '++': case '--': {
      const word = op === '++' ? 'increments' : 'decrements';
      return endsOperand(prev) && prev?.text !== op ? { title: `${op} (postfix)`, text: `${word[0].toUpperCase() + word.slice(1)} the variable by 1; the expression's value is the value before the change.` }
        : { title: `${op} (prefix)`, text: `${word[0].toUpperCase() + word.slice(1)} the variable by 1; the expression's value is the new value.` };
    }
    case '==': return { title: '== (equal to)', text: 'Comparison: 1 if both sides are equal, otherwise 0. (A single = would assign.)' };
    case '!=': return { title: '!= (not equal)', text: 'Comparison: 1 if the sides differ, otherwise 0.' };
    case '<': case '>': case '<=': case '>=': return { title: `${op} (comparison)`, text: 'Comparison: 1 if true, otherwise 0. Comparing a signed with an unsigned integer converts the signed one to unsigned.' };
    case '&&': return { title: '&& (logical AND)', text: 'Logical AND: 1 if both sides are non-zero. The right side is evaluated only if the left side is non-zero (short-circuit).' };
    case '||': return { title: '|| (logical OR)', text: 'Logical OR: 1 if either side is non-zero. The right side is evaluated only if the left side is zero (short-circuit).' };
    case '!': return { title: '! (logical NOT)', text: '1 if the operand is zero, otherwise 0.' };
    case '~': return { title: '~ (bitwise NOT)', text: 'Flips every bit of the (promoted) operand.' };
    case '|': return { title: '| (bitwise OR)', text: 'Bitwise OR: each result bit is 1 where either operand has a 1.' };
    case '^': return { title: '^ (bitwise XOR)', text: 'Bitwise exclusive OR: each result bit is 1 where the operands differ.' };
    case '<<': return { title: '<< (left shift)', text: 'Shifts bits left, filling with zeros: x << n multiplies by 2ⁿ when no bits are lost. Shifting by the type\'s width or more is undefined.' };
    case '>>': return { title: '>> (right shift)', text: 'Shifts bits right: unsigned values fill with zeros; for negative signed values the result is implementation-defined (gcc copies the sign bit).' };
    case '->': return { title: '-> (member through pointer)', text: `p->m is (*p).m: follow the pointer, then take the member.${prev?.kind === 'ident' ? nameInfo(prev.text, ctx) : ''}` };
    case '.': return { title: '. (member)', text: 'Selects a member of the structure on its left.' };
    case ':':
      if (['case','default'].includes(toks[0]?.text) && !toks.slice(0,i).some(t=>t.text==='?')) return {title:'Switch label',text:'Marks where this switch case begins.'};
      if (i===1 && prev?.kind==='ident') return {title:'Label',text:'Marks a location for goto.'};
      // fall through to the conditional operator
    case '?': return { title: '?: (conditional)', text: 'c ? a : b evaluates c; if non-zero the result is a, otherwise b (only one of them is evaluated).' };
    case '+=': case '-=': case '*=': case '/=': case '%=': case '&=': case '|=': case '^=': case '<<=': case '>>=':
      return { title: `${op} (compound assignment)`, text: `x ${op} y is x = x ${op.slice(0, -1)} y, except that x is evaluated only once.` };
    default: return { title: op, text: 'Operator.' };
  }
}
/** `=` belongs to the declaration when only declarators (names, *, [ ], commas) precede it after the type */
function inDeclaratorEq(toks: Tok[], i: number): boolean {
  return toks.slice(0, i).every(t => t.kind !== 'op' || t.text === '*' || t.text === '=') ;
}
