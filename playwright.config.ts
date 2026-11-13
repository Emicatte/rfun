import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end against a real dev server, the development-only identity provider and the sandbox
 * recharge provider. External product sites (SCRAPLINE, Rfun) are NOT contacted: navigations to
 * their origins are intercepted, so these tests prove where the portal sends people, not that
 * those sites are up (the admin health page checks that).
 */
const env = {
  APP_ORIGIN: "http://localhost:3100",
  OIDC_ISSUER: "http://localhost:4400",
  OIDC_CLIENT_ID: "rworld-portal",
  OIDC_CLIENT_SECRET: "dev-only-secret-not-for-production",
  ADMIN_EMAILS: "admin@dev.rworld.test",
  RECHARGE_PROVIDER: "sandbox",
  RECHARGE_WEBHOOK_SECRET: "dev-only-webhook-secret-0123456789abcdef",
  RWORLD_DB: "memory",
  GAMES_HOST_URL: "http://localhost:3400",
};

// Unity games need WebGL; headless Chrome only offers it through SwiftShader with this flag.
const webgl = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"];
const chrome = { launchOptions: { args: webgl, ...(process.env.PW_CHROME_PATH ? { executablePath: process.env.PW_CHROME_PATH } : {}) } };

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/warmup.ts",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "test-results/e2e.json" }]],
  use: { baseURL: env.APP_ORIGIN, trace: "retain-on-failure", ...chrome },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, ...chrome }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"], ...chrome }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: [
    {
      command: "node scripts/dev-idp.mjs",
      url: "http://localhost:4400/.well-known/openid-configuration",
      env: { DEV_IDP_PORTAL_ORIGIN: env.APP_ORIGIN },
      reuseExistingServer: false,
    },
    {
      command: "node games-host/serve.mjs",
      url: "http://localhost:3400/",
      env: { GAMES_PORT: "3400", PORTAL_ORIGINS: env.APP_ORIGIN },
      reuseExistingServer: false,
    },
    {
      command: "npx next dev --port 3100",
      url: "http://localhost:3100/api/health",
      env,
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
