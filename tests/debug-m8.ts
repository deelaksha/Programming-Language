import type { StrictRun } from './gcc';

// What each real-only debug program in module 8 must show (the lesson text relies on it).
export const DEBUG_M8: Record<string, (r: StrictRun) => boolean> = {
  // strstr finds "ro" inside "root=": a rw command line is reported as read-only
  'm8-linux-boot': r => r.ok && r.status === 0 && r.out.includes('read-only'),
  // reading a kernel-half address from user mode: killed by SIGSEGV after the first line
  'm8-privilege': r => r.ok && r.status === null && r.out.includes('reading jiffies at'),
  // the child keeps looping and forking: 7 workers instead of 3
  'm8-process': r => r.ok && r.status === 0 && (r.out.match(/^worker /gm) ?? []).length === 7,
  // children that are never waited for stay zombies
  'm8-task-struct': r => r.ok && r.status === 0 && r.out.includes('zombie children: 3'),
  // nice(-10) fails without CAP_SYS_NICE and the program does not notice
  'm8-sched': r => r.ok && r.out.trim() === 'nice is now 0',
  // CPU numbers start at 0: CPU_SET(ncpus) selects no existing CPU
  'm8-affinity': r => r.ok && /pin to CPU \d+ failed: Invalid argument/.test(r.out),
  // stale errno from the failed fopen
  'm8-syscall': r => r.ok && r.out.includes('write failed: No such file or directory'),
  // 5000 / 4096 = 1 page: memset runs into the guard page
  'm8-paging': r => r.ok && r.status === null && r.out.includes('mapped 1 usable page(s) for 5000 bytes'),
  // the child's write goes to its own copy-on-write page
  'm8-cow': r => r.ok && r.out.includes('child: result = 42') && r.out.includes('parent: result = 0'),
  // descriptor leak hits RLIMIT_NOFILE = 32
  'm8-vfs': r => r.ok && r.out.includes('Too many open files') && r.out.includes('gave up after 29 requests'),
  // /proc files report size 0
  'm8-devfiles': r => r.ok && r.out.includes('is 0 bytes') && r.out.includes('read 0 bytes'),
  // chmod(path, 644) in decimal = 01204
  'm8-perms': r => r.ok && r.out.includes('mode is now 1204') && r.out.includes('Permission denied'),
  // atol("max") = 0
  'm8-namespaces': r => r.ok && r.out.includes('memory limit 0 bytes'),
};
