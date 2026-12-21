# C playground: language coverage and execution model

This file records what the playground's **Simulated** mode (the in-browser interpreter in `lib/cinterp/`)
supports, how it is checked, and what it does not do. **Real gcc** mode compiles with genuine gcc and steps
the program with gdb in a sandbox; it runs any C program gcc accepts, but it does not record subexpressions,
so the calculation diagrams described here exist in Simulated mode only.

Nothing here claims full C17 conformance. A feature counts as supported only when it parses, follows the
C rule, executes, is explained, and has automated tests (column "Tests").

## Execution architecture

```
C source
  → preprocessing        lib/cinterp/parser.ts  lex(): #include of known system headers, #define (object- and
                          function-like), #undef, #if/#ifdef/#ifndef/#elif/#else/#endif, #error, line splicing
  → lexical analysis      same pass: tokens with exact BigInt integer values and C17 literal types
  → parsing / AST         parser.ts parse(): recursive descent, precedence climbing for binary operators
  → semantic analysis     lib/cinterp/sema.ts check(): static type of every expression, operand constraints,
                          undeclared names and call arity, for code that never runs too
  → execution             lib/cinterp/interp.ts: tree-walking interpreter over a byte-addressed memory model
  → execution trace       Snapshot per step + Snapshot.evals: one EvalNode per evaluated subexpression
                          (operands, types, implicit conversions, result bit pattern, UB, the object written)
  → diagrams              components/viz/Calc.tsx (calculations) and the existing scene diagrams (objects,
                          pointers, call stack, recursion tree, branch, output), all read from the same trace
```

The interpreter was extended rather than replaced: the parser was already a real recursive-descent parser
(no regular-expression parsing of statements), and its snapshot format is used by every panel. An external
C front end (for example a WebAssembly build of a compiler) was not adopted because it would not provide the
per-subexpression trace the diagrams need.

**Target model.** x86-64 Linux, LP64, little-endian, glibc conventions: `char` signed 8 bits; `short` 16;
`int` 32; `long`, `long long` and pointers 64; `size_t` = `unsigned long`; `int64_t` = `long`. Two's
complement integers. `float`/`double` are IEEE 754 binary32/binary64, round to nearest even
(FLT_EVAL_METHOD 0, as with SSE). Implementation-defined behavior follows gcc on x86-64: narrowing signed
conversions keep the low bits; `>>` of a negative value is arithmetic. Addresses are illustrative (fixed
region bases), not the addresses a real process would get.

**Execution modes, as labelled in the UI.** Simulated (educational interpreter, with the full expression
trace); Real gcc (native gcc + gdb in an isolated sandbox); Recorded execution (a saved Real gcc run replayed
when no execution service is configured). Hardware and kernel diagrams in lessons are labelled educational
models.

## Coverage matrix (Simulated mode)

Legend: ✅ supported and tested · ◐ partial (see limitations) · ✗ not supported (a clear compile message
points to Real gcc) · — not applicable.

| Feature | Parse | Semantic | Execute | Calculation view | Memory view | Diagnostics | Tests | Limitations |
|---|---|---|---|---|---|---|---|---|
| `char`, `signed char`, `unsigned char` | ✅ | ✅ | ✅ | ✅ bits, conversions | ✅ bytes | ✅ | cdiff random, §26 | — |
| `short`, `int`, `long`, `long long` (+ `unsigned`) | ✅ | ✅ | ✅ exact (BigInt) | ✅ | ✅ | ✅ signed overflow | cdiff random ×6 seeds | — |
| `_Bool` / `bool` | ✅ | ✅ | ✅ (any non-zero → 1) | ✅ | ✅ | — | cdiff random | — |
| `float`, `double` | ✅ | ✅ | ✅ IEEE 754 | ✅ sign/exponent/fraction, exact stored value | ✅ | ✅ out-of-range float→int | cdiff random, printf formats | `float` from a double-precision intermediate can double-round in rare cases |
| `long double` | ✅ | ✅ | ✅ x87 80-bit (64-bit significand), exact arithmetic rounded once; 16 bytes, align 16 | ✅ sign/exponent/explicit integer bit/fraction | ✅ | ✅ out-of-range conversions | ld.c vs gcc, `%La`/`%Lf` vs glibc | math functions compute in double; the sign of NaNs made by double arithmetic is not tracked |
| `<stdint.h>` fixed-width, `size_t`, `intptr_t` | ✅ | ✅ | ✅ | ✅ | ✅ | — | preprocessor test | as typedef names built into the simulator |
| Integer literals: decimal/octal/hex/binary, suffixes | ✅ C17 6.4.4.1 types | ✅ | ✅ | — | — | ✅ invalid suffix / digit, too large | literal-type test vs gcc (sizeof) | `0b` is a GNU/C23 extension |
| Floating literals, `f` suffix, exponents | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | cdiff | hexadecimal floats ✗ |
| Character constants and escapes | ✅ | ✅ (type `int`) | ✅ | — | ✅ | ✅ | cinterp | multi-character constants ✗ |
| Arithmetic `+ - * / %` | ✅ | ✅ | ✅ | ✅ carries/borrows, quotient+remainder | — | ✅ div by zero, INT_MIN/-1, overflow | cdiff, §26 | — |
| Bitwise `& \| ^ ~` | ✅ | ✅ integer operands only | ✅ | ✅ aligned bit cells + truth table | — | ✅ | cdiff, §26 e2e | — |
| Shifts `<< >>` | ✅ | ✅ | ✅ | ✅ moving bits, lost/filled bits | — | ✅ count ≥ width, negative, into sign bit | cdiff, §26 e2e | — |
| Logical `&& \|\| !` | ✅ | ✅ | ✅ short-circuit | ✅ evaluated / not-evaluated operands | — | — | cdiff | — |
| Comparisons | ✅ | ✅ | ✅ usual conversions | ✅ | — | ✅ mixed signedness note | cdiff | — |
| Assignment and all compound assignments | ✅ | ✅ | ✅ | ✅ old value, operation, stored value | ✅ | ✅ | cdiff random compound | — |
| `++`/`--` prefix and postfix | ✅ | ✅ lvalue check | ✅ | ✅ old/new value | ✅ | ✅ unsequenced modification (two writes) | cdiff | unsequenced *read* + write is not detected |
| `?:`, comma, casts, `sizeof` | ✅ | ✅ | ✅ (`sizeof` does not evaluate) | ✅ (skipped branch shown) | — | ✅ | cdiff | — |
| Expression tree, precedence, evaluation order | ✅ | — | — | ✅ tree, operation-by-operation stepping | — | — | §26 unit + e2e | shows the order this run used; notes that C leaves it unspecified |
| Integer promotions, usual arithmetic conversions | — | ✅ | ✅ | ✅ each conversion with its rule | — | — | cdiff random (14 types) | — |
| `const`, `volatile`, `restrict` | ✅ | ◐ | ✅ | — | — | ✅ write to const (at run time) | probe, cinterp | const violations are reported when executed, not at compile time |
| `static`, `extern`, `register`, `auto`, `_Thread_local` | ✅ | ✅ | ✅ | — | ✅ region shown | ✅ `&register`, undefined extern | cdiff storage test | one translation unit; `_Thread_local` behaves as static (one thread) |
| `struct`: definitions, tags, nested structs, arrays of structs, self-referential pointers | ✅ | ✅ member checks with gcc's wording | ✅ x86-64 layout with padding; copy, pass and return by value | ✅ member access in the trace, offset note | ✅ members with offsets, pointer members drawn as arrows, heap nodes typed by their pointer | ✅ `.` vs `->` mix-ups, unknown member, incomplete type, NULL `->`, struct in printf/comparison | structs.c vs gcc, offsetof vs gcc, diagram data | anonymous members, flexible array members ✗ |
| Struct initializers, including designated `.member =` | ✅ | ✅ | ✅ (unnamed members zeroed) | ✅ | ✅ | ✅ unknown member, excess elements | structs.c vs gcc | array designators `[i] =` ✗; brace elision for nested aggregates ✗ |
| `typedef` (scalars, pointers, structs, anonymous structs) | ✅ | ✅ | ✅ | — | — | ✅ conflicting types | typedef test vs gcc | the alias name is not kept: diagrams show the underlying type; typedefs of function types ✗ |
| `union`: definitions, tags, typedefs, designated initializer, unions inside structs | ✅ | ✅ same member checks as struct | ✅ every member at offset 0, size = largest member rounded to the strictest alignment; reading another member reinterprets the same bytes (type punning) | ✅ note says the members share the bytes | ✅ members all at +0 over the same bytes | ✅ excess initializer elements, tag-kind clash | unions_enums.c vs gcc, union test vs gcc | anonymous union members ✗ |
| `enum`: constants (implicit and `=` values, constant expressions), tags, typedefs, anonymous enums as named constants, `switch` on an enum | ✅ | ✅ redeclared enumerator, enumerator used as a variable name, out-of-range value | ✅ 4 bytes; `unsigned int` underneath unless a value is negative, as gcc | ✅ constants are `int` literals in the trace | ✅ value shown with its name: `11 (C)` | ✅ | unions_enums.c vs gcc, enum test vs gcc | forward-declared `enum` tags ✗ (not ISO C) |
| Bit-fields | ✗ | — | — | — | — | clear message | probe | use Real gcc (gdb reads real layouts) |
| 1-D and multi-dimensional arrays, initializers | ✅ | ✅ | ✅ | ✅ index | ✅ cells, markers | ✅ out of bounds | lessons, examples | designated initializers ✗; VLAs ✗ |
| Strings, literals in `.rodata`, `\0` | ✅ | ✅ | ✅ | — | ✅ | ✅ missing terminator, write to literal | cinterp | — |
| Pointers: `&`, `*`, arithmetic, compare, subtract, `void *`, `**` | ✅ | ✅ | ✅ | ✅ pointer arithmetic note | ✅ arrows | ✅ NULL deref, out-of-object arithmetic, cross-object compare/subtract, dangling | lessons, examples | — |
| Function pointers | ✗ | — | — | — | — | clear message | probe | use Real gcc |
| Functions, pass-by-value, return, recursion, mutual recursion | ✅ | ✅ arity | ✅ | ✅ argument → parameter conversions | ✅ frames, call stack, recursion tree | ✅ stack overflow, missing return | viz-calls, examples | variadic *definitions* ✗ |
| `if`/`else`/`switch`/loops/`break`/`continue`/`return` | ✅ | ✅ | ✅ | ✅ conditions | ✅ branch diagram | ✅ | lessons | `goto` ✗ |
| `malloc`, `calloc`, `realloc`, `free` | ✅ | ✅ | ✅ simulated heap | ✅ | ✅ heap blocks typed by their pointer | ✅ leak, double free, invalid free, use after free, uninitialized read | cdiff heap test | illustrative addresses; not glibc's allocator |
| `<string.h>`: strlen strcmp strncmp strcpy strncpy strcat memset memcpy memmove memcmp | ✅ | ✅ | ✅ own implementations | — | ✅ | ✅ overflow of the destination, overlap in memcpy | vs gcc | labelled as the simulator's own code |
| `<stdlib.h>`: abs labs llabs atoi atol exit | ✅ | ✅ | ✅ | — | — | ✅ | vs gcc | `strtol`, `qsort`, `bsearch` ✗ |
| `<math.h>`: sqrt pow fabs floor ceil round fmod | ✅ | ✅ | ✅ (JavaScript Math) | ✅ | — | — | probe | results of `pow` may differ from glibc in the last bit |
| `<ctype.h>` classification, toupper/tolower | ✅ | ✅ | ✅ | — | — | — | vs gcc | returns 1 rather than glibc's bit mask |
| `printf`, `sprintf`, `snprintf` (every C17 conversion incl. `%a %A %n %p`, flags, `*` width/precision, all length modifiers incl. `L`, `%n$` positional) | ✅ | ✅ | ✅ exact glibc rounding and glibc's `(nil)`/`(null)` forms | ✅ printf / scanf view: argument registers, digit generation, rounding, padding | — | ✅ type mismatches, `%n` note, snprintf truncation | format.test.ts vs glibc (31 cases), lesson and examples vs gcc | wide characters (`%lc %ls`), `%m` ✗ |
| `scanf`, `sscanf`, `getchar`, stdin (playground stdin box) | ✅ | ✅ | ✅ glibc rules incl. one-character pushback, scansets, `%*`, widths, EOF | ✅ input cursor and stored values | ✅ | ✅ `%f` into a double, missing `&` | format.test.ts vs glibc sscanf (35 cases), io.c vs gcc | `fgets`, `getc` ✗ |
| `<inttypes.h>` `PRI*`/`SCN*`, `<float.h>` `LDBL_*` | ✅ | ✅ | ✅ | — | — | — | vs gcc | — |
| files (`fopen` …), processes, signals, threads, sockets | ✗ | — | — | — | — | implicit-declaration error | probe | Real gcc mode runs them in the sandbox (network disabled) |
| Preprocessor: object-/function-like macros, conditionals, header constants | ✅ | — | — | — | — | ✅ `#error`, unterminated `#if`, wrong macro arity | preprocessor test vs gcc | `#`/`##`, variadic macros ✗; one source file (no user headers) |
| Multi-file projects, linking | ✗ | — | — | — | — | — | — | not in the simulator |

## How correctness is checked

* `tests/cdiff.test.ts`, **differential testing against gcc 13.3 on this machine** (`-std=c17 -O0`, x86-64).
  Six fixed seeds generate expressions over all 14 arithmetic types with every operator, casts, `?:` and
  compound assignments. Each candidate runs in the simulator first. If the simulator reports undefined
  behavior or an error, the candidate is dropped, because C defines no output for it. The kept statements
  (≥ 50 per seed) are compiled with gcc, and every printed line must match.
* The same file checks C17 literal types (with `sizeof` against gcc), `printf` floating formats against glibc
  (14 formats × 16 values), the preprocessor, the heap diagnostics, string functions and storage classes.
  It also checks the §26 acceptance set: value, type, little-endian bytes, the recorded operator, the
  operands, and the intermediate results.
* `tests/playground-examples.test.ts` runs every playground example in the simulator and with gcc.
* `tests/lessons.test.ts` runs every lesson program.
* `tests/e2e/visual.mjs` checks the §26 set in a real browser:
  - the Calculation view is chosen automatically
  - the bit cells, tree values, memory bytes, IEEE fields and cast are correct
  - stepping backward and forward shows each step's own calculation
  - the diagrams fit the panel

## Remaining limitations (simulated mode)

* No bit-fields, anonymous struct/union members, function pointers, `goto`, VLAs, designated
  initializers, variadic function definitions, `#`/`##` in macros, or multiple
  source files. Each one produces a compile message that points to Real gcc.
* Library coverage is the list above. Files, processes, signals, threads and sockets exist only in
  Real gcc mode and in labelled educational lesson models.
* Unsequenced modification is detected for two writes to the same object. A read unsequenced with a write
  (`a[i] = i++`) is not detected.
* `const` violations are reported when the assignment executes, not at compile time.
* Real gcc mode traces statements with gdb. It does not record subexpressions, so the Calculation view is
  not shown there. Its diagrams use gdb's values only.

## Backend infrastructure for Real gcc mode

Real gcc mode needs the execution service deployed: `exec-service/` (HTTP service; deployment steps in
`exec-service/DEPLOY.md`) starts the `sandbox/` image (`b2h-sandbox`: gcc, gdb, the tracer) with
`docker run --network none --read-only` and CPU, memory, time and output limits. The Vercel site only forwards
requests to that service and never runs submitted programs itself. Without it, Real gcc examples replay
recorded runs, labelled "Recorded execution".
