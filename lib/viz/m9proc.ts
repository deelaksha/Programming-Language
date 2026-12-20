// Model of the process tree for the m9-proctree lab: fork, exec, exit, wait, zombies and orphans.
// PIDs are example values (100, 101, ...); a real system hands out whatever numbers are free.

export type PState = 'running' | 'waiting' | 'zombie' | 'gone';
export interface PNode { pid: number; ppid: number; prog: string; state: PState; status?: string }
export interface ProcStep { procs: PNode[]; actor: number; call: string; ret?: string; note: string; tone?: 'ok' | 'warn' | 'err'; changed: number[] }

export type ProcScenario = 'forkwait' | 'nowait' | 'exec' | 'orphan' | 'forkloop' | 'pipeline';
export interface ProcParams { children: number; code: number; prog: string; progExists: boolean; loops: number; left: string; right: string }
export const PROC_DEFAULTS: ProcParams = { children: 2, code: 7, prog: '/bin/echo', progExists: true, loops: 2, left: 'ls', right: 'wc -l' };

export const PROC_SCENARIOS: { id: ProcScenario; label: string }[] = [
  { id: 'forkwait', label: 'fork, exit, wait' },
  { id: 'nowait', label: 'Parent forgets to wait (zombies)' },
  { id: 'exec', label: 'fork + exec' },
  { id: 'orphan', label: 'Parent exits first (orphan)' },
  { id: 'forkloop', label: 'fork in a loop without exit' },
  { id: 'pipeline', label: 'Shell runs a | b' },
];

const INIT = 1, SHELL = 90, PROG = 100;

class Tree {
  procs: PNode[] = [
    { pid: INIT, ppid: 0, prog: 'init (systemd)', state: 'running' },
    { pid: SHELL, ppid: INIT, prog: 'bash', state: 'waiting' },
  ];
  steps: ProcStep[] = [];
  next = PROG;
  get(pid: number) { return this.procs.find(p => p.pid === pid)!; }
  spawn(ppid: number, prog: string): number { const pid = this.next++; this.procs.push({ pid, ppid, prog, state: 'running' }); return pid; }
  push(actor: number, call: string, note: string, opt: { ret?: string; tone?: ProcStep['tone']; changed?: number[] } = {}) {
    this.steps.push({ procs: this.procs.map(p => ({ ...p })), actor, call, note, ret: opt.ret, tone: opt.tone, changed: opt.changed ?? [actor] });
  }
  exit(pid: number, code: number, how = `exit(${code})`) {
    const p = this.get(pid); p.state = 'zombie'; p.status = `exited, status ${code}`;
    const orphans = this.procs.filter(c => c.ppid === pid && c.state !== 'gone');
    orphans.forEach(c => { c.ppid = INIT; });
    const parent = this.get(p.ppid);
    this.push(pid, how, `Process ${pid} ended. Its memory and open files are released, but the kernel keeps a small entry (PID + exit status) so the parent can collect it: ${pid} is now a ZOMBIE ("<defunct>" in ps) until ${parent.pid} (${parent.prog}) calls wait.${orphans.length ? ` Its children ${orphans.map(c => c.pid).join(', ')} lost their parent and were re-parented to PID 1, which will reap them.` : ''} The kernel also sends SIGCHLD to ${parent.pid}.`, { tone: 'warn', changed: [pid, ...orphans.map(c => c.pid)] });
  }
  reap(parent: number, pid: number, call = `waitpid(${pid}, &status, 0)`) {
    const c = this.get(pid); const st = c.status; c.state = 'gone';
    const p = this.get(parent); if (p.state === 'waiting') p.state = 'running';
    this.push(parent, call, `wait returned ${pid} and filled in status (${st}): WIFEXITED/WEXITSTATUS or WIFSIGNALED/WTERMSIG decode it. Now the zombie entry is removed and PID ${pid} can be reused.`, { ret: String(pid), tone: 'ok', changed: [parent, pid] });
  }
}

export function traceProc(sc: ProcScenario, prm: ProcParams = PROC_DEFAULTS): ProcStep[] {
  const t = new Tree();
  const n = Math.max(1, Math.min(4, Math.trunc(prm.children) || 1));
  const code = Math.max(0, Math.min(255, Math.trunc(prm.code) || 0));

  if (sc === 'pipeline') {
    const sh = SHELL; t.get(sh).state = 'running';
    const [l, r] = [prm.left.trim() || 'ls', prm.right.trim() || 'wc -l'];
    t.push(sh, `read the line "${l} | ${r}"`, 'The shell parses the line: two commands joined by |. It needs one pipe and one child per command.');
    t.push(sh, 'pipe(p)', 'pipe creates a kernel buffer with a read end p[0] and a write end p[1], both open in the shell for now.', { ret: '0' });
    const a = t.spawn(sh, 'bash (copy)');
    t.push(sh, 'fork()', `Child ${a} is a copy of the shell, including both pipe ends. fork returned ${a} to the shell and 0 to the child.`, { ret: String(a), changed: [sh, a] });
    t.get(a).prog = l.split(/\s+/)[0];
    t.push(a, `dup2(p[1], 1); close(p[0]); close(p[1]); execvp("${l.split(/\s+/)[0]}", ...)`, `Child ${a} points its stdout (fd 1) at the pipe, closes the original pipe fds, and replaces its program with ${l}. Same PID, new program; ${l} writes to "stdout" without knowing it is a pipe.`, { changed: [a] });
    const b = t.spawn(sh, 'bash (copy)');
    t.push(sh, 'fork()', `Second child ${b}, again a copy of the shell with both pipe ends.`, { ret: String(b), changed: [sh, b] });
    t.get(b).prog = r.split(/\s+/)[0];
    t.push(b, `dup2(p[0], 0); close(p[0]); close(p[1]); execvp("${r.split(/\s+/)[0]}", ...)`, `Child ${b} reads its stdin (fd 0) from the pipe, then becomes ${r}.`, { changed: [b] });
    t.push(sh, 'close(p[0]); close(p[1])', 'The shell closes its own copies of both pipe ends. This is essential: if the shell kept p[1] open, the reader would never see end of file and would wait forever.');
    t.get(sh).state = 'waiting';
    t.push(sh, `waitpid(${a}, ...)`, `The shell sleeps in waitpid until the children end. Both commands run at the same time, connected by the pipe.`, { changed: [sh] });
    t.exit(a, 0);
    t.push(b, 'read(0, ...) returns 0', `${l} exited, so the last write end is closed. Once ${r} has read everything, read returns 0 (end of file), so it prints its result and finishes.`, { changed: [b] });
    t.reap(sh, a);
    t.get(sh).state = 'waiting';
    t.exit(b, 0);
    t.reap(sh, b, `waitpid(${b}, &status, 0)`);
    t.push(sh, 'print the prompt', 'Both children are reaped; the pipeline\'s exit status is the status of the last command. The shell prints the next prompt.', { tone: 'ok' });
    return t.steps;
  }

  const prog = t.spawn(SHELL, './demo');
  t.push(SHELL, 'fork() + execve("./demo")', `The shell (PID ${SHELL}) started our program as process ${prog} and waits for it. Every process has exactly one parent; PID 1 is the ancestor of all.`, { ret: String(prog), changed: [prog] });

  if (sc === 'forkloop') {
    const k = Math.max(1, Math.min(3, Math.trunc(prm.loops) || 1));
    for (let i = 0; i < k; i++) {
      const alive = t.procs.filter(p => p.prog === './demo' && p.state === 'running').map(p => p.pid);
      for (const p of alive) {
        const c = t.spawn(p, './demo');
        t.push(p, `fork()   [i = ${i}]`, `Process ${p} reaches fork() with i = ${i} and makes child ${c}. The child continues from the same point: it ALSO goes round the loop, because nothing tells it to stop.`, { ret: String(c), changed: [p, c] });
      }
    }
    const total = t.procs.filter(p => p.prog === './demo').length;
    t.push(prog, 'loop ends', `${k} loop iteration(s) and no exit() in the child gave ${total} processes = 2^${k}, not ${k + 1}. Each fork doubles the number of processes running the loop. With i < 10 it would be 1024, which is how a "fork bomb" exhausts the PID limit (this sandbox allows 64).`, { tone: 'err', changed: t.procs.filter(p => p.prog === './demo').map(p => p.pid) });
    return t.steps;
  }

  if (sc === 'exec') {
    const c = t.spawn(prog, './demo');
    t.push(prog, 'fork()', `Child ${c} is an exact copy of ./demo (memory, open files, current position in the code). fork returns ${c} in the parent and 0 in the child: that is how the two copies know which one they are.`, { ret: `${c} / 0`, changed: [prog, c] });
    t.get(prog).state = 'waiting';
    t.push(prog, `waitpid(${c}, &status, 0)`, `The parent sleeps until child ${c} ends.`);
    if (prm.progExists) {
      t.get(c).prog = prm.prog || '/bin/echo';
      t.push(c, `execv("${prm.prog}", argv)`, `exec does NOT create a process. It throws away ${c}'s code and memory and loads ${prm.prog} into the same process: same PID ${c}, same parent, same open file descriptors. On success exec never returns.`, { changed: [c] });
      t.exit(c, 0);
      t.reap(prog, c);
    } else {
      t.push(c, `execv("${prm.prog}", argv)`, `The file ${prm.prog} does not exist: execv returns -1 with errno ENOENT, and the child is still running ./demo. The code after exec runs, so it must not continue as if it were the parent.`, { ret: '-1 (ENOENT)', tone: 'err', changed: [c] });
      t.exit(c, 127, '_exit(127)');
      t.reap(prog, c);
    }
    t.exit(prog, 0, 'return 0 from main');
    t.reap(SHELL, prog);
    return t.steps;
  }

  if (sc === 'orphan') {
    const c = t.spawn(prog, './demo');
    t.push(prog, 'fork()', `Child ${c} is created; its parent is ${prog}.`, { ret: String(c), changed: [prog, c] });
    t.exit(prog, 0, 'return 0 from main');
    t.reap(SHELL, prog);
    t.push(c, 'getppid()', `The child is still running, but its parent is gone. getppid() now returns 1 (on systems with a "subreaper", such as some service managers, it is that process instead).`, { ret: '1', tone: 'warn', changed: [c] });
    t.exit(c, code);
    t.reap(INIT, c, 'init: wait()');
    return t.steps;
  }

  // forkwait / nowait
  const kids: number[] = [];
  for (let i = 0; i < n; i++) {
    const c = t.spawn(prog, './demo');
    kids.push(c);
    t.push(prog, `fork()   [child ${i + 1}]`, `fork returned ${c} to the parent and 0 to the new child. Both continue from the same line; the child sees 0 and takes the "if (pid == 0)" branch.`, { ret: `${c} / 0`, changed: [prog, c] });
  }
  kids.forEach((c, i) => t.exit(c, (code + i) % 256));
  if (sc === 'forkwait') {
    t.get(prog).state = 'waiting';
    kids.forEach(c => t.reap(prog, c));
    t.push(prog, 'wait(NULL)', 'No children are left: wait returns -1 with errno ECHILD.', { ret: '-1 (ECHILD)', changed: [prog] });
  } else {
    t.push(prog, '(busy, never calls wait)', `The parent keeps running without calling wait. The children are finished, but their zombie entries stay because nobody collected their status. A long-running server that does this leaks one entry per child until it hits the process limit.`, { tone: 'err', changed: kids });
  }
  t.exit(prog, 0, 'return 0 from main');
  if (sc === 'nowait') kids.forEach(c => t.reap(INIT, c, 'init: wait()'));
  t.reap(SHELL, prog);
  return t.steps;
}

/** Children of a pid that still exist (not yet reaped), in creation order. */
export function childrenOf(procs: PNode[], pid: number) {
  return procs.filter(p => p.ppid === pid && p.state !== 'gone' && p.pid !== pid);
}
