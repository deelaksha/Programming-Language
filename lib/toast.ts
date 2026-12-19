'use client';
// Minimal notification queue; <Toaster/> in the shell renders it in an aria-live region.
import { useSyncExternalStore } from 'react';

export interface Toast { id: number; text: string; tone: 'ok' | 'info' | 'err' }
let items: Toast[] = [];
let n = 0;
const ls = new Set<() => void>();
const emit = () => ls.forEach(l => l());

export function toast(text: string, tone: Toast['tone'] = 'ok') {
  const id = ++n;
  items = [...items.slice(-2), { id, text, tone }];
  emit();
  setTimeout(() => { items = items.filter(t => t.id !== id); emit(); }, 2800);
}
export function useToasts(): Toast[] {
  return useSyncExternalStore(l => { ls.add(l); return () => ls.delete(l); }, () => items, () => items);
}
