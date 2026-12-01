import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  timeout: 60_000,
  use: { launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
})
