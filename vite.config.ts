import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => {
  const isSingleFile = mode === 'singlefile';

  return {
    // Relative paths are required for itch.io, CrazyGames, Poki, and Capacitor Android WebView
    base: './',
    plugins: isSingleFile ? [viteSingleFile()] : [],
    build: {
      outDir: isSingleFile ? 'dist-single' : 'dist',
      assetsInlineLimit: 8192,
      sourcemap: false,
    },
  };
});
