import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APPS_DIR = path.resolve(__dirname, '../public/apps');

const VIEWPORT_TAG =
  '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />';

const ARCA_RESET_STYLE = `<style id="arca-iframe-reset">
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    min-height: 100dvh;
    overflow-x: hidden;
    -webkit-tap-highlight-color: transparent;
  }
</style>`;

export function sanitizeHtmlContent(rawHtml) {
  let html = rawHtml.replace(/^\uFEFF/, '');
  let changed = false;

  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) {
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, (match) => `${match}\n  ${VIEWPORT_TAG}`);
      changed = true;
    } else if (/<html[^>]*>/i.test(html)) {
      html = html.replace(/<html[^>]*>/i, (match) => `${match}\n<head>\n  ${VIEWPORT_TAG}\n</head>`);
      changed = true;
    } else {
      html = `<!doctype html>\n<html lang="id">\n<head>\n  <meta charset="UTF-8" />\n  ${VIEWPORT_TAG}\n</head>\n<body>\n${html}\n</body>\n</html>`;
      changed = true;
    }
  }

  if (!html.includes('id="arca-iframe-reset"')) {
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `  ${ARCA_RESET_STYLE}\n</head>`);
      changed = true;
    } else {
      html = `${ARCA_RESET_STYLE}\n${html}`;
      changed = true;
    }
  }

  return { html, changed };
}

export async function sanitizeHtmlFile(targetPath) {
  const raw = await fs.readFile(targetPath, 'utf8');
  const { html, changed } = sanitizeHtmlContent(raw);
  if (changed) {
    await fs.writeFile(targetPath, html, 'utf8');
  }
  return changed;
}

async function runCli() {
  const arg = process.argv[2];

  if (arg) {
    const resolved = path.resolve(process.cwd(), arg);
    const changed = await sanitizeHtmlFile(resolved);
    console.log(
      changed
        ? `✓ Berhasil merapikan: ${path.relative(process.cwd(), resolved)}`
        : `• Sudah rapi (tidak ada perubahan): ${path.relative(process.cwd(), resolved)}`
    );
    return;
  }

  let entries = [];
  try {
    entries = await fs.readdir(APPS_DIR, { withFileTypes: true });
  } catch {
    console.log('Folder public/apps belum ditemukan.');
    return;
  }

  const htmlFiles = entries
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.html'))
    .map((e) => path.join(APPS_DIR, e.name));

  if (htmlFiles.length === 0) {
    console.log('Tidak ada file .html di public/apps/.');
    return;
  }

  let updatedCount = 0;
  for (const file of htmlFiles) {
    const changed = await sanitizeHtmlFile(file);
    if (changed) updatedCount++;
    console.log(
      `${changed ? '✓ Dirapikan' : '• Sudah rapi'}: public/apps/${path.basename(file)}`
    );
  }

  console.log(`\nSelesai. ${updatedCount} dari ${htmlFiles.length} file diperbarui.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((err) => {
    console.error('Gagal menjalankan sanitizer:', err.message);
    process.exit(1);
  });
}
