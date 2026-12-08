import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { arcaStudioIntegration } from './scripts/studio-api.mjs';

export default defineConfig({
  site: process.env.SITE_URL || 'https://arca.example.com',
  trailingSlash: 'never',
  integrations: [arcaStudioIntegration()],
  vite: {
    plugins: [tailwindcss()],
  },
});
