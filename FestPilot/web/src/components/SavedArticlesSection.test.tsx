/**
 * SavedArticlesSection — unit tests.
 *
 * Tests the checklist progress parsing, article mapping, empty/populated state,
 * per-edition isolation, and navigation behavior.
 */
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SavedArticlesSection } from "./SavedArticlesSection";

// ---------------------------------------------------------------------------
// Mock dependencies
// ---------------------------------------------------------------------------

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

let mockProgress: { savedArticleSlugs: string[] } = { savedArticleSlugs: [] };
let mockProgressByKey: Record<string, { savedArticleSlugs: string[] }> = {};
vi.mock("../data/companionStore", () => ({
  useEditionProgress: (key: string) => ({
    progress: mockProgressByKey[key] ?? mockProgress,
    setProgress: vi.fn(),
  }),
}));

type MockArticle = {
  slug: string;
  categoryId: string;
  title: { en: string; pt: string };
  summary: { en: string; pt: string };
  keywords: string;
  related: null;
  next: null;
  actionId: string;
  sourcePage: number;
  aliases: string[];
  blocks: [];
  callout: null;
  pageContent: null;
  sourceIds: string[];
  templateType?: string | null;
  templatePayload?: string | null;
};

let mockCatalog: { articles: MockArticle[]; edition: string } | null = null;
let mockCatalogLoading = false;
vi.mock("../data/useGuide", () => ({
  useGuide: (_slug: string) => ({
    catalog: mockCatalog,
    loading: mockCatalogLoading,
    error: null,
    isPreview: false,
    isOffline: false,
    search: () => [],
    articleBySlug: () => undefined,
  }),
}));

vi.mock("../i18n", () => ({
  useT: () => (key: string) => {
    const map: Record<string, string> = {
      "savedArticles.title": "My Trip",
      "savedArticles.empty": "Bookmark articles in the guide to build your trip plan.",
      "savedArticles.article": "article",
      "savedArticles.articles": "articles",
      "savedArticles.items": "items",
    };
    return map[key] ?? key;
  },
  useLocale: () => "en",
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeArticle(slug: string, overrides?: Partial<MockArticle>): MockArticle {
  return {
    slug,
    categoryId: "essentials",
    title: { en: `${slug}-EN`, pt: `${slug}-PT` },
    summary: { en: "Summary EN", pt: "Summary PT" },
    keywords: "",
    related: null,
    next: null,
    actionId: "default",
    sourcePage: 1,
    aliases: [],
    blocks: [],
    callout: null,
    pageContent: null,
    sourceIds: [],
    templateType: null,
    templatePayload: null,
    ...overrides,
  };
}

function makeChecklistPayload(storageKey: string, itemCounts: number[]): string {
  return JSON.stringify({
    storageKey,
    categories: itemCounts.map((n, i) => ({
      heading: { en: `Cat ${i}`, pt: `Cat ${i}` },
      icon: "checklist",
      items: Array.from({ length: n }, (_, j) => ({
        en: `Item ${j}`,
        pt: `Item ${j}`,
      })),
    })),
  });
}

function renderSection(editionSlug = "tomorrowland-brasil-2027") {
  return render(
    <MemoryRouter>
      <SavedArticlesSection editionSlug={editionSlug} />
    </MemoryRouter>,
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

beforeEach(() => {
  mockProgress = { savedArticleSlugs: [] };
  mockProgressByKey = {};
  mockCatalog = null;
  mockCatalogLoading = false;
  mockNavigate.mockClear();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("SavedArticlesSection", () => {
  describe("empty state", () => {
    it("renders empty state when no articles are saved", () => {
      mockCatalog = { articles: [makeArticle("cashless")], edition: "tomorrowland-brasil-2027" };
      mockProgress = { savedArticleSlugs: [] };

      const { container } = renderSection();
      const section = container.querySelector(".saved-articles-empty");
      expect(section).toBeTruthy();
      expect(section!.textContent).toContain("My Trip");
      expect(section!.textContent).toContain("Bookmark articles");
    });

    it("renders populated section (zero visible) when catalog is null but slugs saved", () => {
      mockCatalog = null;
      mockProgress = { savedArticleSlugs: ["cashless"] };

      const { container } = renderSection();
      // savedSlugs.length > 0, so we render the populated section
      // (catalog may still be loading). No .saved-articles-empty class.
      const emptySection = container.querySelector(".saved-articles-empty");
      expect(emptySection).toBeNull();
      const section = container.querySelector(".saved-articles-section");
      expect(section).toBeTruthy();
      // But no visible article items (catalog is null → none resolve)
      const items = container.querySelectorAll(".saved-article-item");
      expect(items.length).toBe(0);
    });
  });

  describe("loading state", () => {
    it("shows skeleton placeholders while catalog is loading", () => {
      mockCatalog = null;
      mockCatalogLoading = true;
      mockProgress = { savedArticleSlugs: ["a", "b", "c"] };

      const { container } = renderSection();
      const section = container.querySelector(".saved-articles-loading");
      expect(section).toBeTruthy();
      expect(section!.getAttribute("aria-busy")).toBe("true");
      // Shows skeleton divs (up to 3)
      const skeletons = section!.querySelectorAll("div[style*='height: 44px']") as NodeListOf<HTMLElement>;
      expect(skeletons.length).toBeGreaterThanOrEqual(1);
      expect(skeletons.length).toBeLessThanOrEqual(3);
    });

    it("does not show loading state when catalog is ready", () => {
      mockCatalog = { articles: [makeArticle("a")], edition: "tomorrowland-brasil-2027" };
      mockCatalogLoading = false;
      mockProgress = { savedArticleSlugs: ["a"] };

      const { container } = renderSection();
      const loading = container.querySelector(".saved-articles-loading");
      expect(loading).toBeNull();
    });
  });

  describe("populated state", () => {
    it("shows saved articles with correct titles (EN)", () => {
      mockCatalog = {
        articles: [makeArticle("cashless"), makeArticle("camping"), makeArticle("shuttle")],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["cashless", "camping"] };

      const { container } = renderSection();
      const items = container.querySelectorAll(".saved-article-item");
      expect(items.length).toBe(2);
      expect(items[0].textContent).toContain("cashless-EN");
      expect(items[1].textContent).toContain("camping-EN");
    });

    it("shows article count badge", () => {
      mockCatalog = {
        articles: [makeArticle("a"), makeArticle("b"), makeArticle("c")],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["a", "b", "c"] };

      const { container } = renderSection();
      expect(container.textContent).toContain("3 articles");
    });

    it("shows singular 'article' for 1 saved", () => {
      mockCatalog = {
        articles: [makeArticle("a")],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["a"] };

      const { container } = renderSection();
      expect(container.textContent).toContain("1 article");
      expect(container.textContent).not.toContain("1 articles");
    });

    it("skips saved slugs not in catalog (stale bookmark)", () => {
      mockCatalog = {
        articles: [makeArticle("cashless")],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["cashless", "nonexistent-slug"] };

      const { container } = renderSection();
      const items = container.querySelectorAll(".saved-article-item");
      expect(items.length).toBe(1);
    });
  });

  describe("checklist progress", () => {
    it("shows per-article checklist progress (N/M)", () => {
      const payload = makeChecklistPayload("test-key", [3, 2]); // 5 total items
      localStorage.setItem("festpilot-checklist-test-key", JSON.stringify(["0-0", "0-1", "1-0"])); // 3 done

      mockCatalog = {
        articles: [makeArticle("checklist-art", {
          templateType: "checklist",
          templatePayload: payload,
        })],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["checklist-art"] };

      const { container } = renderSection();
      const item = container.querySelector(".saved-article-item");
      expect(item!.textContent).toContain("3/5");
    });

    it("shows overall progress bar across all checklists", () => {
      const payload1 = makeChecklistPayload("key-a", [4]); // 4 items
      const payload2 = makeChecklistPayload("key-b", [3]); // 3 items
      localStorage.setItem("festpilot-checklist-key-a", JSON.stringify(["0-0", "0-1"])); // 2 done
      localStorage.setItem("festpilot-checklist-key-b", JSON.stringify(["0-0"])); // 1 done

      mockCatalog = {
        articles: [
          makeArticle("art-a", { templateType: "checklist", templatePayload: payload1 }),
          makeArticle("art-b", { templateType: "checklist", templatePayload: payload2 }),
        ],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["art-a", "art-b"] };

      const { container } = renderSection();
      // Total: 3 done / 7 total = 43%
      expect(container.textContent).toContain("3/7");
      expect(container.textContent).toContain("43%");

      const bar = container.querySelector("[role='progressbar']") as HTMLElement;
      expect(bar).toBeTruthy();
      expect(bar.getAttribute("aria-valuenow")).toBe("3");
      expect(bar.getAttribute("aria-valuemax")).toBe("7");
    });

    it("shows ✓ when all checklist items are done", () => {
      const payload = makeChecklistPayload("done-key", [2]); // 2 items
      localStorage.setItem("festpilot-checklist-done-key", JSON.stringify(["0-0", "0-1"])); // all done

      mockCatalog = {
        articles: [makeArticle("done-art", {
          templateType: "checklist",
          templatePayload: payload,
        })],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["done-art"] };

      const { container } = renderSection();
      expect(container.textContent).toContain("2/2");
      expect(container.textContent).toContain("✓");
      expect(container.textContent).toContain("100%");
    });

    it("caps done count at total (extra localStorage entries)", () => {
      const payload = makeChecklistPayload("cap-key", [2]); // 2 items
      // 5 checked entries — more than items exist (defensive)
      localStorage.setItem("festpilot-checklist-cap-key", JSON.stringify(["0-0", "0-1", "0-2", "0-3", "0-4"]));

      mockCatalog = {
        articles: [makeArticle("cap-art", {
          templateType: "checklist",
          templatePayload: payload,
        })],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["cap-art"] };

      const { container } = renderSection();
      // Should show 2/2 not 5/2
      expect(container.textContent).toContain("2/2");
      expect(container.textContent).toContain("100%");
    });

    it("shows 0 progress when no localStorage checklist data", () => {
      const payload = makeChecklistPayload("empty-key", [4]);
      // No localStorage entry for "festpilot-checklist-empty-key"

      mockCatalog = {
        articles: [makeArticle("empty-art", {
          templateType: "checklist",
          templatePayload: payload,
        })],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["empty-art"] };

      const { container } = renderSection();
      expect(container.textContent).toContain("0/4");
      expect(container.textContent).toContain("0%");
    });

    it("no progress bar for articles without checklists", () => {
      mockCatalog = {
        articles: [makeArticle("plain-art")],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["plain-art"] };

      const { container } = renderSection();
      const bar = container.querySelector("[role='progressbar']");
      expect(bar).toBeNull();
    });

    it("handles malformed templatePayload gracefully", () => {
      mockCatalog = {
        articles: [makeArticle("bad-art", {
          templateType: "checklist",
          templatePayload: "INVALID JSON{{{",
        })],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["bad-art"] };

      const { container } = renderSection();
      // Should render the article without crashing
      const items = container.querySelectorAll(".saved-article-item");
      expect(items.length).toBe(1);
      // No progress bar (malformed → no checklist data)
      const bar = container.querySelector("[role='progressbar']");
      expect(bar).toBeNull();
    });
  });

  describe("navigation", () => {
    it("navigates to article detail on click", () => {
      mockCatalog = {
        articles: [makeArticle("cashless")],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["cashless"] };

      const { container } = renderSection();
      const item = container.querySelector(".saved-article-item") as HTMLElement;
      fireEvent.click(item);
      expect(mockNavigate).toHaveBeenCalledWith(
        "/f/tomorrowland-brasil-2027/guide/cashless",
      );
    });

    it("navigates to correct edition path", () => {
      mockCatalog = {
        articles: [makeArticle("camping")],
        edition: "other-edition-2028",
      };
      mockProgress = { savedArticleSlugs: ["camping"] };

      const { container } = renderSection("other-edition-2028");
      const item = container.querySelector(".saved-article-item") as HTMLElement;
      fireEvent.click(item);
      expect(mockNavigate).toHaveBeenCalledWith(
        "/f/other-edition-2028/guide/camping",
      );
    });
  });

  describe("accessibility", () => {
    it("has section with aria-label", () => {
      mockCatalog = {
        articles: [makeArticle("a")],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["a"] };

      const { container } = renderSection();
      const section = container.querySelector("section[aria-label='My Trip']");
      expect(section).toBeTruthy();
    });

    it("empty state has section with aria-label", () => {
      mockCatalog = { articles: [], edition: "tomorrowland-brasil-2027" };
      mockProgress = { savedArticleSlugs: [] };

      const { container } = renderSection();
      const section = container.querySelector("section[aria-label='My Trip']");
      expect(section).toBeTruthy();
    });

    it("article buttons have minimum 44px tap target height", () => {
      mockCatalog = {
        articles: [makeArticle("a")],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["a"] };

      const { container } = renderSection();
      const item = container.querySelector(".saved-article-item") as HTMLElement;
      expect(item.style.minHeight).toBe("44px");
    });
  });

  describe("cross-edition isolation", () => {
    it("uses guide:slug key — different editions see different saved articles", () => {
      mockProgressByKey["guide:edition-a"] = { savedArticleSlugs: ["art-1", "art-2"] };
      mockProgressByKey["guide:edition-b"] = { savedArticleSlugs: ["art-3"] };

      mockCatalog = {
        articles: [makeArticle("art-1"), makeArticle("art-2"), makeArticle("art-3")],
        edition: "edition-a",
      };

      // Edition A: should show 2 articles
      const { container: containerA } = renderSection("edition-a");
      const itemsA = containerA.querySelectorAll(".saved-article-item");
      expect(itemsA.length).toBe(2);

      cleanup();

      // Edition B: should show 1 article
      mockCatalog = {
        articles: [makeArticle("art-1"), makeArticle("art-2"), makeArticle("art-3")],
        edition: "edition-b",
      };
      const { container: containerB } = renderSection("edition-b");
      const itemsB = containerB.querySelectorAll(".saved-article-item");
      expect(itemsB.length).toBe(1);
      expect(itemsB[0].textContent).toContain("art-3-EN");
    });

    it("checklist localStorage is per-storageKey — no cross-edition leak", () => {
      const payloadA = makeChecklistPayload("edition-a-checklist", [3]);
      const payloadB = makeChecklistPayload("edition-b-checklist", [3]);
      localStorage.setItem("festpilot-checklist-edition-a-checklist", JSON.stringify(["0-0", "0-1"]));
      // No localStorage for edition-b-checklist

      mockProgressByKey["guide:edition-a"] = { savedArticleSlugs: ["art-a"] };
      mockProgressByKey["guide:edition-b"] = { savedArticleSlugs: ["art-b"] };

      // Edition A: 2/3 progress
      mockCatalog = {
        articles: [makeArticle("art-a", { templateType: "checklist", templatePayload: payloadA })],
        edition: "edition-a",
      };
      const { container: cA } = renderSection("edition-a");
      expect(cA.textContent).toContain("2/3");

      cleanup();

      // Edition B: 0/3 progress (different localStorage key)
      mockCatalog = {
        articles: [makeArticle("art-b", { templateType: "checklist", templatePayload: payloadB })],
        edition: "edition-b",
      };
      const { container: cB } = renderSection("edition-b");
      expect(cB.textContent).toContain("0/3");
    });
  });

  describe("mixed articles (with and without checklists)", () => {
    it("shows overall progress only from checklist articles", () => {
      const payload = makeChecklistPayload("mix-key", [4]);
      localStorage.setItem("festpilot-checklist-mix-key", JSON.stringify(["0-0", "0-1"]));

      mockCatalog = {
        articles: [
          makeArticle("plain"),
          makeArticle("with-checklist", { templateType: "checklist", templatePayload: payload }),
          makeArticle("also-plain"),
        ],
        edition: "tomorrowland-brasil-2027",
      };
      mockProgress = { savedArticleSlugs: ["plain", "with-checklist", "also-plain"] };

      const { container } = renderSection();
      // 3 article items total
      const items = container.querySelectorAll(".saved-article-item");
      expect(items.length).toBe(3);
      // Progress bar only counts the checklist article: 2/4 = 50%
      expect(container.textContent).toContain("2/4");
      expect(container.textContent).toContain("50%");
    });
  });
});
