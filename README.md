# Binary to Hardware — Interactive C & Systems Programming Academy

An interactive laboratory that teaches how software works internally, from bits to C to (in later
stages) the kernel, drivers and switch ASICs. Built with Next.js 14 (App Router), React 18 and
TypeScript, with no other runtime dependencies.

```bash
npm install
npm run sandbox:build   # optional: Docker image for Real C execution mode (gcc 12, gdb 13, strace)
npm run dev             # http://localhost:3000
npm test                # unit, content, recording and execution-service tests (needs gcc; Docker for the live runs)
npm run build && npm start
npm run test:e2e        # real-browser sweep of every lesson (B2H_URL, CHROME); then npm run audit
```

Requires Node 18.17+ (Next.js 14). Real C execution runs in a separate **execution service**
(`exec-service/`) on a VM with Docker; the web app reaches it through `B2H_EXEC_URL` and `B2H_EXEC_TOKEN`.
In development, `next dev` uses Docker on the same machine if the image exists. Serverless hosts such as Vercel
cannot run Docker, so without the service the site says **Execution service unavailable** and replays genuine
**recorded runs** of the unmodified Real-only lesson programs (`public/recorded/`). Setup, security model and
verification: [exec-service/DEPLOY.md](exec-service/DEPLOY.md). Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Lesson audit: [docs/LESSON-AUDIT.md](docs/LESSON-AUDIT.md). Phase 5 report: [docs/PHASE5-REPORT.md](docs/PHASE5-REPORT.md).

## Architecture

| Layer | Location | Notes |
|---|---|---|
| Curriculum content | `content/curriculum.ts`, `content/module1.ts`, `content/module3.ts`, `content/module3b.ts`, `content/module7a.ts` / `module7rec.ts` / `module7b.ts` / `module7c.ts` (recursion and data structures), `content/paths.ts` | All 16 modules, grouped into 6 learning paths for navigation. Built lessons are data (`Lesson` in `lib/lesson-types.ts`); unbuilt topics are listed as **planned**. |
| Courses | `content/courses.ts`, `app/learn`, `app/courses/[id]`, `components/CourseView.tsx` | The lessons regrouped into 15 courses (binary, logic, architecture, C, memory and pointers, standard library, data structures, compilation, OS, system calls, debugging, networking, kernel, drivers, ASIC/SONiC); every lesson is in exactly one (`tests/courses.test.ts`). Previous/next follow course order. |
| Lesson framework | `components/LessonView.tsx`, `app/learn/[id]` | One continuous page per lesson: The idea → See it (visualization) → Run it step by step → What happens inside (with an optional Deep dive) → Try it yourself → Find the bug → Check your understanding → Summary. Heavy panels load lazily. An "On this page" rail on wide screens; "one section at a time" is a setting. |
| Home, My Learning | `components/HomeView.tsx`, `app/my`, `components/MyLearningView.tsx` | A tutorial-first home (search, start/continue, a live `int result = a op b;` example computed by the simulator, the courses). Progress, study plan and review live in My Learning. |
| Reference | `content/reference/`, `app/reference`, `app/reference/[id]` | 223 entries: C keywords, operators, data types, printf/scanf format specifiers, stdio/stdlib/string functions, Linux system calls. Each has syntax, explanation, examples, behavior and mistakes. Every example is compiled with `gcc -std=c17 -Wall -Wextra` and its output checked in `tests/reference.test.ts`. |
| Practice | `app/practice`, `lib/practice.ts`, `components/PracticeCards.tsx` | The lessons' quiz, debugging and practical exercises by kind (output prediction, memory, bits, find the bug, practical, systems, concepts), course and level, plus every laboratory. |
| Design system | `app/globals.css`, `components/ui/Icon.tsx` | Tokens for both themes (surfaces, text, semantic, data/CPU, terminal, syntax, visualization colors; type scale; 4–48 px spacing; radii; motion durations, all zero under reduced motion), checked for WCAG AA contrast; button, tooltip (`data-tip`), popover and toast styles; Lucide icons behind one `Icon` component; Inter + JetBrains Mono via `next/font`. |
| App shell | `components/Shell.tsx` | Top navigation (Learn, Reference, Practice, Playground, My Learning); on lesson pages a sidebar with only the current course, a course switcher, a filter and collapsible groups (drawer on < 1024 px); search over lessons and the reference (Ctrl+K or /); settings (theme — light by default, a saved choice is kept — workspace mode, lesson layout, motion). |
| Simulation engine (C) | `lib/cinterp/` | Lexer/parser and tree-walking interpreter for a teaching subset of C17. Records a snapshot after every step. |
| Real execution | `sandbox/`, `exec-service/`, `lib/real/`, `app/api/run/route.ts` | gcc + gdb + strace in a disposable Docker container per run, started by the execution service (`exec-service/server.mjs`: token auth, rate limits, health, cancellation). `/api/run` forwards to it (or to local Docker in development) and reports `{available, backend, reason}`. The gdb Python tracer emits JSON that `lib/real/adapt.ts` turns into the same snapshots the panels use. Recorded runs: `scripts/record-runs.ts`, `lib/real/recorded.ts`. |
| Laboratories catalogue | `app/labs`, `components/LabsView.tsx` | All 220 labs by topic, with search, difficulty, execution, progress and bookmark filters, recently used labs and incremental loading; each opens inside its lesson. |
| Execution workspace | `components/stepper/` | Editor, breakpoints, watchpoints, step into/over/out, continue, reverse-continue, autoplay, timeline, live "line → values → memory → output" strip, and variables/memory/call-stack/changes/warnings/statistics panels; registers + disassembly, system calls and build output in Real mode. Beginner mode shows Run / Previous / Next / Play / Reset; Advanced shows the full debugger. |
| Visualization labs | `components/labs/` | 15 Module 1 labs and 12 Module 7 labs behind a registry, referenced by id from lesson data. |
| Data-structure tracers | `lib/ds/`, `components/labs/ds/` | Pure step generators (recursion call stack and call tree, stack/queue/deque/ring buffer, dynamic array, linked lists, hash tables, BST/AVL/traversals, heap, trie, graphs with BFS/DFS/Dijkstra/topological sort, union-find/Kruskal, bitset/Bloom filter). Each step is a full snapshot, so labs step backward as well as forward; tested in `tests/ds*.test.ts`. |
| Progress | `lib/progress.ts` | localStorage (`b2h-progress-v1`): completion, quiz results, bookmarks, notes, saved code, debug attempts, spaced repetition, recently visited lessons, settings. |
| Interface preferences | `lib/ui-prefs.ts`, `lib/toast.ts` | Separate localStorage key (`b2h-ui-v1`): sidebar collapsed and width (260–360 px, drag or arrow keys on its edge), expanded modules, workspace split, inspector/terminal collapsed, word wrap. Notifications are announced through an `aria-live` region. |
| Systems visualization framework | `components/viz/Flow.tsx` | Reusable node/edge diagram with highlighted operations, a value travelling along an edge (static under reduced motion), byte strips with before/after values, and phase bars. Used by the conceptual CPU lab (`lib/viz/cpu.ts`: three real gcc instructions, fetch → decode → address → execute → write-back) and the compilation pipeline lab (`content/pipeline.ts`: real gcc 13.3 / ld 2.42 output for every stage, with a source-line → assembly map). |
| Memory and call-stack inspectors | `components/stepper/MemoryView.tsx`, `components/stepper/CallStackView.tsx` | Byte map (one cell per byte, hex/bin/dec/ASCII, changed bytes with old → new, unused gaps, select a variable to see its range), pointer diagram (arrows to the object an address falls in; NULL, uninitialized and unknown targets are labelled, not guessed), and a graphical call stack (frames pushed/popped per step, select any frame). Inspector tabs: What happened / Variables / Memory, everything else under More. |
| Curriculum overview | `app/curriculum`, `components/CurriculumView.tsx` | All 16 modules by path, available lessons as links, planned topics marked planned. |
| Lab controls | `components/labs/common.tsx` | Shared lab frame (objective, real/simulated label, full screen) and step controls (reset, previous, play/pause, next, jump to result, 0.5×/1×/2× speed) with a live step explanation. |

## Real C execution — security model
Student code never runs on the web host. The execution service validates the request (C standard allow-list, source ≤ 64 KiB,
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
- **All 16 modules, 300 lessons**, every one with the full A–J sequence (intro, terms, lab and/or stepped program,
  internals, experiments, debugging challenge, quiz, practical task):

  | Module | Lessons | | Module | Lessons |
  |---|---|---|---|---|
  | 1 Binary and digital fundamentals | 17 | | 9 Linux system programming | 19 |
  | 2 Digital electronics and architecture | 17 | | 10 Debugging and performance | 11 |
  | 3 C from absolute beginner | 34 | | 11 Networking and sockets | 18 |
  | 4 Compilation, linking, ELF | 16 | | 12 Linux kernel programming | 15 |
  | 5 Memory, pointers, allocation | 19 | | 13 Linux networking internals | 16 |
  | 6 C library internals | 19 | | 14 Device drivers | 14 |
  | 7 Recursion, data structures, advanced C | 42 | | 15 Switch ASIC hardware | 16 |
  | 8 Operating system internals | 15 | | 16 SONiC end to end | 12 |
- **Labs**: the Module 1, data-structure and systems labs, plus 72 module labs in `components/labs/m<N>/` (logic in
  `lib/viz/m<N>*.ts`, unit-tested in `tests/m<N>-labs.test.ts`). Module labs are code-split: a lesson page loads only
  its module's lab chunk.
- Simulation and Real execution modes; dashboard (continue learning, progress, learning paths, recent, bookmarks,
  labs, review, playground); curriculum overview; spaced-repetition review; responsive layout (phone, tablet,
  desktop); dark/light themes; reduced motion; keyboard navigation and visible focus.
- Lesson text supports `inline code`, **bold**, line breaks, and multi-line listings (a fenced block, or consecutive
  lines that each hold one code span).

### Simulated or captured (always labeled)
- The C interpreter's addresses and stack layout are illustrative; it has no registers or assembly (the panel says so).
  It stores numbers as JavaScript doubles: a 64-bit result beyond ±2^53 stops the run with a message to use Real gcc.
- Labs are models of the mechanism unless they show captured data, and say which. Captured data (gcc/binutils
  output, `/proc`, sysfs, gdb sessions, sanitizer reports, strace, kernel-module builds) was recorded on an x86-64
  Ubuntu 24.04 VM (gcc 13.3, binutils 2.42, glibc 2.39, Linux 7.0) and names its tool versions; Real mode itself
  runs gcc 12.2 / glibc 2.36 in the sandbox.
- Kernel, driver, SAI and SONiC code cannot run in the sandbox: it is shown as labeled listings (kernel listings were
  compile-checked against the 7.0 headers, never loaded), and the runnable programs are user-space models.
- Tools not available on the capture machine (Valgrind, ltrace, cmake, cross compilers, clang, DPDK) or requiring
  root (perf, ftrace, bpftrace, raw sockets) are described without invented output.

### Verified
- `npm test`: simulator programs match gcc output byte for byte; Real-mode programs compile warning-free and run;
  each Real-mode debugging challenge produces the diagnostic or behavior its text describes; every lab id a lesson
  uses is registered; lab logic unit tests; the generated catalog is current.
- Every Real-mode program and debugging challenge was also run in the `b2h-sandbox:dev` image (gcc 12.2) against the
  same expectations.
- Headless Chrome: every lesson page at 1440 px (stages render, lab mounts and steps, no console errors) and 390 px
  (no horizontal overflow), plus the quiz retry flow, practical check, bookmarks, search, stepping, a Real-mode run
  and the mobile drawer.

### Not built yet (planned)
- See [docs/PHASE5-REPORT.md](docs/PHASE5-REPORT.md) (Not done yet): capstone projects, account sync, the network
  topology lab, the full SONiC implementation traces and debugging scenarios, live trace streaming, a multi-file editor.

## Adding a lesson
Add an entry to a module file in `content/` that follows `Lesson` in `lib/lesson-types.ts`. Reference a lab by id, or
give a `program` that runs in the stepper (set `realOnly: true` for C the simulator does not support). Real-mode
debugging challenges need an expectation in `tests/debug-m<N>.ts`. New module labs are named `m<N>-<name>` and
registered in `components/labs/m<N>/index.tsx`. Client components read lesson metadata from `content/catalog.ts`
(generated by `npm run gen:catalog`, which `dev`, `build` and `test` run first); full lessons are passed from the
server page. `npm test` then checks that the lesson's structure is complete, that its
prerequisites exist, and that its program's output matches gcc.
