/**
 * [FP07-RIDE] Transport conflict — plan walk warnings + last-show vs ride calculator (local runner).
 *
 * Exercises real UI (no mocked success paths):
 * - My Plan: seeded locked slots on different stages with an impossibly tight gap → banner + icons.
 * - Trip: Pearls section embeds LastShowConflictPanel with LEIA default times → conflict result.
 */
import { test, expect, API_URL } from "./fixtures.js";
import { FESTIVAL_ID, W1 } from "./test-ids.mjs";

test.use({ viewport: { width: 390, height: 844 } });

const API = API_URL;

let planDayKey = "FRIDAY";
let stageAId: string | null = null;
let stageBId: string | null = null;
let stageAName = "Stage A";
let stageBName = "Stage B";

test.beforeAll(async ({ request }) => {
  const res = await request.get(`${API}/api/festivals/${FESTIVAL_ID}/lineup`);
  const lineup = await res.json();
  const stages: { id: string; name: string }[] = lineup.stages ?? [];
  const nameById = new Map(stages.map((s) => [s.id, s.name]));

  if (stages.length >= 2) {
    stageAId = stages[0]!.id;
    stageBId = stages[1]!.id;
    stageAName = nameById.get(stageAId) ?? stageAName;
    stageBName = nameById.get(stageBId) ?? stageBName;
  } else if (stages.length === 1) {
    stageAId = stages[0]!.id;
    stageBId = stages[0]!.id;
    stageAName = stages[0]!.name;
    stageBName = stages[0]!.name;
  }

  const timed = (lineup.performances ?? []).find(
    (p: { day?: string; isPlaceholder?: boolean }) => p.day && !p.isPlaceholder,
  );
  if (timed?.day) planDayKey = timed.day;
});

/** Two consecutive sets on different stages with only a 2-minute gap — always exceeds walk + buffer. */
function tightWalkConflictSlots(): Record<string, unknown>[] {
  const hour = 60 * 60 * 1000;
  const min = 60 * 1000;
  const base = Date.parse("2026-07-17T18:00:00.000Z");
  const endA = base + hour;
  const startB = endA + 2 * min;
  return [
    {
      setId: "e2e-fp07-ride-slot-a",
      actKey: "e2e-fp07-ride-act-a",
      label: "FP07 Ride Act A",
      stageId: stageAId,
      stageName: stageAName,
      startMs: base,
      endMs: endA,
      cutMs: null,
    },
    {
      setId: "e2e-fp07-ride-slot-b",
      actKey: "e2e-fp07-ride-act-b",
      label: "FP07 Ride Act B",
      stageId: stageBId,
      stageName: stageBName,
      startMs: startB,
      endMs: startB + hour,
      cutMs: null,
    },
  ];
}

function baseOnboardingStore(dayKey: string, plans: Record<string, unknown>): Record<string, string> {
  return {
    "fp.store.v1": JSON.stringify({
      v: 1,
      onboarding: {
        festivalId: FESTIVAL_ID,
        weekendIds: [W1],
        dayKeys: [dayKey],
        completed: true,
      },
      favorites: {},
      plans,
    }),
    "fp.companion.v1": JSON.stringify({
      schema: 1,
      activeEditionKey: FESTIVAL_ID,
      byEdition: {
        [FESTIVAL_ID]: {
          intentSeen: true,
          music: "completed",
          travel: "inProgress",
          savedArticleSlugs: [],
        },
      },
    }),
  };
}

async function seedPlanTransportConflicts(page: import("@playwright/test").Page, dayKey: string): Promise<void> {
  const planKey = `${FESTIVAL_ID}:${dayKey}`;
  const slots = tightWalkConflictSlots();
  const state = baseOnboardingStore(dayKey, {
    [planKey]: { slots, lockedAt: Date.now() },
  });

  await page.addInitScript((seed) => {
    if (sessionStorage.getItem("__e2e_fp07_ride_plan")) return;
    sessionStorage.setItem("__e2e_fp07_ride_plan", "1");
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
  }, state);
}

async function seedTripRidePanel(page: import("@playwright/test").Page): Promise<void> {
  const state = baseOnboardingStore(planDayKey, {});

  await page.addInitScript((seed) => {
    if (sessionStorage.getItem("__e2e_fp07_ride_trip")) return;
    sessionStorage.setItem("__e2e_fp07_ride_trip", "1");
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
  }, state);
}

test.describe("[FP07-RIDE] Transport conflict / ride (local runner)", () => {
  test("[FP07-RIDE] My Plan shows transport conflict banner for tight stage walks", async ({ page }) => {
    test.skip(!stageAId || !stageBId || stageAId === stageBId, "Need two distinct stages in lineup seed");

    await seedPlanTransportConflicts(page, planDayKey);
    await page.goto(`/plan?day=${encodeURIComponent(planDayKey)}`);

    await expect(page.locator(".plan-tl")).toBeVisible({ timeout: 25_000 });
    const banner = page.getByTestId("plan-transport-conflicts");
    await expect(banner).toBeVisible({ timeout: 10_000 });
    await expect(banner).toContainText(/tight walk|conflito de deslocamento/i);
    await expect(banner).toContainText(/1/);
  });

  test("[FP07-RIDE] Trip pearls section renders last-show vs ride conflict panel", async ({ page }) => {
    await seedTripRidePanel(page);
    await page.goto("/trip");

    await expect(page.getByTestId("trip-section")).toBeVisible({ timeout: 25_000 });
    await expect(page.getByTestId("pearls-calculator")).toBeVisible();
    const ride = page.getByTestId("transport-conflict-ride");
    await expect(ride).toBeVisible();
    await expect(ride.getByRole("heading", { name: /last show vs ride|último show vs condução/i })).toBeVisible();

    const result = page.getByTestId("conflict-result");
    await expect(result).toBeVisible();
    await expect(result).toContainText(/20min|perderia|lose/i);
    await expect(result).toContainText(/leave by|saia até/i);
  });

  test("[FP07-RIDE] Ride calculator clears conflict when boarding deadline is late enough", async ({ page }) => {
    await seedTripRidePanel(page);
    await page.goto("/trip");
    await expect(page.getByTestId("transport-conflict-ride")).toBeVisible({ timeout: 25_000 });

    await page.getByTestId("conflict-deadline").fill("01:30");
    const result = page.getByTestId("conflict-result");
    await expect(result).toContainText(/no conflict|sem conflito/i);
  });
});