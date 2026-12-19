'use client';
// Interface preferences (panel sizes, collapsed panels…), kept apart from learning progress.
import { useSyncExternalStore } from 'react';

export interface UiPrefs {
  sidebarClosed: boolean;
  split: number;            // code / inspector split, percent
  inspCollapsed: boolean;
  termCollapsed: boolean;
  wrap: boolean;            // word-wrap long code lines
}
const KEY = 'b2h-ui-v1';
const DEFAULTS: UiPrefs = { sidebarClosed: false, split: 54, inspCollapsed: false, termCollapsed: false, wrap: false };
let state = DEFAULTS, loaded = false;
const ls = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try { state = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* ignore */ }
}
export function setUi(patch: Partial<UiPrefs>) {
  load();
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ }
  ls.forEach(l => l());
}
export function useUi(): UiPrefs {
  return useSyncExternalStore(l => { ls.add(l); return () => ls.delete(l); }, () => { load(); return state; }, () => DEFAULTS);
}
