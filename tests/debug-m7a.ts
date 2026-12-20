import type { StrictRun } from './gcc';

// What each real-only debug program in this part of Module 7 must show (the lesson text relies on it).
export const DEBUG_M7A: Record<string, (r: StrictRun) => boolean> = {
  // realloc fails, v->data becomes NULL, and reading v.data[0] crashes (killed by SIGSEGV)
  'm7-dynarray': r => r.ok && r.diag === '' && r.status === null,
  // deleting the head value does nothing
  'm7-slist': r => r.ok && r.status === 0 && r.out.includes('after deleting 20: 10 30') && r.out.includes('after deleting 10: 10 30'),
  // only the forward link is fixed: the backward walk still finds 20
  'm7-dlist': r => r.ok && r.status === 0 && r.out.includes('forward: 10 30\n') && r.out.includes('backward: 30 20 10\n'),
};
