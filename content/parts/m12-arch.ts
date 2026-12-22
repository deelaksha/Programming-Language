import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 12, status: 'ready' });

// m12-arch split into two parts: Kernel layout -> Source tour.
// Source-tree paths and function names were checked against mainline Linux v6.6 (github.com/torvalds/linux);
// machine-specific values come from the course machine (x86-64 Ubuntu 24.04, kernel 7.0.0-43-generic, gcc 13.3).
export const parts: Lesson[] = [
  L({
    id: 'm12-arch.1', title: 'Kernel layout: user mode, kernel mode and system calls',
    summary: 'The kernel runs in a privileged CPU mode. A program reaches it only through numbered system calls.',
    prerequisites: ['m3-functions', 'm3-callstack'],
    intro: [
      'The **kernel** is the one program with full control of the hardware. It decides which program gets the CPU next and which memory each program may touch. It is the only code that talks to disks, network cards and timers. Every other program, your shell included, runs in **user mode** with limited rights. The CPU keeps the two levels apart: **user mode / kernel mode**.',
      'So a user program must ask the kernel for anything that touches the outside world: opening a file, sending a packet, even reading its own process ID. That request is a **system call (syscall)**, and it is a locked door with a numbered bell. **A program enters the kernel only through a system call.** The C library wraps each one in an ordinary function (`read`, `write`, `getpid`). Underneath, the wrapper puts the system call\'s number in a register and executes the CPU\'s `syscall` instruction. The CPU switches to **kernel mode** and jumps to a fixed entry point, which uses the number to pick the kernel function to run.',
      'When the kernel refuses a call, it returns a negative error number. The C library turns that into the return value -1 and stores the positive number in **errno**.',
      'Linux is a **monolithic kernel**. The scheduler, memory manager, filesystems, network stack and device drivers are compiled into one program and share one address space. A driver calls a memory-manager function with a plain C call, which is fast. The price: a bug in any driver can corrupt any part of the kernel. Extra code can be linked into the running kernel: each piece is a **loadable module (.ko)** file, and later lessons build and load them.',
    ],
    terms: [
      { term: 'Kernel', meaning: 'The privileged core of the operating system: schedules CPUs, manages memory, drives devices, and serves system calls.' },
      { term: 'User mode / kernel mode', meaning: 'CPU privilege levels. User mode cannot touch hardware or other processes\' memory; kernel mode can do anything (ring 3 and ring 0 on x86).' },
      { term: 'System call (syscall)', meaning: 'A numbered request from a program to the kernel, made with a special CPU instruction (`syscall` on x86-64).' },
      { term: 'Monolithic kernel', meaning: 'A kernel whose subsystems and drivers all run in kernel mode in one shared address space. Linux is one.' },
      { term: 'Loadable module (.ko)', meaning: 'A file of kernel code that can be linked into the running kernel and removed again without rebooting.' },
      { term: 'errno', meaning: 'In user space, the variable holding the reason for the last failed call. The kernel returns a negative error number (-EBADF is -9); the C library stores 9 in errno and returns -1.' },
    ],
    program: {
      realOnly: true,
      code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/syscall.h>

int main(void) {
    long a = getpid();                       // the C library wrapper
    long b = syscall(SYS_getpid);            // the same system call, by number
    printf("SYS_getpid = %d, same answer: %s\\n", SYS_getpid, a == b ? "yes" : "no");

    const char msg[] = "printed by the kernel's write path\\n";
    fflush(stdout);                          // print our buffered text first
    long n = syscall(SYS_write, 1, msg, strlen(msg));   // fd 1 = stdout
    printf("write to fd 1 returned %ld\\n", n);

    long bad = syscall(SYS_write, 99, msg, strlen(msg)); // fd 99 is not open
    printf("write to fd 99 returned %ld, errno %d (%s)\\n", bad, errno, strerror(errno));
    return 0;
}
`,
      note: 'Runs real system calls. getpid() and syscall(SYS_getpid) reach the same kernel function, so they agree (the program prints only "yes", not the PID itself). The write to fd 1 returns 35, the number of bytes in msg. The write to fd 99 is rejected by the kernel: the C library turns its -EBADF into -1 and errno 9, "Bad file descriptor". Open the System calls tab to see each call.',
    },
    internals: [
      '**Enter.** On x86-64 the `syscall` instruction saves the user instruction pointer, switches to kernel mode and jumps to `entry_SYSCALL_64` (arch/x86/entry/entry_64.S in Linux 6.6). That code switches to the task\'s kernel stack and saves the user registers.',
      '**Dispatch.** It then calls `do_syscall_64` (arch/x86/entry/common.c). The number in the rax register picks the handler: 0 is read, 1 is write, 39 is getpid.',
      '**Return.** The result goes back in rax, and the CPU returns to user mode.',
      '**Memory split.** Kernel and user memory are separated by address range. On x86-64 with 4-level paging, user space ends at 0x00007ffffffff000 and kernel addresses start with 0xffff…. Every process has its own user mappings; the kernel part is the same in all of them. The page tables mark kernel pages as supervisor-only, so user code that touches them faults.',
      '**Stability.** Details (optional): Linux keeps the **system call interface** stable, so a program built years ago still runs. The kernel\'s **internal** functions and structures, which modules use, change between releases. So a module is rebuilt for each kernel release, and the kernel checks which release a module was built for before loading it.',
    ],
    experiments: [
      'Example 1: `syscall(SYS_getpid)` and `getpid()` give the same number. Both execute the `syscall` instruction with 39 in rax. The wrapper is only a convenience.',
      'Example 2: `syscall(SYS_write, 1, msg, strlen(msg))` returns 35. msg holds 35 characters including the newline, and write returns how many bytes the kernel accepted.',
      'Example 3: `syscall(SYS_write, 99, msg, strlen(msg))` returns -1 with errno 9. The kernel saw that fd 99 is not open, before touching the data, and returned -EBADF. The C library converted that to -1 and errno = EBADF.',
      'Change the 99 to 2 (stderr) and predict the return value before running.',
    ],
    debug: {
      brief: 'A program calls `long r = syscall(SYS_write, 99, msg, len);` and then tests `if (r == -EBADF) puts("bad fd");`. fd 99 is not open, yet "bad fd" is never printed.',
      hint: 'What does the C library\'s syscall() function return when the kernel reports an error?',
      rootCause: 'The kernel does return -EBADF (-9), but the C library\'s syscall() wrapper converts any error into the return value -1 and stores the positive number 9 in errno. r is -1, never -9.',
      fix: 'Test the return value for -1 and then look at errno: `if (r == -1 && errno == EBADF) puts("bad fd");`',
    },
    quiz: [
      { q: 'A program calls `read()` on a file. In which CPU mode does the kernel code that does the read run?', options: ['Kernel mode, on behalf of the calling process', 'User mode, inside the C library', 'In a separate driver process', 'In the CPU\'s firmware'], answer: 0, explain: 'The syscall instruction switches to kernel mode, and the kernel\'s read code runs on the kernel stack of the same task that called read().' },
      { q: 'The program calls `syscall(SYS_write, 99, msg, len)` with fd 99 not open. What does the call return?', options: ['-1, and errno is EBADF', '0', 'len', '-9, and errno is unchanged'], answer: 0, explain: 'The kernel returns -EBADF; the C library\'s syscall() turns that into -1 and sets errno, which strerror describes as "Bad file descriptor".' },
      { q: 'What does "monolithic kernel" mean for Linux?', options: ['Scheduler, memory manager, filesystems and drivers all run in kernel mode in one address space', 'The kernel is one source file', 'Drivers run as separate user-mode processes', 'The kernel cannot be extended after boot'], answer: 0, explain: 'All subsystems share one address space and call each other directly. Modules can still be added at run time; they join that same address space.' },
    ],
    practical: { task: 'What is the system call number of getpid on x86-64? (The program prints it.)', accept: ['39'], hint: 'Look at the first line of the output.', explain: 'SYS_getpid is 39 on x86-64. Other architectures use different numbers, which is one reason programs call the C library wrappers instead.' },
  }),

  L({
    id: 'm12-arch.2', title: 'Source tour: where each subsystem lives',
    summary: 'The kernel source is organized by subsystem. A file\'s top-level directory tells you which part of the kernel it belongs to.',
    prerequisites: ['m12-arch.1'],
    intro: [
      'The kernel source is organized by **subsystem**: a major part of the kernel with its own directory and maintainers. Think of the tree as a building with one floor per subsystem. **The first directory in a path names the subsystem.** So `kernel/sched/fair.c` is core kernel code, and inside it, the scheduler.',
      'The top level of **mainline** Linux 6.6 holds these directories: `arch/` (everything CPU-specific: boot code, system-call entry, page tables; `arch/x86/` for PCs), `kernel/` (core code: the scheduler in `kernel/sched/`, signals, timers, the module loader in `kernel/module/`), `mm/` (memory management), `fs/` (the **VFS (virtual filesystem)** layer and every filesystem), `net/` (network protocols), `drivers/` (one subdirectory per device class), `include/` (headers), `init/` (start-up code), plus `block/`, `certs/`, `crypto/`, `io_uring/`, `ipc/`, `lib/`, `rust/`, `samples/`, `scripts/` (build tools), `security/`, `sound/`, `tools/`, `usr/`, `virt/`, `Documentation/` and `LICENSES/`.',
      'A distribution\'s **headers package** has the same layout but mostly no .c files. It is for building modules, not for reading the kernel.',
      'Kernel code is C (and since 6.1 partly Rust), but it is not linked with the C library. There is no `printf`, `malloc` or `fopen`. The kernel has its own helpers in `lib/` and its own logging in `kernel/printk/`. When you need something, look for the kernel\'s version of it.',
    ],
    terms: [
      { term: 'Subsystem', meaning: 'A major part of the kernel with its own directory and maintainers: memory management, networking, a filesystem, a driver class.' },
      { term: 'VFS (virtual filesystem)', meaning: 'The layer in fs/ that turns open/read/write on any file (disk file, pipe, device) into calls to the right filesystem or driver.' },
      { term: 'Mainline', meaning: 'The official Linux source tree maintained by Linus Torvalds; distributions add patches on top of it.' },
      { term: 'Headers package', meaning: 'The part of a kernel source tree a distribution installs for building modules: headers, Kconfig files and Makefiles, mostly without .c files.' },
    ],
    lab: { id: 'm12-callpath', props: { dev: 'zero', showOpen: false }, caption: 'Follow one read() from a program into the kernel: through glibc, the x86-64 system-call entry in arch/x86/entry/, the VFS in fs/read_write.c, and a driver in drivers/char/mem.c. Each box names the source directory where that code lives.' },
    program: {
      code: `#include <stdio.h>
#include <string.h>

// The top-level directory of a kernel source path names its subsystem.
static const char *dir[]  = {"arch", "kernel", "mm", "fs", "net", "drivers", "init"};
static const char *what[] = {"CPU-specific code", "core kernel", "memory management",
                             "VFS and filesystems", "networking", "device drivers", "start-up"};

int main(void) {
    const char *file[] = {"kernel/sched/fair.c", "mm/page_alloc.c", "net/ipv4/tcp.c",
                          "drivers/char/mem.c", "arch/x86/entry/entry_64.S", "init/main.c"};
    for (int f = 0; f < 6; f++) {
        char top[16];
        int i = 0;
        while (file[f][i] != '/' && i < 15) { top[i] = file[f][i]; i++; }
        top[i] = '\\0';                                  // the part before the first '/'
        for (int d = 0; d < 7; d++)
            if (strcmp(top, dir[d]) == 0)
                printf("%-26s -> %-8s %s\\n", file[f], top, what[d]);
    }
    return 0;
}
`,
      note: 'Six real file paths from Linux 6.6. For each one the program copies the characters before the first "/" into top, then looks top up in the dir table and prints the matching subsystem. Step the while loop on the first path and watch top fill with k, e, r, n, e, l.',
    },
    internals: [
      '**Landmarks.** All present in Linux 6.6: `init/main.c` defines `start_kernel()`, the first C function of the kernel proper. `kernel/sched/core.c` is the scheduler core, and `kernel/sched/fair.c`, `rt.c` and `deadline.c` are its policies. `mm/page_alloc.c` hands out physical pages; `mm/slub.c` is the small-object allocator. `fs/read_write.c` holds the read and write system calls. `net/core/` is protocol-independent networking, `net/ipv4/tcp.c` is TCP, `net/8021q/` is VLAN support. `drivers/char/mem.c` implements /dev/null and /dev/zero.',
      '**Headers package.** The one for the running kernel, `/lib/modules/$(uname -r)/build`, has the same top-level layout (on the course machine: arch, block, certs, crypto, Documentation, drivers, fs, include, init, io_uring, ipc, kernel, lib, mm, net, rust, samples, scripts, security, sound, tools, usr, virt). It holds mostly headers, Kconfig files and Makefiles. That is enough to build modules, not to read the kernel\'s .c files. For those, read the mainline tree for a named release.',
      '**Drivers.** Details (optional): `drivers/` is by far the largest directory. Its subdirectories follow the device class (`drivers/net/`, `drivers/pci/`, `drivers/usb/`, `drivers/char/`), and inside them, the vendor or the bus. Network switch hardware support, for example, lives under `drivers/net/ethernet/<vendor>/`.',
    ],
    experiments: [
      'Example 1: `kernel/sched/fair.c` starts with `kernel/`, so it is core kernel code. `sched/` narrows it to the scheduler. The program prints `kernel   core kernel` for it.',
      'Example 2: `arch/x86/entry/entry_64.S` is under `arch/` because system-call entry depends on the CPU\'s registers and instructions. An ARM64 kernel uses `arch/arm64/` instead. The rest of the tree is shared.',
      'Example 3: `drivers/char/mem.c` is where a read of /dev/zero ends up. In the lab, step through that read and note the three directories it passes: arch/, fs/ and drivers/.',
      'Add "fs/read_write.c" as a seventh path (change the loop bound to 7) and predict the line it prints.',
    ],
    debug: {
      brief: 'A first kernel module calls `printf("hi\\n")` to say hello. The build stops with a real error captured on the kernel 7.0 headers: `ERROR: modpost: "puts" [usesprintf.ko] undefined!`. The source never mentions `puts`.',
      hint: 'Where would `printf` come from inside the kernel? And why does the error name a different function?',
      rootCause: 'The kernel does not link against the C library: a module can only use symbols that the kernel or another module exports. modpost, the build step that checks every undefined symbol of a .ko, found no `puts` anywhere. The name is `puts` because gcc optimizes `printf` of a constant string ending in a newline into `puts`.',
      fix: 'Use the kernel\'s own logging: `pr_info("hi\\n");` (that is, `printk(KERN_INFO …)`, implemented in kernel/printk/). In general look for the kernel equivalent: `kmalloc` instead of `malloc`, string helpers from lib/, `pr_*` instead of `printf`.',
    },
    quiz: [
      { q: 'Where in the source tree is the x86-64 system-call entry code?', options: ['arch/x86/', 'kernel/', 'fs/', 'drivers/'], answer: 0, explain: 'Entry code depends on the CPU\'s instructions and registers, so it lives under arch/x86/ (arch/x86/entry/).' },
      { q: 'Which directory holds the scheduler?', options: ['kernel/sched/', 'mm/', 'arch/x86/sched/', 'drivers/sched/'], answer: 0, explain: 'The scheduler is core kernel code: kernel/sched/core.c and its policies fair.c, rt.c, deadline.c.' },
      { q: 'You want to read the code of the page allocator. Which file?', options: ['mm/page_alloc.c', 'kernel/page_alloc.c', 'drivers/mem/page_alloc.c', 'lib/page_alloc.c'], answer: 0, explain: 'Memory management lives in mm/; the physical page allocator is mm/page_alloc.c.' },
      { q: 'Why does the headers package under /lib/modules/$(uname -r)/build not help you read fs/read_write.c?', options: ['It holds mostly headers, Kconfig files and Makefiles, not the .c files', 'It is encrypted', 'fs/ is not part of the kernel', 'It only contains arch/'], answer: 0, explain: 'The headers package has the same directory layout but only what module builds need. Read .c files in the mainline tree for the matching release.' },
    ],
    practical: { task: 'Which top-level directory holds the TCP implementation, net/ipv4/tcp.c? (one word)', accept: ['net', 'net/'], hint: 'The first part of the path, before the first slash.', explain: 'net/ holds the network protocols; ipv4/ inside it holds IPv4 and the protocols built on it, such as TCP.' },
  }),
];
