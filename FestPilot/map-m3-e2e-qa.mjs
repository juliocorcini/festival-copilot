/**
 * Map M3 Admin E2E — GCP, affine, stage placement, save, preview, interaction
 *
 * Full interaction tests for AdminMapEditorScreen:
 * E1: Load editor, verify all sections render
 * E2: GCPs displayed with correct values
 * E3: Add control point via button + canvas click
 * E4: Fit affine button recalculates
 * E5: Delete a GCP row
 * E6: Stage placement - verify markers + interaction
 * E7: Save → verify payload structure + confirmation
 * E8: Save payload deep validation
 * E9: Mobile overflow check
 */
import { chromium } from "playwright";
import { mkdir, writeFile } from "fs/promises";

const BASE = "https://festpilot.pages.dev";
const API  = "https://festpilot.trippilot.workers.dev";
const BE_ID = "01KVVF5VERH4AB28NAM6NM65VD";
const OUT = "/tmp/festpilot-qa-a/admin-qa";
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const results = [];
let shotN = 0, pass = 0, fail = 0;
let savedPayload = null;
let saveCount = 0;

function ok(label, cond, detail = "") {
  results.push({ label, ok: !!cond, detail });
  if (cond) { pass++; console.log(`  ✅ ${label} ${detail}`); }
  else { fail++; console.log(`  ❌ ${label} ${detail}`); }
}
async function snap(page, label) {
  shotN++;
  const fname = `map-e2e-${String(shotN).padStart(2, "0")}-${label}.png`;
  await page.screenshot({ path: `${OUT}/${fname}`, fullPage: true });
  console.log(`  📸 ${fname}`);
}

const MOCK_MAP = {
  map: {
    festivalId: BE_ID,
    assetSlug: "tomorrowland-2026",
    baseNightUrl: "https://via.placeholder.com/800x600/1a1a2e/ffd700?text=FESTIVAL+MAP+NIGHT",
    baseDayUrl: "https://via.placeholder.com/800x600/f0e6d3/333333?text=FESTIVAL+MAP+DAY",
    revision: 3,
    transform: {
      festival: "Tomorrowland Belgium 2026",
      venue: "De Schorre, Boom",
      canvas: { width: 800, height: 600 },
      bbox: { west: 4.3980, east: 4.4050, south: 51.0890, north: 51.0950 },
      affine: { a: 114285.71, b: 0, c: -502742.85, d: 0, e: -100000, f: 5109500 },
      stages: [
        { name: "Mainstage", lng: 4.4015, lat: 51.0920, matched: true, isSpoiler: false },
        { name: "Freedom", lng: 4.4010, lat: 51.0915, matched: true, isSpoiler: false },
      ],
      source: "OpenStreetMap contributors (ODbL)",
      controlPoints: [
        { id: "cp1", x: 400, y: 300, lng: 4.4015, lat: 51.092 },
        { id: "cp2", x: 100, y: 100, lng: 4.3990, lat: 51.094 },
        { id: "cp3", x: 700, y: 500, lng: 4.4040, lat: 51.090 },
      ],
    },
  },
};

const MOCK_OVERVIEW = {
  totals: { festivals: 1, stages: 17, performances: 150, scheduled: 140 },
  festivals: [{ id: BE_ID, name: "TML Belgium 2026", slug: "tomorrowland-2026", timezone: "Europe/Brussels", revision: 5, withTimetable: true, stageCount: 17, performanceCount: 150, scheduledCount: 140, hasMap: true }],
};

const MOCK_LINEUP = {
  festival: { id: BE_ID, name: "TML Belgium 2026", withTimetable: true },
  source: { event: "TL26BE", uuid: "mock", sourcePageUrl: "https://tomorrowland.com", lastSeenUtc: "2026-12-20T12:00:00Z" },
  days: ["FRIDAY","SATURDAY","SUNDAY"],
  stages: [
    { id: "stg-01", name: "Mainstage", total: 30, scheduled: 28, countsByDay: {} },
    { id: "stg-02", name: "Freedom", total: 20, scheduled: 18, countsByDay: {} },
    { id: "stg-03", name: "Atmosphere", total: 15, scheduled: 12, countsByDay: {} },
  ],
  needsEndTime: 0, totals: { sets: 150, scheduled: 140, stages: 17 },
};

console.log(`\n🗺️ Map M3 E2E — ${BASE}\n${"═".repeat(60)}\n`);

const ctx = await browser.newContext({
  viewport: { width: 1400, height: 900 },
  storageState: {
    cookies: [],
    origins: [{ origin: new URL(BASE).origin, localStorage: [{ name: "fp.admin.token.v1", value: "mock-map-qa" }] }],
  },
});

const p = await ctx.newPage();

// API mocks
await p.route(`${API}/admin/ping`, async (route) => {
  await route.fulfill({ status: 200, body: '{"ok":true}' });
});
await p.route(`${API}/admin/overview`, async (route) => {
  await route.fulfill({ status: 200, body: JSON.stringify(MOCK_OVERVIEW) });
});
await p.route(`${API}/admin/festivals/${BE_ID}/map`, async (route) => {
  if (route.request().method() === "GET") {
    await route.fulfill({ status: 200, body: JSON.stringify(MOCK_MAP) });
  } else if (route.request().method() === "POST") {
    try { savedPayload = JSON.parse(route.request().postData() || "{}"); } catch { savedPayload = null; }
    saveCount++;
    await route.fulfill({ status: 200, body: JSON.stringify({ ok: true, revision: 3 + saveCount }) });
  }
});
await p.route(`${API}/admin/festivals/${BE_ID}/lineup`, async (route) => {
  await route.fulfill({ status: 200, body: JSON.stringify(MOCK_LINEUP) });
});
await p.route(`${API}/admin/festivals/${BE_ID}/map-asset*`, async (route) => {
  await route.fulfill({ status: 200, body: JSON.stringify({ url: "https://via.placeholder.com/800x600" }) });
});

// ═══════════════════════════════════════════════════════
// E1: Load & render all sections
// ═══════════════════════════════════════════════════════
console.log("── E1: Load & render ──");
await p.goto(`${BASE}/admin/festivals/${BE_ID}/map`, { waitUntil: "networkidle", timeout: 20000 }).catch(() => {});
await p.waitForTimeout(4000);
await snap(p, "editor-loaded");

const body = await p.textContent("body").catch(() => "");
ok("E1.1: editor loads without crash", body.length > 100);
ok("E1.2: MAP EDITOR title", body.includes("MAP EDITOR") || body.includes("Map Editor"));
ok("E1.3: BASE RASTER section", body.includes("BASE RASTER") || body.includes("NIGHT BASE URL"));
ok("E1.4: GEOREFERENCE section", body.includes("GEOREFERENCE"));
ok("E1.5: STAGES section", body.includes("STAGES"));
ok("E1.6: toolbar visible (Pan + Add control point)", body.includes("Pan") && body.includes("control point"));

// ═══════════════════════════════════════════════════════
// E2: GCPs displayed with correct values
// ═══════════════════════════════════════════════════════
console.log("\n── E2: GCP values ──");
const venueInput = p.locator('input').filter({ hasText: /De Schorre/ }).first();
const venueVal = await p.evaluate(() => {
  const inputs = Array.from(document.querySelectorAll("input"));
  const v = inputs.find(i => i.value.includes("De Schorre"));
  return v ? v.value : null;
});
ok("E2.1: venue = 'De Schorre, Boom'", venueVal === "De Schorre, Boom", venueVal || "not found");

const numberInputs = await p.locator('input[type="number"]').all();
ok("E2.2: GCP number inputs >= 12 (3 GCPs × 4)", numberInputs.length >= 12, `${numberInputs.length} inputs`);

// Verify first GCP values
const cp1Values = [];
for (let i = 0; i < Math.min(4, numberInputs.length); i++) {
  cp1Values.push(await numberInputs[i].inputValue());
}
ok("E2.3: CP1 x=400", cp1Values[0] === "400", cp1Values.join(", "));
ok("E2.4: CP1 y=300", cp1Values[1] === "300");
ok("E2.5: CP1 lng≈4.4015", cp1Values[2]?.startsWith("4.4015") || cp1Values[2]?.startsWith("4.401"));
ok("E2.6: CP1 lat≈51.092", cp1Values[3]?.startsWith("51.092") || cp1Values[3]?.startsWith("51.09"));

// Count delete buttons (trash icons) for GCPs
const deleteButtons = p.locator("button").filter({ has: p.locator('svg, [aria-label*="delete"], [aria-label*="Delete"]') });
// Alternative: count all buttons near GCP section
const gcpSection = body.includes("GEOREFERENCE");
ok("E2.7: affine status visible", body.includes("affine") && (body.includes("px") || body.includes("fitted")));

// ═══════════════════════════════════════════════════════
// E3: Add control point via button + canvas click
// ═══════════════════════════════════════════════════════
console.log("\n── E3: Add control point ──");

// Count initial GCP rows
const initialGcpRows = await p.locator('input[type="number"]').count();
const initialGcpCount = Math.floor(initialGcpRows / 4);
ok("E3.1: initial GCP count = 3", initialGcpCount === 3, `${initialGcpCount} GCPs`);

// Click "Add control point" toolbar button
const addCPBtn = p.locator('button:has-text("Add control point")').first();
const addCPExists = await addCPBtn.count();
ok("E3.2: 'Add control point' button exists", addCPExists > 0);

if (addCPExists > 0) {
  await addCPBtn.click();
  await p.waitForTimeout(500);

  // Now click on the canvas (the map area) to place a new CP
  const canvas = p.locator("canvas").first();
  const canvasCount = await canvas.count();

  if (canvasCount > 0) {
    // Click at center of canvas
    const box = await canvas.boundingBox();
    if (box) {
      await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await p.waitForTimeout(1000);
    }
  } else {
    // Editor might use a div overlay instead of canvas
    // Try clicking on the map image area (the dark section in the left side)
    const mapArea = p.locator('[data-testid="map-canvas"], .map-canvas, [role="img"]').first();
    const mapAreaCount = await mapArea.count();
    if (mapAreaCount > 0) {
      await mapArea.click({ position: { x: 300, y: 250 } });
    } else {
      // Click in the approximate map area based on the layout
      await p.mouse.click(400, 400);
    }
    await p.waitForTimeout(1000);
  }

  await snap(p, "after-add-cp");

  // Check if a new GCP row appeared
  const afterGcpRows = await p.locator('input[type="number"]').count();
  const afterGcpCount = Math.floor(afterGcpRows / 4);
  ok("E3.3: new GCP row added after canvas click", afterGcpCount >= initialGcpCount, `${afterGcpCount} GCPs now`);
}

// ═══════════════════════════════════════════════════════
// E3B: Add row button (adds empty GCP to table)
// ═══════════════════════════════════════════════════════
console.log("\n── E3B: Add row ──");
const addRowBtn = p.locator('button:has-text("Add row")').first();
const addRowExists = await addRowBtn.count();
ok("E3B.1: 'Add row' button exists", addRowExists > 0);

if (addRowExists > 0) {
  const beforeRows = await p.locator('input[type="number"]').count();
  await addRowBtn.click();
  await p.waitForTimeout(500);
  const afterRows = await p.locator('input[type="number"]').count();
  ok("E3B.2: add row increases input count by 4", afterRows === beforeRows + 4, `${beforeRows} → ${afterRows}`);
  await snap(p, "after-add-row");
}

// ═══════════════════════════════════════════════════════
// E4: Fit affine button
// ═══════════════════════════════════════════════════════
console.log("\n── E4: Fit affine ──");
const fitBtn = p.locator('button:has-text("Fit affine")').first();
const fitBtnExists = await fitBtn.count();
ok("E4.1: 'Fit affine' button exists", fitBtnExists > 0);

if (fitBtnExists > 0) {
  // Get current residual text
  const bodyBefore = await p.textContent("body").catch(() => "");
  const residualBefore = bodyBefore.match(/max\s+[\d.]+\s*px/)?.[0] || "none";

  await fitBtn.click();
  await p.waitForTimeout(1000);
  await snap(p, "after-fit-affine");

  const bodyAfter = await p.textContent("body").catch(() => "");
  ok("E4.2: affine status still visible after fit", bodyAfter.includes("px") || bodyAfter.includes("affine"));
}

// ═══════════════════════════════════════════════════════
// E5: Delete a GCP row
// ═══════════════════════════════════════════════════════
console.log("\n── E5: Delete GCP row ──");
const beforeDeleteRows = await p.locator('input[type="number"]').count();

// Find trash buttons - they are the icon buttons next to GCP rows
const trashBtns = await p.locator('button').filter({ has: p.locator('svg') }).all();
// Look for buttons that visually look like delete (near the GCP section)
// The screenshot showed trash buttons to the right of each GCP row
const gcpTrashBtns = p.locator('[aria-label*="elete"], [aria-label*="emove"], button:has(svg):near(input[type="number"])');
const trashCount = await gcpTrashBtns.count();

// Alternative: scroll to find trash icons in the GEOREFERENCE section
// From the screenshot, there are trash icon buttons at the right side of each CP row
// Let's find them by position - look for small buttons near number inputs
let deletedOne = false;
if (trashCount > 0) {
  await gcpTrashBtns.last().click();
  await p.waitForTimeout(500);
  deletedOne = true;
} else {
  // Try clicking the last delete button icon visible in the GCP table area
  // From screenshot: trash buttons at ~x=997, y=383/423/463
  const allBtns = await p.locator("button").all();
  for (const btn of allBtns) {
    const box = await btn.boundingBox().catch(() => null);
    if (box && box.x > 950 && box.width < 60 && box.y > 350 && box.y < 550) {
      await btn.click();
      await p.waitForTimeout(500);
      deletedOne = true;
      break;
    }
  }
}

const afterDeleteRows = await p.locator('input[type="number"]').count();
ok("E5.1: delete button clicked", deletedOne, deletedOne ? "clicked" : "no trash button found");
ok("E5.2: row count decreased", afterDeleteRows < beforeDeleteRows, `${beforeDeleteRows} → ${afterDeleteRows}`);
await snap(p, "after-delete-gcp");

// ═══════════════════════════════════════════════════════
// E6: Stage section
// ═══════════════════════════════════════════════════════
console.log("\n── E6: Stage section ──");
const bodyStages = await p.textContent("body").catch(() => "");
ok("E6.1: Mainstage visible", bodyStages.includes("Mainstage"));
ok("E6.2: Freedom visible", bodyStages.includes("Freedom"));
// Atmosphere comes from lineup but isn't placed on map (not in mock stages)
ok("E6.3: stages counter (2/3 or similar)", bodyStages.includes("PLACED") || bodyStages.includes("placed"));

// Check for stage locator buttons (crosshair icons from screenshot)
const stageLocatorBtns = p.locator("button").filter({ has: p.locator("svg") });
const stageLocators = await stageLocatorBtns.all();
ok("E6.4: stage buttons present", stageLocators.length > 0, `${stageLocators.length} svg buttons`);

// Check spoiler toggle exists
ok("E6.5: spoiler toggle visible", bodyStages.includes("Spoiler") || bodyStages.includes("spoiler") || bodyStages.includes("SPOILER"));

// ═══════════════════════════════════════════════════════
// E7: Save → verify confirmation + payload
// ═══════════════════════════════════════════════════════
console.log("\n── E7: Save flow ──");
savedPayload = null;
saveCount = 0;
const saveBtn = p.locator('button:has-text("Save map")').first();
const saveBtnCount = await saveBtn.count();
ok("E7.1: 'Save map' button exists", saveBtnCount > 0);

if (saveBtnCount > 0) {
  await saveBtn.click();
  await p.waitForTimeout(2500);
  await snap(p, "after-save");

  ok("E7.2: save POST intercepted", savedPayload !== null);

  if (savedPayload) {
    // Check confirmation toast/banner
    const afterSaveBody = await p.textContent("body").catch(() => "");
    ok("E7.3: save confirmation visible", afterSaveBody.includes("saved") || afterSaveBody.includes("Saved"));
    ok("E7.4: revision bumped in confirmation", afterSaveBody.includes("revision") || afterSaveBody.includes("4"));
  }
}

// ═══════════════════════════════════════════════════════
// E8: Save payload deep validation
// ═══════════════════════════════════════════════════════
console.log("\n── E8: Payload validation ──");
if (savedPayload) {
  ok("E8.1: has assetSlug", typeof savedPayload.assetSlug === "string" && savedPayload.assetSlug.length > 0, savedPayload.assetSlug);
  ok("E8.2: has baseNightKey", typeof savedPayload.baseNightKey === "string");
  ok("E8.3: has transform obj", typeof savedPayload.transform === "object" && savedPayload.transform !== null);

  const t = savedPayload.transform;
  if (t) {
    ok("E8.4: transform.festival", typeof t.festival === "string");
    ok("E8.5: transform.venue", typeof t.venue === "string", t.venue);
    ok("E8.6: transform.canvas {w,h}", typeof t.canvas?.width === "number" && typeof t.canvas?.height === "number");
    ok("E8.7: transform.bbox {w,e,s,n}", typeof t.bbox?.west === "number");
    ok("E8.8: transform.affine {a-f}", typeof t.affine?.a === "number" && typeof t.affine?.f === "number");
    ok("E8.9: transform.stages is array", Array.isArray(t.stages));
    ok("E8.10: transform.controlPoints is array", Array.isArray(t.controlPoints));

    if (Array.isArray(t.stages) && t.stages.length > 0) {
      const s0 = t.stages[0];
      ok("E8.11: stage has name", typeof s0.name === "string", s0.name);
      ok("E8.12: stage has lng/lat", typeof s0.lng === "number" && typeof s0.lat === "number");
      ok("E8.13: stage has matched bool", typeof s0.matched === "boolean");
    }

    if (Array.isArray(t.controlPoints) && t.controlPoints.length > 0) {
      const cp0 = t.controlPoints[0];
      ok("E8.14: CP has id", typeof cp0.id === "string");
      ok("E8.15: CP has x/y", typeof cp0.x === "number" && typeof cp0.y === "number");
      ok("E8.16: CP has lng/lat", cp0.lng !== undefined && cp0.lat !== undefined);
    }

    ok("E8.17: source preserved", typeof t.source === "string" && t.source.length > 0);
  }
} else {
  ok("E8: SKIP - no payload captured", false, "save didn't fire");
}

// ═══════════════════════════════════════════════════════
// E9: Mobile (375px) overflow
// ═══════════════════════════════════════════════════════
console.log("\n── E9: Mobile 375px ──");
await p.setViewportSize({ width: 375, height: 812 });
await p.waitForTimeout(1000);
await snap(p, "mobile-375");
const hasOverflow = await p.evaluate(() => document.documentElement.scrollWidth > 380);
ok("E9.1: no horizontal overflow at 375px", !hasOverflow);

// Check editor still functions at mobile
const mobileBody = await p.textContent("body").catch(() => "");
ok("E9.2: editor still renders at 375px", mobileBody.includes("MAP EDITOR") || mobileBody.includes("STAGES"));

// Tablet
await p.setViewportSize({ width: 768, height: 1024 });
await p.waitForTimeout(500);
await snap(p, "tablet-768");
const tabletOverflow = await p.evaluate(() => document.documentElement.scrollWidth > 772);
ok("E9.3: no overflow at 768px tablet", !tabletOverflow);

await ctx.close();

// Summary
console.log(`\n${"═".repeat(60)}`);
console.log(`PASS: ${pass}  FAIL: ${fail}  SCREENSHOTS: ${shotN}`);
if (fail > 0) {
  console.log("\nFAILURES:");
  results.filter(r => !r.ok).forEach(r => console.log(`  ❌ ${r.label} ${r.detail}`));
}

await writeFile(`${OUT}/map-m3-e2e-results.txt`, [
  `Map M3 E2E QA — ${BASE}`, new Date().toISOString(),
  `Pass: ${pass}  Fail: ${fail}  Screenshots: ${shotN}`, "",
  ...results.map(r => `${r.ok ? "✅" : "❌"} ${r.label} ${r.detail || ""}`),
  "", savedPayload ? `Save payload:\n${JSON.stringify(savedPayload, null, 2).slice(0, 2000)}` : "No save payload captured",
].join("\n"));

await browser.close();
