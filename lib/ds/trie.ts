// Step generator for the trie (prefix tree) lab. Node 0 is the root; each edge is one character.
import { DsStep, Rec, deep } from './oplab';

export interface TNode { id: number; parent: number | null; ch: string; kids: Record<string, number>; end: boolean }
export interface TrieS { nodes: TNode[]; cur: number | null; path: number[]; found: string[]; word: string; pos: number }
export type TrieOp = { kind: 'insert' | 'search' | 'prefix'; word: string };

export const newTrie = (words: string[] = []): TrieS => {
  let s: TrieS = { nodes: [{ id: 0, parent: null, ch: '', kids: {}, end: false }], cur: null, path: [], found: [], word: '', pos: 0 };
  for (const w of words) { const st = traceTrie(s, { kind: 'insert', word: w }); s = st[st.length - 1].s; }
  return { ...s, cur: null, path: [], found: [], word: '', pos: 0 };
};

export const wordOf = (s: TrieS, id: number) => { let w = ''; for (let n: TNode | null = s.nodes[id]; n && n.parent !== null; n = s.nodes[n.parent]) w = n.ch + w; return w; };

export function traceTrie(s0: TrieS, op: TrieOp): DsStep<TrieS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  const w = op.word;
  s.cur = 0; s.path = [0]; s.found = []; s.word = w; s.pos = 0;
  const verb = op.kind === 'prefix' ? `words starting with "${w}"` : `${op.kind}("${w}")`;
  R.step(`${verb}: start at the root.`, { hl: [0] });
  for (let i = 0; i < w.length; i++) {
    const c = w[i]; const node: TNode = s.nodes[s.cur!];
    s.pos = i + 1;
    if (node.kids[c] === undefined) {
      if (op.kind !== 'insert') {
        s.cur = null;
        R.step(`No edge '${c}' from here: ${op.kind === 'search' ? `"${w}" is not in the trie` : `no word starts with "${w}"`}. Only ${i} character(s) matched.`, { tone: 'warn', hl: [node.id] });
        return R.steps;
      }
      const id = s.nodes.length;
      s.nodes.push({ id, parent: node.id, ch: c, kids: {}, end: false });
      node.kids[c] = id;
      s.cur = id; s.path.push(id);
      R.step(`No edge '${c}' yet: create a new node and link it as the '${c}' child.`, { hl: [id] });
    } else {
      const next = node.kids[c]; s.cur = next; s.path.push(next);
      R.step(`Follow the existing edge '${c}'.${op.kind === 'insert' ? ' The prefix is shared, so no new node is needed.' : ''}`, { hl: [s.cur] });
    }
  }
  const end = s.nodes[s.cur!];
  if (op.kind === 'insert') {
    if (end.end) R.step(`"${w}" was already marked as a word: nothing changes.`, { tone: 'warn', hl: [end.id] });
    else { end.end = true; R.step(`Mark this node end-of-word: "${w}" is now stored.`, { tone: 'ok', hl: [end.id] }); }
  } else if (op.kind === 'search') {
    R.step(end.end ? `All ${w.length} characters matched and the node is marked end-of-word: "${w}" is present.`
      : `All characters matched, but the node is not marked end-of-word: "${w}" is only a prefix of other words, not a stored word.`, { tone: end.end ? 'ok' : 'warn', hl: [end.id] });
  } else {
    R.step(`The prefix "${w}" leads here. Every word below this node starts with it: walk the subtree (depth-first).`, { hl: [end.id] });
    const walk = (id: number) => {
      const n = s.nodes[id];
      if (n.end) { s.found.push(wordOf(s, id)); s.cur = id; R.step(`End-of-word node: "${wordOf(s, id)}".`, { hl: [id] }); }
      for (const k of Object.keys(n.kids).sort()) walk(n.kids[k]);
    };
    walk(end.id);
    s.cur = end.id;
    R.step(s.found.length ? `${s.found.length} word(s) start with "${w}": ${s.found.join(', ')}.` : `No stored word starts with "${w}".`, { tone: s.found.length ? 'ok' : 'warn', hl: [end.id] });
  }
  return R.steps;
}
