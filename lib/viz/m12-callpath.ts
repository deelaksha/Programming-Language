// The path of read(2) from a user program to a character driver, on x86-64 Linux 6.x/7.0.
// Function names were checked in /proc/kallsyms on 7.0.0-43-generic; the sequence is simplified
// (no seccomp, audit, tracing or fsnotify steps). /dev/b2h0 is the example driver from chardev.c.

export type Dev = 'null' | 'zero' | 'b2h';
export const DEVS: { id: Dev; label: string; node: string; majmin: string }[] = [
  { id: 'null', label: '/dev/null', node: '/dev/null', majmin: '1, 3' },
  { id: 'zero', label: '/dev/zero', node: '/dev/zero', majmin: '1, 5' },
  { id: 'b2h', label: '/dev/b2h0 (example driver)', node: '/dev/b2h0', majmin: 'dynamic major, 0' },
];

export type Layer = 'user' | 'entry' | 'vfs' | 'driver';
export interface PathStep { node: string; layer: Layer; fn: string; src: string; note: string; ret?: string; tone?: 'ok' | 'err' }

/** Bytes the read returns for a request of `count` bytes. b2h holds the 22-byte message "hello from the kernel\n". */
export function readResult(dev: Dev, count: number): number {
  if (count < 0) return -22;
  if (dev === 'null') return 0;
  if (dev === 'zero') return count;
  return Math.min(count, 22);
}

export function readPath(dev: Dev, count: number): PathStep[] {
  const d = DEVS.find(x => x.id === dev)!;
  const r = readResult(dev, count);
  const drv: PathStep = dev === 'null'
    ? { node: 'drv', layer: 'driver', fn: 'read_null()', src: 'drivers/char/mem.c', ret: '0',
        note: '/dev/null\'s read function just returns 0: "end of file", always. Nothing is copied.' }
    : dev === 'zero'
      ? { node: 'drv', layer: 'driver', fn: 'read_zero()', src: 'drivers/char/mem.c', ret: String(r),
          note: `/dev/zero's read function zero-fills the user buffer (clear_user, the zero-writing cousin of copy_to_user), in chunks, checking for pending signals between chunks. It returns ${r}.` }
      : { node: 'drv', layer: 'driver', fn: 'b2h_read()', src: 'chardev.c (example module)', ret: String(r),
          note: `The driver takes its mutex, limits the length to what is left of its 22-byte message, and calls copy_to_user(ubuf, msg + *pos, ${r}). It advances *pos by ${r} and returns ${r}.` };
  return [
    { node: 'app', layer: 'user', fn: `read(fd, buf, ${count})`, src: 'your program', note: `The program calls read on a file descriptor it got from open("${d.node}", O_RDONLY). For a device file, open() already did the important lookup: see the next steps.` },
    { node: 'libc', layer: 'user', fn: 'glibc read() wrapper', src: 'libc.so.6', note: 'The C library puts the system call number for read (0 on x86-64) in rax and the arguments in rdi, rsi, rdx, then executes the syscall instruction. The CPU switches to kernel mode.' },
    { node: 'entry', layer: 'entry', fn: 'entry_SYSCALL_64 → do_syscall_64', src: 'arch/x86/entry/', note: 'Architecture code saves the user registers on the kernel stack and uses rax as an index into the system call table, which leads to __x64_sys_read.' },
    { node: 'ksys', layer: 'vfs', fn: 'ksys_read()', src: 'fs/read_write.c', note: 'fdget_pos(fd) turns the number into the struct file that open() created. That struct file holds the position (f_pos) and f_op, a pointer to the driver\'s file_operations.' },
    { node: 'vfs', layer: 'vfs', fn: 'vfs_read()', src: 'fs/read_write.c', note: `Generic checks: the file was opened for reading, the count is sane (rw_verify_area), the buffer range is a user address. Then it calls file->f_op->read if the driver has one (else read_iter). At open time, the character-device layer replaced f_op with the driver's table, found by the device number (${d.majmin}).` },
    drv,
    { node: 'ret', layer: 'user', fn: `return ${r}`, src: 'back in your program', tone: 'ok', ret: String(r),
      note: `The value travels back up: vfs_read adds accounting and notifications, the entry code puts ${r} in rax, restores the user registers and returns to user mode (sysret). read() returns ${r}${r === 0 ? ', which every program treats as end of file' : ''}.` },
  ];
}

/** What open() does for a character device: the step that wires f_op. */
export const OPEN_PATH = [
  'open("/dev/…") → do_sys_open → path lookup finds the device inode: type c, with a major and minor number.',
  'The inode of a character device points at chrdev_open (fs/char_dev.c) as its open method.',
  'chrdev_open looks up the cdev registered for that dev_t (cdev_add) and sets file->f_op = cdev->ops (for major 1, memory_open then picks the table by minor).',
  'If the driver has an .open method, it is called. From now on, read/write/ioctl on this fd go straight to the driver.',
];
