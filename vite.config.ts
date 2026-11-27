import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// base './' lets dist/ be served from any sub-path (or opened as files).
export default defineConfig({ plugins: [react()], base: './', build: { chunkSizeWarningLimit: 2000 } });
