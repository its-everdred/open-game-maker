import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test/offline-export',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: {
    browserName: 'chromium',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 700, height: 430 },
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] },
  },
});
