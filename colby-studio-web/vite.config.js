import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config';   // was 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': process.env.API_URL || 'http://localhost:3001' } }, // API_URL: e2e tests use their own API
  build: {
    cssTarget: ['chrome107', 'safari15', 'firefox103', 'edge107'],
  },
  test: {
    environment: 'jsdom',             // a fake browser for the tests
    setupFiles: './src/test/setup.js',
  },
});

