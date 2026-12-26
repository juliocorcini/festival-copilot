import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "fs";

const OUT = "/tmp/festpilot-qa-a/perf-screenshots";
mkdirSync(OUT, { recursive: true });

const BASE = "https://festpilot.pages.dev";
const API = "https://festpilot.trippilot.workers.dev";
const EDITION = "tomorrowland-brasil-2027";
const RUNS = 3;
const ARTICLE_SLUG = "atm";

const allResults = [];

// ─── Helpers ───

function makeNetworkTracker(page) {
  const log = [];
  page.on("request", (req) => {
    log.push({
      url: req.url(),
      short: req.url().replace(/https:\/\/[^/]+/, ""),
      method: req.method(),
      type: req.resourceType(),
      startMs: Date.now(),
    });
  });
  page.on("response", (res) => {
    const entry = log.find((n) => n.url === res.url() && !n.status);
    if (entry) {
      entry.status = res.status();
      entry.endMs = Date.now();
      entry.durationMs = entry.endMs - entry.startMs;
      entry.size = res.headers()["content-length"]
        ? parseInt(res.headers()["content-length"])
        : 0;
    }
  });
  return log;
}

async function getPerf(page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const paint = performance.getEntriesByType("paint");
    const fcp = paint.find((p) => p.name === "first-contentful-paint");
    const resources = performance.getEntriesByType("resource");
    const apiReqs = resources.filter(
      (r) => r.name.includes("workers.dev") || r.name.includes("/api/")
    );
    const jsReqs = resources.filter(
      (r) => r.name.endsWith(".js") || r.name.endsWith(".mjs")
    );

    return {
      domContentLoaded: Math.round(nav?.domContentLoadedEventEnd ?? 0),
      loadComplete: Math.round(nav?.loadEventEnd ?? 0),
      fcpMs: Math.round(fcp?.startTime ?? 0),
      ttfb: Math.round(
        nav?.responseStart ? nav.responseStart - nav.requestStart : 0
      ),
      totalResources: resources.length,
      apiCount: apiReqs.length,
      apiDetails: apiReqs.map((r) => ({
        url: r.name.replace(/https:\/\/[^/]+/, "").split("?")[0],
        durationMs: Math.round(r.duration),
        transferKB: Math.round((r.transferSize || 0) / 1024),
      })),
      jsCount: jsReqs.length,
      jsTotalKB: Math.round(
        jsReqs.reduce((s, r) => s + (r.transferSize || 0), 0) / 1024
      ),
      jsLongestMs: Math.round(
        Math.max(...jsReqs.map((r) => r.duration), 0)
      ),
    };
  });
}

function categorize(netLog) {
  const api = netLog.filter(
    (n) => n.url.includes("workers.dev") || n.url.includes("/api/")
  );
  const js = netLog.filter((n) => n.type === "script");
  const css = netLog.filter((n) => n.type === "stylesheet");
  const font = netLog.filter((n) => n.type === "font");
  const img = netLog.filter((n) => n.type === "image");
  const doc = netLog.filter((n) => n.type === "document");
  return {
    total: netLog.length,
    api: api.length,
    js: js.length,
    css: css.length,
    font: font.length,
    img: img.length,
    doc: doc.length,
    apiSlowest: api
      .filter((n) => n.durationMs)
      .sort((a, b) => (b.durationMs || 0) - (a.durationMs || 0))
      .slice(0, 3)
      .map((n) => ({
        url: n.short.split("?")[0],
        ms: n.durationMs,
        status: n.status,
      })),
  };
}

// ─── Flows ───

async function flowGuideListCold(browser, run) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  const net = makeNetworkTracker(page);

  const t0 = Date.now();
  await page.goto(`${BASE}/f/${EDITION}/guide`, {
    waitUntil: "networkidle",
    timeout: 30000,
  });
  const tEnd = Date.now();
  const perf = await getPerf(page);
  const cats = categorize(net);

  if (run === 1) {
    await page.screenshot({
      path: `${OUT}/flow1_guide_cold.png`,
      fullPage: false,
    });
  }

  await ctx.close();
  return {
    run,
    flow: "Cold → Guide List",
    wallMs: tEnd - t0,
    ...perf,
    network: cats,
  };
}

async function flowGuideToArticle(browser, run) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();

  // Load guide list first
  await page.goto(`${BASE}/f/${EDITION}/guide`, {
    waitUntil: "networkidle",
    timeout: 30000,
  });

  // Clear performance to measure only the navigation
  await page.evaluate(() => performance.clearResourceTimings());

  const net = makeNetworkTracker(page);
  const t0 = Date.now();

  // Click the first article link
  const firstArticle = page.locator(`a[href*="/guide/"]`).first();
  await firstArticle.click();
  await page.waitForLoadState("networkidle", { timeout: 20000 });
  const tEnd = Date.now();

  const perf = await getPerf(page);
  const cats = categorize(net);
  const url = page.url();

  if (run === 1) {
    await page.screenshot({
      path: `${OUT}/flow2_article_from_list.png`,
      fullPage: false,
    });
  }

  await ctx.close();
  return {
    run,
    flow: "Guide List → Article",
    wallMs: tEnd - t0,
    navigatedTo: url.split("/guide/")[1] || url,
    ...perf,
    network: cats,
  };
}

async function flowDeepLink(browser, run) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  const net = makeNetworkTracker(page);

  const t0 = Date.now();
  await page.goto(`${BASE}/f/${EDITION}/guide/${ARTICLE_SLUG}`, {
    waitUntil: "networkidle",
    timeout: 30000,
  });
  const tEnd = Date.now();
  const perf = await getPerf(page);
  const cats = categorize(net);

  if (run === 1) {
    await page.screenshot({
      path: `${OUT}/flow3_deeplink.png`,
      fullPage: false,
    });
  }

  await ctx.close();
  return {
    run,
    flow: `Deep Link → Article (${ARTICLE_SLUG})`,
    wallMs: tEnd - t0,
    ...perf,
    network: cats,
  };
}

async function flowBackNavigation(browser, run) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();

  // Setup: load article
  await page.goto(`${BASE}/f/${EDITION}/guide/${ARTICLE_SLUG}`, {
    waitUntil: "networkidle",
    timeout: 30000,
  });

  await page.evaluate(() => performance.clearResourceTimings());
  const net = makeNetworkTracker(page);

  const t0 = Date.now();
  // Click back button
  const backBtn = page.locator("button.ava").first();
  await backBtn.click();
  await page.waitForLoadState("networkidle", { timeout: 20000 });
  const tEnd = Date.now();

  const perf = await getPerf(page);
  const cats = categorize(net);
  const url = page.url();

  if (run === 1) {
    await page.screenshot({
      path: `${OUT}/flow4_back.png`,
      fullPage: false,
    });
  }

  await ctx.close();
  return {
    run,
    flow: "Article → Back",
    wallMs: tEnd - t0,
    navigatedTo: url,
    ...perf,
    network: cats,
  };
}

async function flowOnboardingToGuide(browser, run) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  const net = makeNetworkTracker(page);

  const t0 = Date.now();

  // Load edition selector
  await page.goto(`${BASE}/f/${EDITION}`, {
    waitUntil: "networkidle",
    timeout: 30000,
  });
  const tSelectLoaded = Date.now();

  // Select Brasil
  await page.locator("button", { hasText: "Brasil 2027" }).click();
  await page.waitForTimeout(300);

  // Click Continue
  await page.locator("button", { hasText: "Continue" }).click();
  await page.waitForLoadState("networkidle", { timeout: 20000 });
  await page.waitForTimeout(500);
  const tOnboarded = Date.now();

  // Click "Explore the guide"
  const guideBtn = page.locator("button", { hasText: /guide/i });
  if ((await guideBtn.count()) > 0) {
    await guideBtn.click();
    await page.waitForLoadState("networkidle", { timeout: 20000 });
  }
  const tEnd = Date.now();

  const url = page.url();
  const perf = await getPerf(page);
  const cats = categorize(net);

  if (run === 1) {
    await page.screenshot({
      path: `${OUT}/flow5_onboarding_to_guide.png`,
      fullPage: false,
    });
  }

  await ctx.close();
  return {
    run,
    flow: "Full Onboarding → Guide",
    wallMs: tEnd - t0,
    selectorMs: tSelectLoaded - t0,
    onboardingMs: tOnboarded - tSelectLoaded,
    guideNavMs: tEnd - tOnboarded,
    navigatedTo: url,
    ...perf,
    network: cats,
  };
}

// ─── Run ───

const browser = await chromium.launch({ headless: true });

for (let run = 1; run <= RUNS; run++) {
  console.log(`\n=== RUN ${run}/${RUNS} ===`);

  console.log("  Flow 1: Cold → Guide List");
  allResults.push(await flowGuideListCold(browser, run));

  console.log("  Flow 2: Guide List → Article");
  allResults.push(await flowGuideToArticle(browser, run));

  console.log("  Flow 3: Deep Link");
  allResults.push(await flowDeepLink(browser, run));

  console.log("  Flow 4: Back Navigation");
  allResults.push(await flowBackNavigation(browser, run));

  console.log("  Flow 5: Onboarding → Guide");
  allResults.push(await flowOnboardingToGuide(browser, run));
}

await browser.close();

// ─── Report ───

function avg(arr) {
  if (!arr.length) return 0;
  return Math.round(arr.reduce((s, v) => s + v, 0) / arr.length);
}

const report = [];
report.push("# Perceived Performance QA — Pre-deploy Baseline");
report.push("");
report.push(`**Date:** ${new Date().toISOString().slice(0, 10)}`);
report.push(`**Target:** ${BASE}/f/${EDITION}`);
report.push(`**API:** ${API}`);
report.push(`**Viewport:** 390×844 @2x (iPhone 14 equivalent)`);
report.push(`**Runs:** ${RUNS} per flow, fresh browser context each (no cache/cookies)`);
report.push(`**Network:** WSL local → Cloudflare edge (real internet latency)`);
report.push(`**Deep link slug:** \`${ARTICLE_SLUG}\``);
report.push("");
report.push("---");
report.push("");

const flowNames = [...new Set(allResults.map((r) => r.flow))];

for (const name of flowNames) {
  const runs = allResults.filter((r) => r.flow === name);
  report.push(`## ${name}`);
  report.push("");

  const walls = runs.map((r) => r.wallMs);
  const fcps = runs.map((r) => r.fcpMs).filter((v) => v > 0);
  const ttfbs = runs.map((r) => r.ttfb).filter((v) => v > 0);
  const domLoads = runs.map((r) => r.domContentLoaded).filter((v) => v > 0);
  const loadCompletes = runs.map((r) => r.loadComplete).filter((v) => v > 0);

  report.push("| Metric | Avg | Min | Max |");
  report.push("|---|---|---|---|");
  report.push(
    `| **Wall time** | **${avg(walls)}ms** | ${Math.min(...walls)}ms | ${Math.max(...walls)}ms |`
  );
  if (ttfbs.length)
    report.push(
      `| TTFB | ${avg(ttfbs)}ms | ${Math.min(...ttfbs)}ms | ${Math.max(...ttfbs)}ms |`
    );
  if (fcps.length)
    report.push(
      `| FCP | ${avg(fcps)}ms | ${Math.min(...fcps)}ms | ${Math.max(...fcps)}ms |`
    );
  if (domLoads.length)
    report.push(
      `| DOMContentLoaded | ${avg(domLoads)}ms | ${Math.min(...domLoads)}ms | ${Math.max(...domLoads)}ms |`
    );
  if (loadCompletes.length)
    report.push(
      `| Load complete | ${avg(loadCompletes)}ms | ${Math.min(...loadCompletes)}ms | ${Math.max(...loadCompletes)}ms |`
    );

  report.push("");

  // Network breakdown
  const r1 = runs[0];
  report.push("**Request breakdown (run 1):**");
  report.push("");
  report.push(
    `| Type | Count | Note |`
  );
  report.push(`|---|---|---|`);
  report.push(`| Total | ${r1.network.total} | All requests |`);
  report.push(`| API | ${r1.network.api} | \`workers.dev\` calls |`);
  report.push(`| JS | ${r1.network.js} | Scripts |`);
  report.push(`| CSS | ${r1.network.css} | Stylesheets |`);
  report.push(`| Font | ${r1.network.font} | Web fonts |`);
  report.push(`| Image | ${r1.network.img} | Images/icons |`);
  report.push(`| Document | ${r1.network.doc} | HTML |`);
  report.push("");

  // JS payload
  report.push(
    `**JS bundle:** ${r1.jsCount} files, ${r1.jsTotalKB}KB transferred, longest parse ~${r1.jsLongestMs}ms`
  );
  report.push("");

  // API details
  if (r1.apiDetails?.length) {
    report.push("**API calls (run 1):**");
    report.push("");
    for (const api of r1.apiDetails) {
      report.push(`- \`${api.url}\` → ${api.durationMs}ms (${api.transferKB}KB)`);
    }
    report.push("");
  }

  // Slowest API
  if (r1.network.apiSlowest?.length) {
    report.push("**Slowest network (run 1):**");
    report.push("");
    for (const s of r1.network.apiSlowest) {
      report.push(`- \`${s.url}\` → ${s.ms}ms (${s.status})`);
    }
    report.push("");
  }

  // Onboarding-specific breakdown
  if (name.includes("Onboarding") && runs[0].selectorMs) {
    report.push("**Onboarding step breakdown (avg):**");
    report.push("");
    report.push(
      `- Edition selector load: ${avg(runs.map((r) => r.selectorMs))}ms`
    );
    report.push(
      `- Onboarding flow: ${avg(runs.map((r) => r.onboardingMs))}ms`
    );
    report.push(
      `- Guide navigation: ${avg(runs.map((r) => r.guideNavMs))}ms`
    );
    report.push("");
  }

  report.push("---");
  report.push("");
}

// ─── Analysis ───

report.push("## Analysis: API vs JS Rendering Time");
report.push("");

for (const name of flowNames) {
  const runs = allResults.filter((r) => r.flow === name);
  const avgWall = avg(runs.map((r) => r.wallMs));
  const r1 = runs[0];
  const apiTime =
    r1.apiDetails?.reduce((s, a) => s + a.durationMs, 0) || 0;
  const jsTime = r1.jsLongestMs || 0;
  const networkOther = avgWall - apiTime - jsTime;

  report.push(`### ${name}`);
  report.push("");
  report.push(`- **Total wall:** ${avgWall}ms`);
  report.push(
    `- **API time (sum):** ${apiTime}ms (${Math.round((apiTime / avgWall) * 100)}%)`
  );
  report.push(
    `- **JS longest parse:** ${jsTime}ms (${Math.round((jsTime / avgWall) * 100)}%)`
  );
  report.push(
    `- **Other (HTML+CSS+fonts+render):** ~${Math.max(0, networkOther)}ms (${Math.round((Math.max(0, networkOther) / avgWall) * 100)}%)`
  );
  report.push("");
}

// ─── Bottleneck Summary ───

report.push("## Bottleneck Summary");
report.push("");
report.push("| Bottleneck | Evidence | Impact |");
report.push("|---|---|---|");

// Determine bottlenecks from data
const guideCold = allResults.filter((r) => r.flow === "Cold → Guide List");
const deepLinks = allResults.filter((r) =>
  r.flow.includes("Deep Link")
);
const avgGuideCold = avg(guideCold.map((r) => r.wallMs));
const avgDeep = avg(deepLinks.map((r) => r.wallMs));
const avgGuideJs = guideCold[0]?.jsTotalKB || 0;
const avgGuideApi = guideCold[0]?.apiDetails?.length || 0;

report.push(
  `| Cold start JS parse | ${avgGuideJs}KB JS bundle, longest parse ${guideCold[0]?.jsLongestMs || 0}ms | ${avgGuideCold}ms wall |`
);
report.push(
  `| API latency | ${avgGuideApi} API calls on guide load | Sequential fetch |`
);
report.push(
  `| Deep link cold start | Full bundle + API for single article | ${avgDeep}ms wall |`
);
report.push("");

// ─── UX Recommendations ───

report.push("## UX Recommendations");
report.push("");
report.push(
  "These are informed by the numbers above. Only proposals that do NOT add new dependencies or admin data."
);
report.push("");

report.push("### 1. Skeleton / Loading State");
report.push("");
report.push(
  "If FCP → visible content gap is >200ms, adding a skeleton screen for the guide list reduces perceived wait. " +
    "The guide list could show 4 placeholder rows (gray rectangles matching article cards) while the API responds."
);
report.push("");
report.push(
  "**Effort:** Small — CSS-only shimmer on existing card structure. Zero new JS."
);
report.push("");

report.push("### 2. API Response Caching (browser)");
report.push("");
report.push(
  "The guide catalog (`/api/guides/{edition}`) rarely changes. If the API returns `Cache-Control: max-age=300` or " +
    "`stale-while-revalidate`, the browser caches the response for warm navigations. This turns Guide List → Article → Back " +
    "into near-instant SPA transitions (no refetch)."
);
report.push("");
report.push(
  "**Effort:** One-line header change on the Worker. Zero frontend change."
);
report.push("");

report.push("### 3. Prefetch Next-Likely Article");
report.push("");
report.push(
  "On the guide list, the top 3–5 visible article slugs could be `<link rel='prefetch'>` hints. " +
    "Since all articles come from the same API call (already cached), this only helps if article detail " +
    "has additional data. If not needed, skip this."
);
report.push("");
report.push("**Effort:** Minimal — only if article detail makes extra API calls.");
report.push("");

report.push("### 4. Font Loading Strategy");
report.push("");
report.push(
  "Google Fonts (Oswald, Albert Sans, Material Symbols) may add 200–400ms if not preconnected. " +
    "Adding `<link rel='preconnect' href='https://fonts.googleapis.com'>` and " +
    "`<link rel='preconnect' href='https://fonts.gstatic.com' crossorigin>` to `index.html` can shave ~100ms."
);
report.push("");
report.push("**Effort:** Two `<link>` tags in `index.html`.");
report.push("");

report.push("---");
report.push("");
report.push("## Reusable Script");
report.push("");
report.push("Re-run post-deploy to compare:");
report.push("```bash");
report.push("cd /home/julio/projetos/festival-copilot/FestPilot");
report.push("node perf-qa.mjs");
report.push("# Output: /tmp/festpilot-qa-a/PERCEIVED-PERF.md");
report.push("```");
report.push("");
report.push("---");
report.push("");
report.push("## Raw Data");
report.push("");
report.push("<details><summary>JSON (click to expand)</summary>");
report.push("");
report.push("```json");
report.push(JSON.stringify(allResults, null, 2));
report.push("```");
report.push("");
report.push("</details>");

writeFileSync(
  "/tmp/festpilot-qa-a/PERCEIVED-PERF.md",
  report.join("\n"),
  "utf-8"
);
console.log("\n✓ Report: /tmp/festpilot-qa-a/PERCEIVED-PERF.md");
console.log(`✓ Screenshots: ${OUT}/`);
