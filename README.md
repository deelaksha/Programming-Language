# Binary to Hardware — Interactive C & Systems Programming Academy

An interactive laboratory that teaches how software works internally, from bits to C to (in later
stages) the kernel, drivers and switch ASICs. Built with Next.js 14 (App Router), React 18 and
TypeScript, with no other runtime dependencies.

```bash
npm install
npm run sandbox:build   # optional: Docker image for Real C execution mode (gcc 12, gdb 13, strace)
npm run dev             # http://localhost:3000
npm test                # interpreter, binary-math and lesson-content tests (needs gcc)
npm run build && npm start
```

Requires Node 18.17+ (Next.js 14). Real C execution needs Docker on the server and the `b2h-sandbox:dev` image;
without it the app works in simulation mode and the "Real gcc" button is disabled. (Vercel deployments have no
Docker, so the public site runs simulation only.)

## Architecture

| Layer | Location | Notes |
|---|---|---|
| Curriculum content | `content/curriculum.ts`, `content/module1.ts`, `content/module3.ts`, `content/module3b.ts`, `content/module7a.ts` / `module7rec.ts` / `module7b.ts` / `module7c.ts` (recursion and data structures), `content/paths.ts` | All 16 modules, grouped into 6 learning paths for navigation. Built lessons are data (`Lesson` in `lib/lesson-types.ts`); unbuilt topics are listed as **planned**. |
| Lesson framework | `components/LessonView.tsx`, `app/learn/[id]` | One generic page renders every lesson in stages: Understand → Visualize → Hands-on coding → Internals → Experiments → Debugging → Knowledge check, with a sticky stage bar (narrow screens) or an "On this page" rail (wide screens). |
| Design system | `app/globals.css`, `components/ui/Icon.tsx` | Tokens for both themes (surfaces, text, semantic, data/CPU, terminal, syntax, visualization colors; type scale; 4–48 px spacing; radii; motion durations, all zero under reduced motion), checked for WCAG AA contrast; button, tooltip (`data-tip`), popover and toast styles; Lucide icons behind one `Icon` component; Inter + JetBrains Mono via `next/font`. |
| App shell | `components/Shell.tsx` | Collapsible curriculum sidebar (drawer on < 1024 px), lesson search (Ctrl+K or /), settings (workspace mode, theme, motion). |
| Simulation engine (C) | `lib/cinterp/` | Lexer/parser and tree-walking interpreter for a teaching subset of C17. Records a snapshot after every step. |
| Real execution | `sandbox/`, `lib/real/`, `app/api/run/route.ts` | gcc + gdb + strace in a disposable Docker container per run; the gdb Python tracer emits JSON that `lib/real/adapt.ts` turns into the same snapshots the panels use. |
| Execution workspace | `components/stepper/` | Editor, breakpoints, watchpoints, step into/over/out, continue, reverse-continue, autoplay, timeline, live "line → values → memory → output" strip, and variables/memory/call-stack/changes/warnings/statistics panels; registers + disassembly, system calls and build output in Real mode. Beginner mode shows Run / Previous / Next / Play / Reset; Advanced shows the full debugger. |
| Visualization labs | `components/labs/` | 15 Module 1 labs and 12 Module 7 labs behind a registry, referenced by id from lesson data. |
| Data-structure tracers | `lib/ds/`, `components/labs/ds/` | Pure step generators (recursion call stack and call tree, stack/queue/deque/ring buffer, dynamic array, linked lists, hash tables, BST/AVL/traversals, heap, trie, graphs with BFS/DFS/Dijkstra/topological sort, union-find/Kruskal, bitset/Bloom filter). Each step is a full snapshot, so labs step backward as well as forward; tested in `tests/ds*.test.ts`. |
| Progress | `lib/progress.ts` | localStorage (`b2h-progress-v1`): completion, quiz results, bookmarks, notes, saved code, debug attempts, spaced repetition, recently visited lessons, settings. |
| Interface preferences | `lib/ui-prefs.ts`, `lib/toast.ts` | Separate localStorage key (`b2h-ui-v1`): sidebar collapsed, workspace split, inspector/terminal collapsed, word wrap. Notifications are announced through an `aria-live` region. |
| Lab controls | `components/labs/common.tsx` | Shared lab frame (objective, real/simulated label, full screen) and step controls (reset, previous, play/pause, next, jump to result, 0.5×/1×/2× speed) with a live step explanation. |

## Real C execution — security model
Student code never runs on the host. `app/api/run` validates the request (C standard allow-list, source ≤ 64 KiB,
stdin ≤ 4 KiB), allows at most 2 concurrent runs, and starts `docker run` with: `--network none`, `--read-only`
root filesystem, 16 MiB `/work` tmpfs, `--memory 256m` (no swap), `--cpus 1`, `--pids-limit 64`, `--cap-drop ALL`,
`--security-opt no-new-privileges`, user 10001 (non-root), no core dumps, 256 open files. Inside, the plain run is
killed after 5 s, gdb tracing stops at 1500 steps / 15 s (a single line that runs > 2 s is interrupted), and the
whole container is removed after 45 s. Leftover child processes (for example a fork loop) are killed before tracing.
Verified with: infinite loop, fork bomb, 3000-line output loop, segfault, compile error, network access, stdin,
ASan/UBSan.

Facts are never invented: addresses, registers, disassembly and system calls come from gdb/strace. ASLR cannot be
disabled inside the container, so addresses change between runs and the UI says so. gdb stops **before** the
highlighted line (the simulator snapshots **after** it); the UI labels each. stdout is made unbuffered for the trace
run so output appears at the step that produced it; the plain run (shown in "Build & run") uses normal buffering.

## Status

### Functional
- **Module 1 — all 17 lessons** with interactive labs.
- **Module 3 — 33 lessons**: the 20 simulator lessons (first program … bitwise) plus fixed-width types, precedence,
  conversions, goto cleanup, linkage, storage classes/qualifiers, enum, typedef, struct and alignment, union, bit
  fields, UB taxonomy with sanitizers, and C standards — the last 12 run in Real mode.
- Simulation and Real execution modes; dashboard (continue learning, progress, learning paths, recent, bookmarks,
  labs, review, playground); spaced-repetition review; responsive layout (phone, tablet, desktop); dark/light themes;
  reduced motion; keyboard navigation and visible focus.

### Simulated (always labeled)
- The C interpreter's addresses and stack layout are illustrative; it has no registers or assembly (the panel says so).
- Module 1 labs are deterministic models of the operations.

### Verified
- `npm test` (159 tests): simulator programs must match gcc output byte for byte; Real-mode lesson programs must
  compile warning-free and run; each Real-mode debugging challenge must produce the diagnostic or behavior its text
  describes.
- Headless Chrome: all 50 lesson pages (stages render, no horizontal overflow, open at the top), quiz retry flow,
  practical check, bookmarks, search, beginner stepping, a Real-mode run, the mobile drawer, and no overflow on phone
  width; zero console errors.

### Not built yet (planned)
- Module 3: escape sequences and literals in depth. Module 2 (architecture).
- Stage 3: Modules 4–10 (Module 7's recursion and data-structure lessons are built; its remaining advanced-C topics are planned). Stage 4: Module 11 networking. Stage 5: QEMU/KVM kernel labs (12–13).
  Stage 6: driver/DMA/ASIC simulators and SONiC tracing (14–16).
- Live streaming of long traces, a multi-file editor, server-side progress, and the 11 capstone projects.

## Adding a lesson
Add an entry to a module file in `content/` that follows `Lesson` in `lib/lesson-types.ts`. Reference a lab by id, or
give a `program` that runs in the stepper (set `realOnly: true` for C the simulator does not support). `npm test` then checks that the lesson's structure is complete, that its
prerequisites exist, and that its program's output matches gcc.
