import type { Lesson } from '../lib/lesson-types';

/** What navigation, search and the dashboard need about a lesson — not its body. */
export interface CatalogLesson {
  id: string; module: number; title: string; level: Lesson['level']; status: Lesson['status'];
  plannedStage?: number; summary: string; terms: string[]; quizCount: number;
  /** lesson ids to finish first */
  prereqs: string[];
  /** estimated study time in minutes (reading plus activities) */
  minutes: number;
  lab?: { id: string; category: LabCategory; objective: string };
  /** how the lesson's program runs: real gcc + gdb, the simulator, or there is none */
  exec: 'real' | 'sim' | 'none';
}
export const LAB_CATEGORIES = [
  'Binary and number systems', 'Digital electronics', 'CPU architecture', 'C programming',
  'Compilation and executable internals', 'Memory and pointers', 'Data structures and algorithms',
  'Operating systems', 'Linux programming', 'Debugging and performance', 'Networking', 'Kernel programming',
  'Device drivers', 'ASIC', 'SONiC',
] as const;
export type LabCategory = typeof LAB_CATEGORIES[number];
export interface CatalogModule { n: number; title: string; stage: number; blurb: string; lessons: CatalogLesson[] }
