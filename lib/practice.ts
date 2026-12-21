import type { Lesson, QuizQ } from './lesson-types';
import { COURSES, courseOf } from '@/content/courses';

// Practice is built from the exercises the lessons already contain, classified by what they ask the learner to do.
export type PracticeKind = 'predict' | 'memory' | 'bits' | 'bugs' | 'practical' | 'systems' | 'concept';
export const KIND_LABEL: Record<PracticeKind, string> = {
  predict: 'Predict the output', memory: 'Memory prediction', bits: 'Bit manipulation', bugs: 'Find the bug',
  practical: 'Practical tasks', systems: 'Systems programming', concept: 'Concept checks',
};
export const KIND_BLURB: Record<PracticeKind, string> = {
  predict: 'Read a piece of code and work out what it prints or computes.',
  memory: 'Addresses, sizes, bytes, pointers, the stack and the heap.',
  bits: 'Binary, hexadecimal, masks, shifts and two’s complement.',
  bugs: 'A program with a real bug: run it, observe, find the cause, fix it.',
  practical: 'A task with one exact answer — the same tasks that complete each lesson.',
  systems: 'Processes, system calls, networking, the kernel, drivers and hardware.',
  concept: 'Questions about how and why things work.',
};
const SYSTEMS = new Set(['os', 'syscalls', 'net', 'kernel', 'drivers', 'hw', 'debug']);
const MEMORY_RE = /\b(address|addresses|pointer|pointers|bytes?|sizeof|stack|heap|malloc|free\(|alignment|padding|offset|segment|endian)/i;
const BITS_RE = /(<<|>>|\b0x[0-9a-f]+|\bbits?\b|binary|mask|two.s complement|\^|~|hexadecimal)/i;

export interface Exercise {
  key: string; kind: PracticeKind; tags: PracticeKind[]; lessonId: string; lessonTitle: string; course: string; level: Lesson['level'];
  quiz?: QuizQ; debug?: Lesson['debug']; practical?: Lesson['practical'];
}

export function exercisesOf(lessons: Lesson[]): Exercise[] {
  const out: Exercise[] = [];
  for (const l of lessons) {
    const c = courseOf(l.id)?.id ?? '';
    const base = { lessonId: l.id, lessonTitle: l.title, course: c, level: l.level };
    l.quiz.forEach((q, i) => {
      const text = `${q.q} ${q.code ?? ''} ${q.options.join(' ')}`;
      const tags: PracticeKind[] = [];
      if (q.code) tags.push('predict');
      if (c === 'memory' || MEMORY_RE.test(text)) tags.push('memory');
      if (c === 'binary' || BITS_RE.test(text)) tags.push('bits');
      if (SYSTEMS.has(c)) tags.push('systems');
      if (!q.code) tags.push('concept');
      const kind = tags.includes('systems') ? 'systems' : tags.includes('bits') && c === 'binary' ? 'bits' : tags.includes('memory') && c === 'memory' ? 'memory' : q.code ? 'predict' : 'concept';
      out.push({ ...base, key: `${l.id}:q${i}`, kind, tags, quiz: q });
    });
    out.push({ ...base, key: `${l.id}:debug`, kind: 'bugs', tags: ['bugs', ...(SYSTEMS.has(c) ? ['systems' as const] : [])], debug: l.debug });
    out.push({ ...base, key: `${l.id}:practical`, kind: 'practical', tags: ['practical', ...(SYSTEMS.has(c) ? ['systems' as const] : [])], practical: l.practical });
  }
  return out;
}

export const COURSE_IDS = COURSES.map(c => c.id);
