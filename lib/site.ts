/** The public address, for canonical links, the sitemap and structured data. Override with NEXT_PUBLIC_SITE_URL. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://programming-language-flame.vercel.app').replace(/\/$/, '');

/** schema.org BreadcrumbList for a visible breadcrumb (name, path) list. */
export function breadcrumbLd(items: [string, string][]) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE_URL}${path}` })),
  };
}
