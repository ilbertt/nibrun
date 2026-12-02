import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/workspace-preview/',
  build: {
    outDir: fileURLToPath(new URL('../../www/dist/client/workspace-preview', import.meta.url)),
  },
  plugins: [tailwindcss(), react()],
});
