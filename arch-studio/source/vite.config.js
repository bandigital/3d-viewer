import { defineConfig } from 'vite';

// base './' lets the built site run from any sub-folder or static host.
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
});
