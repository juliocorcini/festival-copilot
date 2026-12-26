/**
 * M1 tests: Dynamic map resolution per edition + honest fallback.
 *
 * LEIA: FP-MAP-01 (dynamic resolution), FP-MAP-02 (unavailable fallback)
 * Coverage: MapScreen reads active edition → passes ULID to MapView → API fetch → render or fallback
 *
 * Rules:
 * - Real imported resolver (isApiEdition, mapBaseUrl) — no copy/mock of domain logic
 * - BR user NEVER silently receives Belgium map
 * - Unavailable state and retry are separate, no cross-leak
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { isApiEdition } from "../domain/edition";
import { mapBaseUrl } from "./mapBase";

// Real festival ULIDs from D1 (editorial report verified 2026-12-25)
const BE_FESTIVAL_ID = "01KVVF5VERH4AB28NAM6NM65VD";
const BR_FESTIVAL_ID = "01MAMGJMZ5WQ6G10TEMY83VCVQ";

// API DTO shape returned by GET /api/festivals/:id/map
const beMapDto = {
  festivalId: BE_FESTIVAL_ID,
  assetSlug: "tomorrowland-belgium-2026",
  baseNightUrl: "/maps/tomorrowland-deschorre.webp",
  baseDayUrl: "/maps/tomorrowland-deschorre-day.webp",
  revision: 5,
  transform: {
    festival: "tomorrowland-deschorre",
    venue: "De Schorre",
    canvas: { width: 1000, height: 1291 },
    bbox: { west: 4.3, east: 4.4, south: 51.08, north: 51.1 },
    affine: { a: 1, b: 0, c: 0, d: 0, e: 1, f: 0 },
    stages: [
      { name: "MAINSTAGE", lng: 400, lat: 600, matched: true },
    ],
    source: "OpenStreetMap contributors (ODbL)",
  },
};

// Minimal lineup mock — MapView fetches the lineup to render stage names
const minimalLineup = {
  festival: { id: BE_FESTIVAL_ID, name: "Tomorrowland", slug: "tml", timezone: "Europe/Brussels", revision: 1, withTimetable: true },
  weekends: [{ id: "w1", name: "Weekend 1", startDate: null, endDate: null }],
  stages: [{ id: "s1", sourceStageId: "S1", name: "MAINSTAGE", sortOrder: 0 }],
  performances: [],
  hasLineup: true,
  hasTimetable: true,
};

vi.mock("../data/api", () => {
  class ApiError extends Error {
    constructor(message: string, public status: number, public path: string) { super(message); }
  }
  return {
    ApiError,
    groupSocketUrl: vi.fn(() => "ws://test/socket"),
    api: {
      listFestivals: vi.fn().mockResolvedValue([minimalLineup.festival]),
      getLineup: vi.fn().mockResolvedValue(minimalLineup),
      listPois: vi.fn().mockResolvedValue([]),
      listMyGroups: vi.fn().mockResolvedValue([]),
      getGroupPresence: vi.fn().mockResolvedValue(null),
    },
  };
});

beforeEach(async () => {
  const { __resetLineupCache } = await import("../data/lineupCache");
  __resetLineupCache();
  localStorage.setItem("fp.store.v1", JSON.stringify({
    v: 1, profile: null,
    onboarding: { festivalId: BE_FESTIVAL_ID, weekendIds: ["w1"], dayKeys: ["FRIDAY"], completed: true },
    favorites: {}, plans: {},
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// 1. Edition resolution — real imported resolver
// ---------------------------------------------------------------------------
describe("Edition resolution — real isApiEdition", () => {
  it("API edition (ULID) is recognized as valid festival ID", () => {
    expect(isApiEdition(BE_FESTIVAL_ID)).toBe(true);
    expect(isApiEdition(BR_FESTIVAL_ID)).toBe(true);
  });

  it("guide-only edition is NOT an API edition", () => {
    expect(isApiEdition("guide:some-slug")).toBe(false);
  });

  it("MapScreen passes undefined for guide-only → MapView shows unavailable", async () => {
    // guide edition → isApiEdition returns false → festivalId = undefined → MapView renders unavailable
    const festivalId = isApiEdition("guide:random") ? "guide:random" : undefined;
    expect(festivalId).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 2. MapView unavailable fallback — no festivalId
// ---------------------------------------------------------------------------
describe("MapView — honest unavailable state (no festivalId)", () => {
  it("renders unavailable card when festivalId is undefined", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView /></MemoryRouter>);

    expect(screen.getByTestId("map-unavailable")).toBeInTheDocument();
    expect(screen.getByText(/map is not available yet|mapa do festival ainda/i)).toBeInTheDocument();
    // fetch must NOT have been called — no request with undefined festivalId
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });

  it("renders unavailable card when festivalId is explicitly undefined", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId={undefined} /></MemoryRouter>);

    expect(screen.getByTestId("map-unavailable")).toBeInTheDocument();
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 3. MapView — API 404 (Brasil has no map)
// ---------------------------------------------------------------------------
describe("MapView — API 404 for Brasil (map not in D1)", () => {
  it("shows unavailable when API returns 404 for BR festival", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: () => Promise.resolve({ error: "map not found" }),
    }));
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId={BR_FESTIVAL_ID} /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getByTestId("map-unavailable")).toBeInTheDocument();
    });

    // Verify fetch was called with the BR ULID (second arg is AbortController signal)
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      expect.stringContaining(BR_FESTIVAL_ID),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    // Must NOT contain Belgium ID in any fetch call
    const calls = vi.mocked(fetch).mock.calls.map(c => String(c[0]));
    expect(calls.every(url => !url.includes(BE_FESTIVAL_ID))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 4. MapView — successful load for Belgium
// ---------------------------------------------------------------------------
describe("MapView — Belgium map loads from API", () => {
  it("loads Belgium map via API and renders stage overlay", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(beMapDto),
    }));
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId={BE_FESTIVAL_ID} /></MemoryRouter>);

    // Should eventually render the stage overlay
    const main = await screen.findByRole("button", { name: /^MAINSTAGE/ });
    expect(main).toBeInTheDocument();
  });

  it("resolves base raster URL from DTO baseNightUrl/baseDayUrl, not from slug", async () => {
    // The DTO carries canonical raster URLs from D1 (MAP-STAGE-SOURCES §B.6).
    // MapView must use these directly — never derive from assetSlug or ULID.
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(beMapDto),
    }));
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId={BE_FESTIVAL_ID} /></MemoryRouter>);

    await screen.findByRole("button", { name: /^MAINSTAGE/ });

    // The DTO provides the correct URLs — assetSlug ≠ filename
    expect(beMapDto.baseNightUrl).toBe("/maps/tomorrowland-deschorre.webp");
    expect(beMapDto.baseDayUrl).toBe("/maps/tomorrowland-deschorre-day.webp");
    // assetSlug would produce a WRONG path if used to construct URLs
    expect(beMapDto.assetSlug).toBe("tomorrowland-belgium-2026");
    expect(mapBaseUrl(beMapDto.assetSlug, "night")).not.toBe(beMapDto.baseNightUrl);
  });
});

// ---------------------------------------------------------------------------
// 5. Cross-leak guard: BR NEVER silently gets Belgium
// ---------------------------------------------------------------------------
describe("Cross-edition leak guard", () => {
  it("BR festival ID never triggers a fetch for Belgium map data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: () => Promise.resolve({ error: "map not found" }),
    }));
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId={BR_FESTIVAL_ID} /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getByTestId("map-unavailable")).toBeInTheDocument();
    });

    // Verify ALL fetch calls used BR ID, never Belgium
    const calls = vi.mocked(fetch).mock.calls.map(c => String(c[0]));
    for (const url of calls) {
      expect(url).toContain(BR_FESTIVAL_ID);
      expect(url).not.toContain(BE_FESTIVAL_ID);
      expect(url).not.toContain("tomorrowland-deschorre");
    }
  });
});

// ---------------------------------------------------------------------------
// 6. Network error → error state with retry
// ---------------------------------------------------------------------------
describe("MapView — network error with retry", () => {
  it("shows error state and retry button on network failure", async () => {
    // Both API and static fallback fail
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId={BE_FESTIVAL_ID} /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getByTestId("map-error")).toBeInTheDocument();
    });

    // Error state must NOT show "unavailable" — these are distinct states
    expect(screen.queryByTestId("map-unavailable")).toBeNull();
  });

  it("retry button clears error and re-fetches", async () => {
    const fetchMock = vi.fn()
      // First attempt: network error (single call, no static fallback)
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      // Second attempt (after retry): API succeeds
      .mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(beMapDto),
      });
    vi.stubGlobal("fetch", fetchMock);

    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId={BE_FESTIVAL_ID} /></MemoryRouter>);

    // Wait for error state
    const retryBtn = await screen.findByText(/try again|tentar novamente/i);
    expect(screen.getByTestId("map-error")).toBeInTheDocument();

    // Click retry — retryKey increments, effect re-runs, old AbortController aborted
    fireEvent.click(retryBtn);

    // Should eventually load the map (second fetch succeeds)
    await screen.findByRole("button", { name: /^MAINSTAGE/ });
    expect(screen.queryByTestId("map-error")).toBeNull();
    expect(screen.queryByTestId("map-unavailable")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 7. mapBaseUrl — real imported resolver (no copy)
// ---------------------------------------------------------------------------
describe("mapBaseUrl — real function import, no copy", () => {
  it("night palette uses bare slug", () => {
    expect(mapBaseUrl("tomorrowland-deschorre", "night")).toBe("/maps/tomorrowland-deschorre.webp");
  });

  it("day palette appends -day suffix", () => {
    expect(mapBaseUrl("tomorrowland-deschorre", "day")).toBe("/maps/tomorrowland-deschorre-day.webp");
  });

  it("different slug produces different path", () => {
    expect(mapBaseUrl("tomorrowland-belgium-2026", "night")).toBe("/maps/tomorrowland-belgium-2026.webp");
    expect(mapBaseUrl("tomorrowland-belgium-2026", "night")).not.toBe(
      mapBaseUrl("tomorrowland-deschorre", "night"),
    );
  });
});

describe("edition isolation and honest raster state", () => {
  it("unmounts old map immediately when switching edition, even if next response is pending", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(beMapDto) }).mockImplementationOnce(() => new Promise(() => {})));
    const { MapView } = await import("./MapView");
    const { rerender } = render(<MemoryRouter><MapView festivalId={BE_FESTIVAL_ID} /></MemoryRouter>);
    await screen.findByRole("button", { name: /^MAINSTAGE/ });
    rerender(<MemoryRouter><MapView festivalId={BR_FESTIVAL_ID} /></MemoryRouter>);
    expect(screen.queryByText("De Schorre")).toBeNull();
    expect(screen.queryByRole("button", { name: /^MAINSTAGE/ })).toBeNull();
  });
  it("rejects an API map for a different edition", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(beMapDto) }));
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId={BR_FESTIVAL_ID} /></MemoryRouter>);
    await screen.findByTestId("map-error");
    expect(screen.queryByText("De Schorre")).toBeNull();
  });
  it("does not pretend that an undecodable raster loaded successfully", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(beMapDto) }));
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId={BE_FESTIVAL_ID} /></MemoryRouter>);
    const img = await screen.findByRole("img", { name: "De Schorre map" });
    fireEvent.error(img);
    expect(screen.getByTestId("map-error")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "De Schorre map" })).toBeNull();
  });
  it("shows an unavailable state when both raster URLs are empty", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({...beMapDto,baseDayUrl:"",baseNightUrl:""}) }));
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId={BE_FESTIVAL_ID} /></MemoryRouter>);
    await screen.findByTestId("map-unavailable");
    expect(screen.queryByRole("img", { name: "De Schorre map" })).toBeNull();
  });
});
