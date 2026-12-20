import type { StrictRun } from './gcc';

// What each real-only debug program in this part of Module 7 must show (the lesson text relies on it).
export const DEBUG_M7B: Record<string, (r: StrictRun) => boolean> = {
  // signed char makes "été" hash negative: index -4, caught by the range check
  'm7-hash': r => r.ok && r.diag === '' && r.status === 1 && r.out.includes('key 3 -> bucket -4') && r.out.includes('out of range'),
  // height() without a NULL base case dereferences NULL on a one-child node: SIGSEGV
  'm7-bintree': r => r.ok && r.diag === '' && r.status === null,
  // insert assigns to its copy of root: the tree stays empty
  'm7-bst': r => r.ok && r.diag === '' && r.status === 0 && r.out.trim() === 'nodes in tree: 0',
  // heights updated in the wrong order: an unneeded LL rotation at 20 and height 6 for 5 keys
  'm7-avl': r => r.ok && r.diag === '' && r.status === 0 && r.out.includes('LL at 20') && r.out.includes('height 6 for 5 keys'),
  // search ignores is_end: the prefixes "car" and "do" are reported as found
  'm7-trie': r => r.ok && r.diag === '' && r.status === 0 && r.out.includes('car  found') && r.out.includes('do   found') && r.out.includes('cat  not found'),
};
