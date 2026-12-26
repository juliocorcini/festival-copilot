#!/usr/bin/env node
/**
 * Seed guide data for E2E tests via admin API (portable, no docker exec needed).
 *
 * Seeds:
 * 1. tomorrowland-brasil-2027: 52 approved + 6 drafts = 58 total articles, 6 categories
 * 2. tomorrowland-brasil-2028 (synthetic): 5 approved articles for cross-edition safety
 *
 * ⛔ 6 DRAFT articles (budget, gru-shuttle, lineup, lockers, metro-night, tent-rental)
 *    are PUT into D1 but NEVER approved. They must NOT appear in the public API.
 *
 * Usage: node web/e2e/seed-guide-e2e.mjs [apiUrl] [adminToken]
 *   Defaults: http://127.0.0.1:8787  (token from FP_ADMIN_TOKEN env var)
 *
 * Safety: synthetic token only, no real credentials, no production mutations.
 */

const API_URL = process.argv[2] || process.env.VITE_API_URL || "http://127.0.0.1:8787";
const ADMIN_TOKEN = process.argv[3] || process.env.FP_ADMIN_TOKEN || "fpadm_test_local";

if (!ADMIN_TOKEN || ADMIN_TOKEN.length < 4) {
  console.error("ERROR: FP_ADMIN_TOKEN must be set (synthetic test token, never real credentials).");
  process.exit(1);
}

const EDITION_BR27 = "tomorrowland-brasil-2027";
const EDITION_BR28 = "tomorrowland-brasil-2028";

const CATEGORIES = [
  { id: "arrival-entry",   nameEn: "Arrival & Entry",        namePt: "Chegada e Entrada",    sort: 0 },
  { id: "transport",       nameEn: "Transport",              namePt: "Transporte",            sort: 1 },
  { id: "accommodation",   nameEn: "Accommodation",          namePt: "Hospedagem",            sort: 2 },
  { id: "music-friends",   nameEn: "Music & Friends",        namePt: "Música e Amigos",       sort: 3 },
  { id: "practical",       nameEn: "Practical Info",         namePt: "Informações Práticas",  sort: 4 },
  { id: "explore",         nameEn: "Explore Brazil",         namePt: "Explore o Brasil",      sort: 5 },
];

/** 52 approved articles distributed across 6 categories — matches production structure.
 *  6 draft articles defined separately in DRAFTS_BR27 (never approved). */
const ARTICLES_BR27 = [
  // arrival-entry (10 — unchanged)
  { slug: "last-entry",    cat: "arrival-entry",   title: "Last Entry Times" },
  { slug: "visa",          cat: "arrival-entry",   title: "Visa Requirements" },
  { slug: "passes",        cat: "arrival-entry",   title: "Pass Types" },
  { slug: "location",      cat: "arrival-entry",   title: "Festival Location" },
  { slug: "esim",          cat: "arrival-entry",   title: "eSIM & Connectivity" },
  { slug: "cards",         cat: "arrival-entry",   title: "Payment Cards" },
  { slug: "atm",           cat: "arrival-entry",   title: "ATMs & Cash" },
  { slug: "plugs",         cat: "arrival-entry",   title: "Power Plugs" },
  { slug: "weather",       cat: "arrival-entry",   title: "Weather Forecast" },
  { slug: "temperatures",  cat: "arrival-entry",   title: "Temperature Guide" },
  // transport (8 — metro-night and gru-shuttle moved to DRAFTS)
  { slug: "airport",       cat: "transport",       title: "Airport Guide" },
  { slug: "gru-paulista",  cat: "transport",       title: "GRU to Paulista" },
  { slug: "luz-transfer",  cat: "transport",       title: "Luz Station Transfer" },
  { slug: "cgh-rail",      cat: "transport",       title: "CGH Rail Connection" },
  { slug: "vcp",           cat: "transport",       title: "VCP Airport" },
  { slug: "metro-app",     cat: "transport",       title: "Metro App" },
  { slug: "luz-safety",    cat: "transport",       title: "Luz Station Safety" },
  { slug: "shuttle",       cat: "transport",       title: "Festival Shuttle" },
  // accommodation (7 — tent-rental moved to DRAFTS)
  { slug: "stay",          cat: "accommodation",   title: "Where to Stay" },
  { slug: "hotel-area",    cat: "accommodation",   title: "Hotel Areas" },
  { slug: "car",           cat: "accommodation",   title: "Car Rental" },
  { slug: "tent-package",  cat: "accommodation",   title: "Tent Packages" },
  { slug: "camp-arrival",  cat: "accommodation",   title: "Camp Arrival" },
  { slug: "pitch",         cat: "accommodation",   title: "Pitch Guidelines" },
  { slug: "camp-morning",  cat: "accommodation",   title: "Camp Morning Routine" },
  // music-friends (8 — lineup moved to DRAFTS, preparty added)
  { slug: "meetup",        cat: "music-friends",   title: "Meetup Guide" },
  { slug: "gathering",     cat: "music-friends",   title: "The Gathering" },
  { slug: "day-one",       cat: "music-friends",   title: "Day One Guide" },
  { slug: "day-two",       cat: "music-friends",   title: "Day Two Guide" },
  { slug: "rest",          cat: "music-friends",   title: "Rest & Recovery" },
  { slug: "social",        cat: "music-friends",   title: "Social Features" },
  { slug: "personalize",   cat: "music-friends",   title: "Personalize Your Plan" },
  { slug: "preparty",      cat: "music-friends",   title: "Pre-Party" },
  // practical (8 — lockers+budget moved to DRAFTS, offline+tabs added)
  { slug: "packing",       cat: "practical",       title: "Packing List" },
  { slug: "comfort",       cat: "practical",       title: "Comfort Tips" },
  { slug: "allowed",       cat: "practical",       title: "Allowed Items" },
  { slug: "pearls",        cat: "practical",       title: "Pearls (Cashless)" },
  { slug: "meals",         cat: "practical",       title: "Meals Guide" },
  { slug: "help",          cat: "practical",       title: "Help & Support" },
  { slug: "offline",       cat: "practical",       title: "Offline Mode" },
  { slug: "tabs",          cat: "practical",       title: "Tabs & Payments" },
  // explore (11 — floripa, northeast, rio added)
  { slug: "sao-paulo",     cat: "explore",         title: "São Paulo City Guide" },
  { slug: "food",          cat: "explore",         title: "Food Guide" },
  { slug: "dining",        cat: "explore",         title: "Dining Recommendations" },
  { slug: "phrases",       cat: "explore",         title: "Portuguese Phrases" },
  { slug: "clubs",         cat: "explore",         title: "Nightlife & Clubs" },
  { slug: "laroc",         cat: "explore",         title: "Laroc Club" },
  { slug: "shopping",      cat: "explore",         title: "Shopping Guide" },
  { slug: "beach",         cat: "explore",         title: "Beach Guide" },
  { slug: "floripa",       cat: "explore",         title: "Florianópolis" },
  { slug: "northeast",     cat: "explore",         title: "Northeast Brazil" },
  { slug: "rio",           cat: "explore",         title: "Rio de Janeiro" },
];

/** 6 draft articles — seeded but NEVER approved. Must NOT appear in public API.
 * These are real production slugs with incomplete content. */
const DRAFTS_BR27 = [
  { slug: "budget",      cat: "practical",      title: "Budget Planner" },
  { slug: "gru-shuttle", cat: "transport",       title: "GRU Shuttle" },
  { slug: "lineup",      cat: "music-friends",   title: "Lineup Overview" },
  { slug: "lockers",     cat: "practical",       title: "Lockers" },
  { slug: "metro-night", cat: "transport",       title: "Metro Night Service" },
  { slug: "tent-rental", cat: "accommodation",   title: "Tent Rental" },
];

const DRAFT_SLUGS = new Set(DRAFTS_BR27.map((a) => a.slug));

/** 5 synthetic articles for BR2028 cross-edition safety testing. */
const ARTICLES_BR28 = [
  { slug: "visa",          cat: "arrival-entry",   title: "Visa Requirements 2028" },
  { slug: "packing",       cat: "practical",       title: "Packing List 2028" },
  { slug: "weather",       cat: "arrival-entry",   title: "Weather 2028" },
  { slug: "lineup",        cat: "music-friends",   title: "Lineup 2028" },
  { slug: "budget",        cat: "practical",       title: "Budget 2028" },
];

async function adminFetch(path, body) {
  const res = await fetch(`${API_URL}${path}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "x-admin-token": ADMIN_TOKEN,
    },
    body: JSON.stringify(body),
  });
  return res;
}

/**
 * Seed approved articles: creates + approves each article.
 * Idempotent: skips if approved count already matches.
 */
async function seedEdition(editionSlug, articles, label) {
  console.log(`\n=== Seeding ${label} (${editionSlug}) ===`);

  const catalogRes = await fetch(`${API_URL}/api/guides/${editionSlug}`);
  if (catalogRes.ok) {
    const catalog = await catalogRes.json();
    const approvedCount = (catalog.articles ?? []).length;
    if (approvedCount >= articles.length) {
      console.log(`  Already seeded: ${approvedCount} approved (expected ${articles.length}). Skipping.`);
      return { seeded: false, count: approvedCount };
    }
  }

  let successCount = 0;
  let errorCount = 0;

  for (const art of articles) {
    const res = await adminFetch(`/admin/guides/${editionSlug}/articles/${art.slug}`, {
      expectedRevision: 1,
      titleEn: art.title,
      titlePt: art.title.replace(/Guide/g, "Guia").replace(/List/g, "Lista"),
      summaryEn: `Guide for ${art.title.toLowerCase()}.`,
      summaryPt: `Guia para ${art.title.toLowerCase()}.`,
      categoryId: art.cat,
      keywords: art.slug.replace(/-/g, ","),
      summaryKind: "practical",
    });

    if (res.ok || res.status === 409) {
      successCount++;
      const approveRes = await fetch(`${API_URL}/admin/guides/${editionSlug}/articles/${art.slug}/approve`, {
        method: "POST",
        headers: { "x-admin-token": ADMIN_TOKEN },
      });
      if (!approveRes.ok && approveRes.status !== 409) {
        console.warn(`  WARN: approve ${art.slug} → ${approveRes.status}`);
      }
    } else {
      const body = await res.text().catch(() => "");
      console.warn(`  ERROR: PUT ${art.slug} → ${res.status} ${body}`);
      errorCount++;
    }
  }

  console.log(`  Result: ${successCount} succeeded, ${errorCount} errors`);
  return { seeded: true, count: successCount };
}

/**
 * Seed draft articles: creates articles but does NOT approve them.
 * They remain in "draft" status in the database.
 * Always runs (drafts are invisible to the public catalog, so idempotency
 * can't be checked via the API). PUT is idempotent via 409.
 */
async function seedDrafts(editionSlug, drafts, label) {
  console.log(`\n=== Seeding ${label} (${editionSlug}) — DRAFTS (no approve) ===`);
  let successCount = 0;
  let errorCount = 0;

  for (const art of drafts) {
    const res = await adminFetch(`/admin/guides/${editionSlug}/articles/${art.slug}`, {
      expectedRevision: 1,
      titleEn: art.title,
      titlePt: art.title.replace(/Guide/g, "Guia").replace(/List/g, "Lista"),
      summaryEn: `Guide for ${art.title.toLowerCase()}.`,
      summaryPt: `Guia para ${art.title.toLowerCase()}.`,
      categoryId: art.cat,
      keywords: art.slug.replace(/-/g, ","),
      summaryKind: "practical",
    });
    // NOTE: NO approve call — article stays as "draft"
    if (res.ok || res.status === 409) {
      successCount++;
    } else {
      const body = await res.text().catch(() => "");
      console.warn(`  ERROR: PUT draft ${art.slug} → ${res.status} ${body}`);
      errorCount++;
    }
  }
  console.log(`  Drafts: ${successCount} created (not approved), ${errorCount} errors`);
  return { count: successCount, errorCount };
}

async function main() {
  console.log(`API: ${API_URL}`);
  console.log(`Token: ${"*".repeat(ADMIN_TOKEN.length)} (${ADMIN_TOKEN.length} chars)`);

  // Health check
  const health = await fetch(`${API_URL}/api/health`).catch(() => null);
  if (!health?.ok) {
    console.error("ERROR: Local API not reachable. Start wrangler dev first.");
    process.exit(1);
  }
  console.log("API healthy ✓");

  // Seed BR2027 — 52 approved articles
  const br27 = await seedEdition(EDITION_BR27, ARTICLES_BR27, "Brasil 2027 (52 approved)");

  // Seed BR2027 — 6 drafts (NOT approved)
  const br27drafts = await seedDrafts(EDITION_BR27, DRAFTS_BR27, "Brasil 2027 DRAFTS (6)");

  // Seed BR2028 synthetic (5 articles, ALL approved)
  const br28 = await seedEdition(EDITION_BR28, ARTICLES_BR28, "Brasil 2028 synthetic (5 approved)");

  // Verify
  console.log("\n=== Verification ===");
  for (const slug of [EDITION_BR27, EDITION_BR28]) {
    const res = await fetch(`${API_URL}/api/guides/${slug}`);
    if (res.ok) {
      const data = await res.json();
      console.log(`  ${slug}: ${(data.articles ?? []).length} approved articles, rev ${data.revision ?? "?"}`);
    } else {
      console.log(`  ${slug}: ${res.status} (not found or error)`);
    }
  }

  console.log("\n✓ Guide E2E seed complete.");
  console.log(`  BR2027 approved: ${br27.count} ${br27.seeded ? "(freshly seeded)" : "(already present)"}`);
  console.log(`  BR2027 drafts:   ${br27drafts.count} (never approved)`);
  console.log(`  BR2028 approved: ${br28.count} ${br28.seeded ? "(freshly seeded)" : "(already present)"}`);
  console.log(`  Draft slugs: ${[...DRAFT_SLUGS].join(", ")}`);
  console.log(`  Expected public: 52 BR27 + 5 BR28 = 57 approved`);
  console.log(`  Expected total in DB: 58 BR27 (52+6) + 5 BR28 = 63`);
}

main().catch((e) => {
  console.error("FATAL:", e.message);
  process.exit(1);
});
