import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    include: ['{contracts,backend,web,cli,tools}/test/**/*.test.{ts,tsx}'],
    setupFiles: ['web/test/setup.ts'],
  },
});
