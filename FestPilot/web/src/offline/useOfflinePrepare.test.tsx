import "fake-indexeddb/auto";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOfflinePrepare, type PrepareOptions } from "./useOfflinePrepare";
import { clearAllOfflineData, getActiveManifest, openOfflineDB } from "./offlineStore";
import { STORE_GUIDE_ARTICLE, STORE_GUIDE_INDEX } from "./types";

const opts: PrepareOptions = {
  editionKey: "festival-a", festivalId: "festival-a", editionSlug: "festival-a",
  lang: "both", apiUrl: "https://example.invalid",
};
const catalog = (edition = "festival-a", revision = 42) => ({
  edition, revision, categories: [{ id: "arrival", name: { en: "Arrival", pt: "Chegada" }}],
  sources: { official: { url: "https://example.org" } },
  articles: [{
    slug: "arrival", categoryId: "arrival", title: { en: "Visit", pt: "Visita" },
    summary: { en: "Plan", pt: "Planeje" }, keywords: "", aliases: [],
    blocks: [{ text: { en: "Approved details", pt: "Detalhes aprovados" }}],
    pageContent: { en: ["EN detail"], pt: ["PT detalhe"] },
    sourceIds: ["official"], templateType: "checklist", templatePayload: "{}",
  }],
});
const response = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300, status, json: async () => body,
  headers: new Headers({ etag: '"test-guide"' }),
} as Response);

let guide: ReturnType<typeof response>;
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(async () => {
  await clearAllOfflineData();
  guide = response(catalog());
  fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/lineup")) return response({ acts: [], stages: [] });
    if (url.includes("/map")) return response({}, 404);
    if (url.endsWith("/api/guides/festival-a") || url.endsWith("/api/guides/festival-b")) return guide;
    throw new Error("Unexpected request: " + url);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

async function records(store: string): Promise<any[]> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

describe("Prepare Offline public guide snapshot", () => {
  it("uses one bilingual catalog request, not a detail request for each article", async () => {
    const { result } = renderHook(useOfflinePrepare);
    await act(async () => result.current[1].prepare(opts));
    expect(result.current[0].phase).toBe("done");
    expect(result.current[0].manifest?.guideRevision).toBe(42);
    expect(result.current[0].manifest?.contentFlags.guide).toBe(true);
    expect(fetchMock.mock.calls.filter(([url]) => url.includes("/api/guides/"))).toEqual([
      ["https://example.invalid/api/guides/festival-a", expect.objectContaining({ signal: expect.any(AbortSignal) })],
    ]);
    const indexes = await records(STORE_GUIDE_INDEX);
    expect(indexes.map((r) => r.lang).sort()).toEqual(["en", "pt"]);
    expect(indexes.every(r => r.index.articles[0].blocks[0].text.pt === "Detalhes aprovados")).toBe(true);
    const articles = await records(STORE_GUIDE_ARTICLE);
    expect(articles).toHaveLength(2);
    expect(articles.every(r => r.revision === 42 && r.article.article.pageContent.en[0] === "EN detail")).toBe(true);
  });

  it("preserves latest valid edition after a failed third preparation", async () => {
    const { result } = renderHook(useOfflinePrepare);
    await act(async () => result.current[1].prepare(opts));
    guide = response(catalog("festival-b", 43));
    await act(async () => result.current[1].prepare({ ...opts, editionKey: "festival-b", editionSlug: "festival-b" }));
    const last = await getActiveManifest();
    expect(last?.editionKey).toBe("festival-b");
    guide = response({}, 503);
    await act(async () => result.current[1].prepare(opts));
    expect(result.current[0].phase).toBe("error");
    expect(result.current[0].error).toBe("guide_download_failed");
    expect((await getActiveManifest())?.id).toBe(last?.id);
  });

  it("rejects a wrong-edition response before storing it", async () => {
    const { result } = renderHook(useOfflinePrepare);
    guide = response(catalog("festival-b"));
    await act(async () => result.current[1].prepare(opts));
    expect(result.current[0].phase).toBe("error");
    expect(result.current[0].error).toBe("guide_download_invalid");
    expect(await getActiveManifest()).toBeNull();
  });

  it("supports a festival without a published guide, with an honest warning", async () => {
    const { result } = renderHook(useOfflinePrepare);
    guide = response({}, 404);
    await act(async () => result.current[1].prepare(opts));
    expect(result.current[0].phase).toBe("done");
    expect(result.current[0].manifest?.contentFlags.guide).toBe(false);
    expect(result.current[0].guideSkipped).toBe(true);
  });
});
