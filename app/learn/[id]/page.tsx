import { notFound } from 'next/navigation';
import LessonView from '@/components/LessonView';
import { lessonById, readyLessons } from '@/content/curriculum';

export function generateStaticParams() {
  return readyLessons().map(l => ({ id: l.id }));
}

export function generateMetadata({ params }: { params: { id: string } }) {
  const l = lessonById(params.id);
  return { title: l ? `${l.title} — Binary to Hardware` : 'Lesson not found' };
}

export default function Page({ params }: { params: { id: string } }) {
  const l = lessonById(params.id);
  if (!l || l.status !== 'ready') notFound();
  return <LessonView id={params.id} lesson={l} />;
}
