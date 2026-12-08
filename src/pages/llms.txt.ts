import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SITE } from '../data/site';

export const GET: APIRoute = async ({ site }) => {
  const origin = site ?? new URL('https://arca.example.com');
  const projects = await getCollection('projects');
  const sorted = [...projects].sort((a, b) =>
    b.data.createdAt.localeCompare(a.data.createdAt)
  );

  const lines = [
    `# ${SITE.name}`,
    '',
    `> ${SITE.description}`,
    '',
    `- **URL Utama**: ${new URL('/', origin).toString()}`,
    `- **Bahasa**: Indonesia (${SITE.language})`,
    `- **Total Karya Terkurasi**: ${sorted.length}`,
    '',
    '## Daftar Karya Interaktif',
    '',
    ...sorted.map((p) => {
      const playUrl = new URL(`/play/${p.id}`, origin).toString();
      return [
        `### ${p.data.title}`,
        `- **URL**: ${playUrl}`,
        `- **Kategori Suasana**: ${p.data.mood}`,
        `- **Ringkasan**: ${p.data.tagline}`,
        `- **Deskripsi**: ${p.data.description}`,
        `- **Kontrol**: ${p.data.inputType} | **Estimasi Durasi**: ${p.data.duration} | **Mode**: ${p.data.mode}`,
        '',
      ].join('\n');
    }),
  ];

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
