'use client';
import Link from 'next/link';
import { lessonById } from '@/content/catalog';
import { useProgress } from '@/lib/progress';

/** The learner's Practice record: how many tried, first-try accuracy, and lessons worth revisiting. */
export default function PracticeHistory() {
  const prog = useProgress();
  const rs = Object.entries(prog.practice ?? {});
  if (!rs.length) return <p className="small muted px-hist">Your answers here are recorded on this device: first-try accuracy and lessons worth revisiting appear once you start. They never change lesson completion.</p>;
  const first = rs.filter(([, r]) => r.first).length;
  // review suggested: a first try that was wrong and is still wrong, or needed 3+ tries
  const weak = [...new Set(rs.filter(([, r]) => !r.last || (!r.first && r.tries >= 3)).sort((a, b) => b[1].at - a[1].at).map(([k]) => k.split(':')[0]))].slice(0, 6);
  return (
    <section className="px-hist" aria-label="Your practice history">
      <p className="small"><b>{rs.length}</b> exercise{rs.length === 1 ? '' : 's'} tried · <b>{Math.round((first / rs.length) * 100)}%</b> right first time</p>
      {weak.length > 0 && <p className="small">Review suggested: {weak.map((id, i) => <span key={id}>{i ? ', ' : ''}<Link href={`/learn/${id}`}>{lessonById(id)?.title ?? id}</Link></span>)}</p>}
    </section>
  );
}
