// Module 8 VFS lab: the three kernel tables behind a file descriptor, and the permission check on open().
// A teaching model of Linux: per-process fd table → open file description (struct file: offset, flags,
// reference count) → inode (struct inode: type, size, owner, mode, link count) → filesystem driver.
// dup() shares an open file description; open() makes a new one; fork() copies the fd table so parent and
// child share descriptions. Inode numbers, sizes and device numbers are EXAMPLES except where noted.
import { Rec, DsStep, deep } from '../ds/oplab';

export type FsKind = 'ext4' | 'tmpfs' | 'proc' | 'devtmpfs' | 'sysfs' | 'pipefs';
export interface Inode { ino: number; path: string; fs: FsKind; type: 'file' | 'char' | 'pipe'; size: number; nlink: number; uid: number; mode: number; rdev?: string; note: string }
export interface Ofd { id: number; ino: number; offset: number; flags: string; refs: number }
export interface VProc { name: string; uid: number; fds: (number | null)[] }      // fd → ofd id
export interface VfsState { procs: VProc[]; ofds: Ofd[]; inodes: Inode[]; nextOfd: number; focus: { proc?: number; fd?: number; ofd?: number; ino?: number } }

export const FS_INFO: Record<FsKind, string> = {
  ext4: 'disk filesystem: inodes and data blocks live on the disk',
  tmpfs: 'RAM filesystem: file data lives in the page cache only',
  proc: 'procfs: no storage; read() runs kernel code that formats the answer',
  devtmpfs: 'device nodes: open() connects you to a driver by (major, minor)',
  sysfs: 'sysfs: one attribute of one kernel object per file',
  pipefs: 'an in-kernel buffer with no name in any directory',
};

/** Files the lab knows about. /dev numbers are the real Linux ones; the rest are examples. */
export function newVfs(withDevices = false): VfsState {
  const inodes: Inode[] = [
    { ino: 2, path: '/dev/pts/0', fs: 'devtmpfs', type: 'char', size: 0, nlink: 1, uid: 1000, mode: 0o620, rdev: '136,0', note: 'your terminal' },
    { ino: 86810924, path: '/tmp/demo.txt', fs: 'ext4', type: 'file', size: 0, nlink: 1, uid: 1000, mode: 0o644, note: 'an ordinary file' },
  ];
  if (withDevices) {
    inodes.push(
      { ino: 5, path: '/dev/null', fs: 'devtmpfs', type: 'char', size: 0, nlink: 1, uid: 0, mode: 0o666, rdev: '1,3', note: 'driver: discards writes, reads return end of file' },
      { ino: 6, path: '/dev/zero', fs: 'devtmpfs', type: 'char', size: 0, nlink: 1, uid: 0, mode: 0o666, rdev: '1,5', note: 'driver: every read returns zero bytes' },
      { ino: 4026532001, path: '/proc/self/status', fs: 'proc', type: 'file', size: 0, nlink: 1, uid: 1000, mode: 0o444, note: 'generated from your task_struct on every read; size is reported as 0' },
      { ino: 31337, path: '/sys/kernel/mm/transparent_hugepage/enabled', fs: 'sysfs', type: 'file', size: 4096, nlink: 1, uid: 0, mode: 0o644, note: 'one setting of the memory manager' },
    );
  }
  // fds 0, 1, 2 all refer to one open file description of the terminal, as after login
  return { procs: [{ name: 'parent', uid: 1000, fds: [0, 0, 0] }], ofds: [{ id: 0, ino: 2, offset: 0, flags: 'O_RDWR', refs: 3 }], inodes, nextOfd: 1, focus: {} };
}

export type VfsOp =
  | { kind: 'open'; proc: number; path: string; flags: 'r' | 'w' | 'rw' }
  | { kind: 'dup'; proc: number; fd: number }
  | { kind: 'read' | 'write'; proc: number; fd: number; n: number }
  | { kind: 'lseek0'; proc: number; fd: number }
  | { kind: 'close'; proc: number; fd: number }
  | { kind: 'fork' };

const FLAG = { r: 'O_RDONLY', w: 'O_WRONLY', rw: 'O_RDWR' } as const;

export function traceVfs(s0: VfsState, op: VfsOp): DsStep<VfsState>[] {
  const r = new Rec<VfsState>(deep({ ...s0, focus: {} }), deep);
  const s = r.s;
  if (op.kind === 'fork') {
    if (s.procs.length > 1) { r.step('This model shows one fork only.', { tone: 'warn' }); return r.steps; }
    const child: VProc = { name: 'child', uid: s.procs[0].uid, fds: [...s.procs[0].fds] };
    s.procs.push(child);
    for (const id of child.fds) if (id !== null) s.ofds.find(o => o.id === id)!.refs++;
    s.focus = { proc: 1 };
    r.step('fork(): the child gets a COPY of the fd table, so every child fd points at the SAME open file description as the parent\'s. Reference counts go up; offsets are shared. That is why a parent and child writing to the same file append after each other instead of overwriting.', { tone: 'ok' });
    return r.steps;
  }
  const p = s.procs[op.proc];
  if (!p) { r.step('There is no child yet: run fork first.', { tone: 'warn' }); return r.steps; }

  if (op.kind === 'open') {
    s.focus = { proc: op.proc };
    r.step(`open("${op.path}", ${FLAG[op.flags]}): the kernel walks the path one component at a time, through the dentry cache, asking each directory's filesystem to look up the next name.`);
    const ino = s.inodes.find(i => i.path === op.path);
    if (!ino) { r.step(`No such name: open returns -1, errno = ENOENT ("No such file or directory").`, { tone: 'err' }); return r.steps; }
    s.focus = { proc: op.proc, ino: ino.ino };
    r.step(`Found inode ${ino.ino} on ${ino.fs} (${FS_INFO[ino.fs]}). Permission check: mode ${ino.mode.toString(8).padStart(4, '0')}, owner uid ${ino.uid}, caller uid ${p.uid}.`);
    const want = op.flags === 'r' ? ['r'] : op.flags === 'w' ? ['w'] : ['r', 'w'];
    for (const a of want) {
      const c = checkAccess({ uid: p.uid, gid: p.uid, capDacOverride: false }, { uid: ino.uid, gid: ino.uid, mode: ino.mode }, a as 'r' | 'w');
      if (!c.allowed) { r.step(`${c.reason} open returns -1, errno = EACCES ("Permission denied"). No fd is used.`, { tone: 'err' }); return r.steps; }
    }
    const fd = p.fds.indexOf(null) >= 0 ? p.fds.indexOf(null) : p.fds.length;
    const o: Ofd = { id: s.nextOfd++, ino: ino.ino, offset: 0, flags: FLAG[op.flags], refs: 1 };
    s.ofds.push(o);
    p.fds[fd] = o.id;
    s.focus = { proc: op.proc, fd, ofd: o.id, ino: ino.ino };
    r.step(`Allowed. The kernel creates a NEW open file description #${o.id} (offset 0, ${o.flags}) and stores a pointer to it in the lowest free slot of the fd table: fd ${fd}. open returns ${fd}.${ino.type === 'char' ? ` For a device file the description's operations are the driver's (major ${ino.rdev!.split(',')[0]}, minor ${ino.rdev!.split(',')[1]}).` : ''}`, { tone: 'ok' });
    return r.steps;
  }

  const id = p.fds[op.fd];
  s.focus = { proc: op.proc, fd: op.fd };
  if (id === undefined || id === null) { r.step(`fd ${op.fd} is not open in the ${p.name}: the call returns -1, errno = EBADF ("Bad file descriptor").`, { tone: 'err' }); return r.steps; }
  const o = s.ofds.find(x => x.id === id)!;
  const ino = s.inodes.find(i => i.ino === o.ino)!;
  s.focus = { proc: op.proc, fd: op.fd, ofd: o.id, ino: ino.ino };

  if (op.kind === 'dup') {
    const nfd = p.fds.indexOf(null) >= 0 ? p.fds.indexOf(null) : p.fds.length;
    p.fds[nfd] = o.id;
    o.refs++;
    s.focus = { proc: op.proc, fd: nfd, ofd: o.id, ino: ino.ino };
    r.step(`dup(${op.fd}) = ${nfd}: a second fd pointing at the SAME description #${o.id}. Refcount ${o.refs}. They share one offset: moving one moves the other. (Shells use this for 2>&1.)`, { tone: 'ok' });
    return r.steps;
  }
  if (op.kind === 'close') {
    p.fds[op.fd] = null;
    o.refs--;
    if (o.refs === 0) {
      s.ofds = s.ofds.filter(x => x.id !== o.id);
      r.step(`close(${op.fd}): slot ${op.fd} is free again. That was the last reference to description #${o.id}, so the kernel releases it (and the inode's use count drops).`, { tone: 'ok' });
    } else {
      r.step(`close(${op.fd}): slot ${op.fd} is free again. Description #${o.id} still has ${o.refs} reference(s), so it stays open with its offset ${o.offset}.`, { tone: 'ok' });
    }
    return r.steps;
  }
  if (op.kind === 'lseek0') {
    if (ino.type !== 'file') { r.step(`lseek on ${ino.path}: a ${ino.type === 'char' ? 'terminal or device' : 'pipe'} has no meaningful offset; for terminals and pipes lseek fails with ESPIPE.`, { tone: 'warn' }); return r.steps; }
    o.offset = 0;
    r.step(`lseek(${op.fd}, 0, SEEK_SET): description #${o.id}'s offset is now 0, for every fd that shares it.`, { tone: 'ok' });
    return r.steps;
  }
  // read / write
  const can = op.kind === 'read' ? o.flags !== 'O_WRONLY' : o.flags !== 'O_RDONLY';
  r.step(`${op.kind}(${op.fd}, buf, ${op.n}): fd ${op.fd} → description #${o.id} (offset ${o.offset}, ${o.flags}) → inode ${ino.ino} on ${ino.fs}.`);
  if (!can) { r.step(`The description was opened ${o.flags}: ${op.kind} returns -1, errno = EBADF. Permissions were checked once, at open time; the flags remember the result.`, { tone: 'err' }); return r.steps; }
  let done = op.n, note = '';
  if (ino.path === '/dev/null') { done = op.kind === 'read' ? 0 : op.n; note = op.kind === 'read' ? 'The null driver reports end of file: 0 bytes.' : 'The null driver accepts and discards the bytes.'; }
  else if (ino.path === '/dev/zero') { note = op.kind === 'read' ? 'The zero driver fills the buffer with zero bytes.' : 'The zero driver discards writes.'; }
  else if (ino.fs === 'proc') { if (op.kind === 'write') { r.step('This /proc file is read-only (mode 0444): EACCES would already have stopped open for writing.', { tone: 'err' }); return r.steps; } done = Math.min(op.n, Math.max(0, 1400 - o.offset)); note = `procfs runs a function that prints the current values (Name, State, Pid, VmRSS…) into the buffer. Example length 1400 bytes, even though stat reports size 0.`; o.offset += done; }
  else if (ino.fs === 'sysfs') { done = op.kind === 'read' ? Math.min(op.n, Math.max(0, 23 - o.offset)) : op.n; note = op.kind === 'read' ? 'sysfs calls the attribute\'s show() function: "always [madvise] never\\n" (23 bytes, real text on the course machine).' : 'sysfs calls the attribute\'s store() function; it needs root.'; o.offset += done; }
  else if (ino.type === 'char') { note = op.kind === 'write' ? 'The terminal driver queues the bytes for the screen.' : 'The terminal driver waits until you type a line.'; }
  else {
    if (op.kind === 'read') { done = Math.max(0, Math.min(op.n, ino.size - o.offset)); note = done === 0 ? 'The offset is at the end of the file: read returns 0, which means end of file.' : `ext4 copies ${done} bytes from the page cache (reading the disk first if needed).`; }
    else { note = `ext4 copies the bytes into the page cache; they reach the disk later (writeback). Size ${Math.max(ino.size, o.offset + done)}.`; ino.size = Math.max(ino.size, o.offset + done); }
    o.offset += done;
  }
  r.step(`${note} Returns ${done}.${ino.type === 'file' ? ` New offset of description #${o.id}: ${o.offset}.` : ''}`, { tone: 'ok' });
  return r.steps;
}

/* ---------------- permission check (generic_permission, regular files) ---------------- */

export interface Cred { uid: number; gid: number; capDacOverride: boolean }
export interface FileMeta { uid: number; gid: number; mode: number }
export interface AccessResult { allowed: boolean; cls: 'owner' | 'group' | 'other'; bitsUsed: string; byCap: boolean; reason: string }

const RWX = (bits: number) => `${bits & 4 ? 'r' : '-'}${bits & 2 ? 'w' : '-'}${bits & 1 ? 'x' : '-'}`;
export const modeString = (mode: number) => RWX(mode >> 6) + RWX(mode >> 3) + RWX(mode);

/**
 * Linux's check for a regular file: pick ONE class (owner if uids match, else group if gids match, else other),
 * test only that class's bit; if denied, CAP_DAC_OVERRIDE grants read and write, and execute only when
 * at least one x bit is set somewhere.
 */
export function checkAccess(c: Cred, f: FileMeta, want: 'r' | 'w' | 'x'): AccessResult {
  const cls = c.uid === f.uid ? 'owner' : c.gid === f.gid ? 'group' : 'other';
  const shift = cls === 'owner' ? 6 : cls === 'group' ? 3 : 0;
  const bits = (f.mode >> shift) & 7;
  const bit = want === 'r' ? 4 : want === 'w' ? 2 : 1;
  const word = want === 'r' ? 'read' : want === 'w' ? 'write' : 'execute';
  if (bits & bit) return { allowed: true, cls, bitsUsed: RWX(bits), byCap: false, reason: `The caller is in class "${cls}", whose bits are ${RWX(bits)}: ${word} is allowed.` };
  const capOk = c.capDacOverride && (want !== 'x' || (f.mode & 0o111) !== 0);
  if (capOk) return { allowed: true, cls, bitsUsed: RWX(bits), byCap: true, reason: `Class "${cls}" has ${RWX(bits)}, which denies ${word}, but the caller holds CAP_DAC_OVERRIDE, which bypasses the mode bits.` };
  return { allowed: false, cls, bitsUsed: RWX(bits), byCap: false, reason: `The caller is in class "${cls}", whose bits are ${RWX(bits)}: no ${word} permission.${cls === 'owner' && ((f.mode >> 3) & bit || f.mode & bit) ? ' (Group or other would allow it, but Linux checks only the first class that matches.)' : ''}${c.capDacOverride && want === 'x' ? ' CAP_DAC_OVERRIDE grants execute only if some x bit is set.' : ''}` };
}
