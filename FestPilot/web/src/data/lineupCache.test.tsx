import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import type { LineupDto } from "./types";

const F1_ID = "f1";

const lineup: LineupDto = {
  festival: { id: F1_ID, name: "Tomorrowland", slug: "tml", timezone: "Europe/Brussels", revision: 1, withTimetable: true },
  weekends: [{ id: "w1", name: "Weekend 1", startDate: null, endDate: null }],
  stages: [{ id: "s1", sourceStageId: "S1", name: "MAINSTAGE", sortOrder: 0 }],
  performances: [],
  hasLineup: true,
  hasTimetable: true,
};

const F2_ID = "f2";

const lineup2: LineupDto = {
  festival: { id: F2_ID, name: "Rock in Rio", slug: "rir", timezone: "America/Sao_Paulo", revision: 1, withTimetable: false },
  weekends: [{ id: "w2", name: "Day 1", startDate: null, endDate: null }],
  stages: [{ id: "s2", sourceStageId: "S2", name: "PALCO MUNDO", sortOrder: 0 }],
  performances: [],
  hasLineup: true,
  hasTimetable: false,
};

vi.mock("./api", () => {
  class ApiError extends Error {
    constructor(message: string, public status: number, public path: string) { super(message); }
  }
  return { ApiError, api: { listFestivals: vi.fn(), getLineup: vi.fn() } };
});

import { api } from "./api";
import { useLineup, useLineupLegacy } from "./useLineup";
import { __resetLineupCache, __resetLegacyShim, cacheKeyOf } from "./lineupCache";

const listFestivals = api.listFestivals as ReturnType<typeof vi.fn>;
const getLineup = api.getLineup as ReturnType<typeof vi.fn>;

function Consumer({ label, festivalId }: { label: string; festivalId?: string | null }): JSX.Element {
  const { status, lineup: data, reload } = useLineup(festivalId ?? null);
  return (
    <div data-testid={label}>
      <span>{status}:{data?.festival.name ?? "-"}</span>
      <button onClick={reload}>reload-{label}</button>
    </div>
  );
}

function LegacyConsumer({ label }: { label: string }): JSX.Element {
  const { status, lineup: data, reload } = useLineupLegacy();
  return (
    <div data-testid={label}>
      <span>{status}:{data?.festival.name ?? "-"}</span>
      <button onClick={reload}>reload-{label}</button>
    </div>
  );
}

beforeEach(() => {
  cleanup();
  __resetLineupCache();
  __resetLegacyShim();
  vi.clearAllMocks();
  listFestivals.mockResolvedValue([lineup.festival]);
  getLineup.mockImplementation((id: string) => {
    if (id === F1_ID) return Promise.resolve(lineup);
    if (id === F2_ID) return Promise.resolve(lineup2);
    return Promise.reject(new Error("Not found"));
  });
});

// ---------------------------------------------------------------------------
// [FP01-CACHE] Composite cache key
// ---------------------------------------------------------------------------

describe("[FP01-CACHE] cacheKeyOf", () => {
  it("produces idle key when festivalId is null", () => {
    expect(cacheKeyOf({ festivalId: null })).toBe("__idle__");
  });

  it("includes festivalId, weekend, and day in the key", () => {
    const k = cacheKeyOf({ festivalId: "f1", weekend: "w1", day: "fri" });
    expect(k).toBe(JSON.stringify(["f1", "w1", "fri"]));
  });

  it("different festivals produce different keys", () => {
    const a = cacheKeyOf({ festivalId: "f1" });
    const b = cacheKeyOf({ festivalId: "f2" });
    expect(a).not.toBe(b);
  });

  it("same festival + different weekend produce different keys", () => {
    const a = cacheKeyOf({ festivalId: "f1", weekend: "w1" });
    const b = cacheKeyOf({ festivalId: "f1", weekend: "w2" });
    expect(a).not.toBe(b);
  });

  it("two editions with same day and weekend but different id do NOT collide", () => {
    const a = cacheKeyOf({ festivalId: "f1", weekend: "w1", day: "fri" });
    const b = cacheKeyOf({ festivalId: "f2", weekend: "w1", day: "fri" });
    expect(a).not.toBe(b);
  });
});

// ---------------------------------------------------------------------------
// [FP01-CACHE] Edition-aware cache behavior
// ---------------------------------------------------------------------------

describe("[FP01-CACHE] edition-aware lineup cache", () => {
  it("fetches with explicit festivalId — no listFestivals call", async () => {
    render(<Consumer label="a" festivalId={F1_ID} />);
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("ready:Tomorrowland"));
    expect(listFestivals).not.toHaveBeenCalled();
    expect(getLineup).toHaveBeenCalledWith(F1_ID, { weekend: undefined, day: undefined });
  });

  it("two consumers with one request — shared in-flight", async () => {
    render(
      <>
        <Consumer label="a" festivalId={F1_ID} />
        <Consumer label="b" festivalId={F1_ID} />
      </>
    );
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("ready:Tomorrowland"));
    expect(screen.getByTestId("b")).toHaveTextContent("ready:Tomorrowland");
    expect(getLineup).toHaveBeenCalledTimes(1);
  });

  it("without festivalId: stable idle state, no network call", async () => {
    render(<Consumer label="a" festivalId={null} />);
    expect(screen.getByTestId("a")).toHaveTextContent("idle:-");
    await new Promise((r) => setTimeout(r, 50));
    expect(getLineup).not.toHaveBeenCalled();
  });

  it("surfaces error on cold failure", async () => {
    getLineup.mockRejectedValueOnce(new Error("offline"));
    render(<Consumer label="a" festivalId={F1_ID} />);
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("error:-"));
  });

  it("keeps stale data on background revalidation failure", async () => {
    const { unmount } = render(<Consumer label="a" festivalId={F1_ID} />);
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("ready:Tomorrowland"));
    unmount();

    getLineup.mockRejectedValueOnce(new Error("flaky"));
    render(<Consumer label="b" festivalId={F1_ID} />);
    fireEvent.click(screen.getByText("reload-b"));
    await waitFor(() => expect(getLineup).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("b")).toHaveTextContent("ready:Tomorrowland");
  });
});

// ---------------------------------------------------------------------------
// [FP01-CACHE] Legacy compat — first-of-list auto-resolution
// ---------------------------------------------------------------------------

describe("[FP01-CACHE] legacy single-festival shim", () => {
  it("auto-resolves festivals[0] like V1 did", async () => {
    render(<LegacyConsumer label="a" />);
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("ready:Tomorrowland"));
    expect(listFestivals).toHaveBeenCalledTimes(1);
    expect(getLineup).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// [FP01-CACHE] Generation / cancellation (A → B → A)
// ---------------------------------------------------------------------------

describe("[FP01-CACHE] switch A→B→A with out-of-order response", () => {
  it("ignores a stale B response after switching back to A", async () => {
    let resolveB: (v: LineupDto) => void;
    const slowB = new Promise<LineupDto>((r) => { resolveB = r; });

    getLineup.mockImplementation((id: string) => {
      if (id === F1_ID) return Promise.resolve(lineup);
      if (id === F2_ID) return slowB;
      return Promise.reject(new Error("unknown"));
    });

    // Start with A.
    const { rerender } = render(<Consumer label="a" festivalId={F1_ID} />);
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("ready:Tomorrowland"));

    // Switch to B (slow — will not resolve yet).
    __resetLineupCache();
    rerender(<Consumer label="a" festivalId={F2_ID} />);

    // Switch back to A before B resolves.
    __resetLineupCache();
    getLineup.mockImplementation((id: string) => {
      if (id === F1_ID) return Promise.resolve(lineup);
      return Promise.reject(new Error("unknown"));
    });
    rerender(<Consumer label="a" festivalId={F1_ID} />);
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("ready:Tomorrowland"));

    // B finally resolves — must NOT overwrite A.
    resolveB!(lineup2);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByTestId("a")).toHaveTextContent("ready:Tomorrowland");
  });
});

// ---------------------------------------------------------------------------
// Non-regression: original R3 test names from gate 00 (must survive)
// ---------------------------------------------------------------------------

describe("shared lineup cache (R3)", () => {
  it("fetches once and shares the lineup across concurrent consumers", async () => {
    render(
      <>
        <Consumer label="c1" festivalId={F1_ID} />
        <Consumer label="c2" festivalId={F1_ID} />
      </>
    );
    await waitFor(() => expect(screen.getByTestId("c1")).toHaveTextContent("ready:Tomorrowland"));
    expect(screen.getByTestId("c2")).toHaveTextContent("ready:Tomorrowland");
    expect(getLineup).toHaveBeenCalledTimes(1);
  });

  it("serves a switched-to tab from memory — no second network call", async () => {
    const { rerender } = render(<Consumer label="tab" festivalId={F1_ID} />);
    await waitFor(() => expect(screen.getByTestId("tab")).toHaveTextContent("ready:Tomorrowland"));
    expect(getLineup).toHaveBeenCalledTimes(1);

    // Unmount and re-mount — should come from cache, not a new fetch.
    rerender(<Consumer label="tab" festivalId={F1_ID} />);
    await waitFor(() => expect(screen.getByTestId("tab")).toHaveTextContent("ready:Tomorrowland"));
    expect(getLineup).toHaveBeenCalledTimes(1);
  });

  it("reload forces a fresh fetch", async () => {
    render(<Consumer label="rl" festivalId={F1_ID} />);
    await waitFor(() => expect(screen.getByTestId("rl")).toHaveTextContent("ready:Tomorrowland"));
    expect(getLineup).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("reload-rl"));
    await waitFor(() => expect(getLineup).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("rl")).toHaveTextContent("ready:Tomorrowland");
  });

  it("surfaces an error on a cold failure", async () => {
    getLineup.mockRejectedValueOnce(new Error("offline"));
    render(<Consumer label="cf" festivalId={F1_ID} />);
    await waitFor(() => expect(screen.getByTestId("cf")).toHaveTextContent("error:-"));
  });

  it("keeps the stale lineup on a failed background revalidation", async () => {
    const { unmount } = render(<Consumer label="sr" festivalId={F1_ID} />);
    await waitFor(() => expect(screen.getByTestId("sr")).toHaveTextContent("ready:Tomorrowland"));
    unmount();

    getLineup.mockRejectedValueOnce(new Error("flaky"));
    render(<Consumer label="sr2" festivalId={F1_ID} />);
    fireEvent.click(screen.getByText("reload-sr2"));
    await waitFor(() => expect(getLineup).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("sr2")).toHaveTextContent("ready:Tomorrowland");
  });
});
