import Link from 'next/link';
import { COURSES } from '@/content/courses';
import CourseCard from '@/components/CourseCard';

export const metadata = { title: 'Learn — Binary to Hardware' };

export default function LearnIndex() {
  return (
    <div className="page">
      <div className="page-head">
        <h1>Learn</h1>
        <p>Fifteen courses, 301 lessons. Each lesson explains one idea, shows it running, and ends with a check. Take the courses in order, or start where you need to.</p>
        <p className="small"><Link href="/curriculum">Curriculum overview</Link> · <Link href="/map">How the layers fit together</Link> · <Link href="/practice?view=labs">Interactive laboratories</Link></p>
      </div>
      <div className="course-grid">{COURSES.map((c, i) => <CourseCard key={c.id} course={c} n={i + 1} />)}</div>
    </div>
  );
}
