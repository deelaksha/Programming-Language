// Learner model: goals, mastery, recommendations and the daily plan. Pure functions of the catalogue
// and the stored progress, so they are tested directly (tests/learner.test.ts).
import type { CatalogLesson, CatalogModule } from '@/content/catalog-types';
import type { GoalId, Progress } from './progress';

export interface Goal {
  id: GoalId; title: string; blurb: string;
  /** modules in the order this goal studies them */
  roadmap: number[];
  /** what the learner can do at the end, in terms of the modules above */
  outcomes: string[];
}

export const GOALS: Goal[] = [
  { id: 'beginner', title: 'Complete beginner', blurb: 'No programming background. Start with what a computer and a program are, then bits, then your first real C programs.',
    roadmap: [0, 1, 3, 2, 5, 4],
    outcomes: ['Explain how numbers, text and instructions are stored as bits', 'Write, compile and debug small C programs', 'Follow a pointer to the exact bytes it changes'] },
  { id: 'c', title: 'Master C programming', blurb: 'C from the first program to pointers, the heap, data structures and debugging.',
    roadmap: [1, 3, 5, 4, 6, 7, 10],
    outcomes: ['Implement linked lists, hash tables, trees and graphs in C', 'Find memory bugs with gdb and sanitizers', 'Explain how gcc and ld turn source into an executable'] },
  { id: 'linux', title: 'Linux systems engineer', blurb: 'Processes, virtual memory, files, signals, threads and system calls in C.',
    roadmap: [1, 3, 5, 8, 9, 10],
    outcomes: ['Write programs that use fork, exec, pipes, signals and threads', 'Trace a program’s system calls and read its memory map', 'Diagnose crashes and slowdowns with gdb and profilers'] },
  { id: 'net', title: 'Networking engineer', blurb: 'Ethernet to TCP, sockets in C and how the Linux kernel moves packets.',
    roadmap: [1, 3, 5, 9, 11, 13],
    outcomes: ['Build TCP and UDP clients and servers in C', 'Decode Ethernet, IP and TCP headers byte by byte', 'Follow a packet through the Linux networking stack'] },
  { id: 'kernel', title: 'Kernel and driver developer', blurb: 'Kernel modules, interrupts, DMA and device drivers, after the C and OS foundations.',
    roadmap: [1, 3, 5, 7, 8, 9, 12, 14],
    outcomes: ['Write and reason about a loadable kernel module', 'Explain interrupts, DMA and memory-mapped registers', 'Read a device driver’s probe, I/O and cleanup paths'] },
  { id: 'asic', title: 'ASIC and SONiC engineer', blurb: 'Switch hardware pipelines and the SONiC software that programs them.',
    roadmap: [1, 2, 3, 7, 11, 13, 15, 16],
    outcomes: ['Explain how a switch ASIC parses, looks up and forwards a packet', 'Follow a CLI command through Redis, orchagent, SAI and syncd', 'Debug a SONiC feature from configuration to hardware tables'] },
];
export const goalById = (id: GoalId | null | undefined) => GOALS.find(g => g.id === id);
/** without a goal: every module, in curriculum order */
const ALL_ORDER = Array.from({ length: 16 }, (_, i) => i + 1);

// ---- mastery ------------------------------------------------------------------------------------

export type LessonState = 'not-started' | 'in-progress' | 'completed' | 'mastered' | 'needs-revision';
export interface Mastery {
  state: LessonState;
  /** first-attempt quiz answers: right / answered, out of the lesson's questions */
  right: number; answered: number; questions: number;
  hints: number; practicalTries: number;
  /** why the state was chosen, for the learner */
  why: string;
}

/**
 * Completion is the practical task. Mastery needs more than a visit or a completion: every knowledge
 * check answered, at least 80 % right on the first attempt, the practical solved within two tries, and
 * no hints. A completed lesson with under 60 % first-attempt accuracy, or with hints and several tries,
 * needs revision.
 */
export function mastery(l: CatalogLesson, p: Progress): Mastery {
  const q = p.quiz[l.id] ?? {};
  const answers = Object.values(q);
  const right = answers.filter(Boolean).length;
  const answered = answers.length;
  const hints = p.hints?.[l.id] ?? 0;
  const tries = p.practicalTries?.[l.id] ?? 0;
  const base = { right, answered, questions: l.quizCount, hints, practicalTries: tries };
  if (!p.completed[l.id]) {
    const started = !!p.started?.[l.id] || answered > 0 || tries > 0;
    return { ...base, state: started ? 'in-progress' : 'not-started', why: started ? 'Opened, practical task not solved yet' : 'Not opened yet' };
  }
  const ratio = answered ? right / answered : 1;
  if ((answered > 0 && ratio < 0.6) || (hints > 0 && tries > 3)) {
    return { ...base, state: 'needs-revision', why: answered > 0 && ratio < 0.6 ? `${right} of ${answered} knowledge checks right on the first try` : 'Solved with hints after several tries' };
  }
  if (answered >= l.quizCount && ratio >= 0.8 && hints === 0 && tries <= 2) {
    return { ...base, state: 'mastered', why: `${right} of ${l.quizCount} right on the first try, practical solved without hints` };
  }
  const missing = l.quizCount - answered;
  return { ...base, state: 'completed', why: missing > 0 ? `${missing} knowledge check${missing > 1 ? 's' : ''} not answered yet` : hints ? 'Completed with hints' : tries > 2 ? 'Practical took several tries' : 'Completed' };
}

// ---- recommendations ----------------------------------------------------------------------------

export interface Rec { lesson: CatalogLesson; why: string }

function index(mods: CatalogModule[]) {
  const ready = mods.flatMap(m => m.lessons).filter(l => l.status === 'ready');
  return { ready, byId: new Map(ready.map(l => [l.id, l])) };
}

/**
 * The next lessons to study, in order. Considers the goal's roadmap, completed prerequisites, lessons
 * already started, and mastery; it never recommends a lesson whose prerequisites are unfinished. If
 * the next roadmap lesson is blocked, the missing prerequisite (possibly in another module) comes first.
 */
export function recommend(mods: CatalogModule[], p: Progress, n = 3): Rec[] {
  const { ready, byId } = index(mods);
  const goal = goalById(p.goal);
  const order = goal?.roadmap ?? ALL_ORDER;
  const done = (id: string) => !!p.completed[id];
  const unlocked = (l: CatalogLesson) => l.prereqs.every(id => done(id) || !byId.has(id));
  const out: Rec[] = []; const seen = new Set<string>();
  const add = (l: CatalogLesson, why: string) => { if (!seen.has(l.id) && !done(l.id) && out.length < n) { seen.add(l.id); out.push({ lesson: l, why }); } };

  // the first unfinished prerequisite reachable from `l` whose own prerequisites are all done
  const firstOpen = (l: CatalogLesson, depth = 0): CatalogLesson | undefined => {
    if (unlocked(l)) return l;
    if (depth > 12) return undefined;
    for (const id of l.prereqs) { const pre = byId.get(id); if (pre && !done(pre.id)) { const f = firstOpen(pre, depth + 1); if (f) return f; } }
    return undefined;
  };

  // 1. lessons already started and ready to finish, most recent first
  const started = Object.entries(p.started ?? {}).sort((a, b) => b[1] - a[1]).map(([id]) => byId.get(id)).filter((l): l is CatalogLesson => !!l);
  for (const l of started) if (unlocked(l) && order.includes(l.module)) add(l, 'You started this lesson');

  // 2. the roadmap, in order, unblocking prerequisites first
  const roadmap = order.flatMap(m => ready.filter(l => l.module === m));
  for (const t of roadmap) {
    if (out.length >= n) break;
    if (done(t.id)) continue;
    const next = firstOpen(t);
    if (!next) continue;
    if (next.id === t.id) add(t, goal ? `Next on your roadmap: ${goal.title}` : 'Next in the curriculum');
    else add(next, `Needed before “${t.title}”`);
  }
  return out;
}

/** Labs to practise with: unfinished labs whose prerequisites are done, in roadmap order, the current module first. */
export function recommendLabs(mods: CatalogModule[], p: Progress, n: number, near?: CatalogLesson): CatalogLesson[] {
  const { ready, byId } = index(mods);
  const order = goalById(p.goal)?.roadmap ?? ALL_ORDER;
  const ok = (l: CatalogLesson) => !!l.lab && !p.completed[l.id] && l.prereqs.every(id => p.completed[id] || !byId.has(id));
  const near1 = near ? ready.filter(l => l.module === near.module && ok(l)) : [];
  const rest = order.flatMap(m => ready.filter(l => l.module === m)).filter(ok);
  return [...new Set([...near1, ...rest])].slice(0, n);
}
export const recommendLab = (mods: CatalogModule[], p: Progress, near?: CatalogLesson) => recommendLabs(mods, p, 1, near)[0];

// ---- revision -----------------------------------------------------------------------------------

export interface Weak { lesson: CatalogLesson; m: Mastery; wrong: number[] }
/** Completed lessons that need revision, weakest first, with the questions answered wrong first time. */
export function weakConcepts(mods: CatalogModule[], p: Progress): Weak[] {
  return index(mods).ready
    .map(l => ({ lesson: l, m: mastery(l, p), wrong: Object.entries(p.quiz[l.id] ?? {}).filter(([, v]) => !v).map(([k]) => Number(k)) }))
    .filter(w => w.m.state === 'needs-revision')
    .sort((a, b) => a.m.right / Math.max(1, a.m.answered) - b.m.right / Math.max(1, b.m.answered));
}

// ---- daily plan ---------------------------------------------------------------------------------

export interface PlanItem { kind: 'review' | 'revise' | 'lesson' | 'lab'; lesson?: CatalogLesson; minutes: number; label: string; why: string; href: string }

/** Fill the learner's daily time: due reviews, one weak concept, then new lessons and a lab. */
export function todaysPlan(mods: CatalogModule[], p: Progress, now = Date.now()): PlanItem[] {
  const budget = p.dailyMinutes || 30;
  const items: PlanItem[] = [];
  let used = 0;
  const due = Object.values(p.review).filter(r => r.due <= now).length;
  if (due) {
    const m = Math.min(15, due * 2);
    items.push({ kind: 'review', minutes: m, label: `${due} review question${due > 1 ? 's' : ''}`, why: 'Due today on your spaced-repetition schedule', href: '/review' });
    used += m;
  }
  const weak = weakConcepts(mods, p)[0];
  if (weak && used < budget) {
    items.push({ kind: 'revise', lesson: weak.lesson, minutes: 10, label: weak.lesson.title, why: weak.m.why, href: `/learn/${weak.lesson.id}#check` });
    used += 10;
  }
  // lessons in sequence: each pick assumes the ones before it are finished, so chains of
  // prerequisites (lesson 2 needs lesson 1) still fill the day
  let sim = p;
  const first = recommend(mods, p, 1)[0];
  for (let k = 0; k < 4; k++) {
    const r = recommend(mods, sim, 1)[0];
    if (!r || (items.some(i => i.kind === 'lesson') && used + r.lesson.minutes > budget)) break;
    items.push({ kind: 'lesson', lesson: r.lesson, minutes: r.lesson.minutes, label: r.lesson.title, why: k ? `After “${items[items.length - 1].label}”` : r.why, href: `/learn/${r.lesson.id}` });
    used += r.lesson.minutes;
    sim = { ...sim, completed: { ...sim.completed, [r.lesson.id]: 1 }, started: {} };
  }
  const lab = recommendLab(mods, p, first?.lesson);
  if (lab && !items.some(i => i.lesson?.id === lab.id) && used < budget + 10) {
    items.push({ kind: 'lab', lesson: lab, minutes: 6, label: lab.title, why: lab.lab!.objective, href: `/learn/${lab.id}#visualize` });
  }
  return items;
}

// ---- milestones ---------------------------------------------------------------------------------

export interface Milestone { module: CatalogModule; done: number; total: number; mastered: number }
export function milestones(mods: CatalogModule[], p: Progress): Milestone[] {
  const order = goalById(p.goal)?.roadmap ?? ALL_ORDER;
  return order.map(n => mods.find(m => m.n === n)!).filter(Boolean).map(m => {
    const r = m.lessons.filter(l => l.status === 'ready');
    return { module: m, total: r.length, done: r.filter(l => p.completed[l.id]).length, mastered: r.filter(l => mastery(l, p).state === 'mastered').length };
  });
}

/** Minutes of study left on the goal's roadmap (unfinished lessons). */
export function minutesLeft(mods: CatalogModule[], p: Progress): number {
  const order = goalById(p.goal)?.roadmap ?? ALL_ORDER;
  return mods.filter(m => order.includes(m.n)).flatMap(m => m.lessons).filter(l => l.status === 'ready' && !p.completed[l.id]).reduce((a, l) => a + l.minutes, 0);
}
