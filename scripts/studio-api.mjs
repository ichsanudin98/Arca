import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { sanitizeHtmlContent } from './sanitize-canvas.mjs';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const PROJECTS_JSON_PATH = path.join(ROOT_DIR, 'src/data/projects.json');
const APPS_DIR = path.join(ROOT_DIR, 'public/apps');

async function getGeminiApiKey() {
  if (process.env.GEMINI_API_KEY) {
    return process.env.GEMINI_API_KEY.trim();
  }
  try {
    const rawEnv = await fs.readFile(ENV_PATH, 'utf8');
    for (const line of rawEnv.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const match = trimmed.match(/^GEMINI_API_KEY\s*=\s*(.+)$/);
      if (match) {
        return match[1].trim().replace(/^['"]|['"]$/g, '');
      }
    }
  } catch {}
  return '';
}

function summarizeHtmlForAi(rawHtml) {
  const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
  const withoutDataUri = rawHtml.replace(/data:[^;"'\s]+;base64,[A-Za-z0-9+/=]+/g, '[BASE64_ASSET]');
  const compact = withoutDataUri.replace(/\n{3,}/g, '\n\n').trim();
  const maxChars = 28000;
  const snippet =
    compact.length <= maxChars
      ? compact
      : `${compact.slice(0, 18000)}\n\n<!-- ... [DIPOTONG] ... -->\n\n${compact.slice(-9500)}`;
  return { title, snippet };
}

function buildCurationPrompt({ htmlContent, geminiUrl, hintTitle }) {
  const { title: htmlTitle, snippet } = summarizeHtmlForAi(htmlContent || '');
  const promptParts = [
    'Kamu adalah kurator untuk Arca, galeri interaktif web mini-game, simulasi, eksperimen visual, dan alat praktis berbasis HTML5/Canvas.',
    'Analisis konten karya berikut dan hasilkan metadata kurasi dalam Bahasa Indonesia yang natural, tajam, dan menarik.',
    'Balas HANYA dengan objek JSON valid (tanpa teks tambahan di luar JSON) dengan field berikut:',
    '- "title": Nama karya yang ringkas dan menarik (maks 48 karakter).',
    '- "tagline": Satu kalimat singkat deskriptif yang memancing rasa ingin tahu untuk kartu galeri (maks 110 karakter).',
    '- "description": Penjelasan lengkap cara bermain, interaksi, atau kegunaan alat ini (2-3 kalimat, jelas untuk pengguna baru).',
    '- "mood": Pilih SATU nilai persis dari daftar: "Istirahat 3 Menit", "Asah Logika", "Eksperimen Visual", "Alat Praktis".',
    '- "inputType": Pilih SATU nilai persis dari: "both", "touch", "keyboard".',
    '- "duration": Estimasi waktu main/pakai yang ringkas seperti "2 Menit", "3 Menit", "5 Menit", atau "Bebas".',
    '- "accent": Pilih SATU warna tema yang paling cocok dengan nuansa visual karya dari: "amber", "emerald", "sky", "violet", "rose", "indigo".',
    '- "pattern": Pilih SATU pola latar kartu dari: "orbits", "grid", "waves", "dots", "rings", "blocks".',
  ];

  if (hintTitle || htmlTitle) {
    promptParts.push(`Judul terdeteksi: ${hintTitle || htmlTitle}`);
  }
  if (geminiUrl) {
    promptParts.push(`URL sumber: ${geminiUrl}`);
  }
  if (snippet) {
    promptParts.push(`Kode sumber HTML karya:\n\`\`\`html\n${snippet}\n\`\`\``);
  }
  return promptParts.join('\n');
}

function normalizeGeneratedMetadata(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Respons AI tidak mengandung objek JSON yang valid.');
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    throw new Error('Respons AI tidak berformat JSON yang valid.');
  }
  return {
    title: String(parsed.title || '').trim().slice(0, 80),
    tagline: String(parsed.tagline || '').trim().slice(0, 140),
    description: String(parsed.description || '').trim(),
    mood: VALID_MOODS.has(parsed.mood) ? parsed.mood : 'Eksperimen Visual',
    inputType: VALID_INPUTS.has(parsed.inputType) ? parsed.inputType : 'both',
    duration: String(parsed.duration || '3 Menit').trim().slice(0, 30) || '3 Menit',
    accent: VALID_ACCENTS.has(parsed.accent) ? parsed.accent : 'amber',
    pattern: VALID_PATTERNS.has(parsed.pattern) ? parsed.pattern : 'orbits',
  };
}

async function detectAvailableLocalCli() {
  const preferred = process.env.STUDIO_AI_CLI ? [process.env.STUDIO_AI_CLI.trim()] : [];
  const candidates = [...new Set([...preferred, 'gemini', 'codex', 'claude', 'agy'])].filter(Boolean);
  for (const bin of candidates) {
    try {
      await execFileAsync('which', [bin], { timeout: 2000 });
      return bin;
    } catch {}
  }
  return '';
}

async function generateMetadataWithLocalCli(cliBin, promptText) {
  const tmpFile = path.join(os.tmpdir(), `arca-meta-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`);
  try {
    if (cliBin === 'gemini') {
      const { stdout } = await execFileAsync('gemini', ['-p', promptText, '--output-format', 'text'], {
        timeout: 90000,
        maxBuffer: 4 * 1024 * 1024,
      });
      return normalizeGeneratedMetadata(stdout);
    }
    if (cliBin === 'codex') {
      await execFileAsync('codex', ['exec', '--skip-git-repo-check', '-o', tmpFile, promptText], {
        timeout: 90000,
        maxBuffer: 4 * 1024 * 1024,
      });
      const out = await fs.readFile(tmpFile, 'utf8');
      return normalizeGeneratedMetadata(out);
    }
    if (cliBin === 'claude') {
      const { stdout } = await execFileAsync('claude', ['-p', promptText, '--output-format', 'text'], {
        timeout: 90000,
        maxBuffer: 4 * 1024 * 1024,
      });
      return normalizeGeneratedMetadata(stdout);
    }
    const { stdout } = await execFileAsync(cliBin, ['-p', promptText], {
      timeout: 90000,
      maxBuffer: 4 * 1024 * 1024,
    });
    return normalizeGeneratedMetadata(stdout);
  } finally {
    await fs.unlink(tmpFile).catch(() => {});
  }
}

async function generateMetadataWithAi({ htmlContent, geminiUrl, hintTitle }) {
  const promptText = buildCurationPrompt({ htmlContent, geminiUrl, hintTitle });
  const apiKey = await getGeminiApiKey();

  if (!apiKey) {
    const cliBin = await detectAvailableLocalCli();
    if (!cliBin) {
      throw new Error(
        'GEMINI_API_KEY belum diatur dan CLI lokal (gemini/codex/claude/agy) tidak ditemukan. Gunakan tombol "Salin Prompt Kurasi" lalu tempel hasilnya di Gemini/ChatGPT web.'
      );
    }
    const metadata = await generateMetadataWithLocalCli(cliBin, promptText);
    return { metadata, provider: `cli:${cliBin}` };
  }

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: promptParts.join('\n') }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            tagline: { type: 'STRING' },
            description: { type: 'STRING' },
            mood: {
              type: 'STRING',
              enum: ['Istirahat 3 Menit', 'Asah Logika', 'Eksperimen Visual', 'Alat Praktis'],
            },
            inputType: {
              type: 'STRING',
              enum: ['both', 'touch', 'keyboard'],
            },
            duration: { type: 'STRING' },
            accent: {
              type: 'STRING',
              enum: ['amber', 'emerald', 'sky', 'violet', 'rose', 'indigo'],
            },
            pattern: {
              type: 'STRING',
              enum: ['orbits', 'grid', 'waves', 'dots', 'rings', 'blocks'],
            },
          },
          required: ['title', 'tagline', 'description', 'mood', 'inputType', 'duration', 'accent', 'pattern'],
        },
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const apiMsg = data?.error?.message || `Gemini API gagal (HTTP ${response.status}).`;
    throw new Error(apiMsg);
  }

  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return { metadata: normalizeGeneratedMetadata(rawText), provider: 'api:gemini' };
}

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
              const [projects, apiKey, localCli] = await Promise.all([
                readProjects(),
                getGeminiApiKey(),
                detectAvailableLocalCli(),
              ]);
              return sendJson(res, 200, {
                ok: true,
                dev: true,
                aiEnabled: Boolean(apiKey || localCli),
                aiBackend: apiKey ? 'api' : localCli ? `cli:${localCli}` : 'manual',
                projects,
              });
            }

            if (req.method !== 'POST') {
              return sendJson(res, 405, { ok: false, error: 'Method tidak didukung.' });
            }

            const body = await readJsonBody(req);
            const action = body.action || 'create';

            if (action === 'generate-metadata') {
              const rawHtml = String(body.htmlContent || '').trim();
              const geminiUrl = String(body.geminiUrl || '').trim();
              const hintTitle = String(body.hintTitle || '').trim();
              if (!rawHtml && !geminiUrl && !hintTitle) {
                return sendJson(res, 400, {
                  ok: false,
                  error: 'Sediakan kode HTML, URL Gemini Canvas, atau judul awal terlebih dahulu.',
                });
              }
              const { metadata, provider } = await generateMetadataWithAi({
                htmlContent: rawHtml,
                geminiUrl,
                hintTitle,
              });
              return sendJson(res, 200, { ok: true, metadata, provider });
            }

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
