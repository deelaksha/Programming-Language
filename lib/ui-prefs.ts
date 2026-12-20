'use client';
// Interface preferences (panel sizes, collapsed panels…), kept apart from learning progress.
import { useSyncExternalStore } from 'react';

export interface UiPrefs {
  sidebarClosed: boolean;
  split: number;            // code / inspector split, percent
  inspCollapsed: boolean;
  termCollapsed: boolean;
  wrap: boolean;            // word-wrap long code lines
  sbWidth: number;          // sidebar width, px (260–360)
  sbExpanded: Record<string, boolean>;   // module number -> expanded in the sidebar
  termHeight: number;       // terminal height in the workspace, px
  codeFont: number;         // code font size in the workspace, px (12–20)
}
const KEY = 'b2h-ui-v1';
const DEFAULTS: UiPrefs = { sidebarClosed: false, split: 54, inspCollapsed: false, termCollapsed: false, wrap: false, sbWidth: 288, sbExpanded: {}, termHeight: 180, codeFont: 14 };
/** the workspace's layout settings and their defaults, for "Restore default layout" */
export const WORKSPACE_DEFAULTS: Partial<UiPrefs> = { split: 54, inspCollapsed: false, termCollapsed: false, wrap: false, termHeight: 180, codeFont: 14 };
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
export const SB_MIN = 260, SB_MAX = 360;
export function useUi(): UiPrefs {
  return useSyncExternalStore(l => { ls.add(l); return () => ls.delete(l); }, () => { load(); return state; }, () => DEFAULTS);
}
