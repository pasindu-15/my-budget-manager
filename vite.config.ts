/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['fake-indexeddb/auto', '@testing-library/jest-dom/vitest'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
