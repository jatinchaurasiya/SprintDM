import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 4321,
    proxy: {
      '^/@': 'http://localhost:8787',
      '^/u/': 'http://localhost:8787',
      '^/deletion-status': 'http://localhost:8787',
      '^/sitemap-creators\\.xml$': 'http://localhost:8787',
    },
  },
});
