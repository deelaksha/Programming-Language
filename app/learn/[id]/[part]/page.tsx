import { notFound, permanentRedirect } from 'next/navigation';
import { lessonById } from '@/content/curriculum';

// /learn/m3-vars/2 is the same page as /learn/m3-vars.2 (the canonical address)
export default function Part({ params }: { params: { id: string; part: string } }) {
  const id = `${params.id}.${params.part}`;
  if (!/^\d+$/.test(params.part) || lessonById(id)?.status !== 'ready') notFound();
  permanentRedirect(`/learn/${id}`);
}
