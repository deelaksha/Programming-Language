import { readyLessons, type CatalogLesson } from '@/content/catalog';

// A lesson split into short parts keeps its id as the overview ("m3-vars"); its parts are "m3-vars.1", "m3-vars.2", …
// The parts are ordinary lessons, so progress, search, practice and the course order treat them like any other.
export const parentOf = (id: string) => (/^(.+)\.\d+$/.exec(id)?.[1]);
export const partNumber = (id: string) => Number(/\.(\d+)$/.exec(id)?.[1] ?? 0);
export function partsOf(parentId: string): CatalogLesson[] {
  return readyLessons().filter(l => parentOf(l.id) === parentId).sort((a, b) => partNumber(a.id) - partNumber(b.id));
}
