'use client';
import Link from 'next/link';
import { useState } from 'react';
import { QuizQuestion, Rich } from './LessonView';
import type { Exercise } from '@/lib/practice';
import { recordPractice } from '@/lib/progress';
import { KIND_LABEL } from '@/lib/practice';
import Icon from './ui/Icon';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^"|"$/g, '');

function Source({ x }: { x: Exercise }) {
  return <div className="px-src"><span className="tag">{KIND_LABEL[x.kind]}</span><span className="tag">{x.level}</span><Link href={`/learn/${x.lessonId}`}>{x.lessonTitle}</Link></div>;
}

function BugCard({ x }: { x: Exercise }) {
  const d = x.debug!;
  const [step, setStep] = useState(0);   // 0 problem, 1 hint, 2 cause
  return (
    <article className="px-card">
      <Source x={x} />
      <p className="px-q"><Rich text={d.brief} /></p>
      {d.code && <pre className="px-code">{d.code}</pre>}
      <div className="px-actions">
        {d.code && <Link className="btn small" href={`/playground?code=${encodeURIComponent(d.code)}`}><Icon name="code" size={14} />Run it in the playground</Link>}
        {step < 1 && <button className="small ghost" onClick={() => setStep(1)}><Icon name="bulb" size={14} />Hint</button>}
        {step < 2 && <button className="small ghost" onClick={() => setStep(2)}><Icon name="target" size={14} />Show the cause</button>}
      </div>
      <div aria-live="polite">
        {step >= 1 && <div className="callout fade-in"><Icon name="bulb" /><div><Rich text={d.hint} /></div></div>}
        {step >= 2 && <div className="callout ok fade-in"><Icon name="check" /><div><b>Cause:</b> <Rich text={d.rootCause} /><br /><b>Fix:</b> <Rich text={d.fix} /></div></div>}
      </div>
    </article>
  );
}

function PracticalCard({ x }: { x: Exercise }) {
  const p = x.practical!;
  const [a, setA] = useState('');
  const [res, setRes] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [hint, setHint] = useState(false);
  const check = () => { const ok = p.accept.some(v => norm(v) === norm(a)); setRes(ok ? 'right' : 'wrong'); recordPractice(x.key, ok); };
  return (
    <article className="px-card">
      <Source x={x} />
      <p className="px-q"><Rich text={p.task} /></p>
      <div className="answer">
        <input value={a} onChange={e => { setA(e.target.value); setRes('idle'); }} onKeyDown={e => e.key === 'Enter' && a.trim() && check()}
          placeholder="Your answer" aria-label="Your answer" aria-invalid={res === 'wrong'} />
        <button className="primary small" disabled={!a.trim()} onClick={() => check()}>Check</button>
        <button className="ghost small" onClick={() => setHint(true)} disabled={hint}><Icon name="bulb" size={14} />Hint</button>
      </div>
      <div aria-live="polite">
        {hint && <div className="callout fade-in"><Icon name="bulb" /><div><Rich text={p.hint} /></div></div>}
        {res === 'right' && <div className="callout ok fade-in"><Icon name="check" /><div><b>Correct.</b> <Rich text={p.explain} /></div></div>}
        {res === 'wrong' && <div className="callout err fade-in"><Icon name="x" /><div>Not yet. <Link href={`/learn/${x.lessonId}`}>The lesson</Link> explains it.</div></div>}
      </div>
    </article>
  );
}

export default function PracticeCards({ items }: { items: Exercise[] }) {
  return (
    <div className="px-list">
      {items.map(x => x.quiz ? (
        <article key={x.key} className="px-card quiz"><Source x={x} /><QuizQuestion q={x.quiz} onAnswer={ok => recordPractice(x.key, ok)} /></article>
      ) : x.debug ? <BugCard key={x.key} x={x} /> : <PracticalCard key={x.key} x={x} />)}
    </div>
  );
}
