// Client-safe curriculum index (metadata only). Full lessons come from content/curriculum.ts on the server.
import { CATALOG, CAPSTONES } from './catalog.data';
import type { CatalogLesson } from './catalog-types';
export type { CatalogLesson, CatalogModule } from './catalog-types';

export { CAPSTONES };
export const MODULES = CATALOG;
const ALL: CatalogLesson[] = CATALOG.flatMap(m => m.lessons);
const READY = ALL.filter(l => l.status === 'ready');
const BY_ID = new Map(ALL.map(l => [l.id, l]));

export function allLessons(): CatalogLesson[] { return ALL; }
export function readyLessons(): CatalogLesson[] { return READY; }
export function lessonById(id: string): CatalogLesson | undefined { return BY_ID.get(id); }
export function nextLesson(id: string): CatalogLesson | undefined { const i = READY.findIndex(l => l.id === id); return i >= 0 ? READY[i + 1] : undefined; }
export function prevLesson(id: string): CatalogLesson | undefined { const i = READY.findIndex(l => l.id === id); return i > 0 ? READY[i - 1] : undefined; }
