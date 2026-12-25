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

// SW-mutating specs write to dist/sw.js at runtime. If they run in parallel with other
// specs, the preview server serves the mutated file and triggers update-banner in
// unrelated tests (cross-test contamination). These run AFTER main tests, in serial.
const SW_MUTATING_SPECS = [
  "pwa-upgrade-local.spec.ts",
  "sw-upgrade.spec.ts",
];

// Production-only specs (hit festpilot.pages.dev) — excluded from local runner.
// Each has a local equivalent: *-local.spec.ts.
const PROD_ONLY_SPECS = [
  "qa-trip.spec.ts",
  "pwa-upgrade.spec.ts",
  "prod-smoke.spec.ts",
  "qa-guide-belgium.spec.ts",
  "qa-guide-smoke.spec.ts",
  "qa-nav-regression.spec.ts",
  "guide-p0-prod.spec.ts",
  "p1-lineup-only.spec.ts",
];

export default defineConfig({
  globalSetup: "./e2e/global-setup.mjs",
  testDir: "./e2e",
  testIgnore: [
    "*.prod-backup",
    ...PROD_ONLY_SPECS,
  ],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 1,
  workers: 2,
  reporter: [["list"]],
  outputDir: "./e2e/.output",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
    ...devices["Pixel 7"],
  },
  projects: [
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
      // Exclude both production specs AND SW-mutating specs from main parallel run.
      // Project-level testIgnore replaces root-level, so include everything here.
      testIgnore: ["*.prod-backup", ...PROD_ONLY_SPECS, ...SW_MUTATING_SPECS],
    },
    {
      // SW-mutating specs run serially AFTER main tests to prevent dist/sw.js contamination.
      name: "sw-mutation",
      use: { ...devices["Pixel 7"] },
      testMatch: SW_MUTATING_SPECS,
      testIgnore: ["*.prod-backup", ...PROD_ONLY_SPECS],
      dependencies: ["mobile-chromium"],
      fullyParallel: false,
    },
  ],
  webServer: {
    command: `VITE_API_URL=http://127.0.0.1:8787 npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
