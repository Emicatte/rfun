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
  // Game time is metered only for requests with the rworld_game_time=1 cookie (game-time.spec.ts),
  // so every other test plays as before. Grants are signed and checked by the games host.
  GAME_TIME: "opt-in",
  GAME_TIME_MOCK_PARTNER: "1",
  GAME_GRANT_SECRET: "dev-only-game-grant-secret-0123456789abcdef",
  // A game nobody plays pauses itself after this (production: 60 s); short so the test is quick.
  GAME_TIME_IDLE_SECONDS: "12",
  // The welcome credit changes every new account's balance, so it is on only for its own run:
  // E2E_WELCOME_SECONDS=600 npx playwright test game-time-welcome
  ...(process.env.E2E_WELCOME_SECONDS ? { GAME_TIME_WELCOME_SECONDS: process.env.E2E_WELCOME_SECONDS } : {}),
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
    // Other engines, on request (CROSS_BROWSER=1, after `npx playwright install firefox webkit`).
    ...(process.env.CROSS_BROWSER
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"], viewport: { width: 1440, height: 900 }, launchOptions: {} }, testMatch: /(browser-sample|game-time|journey)\.spec\.ts/ },
          { name: "webkit", use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 900 }, launchOptions: {} }, testMatch: /(browser-sample|game-time|journey)\.spec\.ts/ },
        ]
      : []),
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
      env: { GAMES_PORT: "3400", PORTAL_ORIGINS: env.APP_ORIGIN, GAME_GRANT_SECRET: env.GAME_GRANT_SECRET },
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
