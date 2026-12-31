import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves project sites from /<repo-name>/, so the build needs that base path.
const base = process.env.GITHUB_ACTIONS ? '/On-Air/' : '/';

export default defineConfig({
  base,
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
  preview: { host: '0.0.0.0', port: 5173, allowedHosts: true, proxy: { '/api': 'http://127.0.0.1:3001' } },
});
