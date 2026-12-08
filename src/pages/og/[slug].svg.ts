import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { SITE } from '../../data/site';

const ACCENT_PALETTE: Record<
  string,
  { primary: string; soft: string; badgeBg: string; badgeText: string }
> = {
  amber: {
    primary: '#fbbf24',
    soft: '#f59e0b',
    badgeBg: '#292212',
    badgeText: '#fcd34d',
  },
  emerald: {
    primary: '#34d399',
    soft: '#10b981',
    badgeBg: '#102921',
    badgeText: '#6ee7b7',
  },
  sky: {
    primary: '#38bdf8',
    soft: '#0ea5e9',
    badgeBg: '#112533',
    badgeText: '#7dd3fc',
  },
  violet: {
    primary: '#a78bfa',
    soft: '#8b5cf6',
    badgeBg: '#1f1836',
    badgeText: '#c4b5fd',
  },
  rose: {
    primary: '#fb7185',
    soft: '#f43f5e',
    badgeBg: '#30141c',
    badgeText: '#fda4af',
  },
  indigo: {
    primary: '#818cf8',
    soft: '#6366f1',
    badgeBg: '#191c38',
    badgeText: '#a5b4fc',
  },
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxCharsPerLine) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] =
      last.length > maxCharsPerLine - 3
        ? `${last.slice(0, maxCharsPerLine - 3)}...`
        : `${last}...`;
  }

  return lines;
}

export const getStaticPaths: GetStaticPaths = async () => {
  const projects = await getCollection('projects');
  return projects.map((project) => ({
    params: { slug: project.id },
    props: { project },
  }));
};

export const GET: APIRoute = ({ props }) => {
  const { project } = props as { project: Awaited<ReturnType<typeof getCollection<'projects'>>>[number] };
  const { data } = project;
  const colors = ACCENT_PALETTE[data.accent] ?? ACCENT_PALETTE.amber;

  const titleLines = wrapText(data.title, 26, 2);
  const taglineLines = wrapText(data.tagline, 54, 2);

  const inputLabel =
    data.inputType === 'touch'
      ? 'Layar Sentuh'
      : data.inputType === 'keyboard'
        ? 'Keyboard'
        : 'Sentuh & Keyboard';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" fill="none">
  <defs>
    <radialGradient id="bgGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(980 160) rotate(90) scale(400)">
      <stop stop-color="${colors.soft}" stop-opacity="0.30"/>
      <stop offset="1" stop-color="#111318" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="1200" height="630" fill="#111318"/>
  <rect width="1200" height="630" fill="url(#bgGlow)"/>

  <g stroke="${colors.primary}" stroke-opacity="0.18">
    <circle cx="980" cy="315" r="85" stroke-width="1.5"/>
    <circle cx="980" cy="315" r="150" stroke-width="1.5" stroke-dasharray="8 8"/>
    <circle cx="980" cy="315" r="220" stroke-width="1.2"/>
    <circle cx="905" cy="255" r="10" fill="${colors.primary}" fill-opacity="0.65"/>
    <circle cx="1085" cy="385" r="8" fill="${colors.badgeText}" fill-opacity="0.75"/>
  </g>

  <rect x="40" y="40" width="1120" height="550" rx="28" stroke="#272b36" stroke-width="2"/>

  <!-- Brand Header -->
  <rect x="88" y="88" width="56" height="56" rx="16" fill="${colors.primary}"/>
  <text x="116" y="126" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="800" font-size="26" fill="#111318">A.</text>
  <text x="162" y="124" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="26" fill="#f4f4f5">${escapeXml(SITE.name)}</text>

  <!-- Mood Pill -->
  <rect x="246" y="98" width="240" height="36" rx="18" fill="${colors.badgeBg}" stroke="${colors.primary}" stroke-opacity="0.35"/>
  <text x="366" y="121" text-anchor="middle" font-family="ui-monospace, monospace" font-size="15" font-weight="600" fill="${colors.badgeText}">${escapeXml(data.mood.toUpperCase())}</text>

  <!-- Project Title -->
  ${titleLines
    .map(
      (line, idx) =>
        `<text x="88" y="${246 + idx * 66}" font-family="system-ui, -apple-system, sans-serif" font-weight="800" font-size="56" fill="#f4f4f5" letter-spacing="-1.2">${escapeXml(line)}</text>`
    )
    .join('\n  ')}

  <!-- Project Tagline -->
  ${taglineLines
    .map(
      (line, idx) =>
        `<text x="88" y="${(titleLines.length > 1 ? 378 : 326) + idx * 36}" font-family="system-ui, -apple-system, sans-serif" font-size="24" fill="#a1a1aa">${escapeXml(line)}</text>`
    )
    .join('\n  ')}

  <!-- Metadata Footer Pills -->
  <g font-family="ui-monospace, monospace" font-size="16" fill="#e4e4e7">
    <rect x="88" y="490" width="170" height="40" rx="20" fill="#181b22" stroke="#272b36"/>
    <text x="173" y="516" text-anchor="middle">⏱ ${escapeXml(data.duration)}</text>

    <rect x="274" y="490" width="230" height="40" rx="20" fill="#181b22" stroke="#272b36"/>
    <text x="389" y="516" text-anchor="middle">🎮 ${escapeXml(inputLabel)}</text>

    <rect x="520" y="490" width="235" height="40" rx="20" fill="${colors.badgeBg}" stroke="${colors.primary}" stroke-opacity="0.4"/>
    <text x="637" y="516" text-anchor="middle" fill="${colors.badgeText}">Mainkan Langsung →</text>
  </g>
</svg>
`;

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
