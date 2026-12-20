// Recursion tracer for the recursion lab. Each scenario is the C function from the lessons, written in TS
// and instrumented: every call pushes a frame and adds a call-tree node, every return pops it.
// A trace is a list of snapshots, so the lab can step forward and backward.

export interface RFrame { node: number; fn: string; args: string; locals: [string, string][]; waiting?: string }
export interface RNode { id: number; parent: number | null; label: string; depth: number; ret?: string; memo?: boolean; done: boolean }
export interface RStep {
  kind: 'start' | 'call' | 'wait' | 'base' | 'return' | 'print' | 'note' | 'limit' | 'end';
  note: string;
  stack: RFrame[];
  nodes: RNode[];           // nodes created so far (index = id)
  current: number | null;   // node of the frame being executed
  output: string;
  view?: string[];          // array / string / board state, one row per line
  calls: number; depth: number; maxDepth: number;
}
export interface RTrace { steps: RStep[]; result?: string; truncated?: boolean }

export const DEPTH_LIMIT = 14;
const STEP_LIMIT = 700;
class Stop extends Error {}

class Tracer {
  steps: RStep[] = [];
  stack: RFrame[] = [];
  nodes: RNode[] = [];
  output = '';
  view?: string[];
  calls = 0;
  maxDepth = 0;
  truncated = false;

  private snap(kind: RStep['kind'], note: string) {
    if (this.steps.length >= STEP_LIMIT) { this.truncated = true; throw new Stop(); }
    this.steps.push({
      kind, note, output: this.output, view: this.view ? [...this.view] : undefined,
      stack: this.stack.map(f => ({ ...f, locals: f.locals.map(l => [...l] as [string, string]) })),
      nodes: this.nodes.map(n => ({ ...n })),
      current: this.stack.length ? this.stack[this.stack.length - 1].node : null,
      calls: this.calls, depth: this.stack.length, maxDepth: this.maxDepth,
    });
  }
  start(note: string) { this.snap('start', note); }
  enter(fn: string, args: string, locals: [string, string][] = [], note?: string) {
    const parent = this.stack.length ? this.stack[this.stack.length - 1] : null;
    if (parent) parent.waiting = `${fn}(${args})`;
    const id = this.nodes.length;
    this.nodes.push({ id, parent: parent ? parent.node : null, label: `${fn}(${args})`, depth: this.stack.length, done: false });
    this.stack.push({ node: id, fn, args, locals });
    this.calls++;
    this.maxDepth = Math.max(this.maxDepth, this.stack.length);
    this.snap('call', note ?? `${fn}(${args}) is called: a new stack frame is pushed (depth ${this.stack.length}).`);
    if (this.stack.length >= DEPTH_LIMIT) {
      this.snap('limit', `Depth ${this.stack.length} and still no base case reached. This lab stops here; a real program keeps pushing frames until the stack (8 MiB by default on Linux) is exhausted and the process is killed with SIGSEGV.`);
      throw new Stop();
    }
  }
  local(name: string, value: string | number) {
    const f = this.stack[this.stack.length - 1];
    const i = f.locals.findIndex(l => l[0] === name);
    if (i >= 0) f.locals[i] = [name, String(value)]; else f.locals.push([name, String(value)]);
  }
  wait(note: string) { this.snap('wait', note); }
  note(note: string) { this.snap('note', note); }
  base(note: string) { this.snap('base', note); }
  print(text: string, note?: string) { this.output += text; this.snap('print', note ?? `printf writes "${text.replace(/\n/g, '\\n')}".`); }
  setView(rows: string[]) { this.view = rows; }
  exit<T>(value: T, note: string, shown?: string, memo = false): T {
    const f = this.stack.pop()!;
    const n = this.nodes[f.node];
    n.done = true; n.ret = shown ?? (value === undefined ? '' : String(value)); n.memo = memo || undefined;
    const parent = this.stack[this.stack.length - 1];
    if (parent) parent.waiting = undefined;
    this.snap('return', note);
    return value;
  }
}

export interface Scenario {
  id: string; title: string; code: string;
  input: { label: string; def: string; hint: string };
  run: (T: Tracer, input: string) => string | undefined;   // returns the final result text
}

const ints = (s: string, def: number[], max = 10) => {
  const a = s.split(/[\s,]+/).filter(Boolean).map(Number).filter(Number.isFinite).map(Math.trunc).slice(0, max);
  return a.length ? a : def;
};
const int = (s: string, def: number, lo: number, hi: number) => {
  const n = Math.trunc(Number(s));
  return Number.isFinite(n) && s.trim() !== '' ? Math.max(lo, Math.min(hi, n)) : def;
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'countdown', title: 'Countdown: work before and after the call',
    code: `void countdown(int n) {
    if (n == 0) return;          // base case
    printf("%d ", n);            // BEFORE the call: on the way down
    countdown(n - 1);
    printf("%d ", n);            // AFTER the call: on the way back up
}`,
    input: { label: 'n', def: '3', hint: '1–6' },
    run(T, s) {
      const n0 = int(s, 3, 1, 6);
      T.start(`main calls countdown(${n0}).`);
      const rec = (n: number): void => {
        T.enter('countdown', `n=${n}`, [['n', String(n)]]);
        if (n === 0) { T.base('n == 0: base case. Nothing is printed; return immediately.'); T.exit(undefined, 'countdown(0) returns. Now every paused frame resumes in turn, from the top of the stack down.', '—'); return; }
        T.print(`${n} `, `Before the recursive call: print ${n} (the "way down").`);
        T.wait(`countdown(${n}) calls countdown(${n - 1}) and pauses at that line.`);
        rec(n - 1);
        T.print(`${n} `, `countdown(${n}) resumes after the call and prints ${n} again (the "way back up").`);
        T.exit(undefined, `countdown(${n}) finishes; its frame is popped.`, '—');
      };
      rec(n0);
      return T.output.trim();
    },
  },
  {
    id: 'fact', title: 'Factorial',
    code: `int fact(int n) {
    if (n <= 1) return 1;        // base case
    return n * fact(n - 1);      // recursive case: waits for fact(n-1)
}`,
    input: { label: 'n', def: '4', hint: '0–8' },
    run(T, s) {
      const n0 = int(s, 4, 0, 8);
      T.start(`main calls fact(${n0}).`);
      const rec = (n: number): number => {
        T.enter('fact', `${n}`, [['n', String(n)]]);
        if (n <= 1) { T.base(`n = ${n} ≤ 1: base case — no further call.`); return T.exit(1, `fact(${n}) returns 1 and its frame is popped.`); }
        T.wait(`n = ${n} > 1: to compute ${n} * fact(${n - 1}), fact(${n}) must first call fact(${n - 1}). It pauses, keeping n = ${n} in its own frame.`);
        const r = rec(n - 1);
        T.local('fact(n-1)', r);
        return T.exit(n * r, `fact(${n}) resumes: ${n} * ${r} = ${n * r}. It returns ${n * r}.`);
      };
      return String(rec(n0));
    },
  },
  {
    id: 'facttail', title: 'Tail-recursive factorial (accumulator)',
    code: `int fact_acc(int n, int acc) {
    if (n <= 1) return acc;              // base case: the answer is ready
    return fact_acc(n - 1, acc * n);     // tail call: nothing left to do afterwards
}`,
    input: { label: 'n', def: '4', hint: '0–8' },
    run(T, s) {
      const n0 = int(s, 4, 0, 8);
      T.start(`main calls fact_acc(${n0}, 1).`);
      const rec = (n: number, acc: number): number => {
        T.enter('fact_acc', `${n}, ${acc}`, [['n', String(n)], ['acc', String(acc)]]);
        if (n <= 1) { T.base(`n = ${n} ≤ 1: the accumulator already holds the answer, ${acc}.`); return T.exit(acc, `fact_acc returns ${acc}.`); }
        T.wait(`Multiply first (acc * n = ${acc * n}), then call. The call is the last thing this frame does — a tail call.`);
        const r = rec(n - 1, acc * n);
        return T.exit(r, `fact_acc(${n}, ${acc}) just passes ${r} back unchanged: no work was waiting. This is why gcc -O2 can turn a tail call into a jump and reuse one frame.`);
      };
      return String(rec(n0, 1));
    },
  },
  {
    id: 'sum', title: 'Sum of an array',
    code: `int sum(int a[], int n) {
    if (n == 0) return 0;               // empty array
    return a[n - 1] + sum(a, n - 1);    // last element + sum of the rest
}`,
    input: { label: 'array', def: '3 1 4 1 5', hint: 'up to 8 numbers' },
    run(T, s) {
      const a = ints(s, [3, 1, 4, 1, 5], 8);
      const show = (n: number) => T.setView([a.map((x, i) => (i < n ? `[${x}]` : ` ${x} `)).join(' ') + `   (the call sees the first ${n})`]);
      show(a.length);
      T.start(`main calls sum(a, ${a.length}).`);
      const rec = (n: number): number => {
        show(n);
        T.enter('sum', `a, ${n}`, [['n', String(n)]]);
        if (n === 0) { T.base('n == 0: the empty array sums to 0.'); return T.exit(0, 'sum(a, 0) returns 0.'); }
        T.wait(`sum(a, ${n}) needs the sum of the first ${n - 1} elements before it can add a[${n - 1}] = ${a[n - 1]}.`);
        const r = rec(n - 1);
        show(n);
        return T.exit(a[n - 1] + r, `sum(a, ${n}) resumes: a[${n - 1}] + ${r} = ${a[n - 1]} + ${r} = ${a[n - 1] + r}.`);
      };
      return String(rec(a.length));
    },
  },
  {
    id: 'power', title: 'Fast power (halve the exponent)',
    code: `long power(long b, int e) {
    if (e == 0) return 1;
    long h = power(b, e / 2);            // one call, exponent halved
    return e % 2 ? h * h * b : h * h;
}`,
    input: { label: 'base, exponent', def: '2 10', hint: 'e.g. 3 5 (exponent ≤ 30)' },
    run(T, s) {
      const [b0, e0] = ints(s, [2, 10], 2);
      const b = Math.max(-9, Math.min(9, b0 ?? 2)), e = Math.max(0, Math.min(30, e0 ?? 10));
      T.start(`main calls power(${b}, ${e}).`);
      const rec = (e: number): number => {
        T.enter('power', `${b}, ${e}`, [['e', String(e)]]);
        if (e === 0) { T.base('e == 0: anything to the power 0 is 1.'); return T.exit(1, 'power returns 1.'); }
        T.wait(`Compute power(${b}, ${Math.floor(e / 2)}) once and square it — only one recursive call, so the depth is about log₂ e.`);
        const h = rec(Math.floor(e / 2));
        T.local('h', h);
        const r = e % 2 ? h * h * b : h * h;
        return T.exit(r, `power(${b}, ${e}) resumes with h = ${h}: e is ${e % 2 ? 'odd' : 'even'}, so the result is ${e % 2 ? `${h}*${h}*${b}` : `${h}*${h}`} = ${r}.`);
      };
      return String(rec(e));
    },
  },
  {
    id: 'reverse', title: 'Reverse a string in place',
    code: `void rev(char s[], int i, int j) {
    if (i >= j) return;                  // met in the middle
    char t = s[i]; s[i] = s[j]; s[j] = t;  // swap the ends
    rev(s, i + 1, j - 1);                // reverse the inside
}`,
    input: { label: 'text', def: 'HELLO', hint: 'up to 10 letters' },
    run(T, s0) {
      const s = (s0.trim() || 'HELLO').slice(0, 10).split('');
      const show = (i: number, j: number) => T.setView([s.map((c, k) => (k === i || k === j ? `[${c}]` : ` ${c} `)).join('')]);
      show(0, s.length - 1);
      T.start(`main calls rev(s, 0, ${s.length - 1}).`);
      const rec = (i: number, j: number): void => {
        show(i, j);
        T.enter('rev', `s, ${i}, ${j}`, [['i', String(i)], ['j', String(j)]]);
        if (i >= j) { T.base(`i = ${i} ≥ j = ${j}: the pointers met; nothing left to swap.`); T.exit(undefined, 'rev returns.', '—'); return; }
        const t = s[i]; s[i] = s[j]; s[j] = t; show(i, j);
        T.note(`Swap s[${i}] and s[${j}]: the string is now "${s.join('')}".`);
        T.wait(`Now reverse the inner part, positions ${i + 1}..${j - 1}.`);
        rec(i + 1, j - 1);
        T.exit(undefined, `rev(s, ${i}, ${j}) has nothing left to do after the call and returns.`, '—');
      };
      rec(0, s.length - 1);
      return s.join('');
    },
  },
  {
    id: 'palindrome', title: 'Palindrome check',
    code: `int pal(const char *s, int i, int j) {
    if (i >= j) return 1;                // nothing left to compare
    if (s[i] != s[j]) return 0;          // mismatch: stop early
    return pal(s, i + 1, j - 1);
}`,
    input: { label: 'text', def: 'RACECAR', hint: 'up to 12 letters' },
    run(T, s0) {
      const s = (s0.trim() || 'RACECAR').slice(0, 12).split('');
      const show = (i: number, j: number) => T.setView([s.map((c, k) => (k === i || k === j ? `[${c}]` : ` ${c} `)).join('')]);
      T.start(`main calls pal(s, 0, ${s.length - 1}).`);
      const rec = (i: number, j: number): number => {
        show(i, j);
        T.enter('pal', `s, ${i}, ${j}`, [['i', String(i)], ['j', String(j)]]);
        if (i >= j) { T.base('i ≥ j: every pair matched.'); return T.exit(1, 'pal returns 1 (true).'); }
        if (s[i] !== s[j]) { T.base(`s[${i}] = '${s[i]}' ≠ s[${j}] = '${s[j]}': not a palindrome.`); return T.exit(0, 'pal returns 0 without any further call.'); }
        T.wait(`s[${i}] = s[${j}] = '${s[i]}'. Check the inside.`);
        const r = rec(i + 1, j - 1);
        return T.exit(r, `pal(s, ${i}, ${j}) passes ${r} back up.`);
      };
      return rec(0, s.length - 1) ? 'palindrome' : 'not a palindrome';
    },
  },
  {
    id: 'fib', title: 'Fibonacci (tree recursion)',
    code: `int fib(int n) {
    if (n < 2) return n;                 // fib(0) = 0, fib(1) = 1
    return fib(n - 1) + fib(n - 2);      // TWO calls per call
}`,
    input: { label: 'n', def: '5', hint: '0–7' },
    run(T, s) {
      const n0 = int(s, 5, 0, 7);
      T.start(`main calls fib(${n0}). Watch the call tree: every call makes two more.`);
      const rec = (n: number): number => {
        T.enter('fib', `${n}`, [['n', String(n)]]);
        if (n < 2) { T.base(`n = ${n} < 2: base case, fib(${n}) = ${n}.`); return T.exit(n, `fib(${n}) returns ${n}.`); }
        T.wait(`fib(${n}) first calls fib(${n - 1}) and waits.`);
        const a = rec(n - 1);
        T.local('fib(n-1)', a);
        T.wait(`fib(${n}) resumes with fib(${n - 1}) = ${a}, then calls fib(${n - 2}) and waits again.`);
        const b = rec(n - 2);
        T.local('fib(n-2)', b);
        return T.exit(a + b, `fib(${n}) = ${a} + ${b} = ${a + b}.`);
      };
      return String(rec(n0));
    },
  },
  {
    id: 'fibmemo', title: 'Fibonacci with memoization',
    code: `int memo[50];                            // filled with -1 = "not known yet"
int fib(int n) {
    if (n < 2) return n;
    if (memo[n] != -1) return memo[n];   // cache hit: no recursion
    return memo[n] = fib(n - 1) + fib(n - 2);
}`,
    input: { label: 'n', def: '6', hint: '0–12' },
    run(T, s) {
      const n0 = int(s, 6, 0, 12);
      const memo: number[] = Array(n0 + 1).fill(-1);
      const show = () => T.setView(['memo: ' + memo.map((v, i) => `[${i}]=${v < 0 ? '?' : v}`).join(' ')]);
      show();
      T.start(`main calls fib(${n0}) with an empty memo table.`);
      const rec = (n: number): number => {
        T.enter('fib', `${n}`, [['n', String(n)]]);
        if (n < 2) { T.base(`n < 2: base case.`); return T.exit(n, `fib(${n}) returns ${n}.`); }
        if (memo[n] !== -1) return T.exit(memo[n], `memo[${n}] = ${memo[n]} is already known: return it at once — this whole subtree is skipped.`, String(memo[n]), true);
        T.wait(`memo[${n}] is unknown: compute it. Call fib(${n - 1}).`);
        const a = rec(n - 1);
        T.wait(`fib(${n - 1}) = ${a}. Now call fib(${n - 2}) — it will be a cache hit.`);
        const b = rec(n - 2);
        memo[n] = a + b; show();
        return T.exit(a + b, `memo[${n}] = ${a} + ${b} = ${a + b} is stored, then returned.`);
      };
      return String(rec(n0));
    },
  },
  {
    id: 'binsearch', title: 'Binary search (divide and conquer)',
    code: `int bs(int a[], int lo, int hi, int key) {
    if (lo > hi) return -1;              // empty range: not found
    int mid = (lo + hi) / 2;
    if (a[mid] == key) return mid;
    if (key < a[mid]) return bs(a, lo, mid - 1, key);   // left half
    return bs(a, mid + 1, hi, key);                     // right half
}`,
    input: { label: 'key', def: '23', hint: 'searches 2 5 8 12 16 23 38 56 72 91' },
    run(T, s) {
      const a = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91];
      const key = int(s, 23, -999, 999);
      const show = (lo: number, hi: number, mid = -1) => T.setView([a.map((x, i) => (i === mid ? `(${x})` : i >= lo && i <= hi ? `[${x}]` : ` ${x} `)).join(' ')]);
      show(0, 9);
      T.start(`main calls bs(a, 0, 9, ${key}). Brackets mark the range still searched.`);
      const rec = (lo: number, hi: number): number => {
        show(lo, hi);
        T.enter('bs', `${lo}, ${hi}`, [['lo', String(lo)], ['hi', String(hi)]]);
        if (lo > hi) { T.base(`lo = ${lo} > hi = ${hi}: the range is empty, ${key} is not in the array.`); return T.exit(-1, 'bs returns -1.'); }
        const mid = Math.floor((lo + hi) / 2); T.local('mid', mid); show(lo, hi, mid);
        if (a[mid] === key) { T.base(`a[${mid}] = ${a[mid]} equals the key.`); return T.exit(mid, `Found at index ${mid}.`); }
        const left = key < a[mid];
        T.wait(`a[${mid}] = ${a[mid]} ${left ? '>' : '<'} ${key}: discard the ${left ? 'right' : 'left'} half and search ${left ? `${lo}..${mid - 1}` : `${mid + 1}..${hi}`}.`);
        const r = left ? rec(lo, mid - 1) : rec(mid + 1, hi);
        return T.exit(r, `bs(${lo}, ${hi}) passes ${r} back up.`);
      };
      const r = rec(0, 9);
      return r < 0 ? 'not found (-1)' : `index ${r}`;
    },
  },
  {
    id: 'mergesort', title: 'Merge sort',
    code: `void msort(int a[], int lo, int hi) {
    if (lo >= hi) return;                // 0 or 1 element: already sorted
    int mid = (lo + hi) / 2;
    msort(a, lo, mid);                   // sort the left half
    msort(a, mid + 1, hi);               // sort the right half
    merge(a, lo, mid, hi);               // merge two sorted halves
}`,
    input: { label: 'array', def: '38 27 43 3 9 82 10', hint: 'up to 8 numbers' },
    run(T, s) {
      const a = ints(s, [38, 27, 43, 3, 9, 82, 10], 8);
      const show = (lo: number, hi: number) => T.setView([a.map((x, i) => (i >= lo && i <= hi ? `[${x}]` : ` ${x} `)).join(' ')]);
      show(0, a.length - 1);
      T.start(`main calls msort(a, 0, ${a.length - 1}).`);
      const rec = (lo: number, hi: number): void => {
        show(lo, hi);
        T.enter('msort', `${lo}, ${hi}`, [['lo', String(lo)], ['hi', String(hi)]]);
        if (lo >= hi) { T.base(`One element (a[${lo}] = ${a[lo]}) is already sorted.`); T.exit(undefined, 'msort returns.', `[${a.slice(lo, hi + 1).join(',')}]`); return; }
        const mid = Math.floor((lo + hi) / 2); T.local('mid', mid);
        T.wait(`Split ${lo}..${hi} at mid = ${mid}. Sort the left half ${lo}..${mid} first.`);
        rec(lo, mid);
        T.wait(`Left half sorted: [${a.slice(lo, mid + 1).join(', ')}]. Now sort the right half ${mid + 1}..${hi}.`);
        rec(mid + 1, hi);
        const L = a.slice(lo, mid + 1), R = a.slice(mid + 1, hi + 1);
        const m: number[] = []; let i = 0, j = 0;
        while (i < L.length && j < R.length) m.push(L[i] <= R[j] ? L[i++] : R[j++]);
        m.push(...L.slice(i), ...R.slice(j));
        m.forEach((x, k) => { a[lo + k] = x; });
        show(lo, hi);
        T.exit(undefined, `Merge [${L.join(', ')}] and [${R.join(', ')}] by repeatedly taking the smaller front element: [${m.join(', ')}].`, `[${m.join(',')}]`);
      };
      rec(0, a.length - 1);
      return a.join(' ');
    },
  },
  {
    id: 'hanoi', title: 'Towers of Hanoi',
    code: `void hanoi(int n, char from, char to, char via) {
    if (n == 0) return;
    hanoi(n - 1, from, via, to);         // move n-1 disks out of the way
    printf("move disk %d from %c to %c\\n", n, from, to);
    hanoi(n - 1, via, to, from);         // put them back on top
}`,
    input: { label: 'disks', def: '3', hint: '1–4' },
    run(T, s) {
      const n0 = int(s, 3, 1, 4);
      const peg: Record<string, number[]> = { A: Array.from({ length: n0 }, (_, i) => n0 - i), B: [], C: [] };
      const show = () => T.setView(['A', 'B', 'C'].map(p => `${p}: ${peg[p].join(' ') || '—'}`));
      show();
      T.start(`main calls hanoi(${n0}, 'A', 'C', 'B'): move ${n0} disks from A to C using B.`);
      const rec = (n: number, f: string, t: string, v: string): void => {
        T.enter('hanoi', `${n}, ${f}, ${t}, ${v}`, [['n', String(n)]]);
        if (n === 0) { T.base('n == 0: no disks to move.'); T.exit(undefined, 'hanoi(0) returns.', '—'); return; }
        T.wait(`To move ${n} disk(s) ${f}→${t}, first move the top ${n - 1} out of the way to ${v}. Trust that call to do it.`);
        rec(n - 1, f, v, t);
        peg[t].push(peg[f].pop()!); show();
        T.print(`move disk ${n} from ${f} to ${t}\n`, `The ${n - 1} smaller disks are on ${v}, so disk ${n} can move ${f} → ${t}.`);
        T.wait(`Now move the ${n - 1} disk(s) from ${v} onto disk ${n} at ${t}.`);
        rec(n - 1, v, t, f);
        T.exit(undefined, `hanoi(${n}, ${f}, ${t}, ${v}) is done.`, '✓');
      };
      rec(n0, 'A', 'C', 'B');
      return `${2 ** n0 - 1} moves`;
    },
  },
  {
    id: 'subsets', title: 'All subsets (backtracking)',
    code: `void subsets(int i, int chosen[], int k) {
    if (i == N) { print(chosen, k); return; }   // a complete choice
    subsets(i + 1, chosen, k);                   // exclude a[i]
    chosen[k] = a[i];                            // choose a[i]
    subsets(i + 1, chosen, k + 1);               // include a[i]
}                                                // (un-choose: k is unchanged here)`,
    input: { label: 'elements', def: '1 2 3', hint: '1–4 numbers' },
    run(T, s) {
      const a = ints(s, [1, 2, 3], 4);
      const chosen: number[] = [];
      T.start(`main calls subsets(0). Each level decides: leave a[i] out, or take it.`);
      const rec = (i: number): void => {
        T.setView([`chosen: {${chosen.join(', ')}}`]);
        T.enter('subsets', `${i}, {${chosen.join(',')}}`, [['i', String(i)]]);
        if (i === a.length) { T.print(`{${chosen.join(',')}} `, `All ${a.length} decisions made: print the subset {${chosen.join(', ')}}.`); T.exit(undefined, 'Leaf reached: return and undo the last choice.', '—'); return; }
        T.wait(`Option 1: leave ${a[i]} out.`);
        rec(i + 1);
        chosen.push(a[i]); T.setView([`chosen: {${chosen.join(', ')}}`]);
        T.wait(`Option 2: choose ${a[i]}.`);
        rec(i + 1);
        chosen.pop(); T.setView([`chosen: {${chosen.join(', ')}}`]);
        T.exit(undefined, `Un-choose ${a[i]} and return: both options for element ${a[i]} are explored.`, '—');
      };
      rec(0);
      return `${2 ** a.length} subsets`;
    },
  },
  {
    id: 'perms', title: 'Permutations (swap and backtrack)',
    code: `void perm(char s[], int k, int n) {
    if (k == n) { printf("%s ", s); return; }
    for (int i = k; i < n; i++) {
        swap(&s[k], &s[i]);              // choose s[i] for position k
        perm(s, k + 1, n);               // arrange the rest
        swap(&s[k], &s[i]);              // un-choose (backtrack)
    }
}`,
    input: { label: 'letters', def: 'ABC', hint: '1–4 letters' },
    run(T, s0) {
      const s = (s0.trim() || 'ABC').slice(0, 4).split('');
      const n = s.length;
      const show = (k: number) => T.setView([s.map((c, i) => (i < k ? `[${c}]` : ` ${c} `)).join('') + `   fixed: ${k}`]);
      T.start(`main calls perm(s, 0, ${n}). Positions in brackets are fixed.`);
      const rec = (k: number): void => {
        show(k);
        T.enter('perm', `${k}`, [['k', String(k)]]);
        if (k === n) { T.print(`${s.join('')} `, `All positions fixed: print "${s.join('')}".`); T.exit(undefined, 'Return to try the next choice one level up.', s.join('')); return; }
        for (let i = k; i < n; i++) {
          T.local('i', i);
          [s[k], s[i]] = [s[i], s[k]]; show(k);
          T.wait(`Put '${s[k]}' at position ${k} (swap s[${k}] and s[${i}]), then arrange the rest.`);
          rec(k + 1);
          [s[k], s[i]] = [s[i], s[k]]; show(k);
          T.note(`Backtrack: swap s[${k}] and s[${i}] back — the string is "${s.join('')}" again.`);
        }
        T.exit(undefined, `Every letter has been tried at position ${k}.`, '—');
      };
      rec(0);
      return `${[...Array(n)].reduce((p, _, i) => p * (i + 1), 1)} permutations`;
    },
  },
  {
    id: 'nqueens', title: '4 queens (backtracking with pruning)',
    code: `int solve(int row) {
    if (row == N) { print_board(); return 1; }
    for (int col = 0; col < N; col++)
        if (safe(row, col)) {
            q[row] = col;                // place
            if (solve(row + 1)) return 1;
            q[row] = -1;                 // remove: backtrack
        }
    return 0;                            // no column works: dead end
}`,
    input: { label: 'N', def: '4', hint: '4 or 5' },
    run(T, s) {
      const N = int(s, 4, 4, 5);
      const q: number[] = Array(N).fill(-1);
      const show = () => T.setView(Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => (q[r] === c ? 'Q' : '.')).join(' ')));
      const safe = (r: number, c: number) => { for (let i = 0; i < r; i++) if (q[i] === c || Math.abs(q[i] - c) === r - i) return i; return -1; };
      show();
      T.start(`main calls solve(0): place one queen per row so that no two share a column or diagonal.`);
      const rec = (row: number): number => {
        T.enter('solve', `row ${row}`, [['row', String(row)]]);
        if (row === N) { T.base('Every row has a queen: a solution.'); return T.exit(1, 'solve returns 1 and every caller stops searching.'); }
        for (let c = 0; c < N; c++) {
          const clash = safe(row, c);
          if (clash >= 0) { T.note(`Row ${row}, column ${c}: attacked by the queen in row ${clash} — pruned, no call made.`); continue; }
          q[row] = c; show();
          T.wait(`Row ${row}, column ${c} is safe: place a queen and recurse into row ${row + 1}.`);
          if (rec(row + 1)) return T.exit(1, `A solution was found below: return 1.`);
          q[row] = -1; show();
          T.note(`Nothing worked below row ${row}, column ${c}: remove the queen (backtrack) and try the next column.`);
        }
        return T.exit(0, `No column works in row ${row}: dead end, return 0 to the row above.`);
      };
      return rec(0) ? 'solution found' : 'no solution';
    },
  },
  {
    id: 'evenodd', title: 'Mutual recursion: is_even / is_odd',
    code: `int is_odd(int n);
int is_even(int n) { return n == 0 ? 1 : is_odd(n - 1); }
int is_odd(int n)  { return n == 0 ? 0 : is_even(n - 1); }`,
    input: { label: 'n', def: '4', hint: '0–10' },
    run(T, s) {
      const n0 = int(s, 4, 0, 10);
      T.start(`main calls is_even(${n0}). The two functions call each other, alternating.`);
      const even = (n: number): number => {
        T.enter('is_even', `${n}`, [['n', String(n)]]);
        if (n === 0) { T.base('is_even(0): 0 is even.'); return T.exit(1, 'is_even(0) returns 1.'); }
        T.wait(`n is even exactly when n − 1 is odd: call is_odd(${n - 1}).`);
        const r = odd(n - 1);
        return T.exit(r, `is_even(${n}) passes ${r} back.`);
      };
      const odd = (n: number): number => {
        T.enter('is_odd', `${n}`, [['n', String(n)]]);
        if (n === 0) { T.base('is_odd(0): 0 is not odd.'); return T.exit(0, 'is_odd(0) returns 0.'); }
        T.wait(`n is odd exactly when n − 1 is even: call is_even(${n - 1}).`);
        const r = even(n - 1);
        return T.exit(r, `is_odd(${n}) passes ${r} back.`);
      };
      return even(n0) ? 'even (1)' : 'odd (0)';
    },
  },
  {
    id: 'nobase', title: 'Broken base case (stack overflow)',
    code: `int count_down(int n) {
    if (n == 0) return 0;                // never true for odd n
    return 1 + count_down(n - 2);        // 5, 3, 1, -1, -3, ...
}`,
    input: { label: 'n', def: '5', hint: 'try 4, then 5' },
    run(T, s) {
      const n0 = int(s, 5, 0, 20);
      T.start(`main calls count_down(${n0}).`);
      const rec = (n: number): number => {
        T.enter('count_down', `${n}`, [['n', String(n)]]);
        if (n === 0) { T.base('n == 0: base case reached.'); return T.exit(0, 'count_down(0) returns 0.'); }
        T.wait(`n = ${n} ≠ 0: call count_down(${n - 2}).${n < 0 ? ' n is already negative — it will never be 0 again.' : ''}`);
        const r = rec(n - 2);
        return T.exit(1 + r, `count_down(${n}) returns 1 + ${r} = ${1 + r}.`);
      };
      return String(rec(n0));
    },
  },
];

export function traceScenario(id: string, input: string): RTrace {
  const sc = SCENARIOS.find(s => s.id === id) ?? SCENARIOS[0];
  const T = new Tracer();
  let result: string | undefined;
  try {
    result = sc.run(T, input);
    T.steps.push({ ...T.steps[T.steps.length - 1], kind: 'end', note: `Done. Result: ${result}. ${T.calls} call${T.calls === 1 ? '' : 's'}, maximum depth ${T.maxDepth}.`, current: null, stack: [] });
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
  }
  return { steps: T.steps, result, truncated: T.truncated };
}
