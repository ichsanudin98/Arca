import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

const MOOD_SLUGS = [
  'istirahat-3-menit',
  'asah-logika',
  'eksperimen-visual',
  'alat-praktis',
] as const;

export const GET: APIRoute = async ({ site }) => {
  const origin = site ?? new URL('https://arca.example.com');
  const projects = await getCollection('projects');

  const latestDate =
    projects
      .map((p) => p.data.createdAt)
      .sort()
      .at(-1) ?? new Date().toISOString().slice(0, 10);

  const urls = [
    {
      loc: new URL('/', origin).toString(),
      lastmod: latestDate,
      changefreq: 'weekly',
      priority: '1.0',
    },
    ...MOOD_SLUGS.map((slug) => ({
      loc: new URL(`/mood/${slug}`, origin).toString(),
      lastmod: latestDate,
      changefreq: 'weekly',
      priority: '0.85',
    })),
    ...projects.map((project) => ({
      loc: new URL(`/play/${project.id}`, origin).toString(),
      lastmod: project.data.createdAt,
      changefreq: 'monthly',
      priority: project.data.featured ? '0.9' : '0.8',
    })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
