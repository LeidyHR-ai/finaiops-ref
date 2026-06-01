import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  // tsconfig.json sets `jsx: preserve` for Next.js; Vite 8 honors that, which
  // breaks .tsx test files. Force the oxc transformer to emit automatic JSX
  // runtime so component tests actually parse.
  oxc: {
    jsx: { runtime: 'automatic' },
  },
  test: {
    environment: 'happy-dom',
    setupFiles: ['./tests/setup.ts'],
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/lib/**', 'src/server/services/**'],
      thresholds: { lines: 70, functions: 70, branches: 60, statements: 70 },
    },
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
});
