'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { lessonById } from '@/content/curriculum';
import { recordReview, REVIEW_INTERVALS, useProgress } from '@/lib/progress';
import { QuizQuestion } from './LessonView';
import Icon from './ui/Icon';

/** Spaced repetition: completed lessons come back after 1, 3, 7, 16 and 35 days; a wrong answer resets the interval. */
export default function ReviewView() {
  const prog = useProgress();
  const [now] = useState(() => Date.now());
  const due = useMemo(() => Object.entries(prog.review).filter(([, r]) => r.due <= now).map(([id]) => id), [prog.review, now]);
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const upcoming = Object.entries(prog.review).filter(([, r]) => r.due > now).sort((a, b) => a[1].due - b[1].due);
  const doneCount = Object.keys(answered).length;
  return (
    <div className="page">
      <div className="page-head">
        <h1>Review</h1>
        <p>Each completed lesson returns for one prediction question after {REVIEW_INTERVALS.join(', ')} days. A correct first answer moves it to a longer interval; a mistake brings it back tomorrow.</p>
      </div>
      {due.length > 0 && (
        <div className="quiz-top" style={{ maxWidth: 900 }}>
          <span className="small muted">{doneCount} of {due.length} reviewed</span>
          <div className="bar accent" aria-hidden><div style={{ width: `${(doneCount / due.length) * 100}%` }} /></div>
        </div>
      )}
      {due.length === 0 && (
        <div className="callout info" style={{ maxWidth: 900 }}><Icon name="info" /><div>Nothing is due right now. {Object.keys(prog.review).length === 0 ? 'Complete a lesson (its practical task) to start your review schedule.' : 'Come back when the next review is due.'}</div></div>
      )}
      {due.map(id => {
        const l = lessonById(id); if (!l || !l.quiz.length) return null;
        const box = prog.review[id]?.box ?? 0;
        const q = l.quiz[(box + Math.floor(now / 86400000)) % l.quiz.length];
        return (
          <div key={id} style={{ maxWidth: 900 }}>
            <div className="eyebrow" style={{ marginTop: 20 }}><Link href={`/learn/${id}`}>{l.title}</Link><span>· interval {REVIEW_INTERVALS[box]} days</span>
              {id in answered && <span className={`tag ${answered[id] ? 'real' : 'sim'}`}>{answered[id] ? 'moved to a longer interval' : 'back tomorrow'}</span>}</div>
            <QuizQuestion q={q} onAnswer={ok => { if (!(id in answered)) { setAnswered(a => ({ ...a, [id]: ok })); recordReview(id, ok); } }} />
          </div>
        );
      })}
      {due.length > 0 && doneCount === due.length && <div className="complete-banner" role="status"><Icon name="check" size={22} /><b>Review finished for today.</b></div>}
      {upcoming.length > 0 && (
        <section style={{ marginTop: 40, maxWidth: 900 }}>
          <h2 style={{ fontSize: 18, marginBottom: 8 }}>Upcoming</h2>
          <div className="list card" style={{ padding: '4px 16px' }}>
            {upcoming.map(([id, r]) => <Link key={id} href={`/learn/${id}`}>{lessonById(id)?.title}<small>{new Date(r.due).toLocaleDateString()} · every {REVIEW_INTERVALS[r.box]} days</small></Link>)}
          </div>
        </section>
      )}
    </div>
  );
}
