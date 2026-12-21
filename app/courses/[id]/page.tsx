import { notFound } from 'next/navigation';
import { COURSES, courseById } from '@/content/courses';
import CourseView from '@/components/CourseView';

export function generateStaticParams() { return COURSES.map(c => ({ id: c.id })); }
export function generateMetadata({ params }: { params: { id: string } }) {
  const c = courseById(params.id);
  return { title: c ? `${c.title} — Binary to Hardware` : 'Course not found' };
}
export default function Page({ params }: { params: { id: string } }) {
  if (!courseById(params.id)) notFound();
  return <CourseView id={params.id} />;
}
