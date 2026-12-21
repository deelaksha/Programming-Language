import { Suspense } from 'react';
import PlaygroundView from '@/components/PlaygroundView';

export const metadata = { title: 'C Playground — Binary to Hardware' };

export default function Playground() {
  return <Suspense fallback={null}><PlaygroundView /></Suspense>;
}
