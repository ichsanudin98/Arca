import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';
import { sanitizeHtmlContent } from './sanitize-canvas.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PROJECTS_JSON_PATH = path.join(ROOT_DIR, 'src/data/projects.json');
const APPS_DIR = path.join(ROOT_DIR, 'public/apps');

const MOODS = [
  'Istirahat 3 Menit',
  'Asah Logika',
  'Eksperimen Visual',
  'Alat Praktis',
];

const INPUT_TYPES = ['both', 'touch', 'keyboard'];
const ACCENTS = ['amber', 'emerald', 'sky', 'violet', 'rose', 'indigo'];
const PATTERNS = ['orbits', 'grid', 'waves', 'dots', 'rings', 'blocks'];

function slugify(text) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function resolveUserPath(rawPath) {
  const cleaned = rawPath.trim().replace(/^['"]|['"]$/g, '');
  if (cleaned.startsWith('~/') || cleaned === '~') {
    return path.join(os.homedir(), cleaned.slice(1));
  }
  return path.resolve(process.cwd(), cleaned);
}

async function main() {
  const rl = readline.createInterface({ input, output });

  console.log('\n=== Arca — Tambah Karya Baru ===\n');

  try {
    const rawProjects = await fs.readFile(PROJECTS_JSON_PATH, 'utf8');
    const projects = JSON.parse(rawProjects);
    const existingIds = new Set(projects.map((p) => p.id));

    const modeAnswer = (await rl.question('Mode karya? [1] Embed file HTML (default) / [2] Link Gemini Canvas: ')).trim();
    const mode = modeAnswer === '2' || modeAnswer.toLowerCase() === 'external' ? 'external' : 'embed';

    let sourceHtmlPath = '';
    let defaultTitle = '';

    if (mode === 'embed') {
      while (!sourceHtmlPath) {
        const rawFile = await rl.question('Path file .html (contoh: ~/Downloads/game.html): ');
        if (!rawFile.trim()) continue;
        const candidate = resolveUserPath(rawFile);
        try {
          const stat = await fs.stat(candidate);
          if (!stat.isFile()) {
            console.log('  ! Path tersebut bukan file. Coba lagi.');
            continue;
          }
          sourceHtmlPath = candidate;
          defaultTitle = path
            .basename(candidate, path.extname(candidate))
            .replace(/[-_]+/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase());
        } catch {
          console.log(`  ! File tidak ditemukan: ${candidate}`);
        }
      }
    }

    let geminiUrl = '';
    if (mode === 'external') {
      while (!geminiUrl) {
        const rawUrl = (await rl.question('URL Share Gemini Canvas (https://...): ')).trim();
        try {
          new URL(rawUrl);
          geminiUrl = rawUrl;
        } catch {
          console.log('  ! URL tidak valid. Pastikan diawali https://');
        }
      }
    }

    const titlePrompt = defaultTitle ? `Judul karya [${defaultTitle}]: ` : 'Judul karya: ';
    let title = (await rl.question(titlePrompt)).trim() || defaultTitle;
    while (!title) {
      title = (await rl.question('Judul karya wajib diisi: ')).trim();
    }

    const suggestedSlug = slugify(title) || `karya-${Date.now()}`;
    let id = (await rl.question(`Slug URL [${suggestedSlug}]: `)).trim();
    id = slugify(id || suggestedSlug);
    while (!id || existingIds.has(id)) {
      id = slugify(
        await rl.question(
          existingIds.has(id)
            ? `Slug "${id}" sudah dipakai, masukkan slug lain: `
            : 'Slug wajib diisi: '
        )
      );
    }

    const taglineDefault = `Eksperimen interaktif ${title}.`;
    const tagline = (await rl.question(`Tagline singkat [${taglineDefault}]: `)).trim() || taglineDefault;

    const description =
      (await rl.question(`Deskripsi lengkap [${tagline}]: `)).trim() || tagline;

    console.log('\nPilih kategori suasana:');
    MOODS.forEach((m, idx) => console.log(`  ${idx + 1}. ${m}`));
    const moodIdx = Number.parseInt((await rl.question('Nomor kategori [1]: ')).trim(), 10);
    const mood = MOODS[moodIdx - 1] ?? MOODS[0];

    console.log('\nTipe kontrol utama:');
    console.log('  1. both (Sentuh & Keyboard — default)');
    console.log('  2. touch (Layar Sentuh / HP)');
    console.log('  3. keyboard (Keyboard Desktop)');
    const inputIdx = Number.parseInt((await rl.question('Nomor kontrol [1]: ')).trim(), 10);
    const inputType = INPUT_TYPES[inputIdx - 1] ?? 'both';

    const duration = (await rl.question('Estimasi durasi [3 Menit]: ')).trim() || '3 Menit';

    const randomAccent = ACCENTS[projects.length % ACCENTS.length];
    const accentInput = (await rl.question(`Warna aksen (${ACCENTS.join('/')}) [${randomAccent}]: `))
      .trim()
      .toLowerCase();
    const accent = ACCENTS.includes(accentInput) ? accentInput : randomAccent;

    const randomPattern = PATTERNS[projects.length % PATTERNS.length];
    const patternInput = (await rl.question(`Pola cover (${PATTERNS.join('/')}) [${randomPattern}]: `))
      .trim()
      .toLowerCase();
    const pattern = PATTERNS.includes(patternInput) ? patternInput : randomPattern;

    const featuredAns = (await rl.question('Jadikan Pilihan Utama (featured)? [y/N]: ')).trim().toLowerCase();
    const featured = featuredAns === 'y' || featuredAns === 'yes';

    const createdAt = new Date().toISOString().slice(0, 10);

    const newEntry = {
      id,
      title,
      tagline,
      description,
      mood,
      mode,
      ...(mode === 'embed' ? { appPath: `/apps/${id}.html` } : { geminiUrl }),
      inputType,
      duration,
      accent,
      pattern,
      featured,
      createdAt,
    };

    if (mode === 'embed') {
      await fs.mkdir(APPS_DIR, { recursive: true });
      const rawHtml = await fs.readFile(sourceHtmlPath, 'utf8');
      const { html } = sanitizeHtmlContent(rawHtml);
      const destHtmlPath = path.join(APPS_DIR, `${id}.html`);
      await fs.writeFile(destHtmlPath, html, 'utf8');
      console.log(`\n✓ File HTML disalin & dirapikan ke public/apps/${id}.html`);
    }

    if (featured) {
      for (const item of projects) {
        item.featured = false;
      }
    }

    projects.unshift(newEntry);
    await fs.writeFile(PROJECTS_JSON_PATH, `${JSON.stringify(projects, null, 2)}\n`, 'utf8');

    console.log(`✓ Entri "${title}" ditambahkan ke src/data/projects.json`);
    console.log(`✓ URL halaman: /play/${id}\n`);
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error('\nTerjadi kesalahan:', err.message);
  process.exit(1);
});
