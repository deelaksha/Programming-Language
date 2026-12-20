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
  // advancedPanels = the workspace's Advanced mode (all debugger controls); false = Beginner mode
  settings: { theme: 'dark' | 'light'; motion: 'full' | 'reduced'; advancedPanels: boolean };
}

const KEY = 'b2h-progress-v1';
const DAY = 86400000;
export const REVIEW_INTERVALS = [1, 3, 7, 16, 35]; // days per Leitner box

const empty = (): Progress => ({
  completed: {}, quiz: {}, bookmarks: [], notes: {}, code: {}, debug: {}, review: {}, recent: [], labBookmarks: [], recentLabs: [],
  settings: { theme: 'dark', motion: 'full', advancedPanels: false },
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
  } catch { /* corrupted storage: start fresh */ }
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
  if (state.recent[0] === id) return;
  update(p => { p.recent = [id, ...p.recent.filter(r => r !== id)].slice(0, 8); });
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
