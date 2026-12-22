import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 12, status: 'ready' });

// m12-symbols split into two parts: Symbol -> Export. Programs are user-space MODELS. provider.c and
// consumer.c were built here against the 7.0.0-43-generic headers (gcc 13.3, never loaded); nm, readelf,
// modinfo and Module.symvers output below is from those builds. Loader behaviour was checked in mainline
// v6.6 kernel/module/main.c; export macros in the 7.0 include/linux/export.h.
export const parts: Lesson[] = [
  L({
    id: 'm12-symbols.1', title: 'Symbol: names, addresses and kallsyms',
    summary: 'A symbol is a named function or variable. A module lists the symbols it needs as undefined, and the kernel keeps a table of all its own symbols in kallsyms.',
    prerequisites: ['m12-init-printk', 'm3-linkage'],
    intro: [
      "A **symbol** is the name of a function or global variable in an object file, together with the address it will have once linked. The tool **nm** lists them with a one-letter type: `T` is code defined in this file, `t` the same but local (static). An **undefined symbol (U)** is a name the file uses but does not contain: an IOU the loader must pay.",
      "A module uses kernel functions like `_printk` without containing them. Built here against the 7.0 headers, `nm consumer.ko` lists four undefined symbols: `U __fentry__`, `U _printk`, `U __x86_return_thunk` and `U b2h_add`. **When the module is loaded, the kernel's module loader must find an address for each one**, much as the dynamic linker does for a user program.",
      "The kernel keeps a table of all its own symbols, called **kallsyms**, readable in `/proc/kallsyms`. It exists for debugging. It is how a crash report can print `buggy_init+0x15/0x30` (the symbol, the offset into it, and its size) instead of a raw address. On the course machine it has 271,694 lines.",
      "Kernel addresses are sensitive: knowing them helps an attacker. The sysctl **kptr_restrict** controls who sees them. Set to 1, as on the course machine (`/proc/sys/kernel/kptr_restrict`), a normal user reading /proc/kallsyms sees every address as `0000000000000000`. Only a process with CAP_SYSLOG (root) sees the real ones.",
    ],
    terms: [
      { term: 'Symbol', meaning: 'A named function or variable in an object file, with an address once linked.' },
      { term: 'Undefined symbol (U)', meaning: 'A name the object uses but does not define. It must be resolved at link or load time.' },
      { term: 'nm', meaning: 'A tool that lists an object file\'s symbols with their type letters and values.' },
      { term: 'kallsyms', meaning: 'The kernel\'s table of all its symbols, used for backtraces. Readable in /proc/kallsyms.' },
      { term: 'kptr_restrict', meaning: 'A sysctl that hides kernel addresses from unprivileged readers: with 1, they see zeros unless they have CAP_SYSLOG.' },
    ],
    program: { code: "#include <stdio.h>\n\n// A user-space model of kallsyms: symbols sorted by start address (example\n// values). An address is printed as name+offset/size, the way an Oops does.\nstruct sym { unsigned long addr; const char *name; };\n\nstruct sym table[] = {\n    {0x1000, \"hello_init\"}, {0x1040, \"buggy_init\"}, {0x1070, \"hello_exit\"},\n    {0x1090, \"_end\"},                   // marks where the last symbol ends\n};\nint nsyms = 4;\n\nvoid print_sym(unsigned long addr) {\n    for (int i = 0; i < nsyms - 1; i++) {\n        if (addr >= table[i].addr && addr < table[i + 1].addr) {\n            printf(\"0x%lx is %s+0x%lx/0x%lx\\n\", addr, table[i].name,\n                   addr - table[i].addr, table[i + 1].addr - table[i].addr);\n            return;\n        }\n    }\n    printf(\"0x%lx is not in the table\\n\", addr);\n}\n\nint main(void) {\n    print_sym(0x1055);\n    print_sym(0x1070);\n    print_sym(0x2000);\n    return 0;\n}\n", note: 'A user-space model of a kallsyms lookup with example addresses. The table is sorted by start address, so each symbol ends where the next one begins (_end marks the end of the last). Step print_sym(0x1055): the loop finds the entry whose range contains the address and prints name+offset/size, the format a kernel backtrace uses.' },
    internals: [
      "**Build.** kallsyms is built into the kernel image at build time: a compressed list of names and their addresses, sorted by address. The course machine's kernel has CONFIG_KALLSYMS_ALL=y, so data symbols are listed too, not only functions. Loaded modules add their own symbols, which /proc/kallsyms shows with the module name in brackets.",
      "**Look up.** Looking up an address is a binary search for the last symbol that starts at or below it. printk's `%pS` conversion uses this lookup to print a code address as symbol+offset/size, which is what makes an Oops backtrace readable.",
      "**Hide.** Details (optional): kptr_restrict also affects `%pK` in printk, which prints a kernel pointer as zeros to unprivileged readers. Setting kptr_restrict to 2 hides addresses even from root.",
    ],
    experiments: [
      "Example 1: in `nm consumer.ko` (built here) the lines `0000000000000010 t consumer_init` and `0000000000000010 T init_module` are code the module defines. module_init made init_module an alias at the same address. `U _printk` is printk, which it calls but does not contain. The U entries are what the loader must resolve.",
      "Example 2: `head -3 /proc/kallsyms` as a normal user on the course machine prints lines like `0000000000000000 T _stext`. The name and type are real, but kptr_restrict 1 replaced the address with zeros.",
      "Example 3: a symbol starts at 0x1040 and the next at 0x1070. The address 0x1055 lies 0x15 bytes into it, and the symbol is 0x30 bytes long, so it prints as `buggy_init+0x15/0x30`.",
      "In the program, add a call print_sym(0x108f). Predict its line, then run it.",
    ],
    debug: {
      brief: "A kallsyms-style lookup prints 0x1070, the first instruction of hello_exit, as `buggy_init+0x30`.",
      code: "#include <stdio.h>\n\n// A user-space model of kallsyms lookup (example addresses).\nstruct sym { unsigned long addr; const char *name; };\n\nstruct sym table[] = {\n    {0x1000, \"hello_init\"}, {0x1040, \"buggy_init\"}, {0x1070, \"hello_exit\"},\n    {0x1090, \"_end\"},\n};\nint nsyms = 4;\n\nvoid print_sym(unsigned long addr) {\n    for (int i = 0; i < nsyms - 1; i++) {\n        if (addr >= table[i].addr && addr <= table[i + 1].addr) {\n            printf(\"0x%lx is %s+0x%lx\\n\", addr, table[i].name, addr - table[i].addr);\n            return;\n        }\n    }\n    printf(\"0x%lx is not in the table\\n\", addr);\n}\n\nint main(void) {\n    print_sym(0x1070);                  // the first instruction of hello_exit\n    return 0;\n}\n",
      hint: "buggy_init covers 0x1040 up to, but not including, which address?",
      rootCause: "The range test uses `addr <= table[i + 1].addr`, so the first address of the next symbol also matches the previous one. buggy_init's range is 0x1040 to 0x106f; 0x1070 belongs to hello_exit.",
      fix: "Use a half-open range: `addr >= table[i].addr && addr < table[i + 1].addr`.",
    },
    quiz: [
      { q: "`nm consumer.ko` shows `U b2h_add`. What does U mean?", options: ["Undefined here: must be resolved when the module is loaded", "Unused", "Unsigned", "User-space symbol"], answer: 0, explain: "U marks a symbol the object uses but does not define." },
      { q: "On the course machine (kptr_restrict = 1), what does a normal user see in the address column of /proc/kallsyms?", options: ["All zeros", "The real addresses", "Nothing: the file cannot be opened", "Random addresses that change on every read"], answer: 0, explain: "The file is readable, and names and types are shown, but kptr_restrict 1 replaces the addresses with zeros for readers without CAP_SYSLOG." },
      { q: "A backtrace line reads `buggy_init+0x15/0x30`. What is 0x30?", options: ["The size of buggy_init in bytes", "The offset into buggy_init", "The line number", "The CPU number"], answer: 0, explain: "The format is symbol+offset/size: 0x15 bytes into a function that is 0x30 bytes long." },
    ],
    practical: { task: "Which file in /proc lists all kernel symbols? (full path)", accept: ['/proc/kallsyms', 'proc/kallsyms'], hint: "Its name is the table's name.", explain: "/proc/kallsyms." },
  }),

  L({
    id: 'm12-symbols.2', title: 'Export: EXPORT_SYMBOL and EXPORT_SYMBOL_GPL',
    summary: 'A module can link only to exported symbols. EXPORT_SYMBOL_GPL restricts a symbol to GPL-compatible modules, and exports between modules create dependencies.',
    prerequisites: ['m12-symbols.1'],
    intro: [
      "The loader does not let a module link to just any kernel symbol from kallsyms. **It resolves undefined symbols only against exported symbols.** A function is exported with **EXPORT_SYMBOL** (`EXPORT_SYMBOL(name)`) or `EXPORT_SYMBOL_GPL(name)` right after its definition. Being non-static (external linkage, m3-linkage) is not enough. Exports are the public counter of the kernel: a deliberate, much smaller set that modules may use.\nFrom provider.c (kernel code, built here against the Linux 7.0 headers, not loaded):\n```\nint b2h_add(int a, int b)\n{\n\treturn a + b;\n}\nEXPORT_SYMBOL_GPL(b2h_add);           /* only GPL-compatible modules may link to it */\n```",
      "**EXPORT_SYMBOL_GPL** makes a symbol usable only by modules whose `MODULE_LICENSE` is GPL-compatible. EXPORT_SYMBOL makes it usable by any module. Many core kernel interfaces are GPL-only.",
      "The build step **modpost** checks every undefined symbol of a module against the known exports and writes them to **Module.symvers**. The real line produced here for provider is `0x09390960	b2h_add	provider	EXPORT_SYMBOL_GPL`. Its fields are a checksum of the function's prototype, the name, the owner and the export type. That checksum is **modversions (CRC)**: it catches a module built against different headers. Exports can also carry a **symbol namespace**, a group name that users must import.",
      "Modules can export symbols too, which creates **dependencies**. consumer.ko calls b2h_add, so provider.ko must be loaded first; `modinfo -F depends consumer.ko` prints `provider`. While consumer is loaded, provider is in use and rmmod refuses to remove it.",
    ],
    terms: [
      { term: 'EXPORT_SYMBOL', meaning: 'Makes a kernel or module symbol available to any loadable module.' },
      { term: 'EXPORT_SYMBOL_GPL', meaning: 'Makes a symbol available only to modules with a GPL-compatible license.' },
      { term: 'modpost', meaning: 'The build step that checks every undefined symbol of a module against the known exports.' },
      { term: 'Module.symvers', meaning: 'A build file listing every exported symbol with its CRC, owner and export type.' },
      { term: 'modversions (CRC)', meaning: 'With CONFIG_MODVERSIONS, a checksum of each exported prototype. A mismatch at load time means the module was built against different headers.' },
      { term: 'Symbol namespace', meaning: 'An optional group name on an export (EXPORT_SYMBOL_NS). Users must declare MODULE_IMPORT_NS to link to it.' },
    ],
    lab: { id: 'm12-lifecycle', props: { scenario: 'consumer-missing', listing: ['provider', 'consumer'] }, caption: 'Start with consumer.ko loaded while provider.ko is missing and watch symbol resolution fail. Then switch to "consumer.ko with provider.ko loaded" and "rmmod provider while consumer uses it" to see the dependency from both sides.' },
    program: { code: "#include <stdio.h>\n#include <string.h>\n\n// A user-space model of the module loader resolving undefined symbols against\n// the export table: vmlinux's exports plus those of every loaded module.\n// A non-GPL module does not even see GPL-only exports.\nstruct ksym { const char *name; const char *owner; int gpl_only; };\nstruct ksym table[4] = { {\"_printk\", \"vmlinux\", 0} };\nint nsyms = 1;\n\nint resolve(const char *mod, const char *sym, int mod_is_gpl) {\n    for (int i = 0; i < nsyms; i++)\n        if (strcmp(table[i].name, sym) == 0 && (mod_is_gpl || !table[i].gpl_only)) {\n            printf(\"%s: %s -> resolved in %s\\n\", mod, sym, table[i].owner);\n            return 0;\n        }\n    printf(\"%s: Unknown symbol %s (err -2)\\n\", mod, sym);\n    return -2;                          // -ENOENT: the load fails\n}\n\nint main(void) {\n    resolve(\"consumer\", \"b2h_add\", 1);            // provider.ko not loaded yet\n    struct ksym add = {\"b2h_add\", \"provider\", 1}; // insmod provider.ko:\n    table[nsyms++] = add;                         //   EXPORT_SYMBOL_GPL(b2h_add)\n    resolve(\"consumer\", \"b2h_add\", 1);\n    resolve(\"closed\", \"_printk\", 0);              // MODULE_LICENSE(\"Proprietary\")\n    resolve(\"closed\", \"b2h_add\", 0);\n    return 0;\n}\n", note: 'A user-space model of the loader\'s export table. Step resolve(): it searches the table by name, and a non-GPL module skips GPL-only entries, just as the real loader does not search GPL-only exports for it. Adding b2h_add to the table plays the part of insmod provider.ko.' },
    internals: [
      "**Export.** EXPORT_SYMBOL_GPL(b2h_add) produces several hidden symbols, visible with nm on provider.ko built here: `__ksymtab_b2h_add` (the table entry), `__kstrtab_b2h_add` (the name string), `__kstrtabns_b2h_add` (its namespace, empty here) and `__crc_b2h_add` (the checksum). readelf shows the entry in a section named `__ksymtab_gpl`.",
      "**Build check.** modpost checks at build time. Building a copy of consumer.c with `MODULE_LICENSE(\"Proprietary\")` here failed with `ERROR: modpost: GPL-incompatible module closed.ko uses GPL-only symbol 'b2h_add'`.",
      "**Load.** At load time the loader searches the kernel's export tables, then those of every loaded module. In kernel/module/main.c (v6.6) the GPL-only tables are skipped entirely when the module's license is not GPL-compatible. The symbol is simply not found, and the load fails with `Unknown symbol … (err -2)` (-ENOENT). With CONFIG_MODVERSIONS (set on the course machine) the CRC recorded in the module must also match the one in the export.",
      "**Namespaces.** Details (optional): exports can be grouped into **namespaces**. In the 7.0 headers `EXPORT_SYMBOL_NS_GPL(fn, \"MY_NS\")` takes the namespace as a string literal, and only modules that declare `MODULE_IMPORT_NS(\"MY_NS\")` may use the symbol. Since 5.7 `kallsyms_lookup_name()` is no longer exported, so a module cannot look up and call an arbitrary unexported function by name.",
    ],
    experiments: [
      "Example 1: provider.c has `EXPORT_SYMBOL_GPL(b2h_add);`. A module with `MODULE_LICENSE(\"GPL\")` that calls b2h_add builds, and loads once provider is loaded.",
      "Example 2: the same caller with `MODULE_LICENSE(\"Proprietary\")` fails at build time. modpost reports `GPL-incompatible module closed.ko uses GPL-only symbol 'b2h_add'`. Had b2h_add been exported with plain EXPORT_SYMBOL, it would have built.",
      "Example 3: `insmod consumer.ko` before provider.ko fails, and the loader logs `consumer: Unknown symbol b2h_add (err -2)`. `modprobe consumer` would load provider first, because depmod recorded the dependency.",
      "In the program, move the export of b2h_add above the first resolve call. Predict the first line of output.",
    ],
    debug: {
      brief: "A vendor builds a closed-source module that calls `b2h_add` from provider.ko, with `MODULE_LICENSE(\"Proprietary\")`. Built here against the 7.0 headers, the build fails with: `ERROR: modpost: GPL-incompatible module closed.ko uses GPL-only symbol 'b2h_add'`. The vendor's first idea is to remove the check from their build scripts.",
      hint: "Look at how provider.c exports b2h_add, and at what the loader does with the same information at load time.",
      rootCause: "b2h_add is exported with EXPORT_SYMBOL_GPL, which makes it available only to modules with a GPL-compatible license. modpost refuses at build time; even if the build were forced, the loader would not find the symbol for a non-GPL module at load time and would refuse to load it.",
      fix: "Either license the module under a GPL-compatible license, or use only interfaces exported with plain EXPORT_SYMBOL. Removing build checks does not change what the running kernel accepts.",
    },
    quiz: [
      { q: "A module defines `int helper(void)` (not static) but never exports it. Can another module call helper()?", options: ["No: only exported symbols are resolved for modules", "Yes, any global function can be called", "Only if both modules are GPL", "Only with modprobe"], answer: 0, explain: "The loader resolves against export tables only. External linkage inside the module is not enough." },
      { q: "consumer.ko is inserted with insmod before provider.ko. What happens?", options: ["Loading fails with Unknown symbol b2h_add", "It loads and b2h_add is NULL", "The kernel loads provider.ko automatically", "It loads, and crashes on the first call"], answer: 0, explain: "insmod resolves nothing by itself; the loader cannot find b2h_add and refuses the module. modprobe would have loaded provider first." },
      { q: "Which export makes a symbol usable by a module with MODULE_LICENSE(\"Proprietary\")?", options: ["EXPORT_SYMBOL", "EXPORT_SYMBOL_GPL", "Both", "Neither"], answer: 0, explain: "EXPORT_SYMBOL is open to any module; EXPORT_SYMBOL_GPL only to GPL-compatible ones." },
      { q: "What does the first field of the Module.symvers line `0x09390960 b2h_add provider EXPORT_SYMBOL_GPL` hold?", options: ["A checksum (CRC) of b2h_add's prototype", "b2h_add's address in memory", "The module's size", "provider's reference count"], answer: 0, explain: "With modversions, each export carries a CRC of its prototype, so a module built against different headers is detected." },
    ],
    practical: { task: "Which macro exports a symbol to GPL-compatible modules only?", accept: ['export_symbol_gpl', 'export_symbol_gpl()'], hint: "It is EXPORT_SYMBOL with a suffix.", explain: "EXPORT_SYMBOL_GPL." },
  }),
];
