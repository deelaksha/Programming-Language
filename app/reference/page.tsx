import { REFERENCE } from '@/content/reference';
import { COURSE_ORDER } from '@/content/courses';
import { lessonById } from '@/content/curriculum';
import type { Lesson } from '@/lib/lesson-types';
import ReferenceIndex, { type ErrRow, type TermRow } from '@/components/reference/ReferenceIndex';

export const metadata = {
  title: 'C and Linux reference — Binary to Hardware',
  description: 'C keywords, operators, types, format specifiers, library functions and Linux system calls, plus networking, common errors and a glossary.',
  alternates: { canonical: '/reference' },
};

// strips the inline markup the lessons use (`code`, **bold**) for plain index text
const plain = (s: string) => s.replace(/\*\*/g, '');

export default function Reference() {
  const rows = REFERENCE.map(({ id, name, cat, group, summary, aliases }) => ({ id, name, cat, group, summary, aliases }));
  // the existing records, cross-indexed: every lesson's bug and every lesson's terms, in learning order
  const lessons = COURSE_ORDER.map(c => lessonById(c.id)).filter((l): l is Lesson => !!l);
  const errors: ErrRow[] = lessons.filter(l => l.debug?.brief).map(l => ({
    lesson: l.id, title: l.title, brief: plain(l.debug.brief), cause: plain(l.debug.rootCause), fix: plain(l.debug.fix) }));
  const seen = new Set<string>();
  const terms: TermRow[] = [];
  for (const l of lessons) for (const t of l.terms ?? []) {
    const k = t.term.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k); terms.push({ term: t.term, meaning: plain(t.meaning), lesson: l.id, title: l.title });
  }
  terms.sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }));
  return (
    <div className="page ref-page">
      <div className="page-head">
        <h1>Reference</h1>
        <p>C keywords, operators, data types, printf and scanf format specifiers, standard library functions and Linux system calls. Every entry has the syntax,
          what it does, working examples, the behavior to know and the common mistakes. Every example was compiled with gcc and its output checked.
          The Networking, Errors and Glossary views gather the socket calls, every lesson&rsquo;s bug with its cause and fix, and every term the lessons define.</p>
      </div>
      <ReferenceIndex rows={rows} errors={errors} terms={terms} />
    </div>
  );
}
