# Binary to Hardware — Interactive C & Systems Programming Academy

An interactive laboratory that teaches how software works internally, from bits to C to (in later
stages) the kernel, drivers and switch ASICs. Built with Next.js 14 (App Router), React 18 and
TypeScript, with no other runtime dependencies.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # interpreter, binary-math and lesson-content tests (needs gcc for the differential tests)
npm run build && npm start
```

Requires Node 18.17+ (Next.js 14). The differential tests compile programs with the system `gcc`.

## Architecture

| Layer | Location | Notes |
|---|---|---|
| Curriculum content | `content/curriculum.ts`, `content/module1.ts`, `content/module3.ts` | All 16 modules. Built lessons are data (`Lesson` in `lib/lesson-types.ts`); unbuilt topics are listed as **planned** with their stage and are never shown as complete. |
| Lesson framework | `components/LessonView.tsx`, `app/learn/[id]` | One generic page renders the mandatory A–J sequence for every lesson. A new lesson only needs a data entry. |
| Simulation engine (C) | `lib/cinterp/` | A lexer/parser and tree-walking interpreter for a teaching subset of C17. Records a snapshot after every step. |
| Execution UI | `components/stepper/` | Reusable stepper: editor, breakpoints, watchpoints, step into/over/out, continue, back-to-breakpoint, autoplay with speed, timeline, and variables/memory/call-stack/changes/warnings panels. |
| Visualization labs | `components/labs/` | 15 Module 1 labs behind a registry (`components/labs/index.tsx`), referenced by id from lesson data. |
| Binary math | `lib/binary.ts` | Pure functions used by the labs; unit-tested. |
| Progress | `lib/progress.ts` | localStorage: completion, quiz results, bookmarks, notes, saved experiments, debug attempts, spaced repetition (1/3/7/16/35 days). |

## Stage 1 status

### Functional
- The complete curriculum navigation (16 modules) with search, bookmarks, completion indicators and capstone list.
- **Module 1 — Binary and digital fundamentals: all 17 lessons**, each with an interactive lab:
  signal thresholds, bit editor, place values, base converter with a division trace, an animated ripple-carry adder
  with CPU flags, signed/unsigned, two's complement, overflow wheel, ASCII/UTF-8, IEEE 754, endianness, logic gates,
  shifts, bit masks with field extraction, and an Ethernet EtherType/VLAN decoder.
- **Module 3 — C from absolute beginner: 20 lessons**: first program, variables/types/sizeof, printf formats,
  arithmetic, ++/--, comparison/logical operators, if/ternary, switch, **for, while/do-while, break/continue,
  nested loops**, functions, the call stack, scope/static/global, recursion, arrays, strings and strlen,
  integer promotions/overflow, and bitwise operators.
- Every built lesson has prerequisites, an introduction with a glossary of new terms, a lab and/or a stepped program,
  internals, experiments, a debugging challenge (runnable, with a gated root-cause reveal), prediction quizzes, and a
  practical answer that marks the lesson complete.
- Light/dark themes, reduced-motion support (OS setting or toggle), resizable code/inspector split, full-screen labs
  and stepper, and keyboard shortcuts (F10/F11/Shift+F11/F5, ←/→).

### Simulated (labeled "Simulation mode" in the UI)
- The C stepper is an **educational interpreter, not a CPU**. Its addresses are deterministic and **illustrative**
  (the stack starts near 0x7ffc0000, .data at 0x404000), and the UI labels them that way. The stack layout (locals in
  declaration order plus 16 bytes per frame for the return address and saved frame pointer) is a model; gcc chooses
  its own layout.
- Supported subset: integer types (char/short/int/long, unsigned, stdint.h, size_t), pointers, 1-D/2-D arrays,
  strings, all integer operators, if/switch/for/while/do-while/break/continue, functions, recursion,
  globals/statics/locals, const, object-like `#define`, and printf/putchar/puts/strlen/abs.
- UB is shown as typical hardware behavior (two's-complement wrap) **and** flagged with a warning; compiled programs
  may behave differently. The simulator also detects out-of-bounds indexing, uninitialized reads, dangling pointers,
  writes to .rodata, NULL dereference, division by zero, a missing return, printf argument mismatches, runaway
  recursion (120 frames) and infinite loops (3000 steps).
- "Previous step" replays recorded snapshots; it does not reverse-execute anything.
- The Registers/Assembly panel (shown when "Advanced panels" is on) states that this data is unavailable in simulation
  mode, rather than inventing it.

### Verified
- `npm test` (120 tests): every lesson program is run in the simulator **and** compiled with gcc, and the outputs must
  match byte for byte (programs that print `%p` addresses are excluded). There are also interpreter semantics tests and
  binary-math tests.
- A headless-Chrome check of all 37 lesson pages, stepper controls (step over/into/out, breakpoints, continue), a
  debugging challenge hitting the step limit, practical completion, the adder flags, the playground and the theme
  toggle, with zero console errors.

### Not built yet (planned)
- **Stage 2:** Real C execution mode: gcc/clang in an isolated container (non-root, CPU/memory/pid/time/output
  limits, no network, disposable), GDB/MI for real registers, frames and disassembly, strace, a WebSocket stream, and a
  Monaco editor with multiple files. Plus Module 2 (architecture) and the remaining Module 3 topics (struct, union,
  enum, typedef, goto, volatile, restrict, UB taxonomy, standards differences).
- **Stage 3:** Modules 4–10 (toolchain/ELF, pointers and heap, libc internals, data structures, OS, system
  programming, debugging tools).
- **Stage 4:** Module 11 networking and the packet builder.
- **Stage 5:** QEMU/KVM kernel labs (Modules 12–13).
- **Stage 6:** Driver/DMA/descriptor-ring simulators, the switch-ASIC simulator and SONiC tracing (Modules 14–16).
- Server-side persistence of progress (currently in the browser only) and the 11 capstone projects.

## Adding a lesson
Add an entry to a module file in `content/` that follows `Lesson` in `lib/lesson-types.ts`. Reference a lab by id, or
give a `program` that runs in the stepper. `npm test` then checks that the lesson's structure is complete, that its
prerequisites exist, and that its program's output matches gcc.
