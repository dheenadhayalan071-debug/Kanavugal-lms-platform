import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'node:url';
import {defineConfig} from 'vite';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ command }) => {
  const productionMockReplacement = path.resolve(projectRoot, 'src/data/emptyMockDatabase.ts');
  const productionAppReplacement = path.resolve(projectRoot, 'src/ProductionApp.tsx');
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: [
        { find: '@', replacement: path.resolve(projectRoot, '.') },
        ...(command === 'build' ? [
          { find: './App.tsx', replacement: productionAppReplacement },
          { find: '../data/mockDatabase', replacement: productionMockReplacement },
        ] : []),
      ],
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
