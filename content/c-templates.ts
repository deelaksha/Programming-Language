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
  'while.2':'do {\n    update();\n} while (condition);',
};
export function syntaxFor(id:string) {
  if (!id.startsWith('m3-')) return undefined;
  const key=id.slice(3);
  const op=['+','-','*','/','%','+='][Number(key.split('.')[1])-1];
  if(key.startsWith('arith.') && op) return op==='+='?'total += amount;':'int result = left '+op+' right;';
  return forms[key] || forms[key.split('.')[0]];
}
