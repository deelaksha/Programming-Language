// Model of the three kernel tables behind file descriptors, for the m9-fds lab:
//   per-process fd table  ->  open file descriptions (offset, flags)  ->  files / pipes / terminal.
// A small script language drives it, one system call per line. It is a teaching model: the
// rules follow Linux, but pipes are tiny (PIPE_CAP bytes instead of 64 KiB) and a call that
// would block is reported and skipped instead of putting the process to sleep.

export const PIPE_CAP = 16;
export const FIRST_PID = 100;

export interface FileObj { kind: 'file'; id: string; name: string; data: string }
export interface PipeObj { kind: 'pipe'; id: string; n: number; buf: string }
export interface TtyObj { kind: 'tty'; id: string; out: string }
export type FdObj = FileObj | PipeObj | TtyObj;

export interface Ofd {
  id: number; obj: string; end?: 'r' | 'w'; mode: 'r' | 'w' | 'rw';
  offset: number; append: boolean; nonblock: boolean;
}
export interface FdEntry { ofd: number; cloexec: boolean }
export interface Proc { pid: number; ppid: number; prog: string; fds: (FdEntry | null)[]; state: 'running' | 'exited' | 'killed' }
export interface FdState { procs: Proc[]; ofds: Record<number, Ofd>; objs: Record<string, FdObj>; nextOfd: number; nextPipe: number }

export interface FdStep {
  line: number; text: string; pid: number; call: string; ret: string; note: string;
  tone?: 'ok' | 'warn' | 'err'; st: FdState;
  hl: { fds: [number, number][]; ofds: number[]; objs: string[] };
}

export function initialState(): FdState {
  return {
    procs: [{ pid: FIRST_PID, ppid: 1, prog: 'prog', state: 'running',
      fds: [{ ofd: 1, cloexec: false }, { ofd: 1, cloexec: false }, { ofd: 1, cloexec: false }] }],
    ofds: { 1: { id: 1, obj: 'tty', mode: 'rw', offset: 0, append: false, nonblock: false } },
    objs: { tty: { kind: 'tty', id: 'tty', out: '' } },
    nextOfd: 2, nextPipe: 1,
  };
}

const clone = (s: FdState): FdState => JSON.parse(JSON.stringify(s));

/** How many fd-table entries (in live processes) point at each open file description. */
export function refCounts(s: FdState): Record<number, number> {
  const r: Record<number, number> = {};
  for (const p of s.procs) if (p.state === 'running') for (const e of p.fds) if (e) r[e.ofd] = (r[e.ofd] ?? 0) + 1;
  return r;
}

/** Readers and writers of a pipe: fd entries that refer to its read / write end. */
export function pipeEnds(s: FdState, pipeId: string) {
  const refs = refCounts(s);
  let readers = 0, writers = 0;
  for (const o of Object.values(s.ofds)) if (o.obj === pipeId) {
    if (o.end === 'r') readers += refs[o.id] ?? 0; else writers += refs[o.id] ?? 0;
  }
  return { readers, writers };
}

/** Drop open file descriptions nobody refers to any more (the kernel frees them on the last close). */
function gc(s: FdState): number[] {
  const refs = refCounts(s); const freed: number[] = [];
  for (const id of Object.keys(s.ofds).map(Number)) if (!refs[id]) { delete s.ofds[id]; freed.push(id); }
  return freed;
}

const lowestFree = (p: Proc) => { const i = p.fds.findIndex(e => e === null); return i < 0 ? p.fds.length : i; };
const show = (t: string) => JSON.stringify(t).slice(1, -1);

class ScriptError extends Error {}

/** Run a script. Each non-empty line is `[pid:] call args`. Returns one step per call. */
export function runFdScript(script: string): { steps: FdStep[]; error?: string } {
  let s = initialState();
  const steps: FdStep[] = [];
  const lines = script.split('\n');
  for (let ln = 0; ln < lines.length; ln++) {
    const raw = lines[ln].replace(/#.*$/, '').trim();
    if (!raw) continue;
    try {
      const st = clone(s);
      const r = exec(st, raw);
      s = st;
      steps.push({ line: ln + 1, text: raw, ...r, st: clone(st) });
    } catch (e) {
      return { steps, error: `line ${ln + 1}: ${(e as Error).message}` };
    }
  }
  return { steps };
}

type Res = Omit<FdStep, 'line' | 'text' | 'st'>;

function exec(s: FdState, raw: string): Res {
  let pid = FIRST_PID;
  let body = raw;
  const m = /^(\d+)\s*:\s*(.*)$/.exec(raw);
  if (m) { pid = Number(m[1]); body = m[2]; }
  const p = s.procs.find(x => x.pid === pid);
  if (!p) throw new ScriptError(`no process with pid ${pid}`);
  if (p.state !== 'running') throw new ScriptError(`process ${pid} has already ${p.state === 'exited' ? 'exited' : 'been killed'}`);
  const [cmd, ...args] = body.split(/\s+/);
  const hl: Res['hl'] = { fds: [], ofds: [], objs: [] };
  const num = (k: number, what: string) => {
    const v = Number(args[k]);
    if (args[k] === undefined || !Number.isInteger(v)) throw new ScriptError(`${cmd}: ${what} must be a whole number`);
    return v;
  };
  const entry = (fd: number) => (fd >= 0 && fd < p.fds.length ? p.fds[fd] : null);
  const ebadf = (fd: number, call: string): Res => ({ pid, call, ret: '-1 (EBADF)', tone: 'err', hl,
    note: `fd ${fd} is not open in process ${pid}: its fd table has no entry ${fd}, so the kernel rejects the call with EBADF ("bad file descriptor").` });
  const objName = (o: Ofd) => { const ob = s.objs[o.obj]; return ob.kind === 'file' ? ob.name : ob.kind === 'tty' ? 'the terminal' : `pipe ${ob.n} (${o.end === 'r' ? 'read end' : 'write end'})`; };

  switch (cmd) {
    case 'open': {
      const name = args[0];
      if (!name) throw new ScriptError('open: give a file name');
      const opts = args.slice(1);
      const mode = (opts.find(o => o === 'r' || o === 'w' || o === 'rw') ?? 'r') as Ofd['mode'];
      let f = Object.values(s.objs).find(o => o.kind === 'file' && o.name === name) as FileObj | undefined;
      const created = !f;
      if (!f) { f = { kind: 'file', id: 'f:' + name, name, data: '' }; s.objs[f.id] = f; }
      if (opts.includes('trunc') && mode !== 'r') f.data = '';
      const id = s.nextOfd++;
      s.ofds[id] = { id, obj: f.id, mode, offset: 0, append: opts.includes('append'), nonblock: opts.includes('nonblock') };
      const fd = lowestFree(p); p.fds[fd] = { ofd: id, cloexec: opts.includes('cloexec') };
      hl.fds.push([pid, fd]); hl.ofds.push(id); hl.objs.push(f.id);
      return { pid, call: `open("${name}", ${flagText(mode, opts)})`, ret: String(fd), hl,
        note: `${created ? `The file ${name} did not exist, so it was created. ` : ''}The kernel made a NEW open file description #${id} (offset 0, mode ${mode}${opts.includes('append') ? ', O_APPEND' : ''}) and put a pointer to it in the lowest free slot of the fd table: fd ${fd}. Every open() makes a new description with its own offset, even for a file that is already open.` };
    }
    case 'read': {
      const fd = num(0, 'the fd'); const n = num(1, 'the byte count');
      const e = entry(fd); if (!e) return ebadf(fd, `read(${fd}, buf, ${n})`);
      const o = s.ofds[e.ofd]; const ob = s.objs[o.obj];
      hl.fds.push([pid, fd]); hl.ofds.push(o.id); hl.objs.push(ob.id);
      const call = `read(${fd}, buf, ${n})`;
      if (o.mode === 'w' || o.end === 'w') return { pid, call, ret: '-1 (EBADF)', tone: 'err', hl, note: `fd ${fd} refers to ${objName(o)}, which was opened for writing only. Reading it fails with EBADF.` };
      if (ob.kind === 'file') {
        const got = ob.data.slice(o.offset, o.offset + n);
        const before = o.offset; o.offset += got.length;
        if (!got.length) return { pid, call, ret: '0', tone: 'warn', hl, note: `The offset (${before}) is already at the end of ${ob.name} (${ob.data.length} bytes), so read returns 0: end of file. A read never "wraps around"; to read again from the start, lseek back.` };
        return { pid, call, ret: `${got.length} "${show(got)}"`, hl, tone: got.length < n ? 'warn' : undefined,
          note: `read copied ${got.length} byte(s) starting at offset ${before} and moved the shared offset in description #${o.id} to ${o.offset}.${got.length < n ? ` Only ${got.length} of the ${n} requested bytes were left: a short read is normal, which is why real code loops.` : ''}` };
      }
      if (ob.kind === 'tty') return { pid, call, ret: '(waits)', tone: 'warn', hl, note: 'Reading the terminal waits until the user types a line and presses Enter. The model has no keyboard, so the call is skipped.' };
      const ends = pipeEnds(s, ob.id);
      if (ob.buf.length) {
        const got = ob.buf.slice(0, n); ob.buf = ob.buf.slice(got.length);
        return { pid, call, ret: `${got.length} "${show(got)}"`, hl, note: `read removed ${got.length} byte(s) from the front of pipe ${ob.n}. Pipe data is consumed: no other reader will see these bytes, and there is no offset to move back.` };
      }
      if (ends.writers === 0) return { pid, call, ret: '0', tone: 'ok', hl, note: `Pipe ${ob.n} is empty AND no fd anywhere refers to its write end any more (writers = 0). No more data can ever arrive, so read returns 0: end of file.` };
      if (o.nonblock) return { pid, call, ret: '-1 (EAGAIN)', tone: 'warn', hl, note: `Pipe ${ob.n} is empty but ${ends.writers} write end(s) are still open. The description is O_NONBLOCK, so instead of sleeping read fails at once with EAGAIN ("try again later").` };
      return { pid, call, ret: 'BLOCKS', tone: 'err', hl, note: `Pipe ${ob.n} is empty, and ${ends.writers} fd(s) still refer to its write end, so data might still come. A blocking read puts process ${pid} to sleep here until someone writes or the last write end is closed. If the only open write ends belong to processes that will never write (often the reader itself!), it sleeps forever. The model skips the call so you can continue.` };
    }
    case 'write': {
      const fd = num(0, 'the fd');
      const text = body.replace(/^write\s+\S+\s?/, '').replace(/\\n/g, '\n');
      const e = entry(fd); if (!e) return ebadf(fd, `write(${fd}, "${show(text)}", ${text.length})`);
      const o = s.ofds[e.ofd]; const ob = s.objs[o.obj];
      hl.fds.push([pid, fd]); hl.ofds.push(o.id); hl.objs.push(ob.id);
      const call = `write(${fd}, "${show(text)}", ${text.length})`;
      if (o.mode === 'r' || o.end === 'r') return { pid, call, ret: '-1 (EBADF)', tone: 'err', hl, note: `fd ${fd} refers to ${objName(o)}, which is open for reading only.` };
      if (ob.kind === 'tty') { ob.out += text; return { pid, call, ret: String(text.length), hl, note: `The bytes go to the terminal. fd ${fd} → description #${o.id} → the terminal device.` }; }
      if (ob.kind === 'file') {
        if (o.append) o.offset = ob.data.length;
        const at = o.offset;
        const pad = at > ob.data.length ? '\0'.repeat(at - ob.data.length) : '';
        ob.data = ob.data.slice(0, at) + pad + text + ob.data.slice(at + text.length);
        o.offset = at + text.length;
        return { pid, call, ret: String(text.length), hl,
          note: `${o.append ? `O_APPEND: the kernel first moved the offset to the end of the file (${at}), atomically with the write. ` : ''}Wrote ${text.length} byte(s) at offset ${at} of ${ob.name}; the offset in description #${o.id} is now ${o.offset}. Every fd that shares description #${o.id} sees this new offset.` };
      }
      const ends = pipeEnds(s, ob.id);
      if (ends.readers === 0) {
        p.state = 'killed'; const freed = gc(s);
        return { pid, call, ret: '-1 (EPIPE) + SIGPIPE', tone: 'err', hl,
          note: `No fd refers to the read end of pipe ${ob.n} (readers = 0): nobody can ever read this data. The kernel sends SIGPIPE to process ${pid}; its default action terminates the process (a program that ignores SIGPIPE gets -1 with errno EPIPE instead). Its descriptors are closed${freed.length ? `, freeing description(s) ${freed.map(x => '#' + x).join(', ')}` : ''}.` };
      }
      const space = PIPE_CAP - ob.buf.length;
      if (space >= text.length) { ob.buf += text; return { pid, call, ret: String(text.length), hl, note: `The ${text.length} byte(s) were appended to pipe ${ob.n}'s buffer (${ob.buf.length} of ${PIPE_CAP} bytes now used in this model). They wait there until a reader takes them.` }; }
      if (o.nonblock) {
        if (space === 0) return { pid, call, ret: '-1 (EAGAIN)', tone: 'warn', hl, note: `Pipe ${ob.n} is full and the write end is O_NONBLOCK, so write fails at once with EAGAIN instead of sleeping.` };
        ob.buf += text.slice(0, space);
        return { pid, call, ret: String(space), tone: 'warn', hl, note: `Only ${space} byte(s) fit. A non-blocking write returns that partial count; the caller must keep the rest and retry later.` };
      }
      ob.buf += text.slice(0, space);
      return { pid, call, ret: 'BLOCKS', tone: 'err', hl, note: `Pipe ${ob.n} has room for only ${space} byte(s). A blocking write copies what fits and then sleeps until a reader makes room. Nobody is reading in this script, so process ${pid} would stay asleep. The model skips the rest.` };
    }
    case 'lseek': {
      const fd = num(0, 'the fd'); const off = num(1, 'the offset'); const wh = args[2] ?? 'set';
      const call = `lseek(${fd}, ${off}, SEEK_${wh.toUpperCase()})`;
      const e = entry(fd); if (!e) return ebadf(fd, call);
      const o = s.ofds[e.ofd]; const ob = s.objs[o.obj];
      hl.fds.push([pid, fd]); hl.ofds.push(o.id); hl.objs.push(ob.id);
      if (ob.kind !== 'file') return { pid, call, ret: '-1 (ESPIPE)', tone: 'err', hl, note: `${objName(o)} is a stream with no position: lseek fails with ESPIPE ("illegal seek").` };
      const base = wh === 'cur' ? o.offset : wh === 'end' ? ob.data.length : 0;
      if (!['set', 'cur', 'end'].includes(wh)) throw new ScriptError('lseek: whence is set, cur or end');
      if (base + off < 0) return { pid, call, ret: '-1 (EINVAL)', tone: 'err', hl, note: 'The resulting offset would be negative: EINVAL.' };
      o.offset = base + off;
      return { pid, call, ret: String(o.offset), hl, note: `Only the number in description #${o.id} changes (now ${o.offset}); no data is read or written. Seeking past the end is allowed: a later write there leaves a gap of zero bytes (a "hole").` };
    }
    case 'dup': {
      const fd = num(0, 'the fd'); const e = entry(fd); if (!e) return ebadf(fd, `dup(${fd})`);
      const nfd = lowestFree(p); p.fds[nfd] = { ofd: e.ofd, cloexec: false };
      hl.fds.push([pid, fd], [pid, nfd]); hl.ofds.push(e.ofd);
      return { pid, call: `dup(${fd})`, ret: String(nfd), hl, note: `dup copied the pointer in slot ${fd} into the lowest free slot, ${nfd}. Both now point at the SAME description #${e.ofd}: one offset, one set of status flags. No new description was created. (The copy's FD_CLOEXEC flag starts cleared.)` };
    }
    case 'dup2': {
      const a = num(0, 'the old fd'); const b = num(1, 'the new fd'); const e = entry(a);
      if (!e) return ebadf(a, `dup2(${a}, ${b})`);
      if (b < 0 || b > 63) throw new ScriptError('dup2: the new fd must be between 0 and 63');
      hl.fds.push([pid, a], [pid, b]); hl.ofds.push(e.ofd);
      if (a === b) return { pid, call: `dup2(${a}, ${b})`, ret: String(b), hl, note: 'Both numbers are the same: dup2 does nothing and returns the fd.' };
      const old = entry(b);
      while (p.fds.length <= b) p.fds.push(null);
      p.fds[b] = { ofd: e.ofd, cloexec: false };
      const freed = gc(s);
      return { pid, call: `dup2(${a}, ${b})`, ret: String(b), hl,
        note: `${old ? `fd ${b} was open (description #${old.ofd}), so dup2 closed it first${freed.length ? ` — that was the last reference, so #${old.ofd} was freed` : ''}. ` : ''}Now fd ${b} points at description #${e.ofd}, the same one as fd ${a}. Code that writes to fd ${b} without knowing anything about it now reaches ${objName(s.ofds[e.ofd])}. This is how a shell redirects.` };
    }
    case 'close': {
      const fd = num(0, 'the fd'); const e = entry(fd); if (!e) return ebadf(fd, `close(${fd})`);
      p.fds[fd] = null; hl.fds.push([pid, fd]); hl.ofds.push(e.ofd);
      const freed = gc(s);
      const tail = freed.includes(e.ofd) ? ` That was the last reference to description #${e.ofd}, so the kernel freed it.` : ` Description #${e.ofd} is still referenced elsewhere (${refCounts(s)[e.ofd]} more), so it stays.`;
      let pipeNote = '';
      for (const o of Object.values(s.objs)) if (o.kind === 'pipe') {
        const en = pipeEnds(s, o.id);
        if (freed.includes(e.ofd) && en.writers === 0 && en.readers > 0) pipeNote = ` Pipe ${o.n} now has no writers: a reader that finds it empty will get end of file (0).`;
      }
      return { pid, call: `close(${fd})`, ret: '0', hl, note: `Slot ${fd} in process ${pid}'s table is empty again and can be reused by the next open/dup.${tail}${pipeNote}` };
    }
    case 'pipe': {
      const n = s.nextPipe++; const id = 'p' + n;
      s.objs[id] = { kind: 'pipe', id, n, buf: '' };
      const r = s.nextOfd++, w = s.nextOfd++;
      s.ofds[r] = { id: r, obj: id, end: 'r', mode: 'r', offset: 0, append: false, nonblock: false };
      s.ofds[w] = { id: w, obj: id, end: 'w', mode: 'w', offset: 0, append: false, nonblock: false };
      const fr = lowestFree(p); p.fds[fr] = { ofd: r, cloexec: false };
      const fw = lowestFree(p); p.fds[fw] = { ofd: w, cloexec: false };
      hl.fds.push([pid, fr], [pid, fw]); hl.ofds.push(r, w); hl.objs.push(id);
      return { pid, call: 'pipe(p)', ret: `0, p = {${fr}, ${fw}}`, hl, note: `The kernel created pipe ${n}: a buffer inside the kernel with two ends. p[0] = fd ${fr} is the read end (description #${r}), p[1] = fd ${fw} the write end (#${w}). Bytes written to ${fw} come out of ${fr}, first in, first out.` };
    }
    case 'fork': {
      const cpid = Math.max(...s.procs.map(x => x.pid)) + 1;
      const child: Proc = { pid: cpid, ppid: pid, prog: p.prog, state: 'running', fds: p.fds.map(e => (e ? { ...e } : null)) };
      s.procs.push(child);
      p.fds.forEach((e, k) => { if (e) { hl.fds.push([pid, k], [cpid, k]); hl.ofds.push(e.ofd); } });
      return { pid, call: 'fork()', ret: `${cpid} in the parent, 0 in the child`, hl, note: `fork created process ${cpid} with a COPY of ${pid}'s fd table. The copies point at the same descriptions, so parent and child share offsets and flags, and every pipe end now has one more reference. To run a call in the child, start a line with "${cpid}:".` };
    }
    case 'nonblock': {
      const fd = num(0, 'the fd'); const e = entry(fd); if (!e) return ebadf(fd, `fcntl(${fd}, F_SETFL, flags | O_NONBLOCK)`);
      const o = s.ofds[e.ofd]; o.nonblock = true; hl.fds.push([pid, fd]); hl.ofds.push(o.id);
      return { pid, call: `fcntl(${fd}, F_SETFL, flags | O_NONBLOCK)`, ret: '0', hl, note: `O_NONBLOCK is a file STATUS flag: it lives in description #${o.id}, not in the fd table. Every fd (in any process) that shares #${o.id} is now non-blocking too.` };
    }
    case 'cloexec': {
      const fd = num(0, 'the fd'); const e = entry(fd); if (!e) return ebadf(fd, `fcntl(${fd}, F_SETFD, FD_CLOEXEC)`);
      e.cloexec = true; hl.fds.push([pid, fd]);
      return { pid, call: `fcntl(${fd}, F_SETFD, FD_CLOEXEC)`, ret: '0', hl, note: `FD_CLOEXEC is a DESCRIPTOR flag: it is stored in slot ${fd} of process ${pid}'s own table, not in the shared description. exec will close this fd; other fds sharing description #${e.ofd} are not affected.` };
    }
    case 'exec': {
      const prog = args[0] ?? 'prog';
      const closed: number[] = [];
      p.fds.forEach((e, k) => { if (e?.cloexec) { closed.push(k); p.fds[k] = null; } });
      p.prog = prog; const freed = gc(s);
      return { pid, call: `execve("${prog}", ...)`, ret: '(does not return)', hl, note: `Process ${pid} now runs ${prog}: new code, new memory, same PID and the SAME fd table, so ${prog} inherits every open fd${closed.length ? ` except ${closed.join(', ')}, which had FD_CLOEXEC and were closed` : ''}.${freed.length ? ` Freed description(s) ${freed.map(x => '#' + x).join(', ')}.` : ''} This is how a shell hands a redirected stdout to a program that knows nothing about it.` };
    }
    case 'exit': {
      p.state = 'exited'; const freed = gc(s);
      return { pid, call: 'exit(0)', ret: '(does not return)', hl, note: `Process ${pid} ended. The kernel closes every fd it still had open, exactly as if close() had been called on each.${freed.length ? ` Description(s) ${freed.map(x => '#' + x).join(', ')} lost their last reference and were freed.` : ''}` };
    }
    default:
      throw new ScriptError(`unknown call "${cmd}". Use open, read, write, lseek, dup, dup2, close, pipe, fork, nonblock, cloexec, exec or exit`);
  }
}

function flagText(mode: string, opts: string[]) {
  const f = [mode === 'r' ? 'O_RDONLY' : mode === 'w' ? 'O_WRONLY' : 'O_RDWR', 'O_CREAT'];
  if (opts.includes('trunc')) f.push('O_TRUNC');
  if (opts.includes('append')) f.push('O_APPEND');
  if (opts.includes('nonblock')) f.push('O_NONBLOCK');
  if (opts.includes('cloexec')) f.push('O_CLOEXEC');
  return f.join(' | ');
}

export const FD_PRESETS: Record<string, { label: string; script: string }> = {
  offsets: { label: 'File offsets', script: `open notes.txt rw trunc
write 3 hello world\\n
read 3 5
lseek 3 0 set
read 3 5
read 3 100
close 3
read 3 1` },
  dup: { label: 'dup vs a second open', script: `open a.txt rw trunc
dup 3
write 3 AAAA
write 4 BBBB
open a.txt rw
write 5 xx
close 3
lseek 4 0 set
read 4 8` },
  redirect: { label: 'Redirect stdout with dup2', script: `write 1 on the terminal\\n
open out.txt w trunc
dup 1
dup2 3 1
close 3
write 1 into the file\\n
dup2 4 1
close 4
write 1 back on the terminal\\n` },
  fork: { label: 'fork shares the offset', script: `open log.txt w trunc
fork
write 3 parent\\n
101: write 3 child\\n
101: exit
write 3 parent again\\n` },
  pipe: { label: 'Pipe: EOF when the writers close', script: `pipe
fork
close 4
101: close 3
101: write 4 hi
read 3 10
101: exit
read 3 10` },
  pipeleak: { label: 'Pipe: forgotten write end', script: `pipe
fork
101: close 3
101: write 4 ping
101: exit
read 3 10
read 3 10` },
  nonblock: { label: 'Pipe full, non-blocking', script: `pipe
nonblock 4
write 4 0123456789
write 4 abcdefghij
write 4 x
read 3 8
write 4 x
nonblock 3
read 3 100
read 3 100
close 3
write 4 z` },
  cloexec: { label: 'Close-on-exec', script: `open secret.key r
open data.txt w
cloexec 3
fork
101: exec worker
101: write 4 result\\n
101: read 3 10` },
  pipeline: { label: 'Shell: ls | wc', script: `pipe
fork
fork
101: dup2 4 1
101: close 3
101: close 4
101: exec ls
102: dup2 3 0
102: close 3
102: close 4
102: exec wc
close 3
close 4
101: write 1 a.c\\nb.c\\n
101: exit
102: read 0 100
102: read 0 100` },
};
