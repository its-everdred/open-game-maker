import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __GM_BUILD__: JSON.stringify(mode === 'published' ? 'published' : mode === 'draft' ? 'draft' : 'test') },
  build: {
    modulePreload: mode !== 'mini',
    outDir: mode === 'mini' ? 'dist-mini' : mode === 'profile' ? 'dist-profile' : 'dist',
    rollupOptions: { input: mode === 'mini' ? 'mini.html' : 'index.html' },
  },
}));
