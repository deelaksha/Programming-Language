'use client';
import Link from 'next/link';
import { MODULES } from '@/content/catalog';
import { COURSES, courseOf } from '@/content/courses';
import { useProgress } from '@/lib/progress';
import { Ring } from './Shell';
import Icon from './ui/Icon';

/** The whole curriculum in learning order: the same courses, groups and completion state as /learn and the
 *  course pages. Earlier versions numbered lessons by module; the old numbers are mapped at the end. */
export default function CurriculumView() {
  const prog = useProgress();
  const total = COURSES.reduce((n, c) => n + c.lessons.length, 0);
  return (
    <div className="page">
      <div className="page-head">
        <h1>Curriculum overview</h1>
        <p>All {total} lessons in learning order, as {COURSES.length} courses. This is the same order as <Link href="/learn">Learn</Link> and the course pages; open a course to see its lessons.</p>
      </div>
      <div className="cur-mods">
        {COURSES.map((c, ci) => {
          const done = c.lessons.filter(l => prog.completed[l.id]).length;
          return (
            <details key={c.id} className="cur-mod">
              <summary>
                <span className="cur-n">{ci + 1}</span>
                <span className="cur-t"><b>{c.title}</b><small>{c.blurb}</small></span>
                <span className="cur-prog">{done}/{c.lessons.length}<Ring value={done / c.lessons.length} size={18} label={`${done} of ${c.lessons.length} completed`} /></span>
              </summary>
              {c.groups.map(g => (
                <div key={g.title} className="cur-group">
                  <h3 className="cur-gh">{g.title}</h3>
                  <ul>
                    {g.lessons.map(l => (
                      <li key={l.id}><Link href={`/learn/${l.id}`}>
                        {prog.completed[l.id] ? <Icon name="check" size={14} className="ok-text" label="completed" /> : <span className="lst-dot" aria-hidden />}
                        <span>{l.title}</span>{l.lab && <span className="tag sm" data-tip="Has an interactive lab">lab</span>}</Link></li>
                    ))}
                  </ul>
                </div>
              ))}
              <p className="small"><Link href={`/courses/${c.id}`}>Open the {c.title} course page</Link></p>
            </details>
          );
        })}
      </div>

      <details className="cur-legacy">
        <summary className="small">Earlier module numbers and where their lessons are now</summary>
        <table className="small">
          <thead><tr><th>Module</th><th>Title</th><th>Now in</th></tr></thead>
          <tbody>
            {MODULES.filter(m => m.lessons.some(l => l.status === 'ready')).map(m => {
              const cs = [...new Set(m.lessons.filter(l => l.status === 'ready').map(l => courseOf(l.id)?.title).filter(Boolean))];
              return <tr key={m.n}><td>{m.n}</td><td>{m.title}</td><td>{cs.join(', ')}</td></tr>;
            })}
          </tbody>
        </table>
        <p className="small muted">Lesson addresses did not change: an old link or bookmark to a lesson still opens it, and its progress is kept.</p>
      </details>
    </div>
  );
}
