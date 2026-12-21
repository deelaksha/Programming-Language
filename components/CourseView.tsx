'use client';
import Link from 'next/link';
import { COURSES, courseById } from '@/content/courses';
import { useProgress } from '@/lib/progress';
import Icon from './ui/Icon';

/** A course's home: what it covers, where to start, and every lesson by topic. */
export default function CourseView({ id }: { id: string }) {
  const prog = useProgress();
  const c = courseById(id)!;
  const i = COURSES.indexOf(c);
  const done = c.lessons.filter(l => prog.completed[l.id]).length;
  const next = c.lessons.find(l => !prog.completed[l.id]) ?? c.lessons[0];
  const minutes = c.lessons.reduce((a, l) => a + l.minutes, 0);
  return (
    <div className="page course-page">
      <nav className="eyebrow" aria-label="Breadcrumb"><Link href="/learn">Learn</Link><Icon name="chevronRight" size={12} /><span>Course {i + 1} of {COURSES.length}</span></nav>
      <header className="course-head">
        <span className="cc-icon lg"><Icon name={c.icon} size={26} /></span>
        <div>
          <h1>{c.title}</h1>
          <p className="lead">{c.blurb}</p>
          <p className="small muted">{c.lessons.length} lessons · about {Math.round(minutes / 60)} hours{done ? ` · ${done} completed` : ''}</p>
          <div className="hero-actions">
            <Link className="btn primary lg" href={`/learn/${next.id}`}>{done === 0 ? 'Start the course' : done === c.lessons.length ? 'Review the course' : 'Continue'}<Icon name="arrowRight" size={16} /></Link>
            {i + 1 < COURSES.length && <Link className="btn ghost" href={`/courses/${COURSES[i + 1].id}`}>Next course: {COURSES[i + 1].title}</Link>}
          </div>
        </div>
      </header>
      {c.groups.map(g => (
        <section key={g.title} className="course-group" aria-labelledby={`g-${g.title}`}>
          <h2 id={`g-${g.title}`}>{g.title}</h2>
          <ol className="lesson-list">
            {g.lessons.map(l => {
              const d = !!prog.completed[l.id];
              return (
                <li key={l.id}>
                  <Link href={`/learn/${l.id}`} className={d ? 'done' : ''}>
                    <span className="ll-state" aria-hidden>{d ? <Icon name="check" size={14} /> : null}</span>
                    <span className="ll-body"><b>{l.title}</b><span>{l.summary}</span></span>
                    <span className="ll-meta">{l.level} · {l.minutes} min{d && <span className="sr-only"> (completed)</span>}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
