import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

// m8-linux-boot split into 2 one-idea lessons: Linux startup (the boot protocol, the bzImage header, the
// EFI stub, the command line, decompression up to start_kernel) and kernel initialization (rest_init,
// PID 0/1/2, initcall levels, the initramfs, the search for PID 1). Both programs are C models with fixed
// output, so they run in the simulator; neither reads /boot, /proc or /sys.
// Kernel facts checked against init/main.c, init/initramfs.c and include/linux/init.h of mainline (Dec 2026,
// 7.x); the parts quoted here have not changed through Linux 6.x. Setup-header offsets checked with offsetof
// on struct boot_params from the Linux 7.0 uapi header <asm/bootparam.h>.
export const parts: Lesson[] = [
  L({
    id: 'm8-linux-boot.1', title: 'Linux startup',
    summary: 'The boot loader finds the setup header in vmlinuz and hands the kernel its command line and initrd. The kernel\'s start-up code then decompresses the kernel and jumps to start_kernel().',
    prerequisites: ['m8-firmware'],
    intro: [
      'The boot loader has loaded **vmlinuz** and **initrd.img** into memory and prepared the **kernel command line**. The x86 **boot protocol** fixes how it tells the kernel where all of this is. Near the start of vmlinuz, at offset 0x1F1, sits a **setup header**, marked by the 4 ASCII bytes `HdrS` at offset 0x202. **The loader reads the header, fills in the addresses of the initrd and command line, and jumps to the kernel.** The kernel receives it all in one structure, boot_params (zero page), which also carries the firmware memory map.',
      'The file format (vmlinuz, bzImage) is a short piece of real-mode setup code, then the protected-mode part: a decompressor plus the real kernel in compressed form (the "z" in vmlinuz). The start-up code puts the CPU into 64-bit **long mode** if it is not there yet, builds temporary page tables, decompresses the kernel and jumps into it. Soon after, the kernel\'s first C function runs: **start_kernel()**, in init/main.c of the kernel source.',
      'On UEFI the boot loader is optional. A kernel built with the **EFI stub** (CONFIG_EFI_STUB, on in the major distributions) is also a valid PE/COFF program. The file starts with `MZ`, so firmware, GRUB or systemd-boot can start it like any .efi file. The stub reads the command line, loads the initrd, calls ExitBootServices() and hands over to the kernel, which goes on to start_kernel() as before.',
      'The command line is plain text: words separated by spaces, many of the form key=value. `root=` names the root filesystem, `ro` asks for it to be mounted read-only first, and `quiet` hides most console messages (they are still logged). Words the kernel does not recognise are passed on to the first user-space program.',
    ],
    terms: [
      { term: 'vmlinuz, bzImage', meaning: 'The kernel image file. bzImage is its format: real-mode setup code, then a decompressor and the compressed kernel.' },
      { term: 'Boot protocol', meaning: 'The documented contract between an x86 boot loader and the kernel: where the header is, which fields the loader fills in, how it jumps to the kernel.' },
      { term: 'Setup header', meaning: 'The structure at offset 0x1F1 of a bzImage, marked by "HdrS" at 0x202. The boot loader reads it and fills parts of it in.' },
      { term: 'boot_params (zero page)', meaning: 'The structure the kernel receives: the setup header plus the firmware memory map and other boot data.' },
      { term: 'Kernel command line', meaning: 'Text settings passed by the boot loader, such as root=, ro, quiet. A running system shows it in /proc/cmdline.' },
      { term: 'Long mode', meaning: 'The 64-bit operating mode of x86-64 CPUs.' },
      { term: 'EFI stub', meaning: 'Code inside the kernel image that makes vmlinuz a PE/COFF program, so UEFI firmware can start the kernel directly.' },
      { term: 'start_kernel()', meaning: 'The first C function of the Linux kernel, in init/main.c. It initialises the core subsystems.' },
    ],
    program: { note: 'Runs in the simulator. A model of the first 528 bytes of a vmlinuz file: the program writes the bytes a real bzImage has at these offsets and then checks them the way a boot loader does. setup_sects (39) is an example value; protocol 2.15 (0x020f) is what recent kernels report. Step through: boot_flag 0x1fe holds the same two bytes as an MBR signature, and the protected-mode part starts after the boot sector plus setup_sects sectors.', code: "#include <stdio.h>\n#include <stdint.h>\n\nuint8_t img[0x210];         // the first 528 bytes of a model bzImage (vmlinuz) file\n\nint main(void) {\n    img[0] = 'M'; img[1] = 'Z';                 // PE/COFF start: UEFI can run the file (EFI stub)\n    img[0x1f1] = 39;                            // setup_sects: size of the setup code (example)\n    img[0x1fe] = 0x55; img[0x1ff] = 0xaa;       // boot_flag: the same two bytes as an MBR\n    img[0x202] = 'H'; img[0x203] = 'd'; img[0x204] = 'r'; img[0x205] = 'S';\n    img[0x206] = 0x0f; img[0x207] = 0x02;       // boot protocol version 0x020f\n\n    int hdrs = img[0x202] == 'H' && img[0x203] == 'd' && img[0x204] == 'r' && img[0x205] == 'S';\n    printf(\"MZ at offset 0 (EFI stub): %s\\n\", img[0] == 'M' && img[1] == 'Z' ? \"yes\" : \"no\");\n    printf(\"boot_flag at 0x1fe: 0x%04x\\n\", (unsigned)(img[0x1fe] | img[0x1ff] << 8));\n    printf(\"HdrS at 0x202: %s, protocol %u.%02u\\n\", hdrs ? \"yes\" : \"no\",\n           (unsigned)img[0x207], (unsigned)img[0x206]);\n    printf(\"protected-mode part starts at file offset %u\\n\", (unsigned)(img[0x1f1] + 1) * 512);\n    return 0;\n}\n" },
    internals: [
      "**Fill the header.** Setup-header fields used by boot loaders, at their offsets in the file and in boot_params: 0x1F1 setup_sects (size of the real-mode setup code in 512-byte sectors), 0x1FE boot_flag (0xAA55), 0x202 header (\"HdrS\"), 0x206 version (the boot protocol version), 0x218 ramdisk_image (where the loader put the initrd), 0x228 cmd_line_ptr (where it put the command line). The loader builds a **boot_params** structure from the header and adds the firmware's memory map; the kernel reads everything from there.",
      "**Decompress.** The first 512 bytes of a bzImage look like a boot sector (they even end in 55 AA at offset 510), but modern kernels cannot be booted from sector 0 by a BIOS: started that way, the code only prints a message telling you to use a boot loader. The protected-mode part starts at file offset (setup_sects + 1) × 512. The kernel is compressed because a smaller file loads faster from slow disks and fits on small boot partitions.",
      "**Parse the command line.** A real command line from the course machine (from /proc/cmdline): `BOOT_IMAGE=/boot/vmlinuz-7.0.0-43-generic root=UUID=2734065e-80dc-4eee-a10e-e9df15d77c55 ro quiet splash vt.handoff=7`. BOOT_IMAGE= is added by GRUB. Details (optional): in init/main.c, unknown words without `=` become arguments of the first user-space program, unknown key=value words become its environment variables, and unknown words containing a dot are treated as module parameters and not passed on. A few parameters, such as `quiet` and `loglevel=`, are early parameters, handled at the start of start_kernel().",
    ],
    experiments: [
      'Example 1: the bytes at 0x202 are 48 64 72 53, the ASCII codes of H, d, r, S. Read as one little-endian 32-bit number they are 0x53726448, the value the kernel source uses for this magic.',
      'Example 2: the bytes at 0x206 are 0f 02. Little-endian, that is 0x020f: major version 0x02 = 2, minor version 0x0f = 15. The program prints protocol 2.15.',
      'Example 3: with setup_sects = 39, the real-mode part is the boot sector plus 39 sectors: 40 × 512 = 20480 bytes. The decompressor and the compressed kernel start at file offset 20480.',
      'Change img[1] = \'Z\' to img[1] = \'X\' and run. The kernel can still be started by a BIOS boot loader through HdrS, but UEFI firmware would not accept the file as a PE/COFF program.',
      'Command line `root=/dev/vda2 ro quiet splash`: which word is not used by the kernel itself? (splash is read by the boot splash program in user space.)',
    ],
    debug: {
      brief: 'A boot script decides whether to check the root filesystem by looking for the word "ro" in the kernel command line. This command line says rw, yet the script reports read-only.',
      code: "#include <stdio.h>\n\n// 1 if word appears anywhere in text (a hand-written strstr)\nint contains(const char *text, const char *word) {\n    for (int i = 0; text[i] != '\\0'; i++) {\n        int k = 0;\n        while (word[k] != '\\0' && text[i + k] == word[k]) k++;\n        if (word[k] == '\\0') return 1;\n    }\n    return 0;\n}\n\nint main(void) {\n    const char *cmdline = \"BOOT_IMAGE=/boot/vmlinuz root=/dev/vda2 rw quiet\";\n    if (contains(cmdline, \"ro\")) {\n        printf(\"root will be mounted read-only: safe to run fsck\\n\");\n    } else {\n        printf(\"root will be mounted read-write: skip fsck\\n\");\n    }\n    return 0;\n}\n",
      hint: 'contains() finds the letters anywhere. Search the command line for the letters r, o by eye.',
      rootCause: 'contains(cmdline, "ro") matches the "ro" at the start of "root=/dev/vda2", so the test is true for almost every command line. Kernel parameters are whole words separated by spaces, and a substring search does not respect word boundaries.',
      fix: 'Compare whole words: split the line at spaces and compare each word with "ro", or search for " ro " in the line with a space added at both ends.',
    },
    quiz: [
      { q: 'How does a boot loader recognise that a file is a Linux bzImage with a setup header?', options: ['The 4 bytes "HdrS" at offset 0x202', 'The bytes 55 AA at offset 510', 'The 8 bytes "EFI PART" at offset 0', 'The file name vmlinuz'], answer: 0, explain: '"HdrS" at 0x202 marks the setup header. 55 AA at 510 is also there, but every boot sector has it.' },
      { q: 'What lets UEFI firmware start vmlinuz directly, without GRUB?', options: ['The EFI stub: the file is also a PE/COFF program starting with "MZ"', 'The boot signature at offset 510', 'The initrd', 'A setting in grub.cfg'], answer: 0, explain: 'With CONFIG_EFI_STUB the kernel image is a valid .efi program, so firmware can load and run it like any other.' },
      { q: 'What is the first C function of the Linux kernel?', options: ['start_kernel() in init/main.c', 'main()', 'kernel_init()', 'grub_main()'], answer: 0, explain: 'The start-up code is assembly and early C for decompression; the kernel proper begins in start_kernel().' },
      { q: 'The command line contains the word `nomodeset_typo` (unknown to the kernel, no = and no dot). What happens to it?', options: ['It is passed to the first user-space program as an argument', 'The kernel panics', 'It is ignored silently and lost', 'It becomes an environment variable of init'], answer: 0, explain: 'In init/main.c, unknown words without = go into init\'s argument list; unknown key=value words go into its environment.' },
    ],
    practical: { task: 'In the program, change img[0x1f1] = 39 to img[0x1f1] = 30 and run. At which file offset does the protected-mode part start now?', accept: ['15872'], hint: '(setup_sects + 1) × 512.', explain: '(30 + 1) × 512 = 15872.' },
  }),

  L({
    id: 'm8-linux-boot.2', title: 'Kernel initialization',
    summary: 'start_kernel() sets up the core and rest_init() creates PID 1 and PID 2. Initcalls start the built-in drivers level by level, then PID 1 runs /init from the initramfs.',
    prerequisites: ['m8-linux-boot.1'],
    intro: [
      'start_kernel() sets up the kernel\'s core: memory management, the exception and interrupt handlers, the scheduler, the timers and the console. At its end it calls **rest_init()**, which creates the first two tasks. **PID 1 (init)** runs the kernel function kernel_init and will become the init process. **PID 2 (kthreadd)** creates every later **kernel thread**. The code that has run since boot becomes **PID 0 (idle task)**, which runs only when a CPU has nothing else to do.',
      'PID 1 still runs kernel code at first. It starts the other CPUs and then runs the initcalls. Two words go together here (**initcall, initcall level**). Every built-in driver and subsystem registers an init function, its initcall, at one of eight levels: pure, core, postcore, arch, subsys, fs, device, late. **All functions of a lower level run before any of the next.** So a bus type exists before the drivers that register on it.',
      'During the initcalls the kernel also unpacks the **initramfs**, the archive in initrd.img, into a filesystem in RAM. When the initcalls are done, PID 1 frees the memory of code marked **__init**, needed only for booting, and executes the first user-space program: `/init` from the initramfs. exec replaces the program, not the process, so it is still PID 1.',
      'On Ubuntu, /init is a shell script. It loads drivers, waits for the disk named by `root=` and mounts it read-only. Then **switch_root** swaps the RAM filesystem for the real root and executes `/sbin/init`, which is **systemd**, again in PID 1.',
    ],
    terms: [
      { term: 'rest_init()', meaning: 'The last function called by start_kernel(): it creates PID 1 and PID 2.' },
      { term: 'PID 0 (idle task)', meaning: 'The boot task, which afterwards runs only when a CPU has nothing else to do. Not visible in /proc.' },
      { term: 'PID 1 (init)', meaning: 'The first user-space process. It starts everything else and adopts orphaned processes. If it exits, the kernel panics.' },
      { term: 'PID 2 (kthreadd)', meaning: 'The kernel thread that creates all other kernel threads.' },
      { term: 'Kernel thread', meaning: 'A task that runs only kernel code and has no user-space memory, shown in brackets by ps, like [kworker/0:1].' },
      { term: 'Initcall, initcall level', meaning: 'A built-in init function the kernel calls at boot, and the group (pure … late) that decides when it runs.' },
      { term: 'initramfs', meaning: 'The archive in initrd.img. The kernel unpacks it into a RAM filesystem and runs /init from it.' },
      { term: '__init', meaning: 'A marker on kernel functions and data needed only during boot; their memory is freed afterwards.' },
      { term: 'switch_root', meaning: 'Moves the real root filesystem to /, deletes the initramfs contents and executes the real init, keeping PID 1.' },
      { term: 'systemd', meaning: 'The init system of most distributions: it starts services in dependency order.' },
    ],
    lab: { id: 'm8-boot', props: { part: 'kernel' }, caption: 'Step from the first kernel instruction to systemd. Every stage shows the real log lines the course machine printed, with their timestamps in seconds since the kernel started.' },
    program: { note: 'Runs in the simulator. A model of do_initcalls(): the level names are the kernel\'s own, the five entries are invented examples stored in no particular order. Step through: the outer loop goes level by level, the inner loop picks the entries of that level, so the PCI bus is always registered before the network driver that needs it, wherever they sit in the table.', code: "#include <stdio.h>\n\n// The kernel's initcall level names, from init/main.c\nconst char *level_name[8] = { \"pure\", \"core\", \"postcore\", \"arch\", \"subsys\", \"fs\", \"device\", \"late\" };\n\n// Built-in init functions, in the order they happen to sit in the table (model entries)\nstruct initcall { int level; const char *what; };\nstruct initcall table[5] = {\n    { 6, \"network card driver registers with the PCI bus\" },\n    { 1, \"work queues and other basic kernel services\" },\n    { 5, \"ext4 filesystem type registered\" },\n    { 4, \"PCI bus type registered\" },\n    { 7, \"housekeeping that needs everything else\" },\n};\n\nint main(void) {\n    for (int level = 0; level < 8; level++)          // do_initcalls(): level by level\n        for (int i = 0; i < 5; i++)\n            if (table[i].level == level)\n                printf(\"%-6s %s\\n\", level_name[level], table[i].what);\n    printf(\"then: free __init memory, run /init as PID 1\\n\");\n    return 0;\n}\n" },
    internals: [
      "**Create tasks, run initcalls.** rest_init() creates kernel_init first, so that it gets PID 1, and kthreadd second, as PID 2. kernel_init waits until kthreadd is ready, then runs kernel_init_freeable(): it brings up the other CPUs (smp_init), then do_basic_setup(), which runs do_initcalls(). In include/linux/init.h the levels are macros: pure_initcall, core_initcall, postcore_initcall, arch_initcall, subsys_initcall, fs_initcall, device_initcall, late_initcall. module_init() in built-in code means device_initcall. populate_rootfs(), which unpacks the initramfs, is a rootfs_initcall, placed between fs and device; by default it runs asynchronously, and the kernel waits for it before running /init.",
      "**Find init.** The search for the first program, in kernel_init() in init/main.c: if the initramfs contains /init (or the program named by rdinit=), run it. Only if there is none does the kernel mount the root filesystem itself and try, in order, the program named by init=, the build-time default CONFIG_DEFAULT_INIT if set, then /sbin/init, /etc/init, /bin/init and /bin/sh. If none of them can be executed, it panics with \"No working init found.\" Each attempt prints \"Run <path> as init process\".",
      "**Timeline.** Real lines from the course machine's log (seconds since the kernel started): `Trying to unpack rootfs image as initramfs...` at 1.948 s, `Freeing unused kernel image (initmem) memory: 5444K`, `Run /init as init process` at 2.555 s, the root filesystem mounted read-only at 17.532 s, systemd starting at 20.747 s, and root remounted read-write at 26.159 s.",
    ],
    experiments: [
      'Example 1: the network driver is stored first in the table (level 6), but the program prints it fourth: levels 1, 4 and 5 come before 6. The order in the table does not matter, only the level.',
      'Example 2: a driver built into the kernel with `module_init(my_init);` gets level 6, device. The same driver built as a module has no level at all. Its init function runs when the module is loaded.',
      'Example 3: an Ubuntu system boots with an initramfs that contains /init. Adding `init=/bin/sh` does not change what the kernel runs first, because kernel_init() tries /init before init=. Ubuntu\'s /init script reads init= from the command line itself and executes that program after switch_root instead of /sbin/init. To replace /init inside the initramfs you would use `rdinit=`.',
      'In the lab, find the two consecutive stages with the biggest gap between their timestamps.',
      'Add a sixth entry { 0, "set up a value other code reads" } at the end of the table (make it table[6] and loop to i < 6). Where does it appear in the output, and why?',
    ],
    debug: {
      brief: 'A model of the initcalls runs the init functions in the order they are stored. The network driver reports FAIL because the PCI bus is not registered yet.',
      code: "#include <stdio.h>\n\n// A model of do_initcalls(): every init function must run after the levels below it.\nstruct initcall { int level; const char *what; };\nstruct initcall table[3] = {\n    { 6, \"network driver: register with the PCI bus\" },\n    { 4, \"PCI bus type registered\" },\n    { 5, \"ext4 filesystem type registered\" },\n};\n\nint main(void) {\n    int pci_ready = 0;\n    for (int i = 0; i < 3; i++) {           // run the table in the order it is stored\n        if (table[i].level == 4) pci_ready = 1;\n        if (table[i].level == 6 && !pci_ready) printf(\"FAIL: \");\n        printf(\"level %d: %s\\n\", table[i].level, table[i].what);\n    }\n    return 0;\n}\n",
      hint: 'do_initcalls() does not walk the table once. What does it loop over first?',
      rootCause: 'The loop runs the table in storage order, so the level-6 driver runs before the level-4 bus. The kernel instead loops over the levels and, for each level, runs all functions of that level; storage order matters only within one level.',
      fix: 'Wrap the loop in an outer loop over the levels: for (int level = 0; level < 8; level++) for (int i = 0; i < 3; i++) if (table[i].level == level) { … }',
    },
    quiz: [
      { q: 'Which task creates the kernel threads such as kworker and ksoftirqd?', options: ['systemd', 'PID 0, the idle task', 'kthreadd, PID 2', 'The boot loader'], answer: 2, explain: 'rest_init() starts kthreadd as PID 2; every later kernel thread is created through it.' },
      { q: 'A built-in bus is registered with subsys_initcall and a driver for it with device_initcall. Which runs first?', options: ['The subsys_initcall', 'The device_initcall', 'Whichever was linked first', 'Both at the same time on different CPUs'], answer: 0, explain: 'subsys is level 4, device is level 6. All functions of a level finish before the next level starts.' },
      { q: 'On Ubuntu with an initramfs, which program runs first as PID 1 in user space?', options: ['systemd from the real root filesystem', '/init from the initramfs, which later executes systemd in the same process', 'kthreadd', 'GRUB'], answer: 1, explain: 'The kernel runs /init from the RAM filesystem. After mounting the real root it executes /sbin/init (systemd). exec keeps the PID, so systemd is still PID 1.' },
      { q: 'No initramfs, no init= option, and /sbin/init, /etc/init and /bin/init are all missing. What does the kernel run? (Assume CONFIG_DEFAULT_INIT is empty.)', options: ['/bin/sh', 'Nothing: it panics immediately', '/init', 'systemd from /usr/lib'], answer: 0, explain: 'The last fallback in kernel_init() is /bin/sh. Only if that fails too does the kernel panic with "No working init found".' },
    ],
    practical: { task: 'According to the captured log, how many seconds after the kernel started did it print "Run /init as init process"? Answer with 3 decimals.', accept: ['2.555', '2.555 s', '2.555s'], hint: 'Look at the "kernel_init (PID 1)" stage of the lab.', explain: 'The line is "[    2.555344] Run /init as init process": the kernel needed about 2.6 seconds before starting the first user-space program.' },
  }),
];
