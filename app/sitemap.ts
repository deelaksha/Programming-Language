import type { MetadataRoute } from 'next';
import { readyLessons } from '@/content/curriculum';
import { COURSES } from '@/content/courses';
import { REFERENCE } from '@/content/reference';
import { SITE_URL } from '@/lib/site';

// Every stable public page. Personal pages (/my, /review) and filter or code query states are left out.
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ['/', '/learn', '/c-basics', '/syntax', '/curriculum', '/map', '/practice', '/reference', '/playground', '/labs',
    ...COURSES.map(c => `/courses/${c.id}`), ...readyLessons().map(l => `/learn/${l.id}`), ...REFERENCE.map(e => `/reference/${e.id}`)];
  return paths.map(p => ({ url: `${SITE_URL}${p}` }));
}
