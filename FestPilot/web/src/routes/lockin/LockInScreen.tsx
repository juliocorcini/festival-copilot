/**
 * A5 Lock in (#12c) + A6 celebration (#13). Drives the gated, one-at-a-time clash resolver
 * (DEC-017/029) over the day's favorites: pick one of the clashing sets, optionally add a nearby
 * act or leave a set early (partial set, DEC-018), and watch the progress fill. When every clash is
 * resolved the plan is persisted locally (DEC-041) and the celebration screen offers My Plan / Share.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useFavorites, useOnboarding, usePlan } from "../../data/localStore";
import { useLineupLegacy as useLineup } from "../../data/useLineup";
import { favoriteSets, imageByActKey, nearbySets } from "../../domain/lineup";
import { latestFeasibleDeparture } from "../../domain/partialSet";
import { useTravelMatrix } from "../../data/useTravelMatrix";
import {
  pickOption,
  pickSet,
  previewRemainingClashes,
  startResolver,
  type ResolverSnapshot,
} from "../../domain/resolver";
import type { PlannableSet, PlanSlot } from "../../domain/types";
import { daysForWeekends, initials } from "../../lib/festival";
import { haptic } from "../../lib/haptics";
import { toast } from "../../lib/toast";
import { dayLabel, stageColor, timeInZone } from "../../lib/format";
import { EmptyState, ErrorState, LoadingState } from "../../ui/states";
import { Sheet } from "../../ui/Sheet";
import { SharePlanSheet } from "../share/SharePlanSheet";
import type { TravelMatrix } from "../../domain/types";
import { useT } from "../../i18n";

export function LockInScreen(): JSX.Element {
  const t = useT();
  const { status, lineup, error, reload } = useLineup();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { onboarding } = useOnboarding();
  const favorites = useFavorites(lineup?.festival.id);
  const travel = useTravelMatrix(lineup);
  const tz = lineup?.festival.timezone ?? "UTC";

  const photoByKey = useMemo(() => imageByActKey(lineup?.performances ?? []), [lineup]);
  const weekendIds = useMemo(() => onboarding?.weekendIds ?? [], [onboarding?.weekendIds]);
  const fallbackDay = useMemo(
    () => (lineup ? daysForWeekends(lineup, weekendIds)[0]?.key ?? null : null),
    [lineup, weekendIds]
  );
  const dayKey = params.get("day") ?? onboarding?.dayKeys?.[0] ?? fallbackDay;
  const plan = usePlan(lineup?.festival.id, dayKey ?? undefined);

  const [snapshot, setSnapshot] = useState<ResolverSnapshot | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [added, setAdded] = useState<PlannableSet[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showClashes, setShowClashes] = useState(false);
  // Undo / "what did I give up": each entry is the snapshot BEFORE a pick, plus the picked label and
  // the clashing alternatives that pick dropped. `giveUp` drives the after-pick banner.
  const [history, setHistory] = useState<{ snapshot: ResolverSnapshot; picked: string; gaveUp: string[] }[]>([]);
  const [giveUp, setGiveUp] = useState<{ picked: string; gaveUp: string[] } | null>(null);
  const [showShare, setShowShare] = useState(false);
  const startedFor = useRef<string | null>(null);
  const savedFor = useRef<string | null>(null);

  // Start the resolver once per day, from a snapshot of the day's favorites (later "add" actions
  // mutate the favorites store but must NOT silently restart an in-progress resolution).
  useEffect(() => {
    if (!lineup || !dayKey || startedFor.current === dayKey) return;
    const dayFavorites = favoriteSets(lineup.performances, lineup.stages, favorites.keys).filter(
      (set) => set.day === dayKey && (weekendIds.length === 0 || !set.weekendId || weekendIds.includes(set.weekendId))
    );
    startedFor.current = dayKey;
    setSnapshot(startResolver(dayFavorites));
    setAdded([]);
    setSelectedId(null);
    setHistory([]);
    setGiveUp(null);
    // favorites.keys read intentionally fresh (not a dep) so adds don't restart the flow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineup, dayKey, weekendIds]);

  const decisionIndex = snapshot?.decision?.index ?? -1;
  useEffect(() => {
    setSelectedId(null);
    setAdded([]);
  }, [decisionIndex]);

  // Step back to the snapshot before the last pick. Re-opening a resolved plan re-saves on the next
  // completion, so clear the "saved" guard. Defined before the early returns so the celebration
  // screen can offer undo too.
  const undo = (): void => {
    if (history.length === 0) return;
    const prev = history[history.length - 1]!;
    const before = history[history.length - 2];
    savedFor.current = null;
    setSnapshot(prev.snapshot);
    setGiveUp(before ? { picked: before.picked, gaveUp: before.gaveUp } : null);
    setHistory((h) => h.slice(0, -1));
  };
  const canUndo = history.length > 0;

  // Persist the resolved plan once it completes.
  useEffect(() => {
    if (!snapshot || snapshot.decision || !dayKey) return;
    if (savedFor.current === dayKey) return;
    if (snapshot.locked.length === 0) return;
    savedFor.current = dayKey;
    plan.save(snapshot.locked);
    const count = snapshot.locked.length;
    toast.success(count === 1 ? t("lockin.toastLockedOne", { count }) : t("lockin.toastLockedMany", { count }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, dayKey]);

  if (status === "loading" || !snapshot) return <LoadingState />;
  if (status === "error" || !lineup) {
    return <ErrorState message={error ?? "Could not load the lineup."} onRetry={reload} />;
  }

  // P1/DEC-052: Lock-in requires real timetable data (set times). Redirect when unavailable.
  if (!lineup.hasTimetable) {
    navigate("/lineup", { replace: true });
    return <LoadingState />;
  }

  const dayName = snapshot.locked[0]
    ? dayLabel(new Date(snapshot.locked[0].startMs).toISOString(), tz)
    : dayKey ?? "Your day";

  // ── Resolution complete ──
  if (!snapshot.decision && snapshot.locked.length === 0) {
    return (
      <div className="lockin">
        <div className="lk-bar">
          <span />
          <button className="lk-close" aria-label="Close" onClick={() => navigate(-1)}>
            <span className="ms" style={{ fontSize: 18 }}>close</span>
          </button>
        </div>
        <EmptyState
          icon="favorite"
          title={t("lockin.noFavsTitle")}
          message={t("lockin.noFavsMsg")}
        />
      </div>
    );
  }

  if (!snapshot.decision) {
    return (
      <>
        <Celebration
          t={t}
          slots={snapshot.locked}
          dayName={dayName}
          tz={tz}
          giveUp={giveUp}
          onUndo={canUndo ? undo : undefined}
          onView={() => navigate(`/plan${dayKey ? `?day=${encodeURIComponent(dayKey)}` : ""}`, { replace: true })}
          onPlanEdit={() =>
            navigate(`/plan?${dayKey ? `day=${encodeURIComponent(dayKey)}&` : ""}edit=1`, { replace: true })
          }
          onShare={() => setShowShare(true)}
        />
        {showShare && (
          <SharePlanSheet
            festivalName={lineup.festival.name}
            dayName={dayName}
            slots={snapshot.locked}
            timeZone={tz}
            photos={photoByKey}
            onClose={() => setShowShare(false)}
          />
        )}
      </>
    );
  }

  const decision = snapshot.decision;
  const optionKeys = new Set([...decision.options.map((o) => o.actKey), ...added.map((a) => a.actKey)]);
  const options = [...decision.options, ...added];
  const selected = options.find((o) => o.id === selectedId) ?? options[0] ?? null;
  const progressPct = snapshot.decisionsTotal > 0 ? (snapshot.decisionsResolved / snapshot.decisionsTotal) * 100 : 100;
  const split = selected ? feasibleSplit(selected, options, travel) : null;

  const lockIn = (cutMs: number | null = null): void => {
    if (!selected) return;
    const dropped = options.filter((o) => o.id !== selected.id).map((o) => o.label);
    const next = decision.options.some((o) => o.id === selected.id)
      ? pickOption(snapshot, selected.id, cutMs)
      : pickSet(snapshot, selected, cutMs);
    setHistory((h) => [...h, { snapshot, picked: selected.label, gaveUp: dropped }]);
    setGiveUp({ picked: selected.label, gaveUp: dropped });
    setSnapshot(next);
    haptic("success"); // a resolved clash is a real "done" moment
  };

  const addNearby = (set: PlannableSet): void => {
    favorites.toggle(set.actKey); // persist so it stays a favorite across the plan
    setAdded((prev) => (prev.some((p) => p.id === set.id) ? prev : [...prev, set]));
    setSelectedId(set.id);
    setShowAdd(false);
  };

  const nearby = nearbySets(
    lineup.performances,
    lineup.stages,
    { startMs: decision.startMs, endMs: decision.endMs },
    { excludeActKeys: optionKeys, dayKey }
  );

  return (
    <div className="lockin">
      <div className="lk-bar">
        <div className="lk-bar-left">
          <button className="lk-link" onClick={() => setShowClashes(true)}>
            <span className="ms" style={{ fontSize: 16 }}>list</span> {t("lockin.allClashes")}
          </button>
          {canUndo && (
            <button className="lk-link lk-undo" onClick={undo}>
              <span className="ms" style={{ fontSize: 16 }}>undo</span> {t("ob.undo")}
            </button>
          )}
        </div>
        <button className="lk-close" aria-label="Close" onClick={() => navigate(-1)}>
          <span className="ms" style={{ fontSize: 18 }}>close</span>
        </button>
      </div>

      {giveUp && <GiveUpBanner t={t} giveUp={giveUp} onUndo={undo} onDismiss={() => setGiveUp(null)} />}

      <div className="lk-progress">
        <div className="lk-progress-head">
          <span>{t("lockin.lockIn")}</span>
          <span>
            {t("lockin.timeSlots", { current: snapshot.decisionsResolved + 1, total: Math.max(snapshot.decisionsTotal, snapshot.decisionsResolved + 1) })}
          </span>
        </div>
        <div className="progress-pill">
          <div className="progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      <div className="lk-clash-head">
        <div className="poster lk-window">
          {dayLabel(new Date(decision.startMs).toISOString(), tz)} · {timeInZone(new Date(decision.startMs).toISOString(), tz)} – {timeInZone(new Date(decision.endMs).toISOString(), tz)}
        </div>
        <div className="lk-clash-title">{t("lockin.clashPick", { count: options.length })}</div>
      </div>

      <div className="lk-options">
        {options.map((opt) => {
          const isSel = selected?.id === opt.id;
          return (
            <button key={opt.id} className={`glass pick${isSel ? " sel" : ""}`} onClick={() => setSelectedId(opt.id)}>
              {photoByKey.get(opt.actKey) ? (
                <img className="lk-ava lk-ava-photo" src={photoByKey.get(opt.actKey)!} alt="" loading="lazy" />
              ) : (
                <div className="lk-ava" style={{ color: stageColor(opt.stageName) }}>{initials(opt.label)}</div>
              )}
              <div className="lk-opt-main">
                <div className="poster lk-opt-name">{opt.label}</div>
                <div className="lk-opt-meta">
                  <span className="dot" style={{ background: stageColor(opt.stageName) }} />
                  {opt.stageName} · {timeInZone(new Date(opt.startMs).toISOString(), tz)}
                </div>
              </div>
              <span className="ms lk-selico" style={{ color: isSel ? "var(--accent)" : "var(--muted)" }}>
                {isSel ? "check_circle" : "radio_button_unchecked"}
              </span>
            </button>
          );
        })}

        <button className="add-btn" onClick={() => setShowAdd(true)}>
          <span className="ms" style={{ fontSize: 18 }}>add</span> {t("lockin.addArtist")}
        </button>
      </div>

      <div className="lk-foot">
        <button className="btn btn-primary lk-lock" onClick={() => lockIn(null)} disabled={!selected}>
          {selected ? t("lockin.lockInBtn", { name: selected.label }) : t("lockin.pickOne")}
        </button>
        <button
          className="lk-cut"
          aria-label="See part of this set, then leave early"
          title={split ? `See ${selected?.label} then catch ${split.target.label}` : "No early-leave fits here"}
          disabled={!split}
          onClick={() => split && lockIn(split.cutMs)}
        >
          <span className="ms" style={{ fontSize: 16 }}>content_cut</span>
        </button>
      </div>

      {showClashes && (
        <ClashesSheet t={t} snapshot={snapshot} tz={tz} onClose={() => setShowClashes(false)} />
      )}
      {showAdd && (
        <AddSheet
          t={t}
          window={{ startMs: decision.startMs, endMs: decision.endMs }}
          tz={tz}
          nearby={nearby}
          photos={photoByKey}
          onAdd={addNearby}
          onClose={() => setShowAdd(false)}
        />
      )}
    </div>
  );
}

interface Split {
  target: PlannableSet;
  cutMs: number;
}

/** The earliest reachable later option you could catch by leaving the selected set early (DEC-018). */
function feasibleSplit(selected: PlannableSet, options: PlannableSet[], travel: TravelMatrix): Split | null {
  const from = asSlot(selected);
  let best: Split | null = null;
  for (const candidate of options) {
    if (candidate.id === selected.id || candidate.startMs <= selected.startMs) continue;
    const cutMs = latestFeasibleDeparture(from, asSlot(candidate), travel);
    if (cutMs == null || cutMs <= selected.startMs) continue;
    if (!best || candidate.startMs < best.target.startMs) best = { target: candidate, cutMs };
  }
  return best;
}

function asSlot(set: PlannableSet): PlanSlot {
  return {
    setId: set.id,
    actKey: set.actKey,
    label: set.label,
    stageId: set.stageId,
    stageName: set.stageName,
    startMs: set.startMs,
    endMs: set.endMs,
    cutMs: null,
  };
}

/** Short "you gave up X (+N)" summary for the after-pick banner. */
function gaveUpText(gaveUp: string[]): string {
  if (gaveUp.length === 0) return "";
  if (gaveUp.length === 1) return gaveUp[0]!;
  if (gaveUp.length === 2) return `${gaveUp[0]} & ${gaveUp[1]}`;
  return `${gaveUp[0]}, ${gaveUp[1]} +${gaveUp.length - 2}`;
}

function GiveUpBanner({
  t,
  giveUp,
  onUndo,
  onDismiss,
}: {
  t: ReturnType<typeof useT>;
  giveUp: { picked: string; gaveUp: string[] };
  onUndo: () => void;
  onDismiss: () => void;
}): JSX.Element {
  const dropped = gaveUpText(giveUp.gaveUp);
  return (
    <div className="lk-giveup glass" role="status">
      <span className="ms lk-giveup-ico">history</span>
      <div className="lk-giveup-main">
        <div className="lk-giveup-title">{t("lockin.locked", { name: giveUp.picked })}</div>
        {dropped && <div className="lk-giveup-sub">{t("lockin.gaveUp", { name: dropped })}</div>}
      </div>
      <button className="lk-giveup-undo" onClick={onUndo}>
        <span className="ms" style={{ fontSize: 15 }}>undo</span> {t("ob.undo")}
      </button>
      <button className="ms lk-giveup-x" aria-label="Dismiss" onClick={onDismiss}>close</button>
    </div>
  );
}

function Celebration({
  t,
  slots,
  dayName,
  tz,
  giveUp,
  onUndo,
  onView,
  onPlanEdit,
  onShare,
}: {
  t: ReturnType<typeof useT>;
  slots: PlanSlot[];
  dayName: string;
  tz: string;
  giveUp: { picked: string; gaveUp: string[] } | null;
  onUndo?: () => void;
  onView: () => void;
  onPlanEdit: () => void;
  onShare: () => void;
}): JSX.Element {
  const count = slots.length;
  return (
    <div className="celebrate">
      <div className="glow-ring">
        <div className="inner">
          <span className="ms" style={{ fontSize: 56, color: "var(--accent)" }}>check</span>
        </div>
      </div>
      <div className="poster celebrate-title">{t("lockin.lockedIn")}</div>
      <div className="celebrate-sub">
        {count === 1 ? t("lockin.planSetOne", { count }) : t("lockin.planSetMany", { count })}
      </div>

      {onUndo && (
        <button className="lk-celebrate-undo" onClick={onUndo}>
          <span className="ms" style={{ fontSize: 15 }}>undo</span>
          {giveUp ? t("lockin.undoBringBack", { name: gaveUpText(giveUp.gaveUp) || giveUp.picked }) : t("lockin.undoLast")}
        </button>
      )}

      <div className="glass celebrate-card">
        <div className="label">{dayName}</div>
        <div className="celebrate-list">
          {slots.map((slot) => (
            <div key={slot.setId} className="celebrate-row">
              <span className="dot" style={{ background: stageColor(slot.stageName) }} />
              <span className="n">{slot.label}</span>
              <span className="t">{timeInZone(new Date(slot.startMs).toISOString(), tz)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="celebrate-actions">
        <button className="btn btn-primary" onClick={onView}>{t("lockin.viewMyPlan")}</button>
        <button className="btn btn-ghost" onClick={onShare}>{t("lockin.share")}</button>
      </div>
      <button className="lk-celebrate-undo" onClick={onPlanEdit}>
        <span className="ms" style={{ fontSize: 15 }}>add_circle</span>
        {t("lockin.addBreaks")}
      </button>
    </div>
  );
}

function ClashesSheet({
  t,
  snapshot,
  tz,
  onClose,
}: {
  t: ReturnType<typeof useT>;
  snapshot: ResolverSnapshot;
  tz: string;
  onClose: () => void;
}): JSX.Element {
  const windows = previewRemainingClashes(snapshot);
  return (
    <Sheet onClose={onClose} label={t("lockin.allClashes")}>
      <div className="sheet-head">
        <div className="poster sheet-title">{t("lockin.allClashes")}</div>
        <button className="ms sheet-x" onClick={onClose}>close</button>
      </div>
      <div className="sheet-body">
        {windows.length === 0 ? (
          <p className="lk-note">{t("lockin.noClashesLeft")}</p>
        ) : (
          windows.map((w, i) => (
            <div key={`${w.startMs}-${i}`} className="row">
              <div className="lk-ava" style={{ color: i === 0 ? "var(--accent)" : "var(--muted)" }}>{i + 1}</div>
              <div className="min0">
                <div className="lk-clash-row-title">
                  {timeInZone(new Date(w.startMs).toISOString(), tz)} – {timeInZone(new Date(w.endMs).toISOString(), tz)}
                </div>
                <div className="lk-opt-meta">{t("lockin.favsOverlap", { count: w.optionCount })}{i === 0 ? ` ${t("lockin.resolvingNow")}` : ""}</div>
              </div>
            </div>
          ))
        )}
        <p className="lk-note">{t("lockin.clashPreviewNote")}</p>
      </div>
    </Sheet>
  );
}

function AddSheet({
  t,
  window,
  tz,
  nearby,
  photos,
  onAdd,
  onClose,
}: {
  t: ReturnType<typeof useT>;
  window: { startMs: number; endMs: number };
  tz: string;
  nearby: PlannableSet[];
  photos: Map<string, string | null>;
  onAdd: (set: PlannableSet) => void;
  onClose: () => void;
}): JSX.Element {
  const photoByKey = photos;
  const [query, setQuery] = useState("");
  const filtered = query.trim()
    ? nearby.filter((set) => set.label.toLowerCase().includes(query.trim().toLowerCase()))
    : nearby;
  return (
    <Sheet onClose={onClose} label={t("lockin.addArtistTitle")}>
      <div className="sheet-head">
        <div className="poster sheet-title">{t("lockin.addArtistTitle")}</div>
        <button className="ms sheet-x" onClick={onClose}>close</button>
      </div>
      <div className="win-tag">
        {t("lockin.playingAround")} <b>{timeInZone(new Date(window.startMs).toISOString(), tz)} – {timeInZone(new Date(window.endMs).toISOString(), tz)}</b>
      </div>
      <div className="search">
        <span className="ms" style={{ color: "var(--muted)", fontSize: 20 }}>search</span>
        <input
          placeholder={t("lockin.searchArtist")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("lockin.searchArtist")}
        />
      </div>
      <div className="sheet-body">
        <div className="sheet-section">{t("lockin.nearbyThisTime")}</div>
        {filtered.length === 0 ? (
          <p className="lk-note">{t("lockin.noOtherActs")}</p>
        ) : (
          filtered.map((set) => (
            <div key={set.id} className="row">
              {photoByKey.get(set.actKey) ? (
                <img className="lk-ava lk-ava-photo" src={photoByKey.get(set.actKey)!} alt="" loading="lazy" />
              ) : (
                <div className="lk-ava" style={{ color: stageColor(set.stageName) }}>{initials(set.label)}</div>
              )}
              <div className="min0">
                <div className="lk-add-name">{set.label}</div>
                <div className="lk-opt-meta">
                  <span className="dot" style={{ background: stageColor(set.stageName) }} />
                  {set.stageName} · {timeInZone(new Date(set.startMs).toISOString(), tz)} – {timeInZone(new Date(set.endMs).toISOString(), tz)}
                </div>
              </div>
              <button className="addpill" onClick={() => onAdd(set)}>{t("lockin.add")}</button>
            </div>
          ))
        )}
        <p className="lk-note">{t("lockin.nearbyNote")}</p>
      </div>
    </Sheet>
  );
}
