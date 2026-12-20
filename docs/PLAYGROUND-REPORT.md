# C playground upgrade: report

This upgrade first fixed the bugs listed in §1 of the spec, then added token explanations and expression
micro-steps. Each change has a test. Much of the spec is **not implemented yet**; the last section lists it, largest first.

## 1. Fixed issues (§1)

| Issue | Cause | Fix | Test |
|---|---|---|---|
| Real gcc unavailable on the deployed site | No execution service is configured on Vercel | Unchanged by design: Real mode needs `B2H_EXEC_URL` + `B2H_EXEC_TOKEN` (see §6). When they are missing, the playground says so, offers the program and the gcc/gdb commands to run locally, and replays recorded runs (next row) | `tests/exec-service.test.ts` |
| Several examples need the unavailable backend | The real-mode examples had no recordings | Each Real example has a genuine recorded gcc + gdb run (`public/recorded/pg-<id>.json.gz`, made by `npm run record:runs`), replayed with a "Recorded execution" banner when no service is configured. Six new beginner examples run fully in the browser | `tests/recordings.test.ts` (every Real example has a current recording of its exact code); e2e |
| Fibonacci default too complex | It was the first example | New default: *Variables, arithmetic and one pointer* (10 lines). Fibonacci is now "intermediate" | `tests/playground-examples.test.ts` (default is beginner) |
| Terminal partly outside the viewport | The workspace height ignored the page heading and toolbar | `fitViewport` measures the space the toolbar, example strip and terminal use and gives the rest to the code/inspector area. On short windows it fills the window under the top bar instead | e2e: toolbar and terminal inside 1440×900, 1920×1080 and 1024×768 |
| Variables, memory, pointers, stack and explanation in separate tabs | Every view was a tab | "What happened" now also shows every variable at the current step (open in Beginner, collapsed in Advanced) and the token row below | e2e |
| Stale output and errors after a source change | Results were kept until the next run | The source of the last run is remembered. When the editor text differs, the output, errors, recording and replay are cleared and the terminal says "The source changed since the last run, so its output is no longer shown." | e2e |
| Byte map claims lowest-address-first but is unsorted | Objects were listed in declaration order | `memoryRegions()` sorts objects by address and regions by their lowest address. The gap calculation and the pointer diagram's stack column use the same order | `tests/memory-layout.test.ts`: simulator snapshots and 25 real recordings |
| Frame summary with identical start and end | The range used the lowest address of both ends | `frameRange()` returns the inclusive range from the lowest address to the last byte of the highest object. The text says "both ends inclusive", and that the frame also holds the return address and saved registers | `tests/memory-layout.test.ts`; e2e checks end − start + 1 = byte count |
| Memory labels, addresses and cells too small | Shared small sizes | Larger memory explorer sizes (cells, labels, addresses) | visual check |

## 2. New functionality

**Token explanations (§4)** — `lib/c-tokens.ts`
- Click any token in the running code, or choose one from the token row of the executed line (keyboard accessible).
- The meaning comes from syntactic context:
  - `*` can be a pointer declarator, a dereference or a multiplication.
  - `&` can be address-of or bitwise AND.
  - `=` can be an initializer or an assignment.
  - `-`, `+`, `++` and `--` can be unary or binary, prefix or postfix.
  - Constants are converted to decimal. Library calls (printf buffering, malloc, free, strlen…) get notes.
- An identifier's explanation adds its current type, address and value from the current step. Addresses are labelled illustrative in Simulated mode.
- Tests: `tests/c-tokens.test.ts`, including the spec's `int *ptr = &number;` and `*p = *p * 2;`.

**Expression micro-steps (§5/§15, integer arithmetic only)** — `lib/expr-steps.ts`
- For `[int] x = expression;` made of int variables, constants, `+ - * / %`, unary minus and parentheses, "What happened" lists the steps: read a → 2, read b → 3, compute 2 + 3 → 5, … store 30 in result.
- Notes cover truncating division, signed overflow (undefined behaviour), and the fact that C does not specify which operand is evaluated first.
- The steps are shown **only if their result equals the value the program actually stored**. They are labelled explanatory, not the instructions gcc generates.
- Lines with calls, subscripts, pointers or unknown values get no breakdown.
- Tests: `tests/expr-steps.test.ts`, including agreement with the simulator.

**Example library (§20, partial)**
- 13 examples, grouped by level in the picker. Each shows whether it needs the execution service.
- The strip above the code shows the title, what the example shows, the expected output, a challenge and a link to the lesson.
- Not yet listed per example: an explicit objective and prerequisites.

**Already present before this upgrade (kept)**
- Step into, over and out; breakpoints, watchpoints, reverse continue and the timeline.
- Variables, byte-level memory, pointer diagram, address space, heap and call stack views.
- Real mode only:
  - registers and disassembly (`Registers / Asm`)
  - system call trace
  - build information, gcc warnings with explanations (Phase 6)
  - AddressSanitizer (Docker isolation only)

## 3. Tests

| Suite | Result |
|---|---|
| `npm test` (unit, including the 4 new playground test files) | 1199 / 1199 pass |
| `npm run test:e2e:playground` (new: 13 browser checks of the fixes above) | 13 / 13 pass |
| `npm run test:e2e` with `WIDTHS=360,390,768,1024,1440,1920` | 1836 page loads (6 pages + every ready lesson at 360, 390, 768, 1024, 1440 and 1920 px, labs stepped at 1024 px): 0 failures |
| `npx tsc --noEmit -p .` | clean |

The same sweep also fixed three page-width overflows:
- a long CONFIG_DB key in an m16 quiz at 360 px
- the m13 skb button group at 768 and 1024 px
- the m9 signal table at 1024 px

## 4. Supported C

- **Simulated (in the browser):**
  - Types: `int`, `char`, `short`, `long`, `unsigned`, pointers, arrays, strings.
  - All integer operators; `if`, `while`, `do`, `for`, `switch`, `break`, `continue`, `return`; functions and recursion; globals and `static`.
  - Object-like `#define` and `#include` of standard headers.
  - Built-ins: `printf` (`%d %i %u %x %o %c %s %p`), `putchar`, `puts`, `strlen`, `abs`.
  - Not supported: `struct`, `union`, `enum`, `typedef`, `float` and `double`, function-like macros, `malloc` and `free`, `scanf`. The simulator reports these as compile errors that name the later lesson.
- **Real gcc:** full C17 as gcc 12 accepts it, any header, stdin, signals. Traced with gdb, limited to 4000 steps.

## 5. Limitations

- Addresses in Simulated mode are illustrative; Real mode shows the real ones.
- Micro-steps cover integer arithmetic assignments only. Token explanations work on one line at a time and know typedef names only when declared in the same file.
- The deployed site has no execution service until one is hosted (§6). Until then, Real mode replays recordings of the built-in examples only, not edited code.

## 6. Backend configuration

- On Vercel, set `B2H_EXEC_URL` (the service's https URL) and `B2H_EXEC_TOKEN` (the same token the service uses).
- The service is `exec-service/`. `exec-service/DEPLOY.md` describes both options:
  - **Option A:** a host with Docker (each run in a `b2h-sandbox` container).
  - **Option B:** the single image `exec-service/Dockerfile`, which isolates runs with bubblewrap. It needs a host that allows unprivileged user namespaces; `fly.toml.example` is included.
- Health check: `GET /health`.

## 7. Not implemented yet (largest first)

- Unified execution-event model (§23): the views still read snapshots directly.
- Multi-file projects (§19).
- Compile pipeline explorer from real artifacts (§9): preprocessed source, assembly, object and link map.
- Function call tree (§8) and control-/data-flow views (§16).
- Execution comparison (§22) and the guided playground (§21).
- Layout presets (beginner, developer, systems) (§2). The existing Beginner/Advanced switch remains.
- Multi-granularity stepping (§5): expression-level stepping as a step kind; micro-steps are shown, not stepped.
- stdlib explorer (§12) and kernel/hardware diagrams (§14) linked from the trace.
- Per-example objective and prerequisites (§20).
