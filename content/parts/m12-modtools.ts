import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 12, status: 'ready' });

// m12-modtools split into four parts: List modules -> Load by path -> Resolve dependencies -> Unload.
// Captured output (lsmod, /proc/modules, modules.dep, modprobe --show-depends, and the insmod/rmmod/modprobe errors
// a normal user gets) comes from the course machine: x86-64 Ubuntu 24.04, kernel 7.0.0-43-generic, kmod 31.
// Kernel behaviour was checked against kernel/module/main.c and kernel/module/procfs.c of mainline Linux v6.6,
// and tool behaviour against kmod v31 (tools/lsmod.c, tools/insmod.c, tools/rmmod.c, libkmod/libkmod-module.c).
// The programs are user-space models over fixed text: nothing is loaded or unloaded.
export const parts: Lesson[] = [
  L({
    id: 'm12-modtools.1', title: 'List modules: lsmod and /proc/modules',
    summary: 'lsmod lists the loaded modules. The kernel publishes that list in /proc/modules, one line per module.',
    prerequisites: ['m12-kconfig'],
    intro: [
      'A kernel module is a **.ko file** (kernel object): an ELF relocatable object, like a `.o` file, plus metadata. Loading one links its code into the running kernel, where it runs with full kernel privileges. The tools that list, load and unload modules come from the **kmod** package (version 31 on the course machine).',
      '**lsmod** lists the modules loaded now. Any user may run it. Four lines captured on the course machine (130 modules were loaded): `8021q 49152 0`, `garp 24576 1 8021q`, `mrp 24576 1 8021q`, `stp 12288 2 bridge,garp`. The columns are the module name, its size in bytes, its **reference count (Used by)**, and the loaded modules that use it. The reference count says how many users the module has. 8021q, the 802.1Q VLAN module, calls functions in garp and mrp, so they each have one user.',
      'The kernel publishes the same list as the text file **/proc/modules**. Each line has six fields: name, size, reference count, the users (comma-separated with a trailing comma, or `-` for none), the **module state** and the load address. For example: `garp 24576 1 8021q, Live 0x0000000000000000`.',
    ],
    terms: [
      { term: '.ko file', meaning: 'A kernel module: an ELF relocatable object with extra sections for metadata, exports and parameters.' },
      { term: 'kmod', meaning: 'The package that provides lsmod, insmod, rmmod, modprobe, modinfo and depmod on Linux.' },
      { term: 'lsmod', meaning: 'Prints the loaded modules with their size, use count and users.' },
      { term: '/proc/modules', meaning: 'A file the kernel generates when it is read: one line per loaded module.' },
      { term: 'Reference count (Used by)', meaning: 'How many users (other modules, open files) hold a module. It cannot be unloaded while this is non-zero.' },
      { term: 'Module state', meaning: 'Live (in use), Loading (its init function is running) or Unloading (being removed).' },
    ],
    program: {
      code: `#include <stdio.h>
#include <string.h>

// /proc/modules lines captured on the course machine.
// Fields: name size refcount users state address
static const char *proc[] = {"8021q 49152 0 - Live 0x0000000000000000",
    "garp 24576 1 8021q, Live 0x0000000000000000",
    "stp 12288 2 garp,bridge, Live 0x0000000000000000"};

int main(void) {
    printf("%-8s %6s  %s\\n", "Module", "Size", "Used by");
    for (int i = 0; i < 3; i++) {
        char name[32], users[64], state[16];
        unsigned long size;
        int refs;
        if (sscanf(proc[i], "%31s %lu %d %63s %15s", name, &size, &refs, users, state) != 5)
            continue;
        size_t len = strlen(users);
        if (strcmp(users, "-") == 0) users[0] = '\\0';             // "-": nobody uses it
        else if (users[len - 1] == ',') users[len - 1] = '\\0';    // drop the trailing comma
        printf("%-8s %6lu  %d %s (%s)\\n", name, size, refs, users, state);
    }
    return 0;
}
`,
      note: 'A model of lsmod over three fixed /proc/modules lines (the real ones change from machine to machine, so they are copied in). sscanf splits each line into its first five fields; the program then turns "-" into an empty Used by and removes the trailing comma. Step the second line and watch users change from "8021q," to "8021q".',
    },
    internals: [
      '**Generate.** The kernel builds /proc/modules each time it is read (kernel/module/procfs.c in Linux 6.6). Per module it prints: the name, the total size of its memory, the reference count, the users followed by commas (or `-`), the state as `Live`, `Loading` or `Unloading`, and the load address. A module that tainted the kernel gets a seventh field, such as `(OE)`.',
      '**Hide.** The address reads as 0x0000000000000000 for a reader not allowed to see kernel addresses, such as a normal user. That way the file does not leak the kernel\'s memory layout.',
      '**Format.** kmod 31\'s lsmod takes the module names and sizes from /proc/modules. But it reads the use count from `/sys/module/<name>/refcnt` and the users from the directory `/sys/module/<name>/holders/`. That is why the order of names can differ: /proc/modules lists stp\'s users as `garp,bridge,` while lsmod printed `bridge,garp`. On the course machine `/sys/module/8021q/initstate` contains `live` and `/sys/module/garp/refcnt` contains `1`.',
    ],
    experiments: [
      'Example 1: `8021q 49152 0 - Live 0x0000000000000000` reads: module 8021q, 49152 bytes, no users (`-`), state Live, address hidden. lsmod shows it as `8021q 49152 0` with an empty Used by.',
      'Example 2: `garp 24576 1 8021q, Live …` has refcount 1 because 8021q uses garp. The program removes the trailing comma and prints `garp      24576  1 8021q (Live)`.',
      'Example 3: `stp 12288 2 garp,bridge, Live …` has two users. bridge is the Ethernet bridging module. stp (spanning tree) is shared by both, and stays loaded as long as either is.',
      'Add the captured line "llc 16384 3 garp,bridge,stp, Live 0x0000000000000000" as a fourth entry, and predict its output line.',
    ],
    debug: {
      brief: 'A learner reads `/proc/modules` as a normal user, sees `Live 0x0000000000000000` at the end of every line, and concludes that all modules are loaded at address 0.',
      hint: 'Would the kernel want every user to know where its code sits in memory?',
      rootCause: 'The kernel prints a zero address to readers who are not allowed to see kernel addresses. Knowing where kernel code is loaded makes attacks easier, so the real address is hidden from a normal user. The modules are not at address 0.',
      fix: 'Treat the last field as hidden when it reads zero. Use the other fields (name, size, refcount, users, state), which are real for every reader.',
    },
    quiz: [
      { q: 'lsmod shows `garp 24576 1 8021q`. What does the 1 mean?', options: ['One user holds garp: the 8021q module', 'garp was loaded once', 'garp is version 1', 'garp uses one other module'], answer: 0, explain: 'The third column is the reference count, and Used by names the user: 8021q calls into garp.' },
      { q: 'Which file does the kernel generate with one line per loaded module?', options: ['/proc/modules', '/lib/modules/<release>/modules.dep', '/etc/modules', '/boot/config-<release>'], answer: 0, explain: '/proc/modules lists what is loaded now. modules.dep describes installed modules on disk, loaded or not.' },
      { q: 'In /proc/modules, what does `-` in the fourth field mean?', options: ['No module uses this one', 'The module failed to load', 'The size is unknown', 'The module is built in'], answer: 0, explain: 'The fourth field lists the users followed by commas, or - when there are none.' },
      { q: 'Which of these is NOT one of the states /proc/modules can show?', options: ['Sleeping', 'Live', 'Loading', 'Unloading'], answer: 0, explain: 'The kernel prints Live, Loading (init running) or Unloading (being removed). Sleeping is a process state, not a module state.' },
    ],
    practical: { task: 'Which file does the kernel generate with the list of loaded modules? (full path)', accept: ['/proc/modules', 'proc/modules'], hint: 'It is in the procfs filesystem.', explain: '/proc/modules. lsmod formats it and adds the column headers.' },
  }),

  L({
    id: 'm12-modtools.2', title: 'Load by path: insmod',
    summary: 'insmod loads exactly the .ko file you name. It fails if a symbol the module needs is not already in the kernel.',
    prerequisites: ['m12-modtools.1'],
    intro: [
      '**insmod** loads exactly the file you name, as in `insmod path/to/file.ko`. It needs root: the kernel checks that the caller has the **CAP_SYS_MODULE** capability. As a normal user on the course machine, `insmod /lib/modules/7.0.0-43-generic/kernel/net/llc/llc.ko.zst` printed `insmod: ERROR: could not insert module /lib/modules/7.0.0-43-generic/kernel/net/llc/llc.ko.zst: Operation not permitted`. In this course, modules are only ever loaded in a disposable VM.',
      'A module calls functions that live elsewhere in the kernel or in other modules. Each such name is an **undefined symbol** in the .ko file. While loading, the kernel looks each one up among the symbols that vmlinux and the already-loaded modules export. **Every undefined symbol must match an exported symbol, or the whole load fails.** The kernel also checks the module\'s **vermagic**: the kernel release and key options it was built for.',
      'insmod does not look for other modules. It takes one path and passes it to the kernel. If the module needs a symbol from a module that is not loaded yet, you must load that one first, by hand, in the right order.',
    ],
    terms: [
      { term: 'insmod', meaning: 'Loads one module file, given by path. Does not resolve dependencies.' },
      { term: 'Exported symbol', meaning: 'A kernel or module function or variable made available to modules with EXPORT_SYMBOL or EXPORT_SYMBOL_GPL.' },
      { term: 'Undefined symbol', meaning: 'A name a .ko uses but does not define; the kernel fills in its address at load time.' },
      { term: 'CAP_SYS_MODULE', meaning: 'The capability needed to load or unload modules; root has it, a normal user does not.' },
      { term: 'vermagic', meaning: 'A string in every module naming the kernel release and key options it was built for. It must match the running kernel.' },
    ],
    lab: { id: 'm12-lifecycle', props: { scenario: 'consumer-missing', listing: ['provider', 'consumer'] }, caption: 'Step through insmod → checks → copy → symbol resolution → init → Live. Then pick "consumer.ko with provider.ko loaded" and compare the symbol table at the resolution step.' },
    program: {
      code: `#include <stdio.h>
#include <string.h>

// A user-space model of symbol resolution during insmod consumer.ko.
static const char *exported[] = {"printk", "kmalloc", "kfree"};   // provider.ko not loaded
static const char *needed[]   = {"printk", "kmalloc", "provider_add"};

int main(void) {
    int missing = 0;
    for (int i = 0; i < 3; i++) {
        int found = 0;
        for (int k = 0; k < 3; k++)
            if (strcmp(needed[i], exported[k]) == 0) found = 1;
        printf("%-13s %s\\n", needed[i], found ? "resolved" : "Unknown symbol");
        if (!found) missing++;
    }
    printf(missing ? "load refused, init never runs\\n" : "all resolved, init runs\\n");
    return 0;
}
`,
      note: 'A model of the kernel\'s symbol resolution: consumer.ko needs three symbols, and provider_add is exported only by provider.ko, which is not loaded. Watch the inner loop search the exported table for each needed name; one miss is enough to refuse the whole module.',
    },
    internals: [
      '**Hand over.** insmod passes the module to the kernel with the finit_module(2) system call (the open file) or init_module(2) (the file\'s contents in memory).',
      '**Permit.** In Linux 6.6 (kernel/module/main.c) the kernel first checks `capable(CAP_SYS_MODULE)`, and that loading has not been disabled (`/proc/sys/kernel/modules_disabled`, a one-way switch; 0 on the course machine). Without the capability the call fails with EPERM, which insmod prints as "Operation not permitted".',
      '**Check and resolve.** The kernel then copies the module into kernel memory, checks its format and vermagic, and resolves every undefined symbol. For a symbol it cannot find, it logs `<module>: Unknown symbol <name> (err -2)` and fails with ENOENT; kmod 31\'s insmod reports that as "Unknown symbol in module". A vermagic or format mismatch fails with ENOEXEC, reported as "Invalid module format".',
      '**Init.** Only after every symbol is resolved does the kernel run the module\'s init function. If init returns an error, the kernel frees the module again, and it never appears in lsmod. If init succeeds, the module becomes Live.',
    ],
    experiments: [
      'Example 1: `needed[0]` is "printk", which is in the exported table, so the program prints `printk        resolved`. In a real kernel, printk is exported by vmlinux itself.',
      'Example 2: "provider_add" is not in the table because provider.ko is not loaded, so the program prints `Unknown symbol` and refuses the module. Change the table\'s "kfree" to "provider_add" (as if provider.ko had been loaded first), and the last line becomes `all resolved, init runs`.',
      'Example 3: as a normal user, `insmod /nonexistent.ko` printed `insmod: ERROR: could not load module /nonexistent.ko: No such file or directory`. insmod could not open the file, so the kernel was never asked.',
      'In the lab, run "module built for another kernel", and find the step where the vermagic check stops the load.',
    ],
    debug: {
      brief: 'In a VM, `sudo insmod consumer.ko` fails with `insmod: ERROR: could not insert module consumer.ko: Unknown symbol in module`. consumer.ko was built without errors, and provider.ko, which defines and exports provider_add(), is in the same directory.',
      hint: 'insmod takes one path. Is provider.ko in the kernel yet?',
      rootCause: 'consumer.ko calls provider_add(), which only provider.ko exports. insmod does not load dependencies, and provider.ko was never loaded, so the kernel could not resolve the symbol (the kernel log shows `consumer: Unknown symbol provider_add (err -2)`).',
      fix: 'Load the provider first: `sudo insmod provider.ko` then `sudo insmod consumer.ko`. Or install both modules and let modprobe work out the order (next part).',
    },
    quiz: [
      { q: 'What does insmod do when the module needs a symbol from another module that is not loaded?', options: ['The load fails: the kernel cannot resolve the symbol', 'It loads the other module first', 'It loads the module and leaves the call unresolved', 'It asks depmod to fix it'], answer: 0, explain: 'insmod loads exactly one file. Resolving and loading dependencies is modprobe\'s job.' },
      { q: 'A normal user runs `insmod llc.ko.zst`. Why does it fail with "Operation not permitted"?', options: ['Loading a module needs the CAP_SYS_MODULE capability', 'The file is compressed', 'llc is already loaded', 'insmod only accepts names, not paths'], answer: 0, explain: 'The kernel checks capable(CAP_SYS_MODULE) before anything else and returns EPERM to a normal user.' },
      { q: 'A module\'s init function returns -ENOMEM. What does lsmod show afterwards?', options: ['Nothing for that module: it was freed again', 'The module, in state Live', 'The module, in state Unloading forever', 'The module with Used by -12'], answer: 0, explain: 'A failed init makes the kernel free the module; insmod reports the error and the module never becomes Live.' },
      { q: 'Which check makes the kernel refuse a module built for a different kernel release?', options: ['vermagic', 'the reference count', 'modules.dep', 'the file name'], answer: 0, explain: 'vermagic records the release and key options the module was built for; a mismatch is refused as "Invalid module format".' },
    ],
    practical: { task: 'Which capability does the kernel require before it loads a module? (its name)', accept: ['cap_sys_module'], hint: 'It starts with CAP_SYS_.', explain: 'CAP_SYS_MODULE. Root has it; a normal user does not, so insmod fails with "Operation not permitted".' },
  }),

  L({
    id: 'm12-modtools.3', title: 'Resolve dependencies: modprobe and modules.dep',
    summary: 'modprobe loads a module by name from /lib/modules/<release>/. It loads the modules it depends on first, using the list depmod wrote.',
    prerequisites: ['m12-modtools.2'],
    intro: [
      '**modprobe** loads a module by name: `modprobe name`. It finds the file under `/lib/modules/$(uname -r)/` and loads every module it depends on first, in an order that works. It does not search the directory tree each time. It reads index files written by **depmod**.',
      'The main index is **modules.dep**, one line per installed module: the module\'s path, a colon, then the paths of every module it needs, directly or through another module. The line for 8021q on the course machine is `kernel/net/8021q/8021q.ko.zst: kernel/net/802/garp.ko.zst kernel/net/802/mrp.ko.zst kernel/net/802/stp.ko.zst kernel/net/llc/llc.ko.zst`. 8021q itself uses only garp and mrp: **modinfo** reads that from the module (`modinfo -F depends 8021q` prints `garp,mrp`). stp and llc are listed because garp needs them.',
      'The `.zst` ending means the modules are stored compressed with zstd; this kernel has 6,900 of them. `modprobe --show-depends 8021q` (a dry run, allowed for any user) printed the **load order**: `insmod …/kernel/net/llc/llc.ko.zst`, then `…/net/802/stp.ko.zst`, `…/net/802/mrp.ko.zst`, `…/net/802/garp.ko.zst` and finally `…/net/8021q/8021q.ko.zst`. **Dependencies come first, from the last entry of the list to the first, then the module itself.**',
    ],
    terms: [
      { term: 'modprobe', meaning: 'Loads a module by name from /lib/modules/<release>/, loading its dependencies first. With -r, removes it and unused dependencies.' },
      { term: 'depmod', meaning: 'Scans the installed modules and writes modules.dep and the other index files modprobe reads.' },
      { term: 'modules.dep', meaning: 'The dependency list: "module: every module it needs", one line per installed module.' },
      { term: 'modinfo', meaning: 'Prints the metadata stored in a module: license, description, parameters, vermagic and direct dependencies.' },
      { term: 'Load order', meaning: 'An order in which every module comes after all the modules it needs.' },
    ],
    program: {
      code: `#include <stdio.h>
#include <string.h>

// A user-space model of modprobe. Each row is a modules.dep line from the
// course machine with the paths and .ko.zst removed, e.g. "garp: stp llc".
struct dep { const char *name; const char *needs[4]; int n; };
static const struct dep deps[5] = {{"8021q", {"garp", "mrp", "stp", "llc"}, 4},
    {"garp", {"stp", "llc"}, 2}, {"mrp", {0}, 0}, {"stp", {"llc"}, 1}, {"llc", {0}, 0}};
static const char *loaded[5];
static int nloaded = 0;

static void insmod(const char *m) {
    for (int i = 0; i < nloaded; i++)
        if (strcmp(loaded[i], m) == 0) return;      // already loaded: skip it
    printf("  insmod %s\\n", m);
    loaded[nloaded++] = m;
}

static void modprobe(const char *m) {
    printf("modprobe %s\\n", m);
    for (int i = 0; i < 5; i++)
        if (strcmp(deps[i].name, m) == 0) {
            for (int k = deps[i].n - 1; k >= 0; k--) insmod(deps[i].needs[k]);  // last listed first
            insmod(m);
        }
}

int main(void) { modprobe("garp"); modprobe("8021q"); printf("%d modules loaded\\n", nloaded); return 0; }
`,
      note: 'A model of modprobe over the real modules.dep lines (shortened to names). For each request it walks the dependency list from the last entry to the first, then the module itself, and skips anything already loaded. Watch the second request: llc, stp and garp were loaded by the first one, so only mrp and 8021q are new.',
    },
    internals: [
      '**Index.** modules.dep lists the whole set of modules a module needs, not just the ones it calls directly. depmod builds the list from the symbols each .ko exports and uses (that is how it knows 8021q needs garp), then adds the needs of the needs. Because the list is complete, modprobe does not have to follow chains itself.',
      '**Alias.** Besides modules.dep, depmod writes a binary version of it (`modules.dep.bin`, which modprobe reads for speed) and `modules.alias`: which module handles which device ID. A driver declares its IDs with `MODULE_DEVICE_TABLE`. The kernel announces new devices to udev with their IDs, and udev runs modprobe on the matching alias. That is how drivers load automatically when hardware appears.',
      '**Install.** Details (optional): `make modules_install` runs depmod for you. After copying a .ko by hand, you must run `depmod -a` yourself, or modprobe will not know the module exists.',
    ],
    experiments: [
      'Example 1: `modprobe garp` uses the line `garp: stp llc`. From the last entry to the first, that is llc, then stp, then garp itself. The program prints three insmod lines.',
      'Example 2: `modprobe 8021q` after `modprobe garp` uses `8021q: garp mrp stp llc`. Reversed: llc, stp, mrp, garp. llc, stp and garp are already loaded and skipped, so only mrp and 8021q are loaded.',
      'Example 3: `mrp: ` has an empty list, matching the real modules.dep line `kernel/net/802/mrp.ko.zst:`. `modprobe mrp` would load mrp alone.',
      'Swap the two calls in main (8021q first, then garp), and predict the output. What does the second request load now?',
    ],
    debug: {
      brief: 'You copy your freshly built `b2h.ko` into `/lib/modules/$(uname -r)/extra/` in your VM and run `sudo modprobe b2h`. It fails with `modprobe: FATAL: Module b2h not found in directory /lib/modules/7.0.0-43-generic` (the same message was captured here with a dry run, `modprobe -n b2h`). The file is definitely there, and `insmod` with the full path works.',
      hint: 'modprobe does not search the directory tree on every call. What does it read instead?',
      rootCause: 'modprobe looks modules up in the index files depmod generates (modules.dep and its binary version). Nobody ran depmod after copying the file, so the index does not know b2h exists. insmod works because it takes a path and needs no index.',
      fix: 'Run `sudo depmod -a` after installing a module by hand (`make modules_install` runs depmod for you). Then `modprobe b2h` finds it and loads its dependencies too.',
    },
    quiz: [
      { q: 'consumer.ko needs a function from provider.ko. Both are installed and depmod has run. Which command loads both in the right order?', options: ['modprobe consumer', 'insmod consumer.ko', 'rmmod provider', 'lsmod consumer'], answer: 0, explain: 'modprobe reads modules.dep and loads provider first. insmod would fail with an unknown symbol.' },
      { q: 'modules.dep has `garp: stp llc`. In which order does modprobe load them for `modprobe garp`, with nothing loaded yet?', options: ['llc, stp, garp', 'garp, stp, llc', 'stp, llc, garp', 'garp only'], answer: 0, explain: 'Dependencies first, last listed first: llc, then stp (which needs llc), then garp.' },
      { q: 'Which program writes modules.dep?', options: ['depmod', 'modprobe', 'lsmod', 'the kernel, at boot'], answer: 0, explain: 'depmod scans the installed modules and writes the index files; modprobe only reads them.' },
      { q: 'Why does the 8021q line of modules.dep list stp and llc although 8021q only calls garp and mrp?', options: ['modules.dep lists every module needed, directly or through another module', 'stp and llc are typing errors', '8021q is built into stp', 'modprobe adds them at load time'], answer: 0, explain: 'garp needs stp and llc, so 8021q needs them too. depmod writes the complete list.' },
    ],
    practical: { task: 'You copied a .ko into /lib/modules/$(uname -r)/extra/ by hand. Which command must you run before modprobe can find it? (command and flag)', accept: ['depmod -a', 'sudo depmod -a', 'depmod'], hint: 'The program that writes modules.dep.', explain: 'depmod -a rebuilds the index files for the running kernel\'s modules.' },
  }),

  L({
    id: 'm12-modtools.4', title: 'Unload: rmmod and modprobe -r',
    summary: 'rmmod unloads a module only when nothing uses it. So a stack of modules comes out in the reverse of its load order.',
    prerequisites: ['m12-modtools.3'],
    intro: [
      '**rmmod** unloads a module: `rmmod name`. Under the hood it makes the system call **delete_module(2)**. Like loading, it needs root: as a normal user, `rmmod bonding` printed `rmmod: ERROR: could not remove module bonding: Operation not permitted`.',
      '**A module can be unloaded only while nothing uses it: its reference count must be 0.** Each module that uses it is a **holder**. kmod 31\'s rmmod checks this itself before asking the kernel. Captured as a normal user on the course machine: `rmmod garp` printed `rmmod: ERROR: Module garp is in use by: 8021q`, and `rmmod llc` printed `rmmod: ERROR: Module llc is in use by: bridge stp garp`.',
      'So a stack of modules comes out in the **reverse** of its load order, like plates off a pile: the module nobody uses first (8021q), then the modules it was holding. **modprobe -r** does this for you: `modprobe -r 8021q` removes 8021q, then each of its dependencies that nothing else uses any more.',
    ],
    terms: [
      { term: 'rmmod', meaning: 'Unloads a module by name, if nothing is using it.' },
      { term: 'modprobe -r', meaning: 'Removes a module and then its dependencies that are no longer used.' },
      { term: 'delete_module(2)', meaning: 'The system call rmmod uses to ask the kernel to unload a module.' },
      { term: 'Holder', meaning: 'A module that uses another one; listed under /sys/module/<name>/holders/ and in lsmod\'s Used by column.' },
    ],
    lab: { id: 'm12-lifecycle', props: { scenario: 'rmmod-in-use', listing: ['provider', 'consumer'] }, caption: 'Run "rmmod provider while consumer uses it" and watch the Used by column explain the failure. Then run "insmod hello.ko, then rmmod" to see a successful unload call the exit function.' },
    program: {
      code: `#include <stdio.h>

// A user-space model of rmmod. refs[m] = how many loaded modules use m;
// uses[m] = the modules m calls into (-1 = none). Load order: llc first.
#define N 5
static const char *name[N] = {"llc", "stp", "mrp", "garp", "8021q"};
static const int uses[N][2] = {{-1, -1}, {0, -1}, {-1, -1}, {1, 0}, {3, 2}};
static int refs[N] = {2, 1, 1, 1, 0};

static void rmmod(int m) {
    if (refs[m] > 0) {
        printf("rmmod %-5s: in use (refcount %d)\\n", name[m], refs[m]);
        return;
    }
    for (int k = 0; k < 2; k++)
        if (uses[m][k] >= 0) refs[uses[m][k]]--;       // release what m was using
    printf("rmmod %-5s: unloaded\\n", name[m]);
}

int main(void) {
    rmmod(3);                                          // garp: 8021q still uses it
    for (int m = N - 1; m >= 0; m--) rmmod(m);         // reverse of the load order
    return 0;
}
`,
      note: 'A model of the reference counts of the 802.1Q stack without the bridge module (garp uses stp and llc, stp uses llc, 8021q uses garp and mrp). The first rmmod is refused. Then the loop walks the load order backwards: watch refs in the Variables panel drop each time a user is unloaded, so every module reaches 0 just in time.',
    },
    internals: [
      '**Check in user space.** kmod 31\'s rmmod checks first, on its own: it reads `/sys/module/<name>/holders/` and `/sys/module/<name>/refcnt`, and prints "is in use by: …" without calling the kernel at all. That is why a normal user gets that message for garp rather than "Operation not permitted". For a module that is not loaded it prints, for example, `rmmod: ERROR: Module nosuchmod is not currently loaded`.',
      '**Check in the kernel.** Otherwise rmmod calls delete_module(2). In Linux 6.6 (kernel/module/main.c) the kernel checks CAP_SYS_MODULE first (EPERM without it). It refuses with EWOULDBLOCK while other modules depend on the module or its reference count is not 0. It refuses with EBUSY if the module is not Live, or has an init function but no exit function.',
      '**Unload.** If every check passes, the kernel marks the module Unloading, calls its exit function and frees its memory.',
      '**Open files count.** A reference is not always another module. A character-device driver sets `.owner = THIS_MODULE` in its file_operations, and the kernel takes a reference on that module for every open file. So the driver cannot be unloaded while a program holds its device open. Closing the file lets the count fall to 0.',
    ],
    experiments: [
      'Example 1: `rmmod(3)` tries garp first. refs[3] is 1 (8021q uses it), so the model prints `in use (refcount 1)`, as the real `rmmod garp` printed `Module garp is in use by: 8021q`.',
      'Example 2: the loop starts with 8021q, whose refcount is 0. Unloading it releases garp and mrp, so refs[3] and refs[2] drop to 0, and both can go next.',
      'Example 3: llc starts with refs 2 (stp and garp). It reaches 0 only after both are unloaded, which is why it is last: the exact reverse of modprobe\'s load order llc, stp, mrp, garp, 8021q.',
      'Change the loop to run forwards (m = 0 up to N - 1), and predict which modules are unloaded.',
    ],
    debug: {
      brief: 'A cleanup script in a VM runs `sudo rmmod llc` and then `sudo rmmod 8021q`. The first command fails with `rmmod: ERROR: Module llc is in use by: bridge stp garp`, and the script stops.',
      hint: 'Which modules hold llc, and in which order must they go?',
      rootCause: 'llc has three holders, so its reference count is 3 and rmmod refuses. Modules must be removed in the reverse of their load order: users before the modules they use. Here bridge also holds llc and stp, so llc cannot go while the bridge module is loaded either.',
      fix: 'Remove from the top of the stack: `sudo modprobe -r 8021q` removes 8021q, then garp and mrp, and leaves stp and llc loaded because bridge still uses them. Remove llc only after everything that holds it is gone.',
    },
    quiz: [
      { q: 'lsmod shows `garp 24576 1 8021q`. What happens on `sudo rmmod garp`?', options: ['It fails: garp is in use by 8021q', 'garp is removed and 8021q keeps working', 'Both are removed', 'The system panics'], answer: 0, explain: 'The reference count is 1 because 8021q uses garp\'s functions, so garp cannot be unloaded.' },
      { q: 'Modules were loaded in the order llc, stp, mrp, garp, 8021q. In which order can rmmod remove them all?', options: ['8021q, garp, mrp, stp, llc', 'llc, stp, mrp, garp, 8021q', 'garp, 8021q, llc, stp, mrp', 'Any order'], answer: 0, explain: 'Each module must lose all its users before it can go, so the stack comes down in reverse of the load order.' },
      { q: 'What does `modprobe -r 8021q` do that `rmmod 8021q` does not?', options: ['Also removes 8021q\'s dependencies that are no longer used', 'Removes 8021q even if it is in use', 'Deletes the .ko file', 'Reruns depmod'], answer: 0, explain: 'modprobe -r removes the module and then each dependency nothing else uses. rmmod removes only the named module.' },
    ],
    practical: { task: 'Which system call does rmmod use to ask the kernel to unload a module? (name only)', accept: ['delete_module', 'delete_module(2)', 'delete_module()'], hint: 'Its name says what it does to the module.', explain: 'delete_module(2). The kernel checks the capability and the reference count, calls the exit function and frees the module.' },
  }),
];
