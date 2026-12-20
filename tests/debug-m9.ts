import type { StrictRun } from './gcc';

const count = (s: string, sub: string) => s.split(sub).length - 1;

// What each real-only debug program in module 9 must show (the lesson text relies on it).
export const DEBUG_M9: Record<string, (r: StrictRun) => boolean> = {
  // the copy is 16 bytes: the last write sends 4 stale bytes
  'm9-fileio': r => r.ok && r.status === 0 && r.out.includes('source: 12 bytes, copy: 16 bytes'),
  // children fall back into the loop: 3 worker lines, 4 processes finish
  'm9-fork': r => r.ok && r.status === 0 && count(r.out, 'worker') === 3 && count(r.out, 'process finished') === 4,
  // line 1 was still buffered when fd 1 was switched, so it lands in the log file
  'm9-dup': r => r.ok && r.status === 0 && /log file contains:\n1\. report starts\n2\. this line belongs/.test(r.out) && !r.out.startsWith('1.'),
  // the parent keeps a write end open: no EOF, killed by SIGALRM
  'm9-pipes': r => r.ok && r.status === null && r.out.includes('parent got 4 bytes') && !r.out.includes('end of file'),
  // no ftruncate: touching the 0-byte object raises SIGBUS
  'm9-shm-mq': r => r.ok && r.status === null && r.out.includes('mmap returned a valid address') && !r.out.includes('counter ='),
  // three SIGUSR1 while blocked merge into one delivery
  'm9-signals': r => r.ok && r.status === 0 && r.out.includes('jobs counted by the handler: 1'),
  // use after munmap: SIGSEGV
  'm9-mmap': r => r.ok && r.status === null && r.out.includes('got a pointer back') && !r.out.includes('greeting:'),
  // F_SETFL with only O_NONBLOCK cleared O_APPEND
  'm9-ioctl-fcntl': r => r.ok && r.status === 0 && r.out.includes('O_APPEND is now off') && r.out.includes('file contains:\nLINE 2\n'),
  // main returns before the worker prints
  'm9-pthreads': r => r.ok && r.status === 0 && r.out.includes('returning from main') && !r.out.includes('report saved'),
  // relocking the mutex after the early return hangs until SIGALRM
  'm9-sync': r => r.ok && r.status === null && r.out.includes('withdraw 500: -1') && !r.out.includes('withdraw 30'),
  // broken check-then-set lock: total is at most 80000 (usually less; tolerant on purpose)
  'm9-atomics': r => { const m = /total = (\d+), expected 80000/.exec(r.out); return r.ok && r.status === 0 && !!m && Number(m[1]) <= 80000; },
  // unprotected count++: the count is at most 200000 (usually less; tolerant on purpose)
  'm9-races': r => { const m = /count = (\d+) \(expected 200000\)/.exec(r.out); return r.ok && r.status === 0 && !!m && Number(m[1]) <= 200000 && r.out.includes('final count is <= 200000: yes'); },
  // at -O0 the plain-int flag happens to work (the lesson explains -O2)
  'm9-ordering': r => r.ok && r.status === 0 && r.out.trim() === 'data = 42',
  // EAGAIN treated as fatal
  'm9-nonblock': r => r.ok && r.status === 1 && r.out.includes('read failed: Resource temporarily unavailable'),
  // edge-triggered: one event, then timeouts with 6 bytes left
  'm9-epoll': r => r.ok && r.status === 0 && r.out.includes('round 1: event, read 4 bytes') && r.out.includes('round 2: epoll_wait timed out') && r.out.includes('bytes still in the pipe: 6'),
  // the stale socket file makes the second bind fail
  'm9-unix-sockets': r => r.ok && r.status === 0 && r.out.includes('bind failed: Address already in use'),
  // RTM_GETLINK without NLM_F_DUMP: NLMSG_ERROR (type 2)
  'm9-netlink-dbus': r => r.ok && r.status === 0 && r.out.includes('message type 2') && /NLMSG_ERROR: error = -\d+/.test(r.out),
  // the shell keeps the pipe open: sort never finishes before SIGALRM
  'm9-minishell': r => r.ok && r.status === null && r.out.includes('printf finished') && !r.out.includes('sort finished'),
  // EOF never closed: the same fd is reported 1000 times
  'm9-evserver': r => r.ok && r.status === 0 && r.out.includes('epoll_wait returned 1000 times; 999 of them were the same end-of-file'),
};
