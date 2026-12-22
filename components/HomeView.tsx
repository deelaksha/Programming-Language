'use client';
import Link from 'next/link';
import { RecentLesson } from './StudyPath';
import { SearchBox } from './Shell';
import { COURSES, COURSE_ORDER } from '@/content/courses';
import { useProgress } from '@/lib/progress';
import Icon from './ui/Icon';

/** Home: a banner, then every course in order as a card with its progress. */
export default function HomeView() {
  const prog = useProgress();
  return <div className="pk-home">
    <header className="pk-banner pk-hero">
      <div>
        <p className="pk-kicker">{COURSES.length} courses &nbsp;/&nbsp; {COURSE_ORDER.length} lessons</p>
        <h1>Binary → Hardware</h1>
        <p className="pk-summary">Learn systems programming one short lesson at a time: read the example, run it, take the quiz, go to the next.</p>
        <SearchBox variant="hero" />
        <div className="pk-hero-go">
          <Link className="pk-primary" href={`/learn/${COURSE_ORDER[0].id}`}>Start at lesson 1</Link>
          <RecentLesson />
        </div>
      </div>
    </header>
    <div className="pk-course-grid">
      {COURSES.map((c, i) => {
        const done = c.lessons.filter(l => prog.completed[l.id]).length;
        const next = c.lessons.find(l => !prog.completed[l.id]) ?? c.lessons[0];
        return <section key={c.id} className="pk-card pk-course-card" aria-labelledby={`c-${c.id}`}>
          <p className="pk-kicker"><Icon name={c.icon} size={15} />Course {String(i + 1).padStart(2, '0')}</p>
          <h2 id={`c-${c.id}`}>{c.title}</h2>
          <p>{c.blurb}</p>
          <div className="pk-progress"><span>{c.lessons.length} lessons</span><span>{done} / {c.lessons.length}</span></div>
          <div className="pk-bar" aria-hidden><div style={{ width: `${(done / c.lessons.length) * 100}%` }} /></div>
          <div className="pk-card-actions">
            <Link className="pk-primary" href={`/learn/${next.id}`}>{done ? 'Continue' : 'Start'}</Link>
            <Link className="pk-secondary" href={`/courses/${c.id}`}>All lessons</Link>
          </div>
        </section>;
      })}
    </div>
  </div>;
}
