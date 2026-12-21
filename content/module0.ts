import { Lesson } from '../lib/lesson-types';

// Module 0: Computer and programming fundamentals — the beginner entry (lessons f01–f13).
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 0, status: 'ready' });

export const module0: Lesson[] = [
];
void L;
