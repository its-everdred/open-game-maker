import { defineConfig, devices } from '@playwright/test';
import config from './playwright.config';

export default defineConfig(config, {
  testMatch: '**/app-switch-pause.spec.ts',
  grep: /switching apps mid-game|a game requests the host pause/,
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Safari'], browserName: 'webkit', launchOptions: { args: [] } } },
  ],
});
