// Syntax guides are deliberately separate from runnable programs.
const forms: Record<string,string> = {
  first: '#include <stdio.h>\nint main(void) {\n    printf("text");\n    return 0;\n}',
  vars:'type name = value;', printf:'printf("format", value);',
  arith:'int result = left + right;', incdec:'count++;\n--count;',
  logic:'if (a > b && b != 0) { /* both true */ }',
  if:'if (test) { /* true */ } else { /* false */ }',
  switch:'switch (value) {\n    case 1: action(); break;\n    default: fallback();\n}',
  for:'for (int i = 0; i < count; i++) {\n    use(i);\n}',
  while:'while (condition) {\n    update();\n}', break:'if (done) break;\nif (skip) continue;',
  nested:'for (int r = 0; r < rows; r++)\n    for (int c = 0; c < cols; c++) use(r, c);',
  functions:'int add(int a, int b) {\n    return a + b;\n}', callstack:'int result = outer(inner(x));',
  scope:'void tick(void) {\n    static int count = 0;\n    count++;\n}',
  recursion:'int sum(int n) {\n    if (n <= 0) return 0;\n    return n + sum(n - 1);\n}',
  arrays:'int values[3] = {1, 2, 3};\nint first = values[0];',strings:'char text[] = "hello";',
  overflow:'if (a <= UINT_MAX - b) {\n    unsigned sum = a + b;\n}',
  bitwise:'unsigned bits = (value >> offset) & mask;',fixedwidth:'#include <stdint.h>\nuint16_t word = 0x8100;',
  precedence:'int result = (a + b) * c;', conversions:'double ratio = (double)a / b;',
  goto:'if (failed) goto cleanup;\ncleanup:\n    release();',linkage:'extern int total;',storage:'static int count;',
  enum:'enum State { DOWN, UP };',typedef:'typedef unsigned int Count;',
  struct:'struct Point { int x; int y; };',union:'union Value { int i; float f; };',
  bitfields:'struct Flags { unsigned ready : 1; };',ub:'if (index >= 0 && index < count) use(items[index]);',
  standards:'#if __STDC_VERSION__ >= 201112L\n// C11 or later\n#endif',
  literals:"int hex = 0xFF;\nchar newline = '\\n';",
  'vars.2':'int count;', 'vars.3':'int count = 0;', 'vars.4':'count = count + 1;',
  'vars.5':'int item_count = 2;', 'vars.6':'int count = 2;\ndouble price = 2.5;',
  'vars.7':'int change = -1;\nunsigned int size = 10u;',
  'vars.8':'float x = 1.5f;\ndouble y = 2.75;', 'vars.9':"char grade = 'A';",
  'vars.10':'const int limit = 10;', 'vars.11':'int n = 5;\nint *address = &n;', 'vars.12':'size_t bytes = sizeof(int);',
  'printf.1':'printf("%d", number);', 'printf.2':'printf("%.2f", value);', 'printf.3':'printf("first\\nsecond\\n");',
  'incdec.1':'count++;', 'incdec.2':'count--;','incdec.3':'int before = count++;\nint after = ++count;',
  'logic.1':'int equal = a == b;', 'logic.2':'if (a && b) action();', 'logic.3':'if (a || b) action();','logic.4':'if (!ready) wait_for_input();',
  'if.1':'if (test) { action(); }','if.3':'if (first) action();\nelse if (second) fallback();\nelse other();','if.4':'int result = test ? a : b;',
  'switch.3':'switch (n) {\n    case 1: first(); /* fall through */\n    case 2: second(); break;\n}',
  'break.1':'if (done) break;', 'break.2':'if (skip) continue;',
  'functions.2':'int sum = add(2, 3);', 'functions.3':'void show(int value) { printf("%d", value); }',
  'functions.4':'int twice(int n) { return n * 2; }', 'functions.5':'int add(int a, int b);',
  'scope.1':'{ int local = 1; }','scope.2':'int total;\nvoid reset(void) { total = 0; }',
  'arrays.2':'if (i >= 0 && i < length) use(items[i]);','arrays.3':'for (int i = 0; i < length; i++) use(items[i]);',
  'strings.2':"char text[] = {'H', 'i', '\\0'};",'strings.3':'size_t length = strlen(text);',
  'bitwise.1':'unsigned common = a & b;', 'bitwise.2':'unsigned combined = a | b;', 'bitwise.3':'unsigned changed = a ^ b;',
  'bitwise.4':'unsigned inverse = ~a;', 'bitwise.5':'unsigned shifted = a << count;',
  'fixedwidth.2':'uint16_t max = UINT16_MAX;', 'fixedwidth.3':'#include <inttypes.h>\nprintf("%" PRIu32, value);',
  'conversions.1':'double value = 42;', 'precedence.2':'int result = (a - b) - c;',
  'linkage.2':'static int private_count;', 'linkage.3':'extern int total; /* header */\nint total = 0; /* one source file */',
  'storage.2':'auto int local = 0;', 'storage.3':'register int i = 0;', 'storage.4':'const int max = 10;',
  'storage.5':'volatile unsigned status;', 'storage.6':'void copy(int *restrict dst, const int *restrict src);',
  'struct.2':'point.x = 5;\npointer->y = 4;', 'struct.3':'size_t align = _Alignof(struct Point);',
  'union.2':'struct Item { int tag; union Value data; };',
  'overflow.1':'unsigned char a = 255;\nint sum = a + 1;', 'overflow.2':'int a = -1;\nunsigned b = 1;\nint less = a < b;',
  'literals.2':'char tab = \'\\t\';\nchar letter = \'\\x41\';',
  'while.2':'do {\n    update();\n} while (condition);',
};
export function syntaxFor(id:string) {
  if (!id.startsWith('m3-')) return undefined;
  const key=id.slice(3);
  const op=['+','-','*','/','%','+='][Number(key.split('.')[1])-1];
  if(key.startsWith('arith.') && op) return op==='+='?'total += amount;':'int result = left '+op+' right;';
  return forms[key] || forms[key.split('.')[0]];
}

const labTopics: Record<string,string>={
  first:'fn-printf',vars:'kw-int',printf:'fmt-d',arith:'expressions',incdec:'op-increment',
  logic:'conditions',if:'conditions',switch:'kw-switch',for:'loops',while:'loops',break:'kw-break',
  nested:'kw-for',functions:'op-call',callstack:'op-call',scope:'kw-static',recursion:'op-call',
  arrays:'type-array',strings:'type-string',overflow:'type-integer-promotion',bitwise:'expressions',
  fixedwidth:'type-intn-t',precedence:'expressions',conversions:'op-cast',goto:'kw-goto',
  linkage:'kw-extern',storage:'kw-static',enum:'kw-enum',typedef:'kw-typedef',struct:'kw-struct',
  union:'kw-union',bitfields:'kw-struct',ub:'op-subscript',standards:'kw-static-assert',literals:'kw-char',
  'vars.8':'type-double','vars.9':'type-char','vars.10':'kw-const','vars.12':'op-sizeof',
  'bitwise.1':'op-bitwise-and','bitwise.2':'op-bitwise-or','bitwise.3':'op-bitwise-xor','bitwise.4':'op-bitwise-not','bitwise.5':'op-left-shift',
  'logic.2':'op-logical-and','logic.3':'op-logical-or','logic.4':'op-logical-not',
  'incdec.2':'op-decrement','break.2':'kw-continue','printf.2':'fmt-f','printf.3':'fmt-escapes',
  'storage.2':'kw-auto','storage.3':'kw-register','storage.4':'kw-const','storage.5':'kw-volatile','storage.6':'kw-restrict',
  'if.4':'op-ternary','switch.2':'kw-default','strings.3':'fn-strlen','functions.4':'kw-return',
};
export function labTopic(id:string) {
  const key=id.slice(3);
  return labTopics[key] || labTopics[key.split('.')[0]];
}
