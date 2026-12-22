'use client';
// Student progress, kept in the browser (localStorage). A server-side database is a later stage;
// this module is the single place that would change.
import { useSyncExternalStore } from 'react';

export interface Progress {
  completed: Record<string, number>;            // lessonId -> completion timestamp
  quiz: Record<string, Record<number, boolean>>; // lessonId -> question index -> answered correctly on first try
  bookmarks: string[];
  notes: Record<string, string>;                // revision notes per lesson
  code: Record<string, string>;                 // saved experiments: key -> source
  debug: Record<string, { attempts: number; revealed: boolean }>;
  review: Record<string, { box: number; due: number }>; // spaced repetition (Leitner boxes)
  recent: string[];                             // recently opened lessons, newest first
  labBookmarks: string[];                       // lesson ids whose lab is bookmarked
  recentLabs: string[];                         // lessons whose lab was used, newest first
  started: Record<string, number>;              // lessonId -> first opened (in progress until completed)
  hints: Record<string, number>;                // lessonId -> hints used (practical hint, debug solution shown)
  practicalTries: Record<string, number>;       // lessonId -> answers submitted to the practical task
  /** Practice page answers, kept apart from lesson completion: exercise key -> first result, tries, latest result */
  practice: Record<string, { first: boolean; tries: number; last: boolean; at: number }>;
  /** learning goal chosen at onboarding (null = skipped); undefined = not asked yet */
  goal?: GoalId | null;
  dailyMinutes: number;                         // study time per day the learner planned
  // advancedPanels = the workspace's Advanced mode (all debugger controls); false = Beginner mode
  // lessonMode: guided = one stage at a time; full = the whole lesson on one page (default from the goal)
  settings: { theme: 'dark' | 'light'; motion: 'full' | 'reduced'; advancedPanels: boolean; lessonMode?: 'guided' | 'full' };
}

export type GoalId = 'beginner' | 'c' | 'linux' | 'net' | 'kernel' | 'asic';

const KEY = 'b2h-progress-v1';
const DAY = 86400000;
export const REVIEW_INTERVALS = [1, 3, 7, 16, 35]; // days per Leitner box

const empty = (): Progress => ({
  completed: {}, quiz: {}, bookmarks: [], notes: {}, code: {}, debug: {}, review: {}, recent: [], labBookmarks: [], recentLabs: [],
  started: {}, hints: {}, practicalTries: {}, practice: {}, dailyMinutes: 30,
  settings: { theme: 'light', motion: 'full', advancedPanels: false },
});

let state: Progress = empty();
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const p = JSON.parse(raw); state = { ...empty(), ...p, settings: { ...empty().settings, ...p.settings } }; }
    // no saved choice yet: follow the system's light / dark preference
    if (!raw || !JSON.parse(raw).settings?.theme) state.settings.theme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch { /* corrupted storage: start fresh */ }
}

/** Records a Practice answer. It never changes lesson completion or the lesson's own quiz record. */
export function recordPractice(key: string, ok: boolean) {
  update(p => {
    const r = p.practice[key];
    p.practice[key] = r ? { first: r.first, tries: r.tries + 1, last: ok, at: Date.now() } : { first: ok, tries: 1, last: ok, at: Date.now() };
  });
}

export function update(fn: (p: Progress) => void) {
  load();
  const next: Progress = JSON.parse(JSON.stringify(state));
  fn(next);
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ }
  listeners.forEach(l => l());
}

function subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); }
const serverSnapshot = empty();

export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, () => { load(); return state; }, () => serverSnapshot);
}

export function markComplete(id: string) {
  update(p => {
    if (!p.completed[id]) p.completed[id] = Date.now();
    if (!p.review[id]) p.review[id] = { box: 0, due: Date.now() + REVIEW_INTERVALS[0] * DAY };
  });
}

export function recordReview(id: string, correct: boolean) {
  update(p => {
    const r = p.review[id] ?? { box: 0, due: 0 };
    r.box = correct ? Math.min(r.box + 1, REVIEW_INTERVALS.length - 1) : 0;
    r.due = Date.now() + REVIEW_INTERVALS[r.box] * DAY;
    p.review[id] = r;
  });
}

export function toggleBookmark(id: string) {
  update(p => { p.bookmarks = p.bookmarks.includes(id) ? p.bookmarks.filter(b => b !== id) : [...p.bookmarks, id]; });
}

export function visit(id: string) {
  load();
  if (state.recent[0] === id && state.started[id]) return;
  update(p => { p.recent = [id, ...p.recent.filter(r => r !== id)].slice(0, 8); p.started[id] ??= Date.now(); });
}

export function toggleLabBookmark(id: string) {
  update(p => { p.labBookmarks = p.labBookmarks.includes(id) ? p.labBookmarks.filter(b => b !== id) : [...p.labBookmarks, id]; });
}
/** Called on the first interaction with a lesson's lab. */
export function usedLab(id: string) {
  load();
  if (state.recentLabs[0] === id) return;
  update(p => { p.recentLabs = [id, ...p.recentLabs.filter(r => r !== id)].slice(0, 12); });
}

export function resetAll() { update(p => { Object.assign(p, empty(), { settings: p.settings }); }); }

export function usedHint(id: string) { update(p => { p.hints[id] = (p.hints[id] ?? 0) + 1; }); }
export function triedPractical(id: string) { update(p => { p.practicalTries[id] = (p.practicalTries[id] ?? 0) + 1; }); }
export function setGoal(goal: GoalId | null, dailyMinutes?: number) {
  update(p => { p.goal = goal; if (dailyMinutes) p.dailyMinutes = dailyMinutes; });
}

// ---- export / import -------------------------------------------------------------------------
const EXPORT_FORMAT = 'b2h-progress';

/** Everything this browser stores about the learner, as a JSON file's text. */
export function exportProgress(): string {
  load();
  return JSON.stringify({ format: EXPORT_FORMAT, version: 1, exportedAt: new Date().toISOString(), progress: state }, null, 2);
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const ids = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);

/**
 * Merge an exported file into the current progress. Nothing is lost: completions keep the earliest
 * date, quiz first attempts already recorded here win, notes that differ are both kept, lists are
 * united, counters take the larger value. Throws with a readable message for a file that is not ours.
 */
export function importProgress(text: string): { lessons: number; notes: number } {
  let j: unknown;
  try { j = JSON.parse(text); } catch { throw new Error('This file is not JSON.'); }
  if (!isObj(j) || j.format !== EXPORT_FORMAT || !isObj(j.progress)) throw new Error('This is not a progress file exported from this site.');
  const inc = j.progress as Partial<Progress>;
  let lessons = 0; let notes = 0;
  update(p => {
    for (const [id, t] of Object.entries(isObj(inc.completed) ? inc.completed : {})) {
      if (typeof t !== 'number') continue;
      if (!p.completed[id]) lessons++;
      p.completed[id] = Math.min(p.completed[id] ?? t, t);
    }
    for (const [id, qs] of Object.entries(isObj(inc.quiz) ? inc.quiz : {})) {
      if (!isObj(qs)) continue;
      p.quiz[id] = { ...Object.fromEntries(Object.entries(qs).filter(([, v]) => typeof v === 'boolean')), ...(p.quiz[id] ?? {}) };
    }
    for (const [id, n] of Object.entries(isObj(inc.notes) ? inc.notes : {})) {
      if (typeof n !== 'string' || !n.trim()) continue;
      const mine = p.notes[id] ?? '';
      if (mine.includes(n)) continue;
      p.notes[id] = mine ? `${mine}\n\n${n}` : n; notes++;
    }
    for (const [id, c] of Object.entries(isObj(inc.code) ? inc.code : {})) if (typeof c === 'string' && p.code[id] === undefined) p.code[id] = c;
    for (const [id, d] of Object.entries(isObj(inc.debug) ? inc.debug : {})) {
      if (!isObj(d)) continue;
      const cur = p.debug[id] ?? { attempts: 0, revealed: false };
      p.debug[id] = { attempts: Math.max(cur.attempts, Number(d.attempts) || 0), revealed: cur.revealed || d.revealed === true };
    }
    for (const [id, r] of Object.entries(isObj(inc.review) ? inc.review : {})) {
      if (!isObj(r) || typeof r.box !== 'number' || typeof r.due !== 'number') continue;
      if (!p.review[id] || r.box > p.review[id].box) p.review[id] = { box: r.box, due: r.due };
    }
    for (const k of ['started', 'hints', 'practicalTries'] as const) {
      for (const [id, v] of Object.entries(isObj(inc[k]) ? inc[k]! : {})) {
        if (typeof v !== 'number') continue;
        p[k][id] = k === 'started' ? Math.min(p[k][id] ?? v, v) : Math.max(p[k][id] ?? 0, v);
      }
    }
    for (const [k, r] of Object.entries(isObj(inc.practice) ? inc.practice : {})) {
      if (!isObj(r) || typeof r.first !== 'boolean' || typeof r.tries !== 'number') continue;
      if (!p.practice[k]) p.practice[k] = { first: r.first, tries: r.tries, last: r.last === true, at: Number(r.at) || 0 };
    }
    p.bookmarks = [...new Set([...p.bookmarks, ...ids(inc.bookmarks)])];
    p.labBookmarks = [...new Set([...p.labBookmarks, ...ids(inc.labBookmarks)])];
    p.recent = [...new Set([...p.recent, ...ids(inc.recent)])].slice(0, 8);
    p.recentLabs = [...new Set([...p.recentLabs, ...ids(inc.recentLabs)])].slice(0, 12);
    if (p.goal === undefined && inc.goal !== undefined) p.goal = inc.goal;
  });
  return { lessons, notes };
}
