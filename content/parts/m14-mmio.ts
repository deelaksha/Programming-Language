import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 14, status: 'ready' });

// m14-mmio split into 4 one-idea lessons: port I/O, mapping a register block, reading registers, writing them.
// All programs are simulated user-space MODELS (inb/outb/readl/writel are ordinary C functions over arrays).
// Kernel names were checked against the Linux 7.0 headers in /lib/modules/7.0.0-43-generic/build
// (arch/x86/include/asm/io.h, include/asm-generic/io.h, arch/arm64/include/asm/io.h, include/asm-generic/pci_iomap.h,
// include/linux/compiler_types.h); glibc's inb/outb/ioperm in /usr/include/x86_64-linux-gnu/sys/io.h (glibc 2.39).
// objdump listings and the ioperm/SIGSEGV result were produced on the course VM (gcc 13.3, binutils 2.42, normal user).
export const parts: Lesson[] = [
  L({
    id: 'm14-mmio.1', title: 'Port I/O',
    summary: 'x86 has a separate space of 65 536 I/O ports. Only the in and out instructions reach it, and user programs may not use them without permission.',
    prerequisites: ['m14-pci'],
    intro: [
      'x86 CPUs have two address spaces for talking to devices. One is ordinary memory addresses (the next parts). The other is the **I/O port space**: 65 536 **ports**, numbered 0x0000 to 0xFFFF. Think of it as a separate row of mailboxes. Only two instructions reach it, the **in / out** pair: `in` reads a port and `out` writes one. Each access moves 8, 16 or 32 bits.',
      'Old PC devices live there. The first serial port, **COM1**, is a 16550 **UART** whose eight registers are ports 0x3F8 to 0x3FF. Register 5, the **line status register (LSR)**, at port 0x3FD, says whether the transmitter is ready. A PCI I/O BAR (bit 0 = 1, from m14-pci) also places a device\'s registers in this space. Most other architectures have no port space at all, and new devices use memory BARs.',
      'Linux names these accesses **inb / outb**: `inb(port)` and `outb(value, port)`, with `inw/outw` for 16 bits and `inl/outl` for 32. **outb takes the value first, then the port.** glibc offers the same functions in `<sys/io.h>`. A user program may use them only after **ioperm** grants it those ports, and that needs root (the CAP_SYS_RAWIO capability). So the program is a **model**: inb and outb are ordinary C functions over an array that stands in for the UART.',
    ],
    terms: [
      { term: 'I/O port', meaning: 'One address in x86\'s separate port space (0x0000 to 0xFFFF), reached with in and out.' },
      { term: 'in / out', meaning: 'The x86 instructions that read and write an I/O port.' },
      { term: 'inb / outb', meaning: 'C functions (kernel and glibc) for an 8-bit port read and write: inb(port), outb(value, port).' },
      { term: 'ioperm', meaning: 'A Linux system call that gives a process access to a range of ports. It needs CAP_SYS_RAWIO (root).' },
      { term: 'UART', meaning: 'A serial-port controller. The PC\'s COM1 is a 16550-compatible UART at ports 0x3F8 to 0x3FF.' },
      { term: 'LSR', meaning: 'Line status register, UART register 5: bit 5 = transmit holding register empty, bit 6 = transmitter empty.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// MODEL of port I/O: the 8 ports of a 16550 UART at COM1 (0x3f8-0x3ff).
// Real code would call inb()/outb() from <sys/io.h>, after ioperm(), as root.
#define COM1 0x3f8
static uint8_t uart[8];

static void outb(uint8_t value, uint16_t port) { uart[port - COM1] = value; }
static uint8_t inb(uint16_t port) { return uart[port - COM1]; }

int main(void) {
    uart[5] = 0x60;                        // the UART's LSR: transmitter idle
    outb(0x5a, COM1 + 7);                  // register 7: scratch
    printf("port 0x%x scratch = 0x%02x\\n", COM1 + 7, inb(COM1 + 7));
    uint8_t lsr = inb(COM1 + 5);
    printf("port 0x%x LSR     = 0x%02x\\n", COM1 + 5, lsr);
    printf("ready to send: %s\\n", (lsr & 0x20) ? "yes" : "no");
    return 0;
}
`, note: 'A MODEL: uart[] plays the device. A register is found by its port number, base 0x3f8 plus the register number. Watch the order of outb\'s arguments: value first, then port. The scratch register (7) simply keeps what is written; old probe code wrote a value there and read it back to check that a UART was present. LSR 0x60 has bit 5 set, so a byte could be written to the transmit register.' },
    internals: [
      '**Instruction.** The in and out instructions take the port number in the DX register, or as an 8-bit constant for ports 0 to 255. The data goes in AL, AX or EAX. glibc\'s inb() is a one-instruction inline function: `__asm__ __volatile__ ("inb %w1,%0" ...)` in /usr/include/x86_64-linux-gnu/sys/io.h (glibc 2.39). The `_p` variants (inb_p, outb_p) add a write to port 0x80 as a short delay for very old hardware.',
      '**Permission check.** The CPU checks every in or out. The process must have the I/O privilege level, or the port\'s bits must be set in the task\'s I/O permission bitmap, which is what `ioperm(from, num, 1)` sets. Otherwise the instruction raises a general protection fault, and Linux delivers it as SIGSEGV. Captured on the course VM as a normal user: `ioperm(0x3f8, 8, 1)` failed with "Operation not permitted", and the following inb(0x3fd) killed the program with a segmentation fault.',
      '**Ownership.** /proc/ioports lists which driver owns which port range. A normal user sees every range as zeros (on the course VM, `0000-0000 : serial`); root sees the real numbers.',
      '**Either space.** In the kernel, `pci_iomap()` on an I/O BAR returns a token that `ioread32()`/`iowrite32()` turn into in/out instructions. So one driver can handle a device whose registers are in either space.',
    ],
    experiments: [
      'Example 1: the LSR reads 0x60 = binary 0110 0000. Bit 5 (transmit holding register empty) and bit 6 (transmitter empty) are set, so the driver may write the next byte to port 0x3F8. The program prints "ready to send: yes".',
      'Example 2: `outb(0x5a, 0x3ff)` then `inb(0x3ff)` returns 0x5a. Port 0x3FF is the scratch register, which stores whatever is written. With no UART present, the read would not return 0x5a.',
      'Example 3: as a normal user, `ioperm(0x3f8, 8, 1)` returns -1 with errno EPERM. An `inb(0x3fd)` after it is stopped by the CPU, and the process dies with SIGSEGV. Captured on the course VM; as root, the same program would read the real LSR.',
      'In the model, set uart[5] to 0x00 and run. What does "ready to send" print, and what would a driver do next?',
    ],
    debug: {
      brief: 'This model should print `scratch = 0x5a`, but it prints a different port and value. Run it.',
      code: `#include <stdio.h>
#include <stdint.h>

#define COM1 0x3f8
static uint8_t uart[8];

static void outb(uint8_t value, uint16_t port) {
    if (port < COM1 || port > COM1 + 7) { printf("no device at port 0x%x (value 0x%02x)\\n", port, value); return; }
    uart[port - COM1] = value;
}

int main(void) {
    outb(COM1 + 7, 0x5a);
    printf("scratch = 0x%02x\\n", uart[7]);
    return 0;
}
`,
      hint: 'Compare the call with outb\'s parameter list.',
      rootCause: 'outb takes the value first and the port second. The call passes the port as the value (0x3ff, cut down to the uint8_t 0xff) and 0x5a as the port, so the write goes to port 0x5a, where there is no UART, and the scratch register keeps 0x00. gcc -Wall warns about the cut-down constant ("-Woverflow").',
      fix: 'outb(0x5a, COM1 + 7);',
    },
    quiz: [
      { q: 'How many I/O ports does the x86 port space have?', options: ['65 536', '256', '4096', '2^32'], answer: 0, explain: 'Port numbers are 16 bits: 0x0000 to 0xFFFF.' },
      { q: 'In Linux and glibc, which call writes 0x41 to port 0x3f8?', options: ['outb(0x41, 0x3f8)', 'outb(0x3f8, 0x41)', 'inb(0x3f8, 0x41)', 'writeb(0x3f8, 0x41)'], answer: 0, explain: 'outb(value, port): the value comes first.' },
      { q: 'A normal user program calls inb(0x3fd) without ioperm(). What happens on x86-64 Linux?', options: ['The CPU faults and the process gets SIGSEGV', 'It reads 0xff', 'It reads 0', 'The kernel performs the read for it'], answer: 0, explain: 'The in instruction is privileged unless the process has been granted the port; the general protection fault becomes SIGSEGV.' },
      { q: 'Which instructions access x86 I/O ports?', options: ['in and out', 'mov and lea', 'push and pop', 'syscall and sysret'], answer: 0, explain: 'Port space is reached only by in/out (and their string forms ins/outs); ordinary mov instructions reach memory addresses.' },
    ],
    practical: { task: 'COM1\'s registers start at port 0x3f8. Which port number is the line status register (register 5)? (hex)', accept: ['0x3fd', '3fd', '0x03fd'], hint: 'Base plus register number.', explain: '0x3f8 + 5 = 0x3fd.' },
  }),

  L({
    id: 'm14-mmio.2', title: 'Mapping a register block',
    summary: 'A driver maps a memory BAR into kernel virtual memory with ioremap() or pci_iomap(). Each register is then at base + offset.',
    prerequisites: ['m14-mmio.1'],
    intro: [
      'With **memory-mapped I/O (MMIO)**, a memory BAR\'s window is a range of physical addresses where a load or store goes to the device instead of RAM. The window is like a control panel: each register sits at a fixed **register offset** from its start. If BAR1 is at 0xfe880000, the register at offset 0x08 is at physical address 0xfe880008.',
      'Kernel code also runs with virtual addresses (m2-mmu), so a driver cannot use the physical address as a pointer. It first **maps** the window with **ioremap / pci_iomap**. `ioremap(phys, size)` creates a kernel virtual mapping of the range. For a PCI BAR, `pci_iomap(pdev, bar, maxlen)` does the same from the BAR number (maxlen 0 maps the whole BAR). It is an **uncached mapping**, so every access really reaches the device. `iounmap()` / `pci_iounmap()` remove it.',
      'Both return a pointer of type `void __iomem *`. The **__iomem** mark says "device memory": **never dereference it directly; pass it to an accessor with a register offset** (the next two parts).',
      'In the model, a static array plays the device and a `volatile uint32_t *` plays the mapped pointer. Registers are 32 bits wide, so register offset / 4 gives the array index.',
    ],
    terms: [
      { term: 'MMIO', meaning: 'Memory-mapped I/O: device registers reached with ordinary loads and stores at addresses inside a memory BAR.' },
      { term: 'Register offset', meaning: 'A register\'s distance in bytes from the start of the BAR window.' },
      { term: 'ioremap / pci_iomap', meaning: 'Kernel functions that map a device\'s physical address range into kernel virtual memory, uncached.' },
      { term: '__iomem', meaning: 'An annotation on pointers to device memory. The sparse checker warns if one is dereferenced directly.' },
      { term: 'Uncached mapping', meaning: 'A mapping where the CPU keeps no cache copy: every read and write goes to the device.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// MODEL: a 16-byte register block. In a driver, ioremap(0xfe880000, 4096)
// would return the pointer; here a static array stands in for the device.
#define BAR_PHYS   0xfe880000u
#define REG_ID     0x00
#define REG_CTRL   0x04
#define REG_STATUS 0x08
static uint32_t device[4] = {0xc0de0001u, 0x0u, 0x1u, 0x0u};

int main(void) {
    volatile uint32_t *regs = device;        // stands in for the mapped pointer
    int offs[3] = {REG_ID, REG_CTRL, REG_STATUS};
    for (int i = 0; i < 3; i++) {
        int off = offs[i];
        printf("offset 0x%02x  phys 0x%08x  value 0x%08x\\n",
               off, BAR_PHYS + off, regs[off / 4]);
    }
    return 0;
}
`, note: 'A MODEL: device[] plays the register block and regs plays the pointer ioremap() would return. Offsets are in bytes, as in a datasheet; regs counts in 4-byte registers, so the code divides by 4. The physical address of each register is just the BAR address plus its offset.' },
    internals: [
      '**Probe.** A typical PCI driver probe does, in order: `pci_enable_device(pdev)` (turns on decoding in the command register), `pci_request_regions(pdev, name)` (claims the BARs so no other driver uses them), then `regs = pci_iomap(pdev, 0, 0)`. Declarations checked in include/linux/pci.h and include/asm-generic/pci_iomap.h, Linux 7.0. Remove undoes them in reverse order.',
      '**Map.** ioremap() reserves a range of kernel virtual addresses. It fills page-table entries that point at the device\'s physical range, with caching disabled (arch/x86/include/asm/io.h: "The default ioremap() behavior is non-cached"). A cached mapping would be a bug: the CPU could answer a read from a stale cache line, or write a value back to the device later, at a time nobody chose. `ioremap_wc()` maps with write-combining instead, which is allowed only for prefetchable BARs such as a frame buffer.',
      '**Check.** `__iomem` is defined in include/linux/compiler_types.h as `__attribute__((noderef, address_space(__iomem)))` when the sparse checker runs (make C=1), and as nothing otherwise. So gcc itself never complains.',
      '**User space.** Root can mmap /sys/bus/pci/devices/<address>/resource1 to reach BAR1 directly. On the course VM those files are mode 0600, owned by root, so a normal user cannot open them.',
    ],
    experiments: [
      'Example 1: BAR1 at 0xfe880000, register at offset 0x0c: the physical address is 0xfe880000 + 0x0c = 0xfe88000c. After mapping, the driver only uses the mapped base plus 0x0c. The physical address never appears in its code again.',
      'Example 2: with `volatile uint32_t *regs`, `regs[REG_STATUS / 4]` is regs[2], the 4-byte register at byte offset 8. Pointer arithmetic counts whole uint32_t elements, not bytes.',
      'Example 3: a 4 KiB BAR at 0xfe880000 is mapped with `ioremap(0xfe880000, 0x1000)` or `pci_iomap(pdev, 1, 0)`. The last 32-bit register it can hold is at offset 0xffc.',
      'Add a fourth register REG_DATA at offset 0x0c to the model and print it.',
    ],
    debug: {
      brief: 'The status register is at byte offset 0x08, but this program reads outside the 4-register block (the simulator warns). Run it.',
      code: `#include <stdio.h>
#include <stdint.h>

#define REG_STATUS 0x08
static uint32_t device[4] = {0xc0de0001u, 0x0u, 0x1u, 0x0u};

int main(void) {
    volatile uint32_t *regs = device;
    printf("STATUS = 0x%08x\\n", *(regs + REG_STATUS));
    return 0;
}
`,
      hint: 'How many bytes does regs + 1 move forward?',
      rootCause: 'regs points to uint32_t, so regs + 8 moves 8 registers (32 bytes) forward, past the end of the 16-byte block: reading there is undefined behaviour, and whatever it prints is not the status register. REG_STATUS is a byte offset, but it was used as an element count.',
      fix: 'Divide by the register size: regs[REG_STATUS / 4]. (Kernel code avoids this by keeping the base as void __iomem * and writing readl(base + REG_STATUS): GNU C adds byte offsets to void pointers.)',
    },
    quiz: [
      { q: 'What does ioremap() return?', options: ['A kernel virtual address (void __iomem *) that maps the device\'s physical range, uncached', 'A copy of the device registers in RAM', 'The physical address of the BAR', 'A file descriptor for the device'], answer: 0, explain: 'Kernel code uses virtual addresses; ioremap builds a mapping with attributes suitable for device registers.' },
      { q: 'regs is a `volatile uint32_t *`. How many bytes past regs is regs + 2?', options: ['8', '2', '4', '16'], answer: 0, explain: 'Pointer arithmetic counts elements: 2 × sizeof(uint32_t) = 8 bytes.' },
      { q: 'Why must a register window be mapped uncached?', options: ['A cached copy could be stale, and cached writes could reach the device late', 'Uncached memory is faster', 'Caches cannot hold 32-bit values', 'The BAR is too large for the cache'], answer: 0, explain: 'Registers change on their own and react to every access; a cache would hide reads and delay writes.' },
      { q: 'What does gcc (without sparse) do with the `__iomem` annotation?', options: ['Nothing: it is defined as empty', 'It refuses to compile a dereference', 'It makes the pointer volatile', 'It maps the address uncached'], answer: 0, explain: 'compiler_types.h defines __iomem as an attribute only when the sparse checker runs; for gcc it is empty.' },
    ],
    practical: { task: 'A BAR starts at physical address 0xfe880000. What is the physical address of the register at offset 0x10? (hex)', accept: ['0xfe880010', 'fe880010'], hint: 'Base plus offset.', explain: '0xfe880000 + 0x10 = 0xfe880010.' },
  }),

  L({
    id: 'm14-mmio.3', title: 'Reading registers: readl and volatile',
    summary: 'Every readl() is one real read from the device. The value can change by itself, and the read itself can change the device.',
    prerequisites: ['m14-mmio.2'],
    intro: [
      '**readl** reads one 32-bit register and returns its value: `readl(addr)`. `readb`, `readw` and `readq` read 8, 16 and 64 bits. Each call is a real bus read: the CPU sends a request to the device and waits for the answer (a non-posted read, from m14-pci.2).',
      'A register is not RAM. It is more like a mailbox the device fills and empties on its own. Its value can change although the program never wrote it: a "ready" bit the device sets when it finishes. And the read itself can have a **side effect** on the device. A **read-to-clear** register returns its bits and then clears them, and a data register returns the next received byte each time.',
      'So a driver uses **polling** on a status register, reading it again and again. **A side-effecting register is read exactly once, and the value kept in a variable.**',
      'Plain C does not know this. To the compiler, reading the same location twice with no store in between must give the same value, so it may read once and reuse it. **volatile** forbids that: every access to a volatile object must really happen, as written. readl() uses a volatile access internally. The program models a status register and a read-to-clear register with functions that count and change on each read.',
    ],
    terms: [
      { term: 'readl', meaning: 'Kernel accessor: one 32-bit MMIO read, little-endian, with ordering guarantees.' },
      { term: 'Polling', meaning: 'Reading a status register repeatedly until a bit shows the device is ready.' },
      { term: 'Read-to-clear', meaning: 'A register whose bits are cleared by the device when it is read.' },
      { term: 'Side effect', meaning: 'A change caused by the access itself, such as a read that clears a bit or removes a byte from a FIFO.' },
      { term: 'volatile', meaning: 'A C qualifier: every read and write of the object must be performed, as written, in order.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// MODEL: a status register whose ready bit the device sets on the 3rd read,
// and an interrupt cause register (ICR) the device clears when it is read.
static int reads = 0;
static uint32_t icr = 0x84;                  // bit 7 = RX, bit 2 = link change

static uint32_t readl_status(void) { reads++; return reads >= 3 ? 0x1u : 0x0u; }
static uint32_t readl_icr(void) { uint32_t v = icr; icr = 0; return v; }

int main(void) {
    while (!(readl_status() & 0x1u))
        ;                                    // poll: every pass is a new read
    printf("ready after %d reads\\n", reads);
    uint32_t cause = readl_icr();            // read once, keep the value
    printf("ICR = 0x%02x, read again = 0x%02x\\n", cause, readl_icr());
    printf("RX: %s, link change: %s\\n",
           (cause & 0x80u) ? "yes" : "no", (cause & 0x04u) ? "yes" : "no");
    return 0;
}
`, note: 'A MODEL: the two functions play the device. Step the while loop: the same register gives 0, 0, then 1, which plain memory never does. Then ICR: the first read returns 0x84 and clears it, the second returns 0x00. The driver decides from cause, the value it saved, so both events are handled.' },
    internals: [
      '**Compile.** Real evidence for volatile, compiled with gcc 13.3 -O2 on x86-64 Ubuntu and disassembled with objdump 2.42. `void wait_ready_plain(uint32_t *status) { while (!(*status & 1)) ; }` became `testb $0x1,(%rdi)` / `jne 10` / `jmp 9`: one read, then, if the bit was 0, a jump to itself forever, with no read inside the loop. The same function with `volatile uint32_t *status` became `mov (%rdi),%eax` / `test $0x1,%al` / `je 28`: a fresh load on every pass.',
      '**Accessor.** readl vs __raw_readl, from the Linux 7.0 headers. On x86 (arch/x86/include/asm/io.h) both are one `movl` through a volatile pointer, generated by the same macro. readl adds a "memory" clobber, a compiler barrier that stops gcc from moving ordinary memory accesses across it; `__raw_readl` (= `__readl`) does not.',
      '**Generic contract.** The generic version (include/asm-generic/io.h, also used by arm64) shows the full contract. `__raw_readl` is a bare volatile load in CPU byte order. readl() is a barrier, then `__le32_to_cpu(__raw_readl(addr))`, then another barrier. `readl_relaxed()` keeps the byte swap but drops the ordering against ordinary memory. Drivers use readl unless they have a reason not to.',
      '**Bus round trip.** Reads are expensive: the CPU waits for the request to reach the device and the completion to come back, typically hundreds of nanoseconds or more. So drivers avoid MMIO reads on fast paths, and never add "harmless" extra reads of status, FIFO or read-to-clear registers.',
    ],
    experiments: [
      'Example 1: the polling loop calls readl_status three times and gets 0, 0, 1. Its body is empty. The loop ends only because the register changed by itself, and the program prints "ready after 3 reads".',
      'Example 2: ICR starts at 0x84. The first read returns 0x84 and the device clears it. The second read returns 0x00. The program prints "ICR = 0x84, read again = 0x00".',
      'Example 3: the plain-pointer poll loop compiled with gcc -O2 tests the register once (`testb $0x1,(%rdi)`) and then runs `jmp 9`, a jump to itself. If the bit was 0 at that moment, the driver hangs even after the device sets it. With volatile, the load `mov (%rdi),%eax` is inside the loop.',
      'Compile the two wait_ready functions yourself with `gcc -O2 -c` and `objdump -d`, then try -O0. Why does -O0 hide the bug?',
    ],
    debug: {
      brief: 'An interrupt handler reads the cause register and handles nothing, although both causes were pending. Someone added a debug print. Run it.',
      code: `#include <stdio.h>
#include <stdint.h>

// MODEL: ICR is read-to-clear. Bit 7 = packet received, bit 2 = link change.
uint32_t icr = 0x84;                  // both causes pending

uint32_t readl_icr(void) {
    uint32_t v = icr;
    icr = 0;                          // the device clears ICR when it is read
    return v;
}

int main(void) {
    printf("debug: ICR = 0x%x\\n", readl_icr());   // added while debugging
    uint32_t cause = readl_icr();
    if (cause & 0x80) printf("handle RX\\n");
    if (cause & 0x04) printf("handle link change\\n");
    printf("handler done, cause was 0x%x\\n", cause);
    return 0;
}
`,
      hint: 'What does reading ICR do to its value?',
      rootCause: 'ICR is read-to-clear. The debug printf reads it once (getting 0x84) and the device clears it; the handler\'s own read then returns 0, so neither the RX nor the link-change cause is handled. With real hardware those events are lost.',
      fix: 'Read side-effecting registers exactly once into a variable and use (and print) that variable: uint32_t cause = readl_icr(); printf("debug: ICR = 0x%x\\n", cause);',
    },
    quiz: [
      { q: 'gcc -O2 compiles `while (!(*status & 1)) ;` where status is a plain `uint32_t *`. What can happen?', options: ['It reads *status once and may loop forever without reading again', 'It reads *status on every pass', 'It refuses to compile an empty loop', 'It makes status volatile automatically'], answer: 0, explain: 'Nothing in the loop writes *status, so the compiler may load it once. The course VM\'s objdump shows exactly that: one testb, then jmp to itself.' },
      { q: 'A read-to-clear register holds 0x84. The driver reads it twice. What does the second read return (if nothing new happens)?', options: ['0x00', '0x84', '0x04', '0x80'], answer: 0, explain: 'The first read returned the bits and cleared them.' },
      { q: 'In the generic kernel implementation, what does readl() add on top of __raw_readl()?', options: ['Little-endian conversion and ordering barriers', 'Caching of the value', 'A retry if the device does not answer', 'Nothing: they are identical everywhere'], answer: 0, explain: 'readl = barrier, __le32_to_cpu(__raw_readl(addr)), barrier. __raw_readl is a bare volatile load.' },
      { q: 'Does the CPU wait for an MMIO read to finish?', options: ['Yes: it needs the value, which comes back from the device', 'No: reads are posted', 'Only on PCIe 1.0', 'Only for 64-bit reads'], answer: 0, explain: 'A read is non-posted: the data arrives in the device\'s completion.' },
    ],
    practical: { task: 'In the program, change `reads >= 3` to `reads >= 5` and run. What does the first line print?', accept: ['ready after 5 reads'], hint: 'The loop keeps reading until the ready bit is 1.', explain: 'The ready bit appears on the 5th read, so the loop runs five times.' },
  }),

  L({
    id: 'm14-mmio.4', title: 'Writing registers: writel',
    summary: 'writel() sends one 32-bit write to a register. What the write does depends on the register: stored, ignored, self-clearing or write-1-to-clear.',
    prerequisites: ['m14-mmio.3'],
    intro: [
      '**writel** writes 32 bits to a register: `writel(value, addr)`. `writeb`, `writew` and `writeq` write 8, 16 and 64 bits. As with outb, the value comes first. It is a **posted write**: the CPU drops it in the post and does not wait for it to reach the device. To be sure it has arrived, a driver reads any register of the same device afterwards. That read cannot complete before the earlier write.',
      'What a write does depends on the register. A **read-only** register (an ID) ignores it. A control register stores it, but some bits are self-clearing: writing 1 to a reset bit starts a reset, and the device sets the **self-clearing bit** back to 0. A **write-1-to-clear (W1C)** status register clears exactly the bits written as 1 and leaves the bits written as 0 alone.',
      'To change one bit of a control register, a driver does a **read-modify-write**: read it, change the bit, write it back. **Never read-modify-write a W1C register**: writing back what was read clears every pending bit. The program models the three kinds of register.',
    ],
    terms: [
      { term: 'writel', meaning: 'Kernel accessor: one 32-bit MMIO write, writel(value, addr), little-endian, with ordering guarantees.' },
      { term: 'Posted write', meaning: 'A write the CPU sends without waiting for the device to receive it.' },
      { term: 'Self-clearing bit', meaning: 'A bit that starts an action when written as 1 and is reset to 0 by the device.' },
      { term: 'Write-1-to-clear (W1C)', meaning: 'A register bit that is cleared by writing 1 to it. Writing 0 leaves it unchanged.' },
      { term: 'Read-modify-write', meaning: 'Read a register, change some bits in the value, write the value back.' },
    ],
    lab: { id: 'm14-nic', props: { start: 'none' }, caption: 'Step through the bring-up of the simulated NIC. Every step is one MMIO access to a register at an offset in BAR 0: a read-modify-write of CTRL with a self-clearing reset bit, then the ring registers, the interrupt mask and finally RCTL.EN. The register table highlights each access.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// MODEL of three registers and what the device does when each is written.
#define REG_ID     0x00   // read-only
#define REG_CTRL   0x04   // bit 0 = enable, bit 31 = reset (self-clearing)
#define REG_STATUS 0x08   // write 1 to clear
static uint32_t regs[3] = {0xc0de0001u, 0x0u, 0x3u};

static uint32_t readl(int off) { return regs[off / 4]; }
static void writel(uint32_t val, int off) {
    if (off == REG_ID) return;                                // ignored
    if (off == REG_STATUS) { regs[off / 4] &= ~val; return; } // W1C
    regs[off / 4] = val & ~0x80000000u;                       // reset bit clears itself
}

int main(void) {
    writel(0xdeadbeefu, REG_ID);
    printf("ID     = 0x%08x after writing 0xdeadbeef\\n", readl(REG_ID));
    writel(0x80000001u, REG_CTRL);
    printf("CTRL   = 0x%08x after writing 0x80000001\\n", readl(REG_CTRL));
    writel(0x2u, REG_STATUS);
    printf("STATUS = 0x%x after writing 0x2 to 0x3\\n", readl(REG_STATUS));
    return 0;
}
`, note: 'A MODEL: writel here is an ordinary function that does what the device would do. Step each writel and watch regs: the ID does not change, the reset bit (bit 31) is gone at once, and writing 0x2 to STATUS clears only bit 1.' },
    internals: [
      '**Compile.** volatile matters for writes too. Compiled with gcc 13.3 -O2 (objdump 2.42), `*ctrl = 1; *ctrl = 0;` through a plain `uint32_t *` became a single `movl $0x0,(%rdi)`. The first store was removed, because the second overwrites it. Through `volatile uint32_t *`, both `movl $0x1,(%rdi)` and `movl $0x0,(%rdi)` remain, so the device sees the 1 and then the 0.',
      '**Barrier.** writel vs __raw_writel, from the Linux 7.0 headers. The generic writel() (include/asm-generic/io.h) is `__io_bw()`, then `__raw_writel(cpu_to_le32(value), addr)`, then `__io_aw()`. `__io_bw()` defaults to wmb() and is `dma_wmb()` on arm64. It makes sure ordinary memory stores made before writel() are visible to the device before the register write arrives: for example, a buffer in RAM that the write tells the device to read.',
      '**Variants.** `writel_relaxed()` leaves that barrier out, and `__raw_writel()` also skips the byte swap. On x86, where stores are not reordered with other stores, writel and __raw_writel are the same `movl`; writel only adds a "memory" compiler barrier.',
      '**Read-back.** The CPU does not wait for a posted write, so it may still be on its way when the next instruction runs. When the time matters (before a delay that a datasheet requires after reset, or before freeing something the device was told to stop using), drivers read a register of the same device. The read\'s completion cannot overtake the earlier posted write.',
    ],
    experiments: [
      'Example 1: writing 0xdeadbeef to the read-only ID register changes nothing: the next read still returns 0xc0de0001. Drivers read the ID during probe to check they are talking to the right chip. They never store anything there.',
      'Example 2: writing 0x80000001 to CTRL starts a reset (bit 31) and sets enable (bit 0). The reset bit clears itself, so CTRL reads back 0x00000001.',
      'Example 3: STATUS is 0x3 (two events pending). Writing 0x2 clears bit 1 only. STATUS reads back 0x1, and the event in bit 0 is still waiting to be handled.',
      'In the program, write 0x1 to REG_STATUS instead of 0x2. Predict STATUS afterwards.',
      'In the lab, find the read-modify-write of CTRL. Why does the driver read CTRL before setting the reset bit?',
    ],
    debug: {
      brief: 'The driver wants to acknowledge only event 1 (bit 1) and keep event 0 pending for later, but both bits end up cleared. Run it.',
      code: `#include <stdio.h>
#include <stdint.h>

// MODEL: STATUS is write-1-to-clear. Bit 0 and bit 1 are both pending.
uint32_t status = 0x3;

uint32_t readl_status(void) { return status; }
void writel_status(uint32_t val) { status &= ~val; }

int main(void) {
    writel_status(readl_status() | 0x2);    // "set" bit 1 to acknowledge it
    printf("STATUS = 0x%x\\n", readl_status());
    return 0;
}
`,
      hint: 'What value is actually written, and what does writing 1 do to each bit of a W1C register?',
      rootCause: 'The read-modify-write writes back 0x3 | 0x2 = 0x3. In a W1C register every 1 written clears that bit, so bit 0, which the driver wanted to keep, is cleared too, and that event is lost.',
      fix: 'Write only the bits to clear, without reading first: writel_status(0x2);',
    },
    quiz: [
      { q: 'A W1C status register reads 0b11. The driver writes 0b01. What does it read next (if nothing new happens)?', options: ['0b10', '0b01', '0b00', '0b11'], answer: 0, explain: 'Writing 1 clears bit 0; writing 0 to bit 1 leaves it set.' },
      { q: 'Which access returns before the device has received it?', options: ['A posted MMIO write', 'An MMIO read', 'A configuration-space read', 'None'], answer: 0, explain: 'Writes are posted. Reads wait for the device\'s reply, and cannot overtake earlier writes to the same device.' },
      { q: 'gcc -O2 compiles `*ctrl = 1; *ctrl = 0;` through a plain `uint32_t *`. What does the course VM\'s objdump show?', options: ['One store of 0', 'Two stores, 1 then 0', 'One store of 1', 'No stores at all'], answer: 0, explain: 'The first store is dead as far as C is concerned, so it is removed: `movl $0x0,(%rdi)` only. volatile keeps both.' },
      { q: 'Which call writes 0x1 to the register at offset 0x04 of a mapped BAR whose base is `base`?', options: ['writel(0x1, base + 0x04)', 'writel(base + 0x04, 0x1)', 'readl(base + 0x04, 0x1)', '*(base + 0x04) = 0x1'], answer: 0, explain: 'writel(value, addr): value first. A direct dereference of an __iomem pointer is exactly what the accessors exist to avoid.' },
    ],
    practical: { task: 'Which kernel accessor writes a 32-bit value to an MMIO register? (function name only)', accept: ['writel', 'writel()', 'iowrite32', 'iowrite32()'], hint: 'b/w/l/q = 8/16/32/64 bits.', explain: 'writel(value, addr). iowrite32() is the variant that also works with port I/O tokens from pci_iomap.' },
  }),
];
