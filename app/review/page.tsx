import ReviewView from '@/components/ReviewView';
import { readyLessons } from '@/content/curriculum';
export const metadata = { title: 'Review — Binary to Hardware' };
export default function Review() {
  return <ReviewView quizzes={Object.fromEntries(readyLessons().map(l => [l.id, l.quiz]))} />;
}
