'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { lessonById } from '@/content/curriculum';
import { recordReview, REVIEW_INTERVALS, useProgress } from '@/lib/progress';
import { QuizQuestion } from './LessonView';

/** Spaced repetition: completed lessons come back after 1, 3, 7, 16 and 35 days; a wrong answer resets the interval. */
export default function ReviewView() {
  const prog = useProgress();
  const [now] = useState(() => Date.now());
  const due = useMemo(() => Object.entries(prog.review).filter(([, r]) => r.due <= now).map(([id]) => id), [prog.review, now]);
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const upcoming = Object.entries(prog.review).filter(([, r]) => r.due > now).sort((a, b) => a[1].due - b[1].due);
  return (
    <div className="content">
      <h1>Review</h1>
      <p className="muted">Each completed lesson returns for a prediction question after {REVIEW_INTERVALS.join(', ')} days. Answering correctly moves it to a longer interval; a mistake brings it back tomorrow.</p>
      {due.length === 0 && <div className="callout info">Nothing is due right now. {Object.keys(prog.review).length === 0 ? 'Complete a lesson (its practical task) to start your review schedule.' : ''}</div>}
      {due.map(id => {
        const l = lessonById(id); if (!l || !l.quiz.length) return null;
        const box = prog.review[id]?.box ?? 0;
        const q = l.quiz[(box + Math.floor(now / 86400000)) % l.quiz.length];
        return (
          <div key={id} className="section"><header><h2 style={{ fontSize: 16 }}><Link href={`/learn/${id}`}>{l.title}</Link></h2></header>
            <div className="body">
              <QuizQuestion q={q} onAnswer={ok => { if (!(id in answered)) { setAnswered(a => ({ ...a, [id]: ok })); recordReview(id, ok); } }} />
            </div>
          </div>
        );
      })}
      {upcoming.length > 0 && (<>
        <h2 style={{ marginTop: 20 }}>Upcoming</h2>
        <ul className="small">{upcoming.map(([id, r]) => <li key={id}>{lessonById(id)?.title} — {new Date(r.due).toLocaleDateString()} (interval {REVIEW_INTERVALS[r.box]} days)</li>)}</ul>
      </>)}
    </div>
  );
}
