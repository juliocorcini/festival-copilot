import { defineConfig, devices } from "@playwright/test";

/**
 * E2E + visual smoke tests. Runs against a local preview of the built `dist` so a milestone
 * is verified exactly as shipped. Mobile viewport by default — FestPilot is a phone-first PWA.
 * Run: `npm run build && npx playwright test` (the webServer builds+serves automatically).
 *
 * NOTE: authored as ESM `.js` (not `.ts`) because the local Node runtime (18.17) predates native
 * TypeScript config loading; spec files are still `.ts` and load via Playwright's own transform.
 */
const PORT = 4174;

export default defineConfig({
  globalSetup: "./e2e/global-setup.mjs",
  testDir: "./e2e",
  testIgnore: [
    "*.prod-backup",
    // Production-only specs (hit festpilot.pages.dev) — excluded from local runner.
    // Local equivalents: *-local.spec.ts (qa-trip, pwa-upgrade, prod-smoke).
    "qa-trip.spec.ts",
    "pwa-upgrade.spec.ts",
    "prod-smoke.spec.ts",
    "qa-guide-belgium.spec.ts",
    "qa-guide-smoke.spec.ts",
    "qa-nav-regression.spec.ts",
    "guide-p0-prod.spec.ts",
    "p1-lineup-only.spec.ts",
  ],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Specs exercise the live lineup/map API; cap parallelism and retry once so transient
  // network timeouts under load don't flake the gate (each spec passes deterministically alone).
  retries: 1,
  workers: 2,
  reporter: [["list"]],
  outputDir: "./e2e/.output",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
    ...devices["Pixel 7"],
  },
  projects: [{ name: "mobile-chromium", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
