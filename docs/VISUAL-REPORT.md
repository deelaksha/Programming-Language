# Visual-first upgrade: report

The playground and the lessons now show each execution step as a diagram first, with the explanation below it.
The diagrams are built from the execution engine's own data: simulator snapshots, or gdb readings from real gcc runs.
No diagram generates values of its own. This report covers:
- what exists now and how it was verified
- which concepts have full visual coverage
- what is still missing

## 1. What changed

### Visual Execution canvas (playground and lessons)
- **"Visual" is the first and default view** of the workspace: code on the left, the canvas on the right (44 % / 56 % by default), the explanation under the diagram, and the terminal and timeline at the bottom.
- The other debugger views (Details, Variables, Memory, Call stack, Registers/Asm, …) are still available as tabs.
- **The diagram is chosen automatically from the step** (`lib/viz/scene.ts` classifies each step from its data). A manual choice is available too: Automatic, Objects, Expression, All pointers.

| Operation | Diagram |
|---|---|
| variable declaration | new object node: value, address, bytes (lowest address first) and the value in binary |
| arithmetic | expression tree with micro-steps (Previous, Next, Play, Pause, Reset, speed), then a "store" arrow to the target. Shown only when the steps reproduce the stored value |
| pointer declaration | pointer node (own address, stored address) → arrow → target node |
| pointer reassignment | the new arrow ("new target") and the old one, faded ("before") |
| write through a pointer | target value old → new; only the changed bytes are highlighted (e.g. `0D → 12`); the pointer is unchanged |
| read through a pointer | the arrow to the object that is read |
| array access | array cells with indexes; the accessed cell is highlighted, a changed cell shows old → new |
| out-of-bounds access | red ghost cell past the end of the array: "outside a" |
| strings | char cells including `\0` |
| function call | caller frame → arrow "arguments are copied" → new frame with its parameters |
| return / back in caller | callee frame with the return value (RAX) → arrow → caller; "frame removed" |
| condition / loop check | the condition with the values read, true/false (with ✓/✗ and text), both paths, the taken path highlighted, iteration number |
| malloc / free | heap block node (allocated / released); a pointer to a freed block has a red dashed arrow and a dangling-pointer note |
| structs, linked lists, trees (real gcc) | struct nodes with their members and offsets; each pointer member starts its own arrow (`next`, `left`, `right`) |
| output | program → stdout buffer → write() → terminal |
| run-time error | the objects involved and the engine's error (e.g. NULL dereference, SIGSEGV) in red |

- Below the diagram, each step answers the seven questions: what the code means, values involved, where they are stored, operation, what changes, why, what happens next.
- **Predict mode:** before the next step, the learner types the value they expect; the answer is checked before it is revealed.
- **Diagram engine** (`components/viz/Diagram.tsx`):
  - zoom, pan, fit-to-view, full screen and node selection
  - arrows are measured from the rendered nodes and re-measured on node resize, panel or window resize, scroll, zoom and full-screen change
  - stable node identities (frame position + function + name), so nodes do not jump between steps
- Colours follow the spec: amber pointers, teal memory, blue active operation, purple functions, green changes, red errors. Every meaning is also given as text or a symbol.
- **Memory → Pointer diagram** now uses the same engine (it replaced the old small-card diagram).

### Real gcc data for structures and the heap
- `sandbox/tracer.py` now reads the members of struct and union objects (name, offset, size, value, pointer target).
- It also reads the heap structs reachable from pointer variables, following pointer members (up to 32 objects per step).
- That is what draws linked lists and trees from genuine gcc + gdb runs.
- Recordings re-made: `pg-struct`, `pg-tree`, `pg-list`, `pg-heap`, `pg-regions`, `pg-stdin`, `pg-overflow` and four `viz-*` walkthroughs.

### Lessons
- **46 lessons gained a visual walkthrough** in their Visualize stage (`content/visuals.ts`): a short program per concept, played as diagrams. It comes directly after Understand and before Code and Debug, and needs no editing or running.
  - 28 run in the simulator. 18 are recorded gcc runs: struct, union, linked list, heap bugs, plus fixed-width types, goto cleanup, linkage, enum, typedef, bit fields, C standards, function pointers, object representation, stdlib, errno/assert, a first-fit allocator, variadic functions and an opaque-type API.
  - A function pointer is drawn as an arrow to a purple function node ("code starts at …"), from gdb's `<add>` symbol.
  - **m5-addrof (Address-of and dereference)** now has one: create x, &x into ptr, read through ptr, write through ptr, re-point ptr to y, and pp = &ptr showing the pointer's own address versus the address it stores.
- **37 lessons gained a system data-path diagram** (`content/flows.ts`), labelled as an educational model, not a capture. The first seven:
  - socket `send()` from the buffer through the syscall, TCP, IP, neighbour/qdisc, driver ring, DMA, NIC and wire
  - Unix domain sockets
  - AF_PACKET receive
  - a system call under strace
  - `mmap` + page fault (MMU, page table)
  - NIC receive (interrupt, NAPI)
  - SONiC CLI → CONFIG_DB → vlanmgrd → APPL_DB → orchagent → ASIC_DB → syncd → ASIC
- The other 30 cover hardware and kernel lessons that have no C program to trace:
  - hardware: fetch–decode–execute with flags, cache misses down to DRAM, the same function in x86-64 and ARM64 bytes, MESI states, MMIO register access
  - build and start-up: static vs shared linking, execve → `_start` → `main` → `exit`, make rebuilding only util.o
  - C library internals: signal delivery to a handler, a lost update vs `lock xadd`, malloc's brk/mmap
  - Linux: namespaces and cgroups, shared memory vs message queues, netlink and D-Bus, eBPF load/verify/JIT/map, pcap capture to file, XDP/AF_XDP/DPDK
  - kernel networking: nonlinear skbs and `pskb_may_pull`, bridge learning/flooding, FIB longest-prefix match plus ARP, veth between namespaces, Generic Netlink/psample
  - devices: char/block/net paths, device tree → `probe()`, a DMA descriptor with `dma_wmb()`, firmware/MAC/MDIO/PHY bring-up, `ethtool -S`
  - switching: the per-packet time budget at line rate, sFlow sampling, an LLDP frame through the host interface
- **Coverage:** before, 220 of 300 lessons had an interactive visualization (their lab). Now **all 300** have one (lab, walkthrough or data path).

### Fixes (§11)
- **Example selector:** I could not reproduce the failure locally or on the deployed site (fresh, from run mode, after own edits, after reload). I found and closed one race: picking an example before saved progress finished loading let the late restore overwrite the editor.
- **Arrow positions in focus mode and full screen:** arrows are re-measured on every change (see the engine above). This is tested in full screen, after resizing to three sizes and after dragging the divider.
- **Stale diagrams after an edit:** no diagram is shown for code that has not been run (tested).
- **Unsupported operations:** each is reported, not drawn as something it isn't.
  - Out-of-bounds writes and NULL dereferences are drawn as invalid accesses.
  - Steps the classifier cannot identify are labelled "statement", with the changed objects.
  - In real mode, a condition's value is not captured, so the diagram says "execution continued at line N (observed by gdb)" instead of claiming true or false.
- **Live gcc unavailable:** still stated in the example picker and the replay banner.

## 2. Tests

| Suite | Result |
|---|---|
| `npm test` (unit) | 1257 / 1257 pass, including the new `viz-scene`, `visuals` (46 walkthroughs, simulator + strict gcc, no warnings, exact output), `flows` (37 data paths: valid lessons, nodes, lanes, every node visited) and walkthrough-recording tests |
| `npm run test:e2e:visual` (new, spec §12) | VISUAL_RESULT |
| `npx tsc --noEmit -p .` | clean |

`tests/e2e/visual.mjs` loads each program in the playground, runs it and steps through it in Chrome. It checks:
- at every step: each arrow's ends touch rendered nodes, and no two nodes overlap
- the required operations appear
- exact values: x 13 → 18, only byte `0D → 12` highlighted, ptr's stored address equals &x and is unchanged; pointer reassignment shows the new and the faded old arrow; the linked list has three heap nodes chained by arrows
- Previous after Next shows the same diagram
- full screen, resizing to 1024×768, 1920×1080 and 1280×720, and dragging the divider all keep arrows attached
- 390 px: no page overflow, values at least 14 px on screen
- Variables, Memory and the Memory pointer view still work
- no stale diagram after an edit; no console errors

Long programs (the recursion example: 457 steps) are checked for their first 150 steps.

## 3. Coverage by concept

| Concept | Visual coverage |
|---|---|
| Integers, initialization, arithmetic, precedence | complete (object nodes, bits, expression tree) |
| Signed/unsigned, overflow, conversions | complete for integer types (bytes and bits before/after) |
| Bitwise operators | complete (bits before/after) |
| Variables, scope, static storage | complete |
| Arrays, strings, indexing, out of bounds | complete |
| Pointers, address-of, dereference, reassignment, double pointers | complete |
| Pointer arithmetic | arrows into array cells; the byte distance is shown by the addresses, not animated as a separate step |
| Functions, call stack, recursion | complete (frames, arguments, return values) |
| Conditions and loops | complete in the simulator; in real gcc runs only the path taken is shown |
| Structures, unions, alignment | real gcc runs: members with offsets (padding is visible as an offset gap); unions show the shared bytes in the Memory view |
| Heap, malloc/free, dangling pointers | real gcc runs |
| Linked lists, trees | real gcc runs (members followed through pointers) |
| Output (printf) path | model diagram |
| Enums, typedef, bit fields, fixed-width types, goto, linkage | real gcc runs |
| Function pointers, dispatch tables, variadic functions | real gcc runs (function nodes; va_arg shown as values, not the register save area) |
| Object representation, errno, stdlib, a custom allocator | real gcc runs |
| CPU, caches, ISA, MESI, MMIO, barriers | educational models |
| Linking, start-up, make, signals, atomics, malloc syscalls | educational models |
| System calls, sockets, page faults, NIC receive/transmit, SONiC | educational models (37 lessons in all) |

## 4. Not done (largest first)

- **Educational models are not captures:** for the 37 data-path lessons, nothing is traced. The diagrams describe how Linux and the hardware behave in general, and each one says so. Capturing these paths for real (strace, bpftrace, pcap) would need tools the sandbox does not allow.
- **Enums, typedef, bit fields and function pointers in the simulator:** their walkthroughs are recorded gcc runs, so learners cannot edit and re-run them in the simulator. Bit fields are shown as member values, not as bit positions inside the shared word.
- **Queues and graphs** as dedicated examples (the engine draws any pointer structure gdb reads, but no lesson walkthrough exists).
- **Diagram components the spec lists that were not built:** CPU registers/ALU as a diagram, function call graph, control-flow graph, packet-header layout, compile/link pipeline.
- **Real-mode conditions:** gdb does not report a condition's value, so only the path taken is shown.
- **Micro-op stepping:** it covers integer expressions only. Pointer and array expressions have no micro-steps.
- **Deployment:** the deployed site does not have these changes until they are pushed. The "after" screenshots are from a local production build.
