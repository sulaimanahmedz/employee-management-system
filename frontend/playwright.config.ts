import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
process.env.EMS_E2E_PASSWORD ??= randomBytes(24).toString('hex');
import { defineConfig } from '@playwright/test';

// The jar name follows the backend version, which changes with every monthly release.
const backendVersion = /<artifactId>employee-management-api<\/artifactId><version>([^<]+)<\/version>/
  .exec(readFileSync(new URL('../backend/pom.xml', import.meta.url), 'utf8'))![1];

export default defineConfig({
  globalSetup: './e2e/support/auth-setup.ts',
  testDir: './e2e',
  workers: 1,
  projects: [
    { name: 'small-phone', use: { viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true } },
    { name: 'iphone-size', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'android-size', use: { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true } },
    { name: 'tablet', use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 1000 } } },
  ],
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: [
    {
      command: `java -jar ../backend/target/employee-management-api-${backendVersion}.jar`,
      url: 'http://127.0.0.1:8080/actuator/health',
      env: { DB_URL: 'jdbc:h2:mem:playwright;DB_CLOSE_DELAY=-1', PORT: '8080', SESSION_COOKIE_SECURE: 'false', EMS_BOOTSTRAP_LOGIN: 'synthetic-admin', EMS_BOOTSTRAP_PASSWORD: process.env.EMS_E2E_PASSWORD! },
      reuseExistingServer: false,
      timeout: 90000,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: false,
    },
  ],
});
