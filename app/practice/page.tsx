import Link from 'next/link';
import { allLessons } from '@/content/curriculum';
import { COURSES } from '@/content/courses';
import { exercisesOf, KIND_BLURB, KIND_LABEL, type PracticeKind } from '@/lib/practice';
import PracticeCards from '@/components/PracticeCards';
import LabsView from '@/components/LabsView';
import PracticeHistory from '@/components/PracticeHistory';

export const metadata = { title: 'Practice — Binary to Hardware' };
const ALL = exercisesOf(allLessons().filter(l => l.status === 'ready'));
const KINDS: PracticeKind[] = ['predict', 'memory', 'bits', 'bugs', 'practical', 'systems', 'concept'];
const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
const PER = 20;

type SP = { view?: string; course?: string; level?: string; page?: string };

export default function Practice({ searchParams }: { searchParams: SP }) {
  const view = searchParams.view ?? '';
  const course = searchParams.course ?? '';
  const level = searchParams.level ?? '';
  const page = Math.max(1, Number(searchParams.page) || 1);
  const href = (p: Partial<SP>) => {
    const q = new URLSearchParams(Object.entries({ view, course, level, ...p }).filter(([k, v]) => v && k !== 'page' || (k === 'page' && v && v !== '1')) as [string, string][]);
    const s = q.toString(); return `/practice${s ? `?${s}` : ''}`;
  };
  const isKind = (KINDS as string[]).includes(view);
  const pool = ALL.filter(x => (!course || x.course === course) && (!level || x.level === level));
  const items = isKind ? pool.filter(x => x.tags.includes(view as PracticeKind)) : [];
  const pages = Math.max(1, Math.ceil(items.length / PER));
  const shown = items.slice((page - 1) * PER, page * PER);

  return (
    <div className="page practice">
      <div className="page-head">
        <h1>Practice</h1>
        <p>Choose a skill to practise. You can retry any exercise without losing lesson credit.</p>
        <div className="hero-actions"><Link href="/c-basics">Guided exercises</Link><Link href="/syntax">C syntax lab</Link><Link href="/learn#projects">Mini projects</Link></div>
        <PracticeHistory />
      </div>
      <nav className="px-kinds" aria-label="Kind of exercise">
        {KINDS.map(k => {
          const n = pool.filter(x => x.tags.includes(k)).length;
          return (
            <Link key={k} href={href({ view: k, page: '1' })} className={view === k ? 'on' : ''} aria-current={view === k ? 'page' : undefined}>
              <b>{KIND_LABEL[k]}</b><span>{KIND_BLURB[k]}</span><small>{n} exercise{n === 1 ? '' : 's'}</small>
            </Link>
          );
        })}
        <Link href={href({ view: 'labs', page: '1' })} className={view === 'labs' ? 'on' : ''} aria-current={view === 'labs' ? 'page' : undefined}>
          <b>Laboratories</b><span>Interactive experiments: change the inputs and watch the bits, memory or packets change.</span><small>every lab</small>
        </Link>
      </nav>
      {isKind && (
        <div className="px-filters">
          <div className="chips" role="group" aria-label="Difficulty">
            <Link className={`chip-link ${!level ? 'on' : ''}`} href={href({ level: '', page: '1' })}>All levels</Link>
            {LEVELS.map(l => <Link key={l} className={`chip-link ${level === l ? 'on' : ''}`} href={href({ level: l, page: '1' })}>{l}</Link>)}
          </div>
          <div className="chips" role="group" aria-label="Course">
            <Link className={`chip-link ${!course ? 'on' : ''}`} href={href({ course: '', page: '1' })}>All courses</Link>
            {COURSES.map(c => <Link key={c.id} className={`chip-link ${course === c.id ? 'on' : ''}`} href={href({ course: c.id, page: '1' })}>{c.title}</Link>)}
          </div>
        </div>
      )}
      {view === 'labs' ? <LabsView embedded /> : !isKind ? (
        <p className="muted px-start">Choose a kind of exercise above to begin. Start with <Link href={href({ view: 'predict', level: 'beginner', page: '1' })}>beginner output prediction</Link>.</p>
      ) : (
        <>
          <p className="small muted">{items.length} exercise{items.length === 1 ? '' : 's'}{items.length > PER ? ` · page ${page} of ${pages}` : ''}</p>
          {shown.length ? <PracticeCards key={`${view}-${course}-${level}-${page}`} items={shown} /> : <p className="muted">No exercise of this kind for these filters.</p>}
          {pages > 1 && (
            <nav className="px-pages" aria-label="Pages">
              {page > 1 ? <Link className="btn" href={href({ page: String(page - 1) })}>Previous</Link> : <span />}
              <span className="small muted">Page {page} of {pages}</span>
              {page < pages ? <Link className="btn primary" href={href({ page: String(page + 1) })}>Next page</Link> : <span />}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
