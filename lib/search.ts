// Site search over courses, lessons and reference entries. Pure functions, so the ranking is unit-tested
// (tests/search.test.ts). Learners type questions ("what is a pointer", "how do I print text") and symbols
// ("<<", "%d"), so the query is split into tokens, question words are dropped, everyday words are expanded
// to the C terms the content uses, and punctuation tokens are kept as they are.

export interface SearchItem {
  kind: 'course' | 'lesson' | 'reference';
  href: string;
  title: string;
  sub: string;
  /** exact names a learner may type: a reference entry's name and aliases, a course title */
  names: string[];
  /** words that count as title matches */
  title_: string;
  /** key terms (lessons) */
  terms: string;
  /** summary text */
  body: string;
  /** position in the learning order: earlier, more basic items win ties */
  order: number;
  /** a beginner lesson: preferred when the query is a question */
  basic?: boolean;
}

const STOP = new Set(('what is a an the how do i does to in of why can my when use using are was be it this that ' +
  'and or for with on at by from me you we should which way ways about into does work works explain mean means').split(' '));

// everyday words → the words the content uses (each token matches if any of its alternatives does)
const SYN: Record<string, string[]> = {
  print: ['print', 'printf', 'puts', 'output'], printing: ['print', 'printf', 'puts', 'output'], display: ['printf', 'output', 'print'],
  show: ['printf', 'print', 'output'], text: ['text', 'string', 'strings', 'printf', 'char'], output: ['output', 'printf', 'print'],
  input: ['input', 'scanf', 'read', 'fgets'], read: ['read', 'scanf', 'fgets', 'input'], pointer: ['pointer', 'pointers'], pointers: ['pointer', 'pointers'],
  segfault: ['segmentation', 'sigsegv', 'segfault'], crash: ['segmentation', 'sigsegv', 'crash'], memory: ['memory', 'heap', 'stack', 'malloc'],
  allocate: ['malloc', 'allocate', 'allocation', 'calloc'], allocation: ['malloc', 'allocation', 'calloc'], loop: ['loop', 'for', 'while'], loops: ['loop', 'for', 'while'],
  variable: ['variable', 'variables'], variables: ['variable', 'variables'], function: ['function', 'functions'], functions: ['function', 'functions'],
  array: ['array', 'arrays'], arrays: ['array', 'arrays'], string: ['string', 'strings'], strings: ['string', 'strings'],
  file: ['file', 'files', 'fopen', 'open'], files: ['file', 'files', 'fopen', 'open'], compile: ['compile', 'compiler', 'gcc', 'compilation'],
  compiler: ['compiler', 'compile', 'gcc'], process: ['process', 'processes', 'fork'], thread: ['thread', 'threads', 'pthread'], threads: ['thread', 'threads', 'pthread'],
  socket: ['socket', 'sockets'], sockets: ['socket', 'sockets'], bit: ['bit', 'bits', 'bitwise'], bits: ['bit', 'bits', 'bitwise'], binary: ['binary'],
  struct: ['struct', 'structs', 'structure', 'structures'], structure: ['struct', 'structure', 'structures'],
};
// multi-word phrases that mean one thing
const PHRASES: [RegExp, string][] = [[/segmentation fault/g, 'segfault'], [/c programming/g, 'c-programming']];

export function tokens(q: string): string[] {
  let t = q.toLowerCase().trim();
  for (const [re, w] of PHRASES) t = t.replace(re, w);
  return t.split(/\s+/).map(w => (/[a-z0-9]/.test(w) ? w.replace(/^[^a-z0-9_%#<>&|^~!*+\-=/.[\]()]+|[?,.!]+$/g, '') : w))
    .filter(w => w && !STOP.has(w));
}

const has = (hay: string, w: string) => {
  if (!/^[a-z0-9_]+$/.test(w)) return hay.includes(w);                   // symbols and %d: plain substring
  return new RegExp(`(^|[^a-z0-9_])${w}`).test(hay);                      // words: match at a word start
};

/** Ranked results for a query; empty for an empty query. */
export function search(items: SearchItem[], q: string, limit = 8): SearchItem[] {
  const raw = q.trim().toLowerCase();
  if (!raw) return [];
  const toks = tokens(raw);
  if (!toks.length) return [];
  const question = raw.split(/\s+/).some(w => STOP.has(w.replace(/[?,.!]+$/, '')));
  const scored: { it: SearchItem; s: number }[] = [];
  for (const it of items) {
    const title = it.title_.toLowerCase(), terms = it.terms.toLowerCase(), body = it.body.toLowerCase();
    let s = 0;
    // exact name: the strongest signal ("printf", "<<", "C programming"). Compared with what was typed, not
    // with the tokens, so a question ("what is a pointer") is answered by lessons rather than by an alias.
    const names = it.names.map(n => n.toLowerCase());
    if (names[0] === raw) s += 100;
    else if (names.includes(raw)) s += 60;
    else if (names.some(n => n.startsWith(raw))) s += 40;
    let all = true;
    for (const tk of toks) {
      if (tk === 'c-programming') { if (it.kind === 'course' && /c programming/i.test(it.title)) s += 100; else if (/\bc\b/i.test(title)) s += 2; continue; }
      const alts = SYN[tk] ?? [tk];
      const inTitle = alts.some(a => has(title, a)), inTerms = alts.some(a => has(terms, a)), inBody = alts.some(a => has(body, a));
      const leads = alts.some(a => title.startsWith(a));         // "Pointer declarations…" is about pointers; "…stack pointer" less so
      if (inTitle) s += leads ? 8 : 6; else if (inTerms) s += 3; else if (inBody) s += 1; else all = false;
    }
    if (!s) continue;
    if (!all && toks.length > 1) s /= 3;            // every word should match somewhere; partial matches rank lower
    if (question && it.kind === 'course' && s < 100) s /= 2;   // a question wants an explanation, not a catalogue
    if (question && it.basic) s += 4;                            // …and a beginner's question wants the first explanation
    scored.push({ it, s });
  }
  return scored.sort((a, b) => b.s - a.s || a.it.order - b.it.order).slice(0, limit).map(x => x.it);
}

const CAT_NAME: Record<string, string> = { keyword: 'Keyword', operator: 'Operator', type: 'Data type', format: 'Format specifier', function: 'Function', syscall: 'System call' };

/** The searchable items: courses first, then lessons in learning order, then the reference. */
export function buildIndex(src: {
  courses: { id: string; title: string; blurb: string; lessons: { id: string; title: string; summary: string; terms: string[]; level?: string }[] }[];
  refs: { id: string; name: string; cat: string; summary: string; aliases?: string[] }[];
}): SearchItem[] {
  const out: SearchItem[] = [];
  let order = 0;
  for (const c of src.courses) out.push({ kind: 'course', href: `/courses/${c.id}`, title: c.title, sub: `Course · ${c.lessons.length} lessons`, names: [c.title],
    title_: c.title, terms: '', body: c.blurb, order: order++ });
  for (const c of src.courses) for (const l of c.lessons) out.push({ kind: 'lesson', href: `/learn/${l.id}`, title: l.title, sub: `Lesson · ${c.title}`, names: [l.title],
    title_: l.title, terms: l.terms.join(' · '), body: l.summary, order: order++, basic: l.level === 'beginner' });
  for (const r of src.refs) out.push({ kind: 'reference', href: `/reference/${r.id}`, title: r.name, sub: `${CAT_NAME[r.cat] ?? 'Reference'} · ${r.summary}`,
    names: [r.name, ...(r.aliases ?? [])], title_: [r.name, ...(r.aliases ?? [])].join(' '), terms: '', body: r.summary, order: order++ });
  return out;
}
