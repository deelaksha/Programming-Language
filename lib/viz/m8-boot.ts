// Module 8 boot lab: from power-on to PID 1, for legacy BIOS and for UEFI on x86-64.
// The stage order and responsibilities follow the BIOS boot convention, the UEFI specification, GRUB 2 and Linux.
// `real` lines were captured on the course machine (a QEMU/KVM guest with SeaBIOS 1.16.3, a GPT disk with a
// BIOS boot partition, Ubuntu 24.04, Linux 7.0.0-43-generic) with `journalctl -k -b`, `lsblk` and `systemd-analyze`.
// That machine booted the legacy BIOS way, so the UEFI path has no captured log: its facts come from the specs.

export type Firmware = 'bios' | 'uefi';
export type Who = 'firmware' | 'loader' | 'kernel' | 'user';

export interface BootStage {
  id: string;
  label: string;          // short name for the diagram
  sub: string;            // second line in the diagram
  who: Who;
  cpuMode: string;        // CPU operating mode while this stage runs
  what: string;           // what happens
  why: string;            // why this stage exists
  real?: string[];        // evidence captured on the course machine
}

export const MACHINE = 'QEMU/KVM guest, SeaBIOS 1.16.3, Ubuntu 24.04, Linux 7.0.0-43-generic';

const RESET: BootStage = {
  id: 'reset', label: 'Power on', sub: 'reset vector', who: 'firmware', cpuMode: '16-bit real mode',
  what: 'The power supply reports stable power and the chipset releases the CPU from reset. Every x86 CPU starts the same way: in 16-bit real mode, fetching its first instruction from physical address 0xFFFFFFF0, 16 bytes below 4 GiB. The chipset maps the firmware flash chip there.',
  why: 'RAM is not usable yet (the memory controller is not even configured), so the first code must come from a ROM/flash chip at a fixed address that the CPU designers chose.',
};

const BIOS: BootStage[] = [
  RESET,
  { id: 'post', label: 'BIOS / POST', sub: 'SeaBIOS here', who: 'firmware', cpuMode: 'real mode (SeaBIOS switches to 32-bit for parts of POST)',
    what: 'The Power-On Self-Test initialises RAM, the PCI devices and the keyboard/display, builds the memory map that the OS will later ask for (INT 15h, E820), installs ACPI tables, then picks a boot device from its boot order.',
    why: 'The kernel needs to know which physical addresses are real RAM and which are reserved for devices. The firmware is the only code that knows the board.',
    real: [
      'DMI: QEMU Ubuntu 24.04 PC (Q35 + ICH9, 2009), BIOS 1.16.3-debian-1.16.3-2 04/01/2014',
      'BIOS-e820: [mem 0x0000000000000000-0x000000000009fbff]  System RAM',
      'BIOS-e820: [mem 0x00000000000f0000-0x00000000000fffff]  device reserved',
      'BIOS-e820: [mem 0x0000000000100000-0x000000007ffdafff]  System RAM',
    ] },
  { id: 'mbr', label: 'Sector 0 (MBR)', sub: '512 bytes at 0x7C00', who: 'loader', cpuMode: '16-bit real mode',
    what: 'The BIOS reads the first 512-byte sector of the boot disk to address 0x7C00 and jumps to it, but only if its last two bytes are 0x55 0xAA. GRUB puts its tiny first stage (boot.img, 446 bytes of code) there. On a GPT disk this sector is the "protective MBR".',
    why: 'Legacy BIOS knows nothing about partitions or filesystems: its whole contract is "load sector 0 and jump". 446 bytes is too small for a real loader, so this stage only loads the next one.',
    real: ['lsblk: vda 4.4T gpt  (the disk is GPT-partitioned; sector 0 is a protective MBR)'] },
  { id: 'core', label: 'GRUB core.img', sub: 'BIOS boot partition', who: 'loader', cpuMode: 'switches to 32-bit protected mode',
    what: 'boot.img loads core.img from the 1 MiB "BIOS boot" partition (on an MBR disk: from the gap after sector 0). core.img contains just enough drivers (disk, partition table, ext4) to read files from /boot.',
    why: 'A loader that understands filesystems can find the kernel by its file name instead of by raw sector numbers, so kernel updates do not require reinstalling the loader.',
    real: ['lsblk: vda1 1M  gpt  BIOS boot', 'lsblk: vda2 4.4T gpt  Linux filesystem  ext4  /'] },
  { id: 'grub', label: 'GRUB menu', sub: '/boot/grub/grub.cfg', who: 'loader', cpuMode: '32-bit protected mode',
    what: 'GRUB loads its modules from /boot/grub/i386-pc, reads grub.cfg, shows the menu, then loads the kernel image (vmlinuz) and the initial RAM disk (initrd.img) into memory and passes the kernel command line.',
    why: 'The command line and the initramfs let one generic kernel boot many machines: root= says where the real root filesystem is, the initramfs holds the drivers needed to reach it.',
    real: ['Command line: BOOT_IMAGE=/boot/vmlinuz-7.0.0-43-generic root=UUID=2734065e-80dc-4eee-a10e-e9df15d77c55 ro quiet splash vt.handoff=7'] },
];

const UEFI: BootStage[] = [
  RESET,
  { id: 'uefi', label: 'UEFI firmware', sub: 'SEC, PEI, DXE', who: 'firmware', cpuMode: 'switches to 64-bit long mode (x64 UEFI)',
    what: 'The firmware initialises RAM (PEI phase), then loads its own drivers (DXE phase) for disks, USB, network and graphics. x64 UEFI firmware runs in 64-bit long mode with paging set up as an identity map.',
    why: 'UEFI is a small operating environment: it can read FAT filesystems, run executables and keep settings, so boot loaders no longer have to fit in 446 bytes.' },
  { id: 'bootmgr', label: 'Boot manager', sub: 'NVRAM BootOrder', who: 'firmware', cpuMode: '64-bit long mode',
    what: 'The UEFI boot manager reads the BootOrder and Boot#### variables stored in NVRAM (flash). Each entry names a disk, a partition and a file path, for example \\EFI\\ubuntu\\shimx64.efi. With no entry it falls back to \\EFI\\BOOT\\BOOTX64.EFI.',
    why: 'Boot choices are data in firmware variables (efibootmgr edits them from Linux), not code in a disk sector.' },
  { id: 'esp', label: 'EFI System Partition', sub: 'FAT32, GPT', who: 'loader', cpuMode: '64-bit long mode',
    what: 'The firmware opens the EFI System Partition (a FAT filesystem with a well-known GPT type GUID) and loads the loader file, a PE/COFF executable. With Secure Boot on, it first checks the file\'s signature against keys in its database: on Ubuntu, shim (signed by Microsoft) verifies GRUB and the kernel (signed by Canonical).',
    why: 'Signature checks let the firmware refuse a tampered boot loader before it runs, which a legacy BIOS cannot do.' },
  { id: 'grub', label: 'GRUB (EFI build)', sub: 'or systemd-boot / EFI stub', who: 'loader', cpuMode: '64-bit long mode',
    what: 'GRUB reads grub.cfg, loads vmlinuz and the initrd, and starts the kernel. Alternatives skip GRUB: the Linux kernel is itself a valid EFI application (the EFI stub), and systemd-boot or a Unified Kernel Image start it directly. The kernel calls ExitBootServices(): the firmware\'s boot drivers are gone, only its runtime services (variables, clock, reset) remain.',
    why: 'After ExitBootServices the kernel owns the hardware, but it can still read and write UEFI variables at run time (/sys/firmware/efi/efivars).' },
];

const KERNEL: BootStage[] = [
  { id: 'decomp', label: 'Kernel entry', sub: 'decompress, long mode', who: 'kernel', cpuMode: 'enters 64-bit long mode (if not already in it)',
    what: 'vmlinuz is a compressed kernel with a small start-up program in front. It switches the CPU to 64-bit long mode when the loader did not (BIOS path), sets up early page tables, decompresses the real kernel and jumps to it.',
    why: 'Compression makes the file smaller to load from disk; the start-up code bridges whatever state the loader left the CPU in.',
    real: ['Linux version 7.0.0-43-generic (buildd@lcy02-amd64-011) (x86_64-linux-gnu-gcc-13 (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0, GNU ld (GNU Binutils for Ubuntu) 2.42) #43~24.04.1-Ubuntu SMP PREEMPT_DYNAMIC'] },
  { id: 'start', label: 'start_kernel()', sub: 'memory, traps, scheduler', who: 'kernel', cpuMode: '64-bit long mode, ring 0',
    what: 'The first C function of the kernel. It reads the firmware memory map, sets up the memory allocators, installs the interrupt and exception handlers (IDT), initialises the scheduler, timers and console, then starts the other CPUs.',
    why: 'Everything later (processes, drivers, files) needs memory management, interrupts and a scheduler, so they come first.',
    real: [
      '[    0.000000] NX (Execute Disable) protection: active',
      '[    1.098106] smp: Brought up 1 node, 24 CPUs',
      '[    1.102884] Memory: 95408560K/104857060K available (23269K kernel code, 4945K rwdata, 16652K rodata, 5444K init, 5712K bss, 9428736K reserved, 0K cma-reserved)',
    ] },
  { id: 'kinit', label: 'kernel_init (PID 1)', sub: 'drivers, initramfs', who: 'kernel', cpuMode: 'ring 0',
    what: 'rest_init() creates two kernel threads: kernel_init (PID 1, later the init process) and kthreadd (PID 2, parent of all kernel threads); the boot CPU becomes the idle task (PID 0). kernel_init runs the built-in driver initcalls, unpacks the initramfs into a RAM filesystem, frees the memory used only during boot, and executes /init from it.',
    why: 'The kernel cannot mount the real root yet if the disk driver is a module or the root is encrypted/LVM/RAID; the initramfs contains user-space tools for that.',
    real: [
      '[    1.948158] Trying to unpack rootfs image as initramfs...',
      '[    2.387673] Freeing unused kernel image (initmem) memory: 5444K',
      '[    2.555344] Run /init as init process',
    ] },
  { id: 'initramfs', label: 'initramfs /init', sub: 'find and mount root', who: 'user', cpuMode: 'ring 3 (user space)',
    what: 'The first user-space program. On Ubuntu it is a shell script from initramfs-tools: it loads the needed modules, waits for the disk named by root=UUID=..., mounts it read-only, then switch_root replaces the RAM filesystem with the real root and executes /sbin/init in the same process (still PID 1).',
    why: 'Mounting read-only first lets the system check the filesystem before anything writes to it (the "ro" on the command line).',
    real: ['[   17.532465] EXT4-fs (vda2): mounted filesystem 2734065e-80dc-4eee-a10e-e9df15d77c55 ro with ordered data mode. Quota mode: none.'] },
  { id: 'systemd', label: 'systemd (PID 1)', sub: 'units, services, login', who: 'user', cpuMode: 'ring 3',
    what: 'systemd starts as PID 1, remounts root read-write, mounts the other filesystems, starts udev and the services in dependency order, and finally the login screen. PID 1 adopts orphaned processes and must never exit: if it does, the kernel panics.',
    why: 'An init system turns a running kernel into a usable machine, and starts things in parallel where dependencies allow.',
    real: [
      '[   20.746584] systemd[1]: systemd 255.4-1ubuntu8.18 running in system mode (+PAM +AUDIT +SELINUX ...)',
      '[   26.158582] EXT4-fs (vda2): re-mounted 2734065e-80dc-4eee-a10e-e9df15d77c55 r/w.',
      'systemd-analyze: Startup finished in 19.845s (kernel) + 4min 16.966s (userspace) = 4min 36.812s',
    ] },
];

/** The stages to show: the firmware half for one firmware type, the kernel half, or both. */
export function bootStages(fw: Firmware, part: 'firmware' | 'kernel' | 'all'): BootStage[] {
  const fwStages = fw === 'bios' ? BIOS : UEFI;
  if (part === 'firmware') return fwStages;
  if (part === 'kernel') return KERNEL;
  return [...fwStages, ...KERNEL];
}

/** Grid position of stage k when laid out left-to-right in rows of `cols` (row-major, like reading). */
export function gridPos(k: number, cols: number) {
  return { col: k % cols, row: Math.floor(k / cols) };
}
