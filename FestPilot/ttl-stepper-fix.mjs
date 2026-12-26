/**
 * TTL Stepper verification — uses aria-label selectors
 */
import { chromium } from "playwright";

const BASE = "https://festpilot.pages.dev";
const API  = "https://festpilot.trippilot.workers.dev";
const BE_ID = "01KVVF5VERH4AB28NAM6NM65VD";

const browser = await chromium.launch({ headless: true });
let pass = 0, fail = 0;
function ok(label, cond, detail = "") {
  if (cond) { pass++; console.log(`  ✅ ${label} ${detail}`); }
  else { fail++; console.log(`  ❌ ${label} ${detail}`); }
}

const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  storageState: { cookies: [], origins: [{ origin: new URL(BASE).origin, localStorage: [
    { name: "fp.store.v1", value: JSON.stringify({ v: 1, onboarding: { completed: true, festivalId: BE_ID, weekendIds: ["w1"], dayKeys: ["2026-07-18"] }, favorites: { [BE_ID]: [] }, plans: {} }) },
  ] }] },
});
const page = await ctx.newPage();
await page.route(`${API}/**`, async (r) => r.fulfill({ status: 404, body: '{}' }));
await page.route(`${API}/api/festivals`, async (r) => r.fulfill({ status: 200, body: '{"festivals":[]}' }));
await page.route(`${API}/api/groups/mine`, async (r) => r.fulfill({ status: 200, body: '{"groups":[]}' }));
await page.route(`${API}/api/health`, async (r) => r.fulfill({ status: 200, body: '{"ok":true}' }));

await page.goto(`${BASE}/settings/privacy`, { waitUntil: "networkidle", timeout: 20000 }).catch(() => {});
await page.waitForTimeout(2000);

// Initial TTL (should be null = default 60)
const before = await page.evaluate(() => localStorage.getItem("fp.share.expiry.v1"));
ok("TTL0: initial default 60m", before === null || before === "60", `store: ${before}`);

// Click "More time" button (aria-label)
const moreBtn = page.locator('button[aria-label="More time"]');
ok("TTL1: More time button exists", await moreBtn.count() > 0);
await moreBtn.click().catch(() => {});
await page.waitForTimeout(500);
const after1 = await page.evaluate(() => localStorage.getItem("fp.share.expiry.v1"));
ok("TTL2: incremented to 75m", after1 === "75", `store: ${after1}`);

// Click "Less time" twice (back to 60, then to 45)
const lessBtn = page.locator('button[aria-label="Less time"]');
ok("TTL3: Less time button exists", await lessBtn.count() > 0);
await lessBtn.click().catch(() => {});
await page.waitForTimeout(300);
await lessBtn.click().catch(() => {});
await page.waitForTimeout(300);
const after2 = await page.evaluate(() => localStorage.getItem("fp.share.expiry.v1"));
ok("TTL4: decremented to 45m", after2 === "45", `store: ${after2}`);

// Try to go below minimum (15m) — click many times
for (let i = 0; i < 5; i++) {
  await lessBtn.click().catch(() => {});
  await page.waitForTimeout(200);
}
const afterMin = await page.evaluate(() => localStorage.getItem("fp.share.expiry.v1"));
const minVal = parseInt(afterMin || "60");
ok("TTL5: cannot go below 15m (PRECISE_MIN)", minVal >= 15, `store: ${afterMin}`);

// Go up to max
for (let i = 0; i < 20; i++) {
  await moreBtn.click().catch(() => {});
  await page.waitForTimeout(100);
}
const afterMax = await page.evaluate(() => localStorage.getItem("fp.share.expiry.v1"));
const maxVal = parseInt(afterMax || "60");
ok("TTL6: cannot exceed 180m (PRECISE_MAX)", maxVal <= 180, `store: ${afterMax}`);

// Verify displayed value
const displayedVal = await page.locator('.privacy-step-value').textContent();
ok("TTL7: displayed value matches store", displayedVal === `${maxVal}m`, `displayed: ${displayedVal}, store: ${maxVal}`);

console.log(`\nPASS: ${pass}  FAIL: ${fail}`);
await browser.close();
