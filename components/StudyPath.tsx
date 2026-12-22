'use client';
import Link from 'next/link';
import { useState } from 'react';
import { nextExercise, tracks, units } from '@/content/study-path';
import { useProgress } from '@/lib/progress';
import { drills } from '@/content/c-basics';
import { COURSE_ORDER } from '@/content/courses';
import Icon from './ui/Icon';
import CourseCard from './CourseCard';

export function StartButton() {
  const p = useProgress();
  const next = nextExercise(p);
  const started = drills.some(d=>p.practice['scratch:'+d.id] || p.code['scratch:'+d.id]!==undefined);
  return <Link className="btn primary lg" href={next.href}>{started?'Continue · '+next.title:'Start your first program'} <Icon name="arrowRight" size={16}/></Link>;
}

export function RecentLesson() {
  const p = useProgress();
  const last = COURSE_ORDER.find(l=>l.id===p.recent[0]);
  if (!last) return null;
  const target = p.completed[last.id] ? COURSE_ORDER.slice(COURSE_ORDER.indexOf(last)+1).find(l=>!p.completed[l.id]) : last;
  return <Link className="recent-study" href={'/learn/'+(target??last).id}>{target?'Resume lesson':'Review lesson'} · {(target??last).title} →</Link>;
}

export default function StudyPath() {
  const p=useProgress();
  const next=nextExercise(p);
  const [query,setQuery]=useState('');
  const term=query.toLowerCase().trim();
  const found=term ? COURSE_ORDER.filter(l=>l.title.toLowerCase().includes(term)) : [];
  return <div className="page study">
    <header className="page-head">
      <span className="studio-label">Guided practice</span>
      <h1>C from scratch</h1>
      <p>Run a small example, make one change and check the output. Your progress stays in this browser.</p>
      <div className="hero-actions"><StartButton/><a href="#courses">Browse all courses ↓</a></div>
      <RecentLesson/>
    </header>
    <section aria-label="Practice units">
      {units.map(({title,goal,items},i)=>{
        const count=items.filter(d=>p.practice['scratch:'+d.id]?.last).length;
        return <details className="unit" id={i===4?"projects":undefined} key={title} open={i===4 || items.some(d=>next.href==='/c-basics#'+d.id)}>
          <summary><span className="unit-no">0{i+1}</span><span><b>{title}</b><small>{goal}</small></span><span>{count}/{items.length}</span></summary>
          <div>{items.map(d=><Link key={d.id} href={'/c-basics#'+d.id}>
            {d.title}<small>{p.practice['scratch:'+d.id]?.last?'Passed ✓':p.practice['scratch:'+d.id]?'Retry →':next.href==='/c-basics#'+d.id?'Up next →':'Open →'}</small>
          </Link>)}</div>
        </details>;
      })}
      <p className="small">After the projects, <Link href="/learn/m11-tcpudp">build a TCP client and server →</Link></p>
    </section>
    <section id="courses">
      <h2>All courses</h2>
      <p>Study a topic in depth or follow the courses in order.</p>
      <input type="search" placeholder="Find a lesson by title, e.g. pointers" aria-label="Find a lesson by title" value={query} onChange={e=>setQuery(e.target.value)}/>
      {term ? <div className="lesson-results"><p role="status">{found.length} matching lessons</p>
        {found.map(l=><Link key={l.id} href={'/learn/'+l.id} prefetch={false}>{l.title}<small>{l.minutes} min</small></Link>)}</div> :
        tracks.map(t=><div className="band" key={t.title}><h3 className="band-h">{t.title}</h3>
          <div className="course-grid">{t.courses.map(c=><CourseCard key={c.id} course={c}/>)}</div></div>)}
    </section>
    <nav className="hero-actions" aria-label="Explore further"><Link href="/syntax">C syntax lab</Link><Link href="/curriculum">Curriculum overview</Link><Link href="/map">System map</Link><Link href="/practice?view=labs">Interactive labs</Link></nav>
  </div>;
}
