'use client';
import Link from 'next/link';
import type { Course } from '@/content/courses';
import { useProgress } from '@/lib/progress';
import Icon from './ui/Icon';

/** A learning path: what it covers, how many lessons, and how far the learner is. Opens the course page. */
export default function CourseCard({ course, n }: { course: Course; n?: number }) {
  const prog = useProgress();
  const done = course.lessons.filter(l => prog.completed[l.id]).length;
  const minutes = course.lessons.reduce((a, l) => a + l.minutes, 0);
  return (
    <Link href={`/courses/${course.id}`} className="course-card">
      <span className="cc-icon"><Icon name={course.icon} size={20} /></span>
      <span className="cc-body">
        <span className="cc-title">{n !== undefined && <span className="cc-n">{n}</span>}{course.title}</span>
        <span className="cc-blurb">{course.blurb}</span>
        <span className="cc-meta">
          <span>{course.lessons.length} lessons · about {Math.round(minutes / 60)} h</span>
          {done > 0 && <span className="cc-done">{done === course.lessons.length ? 'Completed' : `${done} done`}</span>}
        </span>
        {done > 0 && <span className="bar" aria-hidden><span style={{ width: `${(done / course.lessons.length) * 100}%` }} /></span>}
      </span>
    </Link>
  );
}
