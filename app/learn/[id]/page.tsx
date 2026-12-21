import { notFound } from 'next/navigation';
import LessonView from '@/components/LessonView';
import { lessonById, readyLessons } from '@/content/curriculum';
import { courseOf } from '@/content/courses';
import { breadcrumbLd } from '@/lib/site';

export function generateStaticParams() {
  return readyLessons().map(l => ({ id: l.id }));
}

export function generateMetadata({ params }: { params: { id: string } }) {
  const l = lessonById(params.id);
  if (!l) return { title: 'Lesson not found' };
  return { title: `${l.title} — Binary to Hardware`, description: l.summary, alternates: { canonical: `/learn/${l.id}` } };
}

export default function Page({ params }: { params: { id: string } }) {
  const l = lessonById(params.id);
  if (!l || l.status !== 'ready') notFound();
  const c = courseOf(l.id);
  const ld = breadcrumbLd([['Learn', '/learn'], ...(c ? [[c.title, `/courses/${c.id}`] as [string, string]] : []), [l.title, `/learn/${l.id}`]]);
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
    <LessonView id={params.id} lesson={l} />
  </>;
}
