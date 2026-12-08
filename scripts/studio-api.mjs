import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeHtmlContent } from './sanitize-canvas.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PROJECTS_JSON_PATH = path.join(ROOT_DIR, 'src/data/projects.json');
const APPS_DIR = path.join(ROOT_DIR, 'public/apps');

const VALID_MOODS = new Set([
  'Istirahat 3 Menit',
  'Asah Logika',
  'Eksperimen Visual',
  'Alat Praktis',
]);
const VALID_MODES = new Set(['embed', 'external']);
const VALID_INPUTS = new Set(['both', 'touch', 'keyboard']);
const VALID_ACCENTS = new Set(['amber', 'emerald', 'sky', 'violet', 'rose', 'indigo']);
const VALID_PATTERNS = new Set(['orbits', 'grid', 'waves', 'dots', 'rings', 'blocks']);

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Ukuran payload melebihi batas 15 MB.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Format JSON tidak valid.'));
      }
    });
    req.on('error', reject);
  });
}

async function readProjects() {
  const raw = await fs.readFile(PROJECTS_JSON_PATH, 'utf8');
  return JSON.parse(raw);
}

async function writeProjects(projects) {
  await fs.writeFile(PROJECTS_JSON_PATH, `${JSON.stringify(projects, null, 2)}\n`, 'utf8');
}

function validateUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Protokol URL harus http atau https.');
  }
  return parsed.toString();
}

export function arcaStudioIntegration() {
  return {
    name: 'arca-studio-dev-api',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use('/api/studio/projects', async (req, res) => {
          try {
            if (req.method === 'GET') {
              const projects = await readProjects();
              return sendJson(res, 200, { ok: true, dev: true, projects });
            }

            if (req.method !== 'POST') {
              return sendJson(res, 405, { ok: false, error: 'Method tidak didukung.' });
            }

            const body = await readJsonBody(req);
            const action = body.action || 'create';

            if (action === 'preview-sanitize') {
              const rawHtml = String(body.htmlContent || '').trim();
              if (!rawHtml) {
                return sendJson(res, 400, { ok: false, error: 'Konten HTML masih kosong.' });
              }
              const { html, changed } = sanitizeHtmlContent(rawHtml);
              return sendJson(res, 200, {
                ok: true,
                html,
                changed,
                byteLength: Buffer.byteLength(html, 'utf8'),
              });
            }

            const projects = await readProjects();

            if (action === 'toggle-featured') {
              const targetId = String(body.id || '').trim();
              const target = projects.find((item) => item.id === targetId);
              if (!target) {
                return sendJson(res, 404, { ok: false, error: 'Karya tidak ditemukan.' });
              }
              const nextState = !target.featured;
              for (const item of projects) {
                item.featured = item.id === targetId ? nextState : false;
              }
              await writeProjects(projects);
              return sendJson(res, 200, { ok: true, projects });
            }

            if (action === 'delete') {
              const targetId = String(body.id || '').trim();
              const index = projects.findIndex((item) => item.id === targetId);
              if (index === -1) {
                return sendJson(res, 404, { ok: false, error: 'Karya tidak ditemukan.' });
              }
              const [removed] = projects.splice(index, 1);
              await writeProjects(projects);

              if (body.deleteFile && removed?.mode === 'embed' && removed?.appPath) {
                const filename = path.basename(removed.appPath);
                const candidatePath = path.resolve(APPS_DIR, filename);
                if (candidatePath.startsWith(APPS_DIR + path.sep)) {
                  await fs.unlink(candidatePath).catch(() => {});
                }
              }
              return sendJson(res, 200, { ok: true, projects });
            }

            if (action === 'update') {
              const targetId = String(body.id || '').trim();
              const target = projects.find((item) => item.id === targetId);
              if (!target) {
                return sendJson(res, 404, { ok: false, error: 'Karya tidak ditemukan.' });
              }

              const title = String(body.title ?? target.title).trim();
              const tagline = String(body.tagline ?? target.tagline).trim();
              const description = String(body.description ?? target.description).trim();
              if (!title || !tagline || !description) {
                return sendJson(res, 400, {
                  ok: false,
                  error: 'Judul, tagline, dan deskripsi tidak boleh kosong.',
                });
              }

              target.title = title;
              target.tagline = tagline;
              target.description = description;
              if (VALID_MOODS.has(body.mood)) target.mood = body.mood;
              if (VALID_INPUTS.has(body.inputType)) target.inputType = body.inputType;
              if (body.duration) target.duration = String(body.duration).trim();
              if (VALID_ACCENTS.has(body.accent)) target.accent = body.accent;
              if (VALID_PATTERNS.has(body.pattern)) target.pattern = body.pattern;

              if (target.mode === 'external' && body.geminiUrl) {
                try {
                  target.geminiUrl = validateUrl(String(body.geminiUrl).trim());
                } catch {
                  return sendJson(res, 400, {
                    ok: false,
                    error: 'URL Gemini Canvas tidak valid.',
                  });
                }
              }

              if (target.mode === 'embed' && body.htmlContent && String(body.htmlContent).trim()) {
                const { html } = sanitizeHtmlContent(String(body.htmlContent).trim());
                await fs.mkdir(APPS_DIR, { recursive: true });
                await fs.writeFile(path.join(APPS_DIR, `${target.id}.html`), html, 'utf8');
                target.appPath = `/apps/${target.id}.html`;
              }

              if (typeof body.featured === 'boolean') {
                if (body.featured) {
                  for (const item of projects) {
                    item.featured = item.id === targetId;
                  }
                } else {
                  target.featured = false;
                }
              }

              await writeProjects(projects);
              return sendJson(res, 200, { ok: true, project: target, projects });
            }

            const title = String(body.title || '').trim();
            const tagline = String(body.tagline || '').trim();
            const description = String(body.description || '').trim();
            const mode = VALID_MODES.has(body.mode) ? body.mode : 'embed';
            const mood = VALID_MOODS.has(body.mood) ? body.mood : 'Eksperimen Visual';
            const inputType = VALID_INPUTS.has(body.inputType) ? body.inputType : 'both';
            const duration = String(body.duration || '3 Menit').trim() || '3 Menit';
            const accent = VALID_ACCENTS.has(body.accent) ? body.accent : 'amber';
            const pattern = VALID_PATTERNS.has(body.pattern) ? body.pattern : 'orbits';
            const featured = Boolean(body.featured);

            if (!title) {
              return sendJson(res, 400, { ok: false, error: 'Judul karya wajib diisi.' });
            }
            if (!tagline) {
              return sendJson(res, 400, { ok: false, error: 'Tagline singkat wajib diisi.' });
            }
            if (!description) {
              return sendJson(res, 400, { ok: false, error: 'Deskripsi karya wajib diisi.' });
            }

            const baseSlug = slugify(body.id || title) || `karya-${Date.now()}`;
            const existingIds = new Set(projects.map((p) => p.id));
            let id = baseSlug;
            let counter = 2;
            while (existingIds.has(id)) {
              id = `${baseSlug}-${counter}`;
              counter += 1;
            }

            let geminiUrl = '';
            let sanitizedHtml = '';

            if (mode === 'embed') {
              const rawHtml = String(body.htmlContent || '').trim();
              if (!rawHtml) {
                return sendJson(res, 400, {
                  ok: false,
                  error: 'Konten HTML kosong. Unggah file .html atau tempel kode dari Gemini Canvas.',
                });
              }
              sanitizedHtml = sanitizeHtmlContent(rawHtml).html;
            } else {
              try {
                geminiUrl = validateUrl(String(body.geminiUrl || '').trim());
              } catch {
                return sendJson(res, 400, {
                  ok: false,
                  error: 'URL Gemini Canvas tidak valid. Pastikan diawali https://',
                });
              }
            }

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
              const destHtmlPath = path.join(APPS_DIR, `${id}.html`);
              await fs.writeFile(destHtmlPath, sanitizedHtml, 'utf8');
            }

            if (featured) {
              for (const item of projects) {
                item.featured = false;
              }
            }

            projects.unshift(newEntry);
            await writeProjects(projects);

            return sendJson(res, 201, {
              ok: true,
              project: newEntry,
              projects,
            });
          } catch (err) {
            return sendJson(res, 500, {
              ok: false,
              error: err instanceof Error ? err.message : 'Terjadi kesalahan pada server Studio.',
            });
          }
        });
      },
    },
  };
}
