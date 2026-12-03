import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  outputDir: '../../.artifacts/business-e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45000,
  // Local runs use Microsoft Edge (Chrome is unreliable on this machine); CI keeps its bundled Chromium.
  // A fixed device location (Colombo 05) for the salon map picker.
  use: { baseURL: 'http://127.0.0.1:8085', viewport: { width: 393, height: 852 }, trace: 'retain-on-failure', geolocation: { latitude: 6.8935, longitude: 79.8572 }, permissions: ['geolocation'], ...(process.env.CI ? {} : { channel: 'msedge' }) },
  webServer: {
    command: 'node ../../node_modules/expo/bin/cli start --web --port 8085',
    url: 'http://127.0.0.1:8085',
    // Locally, reuse a server you started yourself (Playwright can orphan it on Windows); CI always starts fresh.
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
    env: {
      CI: '1',
      EXPO_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_ci_placeholder',
    },
  },
});
