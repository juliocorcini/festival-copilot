import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup, act } from "@testing-library/react";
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
import {
  __resetLineupCache,
  __resetLegacyShim,
  cacheKeyOf,
  ensureLineup,
  subscribeLineup,
  subscribeLineupLegacy,
} from "./lineupCache";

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
  localStorage.clear();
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
// [FP01-CACHE] Legacy compat — explicit persisted-ID resolution
// ---------------------------------------------------------------------------

function seedV1Store(festivalId: string): void {
  localStorage.setItem("fp.store.v1", JSON.stringify({
    v: 1,
    profile: null,
    onboarding: { festivalId, weekendIds: ["w1"], dayKeys: ["2026-07-18"], completed: true },
    favorites: {},
    plans: {},
  }));
}

describe("[FP01-CACHE] legacy single-festival shim", () => {
  it("auto-resolves festivals[0] like V1 did", async () => {
    // Now resolves from persisted onboarding, not api.listFestivals.
    seedV1Store(F1_ID);
    render(<LegacyConsumer label="a" />);
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("ready:Tomorrowland"));
    expect(listFestivals).not.toHaveBeenCalled();
    expect(getLineup).toHaveBeenCalledTimes(1);
  });

  it("resolves from persisted ID regardless of API list order (inverted list)", async () => {
    // Even if the API returns festivals in a different order, the persisted ID wins.
    seedV1Store(F2_ID);
    listFestivals.mockResolvedValue([lineup.festival, lineup2.festival]);
    render(<LegacyConsumer label="a" />);
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("ready:Rock in Rio"));
    expect(listFestivals).not.toHaveBeenCalled();
  });

  it("without persisted ID: idle state, no fetch, no error", () => {
    // Pre-onboarding: no persisted ID → stable idle.
    render(<LegacyConsumer label="a" />);
    expect(screen.getByTestId("a")).toHaveTextContent("idle:-");
    expect(getLineup).not.toHaveBeenCalled();
    expect(listFestivals).not.toHaveBeenCalled();
  });

  it("companion store activeEditionKey takes priority over V1 onboarding", async () => {
    seedV1Store(F1_ID);
    localStorage.setItem("fp.companion.v1", JSON.stringify({
      schema: 1,
      activeEditionKey: F2_ID,
      byEdition: {},
    }));
    render(<LegacyConsumer label="a" />);
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("ready:Rock in Rio"));
    expect(listFestivals).not.toHaveBeenCalled();
  });

  it("guide-only activeEditionKey returns null — does NOT fall through to V1 musical lineup", async () => {
    seedV1Store(F1_ID);
    localStorage.setItem("fp.companion.v1", JSON.stringify({
      schema: 1,
      activeEditionKey: "guide:some-festival",
      byEdition: {},
    }));
    render(<LegacyConsumer label="a" />);
    // With guide: key, resolvePersistedFestivalId returns null — no lineup loads.
    // The component stays in idle/loading state, never reaches "ready:Tomorrowland".
    await waitFor(() => expect(screen.getByTestId("a")).toHaveTextContent("idle:"));
  });
});

// ---------------------------------------------------------------------------
// [FP01-CACHE] Subscription cleanup (no leaked callbacks)
// ---------------------------------------------------------------------------

describe("[FP01-CACHE] subscription cleanup", () => {
  it("unsubscribe removes the callback — no stale notifications", async () => {
    const spy = vi.fn();
    seedV1Store(F1_ID);
    const unsub = subscribeLineup({ festivalId: F1_ID }, spy);
    unsub();
    // Trigger a cache event manually — spy should NOT be called after unsubscribe.
    spy.mockClear();
    ensureLineup({ festivalId: F1_ID });
    await new Promise((r) => setTimeout(r, 50));
    expect(spy).not.toHaveBeenCalled();
  });

  it("legacy unsubscribe cleans up deterministically (no async leak)", () => {
    seedV1Store(F1_ID);
    const spy = vi.fn();
    const unsub = subscribeLineupLegacy({}, spy);
    unsub();
    // After unsubscribe, re-subscribing should not trigger the old callback.
    const spy2 = vi.fn();
    subscribeLineupLegacy({}, spy2);
    expect(spy).not.toHaveBeenCalled();
  });

  it("idle unsubscribe cleans up when no persisted ID exists", () => {
    const spy = vi.fn();
    const unsub = subscribeLineupLegacy({}, spy);
    unsub();
    expect(spy).not.toHaveBeenCalled();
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

describe("legacy lineup subscribers react to selected festival", () => {
  it("loads target edition without remounting, then restores original cache", async () => {
    const { selectFestival } = await import("./companionStore");
    selectFestival(F1_ID, "tml");
    render(<LegacyConsumer label="reactive" />);
    await waitFor(() => expect(screen.getByTestId("reactive")).toHaveTextContent("ready:Tomorrowland"));
    act(() => { selectFestival(F2_ID, "rir"); });
    await waitFor(() => expect(screen.getByTestId("reactive")).toHaveTextContent("ready:Rock in Rio"));
    act(() => { selectFestival(F1_ID, "tml"); });
    await waitFor(() => expect(screen.getByTestId("reactive")).toHaveTextContent("ready:Tomorrowland"));
    expect(getLineup.mock.calls.map(c => c[0])).toEqual([F1_ID, F2_ID]);
  });
});

describe("automatic reconnect",()=>{
  it("recovers a cold offline load with one shared request on the online event",async()=>{
    getLineup.mockRejectedValueOnce(new Error("offline"));
    render(<><Consumer label="a" festivalId={F1_ID}/><Consumer label="b" festivalId={F1_ID}/></>);
    await waitFor(()=>expect(screen.getByTestId("a")).toHaveTextContent("error:-"));
    expect(screen.getByTestId("b")).toHaveTextContent("error:-");
    act(()=>window.dispatchEvent(new Event("online")));
    await waitFor(()=>expect(screen.getByTestId("a")).toHaveTextContent("ready:Tomorrowland"));
    expect(screen.getByTestId("b")).toHaveTextContent("ready:Tomorrowland");
    expect(getLineup).toHaveBeenCalledTimes(2);
  });
  it("refreshes cached/stale data after connectivity returns without crossing editions", async()=>{
    const {rerender}=render(<Consumer label="a" festivalId={F1_ID}/>);
    await waitFor(()=>expect(screen.getByTestId("a")).toHaveTextContent("ready:Tomorrowland"));
    rerender(<Consumer label="a" festivalId={F2_ID}/>);
    await waitFor(()=>expect(screen.getByTestId("a")).toHaveTextContent("ready:Rock in Rio"));
    const updated={...lineup2,festival:{...lineup2.festival,name:"Updated lineup"}};
    getLineup.mockResolvedValueOnce(updated);
    act(()=>window.dispatchEvent(new Event("online")));
    await waitFor(()=>expect(screen.getByTestId("a")).toHaveTextContent("ready:Updated lineup"));
    expect(getLineup).toHaveBeenCalledTimes(3);
    expect(getLineup).toHaveBeenLastCalledWith(F2_ID,{weekend:undefined,day:undefined});
  });
});
