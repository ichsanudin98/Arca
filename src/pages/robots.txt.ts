import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('https://arca.example.com');
  const sitemapUrl = new URL('/sitemap.xml', origin).toString();
  const llmsUrl = new URL('/llms.txt', origin).toString();

  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /_astro/',
    '',
    '# AI Search & Generative Engine Crawlers (GEO)',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    '',
    `Sitemap: ${sitemapUrl}`,
    `# LLMs Index: ${llmsUrl}`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
