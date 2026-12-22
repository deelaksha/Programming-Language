import { Lesson } from '../lib/lesson-types';

// Module 8: operating system internals. Real-mode programs run under gcc + gdb + strace in the sandbox.
// Quoted command output was captured on the course machine: a QEMU/KVM guest (SeaBIOS 1.16.3) running
// Ubuntu 24.04 with Linux 7.0.0-43-generic, gcc 13.3, strace 6.8; and in the sandbox (Debian 12, gcc 12.2,
// same host kernel).
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

export const module8: Lesson[] = [
  L({
    id: 'm8-firmware', title: 'BIOS, UEFI and boot loaders', level: 'beginner',
    summary: "What runs before the operating system: the CPU's reset vector, BIOS or UEFI firmware, the MBR and GPT partition tables, and the boot loader that loads the kernel.",
    prerequisites: ['m1-endian', 'm1-octal-hex'],
    intro: [
      "At power-on RAM is empty and no operating system is in memory. Something must run first, find the OS on a disk, load it and start it. That is the **firmware**: a program in a flash chip on the motherboard. PCs have used two kinds. The legacy **BIOS** (Basic Input/Output System) comes from the original IBM PC of 1981. Its replacement, **UEFI** (Unified Extensible Firmware Interface), is what most PCs and servers of the last decade use.",
      "Every x86 CPU starts the same way. Out of reset it is in 16-bit **real mode** and fetches its first instruction from physical address `0xFFFFFFF0`, 16 bytes below 4 GiB. That address is the **reset vector**, and the chipset maps the firmware flash chip there. The firmware then runs the **POST** (Power-On Self-Test): it makes RAM usable, finds the PCI devices, maps which physical addresses are RAM, and picks a boot device.",
      "A legacy BIOS knows almost nothing about disks. A disk is read in 512-byte **sectors**, numbered 0, 1, 2 … by their **LBA**. The BIOS loads sector 0 into memory at `0x7C00` and jumps to it, but only if it ends with the bytes `0x55 0xAA`. That sector is the **MBR** (Master Boot Record): 446 bytes of boot code, a **partition table** of four 16-byte entries, and the signature. 446 bytes are too few for a real boot loader, so they only load a bigger second stage.",
      "UEFI is a small operating environment of its own. It reads the **GPT** partition table and the FAT filesystem, and keeps its boot settings in **NVRAM variables**. To boot, it runs an executable file from the **ESP** (EFI System Partition), for example `\\EFI\\ubuntu\\shimx64.efi`. With **Secure Boot** on, it checks that file's signature first. Either way, the firmware ends by starting a **boot loader (GRUB)**: it loads the kernel (`vmlinuz`) and the initial RAM disk (`initrd.img`), hands the kernel its command line, and jumps to it. **Firmware finds the boot loader; the boot loader loads the kernel.** The course machine is a VM with SeaBIOS 1.16.3, a legacy BIOS, booting a GPT disk: GRUB's second stage sits in a 1 MiB **BIOS boot partition**.",
    ],
    terms: [
      { term: 'Firmware', meaning: 'Software in a flash chip on the board that runs before any operating system.' },
      { term: 'BIOS', meaning: 'Basic Input/Output System: the original PC firmware. It loads sector 0 of a disk and jumps to it.' },
      { term: 'UEFI', meaning: 'Unified Extensible Firmware Interface: modern firmware that reads GPT and FAT, runs .efi programs and keeps boot entries in NVRAM.' },
      { term: 'Reset vector', meaning: 'The fixed address of the first instruction after reset: 0xFFFFFFF0 on x86.' },
      { term: 'Real mode', meaning: 'The 16-bit mode of the 8086, with 1 MiB of addressable memory. Every x86 CPU still starts in it.' },
      { term: 'POST', meaning: 'Power-On Self-Test: the firmware initialises and checks RAM and devices.' },
      { term: 'Sector, LBA', meaning: 'A sector is the smallest unit a disk reads or writes (traditionally 512 bytes). LBA (Logical Block Address) numbers sectors 0, 1, 2 … from the start of the disk.' },
      { term: 'MBR', meaning: 'Master Boot Record: sector 0 of a BIOS-partitioned disk. Boot code, four partition entries, signature 55 AA.' },
      { term: 'Partition table', meaning: 'A list on the disk of where each partition (a slice of the disk) starts, how long it is and what it holds.' },
      { term: 'GPT', meaning: 'GUID Partition Table: the UEFI partition format. 64-bit sector numbers, usually 128 entries, a backup copy at the end of the disk.' },
      { term: 'ESP', meaning: 'EFI System Partition: a FAT partition holding the .efi boot loaders UEFI firmware can run.' },
      { term: 'NVRAM variables', meaning: 'Settings UEFI keeps in flash, such as BootOrder and the Boot#### entries.' },
      { term: 'Secure Boot', meaning: 'A UEFI feature: the firmware runs a boot loader only if its signature matches a trusted key.' },
      { term: 'Boot loader (GRUB)', meaning: 'Loads the kernel and initial RAM disk into memory and starts the kernel with a command line.' },
    ],
    lab: { id: 'm8-boot', props: { part: 'firmware', firmware: 'bios' }, caption: 'Step from power-on to the moment the kernel is loaded, first along the legacy BIOS path the course machine really took (with its captured firmware and disk facts), then switch to UEFI and compare which stages disappear and which appear.' },
    program: { note: "Runs in the simulator. A model of the last 66 bytes of an MBR (example values, laid out exactly as on disk). Step into le32 and watch four bytes become one 32-bit number, lowest byte first.", code: `#include <stdio.h>
#include <stdint.h>

// A model of the end of a Master Boot Record (MBR): the first 512-byte sector of a disk
// partitioned the BIOS way. Bytes 0..445 are boot code, bytes 446..509 hold four 16-byte
// partition entries, bytes 510..511 are the boot signature 55 AA.
// tail[0] is byte 446 of the sector. The values are an example, laid out as on a real disk.
uint8_t tail[66] = {
    // entry 1: status, CHS first (3 bytes), type, CHS last (3 bytes), first LBA (4), sector count (4)
    0x80, 0x20, 0x21, 0x00, 0x83, 0xfe, 0xff, 0xff, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x20, 0x00,
    // entry 2
    0x00, 0xfe, 0xff, 0xff, 0x82, 0xfe, 0xff, 0xff, 0x00, 0x08, 0x20, 0x00, 0x00, 0x00, 0x10, 0x00,
    // entries 3 and 4 are unused (all zero)
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    // boot signature
    0x55, 0xaa
};

// x86 stores multi-byte numbers little-endian: the lowest byte comes first.
uint32_t le32(int at) {
    return (uint32_t)tail[at] | ((uint32_t)tail[at + 1] << 8) |
           ((uint32_t)tail[at + 2] << 16) | ((uint32_t)tail[at + 3] << 24);
}

int main(void) {
    if (tail[64] != 0x55 || tail[65] != 0xaa) {
        printf("no boot signature: the BIOS would skip this disk\\n");
        return 0;
    }
    printf("boot signature 55 aa found\\n");
    for (int e = 0; e < 4; e++) {
        int at = e * 16;                 // each entry is 16 bytes
        uint8_t type = tail[at + 4];
        if (type == 0) {
            printf("entry %d: unused\\n", e + 1);
            continue;
        }
        uint32_t first = le32(at + 8);
        uint32_t count = le32(at + 12);
        printf("entry %d: type 0x%02x%s, first sector %u, %u sectors = %u MiB\\n",
               e + 1, type, tail[at] == 0x80 ? " (bootable)" : "",
               first, count, count / 2048);   // 2048 sectors of 512 bytes = 1 MiB
    }
    return 0;
}
` },
    internals: [
      "**Partition entry.** Each 16-byte MBR entry is: byte 0 status (`0x80` = bootable), bytes 1–3 the start as an old cylinder/head/sector triple, byte 4 the partition **type** (`0x83` Linux, `0x82` Linux swap, `0x07` NTFS/exFAT, `0xEF` EFI System, `0xEE` GPT protective), bytes 5–7 the end in CHS form, bytes 8–11 the first sector (LBA) and bytes 12–15 the number of sectors. Both of the last two are 32-bit **little-endian**. Modern tools ignore the CHS fields and use the LBA ones.",
      "**2 TiB limit, then GPT.** The 32-bit sector count is the famous MBR limit: 2³² sectors × 512 bytes = 2 TiB. GPT fixes it with 64-bit sector numbers. A GPT disk starts with a **protective MBR** (one entry of type `0xEE` covering the disk, so old tools do not think it is empty). At LBA 1 comes a header beginning with the 8 ASCII bytes `EFI PART`, then the entry array (usually 128 entries of 128 bytes, each with a type GUID and a unique GUID). A copy of header and entries sits at the end of the disk, and both carry CRC32 checksums. The course machine's 4.4 TB disk could not be described by an MBR at all; `lsblk` reports it as `gpt`.",
      "**GRUB stages.** On a BIOS machine `boot.img` (446 bytes, in sector 0) loads `core.img`: GRUB's kernel plus just the modules needed to read the partition table and the filesystem holding `/boot`. On a GPT disk core.img lives in the BIOS boot partition, a small raw partition with no filesystem (`vda1`, 1 MiB, on the course machine). On an MBR disk it is squeezed into the unused sectors between sector 0 and the first partition, which usually starts at sector 2048. Everything else, including the menu, comes from `/boot/grub/` (289 module files in `/boot/grub/i386-pc` on the course machine). On UEFI there is no sector 0 code: the firmware runs `grubx64.efi` (via shim when Secure Boot is on) directly from the ESP.",
      "**Firmware services.** A BIOS offers services through software interrupts that only work in real mode: `INT 13h` reads disk sectors, `INT 10h` drives the display, `INT 15h` with `AX=E820h` returns the physical memory map. Linux uses the E820 map during boot and prints it (`BIOS-e820: [mem 0x0000000000100000-0x000000007ffdafff] System RAM` is a real line from the course machine), then never calls the BIOS again. UEFI offers **boot services** (memory allocation, file and disk access, drivers) that disappear when the OS calls `ExitBootServices()`, and **runtime services** (variables, clock, reset) that stay. Linux exposes the variables under `/sys/firmware/efi/efivars`.",
      "**Secure Boot chain.** The firmware trusts keys in its database, typically including a Microsoft key. On Ubuntu the first-stage `shimx64.efi` is signed by Microsoft and carries Canonical's key, which it uses to check GRUB and the kernel. Many UEFI firmwares can also emulate a BIOS through a **CSM** (Compatibility Support Module), but many recent PCs ship without it. To tell how a running Linux was booted, check for `/sys/firmware/efi`: it exists only after a UEFI boot. On the course machine it does not, and the kernel log names the firmware: `DMI: QEMU Ubuntu 24.04 PC (Q35 + ICH9, 2009), BIOS 1.16.3-debian-1.16.3-2 04/01/2014`.",
    ],
    experiments: [
      'In the lab, step through the BIOS path, then press UEFI. Which two stages disappear, and which replace them?',
      'In the program, change the type byte of entry 2 (tail[20]) to 0x00. Predict the output, then run.',
      'Change tail[65] from 0xaa to 0x55. What does the program print now, and what would a BIOS do with this disk?',
      "Change entry 1's first-sector bytes (tail[8] … tail[11]) to 0x00, 0x10, 0x00, 0x00. Which sector does the partition start at now? Work it out by hand, then run.",
      "Set entry 1's sector count (tail[12] … tail[15]) to 0xff, 0xff, 0xff, 0xff: the biggest partition an MBR can describe.",
    ],
    debug: {
      brief: 'A tool checks whether a disk is bootable. The sector clearly ends with the bytes 55 AA, yet the tool says "not bootable". Step through it and look at the printed value.',
      code: `#include <stdio.h>
#include <stdint.h>

// The last 66 bytes of an MBR sector (example values): four empty
// partition entries, then the boot signature bytes 0x55, 0xAA at offsets 510 and 511.
uint8_t tail[66] = {
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0x55, 0xaa
};

int main(void) {
    // read bytes 510..511 as one 16-bit number, the way an x86 CPU would
    uint16_t sig = (uint16_t)(tail[64] | (tail[65] << 8));
    printf("signature value: 0x%04x\\n", sig);
    if (sig == 0x55aa) {
        printf("bootable disk\\n");
    } else {
        printf("not bootable\\n");
    }
    return 0;
}
`,
      hint: 'Which byte ends up in the low 8 bits of sig: tail[64] or tail[65]? Write the 16-bit value out in hex.',
      rootCause: 'The signature is the byte 0x55 at offset 510 followed by 0xAA at offset 511. Read as a little-endian 16-bit number, the first byte is the LOW byte, so the value is 0xAA55, not 0x55AA. The comparison with 0x55aa is never true. This is why documentation often calls the MBR signature "0xAA55": same bytes, written as a little-endian word.',
      fix: 'Compare bytes, which has no byte-order question at all: `if (tail[64] == 0x55 && tail[65] == 0xaa)`. Or compare the little-endian word with `0xaa55`.',
    },
    quiz: [
      { q: 'Where does an x86 CPU fetch its very first instruction after reset?', options: ['From address 0x7C00 in RAM', 'From physical address 0xFFFFFFF0, mapped to the firmware flash', 'From sector 0 of the boot disk', 'From address 0 in RAM'], answer: 1, explain: 'The reset vector is 0xFFFFFFF0. RAM is not even initialised yet; the chipset maps the firmware chip at the top of the 4 GiB range. 0x7C00 is where the BIOS later loads sector 0.' },
      { q: 'An MBR entry has the first-sector bytes 00 08 00 00. Which sector does the partition start at?', options: ['524288', '2048', '8', '134217728'], answer: 1, explain: 'Little-endian: the bytes mean 0x00000800 = 2048. Starting partitions at sector 2048 (1 MiB) is the usual alignment.' },
      { q: 'What is the largest disk an MBR partition table can describe with 512-byte sectors?', options: ['2 GiB', '2 TiB', '8 TiB', 'No limit'], answer: 1, explain: '32-bit sector numbers: 2³² × 512 bytes = 2 TiB. GPT uses 64-bit sector numbers.' },
      { q: 'What does UEFI firmware load to start an operating system?', options: ['Sector 0 of the disk, if it ends in 55 AA', 'A .efi executable file from the FAT-formatted EFI System Partition', 'grub.cfg', 'The kernel file /boot/vmlinuz from the ext4 root filesystem, always'], answer: 1, explain: 'UEFI reads FAT and runs PE/COFF .efi programs named by its NVRAM boot entries (or the fallback \\EFI\\BOOT\\BOOTX64.EFI). That program may be shim, GRUB, systemd-boot, or the Linux kernel itself through its EFI stub.' },
    ],
    practical: { task: "In the program, set entry 1's sector count bytes (tail[12] … tail[15]) to 0xff, 0xff, 0xff, 0xff. How many MiB does it print for entry 1?", accept: ['2097151', '2097151 mib'], hint: '0xFFFFFFFF sectors / 2048 sectors per MiB, integer division.', explain: '4294967295 / 2048 = 2097151 MiB: just under 2 TiB, the MBR limit.' },
    revisitedIn: ['m8-linux-boot', 'm8-vm'],
  }),

  L({
    id: 'm8-linux-boot', title: 'Linux boot and kernel initialization',
    summary: 'From the moment GRUB jumps to vmlinuz to a running systemd: kernel decompression, start_kernel, PID 0, 1 and 2, the initramfs and the switch to the real root filesystem, with the real timeline of the course machine.',
    prerequisites: ['m8-firmware'],
    intro: [
      'The boot loader has put two files in memory: **vmlinuz**, the compressed kernel, and **initrd.img**, the initial RAM disk. It has also written the **kernel command line**, a short text of settings such as `root=UUID=… ro quiet`. Then it jumps to the kernel. From here on Linux is in charge, and its log records every step. **journalctl -k** shows that log for the current boot.',
      "First the kernel unpacks itself: `vmlinuz` is a small start-up program plus the real kernel, compressed. The start-up code puts the CPU into 64-bit **long mode** if needed, builds temporary page tables, decompresses, and jumps to the C function **start_kernel()**. That function sets up memory management, the interrupt and exception handlers, the scheduler, the timers and the console, then starts the other CPUs. The first log line is stamped 0.000000: `Linux version 7.0.0-43-generic …`.",
      "Next come the first tasks. The code running since the jump becomes **PID 0**, the idle task, which runs when nothing else wants the CPU. It starts **PID 1**, the future init process, and **PID 2**, **kthreadd**, the parent of every **kernel thread**. PID 1 starts the built-in drivers, unpacks the **initramfs** (the contents of initrd.img) into a RAM filesystem, and runs `/init` from it: the first user-space program.",
      "Why a RAM disk? Mounting the real root may need drivers built as modules, or tools to unlock an encrypted disk or assemble a RAID. The initramfs carries them. On Ubuntu its `/init` is a shell script: it loads drivers, waits for the disk named by `root=`, mounts it read-only, and **switch_root** swaps the RAM filesystem for the real root and executes `/sbin/init`, which is **systemd**. **It is still PID 1: exec replaces the program, not the process.** systemd then starts every **unit** (services, mounts and so on) in dependency order, remounting root read-write on the way. The course machine's log: `Run /init as init process` at 2.555 s, root mounted read-only at 17.532 s, systemd starting at 20.747 s, root remounted read-write at 26.159 s.",
    ],
    terms: [
      { term: 'vmlinuz', meaning: 'The kernel image file: a start-up program plus the compressed kernel ("z" for compressed).' },
      { term: 'initrd / initramfs', meaning: 'An archive the boot loader loads next to the kernel. The kernel unpacks it into a RAM filesystem and runs /init from it.' },
      { term: 'Kernel command line', meaning: 'Text settings passed by the boot loader, such as root=, ro, quiet. Readable in /proc/cmdline.' },
      { term: 'Long mode', meaning: 'The 64-bit operating mode of x86-64 CPUs.' },
      { term: 'start_kernel()', meaning: 'The first C function of the Linux kernel. It initialises the core subsystems.' },
      { term: 'PID 0 (idle task)', meaning: 'The boot task; afterwards it runs only when a CPU has nothing else to do. Not visible in /proc.' },
      { term: 'PID 1 (init)', meaning: 'The first user-space process. It starts everything else and adopts orphans. If it exits, the kernel panics.' },
      { term: 'PID 2 (kthreadd)', meaning: 'The kernel thread that creates all other kernel threads.' },
      { term: 'Kernel thread', meaning: 'A task that runs only kernel code and has no user-space memory. ps shows it in brackets, like [kworker/0:1].' },
      { term: 'switch_root', meaning: 'Moves the real root filesystem to /, deletes the initramfs contents and executes the real init, keeping PID 1.' },
      { term: 'systemd, unit', meaning: 'systemd is the init system of most distributions. A unit is one thing it manages: a service, a mount, a socket, a target.' },
      { term: 'journalctl -k', meaning: 'Shows the kernel messages of the current boot from the systemd journal (dmesg reads the same kernel ring buffer).' },
    ],
    lab: { id: 'm8-boot', props: { part: 'kernel' }, caption: 'Step from the first kernel instruction to systemd. Every stage shows the real log lines the course machine printed, with their timestamps in seconds since the kernel started.' },
    program: { realOnly: true, note: 'Runs for real. It asks the running kernel about itself: uname() is a system call, and /proc/cmdline, /proc/uptime and /proc/1/comm are files the kernel generates on demand. On the course machine pid 1 is systemd; in the sandbox it prints "sh", because the sandbox is a container with its own PID numbering (lesson m8-namespaces). Your uptime and PIDs will differ.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/utsname.h>

// Print the first line of a text file, or say why it could not be read.
static void first_line(const char *label, const char *path) {
    char buf[256];
    FILE *f = fopen(path, "r");
    if (f == NULL) {
        printf("%-9s (%s cannot be read here)\\n", label, path);
        return;
    }
    if (fgets(buf, sizeof buf, f) == NULL) {
        buf[0] = '\\0';
    }
    buf[strcspn(buf, "\\n")] = '\\0';      // drop the newline
    printf("%-9s %s\\n", label, buf);
    fclose(f);
}

int main(void) {
    struct utsname u;
    uname(&u);                           // a system call: the kernel fills in u
    printf("%-9s %s %s on %s\\n", "kernel", u.sysname, u.release, u.machine);

    first_line("cmdline", "/proc/cmdline");   // what the bootloader handed to the kernel
    first_line("uptime", "/proc/uptime");     // seconds since the kernel started, idle seconds
    first_line("pid 1", "/proc/1/comm");      // the first user-space process, as WE see it

    printf("%-9s %d (parent %d)\\n", "me", (int)getpid(), (int)getppid());
    return 0;
}
` },
    internals: [
      '**Hand-off.** The boot loader and kernel talk through the **boot protocol**: a structure called boot_params (the "zero page") holds the firmware memory map, the address and size of the initrd, and a pointer to the command line. The course machine\'s, from `/proc/cmdline`: `BOOT_IMAGE=/boot/vmlinuz-7.0.0-43-generic root=UUID=2734065e-80dc-4eee-a10e-e9df15d77c55 ro quiet splash vt.handoff=7`. `root=` names the real root filesystem by UUID, `ro` asks for a read-only first mount, `quiet` hides most console messages (they are still logged). Parameters the kernel does not recognise are passed on to init.',
      "**start_kernel().** In order (simplified): setup_arch() (read the firmware memory map, set up the final page tables), the memory allocators, trap_init() (the exception handlers in the IDT), sched_init(), interrupt controller and timer setup, console_init(), and finally rest_init(), which creates PID 1 and PID 2. Real lines from the course machine: `Memory: 95408560K/104857060K available (23269K kernel code, 4945K rwdata, 16652K rodata, 5444K init, …)` and `smp: Brought up 1 node, 24 CPUs` at 1.098 s.",
      "**PID 1 in the kernel.** The function kernel_init runs do_initcalls(), which calls every built-in driver's init function, grouped by level. It unpacks the initramfs (`Trying to unpack rootfs image as initramfs...` at 1.948 s), frees the `__init` code and data needed only for booting (`Freeing unused kernel image (initmem) memory: 5444K`), marks the kernel's read-only data read-only, and executes the first program. It tries init= if given, then `/init` from the initramfs, then `/sbin/init`, `/etc/init`, `/bin/init` and `/bin/sh`. If all fail, the kernel panics with \"No working init found\".",
      "**User space.** On the course machine the initramfs took from 2.555 s to 17.532 s to mount the root disk (`EXT4-fs (vda2): mounted filesystem … ro`). The kernel log alone does not say what it waited for; the full journal (`journalctl -b`) has the initramfs's own messages. systemd 255 started at 20.747 s and remounted root read-write at 26.159 s. `systemd-analyze` sums up the boot as `Startup finished in 19.845s (kernel) + 4min 16.966s (userspace)`; `systemd-analyze blame` lists which units took longest.",
      "**Reading the log.** It needs permission. On the course machine `dmesg` fails with \"Operation not permitted\" because `/proc/sys/kernel/dmesg_restrict` is 1, while `journalctl -k` works for members of the adm group. The sandbox program skips the log and asks the kernel directly. Its result: PID 1 is `sh`, not systemd, and its own PID is small (17 in our run). The sandbox is a container, so its processes live in their own **PID namespace**, where numbering restarts at 1. The kernel is the same one: `uname` prints 7.0.0-43-generic in both places.",
    ],
    experiments: [
      'In the lab, find the two consecutive stages with the biggest gap between their timestamps.',
      'Run the program twice, a few seconds apart, and compare the uptime values. The second number in /proc/uptime is the total idle time of all CPUs, so it can be larger than the first.',
      'Add first_line("version", "/proc/version") and compare it with the first kernel log line quoted in the lab.',
      'Add first_line("pid_max", "/proc/sys/kernel/pid_max"). The kernel printed "pid_max: default: 32768" at boot, but the course machine reports 4194304: systemd raises it at start-up (Ubuntu ships /usr/lib/sysctl.d/50-pid-max.conf).',
    ],
    debug: {
      brief: 'A boot script decides whether to check the root filesystem by looking for the "ro" option in the kernel command line. This command line says rw, yet the script reports read-only.',
      code: `#include <stdio.h>
#include <string.h>

// A boot script decides how to check the root filesystem from the kernel command line.
// This is the line the bootloader passed, copied from /proc/cmdline (with rw instead of ro).
int main(void) {
    const char *cmdline =
        "BOOT_IMAGE=/boot/vmlinuz-7.0.0-43-generic "
        "root=UUID=2734065e-80dc-4eee-a10e-e9df15d77c55 rw quiet splash";

    if (strstr(cmdline, "ro") != NULL) {
        printf("root will be mounted read-only: safe to run fsck\\n");
    } else {
        printf("root will be mounted read-write: skip fsck\\n");
    }
    return 0;
}
`, realOnly: true,
      hint: 'strstr finds a substring anywhere. Search the command line for the letters r, o by eye.',
      rootCause: 'strstr(cmdline, "ro") matches the "ro" at the start of "root=UUID=…", so the test is true for every normal command line. Kernel parameters are whole words separated by spaces, and a substring search does not respect word boundaries.',
      fix: 'Split the command line into words (for example with strtok_r on spaces) and compare each whole word with strcmp(word, "ro") == 0, or search for " ro " after padding the line with spaces at both ends.',
    },
    quiz: [
      { q: 'On Ubuntu with an initramfs, which program runs first as PID 1 in user space?', options: ['systemd from the real root filesystem', '/init from the initramfs, which later executes systemd in the same process', 'kthreadd', 'GRUB'], answer: 1, explain: 'The kernel runs /init from the RAM filesystem. After mounting the real root it executes /sbin/init (systemd). exec keeps the PID, so systemd is still PID 1.' },
      { q: 'Which task creates the kernel threads such as kworker and ksoftirqd?', options: ['systemd', 'PID 0, the idle task', 'kthreadd, PID 2', 'The boot loader'], answer: 2, explain: 'rest_init() starts kthreadd as PID 2; every later kernel thread is created through it.' },
      { q: 'The command line contains ro. What happens to the root filesystem during boot?', options: ['It stays read-only until the next reboot', 'It is mounted read-only first, so it can be checked, then systemd remounts it read-write', 'The kernel refuses to boot', 'Only /boot is read-only'], answer: 1, explain: 'The course machine log shows both: "mounted filesystem … ro" at 17.532 s and "re-mounted … r/w" at 26.159 s.' },
      { q: 'In the sandbox the program printed "pid 1 sh" and "me 17". Why not systemd?', options: ['The sandbox kernel has no systemd', 'The program runs in a container with its own PID namespace, where the container\'s first process is PID 1', 'PIDs are random', '/proc is fake in the sandbox'], answer: 1, explain: 'Same kernel (uname prints the same release), different PID namespace. Inside it, the sandbox\'s start script is the first process, so it is PID 1 there.' },
    ],
    practical: { task: 'According to the captured log, how many seconds after the kernel started did it print "Run /init as init process"? Answer with 3 decimals.', accept: ['2.555', '2.555 s', '2.555s'], hint: 'Look at the kinit stage of the lab.', explain: 'The line is "[    2.555344] Run /init as init process": the kernel needed about 2.6 seconds before starting the first user-space program.' },
    revisitedIn: ['m8-namespaces'],
  }),

  L({
    id: 'm8-privilege', title: 'User space vs kernel space and privilege levels', level: 'beginner',
    summary: 'Why programs cannot touch hardware or kernel memory: CPU privilege levels (rings), privileged instructions, the user/kernel address split, and what happens when a program tries anyway.',
    prerequisites: ['m8-linux-boot', 'm3-callstack'],
    intro: [
      "Many programs share one computer. If any of them could disable interrupts, reprogram the disk controller or overwrite the **kernel**'s memory, one bug (or one attacker) could crash or take over everything. So the CPU itself enforces two levels of trust. The kernel runs in **kernel mode** with full access: that is **kernel space**. Ordinary programs run in **user mode**, in **user space**, where the hardware blocks the dangerous operations.",
      "x86 CPUs have four **privilege levels**, called **rings** 0 to 3. Linux uses two: ring 0 for the kernel, ring 3 for user programs. The current level is the **CPL** (Current Privilege Level), in the low two bits of the CS register. The program below reads CS and gets `0x33`: CPL 3. ARM64 has the same idea under other names: EL0 (user), EL1 (kernel), EL2 (hypervisor), EL3 (secure firmware).",
      "In ring 3 each **privileged instruction** is refused: `cli` (disable interrupts), `hlt` (stop the CPU), `mov` to or from CR3 (which selects the page tables), writing model-specific registers, and port I/O. Trying one raises a **general protection fault** (**#GP**). The kernel's handler sees that user code caused it and sends the program **SIGSEGV**, which kills it.",
      "Memory is split too. Every x86-64 Linux address space has a **user half**, `0x0000000000000000` to `0x00007fffffffffff`, and a **kernel half**, from `0xffff800000000000` up; only such a **canonical address** is valid. Every page-table entry has a **U/S bit** (user/supervisor). Kernel pages are supervisor-only, so a user-mode access faults. With **PTI**, most kernel pages are not even mapped while user code runs. **The only doors into the kernel are the ones it set up at boot**: **system calls**, **exceptions** (such as a page fault) and **interrupts**. Each switches to ring 0 and jumps to an entry point the kernel chose. That is a **mode switch**: the same process keeps running, now in kernel code.",
    ],
    terms: [
      { term: 'Kernel', meaning: 'The core of the operating system. It runs with full hardware access and manages memory, processes, files and devices.' },
      { term: 'User space / kernel space', meaning: 'Code and memory used in user mode (your programs, libraries) vs in kernel mode (the kernel).' },
      { term: 'Privilege level, ring', meaning: 'How much the CPU lets the running code do. x86 rings 0 (most) to 3 (least); Linux uses 0 and 3.' },
      { term: 'CPL', meaning: 'Current Privilege Level: the low 2 bits of the CS segment register.' },
      { term: 'Privileged instruction', meaning: 'An instruction the CPU executes only at CPL 0, such as cli, hlt or mov to CR3.' },
      { term: 'General protection fault (#GP)', meaning: 'CPU exception 13, raised for many rule violations, including privileged instructions in user mode.' },
      { term: 'U/S bit', meaning: 'A page-table entry flag: 1 = user code may access this page, 0 = supervisor (kernel) only.' },
      { term: 'Canonical address', meaning: 'On x86-64 with 48-bit addresses, bits 63–48 must copy bit 47. That leaves a user half at the bottom and a kernel half at the top.' },
      { term: 'SIGSEGV', meaning: 'The "segmentation violation" signal: the kernel\'s answer to an illegal memory access or a protection fault. Default action: terminate.' },
      { term: 'Mode switch', meaning: 'Changing between user mode and kernel mode within the same process (not a switch to another process).' },
      { term: 'PTI', meaning: 'Page-Table Isolation: a defence against Meltdown that keeps almost all kernel memory unmapped while user code runs.' },
    ],
    lab: { id: 'm8-trap', props: { scenario: 'syscall' }, caption: 'Follow write() from your code into the kernel and back. Watch the privilege badge switch from CPL 3 to CPL 0 at the syscall instruction and back at sysret, and see which registers the CPU itself changes on the way.' },
    program: { realOnly: true, note: 'Runs for real. Each forbidden action runs in a child process created with fork(), so only the child dies and the parent reports how. The System calls tab shows each child being killed: "SIGSEGV {si_code=SI_KERNEL …}" for the privileged instructions and "SEGV_MAPERR, si_addr=0xffffffff81000000" for the kernel address. Addresses differ on every run (ASLR).', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <signal.h>
#include <unistd.h>
#include <sys/prctl.h>
#include <sys/wait.h>

// Each experiment runs in a child process, so a fault only kills the child.
static void privileged_cli(void)  { __asm__ volatile("cli"); }   // disable interrupts
static void privileged_hlt(void)  { __asm__ volatile("hlt"); }   // stop the CPU
static void read_cr3(void) {                                     // page-table base register
    uint64_t v;
    __asm__ volatile("mov %%cr3, %0" : "=r"(v));
}
static void read_kernel_memory(void) {                           // an address in the kernel half
    volatile uint64_t *p = (volatile uint64_t *)0xffffffff81000000ULL;
    uint64_t v = *p;
    (void)v;
}

static void attempt(const char *what, void (*fn)(void)) {
    pid_t pid = fork();
    if (pid == 0) {                      // child: try it, exit 0 if the CPU allowed it
        prctl(PR_SET_DUMPABLE, 0);       // no core dump when it is killed (saves time)
        fn();
        _exit(0);
    }
    int status;
    waitpid(pid, &status, 0);
    if (WIFSIGNALED(status)) {
        printf("%-24s -> refused: child killed by %s\\n", what, strsignal(WTERMSIG(status)));
    } else {
        printf("%-24s -> allowed\\n", what);
    }
}

int main(void) {
    uint16_t cs;
    __asm__ volatile("mov %%cs, %0" : "=r"(cs));
    printf("CS = 0x%x, current privilege level (CPL) = %d\\n", cs, cs & 3);

    int local = 0;
    char *heap = malloc(16);
    printf("code  at %p\\n", (void *)(uintptr_t)main);
    printf("heap  at %p\\n", (void *)heap);
    printf("stack at %p\\n", (void *)&local);

    attempt("cli", privileged_cli);
    attempt("hlt", privileged_hlt);
    attempt("mov cr3 -> rax", read_cr3);
    attempt("read 0xffffffff81000000", read_kernel_memory);
    free(heap);
    return 0;
}
` },
    internals: [
      '**Read CS.** CS = 0x33 is a **segment selector**: bits 15–3 are the index 6 into the descriptor table, bit 2 says which table, and bits 1–0 are the privilege level, 3. Linux calls this selector __USER_CS; kernel code runs with __KERNEL_CS = 0x10, whose low bits are 0. On x86-64 segments no longer limit memory, but CS still carries the CPL, so reading it reliably shows the current ring. The kernel never trusts the program\'s word for it: the CPU sets CS on every entry and exit.',
      '**Fault, then signal.** The sandbox strace lines show two hardware reasons. For cli, hlt and mov from CR3: `--- SIGSEGV {si_signo=SIGSEGV, si_code=SI_KERNEL, si_addr=NULL} ---`, a general protection fault, reported with code SI_KERNEL and no address. For the load from 0xffffffff81000000: `--- SIGSEGV {si_signo=SIGSEGV, si_code=SEGV_MAPERR, si_addr=0xffffffff81000000} ---`, a page fault with the faulting address. The parent then sees `WIFSIGNALED(s) && WTERMSIG(s) == SIGSEGV` from wait4.',
      '**Meltdown and PTI.** The kernel is mapped into every process\'s upper half, so entering it needs no page-table change. That made the 2018 **Meltdown** attack possible: some CPUs speculatively read supervisor-only memory before the permission check took effect. The fix, **PTI**, gives user mode a second set of page tables with almost all kernel memory absent; the entry code switches CR3 on every kernel entry and exit. The course machine\'s CPU flags include `pti`, so it uses this defence.',
      '**SMEP and SMAP.** Protection also works the other way. **SMEP** stops the kernel from executing code in user pages. **SMAP** stops it from reading or writing user pages except inside functions such as copy_from_user, which turn the check off briefly (instructions stac/clac). Both are in the course machine\'s CPU flags (`smep smap`). Without them, a kernel bug that jumps to or dereferences a user-controlled pointer is far easier to exploit.',
      '**Cost and the vDSO.** A mode switch costs time: the CPU saves state, changes stacks and (with PTI) page tables, and caches and branch predictors suffer. For a few very frequent calls the kernel avoids it with the **vDSO**, a small shared library it maps into every process (`[vdso]` in /proc/self/maps). clock_gettime() and gettimeofday() read the time from shared memory there without entering the kernel, so they do not appear in strace.',
    ],
    experiments: [
      'Add an attempt that runs `__asm__ volatile("inb $0x80, %%al" ::: "al");` (port I/O). Predict the result, then run.',
      'Change the kernel address to 0 (NULL). The child still dies, but look at si_code and si_addr in the System calls tab. Which half of the address space is address 0 in?',
      'Print the address of a string literal and of a global variable. Check that both are in the user half.',
      'In the lab, step to the syscall instruction and note which two registers the CPU itself overwrites. Why must a libc wrapper avoid RCX for the 4th argument?',
    ],
    debug: {
      brief: '"System.map says the kernel\'s jiffies counter lives at this address, so let\'s just read it." The program dies instead of printing a number.',
      code: `#include <stdio.h>
#include <stdint.h>

// "System.map says the kernel's jiffies counter (timer ticks since boot) lives at this address,
//  so let's just read it."  (The address is an example in the kernel half of the address space.)
int main(void) {
    volatile uint64_t *jiffies = (volatile uint64_t *)0xffffffff83a05900ULL;
    printf("reading jiffies at %p\\n", (void *)jiffies);
    fflush(stdout);
    uint64_t ticks = *jiffies;
    printf("jiffies = %lu\\n", (unsigned long)ticks);
    return 0;
}
`, realOnly: true,
      hint: 'Which half of the address space is 0xffffffff83a05900 in, and what does the U/S bit of those pages say?',
      rootCause: 'The address belongs to the kernel half. Those pages are mapped supervisor-only (and with PTI mostly not mapped at all in user mode), so the load from CPL 3 causes a page fault. The kernel finds no user mapping there and sends SIGSEGV; the program is killed after printing its first line. (The address is an example: kernel addresses are also randomised at each boot by KASLR, so a value from System.map would not even be the right one.)',
      fix: 'User programs get kernel information only through interfaces the kernel offers: system calls (clock_gettime, sysinfo), files in /proc and /sys (for example /proc/uptime), or a kernel module or eBPF program for special cases. Never through raw kernel addresses.',
    },
    quiz: [
      { q: 'A program reads its CS register and gets 0x33. What is its current privilege level?', options: ['0', '1', '3', '51'], answer: 2, explain: 'The CPL is CS & 3 = 0x33 & 3 = 3: user mode.' },
      { q: 'Which of these can a user-mode program on x86-64 Linux execute without being killed?', options: ['cli', 'hlt', 'syscall', 'mov rax, cr3'], answer: 2, explain: 'syscall is the designed entry into the kernel. The others are privileged and raise a general protection fault at CPL 3.' },
      { q: 'The kernel is mapped in every process\'s address space. Why can\'t a program simply read it?', options: ['The addresses are encrypted', 'Its page-table entries have U/S = 0 (supervisor only), and with PTI most of it is not even mapped while user code runs', 'The kernel is stored on disk', 'It can, but only if it runs as root'], answer: 1, explain: 'Even root\'s programs run at CPL 3, so the U/S check applies to them too. Root can read kernel memory only through interfaces like /dev/mem or /proc/kcore, which the kernel controls.' },
      { q: 'What kind of switch happens when a process makes a system call?', options: ['A context switch to the kernel process', 'A mode switch: the same process continues, now executing kernel code at CPL 0', 'A reboot of the CPU', 'A switch to another virtual machine'], answer: 1, explain: 'There is no separate "kernel process". The calling task runs the kernel code on its own kernel stack. A context switch to another task may follow, but it is a separate step.' },
    ],
    practical: { task: 'What is the value of CS & 3 while the CPU executes kernel code on x86-64 Linux? (a number)', accept: ['0'], hint: 'Ring 0.', explain: 'The kernel runs at CPL 0 (__KERNEL_CS = 0x10, low bits 00).' },
    revisitedIn: ['m8-syscall', 'm8-paging', 'm8-vm'],
  }),

  L({
    id: 'm8-process', title: 'Processes, PIDs, states and threads',
    summary: 'A process is a running program with its own memory and resources. fork() creates one; it passes through states (R, S, Z); its parent collects its exit status; and threads share one process\'s memory.',
    prerequisites: ['m8-privilege', 'm3-functions'],
    intro: [
      'A **program** is a file on disk. A **process** is that program running: the kernel has given it its own virtual memory, open files, a current directory, a user identity, and at least one thread of execution with its own CPU registers. Run the same program twice and you get two processes, each with its own memory. Every process has a number, its **PID** (process ID), and remembers its parent\'s PID, the **PPID**.',
      'New processes are made by **fork()**. It copies the caller: same program, same memory contents, same open files. **fork() returns twice: 0 in the child, the child\'s PID in the parent.** That return value is how the code tells the two apart. To run a different program, the child then calls **exec()**, which replaces the program inside the process but keeps the PID.',
      'Each process has a **process state**. It is **runnable** (R) when it could use a CPU, on one or waiting its turn. It is **sleeping** (S) while it waits for input, a timer or a child. At **exit()** the kernel frees almost everything but keeps the **exit status** until the parent collects it with **wait()** or **waitpid()**. Until then the dead process is a **zombie** (Z). If the parent dies first, the child is an **orphan** and PID 1 adopts it. `ps` and `/proc/<pid>/stat` show the one-letter states.',
      'A **thread** is another line of execution inside the same process. Threads share memory and open files, but each has its own registers and stack, so they can run at once on different CPUs. In Linux every thread is a task with its own thread ID (**TID**). All threads of a process form a **thread group**, and its ID, the **TGID**, is the first thread\'s TID: `getpid()` returns it in every thread, `gettid()` a different number in each. The program shows all of this live: the parent in R, the child in S while it sleeps and Z after it exits but before waitpid(), and a thread printing the parent\'s PID with its own TID.',
    ],
    terms: [
      { term: 'Program vs process', meaning: 'A program is an executable file; a process is one running instance of it, with its own memory and resources.' },
      { term: 'PID, PPID', meaning: 'Process ID, and the PID of the parent that created it.' },
      { term: 'fork()', meaning: 'Creates a child that is a copy of the caller. Returns 0 in the child, the child\'s PID in the parent, or -1 on error.' },
      { term: 'exec()', meaning: 'A family of calls (execve, execvp…) that replace the program running in the current process. The PID stays.' },
      { term: 'exit status', meaning: 'The small number a process passes to exit() (0 = success). The parent reads it with wait()/waitpid() and WEXITSTATUS.' },
      { term: 'wait() / waitpid()', meaning: 'Block until a child changes state (usually: exits), then return its PID and status. This "reaps" the child.' },
      { term: 'Process state', meaning: 'R runnable, S interruptible sleep, D uninterruptible sleep (usually disk I/O), T stopped, Z zombie, I idle kernel thread.' },
      { term: 'Zombie', meaning: 'A process that has exited but whose parent has not yet collected its exit status.' },
      { term: 'Orphan', meaning: 'A process whose parent exited first. PID 1 (or a "subreaper") adopts and reaps it.' },
      { term: 'Thread, TID', meaning: 'An execution context inside a process, with its own registers and stack. TID = its kernel task ID.' },
      { term: 'Thread group, TGID', meaning: 'All threads of one process. Its ID equals the first thread\'s TID and is what getpid() returns.' },
    ],
    lab: { id: 'm8-sched', props: { mode: 'states' }, caption: 'Play a typical life (fork, run, get preempted, block on I/O, wake, exit, be reaped), then branch off with your own events. Only events that are legal in the current state are enabled; each one updates the task_struct fields below the diagram.' },
    program: { realOnly: true, note: 'Runs for real (it takes about 1.5 s because of the sleeps). The child sleeps 1 s; the parent looks at it after 0.2 s (state S) and again after 1.2 s, when the child has exited but has not been waited for (state Z). The System calls tab shows clone() for fork and clone3() with CLONE_VM|CLONE_THREAD… for the thread. PIDs differ on every run.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <pthread.h>
#include <sys/wait.h>

// Read the one-letter state of a process from /proc/<pid>/stat (field 3).
static char state_of(pid_t pid) {
    char path[64], buf[256];
    snprintf(path, sizeof path, "/proc/%d/stat", (int)pid);
    FILE *f = fopen(path, "r");
    if (f == NULL) return '?';
    char st = '?';
    if (fgets(buf, sizeof buf, f) != NULL) {
        char *p = strrchr(buf, ')');     // the name is in (...) and may contain spaces
        if (p != NULL) st = p[2];
    }
    fclose(f);
    return st;
}

static void *worker(void *arg) {
    (void)arg;
    printf("thread: pid %d, tid %d (same process, its own thread id)\\n", (int)getpid(), (int)gettid());
    return NULL;
}

int main(void) {
    printf("parent: pid %d, tid %d, state %c\\n", (int)getpid(), (int)gettid(), state_of(getpid()));

    pid_t child = fork();                // one process becomes two
    if (child == 0) {
        sleep(1);                        // the child blocks: it is not runnable while it sleeps
        _exit(7);
    }
    usleep(200000);                      // give the child time to reach sleep()
    printf("child %d while sleeping: state %c\\n", (int)child, state_of(child));
    sleep(1);                            // by now the child has exited, but nobody has waited for it
    printf("child %d after exit, before wait: state %c\\n", (int)child, state_of(child));

    int status;
    waitpid(child, &status, 0);          // reap it: collect the exit status
    printf("waitpid: exit status %d; state now %c (gone)\\n", WEXITSTATUS(status), state_of(child));

    pthread_t t;
    pthread_create(&t, NULL, worker, NULL);
    pthread_join(t, NULL);
    return 0;
}
` },
    internals: [
      '**One system call, clone.** fork() and pthread_create() both end in the clone family and differ only in what is shared. strace shows `clone(child_stack=NULL, flags=CLONE_CHILD_CLEARTID|CLONE_CHILD_SETTID|SIGCHLD, …)` for fork: nothing shared, so the child gets copies. For a thread, glibc calls `clone3({flags=CLONE_VM|CLONE_FS|CLONE_FILES|CLONE_SIGHAND|CLONE_THREAD|CLONE_SYSVSEM|CLONE_SETTLS|…})`: share the memory (VM), filesystem info, file table and signal handlers, and join the same thread group.',
      '**Cheap copy.** fork() copies only the kernel\'s bookkeeping and the page tables. The memory pages are shared and copied only when one side writes (copy-on-write, lesson m8-cow). That is why fork() followed at once by exec() is cheap.',
      '**State letters.** The full list in /proc/<pid>/stat: R (running or runnable), S (sleeping, can be woken by signals), D (sleeping, cannot be interrupted: usually waiting for disk or a driver), T (stopped by SIGSTOP or Ctrl-Z), t (stopped by a debugger), Z (zombie), X (dead, never seen in practice), I (idle kernel thread). A process stuck in D is why some processes "cannot be killed": the signal waits until the operation finishes.',
      '**Exit and reaping.** A zombie holds no memory and no open files, only a PID and a small descriptor with the exit status. A few are harmless. Thousands mean a parent that never calls wait(), and they can exhaust the PID space. When a parent dies first, its children are re-parented to PID 1 (or to the nearest ancestor that declared itself a "child subreaper"), which reaps them. PIDs are handed out increasing up to `/proc/sys/kernel/pid_max` (4194304 on the course machine), then wrap around, skipping numbers still in use.',
      '**Threads in /proc.** Threads of one process appear as directories under `/proc/<pid>/task/<tid>/`. They share memory, so they need synchronisation (mutexes, atomics) when they update the same data. A crash in one thread (for example SIGSEGV) kills the whole process, because the signal\'s default action applies to the thread group.',
      '**Buffers and fork.** When stdout is a terminal, printf flushes at each newline. When it is a pipe or a file (as in the sandbox), it buffers up to 4096 bytes or more. Data still in the buffer at fork() exists in BOTH processes and is printed twice. Call fflush(stdout) before fork(), or have the child leave with _exit(), which does not flush stdio buffers, as this program does.',
    ],
    experiments: [
      'In the lab, try to send "exit" while the task is sleeping. Why is it not allowed? (A sleeping task runs no code, so it cannot call exit; a signal would first have to wake it.)',
      'In the program, remove the waitpid() call and add sleep(5) at the end of main. While it sleeps, the child stays a zombie: in a real Linux shell, ps -l shows it (state Z, "<defunct>").',
      'Change _exit(7) to _exit(300). What does WEXITSTATUS report? Only the low 8 bits of the status survive: 300 & 255 = 44.',
      'Create two threads instead of one and print gettid() in each. All three numbers differ; getpid() is the same.',
    ],
    debug: {
      brief: 'This program should start 3 workers. It prints 7 "worker" lines. Count the processes in the System calls tab.',
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

// Start 3 workers, wait for them, finish.
int main(void) {
    setvbuf(stdout, NULL, _IONBF, 0);    // unbuffered: every printf is written immediately
    for (int i = 0; i < 3; i++) {
        pid_t pid = fork();
        if (pid == 0) {
            printf("worker %d running as pid %d\\n", i, (int)getpid());
            // ... do the work ...
        }
    }
    while (wait(NULL) > 0) {
        // reap every child
    }
    return 0;
}
`, realOnly: true,
      hint: 'After the child prints its line, where does it go next? Follow the loop in the child.',
      rootCause: 'The child does not leave after its work: it falls out of the if, continues the for loop and calls fork() itself. In iteration 0 one child is made; in iteration 1 both processes fork; in iteration 2 all four do. 1 + 2 + 4 = 7 children (8 processes in total) and 7 worker lines. With n iterations you get 2ⁿ − 1 children: this is how accidental fork bombs happen. (The sandbox limits a run to 64 processes.)',
      fix: 'End the child\'s branch with `_exit(0);` (or return from a worker function and then _exit). Then only the original parent loops, and exactly 3 children exist.',
    },
    quiz: [
      { q: 'How many processes exist in total after this code (counting the original)?', code: 'fork();\nfork();', options: ['2', '3', '4', '8'], answer: 2, explain: 'The first fork makes 2 processes; each of them runs the second fork: 4.' },
      { q: 'A thread calls getpid(). What does it get?', options: ['Its own TID', 'The PID of the process it belongs to (the thread group ID)', '0', 'The PID of its creator\'s parent'], answer: 1, explain: 'getpid() returns the TGID, the same in all threads. gettid() returns the thread\'s own ID.' },
      { q: 'A child process is inside sleep(1). Which state letter does /proc/<pid>/stat show for it?', options: ['R', 'S', 'D', 'Z'], answer: 1, explain: 'sleep() is an interruptible wait: S. The program showed exactly this.' },
      { q: 'The child has called _exit(7) and the parent has not called waitpid() yet. What is the child?', options: ['Gone: its PID is free', 'A zombie: Z', 'Still running', 'An orphan adopted by init'], answer: 1, explain: 'Its memory is freed, but its exit status (7) is kept until the parent collects it.' },
    ],
    practical: { task: 'In the buggy program, if the loop ran 4 times instead of 3, how many "worker" lines would be printed?', accept: ['15'], hint: 'The number of processes doubles in every iteration.', explain: '2⁴ − 1 = 15 children are created, and each prints one line.' },
    revisitedIn: ['m8-task-struct', 'm8-cow'],
  }),

  L({
    id: 'm8-task-struct', title: 'Process descriptors (task_struct)',
    summary: 'The kernel describes every task with a struct task_struct: state, IDs, parent, memory, open files, credentials, scheduling data and saved registers. /proc/<pid>/status is a window onto it.',
    prerequisites: ['m8-process', 'm3-struct'],
    intro: [
      'For every task (every thread of every process) the kernel keeps one C structure, **struct task_struct**, defined in `include/linux/sched.h`. It is the **process descriptor**. **Everything the kernel knows about a task is in it, or one pointer away**: state, IDs, parent and children, memory, open files, user and group IDs, scheduling data, and the CPU registers saved while it is not running. It is allocated from a **slab cache**, an allocator for many same-sized objects.',
      'It is big, several kilobytes; the exact size depends on the kernel configuration. Much of it is pointers, because tasks can share what they point to. All threads of a process point to the same **mm_struct** (memory) and the same **files_struct** (open file table). That sharing is exactly what makes them threads of one process.',
      'Each task also has its own **kernel stack**, 16 KiB on x86-64, used whenever it runs kernel code (in a system call, a fault or an interrupt). The kernel finds the task running on a CPU through a per-CPU variable, which kernel code calls **current**. So when a system call needs "the caller\'s file table", it follows `current->files`.',
      'User space cannot read task_struct directly, but the kernel shows parts of it as text. Reading **/proc/<pid>/status** (here **/proc/self/status**) makes the kernel format fields of that task\'s task_struct and related structures: Name (from **comm**), State, Tgid and Pid, PPid (from `real_parent`), Uid (from **cred**), VmRSS (from `mm`), Cpus_allowed_list (from `cpus_mask`), and the context-switch counters (`nvcsw`, `nivcsw`). Below is an abridged excerpt: fields reordered and simplified, while the real structure has hundreds of members, some with annotations such as __rcu. It is kernel code and cannot run here; the program reads the same information through /proc.',
      'Abridged listing from include/linux/sched.h (kernel code, not runnable here):\n```\nstruct task_struct {\n    unsigned int            __state;     /* TASK_RUNNING, TASK_INTERRUPTIBLE ... */\n    void                    *stack;      /* this task\'s kernel stack */\n    int                     prio;\n    struct sched_entity     se;          /* weight, vruntime, deadline ... */\n    unsigned int            policy;      /* SCHED_NORMAL, SCHED_FIFO ... */\n    cpumask_t               cpus_mask;   /* CPU affinity */\n    struct mm_struct        *mm;         /* address space; NULL for kernel threads */\n    int                     exit_state;\n    int                     exit_code;\n    pid_t                   pid;         /* thread id (gettid) */\n    pid_t                   tgid;        /* thread group id (getpid) */\n    struct task_struct      *real_parent;\n    struct list_head        children;\n    struct list_head        sibling;\n    unsigned long           nvcsw, nivcsw;  /* context switch counts */\n    u64                     utime, stime;\n    char                    comm[16];    /* TASK_COMM_LEN */\n    const struct cred       *cred;       /* uids, gids, capabilities */\n    struct fs_struct        *fs;         /* root and current directory */\n    struct files_struct     *files;      /* open file table */\n    struct nsproxy          *nsproxy;    /* namespaces */\n    struct signal_struct    *signal;\n    struct sighand_struct   *sighand;\n    struct thread_struct    thread;      /* saved CPU state; must be last */\n};\n```',
    ],
    terms: [
      { term: 'task_struct', meaning: 'The kernel\'s descriptor of one task (thread). One per thread, not one per process.' },
      { term: 'Process descriptor', meaning: 'The general name for the OS structure describing a process; in Linux, task_struct.' },
      { term: 'current', meaning: 'Kernel shorthand for "the task_struct of the task running on this CPU".' },
      { term: 'mm_struct', meaning: 'Describes an address space: page-table root, list of memory areas (VMAs), counters. Shared by threads.' },
      { term: 'files_struct', meaning: 'A process\'s table of open file descriptors. Shared by threads.' },
      { term: 'cred', meaning: 'The credentials: real/effective/saved uid and gid, supplementary groups, capabilities.' },
      { term: 'comm', meaning: 'The task\'s short name: at most 15 characters plus the terminating zero (TASK_COMM_LEN is 16).' },
      { term: 'Kernel stack', meaning: 'A small per-task stack (16 KiB on x86-64) used while the task runs kernel code.' },
      { term: 'Slab cache', meaning: 'A kernel allocator for many objects of the same size, such as task_structs.' },
      { term: '/proc/<pid>/status', meaning: 'A text file generated on each read from the task\'s descriptor and related structures.' },
    ],
    lab: { id: 'm8-sched', props: { mode: 'states' }, caption: 'This time watch the task_struct table under the diagram: which field changes at each event? Notice that a preemption increments nivcsw, a block increments nvcsw, and exit fills exit_code while the descriptor itself lives on as a zombie until wait.' },
    program: { realOnly: true, note: 'Runs for real. Every line is the kernel\'s own text, generated when the program reads /proc/self/status. Compare the PIDs with getpid()/getppid(). Under strace (the sandbox) voluntary_ctxt_switches is much higher than in a normal run, most likely because every ptrace stop puts the task to sleep for a moment.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>

// /proc/self/status is generated by the kernel, on every read, from this
// process's task_struct and the structures it points to (mm, files, creds...).
int main(void) {
    // the fields we want, each surrounded by spaces so " Pid " does not match " PPid "
    const char *want = " Name State Tgid Pid PPid Uid Threads VmSize VmRSS Cpus_allowed_list"
                       " voluntary_ctxt_switches nonvoluntary_ctxt_switches ";
    char line[256], key[64];

    FILE *f = fopen("/proc/self/status", "r");
    if (f == NULL) {
        perror("fopen");
        return 1;
    }
    while (fgets(line, sizeof line, f) != NULL) {
        size_t len = strcspn(line, ":");           // the key is everything before ':'
        if (len + 3 > sizeof key) continue;
        snprintf(key, sizeof key, " %.*s ", (int)len, line);
        if (strstr(want, key) != NULL) {
            fputs(line, stdout);
        }
    }
    fclose(f);
    printf("getpid() = %d, getppid() = %d\\n", (int)getpid(), (int)getppid());
    return 0;
}
` },
    internals: [
      '**Allocate on fork.** task_structs come from a dedicated **slab cache** (task_struct_cachep), so creating and freeing them is fast and they pack tightly. fork() allocates one with dup_task_struct(), copies the parent\'s, then, per the clone flags, shares or copies the parts behind the pointers: copy_files(), copy_fs(), copy_sighand(), copy_mm(), copy_namespaces(). With CLONE_VM, copy_mm() just takes another reference on the same mm_struct.',
      '**Link into the tree.** Three fields make the process tree: `real_parent` points up, `children` heads a list of children, and `sibling` links a task into its parent\'s children list. Tools like pstree walk this tree through /proc. All tasks are also in a global list and in hash tables indexed by PID, so the kernel quickly turns a PID from a system call (kill, waitpid) into a task_struct.',
      '**Kernel threads.** They have `mm == NULL`: no user address space. While one runs, it borrows the page tables of whatever user task ran before (only the kernel half is ever used), which saves a CR3 switch. That is also why kernel threads show no VmRSS in their /proc status.',
      '**Read it back.** The real output from the course machine (a normal run) shows the fields the program asked for: `State: R (running)` (a task reading its own status is necessarily running), `Tgid` = `Pid` (single-threaded), `Uid: 1002 1002 1002 1002` (real, effective, saved, filesystem uid), `VmRSS: 1420 kB`, `Cpus_allowed_list: 0-23` (24 CPUs) and `voluntary_ctxt_switches: 0`. In the sandbox, `Uid` is 10001 and the counter showed 74: strace stopped the program at every system call.',
      '**Saved CPU state.** `thread` (struct thread_struct) must be the last member because its size varies by CPU type (it holds the saved stack pointer, segment bases, debug registers and a pointer to the FPU/vector register state). When the task is switched out, its user registers are on its kernel stack (struct pt_regs at the top) and its kernel stack pointer is saved in thread.sp. That is all the kernel needs to resume it (lesson m8-sched).',
    ],
    experiments: [
      'Add " Groups SigBlk Seccomp NoNewPrivs " to the want string. In the sandbox, NoNewPrivs is 1 (the sandbox runs with --security-opt no-new-privileges) and Seccomp is 2 (a seccomp filter is active).',
      'Call usleep(1000) three times before opening the file. How do the context-switch counters change in a normal run?',
      'Create a thread with pthread_create that sleeps for a second, read /proc/self/status while it sleeps, and check the Threads line.',
      'Read /proc/self/stat instead: one line, about 50 numbers in the order documented in man 5 proc. Find the state letter and the PPID in it.',
    ],
    debug: {
      brief: 'A tiny server starts one short job per request and never looks back. After three requests the process table already has three dead entries. Run it and read the states.',
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>

static char state_of(pid_t pid) {
    char path[64], buf[256], st = '?';
    snprintf(path, sizeof path, "/proc/%d/stat", (int)pid);
    FILE *f = fopen(path, "r");
    if (f == NULL) return '?';
    if (fgets(buf, sizeof buf, f) != NULL) {
        char *p = strrchr(buf, ')');
        if (p != NULL) st = p[2];
    }
    fclose(f);
    return st;
}

// A tiny server: start a short job per request, never look back.
int main(void) {
    pid_t kids[3];
    for (int i = 0; i < 3; i++) {
        kids[i] = fork();
        if (kids[i] == 0) {
            _exit(0);                    // the job finishes immediately
        }
    }
    usleep(300000);                      // later...
    int zombies = 0;
    for (int i = 0; i < 3; i++) {
        char s = state_of(kids[i]);
        printf("child %d: state %c\\n", (int)kids[i], s);
        if (s == 'Z') zombies++;
    }
    printf("zombie children: %d\\n", zombies);
    return 0;
}
`, realOnly: true,
      hint: 'What keeps a task_struct alive after the task exits? Who is supposed to release it?',
      rootCause: 'Each child exits immediately, but the parent never calls wait(). The kernel must keep each child\'s descriptor (its PID and exit status) until the parent collects it, so all three remain zombies, state Z. A long-running server that does this accumulates zombies until it runs out of PIDs or hits a process limit.',
      fix: 'Reap the children: call waitpid(-1, &status, WNOHANG) in a loop regularly (or in a SIGCHLD handler). If the exit status is not needed, set the SIGCHLD disposition to SIG_IGN (signal(SIGCHLD, SIG_IGN)); then the kernel discards children immediately and no zombies form.',
    },
    quiz: [
      { q: 'Which task_struct field is reported as Tgid and returned by getpid()?', options: ['pid', 'tgid', 'real_parent', 'comm'], answer: 1, explain: 'tgid is the thread group ID; pid in task_struct is the per-thread ID that gettid() returns.' },
      { q: 'Two threads of one process: what do their task_structs have in common?', options: ['Nothing: threads copy everything', 'They point to the same mm_struct and files_struct', 'They have the same pid field', 'They share one kernel stack'], answer: 1, explain: 'Sharing the address space and the file table is what makes them threads. Each still has its own task_struct, pid (TID), registers and kernel stack.' },
      { q: 'A program is named "my_very_long_program_name". What does the Name line of its /proc status show?', options: ['The full name', 'my_very_long_pr (15 characters)', 'Nothing', 'Its PID'], answer: 1, explain: 'comm is 16 bytes including the terminating zero, so at most 15 characters are kept.' },
      { q: 'What is mm in the task_struct of a kernel thread such as kworker?', options: ['A pointer to init\'s memory', 'NULL: kernel threads have no user address space', 'The kernel\'s own mm_struct', 'A copy of its parent\'s mm'], answer: 1, explain: 'Kernel threads run only in the kernel half of the address space, which is the same for everyone.' },
    ],
    practical: { task: 'A process has its main thread plus two threads created with pthread_create, all still alive. What number does the Threads: line of /proc/self/status show?', accept: ['3'], hint: 'Count every task in the thread group.', explain: 'Three tasks share the tgid: the main thread and the two new ones.' },
  }),

  L({
    id: 'm8-sched', title: 'Scheduling and context switching',
    summary: 'How the kernel shares CPUs among runnable tasks: time slices, preemption, nice values and weights, from round-robin to CFS to EEVDF (the scheduler of Linux 6.6 and later), and what happens in a context switch.',
    prerequisites: ['m8-task-struct'],
    intro: [
      'A machine usually has far more runnable tasks than CPUs. Each CPU has a **run queue** of tasks waiting for it, and the **scheduler** is the kernel code that picks which one runs next and for how long. It runs when a task blocks (waiting for input, say), when a sleeping task wakes, and on regular **timer interrupts**, so a task stuck in a loop cannot keep a CPU forever. Taking the CPU away from a running task like this is **preemption**.',
      'The simplest fair policy is **round-robin**: tasks wait in a queue, each runs for a fixed **time slice**, then goes to the back. Everyone gets the same share. Tasks are not equally important, so Unix adds a **nice value** from -20 (most favoured) to 19 (least). Linux turns each nice value into a **weight**: nice 0 is 1024, nice 5 is 335, nice -5 is 3121. **Busy tasks on one CPU share it in proportion to their weights.**',
      'From 2007 to 2023 Linux\'s normal scheduler was **CFS** (Completely Fair Scheduler). It tracks each task\'s **vruntime**: CPU time used, scaled by 1024/weight, so a heavy task\'s clock runs slowly. It always runs the task with the smallest vruntime. Linux 6.6 replaced it with **EEVDF** (Earliest Eligible Virtual Deadline First). EEVDF keeps vruntime but runs a task only while it is **eligible**: its **lag**, the service it is still owed, is not negative. Among eligible tasks it picks the earliest **virtual deadline**, the point at which the task\'s current request of CPU time should be done. The course machine runs Linux 7.0, so its normal tasks are scheduled by EEVDF.',
      'Moving a CPU from one task to another is a **context switch**. The kernel saves the outgoing task\'s registers, loads the incoming task\'s page tables into CR3 if it is a different process, switches kernel stacks, and returns into the new task as if it had never stopped. A switch because the task blocked is a **voluntary** switch; one because it was preempted is an **involuntary switch**. The kernel counts both, and getrusage() reports them. Not every task is fair-scheduled: each has a **scheduling policy**, grouped into **scheduling classes**. SCHED_DEADLINE and the real-time SCHED_FIFO and SCHED_RR always run before normal tasks. SCHED_OTHER (also SCHED_NORMAL, the default), SCHED_BATCH and SCHED_IDLE use the fair class. Since Linux 6.12 there is also sched_ext, which lets an eBPF program act as the scheduler.',
    ],
    terms: [
      { term: 'Scheduler', meaning: 'Kernel code that chooses which runnable task runs next on each CPU.' },
      { term: 'Run queue', meaning: 'The per-CPU set of runnable tasks waiting for that CPU.' },
      { term: 'Time slice', meaning: 'How long a task may run before the scheduler reconsiders.' },
      { term: 'Preemption', meaning: 'Taking the CPU from a running task that did not give it up itself, usually at a timer interrupt.' },
      { term: 'Context switch', meaning: 'Saving one task\'s CPU state and restoring another\'s so it continues where it stopped.' },
      { term: 'Voluntary / involuntary switch', meaning: 'The task blocked or slept itself / the scheduler preempted it.' },
      { term: 'nice value', meaning: '-20 … 19: how much CPU a task deserves relative to others. Higher = "nicer" = less CPU.' },
      { term: 'Weight', meaning: 'The fair scheduler\'s number for a nice value: 1024 for nice 0, about 1.25× more per step down.' },
      { term: 'vruntime', meaning: 'Virtual runtime: CPU time used × 1024 / weight. The fair schedulers try to keep it equal across tasks.' },
      { term: 'Lag, eligible', meaning: 'EEVDF terms: lag = the service a task is owed. A task is eligible when its lag is not negative (its vruntime is not ahead of the weighted average).' },
      { term: 'Virtual deadline', meaning: 'EEVDF: the vruntime at which the task\'s current request (its slice) would be complete. Earliest eligible deadline runs first.' },
      { term: 'Scheduling policy / class', meaning: 'SCHED_OTHER, SCHED_BATCH, SCHED_IDLE (fair), SCHED_FIFO, SCHED_RR (real-time), SCHED_DEADLINE.' },
    ],
    lab: { id: 'm8-sched', props: { mode: 'timeline' }, caption: 'Three CPU-bound tasks share one CPU. Step through the decisions of round-robin, a CFS-like and an EEVDF-like scheduler, change nice values and the slice, and watch CPU time follow the weights. Below, step through one context switch register by register.' },
    program: { realOnly: true, note: 'Runs for real. It reads its scheduling data from the kernel: policy, nice, the weight in /proc/self/sched, and the voluntary/involuntary switch counters before and after five 1-ms sleeps. Each sleep is a voluntary switch. Under strace (the sandbox) the counters are much larger because the tracer stops the program at every system call.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <errno.h>
#include <string.h>
#include <unistd.h>
#include <sched.h>
#include <sys/resource.h>
#include <sys/time.h>

static void switches(const char *when) {
    struct rusage ru;
    getrusage(RUSAGE_SELF, &ru);
    printf("%-26s voluntary %ld, involuntary %ld\\n", when, ru.ru_nvcsw, ru.ru_nivcsw);
}

// Lines from /proc/self/sched (per-task scheduler statistics) that start with key.
static void sched_field(const char *key) {
    char line[256];
    FILE *f = fopen("/proc/self/sched", "r");
    if (f == NULL) {
        printf("/proc/self/sched cannot be read here\\n");
        return;
    }
    while (fgets(line, sizeof line, f) != NULL) {
        if (strncmp(line, key, strlen(key)) == 0) fputs(line, stdout);
    }
    fclose(f);
}

int main(void) {
    int policy = sched_getscheduler(0);
    printf("policy %s, nice %d\\n", policy == SCHED_OTHER ? "SCHED_OTHER (the normal fair class)" : "other",
           getpriority(PRIO_PROCESS, 0));
    sched_field("se.load.weight");
    sched_field("se.slice");

    switches("at start:");
    for (int i = 0; i < 5; i++) {
        usleep(1000);                    // block for 1 ms: we give up the CPU ourselves
    }
    switches("after 5 sleeps:");

    errno = 0;
    if (nice(5) == -1 && errno != 0) {  // ask for a lower priority: smaller weight, smaller CPU share
        perror("nice");
    }
    printf("after nice(5): nice %d\\n", getpriority(PRIO_PROCESS, 0));
    sched_field("se.load.weight");
    return 0;
}
` },
    internals: [
      '**Weights.** They come from a fixed kernel table, sched_prio_to_weight[], built so that each nice step changes a task\'s CPU share by about 10% against another task: consecutive weights differ by a factor of about 1.25 (1024, 820, 655 … for nice 0, 1, 2). The program\'s real output on the course machine shows `se.load.weight : 1048576` at nice 0 and `343040` after nice(5): 1024 × 1024 and 335 × 1024. On 64-bit kernels weights carry 10 extra bits of fixed-point precision.',
      '**CFS, then EEVDF.** CFS kept runnable tasks in a red-black tree sorted by vruntime and ran the leftmost one; a task\'s slice was its weight\'s share of a target latency period. It worked well but needed many heuristics for latency-sensitive tasks. EEVDF, merged in Linux 6.6, is based on a 1995 paper by Stoica and Abdel-Wahab. It computes V, the weighted average vruntime of the run queue. Tasks with vruntime ≤ V are eligible. Each has a virtual deadline = vruntime + slice × 1024 / weight, and the eligible task with the earliest deadline runs. A shorter slice gives earlier deadlines, so the task is served sooner without getting more total CPU.',
      '**Slice size.** The course machine\'s /proc/self/sched shows `se.slice : 2800000`: a 2.8 ms request, in nanoseconds. The kernel scales its base slice with the CPU count (by 1 + log₂ of the CPU count, counting at most 8 CPUs, so ×4 on this 24-CPU machine); 2.8 ms fits a base slice of 0.7 ms. The base value and scaling rule are kernel-version details, so check /proc/<pid>/sched rather than assuming. The same file shows `ext.enabled : 0`: sched_ext is built in but not in use.',
      '**Context switch, step by step.** (1) The task enters the kernel (system call, interrupt); its user registers are pushed on its kernel stack. (2) schedule() picks the next task. (3) context_switch() calls switch_mm(), which loads the next process\'s page-table root into CR3 (skipped between threads of the same process, and for kernel threads); PCID tags let the TLB keep entries of both. (4) switch_to() saves the old task\'s callee-saved registers and kernel stack pointer and loads the new task\'s. (5) The new task returns from schedule() on its own kernel stack and eventually to user mode. The direct cost is typically around a microsecond on current hardware; the indirect cost of cold caches and TLBs can be larger.',
      '**Real-time limits.** Real-time tasks (SCHED_FIFO, SCHED_RR, priorities 1–99) always run before fair tasks; a SCHED_FIFO task runs until it blocks or a higher-priority one wakes. So that a runaway real-time task cannot freeze the machine, Linux limits them by default to 950000 µs of every 1000000 µs (`/proc/sys/kernel/sched_rt_runtime_us` and `sched_rt_period_us`, real values on the course machine). Switching to a real-time policy or lowering nice below 0 needs the CAP_SYS_NICE capability.',
    ],
    experiments: [
      'In the lab, keep the default tasks (B has nice 5) and compare round-robin with EEVDF. Who finishes first in each, and why?',
      'Set every task to nice 0: all three policies now give equal shares. Then set the slice to 1 ms and count the context switches.',
      'Add a fourth task with nice -5 (weight 3121) and predict its share against three nice-0 tasks: 3121 / (3121 + 3 × 1024) ≈ 50%.',
      'In the program, call nice(10) instead of nice(5) and predict se.load.weight before running.',
      'Replace the usleep loop with a busy loop of a few hundred million iterations. In a normal run, which counter grows now?',
    ],
    debug: {
      brief: '"This job is important: give it more CPU." The program calls nice(-10), but the priority does not change.',
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>
#include <sys/resource.h>

// "This job is important: give it more CPU."
int main(void) {
    nice(-10);                           // lower nice value = higher priority = bigger weight
    printf("nice is now %d\\n", getpriority(PRIO_PROCESS, 0));
    // ... start the important work, assuming it now gets a bigger share ...
    return 0;
}
`, realOnly: true,
      hint: 'Who is allowed to make a task MORE important? Check nice()\'s return value and errno.',
      rootCause: 'Lowering the nice value (raising priority) requires the CAP_SYS_NICE capability, or an RLIMIT_NICE limit that allows it; ordinary users have neither. nice(-10) fails with errno EPERM and returns -1, but the program ignores the result, so it runs at nice 0 believing it is favoured. (Raising nice, being nicer, is always allowed.)',
      fix: 'Check for failure: set errno = 0 before the call and test `if (nice(-10) == -1 && errno != 0) perror("nice");` (-1 alone is ambiguous: it is also a valid new nice value). Then either run with the capability, use setpriority() from a privileged helper, or lower the priority of the less important jobs instead.',
    },
    quiz: [
      { q: 'Two CPU-bound tasks share one CPU under a fair scheduler: A has nice 0 (weight 1024), B nice 5 (weight 335). About what share does A get?', options: ['50%', '75%', '90%', '100%'], answer: 1, explain: '1024 / (1024 + 335) ≈ 0.75. The lab shows the same 3 : 1 split.' },
      { q: 'Which scheduler runs SCHED_OTHER tasks on the course machine (Linux 7.0)?', options: ['O(1) scheduler', 'CFS', 'EEVDF', 'Round-robin'], answer: 2, explain: 'EEVDF replaced CFS in Linux 6.6 (2023).' },
      { q: 'A task calls usleep(1000) five times. Which counter increases by (at least) 5?', options: ['ru_nivcsw (involuntary)', 'ru_nvcsw (voluntary)', 'ru_minflt', 'None'], answer: 1, explain: 'Sleeping gives up the CPU voluntarily. The real run showed "voluntary 0 → 5".' },
      { q: 'In a context switch between two threads of the SAME process, which step is skipped?', options: ['Saving the registers', 'Switching kernel stacks', 'Loading a new page-table root into CR3', 'Calling the scheduler'], answer: 2, explain: 'Threads share the mm_struct, so the address space stays the same.' },
    ],
    practical: { task: 'Weight for nice 10 is 110. What would /proc/self/sched show as se.load.weight after the program calls nice(10) instead of nice(5)?', accept: ['112640'], hint: 'The program showed 343040 = 335 × 1024 for nice 5.', explain: '110 × 1024 = 112640.' },
    revisitedIn: ['m8-affinity'],
  }),

  L({
    id: 'm8-affinity', title: 'CPU affinity',
    summary: 'Restricting which CPUs a task may run on: per-CPU run queues and load balancing, sched_setaffinity and cpu_set_t, and why pinning helps caches, isolation and real-time work.',
    prerequisites: ['m8-sched'],
    intro: [
      'On a machine with several CPUs, each CPU has its own **run queue** and picks tasks from it. **Load balancing** keeps the queues even: it moves tasks between them, a **migration**, so no CPU idles while another is overloaded. Normally a task may run on any CPU, and the kernel moves it as it sees fit.',
      'A task\'s **CPU affinity** is the set of CPUs it may run on. Restricting that set is **pinning**. **A pinned task is only ever placed on its allowed CPUs.** From C you set the set with **sched_setaffinity()** and read it with **sched_getaffinity()**, as a bit set of type **cpu_set_t**. **sched_getcpu()** tells you which CPU you are on right now. From a shell, **taskset** does the same: `taskset -c 2 ./prog`.',
      'Why pin? A task that stays on one CPU finds its data still in that CPU\'s caches. Pinning a latency-critical task to a CPU nothing else uses (with kernel options such as isolcpus, or a **cpuset**) shields it from interference. On machines with several memory nodes (**NUMA**), keeping a task near its memory avoids slow remote accesses. Packet-processing programs, which poll network queues at full speed, are commonly pinned one thread per core.',
      'Affinity is a per-thread property in the task_struct (`cpus_mask`, shown as Cpus_allowed_list in /proc/<pid>/status). Children and new threads inherit it. The kernel also intersects it with the CPUs the task\'s cgroup allows (cpusets) and with the CPUs that are online.',
    ],
    terms: [
      { term: 'CPU affinity', meaning: 'The set of CPUs a thread is allowed to run on.' },
      { term: 'Pinning', meaning: 'Restricting a thread to one CPU or a small set of CPUs.' },
      { term: 'Migration', meaning: 'Moving a task from one CPU\'s run queue to another\'s.' },
      { term: 'Load balancing', meaning: 'Periodic and on-idle kernel work that migrates tasks to even out CPU load.' },
      { term: 'cpu_set_t', meaning: 'glibc\'s bit set of CPUs: 1024 bits (CPU_SETSIZE) = 128 bytes. Manipulated with CPU_ZERO, CPU_SET, CPU_CLR, CPU_ISSET, CPU_COUNT.' },
      { term: 'sched_setaffinity()', meaning: 'System call that sets a thread\'s affinity mask (0 as pid = the calling thread).' },
      { term: 'sched_getcpu()', meaning: 'Returns the CPU the caller is running on at this moment (it may change right after).' },
      { term: 'NUMA', meaning: 'Non-Uniform Memory Access: memory attached to different CPU sockets, faster from the local socket.' },
      { term: 'cpuset', meaning: 'A cgroup controller that limits which CPUs (and memory nodes) a group of tasks may use.' },
      { term: 'taskset', meaning: 'Command-line tool to run a program with a given affinity, or change a running one\'s.' },
    ],
    lab: { id: 'm8-sched', props: { mode: 'timeline', cpus: 2, affinity: true }, caption: 'Two CPUs. A and B are pinned to CPU 0, C may run anywhere. Step through the timeline, then change the allowed-CPU checkboxes: allow B on CPU 1 and see where each task is placed and how the per-CPU timelines change, or forbid every CPU for a task and see it never run.' },
    program: { realOnly: true, note: 'Runs for real. The course machine and the sandbox both report 24 online CPUs. The sandbox limits CPU time with a cgroup quota (one CPU\'s worth), not with affinity, so the mask starts with all 24 CPUs. After pinning, every sched_getcpu() call returns 0.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sched.h>
#include <unistd.h>

static void show_mask(const char *when) {
    cpu_set_t set;
    CPU_ZERO(&set);
    sched_getaffinity(0, sizeof set, &set);       // 0 = the calling thread
    int total = CPU_COUNT(&set);
    printf("%-14s allowed on %d CPU(s): ", when, total);
    int shown = 0;
    for (int c = 0; shown < total && shown < 8; c++) {   // list at most 8 of them
        if (CPU_ISSET(c, &set)) {
            printf("%d ", c);
            shown++;
        }
    }
    printf("%s\\n", total > 8 ? "..." : "");
}

int main(void) {
    printf("online CPUs: %ld\\n", sysconf(_SC_NPROCESSORS_ONLN));
    show_mask("at start:");
    printf("running on CPU %d now\\n", sched_getcpu());

    cpu_set_t one;
    CPU_ZERO(&one);
    CPU_SET(0, &one);                    // allow only CPU 0
    if (sched_setaffinity(0, sizeof one, &one) != 0) {
        perror("sched_setaffinity");
        return 1;
    }
    show_mask("after pinning:");
    for (int i = 0; i < 3; i++) {
        sched_yield();                   // let the scheduler run something else, then come back
        printf("running on CPU %d\\n", sched_getcpu());
    }
    return 0;
}
` },
    internals: [
      '**Set the mask.** Simplified kernel side: sched_setaffinity() copies the mask from user space, ANDs it with the cpuset of the task\'s cgroup and with the online CPUs, and fails with EINVAL if nothing is left. It stores the result in the task\'s cpus_mask. If the task is on a CPU that is no longer allowed, it is migrated right away: the call returns only once the task runs on an allowed CPU. That is why the program\'s first sched_getcpu() after pinning already prints 0.',
      '**Mask size.** glibc\'s cpu_set_t has room for 1024 CPUs. For larger machines, CPU_ALLOC() creates a bigger set and the _S variants of the macros take its size. The kernel accepts a mask shorter or longer than its own, as long as it covers every CPU possible on the machine. The course machine\'s /proc/self/status shows `Cpus_allowed_list: 0-23`: CPUs are numbered from 0.',
      '**Balance by topology.** Load balancing follows the hardware in **scheduling domains**: first between hyper-threads of one core, then between cores sharing a cache, then between NUMA nodes, with growing reluctance because each level loses more cache contents. Affinity masks constrain all of it. A pinned task is never moved, so two busy tasks pinned to the same CPU share it even if 23 others are idle, exactly as in the lab.',
      '**Quota is not affinity.** Docker\'s `--cpus 1` (used by the sandbox) sets a CPU-time quota in the cgroup file cpu.max (`100000 100000`: 100 ms of CPU per 100 ms period). A program may use any CPU, but only one CPU\'s worth of time in total. `--cpuset-cpus 0` would change the affinity. The program sees all 24 CPUs in its mask because the sandbox uses the first, not the second.',
      '**Interrupt affinity.** Interrupts have affinity too: `/proc/irq/<n>/smp_affinity` chooses which CPUs handle a device\'s interrupts. High-speed network cards have one interrupt and one queue per CPU, so the CPU that takes a packet\'s interrupt also runs the code that processes it, keeping the data in its cache.',
    ],
    experiments: [
      'In the lab, allow B on CPU 1 too. The model places each task once, on its least-loaded allowed CPU. Where does B go now, and when does everything finish?',
      'Pin all three tasks to CPU 1. CPU 0 stays idle, even though work is waiting: the price of pinning.',
      'In the program, pin to CPU 3 instead of CPU 0, then to both 0 and 3. What does sched_getcpu() return in each case?',
      'Print sizeof(cpu_set_t) and CPU_SETSIZE and check the numbers given in the terms.',
    ],
    debug: {
      brief: 'The program wants to pin itself to "the last CPU" and leave the others free. sched_setaffinity fails.',
      code: `#define _GNU_SOURCE
#include <errno.h>
#include <sched.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

// Pin this process to the last CPU, leaving the others free for the rest of the system.
int main(void) {
    long ncpus = sysconf(_SC_NPROCESSORS_ONLN);
    cpu_set_t set;
    CPU_ZERO(&set);
    CPU_SET((int)ncpus, &set);           // "the last CPU"
    if (sched_setaffinity(0, sizeof set, &set) != 0) {
        printf("pin to CPU %ld failed: %s\\n", ncpus, strerror(errno));
        return 0;
    }
    printf("pinned to CPU %ld, running on %d\\n", ncpus, sched_getcpu());
    return 0;
}
`, realOnly: true,
      hint: 'With 24 CPUs, what are the CPU numbers? Which number did CPU_SET get?',
      rootCause: 'CPUs are numbered from 0, so with 24 online CPUs the last one is 23. CPU_SET(24) selects a CPU that does not exist; after the kernel ANDs the mask with the online CPUs, nothing is left, and sched_setaffinity returns -1 with errno EINVAL ("Invalid argument"). The program prints "pin to CPU 24 failed".',
      fix: 'Use CPU_SET(ncpus - 1). More robust: read the current mask with sched_getaffinity() and choose the highest CPU that is set in it, because CPU numbers need not be contiguous (CPUs can be offline or outside the cgroup\'s cpuset).',
    },
    quiz: [
      { q: 'A machine has 24 online CPUs. Which numbers do they have?', options: ['1–24', '0–23', '0–24', 'It depends on the scheduler'], answer: 1, explain: 'Linux numbers CPUs from 0. /proc/self/status shows Cpus_allowed_list: 0-23 on the course machine.' },
      { q: 'The sandbox runs with docker --cpus 1. What does sched_getaffinity report there?', options: ['Only CPU 0', 'All 24 CPUs: --cpus is a time quota (cpu.max), not an affinity mask', 'No CPUs', 'One random CPU'], answer: 1, explain: 'The program printed "allowed on 24 CPU(s)" in the sandbox. A quota limits total CPU time, not where the task runs.' },
      { q: 'A pinned process calls fork(). What is the child\'s affinity?', options: ['All CPUs', 'The same as the parent\'s', 'CPU 0 only', 'No CPU until it calls sched_setaffinity'], answer: 1, explain: 'Affinity is inherited by children and new threads.' },
      { q: 'Two CPU-bound tasks are pinned to CPU 0 on an otherwise idle 2-CPU machine. What happens?', options: ['The load balancer moves one to CPU 1', 'They share CPU 0 and CPU 1 stays idle', 'One of them never runs', 'The kernel ignores the pinning'], answer: 1, explain: 'The balancer respects affinity masks; the lab shows CPU 1 empty.' },
    ],
    practical: { task: 'After CPU_ZERO(&s); CPU_SET(0, &s); CPU_SET(3, &s); CPU_SET(3, &s); what does CPU_COUNT(&s) return?', accept: ['2'], hint: 'Setting a bit that is already set changes nothing.', explain: 'Two distinct bits are set: CPUs 0 and 3.' },
  }),

  L({
    id: 'm8-syscall', title: 'System calls, interrupts, exceptions and traps',
    summary: 'The four ways into the kernel: system calls (syscall instruction, numbers, registers, errno), interrupts from devices and timers, and exceptions (faults and traps), and how exceptions become signals.',
    prerequisites: ['m8-privilege'],
    intro: [
      'User code enters the kernel in only a few ways, all designed by the CPU and set up by the kernel at boot. A **system call** is a deliberate request: "write these bytes", "open this file", "create a process". An **exception** is raised by the CPU when the current instruction cannot complete normally: a page fault, a division by zero, an invalid instruction. An **interrupt** is a signal from hardware (a timer, a network card, a disk) on an **IRQ** line; it arrives at any moment, unrelated to the running instruction, and an **interrupt handler** in the kernel answers it. A **trap** is an exception reported after an instruction finished, such as the breakpoint instruction int3.',
      'Exceptions and system calls are **synchronous**: caused by one specific instruction, at the same point every run. Interrupts are **asynchronous**. Exceptions come in three kinds. A **fault** saves an instruction pointer that points at the faulting instruction, so it can be retried once the kernel has fixed the cause. A **trap** saves the pointer after the instruction. An **abort** is a serious error such as a machine check, where the program cannot continue.',
      'An x86-64 Linux system call works like this. The program puts the **system call number** in RAX (1 = write, 39 = getpid, 60 = exit) and up to six arguments in RDI, RSI, RDX, R10, R8, R9, then executes the **syscall instruction**. The CPU jumps to the kernel\'s entry point at CPL 0. The kernel does the work and puts the result in RAX. **A result from -4095 to -1 is an error code**: -9 is -EBADF. The C library\'s wrappers (write, open…) hide this: they return -1 and store the positive code in **errno**. A few very frequent calls skip the kernel entirely through the **vDSO**.',
      'Exceptions and interrupts go through the **IDT** (Interrupt Descriptor Table): 256 entry points indexed by a **vector** number. Vectors 0–31 are CPU exceptions (0 divide error, 3 breakpoint, 6 invalid opcode, 13 general protection, 14 page fault); the rest are free for interrupts. If user code caused an exception that the kernel cannot or will not fix, the kernel sends the process a **signal**: SIGSEGV, SIGFPE, SIGILL, SIGTRAP.',
    ],
    terms: [
      { term: 'System call', meaning: 'A request from a program to the kernel, made with a special instruction (syscall on x86-64, svc on ARM64, ecall on RISC-V).' },
      { term: 'System call number', meaning: 'Which kernel service is requested. Architecture-specific: write is 1 on x86-64 but 64 on ARM64. Names in <sys/syscall.h>: SYS_write.' },
      { term: 'syscall instruction', meaning: 'x86-64 instruction that enters the kernel at the address in the IA32_LSTAR register, saving the return address in RCX and RFLAGS in R11.' },
      { term: 'errno', meaning: 'A thread-local integer where libc stores the error code of the last failed call. Only meaningful right after a call reported failure.' },
      { term: 'Interrupt, IRQ', meaning: 'An asynchronous signal from a device to the CPU. IRQ = interrupt request line/number.' },
      { term: 'Exception', meaning: 'A CPU event caused by the current instruction: fault, trap or abort.' },
      { term: 'Fault / trap / abort', meaning: 'Saved RIP at the instruction (retry possible) / after the instruction / unrecoverable.' },
      { term: 'IDT, vector', meaning: 'Interrupt Descriptor Table: 256 entries, one handler address per vector number.' },
      { term: 'Interrupt handler', meaning: 'Kernel code that runs in response to an interrupt. It must be short; longer work is deferred (softirqs, threaded IRQs, workqueues).' },
      { term: 'Signal', meaning: 'A notification the kernel delivers to a process (SIGSEGV, SIGTRAP, SIGCHLD…). Default actions: terminate, core dump, ignore, stop.' },
      { term: 'vDSO', meaning: 'A small library the kernel maps into every process so a few calls (clock_gettime, getcpu) run without entering the kernel.' },
    ],
    lab: { id: 'm8-trap', props: { scenario: 'syscall', choices: ['syscall', 'fault', 'irq', 'trap'] }, caption: 'Pick a way into the kernel: a system call, a page fault, a timer interrupt or an int3 trap. Step through each and compare where the saved instruction pointer points, which registers the CPU changes, and how control returns.' },
    program: { realOnly: true, note: 'Runs for real. Open the System calls tab: the three different ways of writing produce three identical write(1, …) lines, because the kernel only ever sees the syscall instruction. The fd 99 attempts show "= -1 EBADF", and the child that ran int3 is shown being killed by SIGTRAP. (In a normal run the printf lines appear after the raw writes, because printf output is buffered until exit when stdout is not a terminal.)', code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/syscall.h>
#include <sys/prctl.h>
#include <sys/wait.h>

// write(1, msg, len) done by hand: number in RAX, arguments in RDI, RSI, RDX, then \`syscall\`.
// The CPU uses RCX and R11 to remember where to return, so they are listed as clobbered.
static long raw_write(int fd, const void *buf, unsigned long len) {
    long ret;
    __asm__ volatile("syscall"
                     : "=a"(ret)
                     : "a"(SYS_write), "D"(fd), "S"(buf), "d"(len)
                     : "rcx", "r11", "memory");
    return ret;
}

int main(void) {
    // 1. the libc wrapper (what you normally call)
    write(1, "1 via write()\\n", 14);
    // 2. libc's generic syscall() helper, with the number from <sys/syscall.h>
    syscall(SYS_write, 1, "2 via syscall(SYS_write)\\n", 25);
    // 3. the instruction itself
    long n = raw_write(1, "3 via the syscall instruction\\n", 30);
    printf("raw_write returned %ld (bytes written); SYS_write = %d, SYS_getpid = %d\\n",
           n, SYS_write, SYS_getpid);

    // A failing system call: the kernel returns -errno in RAX; the wrapper sets errno and returns -1.
    long bad = raw_write(99, "x", 1);
    printf("raw write to fd 99 returned %ld (-EBADF is %d)\\n", bad, -EBADF);
    if (write(99, "x", 1) == -1) {
        printf("write() returned -1, errno = %d (%s)\\n", errno, strerror(errno));
    }

    // A trap: int3 is the breakpoint instruction. The CPU raises exception #BP,
    // the kernel turns it into SIGTRAP for the process (here a child, so we survive).
    pid_t pid = fork();
    if (pid == 0) {
        prctl(PR_SET_DUMPABLE, 0);       // no core dump when it is killed (saves time)
        __asm__ volatile("int3");
        _exit(0);
    }
    int status;
    waitpid(pid, &status, 0);
    if (WIFSIGNALED(status)) {
        printf("child ran int3 -> killed by %s\\n", strsignal(WTERMSIG(status)));
    }
    return 0;
}
` },
    internals: [
      '**Trace it.** The real strace output from the sandbox: `write(1, "1 via write()\\n", 14) = 14`, `write(1, "2 via syscall(SYS_write)\\n", 25) = 25`, `write(1, "3 via the syscall instruction\\n", 30) = 30`, then `write(99, "x", 1) = -1 EBADF (Bad file descriptor)` twice. The program itself printed `raw write to fd 99 returned -9 (-EBADF is -9)` for the hand-made call, and `write() returned -1, errno = 9 (Bad file descriptor)` for the libc wrapper.',
      '**Enter and return.** The syscall instruction overwrites RCX (with the return address) and R11 (with RFLAGS), so neither can carry arguments. That is why the 4th argument goes in R10, not RCX, and why the inline assembly in raw_write lists "rcx" and "r11" as clobbered. On return, sysret reloads RIP from RCX and RFLAGS from R11 and drops to CPL 3. The 32-bit `int 0x80` interface still exists on most x86-64 kernels for old 32-bit programs, with different numbers and registers.',
      '**Dispatch.** entry_SYSCALL_64 saves the user registers as a struct pt_regs on the task\'s kernel stack; do_syscall_64 checks the number and dispatches. Since Linux 6.9 the x86-64 dispatch is a switch statement in x64_sys_call() rather than an indirect call through sys_call_table, a hardening against branch-target-injection (Spectre-style) attacks. Before returning, the kernel checks for pending work: signals to deliver, or a need to reschedule.',
      '**Exception to signal.** A fixed mapping: divide error (vector 0) → SIGFPE; invalid opcode (6) → SIGILL; general protection (13) → SIGSEGV with si_code SI_KERNEL; page fault (14) → SIGSEGV with SEGV_MAPERR or SEGV_ACCERR, or SIGBUS for some file-mapping errors; breakpoint (3) → SIGTRAP. The program\'s int3 child shows it in the real strace: `--- SIGTRAP {si_signo=SIGTRAP, si_code=SI_KERNEL, si_addr=NULL} ---` and `+++ killed by SIGTRAP +++` (the child turned off core dumps with prctl(PR_SET_DUMPABLE, 0) to keep the run fast). Debuggers use the same path: gdb writes int3 over an instruction and is notified through ptrace instead of the program being killed.',
      '**Top and bottom halves.** Interrupt handling is split in two. The **top half** (the handler) runs at once with the interrupt line masked and does the minimum: acknowledge the device, grab the data, schedule the rest. The **bottom half** runs soon after with interrupts enabled: softirqs (network receive, timers), tasklets, threaded interrupt handlers, or workqueue items in kernel threads. `/proc/interrupts` counts interrupts per CPU; on the course machine the LOC line (local APIC timer) shows hundreds of millions per CPU since boot.',
    ],
    experiments: [
      'Add `printf("pid via syscall: %ld, via getpid: %d\\n", syscall(SYS_getpid), (int)getpid());` and check that both match.',
      'Write a raw_getpid() with inline assembly: put 39 in RAX, execute syscall, return RAX. No arguments needed.',
      'Change fd 99 to 2 (stderr) in raw_write. Where does the text appear, and what is returned?',
      'Call clock_gettime(CLOCK_MONOTONIC, &ts) and look for it in the System calls tab. It is missing: the vDSO answered it in user space.',
      'In the lab, compare the saved RIP of the page fault (same instruction, retried) with the int3 trap (next instruction).',
    ],
    debug: {
      brief: 'The program writes a line, which clearly appears, and then reports "write failed: No such file or directory". Writing to stdout has nothing to do with files that do not exist.',
      code: `#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    FILE *cfg = fopen("/etc/myapp.conf", "r");   // optional config file
    if (cfg == NULL) {
        // no config file: fine, use the defaults
    } else {
        fclose(cfg);
    }

    write(1, "saving results...\\n", 18);
    if (errno != 0) {                    // did the write work?
        printf("write failed: %s\\n", strerror(errno));
        return 0;
    }
    printf("saved\\n");
    return 0;
}
`, realOnly: true,
      hint: 'When does errno change? Does a successful call set it back to 0?',
      rootCause: 'errno is only set when a call fails; successful calls may leave it unchanged. The failed fopen("/etc/myapp.conf") set errno to ENOENT. The write then succeeded (it returned 18), but the program tested errno instead of write\'s return value and found the stale ENOENT.',
      fix: 'Decide success or failure from the return value, and read errno only when the return value reports failure: `ssize_t n = write(1, msg, 18); if (n < 0) perror("write"); else if (n < 18) { /* short write: write the rest */ }`.',
    },
    quiz: [
      { q: 'On x86-64 Linux, which register carries the system call number?', options: ['RDI', 'RAX', 'RCX', 'RSP'], answer: 1, explain: 'RAX holds the number on entry and the result on return.' },
      { q: 'A raw syscall returns -9 in RAX. What happened?', options: ['It wrote 9 bytes fewer than asked', 'It failed with error 9 (EBADF); libc would return -1 and set errno = 9', 'The kernel crashed', 'The syscall number was 9'], answer: 1, explain: 'Values from -4095 to -1 are negated error codes.' },
      { q: 'After the int3 instruction raises exception 3, where does the saved instruction pointer point?', options: ['At the int3 instruction', 'At the instruction after int3', 'At address 0', 'At the kernel entry point'], answer: 1, explain: 'int3 is a trap: reported after the instruction. A fault (like a page fault) saves the address of the faulting instruction so it can be retried.' },
      { q: 'A timer interrupt arrives while user code is in a tight loop. Which statement is true?', options: ['It is synchronous with the loop', 'The CPU finishes the current instruction, saves state and runs the kernel\'s timer handler', 'It can only arrive during a system call', 'It kills the program with SIGALRM'], answer: 1, explain: 'Interrupts are asynchronous and are accepted between instructions. They are how the scheduler regains control (lesson m8-sched).' },
    ],
    practical: { task: 'On x86-64 Linux, which register carries the 4th argument of a system call? (register name)', accept: ['r10', '%r10'], hint: 'The function-call convention would use RCX, but the syscall instruction overwrites it.', explain: 'Arguments go in RDI, RSI, RDX, R10, R8, R9.' },
    revisitedIn: ['m8-paging', 'm8-vm'],
  }),

  L({
    id: 'm8-paging', title: 'Page tables, paging and page faults',
    summary: 'How the MMU turns a process\'s virtual addresses into physical ones through four levels of page tables, what a page-table entry holds, and what the kernel does on a page fault: provide a page, or send SIGSEGV.',
    prerequisites: ['m8-syscall', 'm1-bitmask'],
    intro: [
      'Every process sees its own **virtual address space**: the pointer values a program prints are **virtual** addresses. RAM chips are addressed with **physical** addresses. The **MMU** (memory management unit) in the CPU translates one into the other on every memory access, using a **page table** tree the kernel keeps for each process. So two processes can use the same virtual address and reach different RAM.',
      'Translation works in **pages** of 4096 bytes (4 KiB) on x86-64 Linux. The low 12 bits of an address are the **offset** inside the page and are not translated. The rest is the **virtual page number**, which the tables map to a physical **frame** (a page-sized piece of RAM). The x86-64 tree has **4 levels**: a 48-bit address splits into four 9-bit indexes plus the 12-bit offset. **CR3** holds the physical address of the top table. Each index picks one of 512 entries, which points to the next table, until the last level gives the frame.',
      'Each **page-table entry** (**PTE**) holds the frame number plus flags: **Present** (is there a mapping?), **R/W** (writable?), **U/S** (user-accessible?), **NX** (no execute), and **Accessed**/**Dirty**, which the CPU sets on use. Together the Present, R/W, U/S, NX bits decide every access. An entry higher in the tree can also map a **huge page** (2 MiB or 1 GiB) directly. Walking four tables per access would be slow, so the CPU caches recent translations in the **TLB** (translation lookaside buffer).',
      'If the walk finds no present entry, or the entry forbids the access, the CPU raises a **page fault** (exception 14) with the faulting address. Often that is no error: the kernel leaves memory unmapped until it is used. It finds which memory area (**VMA**) holds the address. **Area allows the access → the kernel provides a page and retries the instruction; no area, or wrong permission → SIGSEGV.** A fixed fault is a **minor fault** (no disk I/O) or a **major fault** (data read from disk). The program reserves 64 pages, splits the address into the four indexes, and counts minor faults with getrusage(): the first touch of each page costs exactly one fault, the second costs none.',
    ],
    terms: [
      { term: 'Virtual / physical address', meaning: 'The address a program uses / the address on the memory bus. The MMU translates the first into the second.' },
      { term: 'MMU', meaning: 'Memory Management Unit: the CPU hardware that translates addresses and checks permissions.' },
      { term: 'Page, frame', meaning: 'A 4 KiB block of virtual memory / of physical memory. Pages are mapped to frames.' },
      { term: 'Page table, PTE', meaning: 'Kernel-maintained tables read by the MMU. A page-table entry maps one page and holds its flags.' },
      { term: 'CR3', meaning: 'x86 control register holding the physical address of the current process\'s top-level page table.' },
      { term: 'Present, R/W, U/S, NX bits', meaning: 'PTE flags: mapping exists, writable, user-accessible, not executable.' },
      { term: 'TLB', meaning: 'Translation Lookaside Buffer: a small CPU cache of recent virtual-to-physical translations.' },
      { term: 'Page fault', meaning: 'CPU exception 14: no valid translation for an access. The faulting address goes into CR2.' },
      { term: 'Minor / major fault', meaning: 'A fault fixed without disk I/O / one that had to read data from disk. Counted in ru_minflt / ru_majflt.' },
      { term: 'VMA', meaning: 'Virtual Memory Area: one contiguous region of an address space with the same permissions and backing (each line of /proc/self/maps).' },
      { term: 'Huge page', meaning: 'A 2 MiB or 1 GiB page, mapped by an entry higher in the tree, saving TLB entries.' },
    ],
    lab: { id: 'm8-paging', props: { mode: 'fault' }, caption: 'Choose an address and an access (read, write, execute) and follow it: the address split, the MMU check, the page fault, the VMA lookup and the kernel\'s fix. Try a read before a write on a fresh heap page, a write to the code page, and NULL.' },
    program: { realOnly: true, note: 'Runs for real. buf is a fresh anonymous mapping: the kernel has reserved the addresses but no RAM. The first loop faults once per page, the second loop not at all. The address and indexes change on every run (ASLR); on the course machine one run printed buf = 0x7f0c2fcdb000: PML4 254, PDPT 48, PD 382, PT 219, and 64 then 0 minor faults.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdint.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/resource.h>

static long minor_faults(void) {
    struct rusage ru;
    getrusage(RUSAGE_SELF, &ru);
    return ru.ru_minflt;
}

int main(void) {
    long page = sysconf(_SC_PAGESIZE);
    int pages = 64;
    // Reserve 64 pages of virtual memory. No physical memory is given yet.
    char *buf = mmap(NULL, (size_t)pages * page, PROT_READ | PROT_WRITE,
                     MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (buf == MAP_FAILED) {
        perror("mmap");
        return 1;
    }

    // How the MMU splits this virtual address (4-level paging, 4 KiB pages).
    uint64_t va = (uint64_t)(uintptr_t)buf;
    printf("page size %ld bytes, buf = %p\\n", page, (void *)buf);
    printf("PML4 index %lu, PDPT index %lu, PD index %lu, PT index %lu, offset %lu\\n",
           (unsigned long)((va >> 39) & 511), (unsigned long)((va >> 30) & 511),
           (unsigned long)((va >> 21) & 511), (unsigned long)((va >> 12) & 511),
           (unsigned long)(va & 4095));

    long before = minor_faults();
    for (int i = 0; i < pages; i++) {
        buf[(long)i * page] = 1;         // first touch of each page -> page fault
    }
    long after_first = minor_faults();
    for (int i = 0; i < pages; i++) {
        buf[(long)i * page] = 2;         // pages are mapped now -> no fault
    }
    long after_second = minor_faults();

    printf("first pass over %d pages:  %ld minor faults\\n", pages, after_first - before);
    printf("second pass over %d pages: %ld minor faults\\n", pages, after_second - after_first);
    munmap(buf, (size_t)pages * page);
    return 0;
}
` },
    internals: [
      '**Split the address.** For the real address 0x7f0c2fcdb000: bits 47–39 = 254, bits 38–30 = 48, bits 29–21 = 382, bits 20–12 = 219, bits 11–0 = 0. Each table has 512 entries of 8 bytes, exactly one 4 KiB page, so a table is itself a page. With 48 bits the tree covers 256 TiB, half for user space. Some CPUs support 5-level paging (57-bit addresses, CPU flag la57); the course machine\'s CPU reports `address sizes : 46 bits physical, 48 bits virtual` and no la57.',
      '**Read the entry.** A 64-bit x86 PTE: bit 0 Present, bit 1 R/W, bit 2 U/S, bit 5 Accessed, bit 6 Dirty, bit 7 PS (in a higher-level entry: this entry maps a huge page directly, 2 MiB at the third level, 1 GiB at the second), bits 12 and up the physical frame address (up to bit 51), bit 63 NX. When Present is 0 the CPU ignores all other bits, and Linux uses them to remember where a swapped-out page is.',
      '**Handle the fault.** The kernel\'s handler (exc_page_fault → do_user_addr_fault → handle_mm_fault) uses the error code the CPU pushed (present?, write?, user?, instruction fetch?) and CR2. It finds the VMA with find_vma(). No VMA or wrong permissions means SIGSEGV (si_code SEGV_MAPERR or SEGV_ACCERR). Otherwise it allocates any missing page-table levels and the page itself: a zero-filled frame for anonymous memory, a page-cache page for a file mapping (reading the file first if it is not cached: a major fault), or a copy for copy-on-write (next lesson).',
      '**Fewer faults.** Transparent huge pages could map the whole 64-page buffer with one 2 MiB page and one fault. The course machine has `/sys/kernel/mm/transparent_hugepage/enabled` set to `always [madvise] never`: only regions that ask with madvise(MADV_HUGEPAGE) get them, so the program saw exactly 64 faults. With MAP_POPULATE in the mmap flags the kernel fills the pages during mmap() itself, and a test run on the course machine reported 0 faults in the first pass.',
      '**Flush the TLB.** When the kernel changes or removes a mapping, stale TLB entries must go. invlpg removes one entry on the local CPU; other CPUs that may cache it get an inter-processor interrupt to do the same (a TLB shootdown). That is one reason munmap() on a busy multithreaded process is not free. Writing CR3 flushes non-global entries unless PCID tags are in use. Kernel mappings are marked global and shared by all processes, since the upper half is the same everywhere.',
    ],
    experiments: [
      'In the lab: read heap page 0, then write it. Why are there two faults, and why does the frame change?',
      'In the lab: write the code page, execute a heap page, read NULL. Which si_code does each produce?',
      'In the program, set pages to 256 and predict the first-pass count.',
      'Touch only every second page in the first loop (i += 2). How many faults now, and how many in the second loop over all pages?',
      'Add MAP_POPULATE to the mmap flags and compare (see the internals).',
    ],
    debug: {
      brief: 'A buffer allocator maps whole pages plus a guard page behind them. Filling a 5000-byte buffer crashes with a segmentation fault.',
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/mman.h>

// A buffer allocator with a guard page: the page after the buffer is mapped PROT_NONE,
// so running off the end faults immediately instead of corrupting something else.
int main(void) {
    long page = sysconf(_SC_PAGESIZE);
    size_t want = 5000;                          // bytes we need
    size_t pages = want / page;                  // how many pages to map
    char *buf = mmap(NULL, (pages + 1) * page, PROT_READ | PROT_WRITE,
                     MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (buf == MAP_FAILED) {
        perror("mmap");
        return 1;
    }
    mprotect(buf + pages * page, page, PROT_NONE);   // the guard page
    printf("mapped %zu usable page(s) for %zu bytes\\n", pages, want);
    fflush(stdout);
    memset(buf, 'x', want);                      // fill the buffer
    printf("filled %zu bytes\\n", want);
    return 0;
}
`, realOnly: true,
      hint: 'How many pages does 5000 / 4096 give in integer arithmetic? Where does byte 4096 of the buffer live?',
      rootCause: 'pages = 5000 / 4096 = 1 (integer division rounds down), so only one usable page (4096 bytes) is mapped, followed by the PROT_NONE guard page. memset writes bytes 0 … 4999; byte 4096 lands in the guard page, the MMU finds the entry without access rights, the kernel finds a VMA that forbids writes, and sends SIGSEGV (SEGV_ACCERR). The guard page did its job: it turned a silent overflow into an immediate crash.',
      fix: 'Round up: `size_t pages = (want + page - 1) / page;` (2 pages for 5000 bytes).',
    },
    quiz: [
      { q: 'With 4 KiB pages, how many low bits of a virtual address are the offset inside the page?', options: ['9', '12', '21', '48'], answer: 1, explain: '2¹² = 4096. Those bits are copied unchanged into the physical address.' },
      { q: 'Why does each x86-64 page-table level use exactly 9 bits of the address?', options: ['Tradition', 'A table is one 4 KiB page of 8-byte entries: 512 = 2⁹ entries', 'There are 9 flag bits', 'To reach 9 GiB'], answer: 1, explain: '4096 / 8 = 512 entries, so 9 bits select an entry.' },
      { q: 'A program touches a page of freshly malloc\'d (mmap\'d) memory for the first time. What happens?', options: ['SIGSEGV', 'A minor page fault: the kernel maps a zeroed frame and the instruction is retried', 'A major fault: the page is read from disk', 'Nothing: malloc already provided RAM'], answer: 1, explain: 'The program measured exactly one minor fault per page.' },
      { q: 'A program reads address 0 (NULL). What does the kernel find, and what does it do?', options: ['A read-only page full of zeros', 'No VMA contains address 0, so it sends SIGSEGV with SEGV_MAPERR', 'It maps a new page', 'It returns 0 to the program'], answer: 1, explain: 'Linux keeps the lowest addresses unmapped (vm.mmap_min_addr) precisely so that NULL dereferences fault.' },
    ],
    practical: { task: 'Using the program\'s formula, what is the PT index (bits 20–12) of 0x7f0c2fcdc000, one page after the real buf address 0x7f0c2fcdb000?', accept: ['220'], hint: 'Adding one page adds 1 to the virtual page number.', explain: 'The PT index of 0x7f0c2fcdb000 was 219; one page later it is 220 (no carry into the PD index, since 219 < 511).' },
    revisitedIn: ['m8-cow', 'm8-vm'],
  }),

  L({
    id: 'm8-cow', title: 'Demand paging and copy-on-write',
    summary: 'Why Linux hands out memory only when it is touched (demand paging, the zero page, overcommit), and how fork() shares pages until one side writes (copy-on-write), measured with real fault counts.',
    prerequisites: ['m8-paging', 'm8-process'],
    intro: [
      'When a program calls malloc() for a large block, or mmap(), the kernel hands it no RAM. It only records a new **VMA**: "these addresses are valid, readable and writable". RAM arrives page by page, at the first access, through the page faults of the previous lesson. This is **demand paging**. **Memory is promised at mmap() and delivered at first touch.** Programs start fast, and memory reserved but never used costs nothing.',
      'Reads get a clever shortcut. An untouched page of **anonymous memory** (heap, stack, not backed by a file) must read as zeros, so the kernel maps one shared, read-only **zero page** instead of allocating anything. Only the first write gets a private, zero-filled frame. Programs load the same lazy way: pages of an executable or library are read from the file (through the **page cache**) only when the code first touches them.',
      'fork() uses the same idea to avoid copying memory. The child gets a copy of the parent\'s page tables, not of the pages: both map the same frames. For private writable memory (a **MAP_PRIVATE** mapping) the kernel marks the entries **read-only in both processes**, and each frame\'s **reference count (mapcount)** goes up. Reads run at full speed. A write raises a protection fault; the kernel sees the page is **copy-on-write** (COW), copies the 4096 bytes to a new frame, points the writer\'s entry at the copy and makes it writable. A **MAP_SHARED** mapping is never copied: both sides write the one page. Most forks are followed by exec(), which throws the address space away, so with COW almost nothing was copied in vain; **vfork / posix_spawn** skip even the page-table copy. The program measures it: after fork, the child reads 100 pages with 0 faults, then writes them with 100 faults, one copy per page, while the parent still sees its own data.',
      'Because memory is promised before it exists, Linux can promise more than it has: **overcommit**. If programs then really touch it all and RAM (plus swap) runs out, the kernel\'s **OOM killer** picks a process to kill.',
    ],
    terms: [
      { term: 'Demand paging', meaning: 'Assigning physical pages only when they are first accessed, through page faults.' },
      { term: 'Zero page', meaning: 'One shared physical page of zeros, mapped read-only for reads of untouched anonymous memory.' },
      { term: 'Anonymous memory', meaning: 'Memory not backed by a file (heap, stack, MAP_ANONYMOUS). Starts as zeros.' },
      { term: 'Page cache', meaning: 'The kernel\'s cache of file contents in RAM, used by read(), write() and file mappings.' },
      { term: 'Copy-on-write (COW)', meaning: 'Sharing a page read-only between mappings and copying it only when one of them writes.' },
      { term: 'MAP_PRIVATE / MAP_SHARED', meaning: 'Private mappings get COW copies on write; shared mappings write into the one shared page everyone sees.' },
      { term: 'Reference count (mapcount)', meaning: 'How many page-table entries map a frame. COW copies only if it is greater than one.' },
      { term: 'Overcommit', meaning: 'Promising more virtual memory than RAM + swap, betting that not all of it is touched.' },
      { term: 'OOM killer', meaning: 'The kernel code that kills a process when memory is exhausted.' },
      { term: 'vfork / posix_spawn', meaning: 'Ways to start a program without even copying page tables.' },
    ],
    lab: { id: 'm8-paging', props: { mode: 'cow' }, caption: 'Write a heap page in the parent, fork, then read and write the page in the child and in the parent. Watch the page-table entries turn read-only in both processes, the frame\'s mapping count, and the moment a copy is made or avoided.' },
    program: { realOnly: true, note: 'Runs for real (the step view follows the parent; the child\'s fault counts come from its own getrusage). The same numbers came out on the course machine and in the sandbox: read 100 pages → 0 faults, wrote 100 pages → 100 faults, parent still sees P.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/wait.h>

#define PAGES 100

static long minor_faults(void) {
    struct rusage ru;
    getrusage(RUSAGE_SELF, &ru);
    return ru.ru_minflt;
}

int main(void) {
    long page = sysconf(_SC_PAGESIZE);
    char *buf = mmap(NULL, PAGES * page, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (buf == MAP_FAILED) {
        perror("mmap");
        return 1;
    }
    for (int i = 0; i < PAGES; i++) {
        buf[i * page] = 'P';             // parent touches every page: all 100 are now in RAM
    }

    pid_t pid = fork();                  // the child gets a copy of the page tables, not of the pages
    if (pid == 0) {
        long t0 = minor_faults();
        int sum = 0;
        for (int i = 0; i < PAGES; i++) {
            sum += buf[i * page];        // reading shared pages: allowed, no copy
        }
        long t1 = minor_faults();
        for (int i = 0; i < PAGES; i++) {
            buf[i * page] = 'C';         // writing: fault -> kernel copies the page for the child
        }
        long t2 = minor_faults();
        printf("child: read %d pages -> %ld faults (sum %d)\\n", PAGES, t1 - t0, sum);
        printf("child: wrote %d pages -> %ld faults (copy-on-write)\\n", PAGES, t2 - t1);
        printf("child sees buf[0] = %c\\n", buf[0]);
        fflush(stdout);
        _exit(0);
    }
    waitpid(pid, NULL, 0);
    printf("parent sees buf[0] = %c (its page was never changed)\\n", buf[0]);
    munmap(buf, PAGES * page);
    return 0;
}
` },
    internals: [
      '**Fork: share and protect.** copy_page_range() walks the parent\'s VMAs. For a private writable VMA with pages present, it copies each PTE to the child and clears the write bit in BOTH entries, incrementing the page\'s map count. That is why the child\'s reads caused 0 faults: its entries were present from the start. For VMAs that can simply be re-read from a file and hold no private pages, Linux skips copying the entries; the child refaults them on demand, which makes forking processes with large shared mappings cheaper.',
      '**Write fault: copy or reuse.** On a write fault to a present, read-only entry in a writable VMA, do_wp_page() decides. If only this process maps the page (count 1: the other side already copied or exited), it just makes the entry writable again (reuse). Otherwise it allocates a frame, copies the 4096 bytes, installs the copy writable and drops one reference from the original. The lab shows both: the child\'s write copies, the parent\'s later write reuses.',
      '**Zero page and RSS.** Reading a huge untouched malloc block does not raise resident memory (VmRSS), because every page maps the same zero frame. The first write to each page then triggers a COW from the zero page.',
      '**Overcommit policy.** Set in `/proc/sys/vm/overcommit_memory`: 0 (heuristic, the default and the course machine\'s value) refuses only obviously impossible requests, 1 always says yes, 2 enforces a strict limit (swap + a ratio of RAM). Under policy 0 a malloc() can succeed and the process can still be killed later, when it touches the memory and none is left.',
      '**Shared instead.** With MAP_SHARED instead of MAP_PRIVATE there is no COW: the child\'s writes go to the page the parent reads, and a test run on the course machine printed "parent sees buf[0] = C". The read pass then showed 7 faults for 100 pages: fork did not copy the shared mapping\'s entries, and each fault mapped several neighbouring pages at once (fault-around). Shared anonymous memory is one way for related processes to communicate; pipes and sockets are others.',
    ],
    experiments: [
      'In the lab, fork before writing anything, then write heap page 0 in the child. Which frame is copied? (The zero page, after a read; or none at all if the page was never touched: the child simply gets a new zeroed frame.)',
      'In the program, make the child write only every second page. Predict the fault count.',
      'Let the parent also write all pages after waitpid() and count its faults with getrusage. Are there copies? (The child has exited, so each page has one mapping left: the kernel reuses it.)',
      'Change MAP_PRIVATE to MAP_SHARED and compare what the parent prints and the fault counts (see the internals).',
    ],
    debug: {
      brief: 'The child computes the answer and stores it in a global variable for the parent. The child prints 42, the parent prints 0.',
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

// The child does the work and stores the result in \`result\` for the parent.
int result = 0;

int main(void) {
    pid_t pid = fork();
    if (pid == 0) {
        result = 6 * 7;                  // child computes the answer
        printf("child: result = %d\\n", result);
        fflush(stdout);
        _exit(0);
    }
    waitpid(pid, NULL, 0);
    printf("parent: result = %d\\n", result);
    return 0;
}
`, realOnly: true,
      hint: 'After fork, is result one variable or two?',
      rootCause: 'After fork the child has its own copy of the address space. Both copies of `result` start out on the same physical page, but the child\'s write triggers copy-on-write: the child gets a private copy of the page and the parent\'s page is never touched. Processes do not share ordinary memory.',
      fix: 'Pass the result through a channel that is shared: the exit status for a small number (exit(42), then WEXITSTATUS), a pipe, or memory mapped with mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0) before the fork. Threads, unlike processes, share memory by default.',
    },
    quiz: [
      { q: 'Right after fork, the child reads 100 pages that the parent had written. How many page faults does the child take?', options: ['0', '1', '100', '200'], answer: 0, explain: 'The entries were copied (read-only) at fork, so reads find present mappings. Measured: 0.' },
      { q: 'The child then writes those 100 pages. How many faults?', options: ['0', '1', '100', '200'], answer: 2, explain: 'Each first write to a COW page faults once and copies that page. Measured: 100.' },
      { q: 'A program mallocs 1 GiB and never touches it. How much RAM does that use?', options: ['1 GiB', 'Almost none: only the bookkeeping, no frames until pages are touched', '512 MiB', 'It fails unless 1 GiB is free'], answer: 1, explain: 'Demand paging: the VMA exists, frames do not.' },
      { q: 'Why is fork() followed by exec() cheap despite "copying" the process?', options: ['exec runs first', 'Only page tables are copied; pages are shared COW and are discarded by exec before most are ever written', 'The kernel detects exec in advance', 'It is not cheap'], answer: 1, explain: 'Few or no pages are copied between fork and exec.' },
    ],
    practical: { task: 'If the child wrote only to every second page of the 100, how many copy-on-write faults would it report?', accept: ['50'], hint: 'One fault per page written.', explain: 'Pages 0, 2, 4 … 98: 50 pages, 50 COW faults.' },
  }),

  L({
    id: 'm8-vfs', title: 'File descriptors, filesystems and the VFS',
    summary: 'What a file descriptor really is: an index into a per-process table pointing at an open file description (offset, flags), which points at an inode on some filesystem. The VFS gives every filesystem the same interface.',
    prerequisites: ['m8-task-struct'],
    intro: [
      'When open() succeeds it returns a small integer, a **file descriptor** (fd). Every later read(), write() or close() names the file by that number. 0, 1 and 2 are already open at start-up: standard input, output and error. **open() always returns the lowest unused number**, so a program\'s first file is usually fd 3. When a process hits its fd limit, open() fails with **EMFILE**.',
      'Behind the number are three kernel objects. The fd is an index into the process\'s **fd table** (files_struct). Each slot points to an **open file description** (struct file), created by open(). It holds the **offset** (the **file position** where the next read or write happens), the open flags (read-only, append…) and a reference count. The description points to the **inode**, the kernel\'s object for the file itself: type, size, owner, permissions, link count, and where the data lives. A name in a directory is a **dentry**, which leads to the inode; each name is a **hard link**, and **unlink()** removes one.',
      'The levels matter. **dup()** (or **dup2()**, which picks the number) makes a second fd pointing to the SAME description, so both share one offset. Calling **open()** again on the same file makes a NEW description with its own offset, pointing to the same inode. fork() copies the fd table, so parent and child share descriptions and offsets. The program shows all three cases with real offsets and inode numbers.',
      'Linux supports dozens of filesystems: ext4 and xfs on disks, tmpfs in RAM, nfs over the network, and pseudo-filesystems like proc. Each mounted one is a **superblock** in the kernel. The **VFS** (Virtual File System) makes them all look the same. Each filesystem registers tables of functions (file_operations, inode_operations). The VFS does the common work (path lookup, permission checks, the fd tables, the page cache) and calls the filesystem\'s function for the specific part. That is why the same read() works on a disk file, a pipe, a terminal or /proc.',
    ],
    terms: [
      { term: 'File descriptor (fd)', meaning: 'A small non-negative integer naming an open file within one process.' },
      { term: 'fd table', meaning: 'Per-process array (in files_struct) mapping fd numbers to open file descriptions.' },
      { term: 'Open file description', meaning: 'Kernel object (struct file) created by open(): offset, flags, operations, reference count.' },
      { term: 'Offset (file position)', meaning: 'Where the next read or write starts. Advanced by read/write, set by lseek.' },
      { term: 'Inode', meaning: 'The kernel object for a file itself: type, size, owner, mode, link count, data location. Identified by an inode number within its filesystem.' },
      { term: 'Dentry', meaning: 'Directory entry: maps a name in a directory to an inode. Cached in the dcache to speed up path lookups.' },
      { term: 'Superblock', meaning: 'The kernel object for one mounted filesystem.' },
      { term: 'VFS', meaning: 'Virtual File System: the common layer that dispatches file operations to the right filesystem.' },
      { term: 'dup() / dup2()', meaning: 'Create another fd for the same open file description (dup2 chooses the number).' },
      { term: 'Hard link, link count', meaning: 'A name for an inode; one inode can have several. The link count is how many names it has.' },
      { term: 'unlink()', meaning: 'Remove a name. The inode is freed when it has no names left AND no open descriptions.' },
      { term: 'EMFILE', meaning: '"Too many open files": the process reached its fd limit (RLIMIT_NOFILE).' },
    ],
    lab: { id: 'm8-vfs', props: { mode: 'fd' }, caption: 'Run open, read, write, dup, lseek, close and fork and follow every fd through the three tables: fd table → open file description (offset, flags, refcount) → inode → filesystem. Reproduce the program: open rw, write 11, dup, open again, lseek the dup.' },
    program: { realOnly: true, note: 'Runs for real. The path names are resolved by the kernel through /proc/self/fd. fd 0 shows whatever the program\'s stdin is: a pipe or file in the sandbox, a terminal or socket elsewhere; those have no offset. The inode number depends on the filesystem (86810924 on the course machine\'s ext4, 7 on the sandbox\'s tmpfs).', code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>
#include <sys/stat.h>

// Show where fd points (the kernel resolves /proc/self/fd/N for us) and its current offset.
static void show(int fd) {
    char link[64], target[256];
    snprintf(link, sizeof link, "/proc/self/fd/%d", fd);
    ssize_t n = readlink(link, target, sizeof target - 1);
    target[n < 0 ? 0 : n] = '\\0';
    off_t off = lseek(fd, 0, SEEK_CUR);  // -1 for pipes, sockets and terminals: they have no offset
    if (off < 0) {
        printf("fd %d -> %-22s (no offset)\\n", fd, target);
    } else {
        printf("fd %d -> %-22s offset %ld\\n", fd, target, (long)off);
    }
}

int main(void) {
    const char *path = "/tmp/m8-vfs-demo.txt";
    int a = open(path, O_CREAT | O_TRUNC | O_RDWR, 0600);   // new open file description
    if (a < 0) {
        perror("open");
        return 1;
    }
    write(a, "hello, vfs\\n", 11);        // advances a's offset to 11

    int b = dup(a);                      // second fd, SAME open file description
    int c = open(path, O_RDONLY);        // another open(): a NEW description, offset 0
    show(0);
    show(a);
    show(b);
    show(c);

    lseek(b, 0, SEEK_SET);               // moving b's offset also moves a's
    printf("after lseek(b, 0): a's offset is %ld\\n", (long)lseek(a, 0, SEEK_CUR));

    struct stat sa, sc;
    fstat(a, &sa);
    fstat(c, &sc);
    printf("inode of a %lu, inode of c %lu, link count %lu, size %ld\\n",
           (unsigned long)sa.st_ino, (unsigned long)sc.st_ino,
           (unsigned long)sa.st_nlink, (long)sa.st_size);

    close(a);
    close(b);
    close(c);
    unlink(path);                        // remove the name; the inode is freed when unused
    return 0;
}
` },
    internals: [
      '**Observe.** Real output on the course machine: `fd 3 -> /tmp/m8-vfs-demo.txt offset 11`, `fd 4 -> /tmp/m8-vfs-demo.txt offset 11`, `fd 5 -> /tmp/m8-vfs-demo.txt offset 0`, then `after lseek(b, 0): a\'s offset is 0` and `inode of a 86810924, inode of c 86810924, link count 1, size 11`. fds 3 and 4 share a description; fd 5 has its own; all three reach one inode.',
      '**fd → struct file → f_op.** Simplified: task_struct → files (struct files_struct) → fdt (struct fdtable) → an array of struct file pointers. struct file holds f_pos (the offset), f_flags, f_mode, f_path (mount + dentry) and f_op, the table of function pointers (read_iter, write_iter, llseek, mmap, poll, unlocked_ioctl, open, release…) that the filesystem or driver provides. read() is essentially: find the struct file for the fd, check it was opened for reading, call file->f_op->read_iter(), advance f_pos.',
      '**Path lookup.** It walks one component at a time from the root or current directory, looking up each name in the dentry cache (asking the filesystem on a miss), crossing mount points, and checking search (x) permission on every directory. Permissions on the file itself are checked once, at open. The resulting access mode is stored in the description, which is why a file opened read-only cannot be written through that fd even if its mode changes later.',
      '**Names vs files.** unlink() removes a name, not the file. The program unlinks after closing; had it unlinked first, it could keep reading and writing through its fds, and the inode would be freed only at the last close. This is how programs create invisible temporary files. Flags worth knowing: O_APPEND (every write goes to the current end, atomically), O_CLOEXEC (close this fd automatically at exec), O_TRUNC, O_CREAT, O_EXCL.',
      '**Limits.** Each process has a limit on open fds (RLIMIT_NOFILE). On the course machine the shell\'s limit is 1048576; the sandbox runs with 256 (docker --ulimit nofile=256:256). The kernel also limits open files system-wide. Leaked descriptors (opened, never closed) eventually make open, socket and accept fail with EMFILE.',
    ],
    experiments: [
      'In the lab, after fork, write 5 bytes through fd 3 in the child and read the parent\'s offset: shared descriptions share offsets.',
      'In the program, close(a) right after dup and keep using b. The description survives because b still refers to it.',
      'Open the file with O_APPEND for c, lseek it to 0 and write. Where do the bytes land?',
      'Print the contents of /proc/self/fdinfo/3: it shows pos (the offset) and flags (in octal) of the description.',
    ],
    debug: {
      brief: 'A server reads /proc/self/stat once per request. After 29 requests it fails with "Too many open files". The limit is set low on purpose so the problem appears quickly.',
      code: `#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/resource.h>

// Read our own CPU statistics once per "request".
static int handle_request(int n) {
    char buf[512];
    int fd = open("/proc/self/stat", O_RDONLY);
    if (fd < 0) {
        printf("request %d: open failed: %s\\n", n, strerror(errno));
        return -1;
    }
    ssize_t got = read(fd, buf, sizeof buf);
    return got > 0 ? 0 : -1;
}

int main(void) {
    // A small limit so the problem shows up after a few requests, not after 1024.
    struct rlimit rl = {32, 32};
    setrlimit(RLIMIT_NOFILE, &rl);

    for (int n = 0; n < 100; n++) {
        if (handle_request(n) != 0) {
            printf("server gave up after %d requests\\n", n);
            return 0;
        }
    }
    printf("handled 100 requests\\n");
    return 0;
}
`, realOnly: true,
      hint: 'Every open() takes a slot in the fd table. Which call gives it back?',
      rootCause: 'handle_request() opens a file and never closes it: a descriptor leak. With RLIMIT_NOFILE at 32 and fds 0–2 already in use, fds 3 … 31 fill up after 29 requests, and the 30th open() fails with EMFILE ("Too many open files"). With the default limits the same server would fail after about a thousand requests, or a million, but it would fail.',
      fix: 'close(fd) on every path after the last use, including error paths (for example with a single cleanup label, as in lesson m3-goto). Tools: ls -l /proc/<pid>/fd shows what a running process has open; valgrind --track-fds=yes reports leaks.',
    },
    quiz: [
      { q: 'A program has fds 0, 1, 2 and 3 open, closes fd 1, then calls open(). Which fd does it get?', options: ['4', '1', '3', '0'], answer: 1, explain: 'open() returns the lowest unused number: 1.' },
      { q: 'fd 4 = dup(3). The program reads 10 bytes from fd 3. Where will a read from fd 4 start?', options: ['At offset 0', 'At offset 10: they share one open file description', 'At a random offset', 'It fails: only one fd may read'], answer: 1, explain: 'The offset lives in the description, which dup shares.' },
      { q: 'The same file is opened twice with open(). How many inodes and how many open file descriptions are involved?', options: ['1 inode, 1 description', '1 inode, 2 descriptions', '2 inodes, 2 descriptions', '2 inodes, 1 description'], answer: 1, explain: 'The program showed the same inode number for a and c, with different offsets.' },
      { q: 'A process unlinks a file while it still has it open. Can it keep reading it?', options: ['No, read fails immediately', 'Yes: the inode lives until the last description is closed', 'Only if it is root', 'Only on ext4'], answer: 1, explain: 'unlink removes the name; the inode is freed when it has no names and no users.' },
    ],
    practical: { task: 'In the program, after a = 3, b = dup(a) and c = open(...), which fd number would the next open() return if nothing is closed?', accept: ['6'], hint: 'fds 0–5 are in use.', explain: 'a = 3, b = 4, c = 5, so the lowest free slot is 6.' },
    revisitedIn: ['m8-devfiles', 'm8-perms'],
  }),

  L({
    id: 'm8-devfiles', title: 'Device files, /proc, /sys and /dev',
    summary: '"Everything is a file": device files that connect open() to a driver by major and minor number, procfs that generates text from kernel data, and sysfs that exposes one kernel setting per file.',
    prerequisites: ['m8-vfs'],
    intro: [
      'Unix gives programs one interface for almost everything: open, read, write, close. Devices join in through **device files** in `/dev` (a device file is also called a **device node**). It stores no data. Its inode records a type, **character** (a byte stream: terminals, /dev/null, serial ports) or **block** (a disk, accessed in blocks through the page cache), and two numbers, **major** and **minor**. **The major number picks the driver; the minor number tells that driver which device.** On open() the kernel finds the **driver** by the major number, and from then on read() and write() call that driver\'s functions. Commands that do not fit read and write go through **ioctl()**.',
      '`ls -l /dev/null` on the course machine shows `crw-rw-rw- 1 root root 1, 3`: c for character device, major 1 (the "mem" driver), minor 3. `/dev/vda`, its virtual disk, is `brw-rw---- 1 root disk 253, 0`: a block device, handled by the virtio_blk driver. Since Linux 2.6 /dev fills itself: the kernel\'s **devtmpfs** makes a node for each device it registers, and **udev** adjusts names, permissions and symlinks.',
      '**/proc** (**procfs**) is a **pseudo-filesystem**: nothing in it is stored anywhere. Reading a file there runs a kernel function that prints current values into your buffer. It has a directory per process (`/proc/<pid>/status`, `maps`, `fd/`, and `/proc/self` for the reader itself) and system-wide files (`/proc/meminfo`, `/proc/cpuinfo`, `/proc/interrupts`). `/proc/sys/` holds tunable kernel settings, each one a **sysctl**, such as `/proc/sys/kernel/pid_max`.',
      '**/sys** (**sysfs**) is the newer, more structured interface. It mirrors the kernel\'s **device model**: every device, driver, bus and class is a directory, and each file holds **one value** of one attribute, for example `/sys/block/vda/size` or `/sys/kernel/mm/transparent_hugepage/enabled`. Writing such a file (as root) changes the setting. Both /proc and /sys are just filesystems plugged into the VFS of the previous lesson.',
    ],
    terms: [
      { term: 'Device file (device node)', meaning: 'A special file whose inode holds a device type and major/minor numbers instead of data.' },
      { term: 'Character device', meaning: 'A device accessed as a stream of bytes, without the page cache (c in ls -l).' },
      { term: 'Block device', meaning: 'A device accessed in fixed-size blocks through the page cache, usually storage (b in ls -l).' },
      { term: 'Major / minor number', meaning: 'Major selects the driver; minor selects which device that driver handles.' },
      { term: 'Driver', meaning: 'Kernel code that operates one kind of hardware (or virtual device) and implements its file operations.' },
      { term: 'devtmpfs, udev', meaning: 'Kernel-maintained /dev filesystem, and the user-space daemon that manages names and permissions in it.' },
      { term: 'Pseudo-filesystem', meaning: 'A filesystem whose files the kernel generates on access (proc, sysfs, debugfs, cgroup2).' },
      { term: 'procfs (/proc)', meaning: 'Process and kernel information as text files, plus sysctls under /proc/sys.' },
      { term: 'sysfs (/sys)', meaning: 'The kernel\'s device model as directories, one attribute value per file.' },
      { term: 'sysctl', meaning: 'A tunable kernel parameter, readable and (as root) writable under /proc/sys.' },
      { term: 'ioctl()', meaning: 'A system call for device-specific commands that do not fit read/write, such as getting a terminal\'s size.' },
    ],
    lab: { id: 'm8-vfs', props: { mode: 'devices' }, caption: 'Open /dev/null, /dev/zero, /proc/self/status and a sysfs file, then read and write them. The tables look the same as for a disk file; what changes is which filesystem or driver answers, and what read() returns.' },
    program: { realOnly: true, note: 'Runs for real. The device numbers are the same everywhere (they are fixed by the kernel). /proc/meminfo shows the HOST\'s memory even inside the sandbox, whose cgroup limit is 256 MiB: /proc is not fully isolated in containers. The maps lines and addresses differ per run.', code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/sysmacros.h>

static void first_lines(const char *path, int max) {
    char line[256];
    FILE *f = fopen(path, "r");
    if (f == NULL) {
        printf("  (%s cannot be read here)\\n", path);
        return;
    }
    for (int i = 0; i < max && fgets(line, sizeof line, f) != NULL; i++) {
        printf("  %s", line);
    }
    fclose(f);
}

int main(void) {
    // /dev: device files. The file is only a name plus a (major, minor) number pair;
    // the kernel routes read() and write() on it to a driver.
    const char *devs[] = {"/dev/null", "/dev/zero", "/dev/urandom"};
    for (int i = 0; i < 3; i++) {
        struct stat st;
        if (stat(devs[i], &st) == 0) {
            printf("%-13s %s device, major %u, minor %u\\n", devs[i],
                   S_ISCHR(st.st_mode) ? "character" : "other",
                   major(st.st_rdev), minor(st.st_rdev));
        }
    }
    unsigned char z[4] = {9, 9, 9, 9};
    int fd = open("/dev/zero", O_RDONLY);
    ssize_t got = read(fd, z, sizeof z);         // the driver fills the buffer with zeros
    close(fd);
    printf("read %zd bytes from /dev/zero: %d %d %d %d\\n", got, z[0], z[1], z[2], z[3]);
    fd = open("/dev/null", O_WRONLY);
    printf("write to /dev/null returned %zd (data discarded)\\n", write(fd, "bye", 3));
    close(fd);

    // /proc: files generated by the kernel when you read them
    printf("/proc/self/maps (first 3 lines):\\n");
    first_lines("/proc/self/maps", 3);
    printf("/proc/meminfo:\\n");
    first_lines("/proc/meminfo", 1);

    // /sys: one file per kernel object attribute, one value per file
    printf("/sys/kernel/mm/transparent_hugepage/enabled:\\n");
    first_lines("/sys/kernel/mm/transparent_hugepage/enabled", 1);
    return 0;
}
` },
    internals: [
      '**Observe.** Real output (sandbox and course machine agree): `/dev/null character device, major 1, minor 3`, `/dev/zero … major 1, minor 5`, `/dev/urandom … major 1, minor 9`, `read 4 bytes from /dev/zero: 0 0 0 0`, `write to /dev/null returned 3 (data discarded)`. Then `MemTotal: 102995892 kB` (about 98 GiB, the host\'s RAM) and `always [madvise] never` from sysfs: the brackets mark the current choice.',
      '**Open → driver.** How open() reaches a driver: the inode of a character device has i_rdev = (major, minor). The VFS calls chrdev_open(), which looks up the cdev registered for that number range and replaces the file\'s operations with the driver\'s. The skeleton of a tiny character driver (kernel code, not runnable here):\n```\nstatic ssize_t hello_read(struct file *f, char __user *buf, size_t len, loff_t *off)\n{\n    return simple_read_from_buffer(buf, len, off, \"hello\\n\", 6);\n}\nstatic const struct file_operations hello_fops = { .owner = THIS_MODULE, .read = hello_read };\nstatic struct miscdevice hello_dev = {\n    .minor = MISC_DYNAMIC_MINOR, .name = \"hello\", .fops = &hello_fops,\n};\nmodule_misc_device(hello_dev);\n```\nLoading it creates /dev/hello, and cat /dev/hello prints hello.',
      '**procfs on read.** procfs files are generated on every read, usually with the seq_file helpers that print into a buffer page by page. Their size is not known in advance, so stat() reports 0 for most of them. Read them in a loop until read() returns 0, never by asking for st_size bytes (see the debug exercise). /proc/self is a symlink the kernel resolves to the reader\'s own PID directory.',
      '**sysfs attributes.** sysfs is built from kobjects, the kernel\'s reference-counted objects for devices, drivers and buses. Each attribute file has a show() function (for reading) and optionally a store() function (for writing). "One value per file" makes sysfs easy to use from scripts: `cat /sys/class/net/eth0/mtu`. Containers usually get /sys mounted read-only, as in the sandbox.',
      '**Block layer and ioctl.** Block devices go through the block layer: requests are queued, merged and scheduled before the driver sees them, and regular reads and writes go through the page cache. ioctl() carries the commands that do not fit read/write: the terminal size (TIOCGWINSZ), a disk\'s size (BLKGETSIZE64), a network interface\'s settings.',
    ],
    experiments: [
      'In the lab, open /dev/zero and read 50 bytes, then open /dev/null and read. Compare what each driver returns.',
      'In the program, read 16 bytes from /dev/urandom and print them in hex. Run twice.',
      'Count the lines of /proc/self/maps by reading it to the end. Each line is one VMA of the program.',
      'Read /proc/sys/kernel/pid_max and /proc/sys/vm/overcommit_memory (sysctls from earlier lessons).',
    ],
    debug: {
      brief: 'A helper reads a whole file by asking stat() for its size and then reading that many bytes. For /proc/self/status it reads nothing.',
      code: `#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>
#include <sys/stat.h>

// Read a whole file: ask stat() how big it is, then read that many bytes.
int main(void) {
    const char *path = "/proc/self/status";
    struct stat st;
    stat(path, &st);
    printf("stat says %s is %ld bytes\\n", path, (long)st.st_size);

    char buf[4096];
    size_t want = (size_t)st.st_size < sizeof buf ? (size_t)st.st_size : sizeof buf;
    int fd = open(path, O_RDONLY);
    ssize_t got = read(fd, buf, want);
    close(fd);
    printf("read %zd bytes\\n", got);
    return 0;
}
`, realOnly: true,
      hint: 'Print st.st_size. Where would the size of a file that does not exist until you read it come from?',
      rootCause: 'procfs generates the text when it is read, so it cannot know the size beforehand and reports st_size = 0. The helper asks read() for 0 bytes and gets 0. The program prints "stat says /proc/self/status is 0 bytes" and "read 0 bytes". The same assumption breaks for pipes, sockets, terminals and sysfs files (which report 4096).',
      fix: 'Read in a loop into a buffer (growing it if needed) until read() returns 0 (end of file) or -1 (error). For text, fgets/getline in a loop is fine. Use st_size only as a hint for regular files.',
    },
    quiz: [
      { q: 'ls -l prints crw-rw-rw- 1 root root 1, 3 /dev/null. What do the first letter and "1, 3" mean?', options: ['c = compressed; 1 KiB used of 3', 'c = character device; major 1 selects the driver, minor 3 the device', 'c = created by root; 1 link, 3 users', 'c = cache; 1 page, 3 hits'], answer: 1, explain: 'Device files show major, minor where a regular file shows its size.' },
      { q: 'Where does the text of /proc/self/status come from?', options: ['A file on disk updated every second', 'A kernel function that formats the reader\'s task data at the moment of the read', 'A daemon process', 'The C library'], answer: 1, explain: 'procfs files are generated on demand; nothing is stored.' },
      { q: 'What does stat() report as the size of most /proc files?', options: ['The real length', '0', '4096', '-1'], answer: 1, explain: 'The size is unknown until the text is generated.' },
      { q: 'A program inside a container with a 256 MiB memory limit reads MemTotal from /proc/meminfo. What does it see?', options: ['256 MiB', 'The host\'s total RAM', '0', 'An error'], answer: 1, explain: 'The real sandbox run printed 102995892 kB. The container\'s limit is in /sys/fs/cgroup/memory.max (lesson m8-namespaces).' },
    ],
    practical: { task: 'What minor number does /dev/zero have on Linux?', accept: ['5'], hint: 'See the program output.', explain: '/dev/zero is character device 1, 5 (the mem driver).' },
  }),

  L({
    id: 'm8-perms', title: 'Permissions and capabilities',
    summary: 'Who may do what: user and group IDs, the rwx mode bits and how the kernel checks them, octal modes, setuid, and Linux capabilities that split root\'s power into separate privileges.',
    prerequisites: ['m8-vfs', 'm1-octal-hex'],
    intro: [
      'Every process runs as a user and a group, identified by numbers: the **UID** and **GID** (names like "root" are looked up in /etc/passwd only for display). UID 0 is **root**, traditionally allowed everything. Every file has an owner UID, a group GID and a **mode**: 9 **mode bits**, read, write and execute (**rwx**), for three classes: the **owner**, the **group**, and everyone else (**other**).',
      'An **octal mode** writes them as one digit per class, because 3 bits make one octal digit: r = 4, w = 2, x = 1. 0644 is rw-r--r-- (owner reads and writes, others read), 0600 is rw------- (private), 0755 is rwxr-xr-x (a typical program). A fourth leading digit holds the special bits: setuid (4), setgid (2) and the **sticky bit** (1). New files lose the bits in the process\'s **umask**. A **setuid** program runs with its file owner\'s UID as its **effective UID**, the one used in checks.',
      'The kernel checks permissions at open (and at exec, and for each directory on a path). **The rule picks ONE class**: if your UID is the file\'s owner, only the owner bits count; otherwise, if you are in the file\'s group, only the group bits; otherwise the other bits. So mode 0044 locks out the file\'s own owner while everyone else may read. A refused check makes the call fail with **EACCES**, "Permission denied". An operation that needs a privilege you lack fails with **EPERM** instead.',
      'Root is not magic: the kernel checks **capabilities**. Linux splits root\'s power into about 40 separate privileges: **CAP_DAC_OVERRIDE** bypasses file permission checks, CAP_NET_ADMIN configures the network, CAP_NET_BIND_SERVICE binds ports below 1024, CAP_SYS_NICE raises priorities, CAP_SYS_ADMIN covers many administrative operations. A root process normally has all of them. A container can run as root with most removed, and a normal program can get just the one it needs. An **LSM** (AppArmor, SELinux) can deny even what the bits allow. The program creates a private file, removes its own write permission, tries /etc/shadow (the password hashes), and prints its capability sets from /proc/self/status: all zero for a normal user.',
    ],
    terms: [
      { term: 'UID / GID', meaning: 'Numeric user and group identity of a process or a file owner. 0 = root.' },
      { term: 'Owner / group / other', meaning: 'The three classes a file\'s permission bits are given for.' },
      { term: 'Mode bits (rwx)', meaning: 'Read, write, execute for each class. On a directory: list, create/delete entries, enter/search.' },
      { term: 'Octal mode', meaning: 'Permissions as octal digits, one per class: 0640 = rw-r-----. A leading 0 marks octal in C.' },
      { term: 'umask', meaning: 'Bits removed from the mode of newly created files: open(…, 0666) with umask 022 gives 0644.' },
      { term: 'Effective UID, setuid', meaning: 'The UID used for permission checks. A setuid program runs with its file owner\'s UID as effective UID (for example passwd).' },
      { term: 'Sticky bit', meaning: 'On a directory such as /tmp (mode 1777): only a file\'s owner may delete or rename it.' },
      { term: 'Capability', meaning: 'One separately grantable piece of root\'s privileges, such as CAP_DAC_OVERRIDE.' },
      { term: 'Capability sets', meaning: 'Per process: permitted, effective, inheritable, bounding and ambient (CapPrm, CapEff, CapInh, CapBnd, CapAmb in /proc/<pid>/status).' },
      { term: 'EACCES vs EPERM', meaning: 'EACCES: permission bits deny access. EPERM: the operation needs a privilege (capability) you lack.' },
      { term: 'LSM', meaning: 'Linux Security Module (AppArmor, SELinux…): extra checks that can deny even when the mode bits allow.' },
    ],
    lab: { id: 'm8-vfs', props: { mode: 'perms' }, caption: 'Set the caller\'s UID, GID and capability, the file\'s owner, group and mode bits (click a bit to flip it), and the access wanted. Step through the kernel\'s check: pick one class, test one bit, then consider capabilities. The presets reproduce /etc/shadow and the debug bug.' },
    program: { realOnly: true, note: 'Runs for real as an ordinary user (uid 1002 on the course machine, 10001 in the sandbox). The capability bounding set differs: 000001ffffffffff on the course machine (capabilities 0–40 may still be granted) and 0 in the sandbox (Docker started it with --cap-drop ALL).', code: `#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/stat.h>

static void try_open(const char *path, int flags, const char *how) {
    int fd = open(path, flags);
    if (fd < 0) {
        printf("open %-22s for %-5s -> %s\\n", path, how, strerror(errno));
    } else {
        printf("open %-22s for %-5s -> ok (fd %d)\\n", path, how, fd);
        close(fd);
    }
}

static void show_mode(const char *path) {
    struct stat st;
    if (stat(path, &st) == 0) {
        printf("%s: owner uid %u, mode %04o\\n", path, st.st_uid, st.st_mode & 07777);
    }
}

// Print the capability sets of this process (hex bit masks, one bit per capability).
static void show_caps(void) {
    char line[128];
    FILE *f = fopen("/proc/self/status", "r");
    if (f == NULL) return;
    while (fgets(line, sizeof line, f) != NULL) {
        if (strncmp(line, "Cap", 3) == 0) fputs(line, stdout);
    }
    fclose(f);
}

int main(void) {
    printf("I am uid %u, euid %u, gid %u\\n", getuid(), geteuid(), getgid());
    show_caps();

    const char *path = "/tmp/m8-secret.txt";
    int fd = open(path, O_CREAT | O_TRUNC | O_WRONLY, 0600);   // rw- for the owner only
    write(fd, "top secret\\n", 11);
    close(fd);
    show_mode(path);
    try_open(path, O_RDONLY, "read");

    chmod(path, 0400);                   // r-- : the owner may only read
    show_mode(path);
    try_open(path, O_WRONLY, "write");   // refused: no w bit for the owner

    show_mode("/etc/shadow");
    try_open("/etc/shadow", O_RDONLY, "read");   // owned by root, no bits for others
    unlink(path);
    return 0;
}
` },
    internals: [
      '**Observe.** Real output on the course machine: `CapEff: 0000000000000000` (no capabilities in effect), `/tmp/m8-secret.txt: owner uid 1002, mode 0600`, `open … for read -> ok`, then after chmod 0400 `open … for write -> Permission denied`, and `/etc/shadow: owner uid 0, mode 0640` → `Permission denied`. /etc/shadow belongs to group shadow, so only root (via CAP_DAC_OVERRIDE) and members of that group can read it.',
      '**Check the bits.** The kernel function is generic_permission(). If the caller\'s filesystem UID equals the inode\'s owner, use the owner bits; else if the caller is in the inode\'s group, the group bits; else the other bits (POSIX ACLs, if set, extend this with named users and groups). If those bits deny the access, capable(CAP_DAC_OVERRIDE) is consulted: it grants read and write, and execute only if at least one x bit is set (root cannot run a file nobody may execute). CAP_DAC_READ_SEARCH grants only reading and directory search.',
      '**Check capabilities.** Each capability is one bit. CapBnd 000001ffffffffff has bits 0–40 set, so this kernel knows 41 capabilities (the highest, CAP_CHECKPOINT_RESTORE, is number 40). The sets: **permitted** (what the process may use), **effective** (what is used in checks now), **inheritable** and **ambient** (what passes through exec), **bounding** (an upper limit that can only shrink). Files can carry capabilities too (setcap), which a program gains when executed, unless the process has the no_new_privs flag, which the sandbox sets (--security-opt no-new-privileges).',
      '**Directories.** Their bits mean something different: r lists the names, w creates, deletes and renames entries (deleting a file needs write permission on the DIRECTORY, not on the file), x lets you use names inside it (search). The sticky bit on /tmp stops users from deleting each other\'s files there.',
      '**More layers.** Mode bits are only one layer. Linux Security Modules add mandatory rules: Ubuntu uses AppArmor profiles, Fedora and RHEL use SELinux. seccomp filters restrict which system calls a process may make at all; Docker applies a default seccomp profile to containers. And namespaces (next lesson) can make "root" inside a container an unprivileged user outside it.',
    ],
    experiments: [
      'In the lab, press the /etc/shadow preset, then give the caller gid 42 (the file\'s group). Then try CAP_DAC_OVERRIDE instead.',
      'In the lab, set mode 0044 with the caller as owner and try to read. The owner class wins even though "other" could read.',
      'In the program, chmod the file to 0200 (write only) and try to read it as the owner.',
      'Call umask(077) at the start of main and create the file with mode 0666. What mode does show_mode print?',
    ],
    debug: {
      brief: 'The program wants the report to be rw-r--r--. Afterwards even its owner cannot read it, and the mode is something nobody asked for.',
      code: `#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/stat.h>

// Make a report readable by everyone and writable by its owner: rw-r--r--.
int main(void) {
    const char *path = "/tmp/m8-report.txt";
    int fd = open(path, O_CREAT | O_TRUNC | O_WRONLY, 0600);
    write(fd, "report\\n", 7);
    close(fd);

    chmod(path, 644);

    struct stat st;
    stat(path, &st);
    printf("mode is now %04o\\n", st.st_mode & 07777);
    fd = open(path, O_RDONLY);
    if (fd < 0) {
        printf("owner cannot read it: %s\\n", strerror(errno));
    } else {
        printf("owner can read it\\n");
        close(fd);
    }
    unlink(path);
    return 0;
}
`, realOnly: true,
      hint: 'In C, how is 644 different from 0644?',
      rootCause: 'chmod(path, 644) passes the DECIMAL number 644, which is 01204 in octal: the sticky bit (01000), w for the owner (0200) and r for others (004). The owner class has only -w-, so the owner\'s read is denied ("owner cannot read it: Permission denied"), even though "other" may read. The program prints "mode is now 1204".',
      fix: 'Write octal constants with a leading zero: chmod(path, 0644). Or use the symbolic names from <sys/stat.h>: S_IRUSR | S_IWUSR | S_IRGRP | S_IROTH.',
    },
    quiz: [
      { q: '/etc/shadow is owned by root, group shadow, mode 0640. A normal user (not in group shadow, no capabilities) opens it for reading. Result?', options: ['Allowed', 'EACCES: the "other" class has no bits', 'EPERM', 'ENOENT'], answer: 1, explain: 'Class other, bits ---. The real program printed "Permission denied".' },
      { q: 'You own a file with mode 0044. Can you read it?', options: ['Yes, other has r', 'No: as the owner, only the owner bits (---) are checked', 'Yes, owners can always read', 'Only through a symlink'], answer: 1, explain: 'One class is chosen; there is no fallback to group or other.' },
      { q: 'Which capability lets a process read a file whose mode is 0000?', options: ['CAP_NET_ADMIN', 'CAP_DAC_OVERRIDE (or CAP_DAC_READ_SEARCH for reading)', 'CAP_SYS_NICE', 'None: 0000 is unreadable for everyone'], answer: 1, explain: 'DAC = discretionary access control, the mode bits. Root reads such files because it holds these capabilities.' },
      { q: 'What is chmod 0750 in rwx form?', options: ['rwxr-x---', 'rwxrw----', 'rw-r-x---', 'rwxr-xr-x'], answer: 0, explain: '7 = rwx, 5 = r-x, 0 = ---.' },
    ],
    practical: { task: 'Write the octal mode (as you would pass to chmod in C) for rw-r----- .', accept: ['0640', '640'], hint: 'rw- = 4 + 2, r-- = 4, --- = 0.', explain: '0640: owner read/write, group read, others nothing.' },
    revisitedIn: ['m8-namespaces'],
  }),

  L({
    id: 'm8-namespaces', title: 'Namespaces, cgroups and containers',
    summary: 'A container is ordinary processes on the shared kernel, given their own view of the system by namespaces and resource limits by cgroups. Observed from inside the sandbox, which is itself a container.',
    prerequisites: ['m8-perms', 'm8-linux-boot'],
    intro: [
      'A **container** is not a small virtual machine. There is no second kernel: its processes are ordinary processes of the host kernel. Two kernel features set them apart. **Namespaces change what a process can see; cgroups limit how much it can use.** Add a separate root filesystem (the **container image**), dropped capabilities and a system-call filter, and you have what Docker, Podman or Kubernetes call a container.',
      'Each **namespace** type isolates one global resource. A **PID namespace** restarts process numbers at 1. A **mount namespace** has its own list of mounted filesystems, so the container gets its own root. A **network namespace** has its own interfaces, addresses, routes and firewall. A **UTS namespace** has its own hostname. An **IPC** namespace has its own System V IPC and POSIX message queues. A **user namespace** has its own UID mapping, so root inside can be an unprivileged user outside. **cgroup** and **time** namespaces complete the list. Every process belongs to one namespace of each type, visible as links in `/proc/<pid>/ns/`. The system calls **clone / unshare / setns** create, enter and join them.',
      'A **cgroup** (**control group**; version 2 on current systems) is a node in a tree of process groups mounted at `/sys/fs/cgroup`. Each **controller** handles one resource, and each group has files that set limits: `memory.max` (bytes of memory), `pids.max` (number of processes), `cpu.max` (CPU time per period). The kernel enforces them. A group over its memory limit is reclaimed and, if that fails, a process in it is OOM-killed. A fork beyond pids.max fails.',
      'The sandbox that runs this course\'s real programs is exactly such a container, started with Docker. The program looks around from inside: its namespace IDs differ from the host\'s (except one), its hostname is a container ID, it is PID 17 and PID 1 is a shell, and its cgroup files show the promised limits: 256 MiB of memory, 64 processes, one CPU. Run directly on the course machine, the same program shows the host\'s namespaces and systemd as PID 1.',
    ],
    terms: [
      { term: 'Container', meaning: 'A group of processes isolated with namespaces, limited with cgroups and given their own root filesystem; they share the host kernel.' },
      { term: 'Namespace', meaning: 'A kernel feature that gives a set of processes their own instance of a global resource (PIDs, mounts, network, hostname…).' },
      { term: 'PID namespace', meaning: 'Its own process numbering; the first process in it is PID 1 there.' },
      { term: 'Mount namespace', meaning: 'Its own list of mounts; with pivot_root it gives the container its own /.' },
      { term: 'Network namespace', meaning: 'Its own network interfaces, IP addresses, routing tables and firewall rules.' },
      { term: 'UTS namespace', meaning: 'Its own hostname and domain name (named after the uname structure).' },
      { term: 'User namespace', meaning: 'Its own UID/GID mapping and capabilities: root inside can be mapped to an unprivileged UID outside.' },
      { term: 'cgroup (control group)', meaning: 'A group of processes with resource limits and accounting, managed through files in /sys/fs/cgroup.' },
      { term: 'Controller', meaning: 'One kind of cgroup resource: memory, pids, cpu, io, cpuset.' },
      { term: 'Container image', meaning: 'The files of the container\'s root filesystem, usually stacked layers mounted with overlayfs.' },
      { term: 'clone / unshare / setns', meaning: 'System calls that create a process in new namespaces, move the caller into new ones, or join existing ones.' },
    ],
    program: { realOnly: true, note: 'Runs for real and only reads files, so it needs no privileges. Run in the sandbox it shows a container\'s view; run on a normal Linux machine it shows the host\'s. The numbers below in the lesson are real captures of both.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>

static void first_line(const char *label, const char *path) {
    char buf[256];
    FILE *f = fopen(path, "r");
    if (f == NULL || fgets(buf, sizeof buf, f) == NULL) {
        printf("%-12s (%s not available here)\\n", label, path);
        if (f != NULL) fclose(f);
        return;
    }
    buf[strcspn(buf, "\\n")] = '\\0';
    printf("%-12s %s\\n", label, buf);
    fclose(f);
}

int main(void) {
    // Each link names the namespace this process is in: type:[inode number].
    // Two processes in the same namespace see the same number.
    const char *ns[] = {"cgroup", "ipc", "mnt", "net", "pid", "user", "uts"};
    for (int i = 0; i < 7; i++) {
        char path[64], target[64];
        snprintf(path, sizeof path, "/proc/self/ns/%s", ns[i]);
        ssize_t n = readlink(path, target, sizeof target - 1);
        target[n < 0 ? 0 : n] = '\\0';
        printf("%-12s %s\\n", ns[i], n < 0 ? "(hidden)" : target);
    }

    char host[64];
    gethostname(host, sizeof host);      // comes from the UTS namespace
    printf("%-12s %s\\n", "hostname", host);
    printf("%-12s %d\\n", "my pid", (int)getpid());   // numbered inside our PID namespace
    first_line("pid 1 is", "/proc/1/comm");

    // cgroups: which control group we are in, and its limits (cgroup v2 files)
    first_line("cgroup", "/proc/self/cgroup");
    first_line("memory.max", "/sys/fs/cgroup/memory.max");
    first_line("pids.max", "/sys/fs/cgroup/pids.max");
    first_line("cpu.max", "/sys/fs/cgroup/cpu.max");
    return 0;
}
` },
    internals: [
      '**Compare host and sandbox.** Course machine (host): `mnt:[4026531832]`, `pid:[4026531836]`, `net:[4026531833]`, `uts:[4026531838]`, `user:[4026531837]`, hostname sonic-supermicro, pid 1 is systemd, cgroup `0::/user.slice/user-1002.slice/session-46864.scope`. Sandbox: `mnt:[4026534070]`, `pid:[4026534073]`, `net:[4026534075]`, `uts:[4026534071]`, but `user:[4026531837]`, the SAME user namespace as the host. Docker does not use user namespaces by default, so UID 10001 in the sandbox is UID 10001 on the host. Hostname `821fd9bb4617` (the container ID), my pid 17, pid 1 is sh, cgroup `0::/`.',
      '**Read the limits.** The sandbox\'s cgroup files: `memory.max 268435456` (256 MiB), `pids.max 64`, `cpu.max 100000 100000` (100000 µs of CPU time per 100000 µs period: one CPU). They match its docker run options --memory 256m, --pids-limit 64 and --cpus 1. The cgroup namespace makes the container\'s own group appear as the root `/`, so the program finds its limits directly in /sys/fs/cgroup. On the host those files do not exist at the top level (the root cgroup has no limits), so the program prints "not available".',
      '**Create a namespace.** Namespaces are created with flags to clone() (CLONE_NEWPID, CLONE_NEWNS, CLONE_NEWNET, CLONE_NEWUTS, CLONE_NEWIPC, CLONE_NEWUSER, CLONE_NEWCGROUP) or unshare(), and joined with setns() on a /proc/<pid>/ns file. For example (not runnable here):\n```\nunshare(CLONE_NEWUTS);     /* a new UTS namespace for the caller */\nsethostname("box", 3);     /* changes the hostname only inside it */\n```\n It needs CAP_SYS_ADMIN (in its user namespace), so it is shown here as a listing: in the sandbox it fails, because the process has no capabilities and Docker\'s default seccomp profile blocks unshare.',
      '**Limits of isolation.** Namespaces do not isolate the kernel itself (same version and same bugs: uname printed 7.0.0-43-generic in both places), most sysctls, the system clock (unless a time namespace is used), or parts of /proc. The sandbox\'s /proc/meminfo reports the host\'s 102995892 kB of RAM although the container may use 256 MiB. Programs that size their caches from /proc/meminfo inside containers must read memory.max instead.',
      '**Start a container.** A runtime such as runc, in order: create the namespaces, put the new process in a cgroup with the configured limits, mount the image layers with overlayfs and pivot_root into them, mount /proc, /sys (often read-only) and /dev, drop capabilities, set no_new_privs and a seccomp filter, switch to the configured user, and finally execve the container\'s first program, which becomes PID 1 in its PID namespace. If that PID 1 exits, the kernel kills every other process in the namespace: the container stops.',
    ],
    experiments: [
      'Read /proc/self/uid_map. In the sandbox it shows the identity mapping "0 0 4294967295": no user namespace remapping.',
      'Read /sys/fs/cgroup/memory.current before and after touching a 10 MiB buffer.',
      'In the sandbox, fork children in a loop (each child just sleeps for a second) until fork() fails, and print errno. Expect EAGAIN after about 60 forks: pids.max counts every process in the container, including the shell and strace.',
      'Compare /proc/self/ns/pid with /proc/self/ns/pid_for_children (add it to the list). They differ only after a process has called unshare(CLONE_NEWPID).',
    ],
    debug: {
      brief: 'A service checks its container\'s memory limit before starting and refuses to run: "memory limit 0 bytes". The container has no limit at all.',
      code: `#include <stdio.h>
#include <stdlib.h>

// A service checks its container's memory limit before starting.
// The text is what /sys/fs/cgroup/memory.max contains when no limit is set.
int main(void) {
    const char *memory_max = "max\\n";
    long limit = atol(memory_max);
    if (limit < 64L * 1024 * 1024) {
        printf("memory limit %ld bytes is below 64 MiB: refusing to start\\n", limit);
        return 0;
    }
    printf("memory limit %ld bytes: starting\\n", limit);
    return 0;
}
`, realOnly: true,
      hint: 'What does memory.max contain when there is no limit, and what does atol do with text that is not a number?',
      rootCause: 'When no limit is set, cgroup v2 writes the word "max" in memory.max, not a number. atol("max\\n") finds no digits and returns 0 (it cannot report errors), so the service believes its limit is 0 bytes. Untested parsing of kernel interface files is a common source of container start-up failures.',
      fix: 'Handle the documented special value first: `if (strncmp(text, "max", 3) == 0) limit = unlimited;` otherwise parse with strtoll and check that it consumed digits (endptr != text) and set no error. Also handle the file being absent (cgroup v1 or no cgroup namespace).',
    },
    quiz: [
      { q: 'Inside a container, uname -r prints the kernel version. Compared with the host it is…', options: ['Always older', 'The same: containers share the host kernel', 'The version of the container image', 'Random'], answer: 1, explain: 'The sandbox printed 7.0.0-43-generic, like the host.' },
      { q: 'Which namespace gives a container its own hostname?', options: ['PID', 'mount', 'UTS', 'user'], answer: 2, explain: 'UTS (from the struct utsname returned by uname) holds the hostname and domain name.' },
      { q: 'Which mechanism enforces the sandbox\'s 256 MiB memory limit?', options: ['A namespace', 'A cgroup (memory.max)', 'The C library', 'ulimit -v'], answer: 1, explain: 'Namespaces change visibility; cgroups limit resources.' },
      { q: 'The sandbox\'s user namespace has the same ID as the host\'s. What does that mean?', options: ['The sandbox runs as root on the host', 'UIDs are not remapped: UID 10001 inside is UID 10001 outside', 'The sandbox has no users', 'User namespaces are disabled in the kernel'], answer: 1, explain: 'Docker uses user namespaces only when configured to (userns-remap or rootless mode).' },
    ],
    practical: { task: 'The sandbox\'s memory.max contains 268435456. How many MiB is that?', accept: ['256', '256 mib'], hint: '1 MiB = 1048576 bytes.', explain: '268435456 / 1048576 = 256.' },
  }),

  L({
    id: 'm8-vm', title: 'Virtual machines',
    summary: 'How a hypervisor runs whole operating systems as guests: hardware virtualization (VT-x, AMD-V), VM exits, KVM and QEMU, two-level address translation and virtio, observed from the course machine, which is itself a KVM guest.',
    prerequisites: ['m8-syscall', 'm8-paging', 'm8-namespaces'],
    intro: [
      'A **virtual machine** (VM) is a complete simulated computer, with its own firmware, kernel and devices, running as software on a real one. The program that creates and runs VMs is the **hypervisor**, or **VMM** (virtual machine monitor). The real machine is the **host**, each VM a **guest**. Unlike a container, **every guest runs its own kernel**, which may be a different version or even a different operating system.',
      'Running guest code instruction by instruction in software would be very slow, so modern CPUs run it directly. Intel **VT-x** and AMD **AMD-V** add a guest mode (on Intel, **VMX non-root** mode; the hypervisor runs in **VMX root** mode) in which the guest has its own rings 0 and 3, so the guest kernel really runs at its ring 0. Some operations stay under the hypervisor\'s control. When the guest executes one (CPUID, access to an emulated device, some control-register changes), or an external interrupt arrives, the CPU performs a **VM exit**: it saves the guest\'s state in the **VMCS**, a per-virtual-CPU control area, and returns to the hypervisor. The hypervisor handles the event and resumes the guest with a **VM entry**. Memory gets a second level of hardware page tables, **EPT / NPT**, from guest-physical to host-physical addresses.',
      'On Linux the hypervisor is split in two. **KVM** is a kernel module that drives VT-x/AMD-V and handles the exits it can (CPUID, timers, memory faults). **QEMU** is a user-space program that creates the VM through the /dev/kvm interface, provides the virtual devices (disks, network cards, the firmware) and handles the exits KVM passes up. A **type 1** hypervisor runs directly on the hardware (Xen, VMware ESXi, Hyper-V); a **type 2 hypervisor** runs on a host OS (VirtualBox). KVM turns Linux itself into a type 1-style hypervisor. A hypervisor can even run inside a VM: **nested virtualization**.',
      'The course machine is a KVM guest, and it can tell. Its boot log says `Hypervisor detected: KVM` and `DMI: QEMU Ubuntu 24.04 PC (Q35 + ICH9, 2009)`. Its disk `/dev/vda` uses the **virtio_blk** driver: **paravirtualization**, where a guest driver knows it is in a VM and talks to the host through **virtio** shared-memory queues instead of emulated hardware. Its clock source is `kvm-clock`. The program asks the CPU directly with the CPUID instruction: the hypervisor bit is 1 and the hypervisor\'s signature is `KVMKVMKVM`. Each of those CPUID instructions caused a VM exit that KVM answered.',
    ],
    terms: [
      { term: 'Virtual machine (VM)', meaning: 'A simulated computer with its own firmware, kernel and devices, running on a real one.' },
      { term: 'Hypervisor / VMM', meaning: 'Software that creates and runs virtual machines and controls their access to real hardware.' },
      { term: 'Host / guest', meaning: 'The real machine and OS / an OS running inside a VM.' },
      { term: 'Type 1 / type 2 hypervisor', meaning: 'Runs directly on hardware / runs as an application on a host OS.' },
      { term: 'VT-x, AMD-V', meaning: 'Intel and AMD CPU extensions for hardware virtualization (CPU flags vmx and svm).' },
      { term: 'VMX root / non-root', meaning: 'Intel terms: the hypervisor runs in root mode, guests in non-root mode, each with its own rings 0–3.' },
      { term: 'VMCS', meaning: 'Virtual Machine Control Structure: per-virtual-CPU memory area with guest state, host state and exit controls.' },
      { term: 'VM exit / VM entry', meaning: 'Switch from guest to hypervisor (with an exit reason) / back to the guest.' },
      { term: 'KVM, QEMU', meaning: 'Linux\'s in-kernel hypervisor module, and the user-space emulator that provides devices and uses KVM.' },
      { term: 'EPT / NPT', meaning: 'Extended / Nested Page Tables: a second level of hardware page tables mapping guest-physical to host-physical memory.' },
      { term: 'Paravirtualization, virtio', meaning: 'Guest drivers that know they run in a VM and talk to the hypervisor through efficient shared-memory queues instead of emulated hardware.' },
      { term: 'Nested virtualization', meaning: 'Running a hypervisor inside a VM.' },
    ],
    lab: { id: 'm8-trap', props: { scenario: 'vmexit' }, caption: 'Follow one CPUID instruction executed by a guest program: the VM exit into KVM, the emulation, the RIP update, and the VM entry back. Compare it with a system call: there the CPU stays inside the guest and only the guest kernel is involved.' },
    program: { realOnly: true, note: 'Runs for real, on the course machine and in the sandbox (a container on the same KVM guest), with the same result: GenuineIntel, hypervisor bit 1, vmx bit 1, signature "KVMKVMKVM". On bare metal the hypervisor bit would be 0. <cpuid.h> is GCC\'s header for the CPUID instruction.', code: `#include <stdio.h>
#include <string.h>
#include <cpuid.h>

// CPUID is an x86 instruction that reports what the CPU supports.
// Inside a virtual machine the hypervisor decides what it returns.
int main(void) {
    unsigned int a, b, c, d;
    char vendor[13];

    __cpuid(0, a, b, c, d);              // leaf 0: CPU vendor in EBX, EDX, ECX
    memcpy(vendor, &b, 4);
    memcpy(vendor + 4, &d, 4);
    memcpy(vendor + 8, &c, 4);
    vendor[12] = '\\0';
    printf("CPU vendor:          %s\\n", vendor);

    __cpuid(1, a, b, c, d);              // leaf 1: feature bits
    int hv = (c >> 31) & 1;              // ECX bit 31: "running under a hypervisor"
    int vmx = (c >> 5) & 1;              // ECX bit 5: Intel VT-x available to this OS
    printf("hypervisor bit:      %d\\n", hv);
    printf("VT-x (vmx) bit:      %d\\n", vmx);

    if (hv) {
        __cpuid(0x40000000, a, b, c, d);  // hypervisor leaf: its name in EBX, ECX, EDX
        memcpy(vendor, &b, 4);
        memcpy(vendor + 4, &c, 4);
        memcpy(vendor + 8, &d, 4);
        vendor[12] = '\\0';
        printf("hypervisor vendor:   \\"%s\\"\\n", vendor);
    } else {
        printf("no hypervisor bit: probably running on bare metal\\n");
    }
    return 0;
}
` },
    internals: [
      '**Trap and emulate.** Popek and Goldberg (1974) showed that a CPU can be virtualized efficiently by "trap and emulate" if every sensitive instruction (one that reads or changes privileged state) also traps when run unprivileged. Classic x86 broke that rule (for example popf silently ignored the interrupt flag in ring 3), so early x86 hypervisors used binary translation (VMware) or modified guest kernels (Xen paravirtualization). VT-x and AMD-V (2005–2006) made trapping complete by adding the guest mode and configurable exits.',
      '**Run loop.** The KVM interface, abridged (user-space code, not runnable here because the sandbox has no /dev/kvm):\n```\nint kvm  = open(\"/dev/kvm\", O_RDWR);\nint vm   = ioctl(kvm, KVM_CREATE_VM, 0);\nioctl(vm, KVM_SET_USER_MEMORY_REGION, &region);   /* give the guest RAM */\nint vcpu = ioctl(vm, KVM_CREATE_VCPU, 0);\n/* ... set registers, mmap the vcpu\'s struct kvm_run as run ... */\nfor (;;) {\n    ioctl(vcpu, KVM_RUN, 0);                 /* run the guest until an exit */\n    switch (run->exit_reason) {\n    case KVM_EXIT_IO:   /* emulate the port access */ break;\n    case KVM_EXIT_MMIO: /* emulate the device register */ break;\n    case KVM_EXIT_HLT:  return 0;\n    }\n}\n```\nEvery QEMU virtual CPU is a host thread in such a loop.',
      '**Two-level translation.** The guest\'s page tables map guest-virtual to guest-physical addresses, and the hypervisor\'s **EPT** (Intel) or **NPT** (AMD) map guest-physical to host-physical. The MMU walks both in hardware. A TLB miss can therefore need up to 24 memory accesses with 4-level tables on both sides instead of 4, which is why huge pages matter even more in VMs.',
      '**Devices.** They are the main source of exits. A fully emulated device (an old e1000 network card, an IDE disk) exits on every register access. **virtio** devices instead share ring buffers of descriptors between guest and host and need an exit only to signal "new work": the course machine\'s disk is virtio (`/dev/vda`, driver virtio_blk, major 253). For the highest performance, devices can be passed through to the guest with VFIO and an IOMMU, or a network card can present SR-IOV virtual functions. Paravirtual clocks (kvm-clock) and "steal time" reporting tell the guest when the host ran something else on its CPU.',
      '**Nesting.** The program\'s `VT-x (vmx) bit: 1` means this guest is itself offered VT-x: the host has enabled **nested virtualization**, so the course machine could run its own VMs (at a further performance cost). Network operating systems are often tested this way: SONiC, for example, builds a virtual-switch image (sonic-vs) meant to run in a KVM virtual machine when no switch hardware is available.',
    ],
    experiments: [
      'In the program, query leaf 0x40000001 after the signature and print EAX. KVM reports its paravirtual feature bits there (kvm-clock, steal time, PV EOI…).',
      'In the lab, step until "Skip the instruction" and explain what would happen if KVM forgot it. Then do the debug exercise.',
      'Compare the lab\'s VM exit with the system call lab of lesson m8-syscall. Which one leaves the guest?',
      'Look at the course machine facts in the intro and decide which ones a program inside the guest could fake for itself, and which come from the hypervisor.',
    ],
    debug: {
      brief: 'A toy trap-and-emulate monitor (a model, not KVM code) runs a guest with two privileged instructions. It reports 10 exits, all at the same instruction, and the guest never reaches its halt.',
      code: `#include <stdio.h>

// A toy trap-and-emulate monitor (a model, not real KVM code).
// The guest program is a list of instruction codes:
//   0 = ordinary instruction (the CPU runs it directly)
//   1 = privileged instruction (it causes a VM exit; the monitor emulates it)
//   2 = halt
int guest[6] = {0, 0, 1, 0, 1, 2};

int main(void) {
    int rip = 0;
    int exits = 0;
    while (guest[rip] != 2 && exits < 10) {
        if (guest[rip] == 0) {
            rip = rip + 1;               // runs natively, at full speed
        } else {
            exits = exits + 1;           // VM exit: the monitor takes over
            printf("exit %d: emulating the privileged instruction at %d\\n", exits, rip);
            // emulation done: resume the guest
        }
    }
    printf("stopped at %d after %d exits\\n", rip, exits);
    return 0;
}
`,
      hint: 'After the monitor emulates the instruction at rip, where does the guest resume?',
      rootCause: 'The monitor emulates the privileged instruction but never advances rip past it. On resume the guest executes the same instruction again, exits again, forever (stopped here by the exits < 10 guard). Real hypervisors must skip an emulated instruction explicitly: KVM adds the instruction length the CPU reports in the VMCS to the guest RIP.',
      fix: 'After emulating, advance the guest: `rip = rip + 1;` in the else branch (in a real hypervisor: guest RIP += the VM-exit instruction length). The guest then exits exactly twice and halts at index 5.',
    },
    quiz: [
      { q: 'A program running in a VM executes CPUID. On Intel VT-x, what happens?', options: ['It runs natively like any instruction', 'A VM exit: KVM emulates it and resumes the guest at the next instruction', 'The guest kernel handles it as a system call', 'The guest crashes'], answer: 1, explain: 'CPUID always exits on VT-x; that is how the hypervisor sets the hypervisor bit and the KVMKVMKVM signature.' },
      { q: 'Which statement about VMs and containers is true?', options: ['Both run their own kernel', 'A VM runs its own kernel; a container shares the host kernel', 'A container runs its own kernel; a VM shares it', 'Neither has a kernel'], answer: 1, explain: 'That is the fundamental difference, with consequences for isolation and start-up time.' },
      { q: 'What does EPT (or NPT) translate?', options: ['Guest-virtual to guest-physical addresses', 'Guest-physical to host-physical addresses', 'Host-virtual to disk sectors', 'Port numbers'], answer: 1, explain: 'The guest\'s own page tables do the first step; EPT/NPT do the second, in hardware.' },
      { q: 'Why are virtio devices faster than fully emulated ones?', options: ['They use a faster cable', 'They share descriptor rings with the host and need few VM exits, instead of one per device-register access', 'They bypass the guest kernel', 'They run on the GPU'], answer: 1, explain: 'Exits are expensive; virtio batches work through shared memory.' },
    ],
    practical: { task: 'What signature (letters only) does the course machine\'s hypervisor return at CPUID leaf 0x40000000?', accept: ['kvmkvmkvm'], hint: 'Run the program.', explain: 'KVM fills EBX, ECX, EDX with "KVMK", "VMKV", "M\\0\\0\\0": printed as KVMKVMKVM.' },
  }),
];
