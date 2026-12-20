import type { Lesson } from '../lib/lesson-types';

/** What navigation, search and the dashboard need about a lesson — not its body. */
export interface CatalogLesson {
  id: string; module: number; title: string; level: Lesson['level']; status: Lesson['status'];
  plannedStage?: number; summary: string; terms: string[]; quizCount: number;
  lab?: { id: string };
}
export interface CatalogModule { n: number; title: string; stage: number; blurb: string; lessons: CatalogLesson[] }
