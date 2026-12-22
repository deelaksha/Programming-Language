import Link from 'next/link';
import { COURSES } from '@/content/courses';
import CourseCard from '@/components/CourseCard';

export const metadata = { title: 'Learn — Binary to Hardware' };

export default function LearnIndex() {
  return (
    <div className="page">
      <div className="page-head">
        <h1>Learn</h1>
        <p>Choose a course or follow the hands-on beginner path.</p>
        <Link className="btn primary" href="/c-basics">C from scratch · 15 stages and 8 projects</Link>
        <Link className="btn" href="/syntax">C syntax lab</Link>
        <p className="small"><Link href="/curriculum">Curriculum overview</Link> · <Link href="/map">How the layers fit together</Link> · <Link href="/practice?view=labs">Interactive laboratories</Link></p>
      </div>
      <div className="course-grid">{COURSES.map((c, i) => <CourseCard key={c.id} course={c} n={i + 1} />)}</div>
    </div>
  );
}
