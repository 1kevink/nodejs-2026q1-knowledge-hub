import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./test/vitest.setup.ts'],
    include: ['src/**/*.spec.ts'],
    exclude: ['test/**/*.spec.ts', 'test/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: [
        'src/**/*.service.ts',
        'src/**/*.guard.ts',
        'src/common/pipes/**/*.pipe.ts',
        'src/**/*.dto.ts',
      ],
      exclude: ['src/database/**/*.ts'],
      thresholds: {
        lines: 90,
        branches: 85,
      },
    },
  },
});
