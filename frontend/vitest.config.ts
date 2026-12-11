import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Fixed zone so date formatting is deterministic; inherited by the workers (TESTING-STRATEGY §2.6).
process.env.TZ = 'Asia/Kolkata';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    unstubGlobals: true, // undo vi.stubGlobal('fetch', ...) after each test (DEC-061)
    unstubEnvs: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**', 'src/**/*.d.ts'],
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
