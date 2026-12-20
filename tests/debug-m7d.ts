import type { StrictRun } from './gcc';

// What each real-only debug program in module 7d must show (the lesson text relies on it).
export const DEBUG_M7D: Record<string, (r: StrictRun) => boolean> = {
  // no packed: sizeof is 8 and len picks up wire[4..7] = 00 aa bb cc
  'm7-structs': r => r.ok && r.status === 0 && r.out.trim() === 'sizeof h = 8, type = 1, len = 3434850816',
  // handlers[2] is NULL: the call is killed by a signal before "done"
  'm7-funcptr': r => r.ok && r.status === null && r.out.includes('show 1\nclear 2\n') && !r.out.includes('done'),
  // va_arg(ap, char): gcc warns and inserts a trap, the process dies (SIGILL)
  'm7-variadic': r => r.ok && /promoted to 'int' when passed through '\.\.\.'/.test(r.diag.replace(/[‘’]/g, "'")) && r.status === null && r.out === 'flags: ',
  // container_of with the wrong member reads cost and mtu
  'm7-containerof': r => r.ok && r.status === 0 && r.out.trim() === 'active port id=40 speed=9100',
  // missing break: falls through and repeats the link-down action
  'm7-statemachine': r => r.ok && /may fall through/.test(r.diag) && r.out.includes('after link_down: DOWN\n  link went down\nafter another link_down: DOWN'),
  // early return skips the put: one route leaks
  'm7-refcounting': r => r.ok && r.status === 0 && r.out.includes('live routes at exit: 1 (expected 0)'),
  // NULL from table_create is used: killed by SIGSEGV after the second "creating"
  'm7-api': r => r.ok && r.status === null && r.out.includes('creating table of 0') && (r.out.match(/ok\n/g) ?? []).length === 1,
  // sizeof pointer in memcmp: duplicate entry instead of a move
  'm7-mactable': r => r.ok && /sizeof-pointer-memaccess/.test(r.diag) && r.out.includes('entries: 2') && r.out.includes('0a on port 3'),
  // only the final node is checked: the /8 match is lost
  'm7-routetrie': r => r.ok && r.status === 0 && r.out.includes('10.1.2.3 -> eth3') && r.out.includes('10.1.9.9 -> no route'),
  // full ring looks empty: nothing is drained
  'm7-ifqueue': r => r.ok && r.status === 0 && r.out === 'link up, draining:\nend of drain\n',
};
