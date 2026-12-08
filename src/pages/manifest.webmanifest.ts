import type { APIRoute } from 'astro';
import { SITE } from '../data/site';

export const GET: APIRoute = () => {
  const manifest = {
    name: SITE.title,
    short_name: SITE.shortTitle,
    description: SITE.description,
    start_url: '/',
    display: 'standalone',
    background_color: SITE.themeColorDark,
    theme_color: SITE.themeColorDark,
    lang: SITE.language,
    icons: [
      {
        src: '/favicon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };

  return new Response(JSON.stringify(manifest, null, 2), {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
    },
  });
};
