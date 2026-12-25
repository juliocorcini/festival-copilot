import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { LineupDto } from "../data/types";

// A tiny, time-independent lineup: the MAINSTAGE set spans 2020→2030 so "now" is always inside it.
const lineup: LineupDto = {
  festival: { id: "f1", name: "Tomorrowland", slug: "tml", timezone: "Europe/Brussels", revision: 1, withTimetable: true },
  weekends: [{ id: "w1", name: "Weekend 1", startDate: null, endDate: null }],
  stages: [
    { id: "s1", sourceStageId: "S1", name: "MAINSTAGE", sortOrder: 0 },
    { id: "s2", sourceStageId: "S2", name: "CORE", sortOrder: 1 },
  ],
  performances: [
    {
      id: "p1", sourcePerformanceId: "P1", name: "Big Act", day: "FRIDAY", dateLocal: null,
      weekendId: "w1", stageId: "s1", startAtUtc: "2020-01-01T00:00:00Z", endAtUtc: "2030-01-01T00:00:00Z",
      isPlaceholder: false, artists: [{ id: "a1", name: "Big Act", imageUrl: null }],
    },
  ],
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
      listFestivals: vi.fn().mockResolvedValue([lineup.festival]),
      getLineup: vi.fn().mockResolvedValue(lineup),
      // POI layer (DEC-065) reads through the api too; an empty list draws no amenity overlay.
      listPois: vi.fn().mockResolvedValue([]),
      // No squad: the map must fall back to an honest empty state, never invented friends.
      listMyGroups: vi.fn().mockResolvedValue([]),
      getGroupPresence: vi.fn().mockResolvedValue(null),
    },
  };
});

const transform = {
  festival: "tomorrowland-deschorre",
  venue: "De Schorre",
  canvas: { width: 1000, height: 1291 },
  bbox: { west: 0, east: 1, south: 0, north: 1 },
  affine: { a: 1, b: 0, c: 0, d: 0, e: 1, f: 0 },
  stages: [
    { name: "MAINSTAGE", lng: 400, lat: 600, matched: true },
    { name: "CORE", lng: 500, lat: 700, matched: true },
    { name: "CAGE", lng: 300, lat: 500, matched: true },
  ],
  source: "OpenStreetMap contributors (ODbL)",
};

beforeEach(async () => {
  // The lineup now lives in a shared module cache (R3) — start each test cold so renders refetch.
  const { __resetLineupCache } = await import("../data/lineupCache");
  __resetLineupCache();
  // Legacy shim resolves from persisted storage (Step 01); seed the V1 store so MapView's
  // useLineupLegacy can find the festival ID without calling api.listFestivals.
  localStorage.setItem("fp.store.v1", JSON.stringify({
    v: 1, profile: null,
    onboarding: { festivalId: "f1", weekendIds: ["w1"], dayKeys: ["FRIDAY"], completed: true },
    favorites: {}, plans: {},
  }));
  // The new API-first flow fetches /api/festivals/:id/map → returns a DTO wrapping the transform.
  const mapDto = {
    festivalId: "f1",
    assetSlug: "tomorrowland-deschorre",
    baseNightUrl: "/maps/tomorrowland-deschorre.webp",
    baseDayUrl: "/maps/tomorrowland-deschorre-day.webp",
    revision: 1,
    transform,
  };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(mapDto) }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("MapView — interactive vector stage overlay (DEC-050 / R2.2)", () => {
  it("renders one tappable overlay node per stage, inside the SVG overlay (not the base)", async () => {
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId="f1" /></MemoryRouter>);

    const main = await screen.findByRole("button", { name: /^MAINSTAGE/ });
    // The marker is a vector overlay node — inside <svg class="overlay">, not the raster <img>.
    expect(main.closest("svg.overlay")).not.toBeNull();
    expect(main.closest("img")).toBeNull();

    // One pin per stage in the transform.
    const pins = screen.getAllByRole("button", { name: /MAINSTAGE|CORE|CAGE/ });
    expect(pins).toHaveLength(transform.stages.length);

    // Stage names are crisp overlay <text>, never baked: each name renders as text in the overlay.
    const overlay = main.closest("svg.overlay")!;
    expect(within(overlay as HTMLElement).getByText("MAINSTAGE")).toBeInTheDocument();
  });

  it("opens the stage info sheet on tap, with now-playing from the lineup", async () => {
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId="f1" /></MemoryRouter>);

    const main = await screen.findByRole("button", { name: /^MAINSTAGE/ });
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(main, { clientX: 10, clientY: 10 });

    const sheet = await screen.findByRole("dialog", { name: /MAINSTAGE info/ });
    expect(within(sheet).getByText("Big Act")).toBeInTheDocument();
    expect(within(sheet).getByText("● now")).toBeInTheDocument();
  });

  it("does not open the sheet when the gesture is a drag, not a tap", async () => {
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId="f1" /></MemoryRouter>);

    const main = await screen.findByRole("button", { name: /^MAINSTAGE/ });
    fireEvent.pointerDown(main, { clientX: 10, clientY: 10 });
    fireEvent.click(main, { clientX: 80, clientY: 90 }); // released far → pan, not tap
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("MapView — real presence + out-of-venue (DEC-051 / R2.3)", () => {
  it("shows an honest empty state and never invented friends when not in a squad", async () => {
    const { MapView } = await import("./MapView");
    render(<MemoryRouter><MapView festivalId="f1" /></MemoryRouter>);

    // Wait for the map to load (stage overlay present), then assert the squad sheet is honestly empty.
    await screen.findByRole("button", { name: /^MAINSTAGE/ });
    expect(screen.getByText(/join a squad to see where everyone is/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /find your squad/i })).toBeInTheDocument();

    // None of the retired mock people may appear anywhere.
    for (const ghost of ["Andy", "Bea", "Cris"]) {
      expect(screen.queryByText(ghost)).toBeNull();
    }
  });
});
