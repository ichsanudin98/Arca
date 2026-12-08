import { defineCollection, z } from 'astro:content';
import { file } from 'astro/loaders';

const projects = defineCollection({
  loader: file('src/data/projects.json'),
  schema: z.object({
    id: z.string(),
    title: z.string(),
    tagline: z.string(),
    description: z.string(),
    mood: z.enum([
      'Istirahat 3 Menit',
      'Asah Logika',
      'Eksperimen Visual',
      'Alat Praktis',
    ]),
    mode: z.enum(['embed', 'external']).default('embed'),
    appPath: z.string().optional(),
    geminiUrl: z.string().url().optional(),
    inputType: z.enum(['touch', 'keyboard', 'both']).default('both'),
    duration: z.string().default('3 Menit'),
    accent: z
      .enum(['amber', 'emerald', 'sky', 'violet', 'rose', 'indigo'])
      .default('amber'),
    pattern: z
      .enum(['grid', 'waves', 'dots', 'orbits', 'rings', 'blocks'])
      .default('orbits'),
    featured: z.boolean().default(false),
    createdAt: z.string(),
  }),
});

export const collections = { projects };
