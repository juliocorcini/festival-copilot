/**
 * Music flow (Step 03): weekend → days → swipe/grid favorites.
 *
 * Extracted from the original onboarding steps 2–4. Reached via /onboarding/music
 * after the user picks "Build my lineup" on the intent screen.
 *
 * The festival ID is resolved from the companion store / V1 store (the user already
 * selected one in /onboarding). The flow preserves every existing behavior:
 * filters, grid, swipe, undo, baseline, pular vs concluir (DEC-026/028/048).
 */
import { useCallback, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import type { PerformanceDto } from "../../data/types";
import { loadStore, useFavorites, useOnboarding } from "../../data/localStore";
import { useLineup, useResolvedFestivalId } from "../../data/useLineup";
import { cardDragStyle, swipeRelease, type SwipeOutcome } from "../../domain/swipe";
import { haptic } from "../../lib/haptics";
import { onboardingPath, safeNext, withAutoJoin } from "../../app/onboardingRedirect";
import { ArtistPhoto } from "../../ui/ArtistPhoto";
import { PHOTO_WIDTH } from "../../lib/photo";
import { usePhotoPrefetch } from "../../lib/usePhotoPrefetch";
import type { ReactNode } from "react";
import { festivalDayIdByPerformanceId } from "../../domain/festivalDay";
import { uniqueActs, type Act } from "../../domain/lineup";
import { dayProgressAt, groupActsByDay, type DayProgress } from "../../domain/onboardingDays";
import { daysForWeekends, weekendDates, type DayInfo } from "../../lib/festival";
import { stageColor } from "../../lib/format";
import { ErrorState, LoadingState } from "../../ui/states";
import { useT } from "../../i18n";
import { useEditionProgress } from "../../data/companionStore";

const TOTAL_STEPS = 3; // weekend, days, pick (no festival step here)

export function MusicFlowScreen(): JSX.Element {
  const festivalId = useResolvedFestivalId();
  const [params] = useSearchParams();
  if (!festivalId) return <Navigate to="/onboarding" replace />;
  if (params.get("edition") && params.get("edition") !== festivalId) {
    return <Navigate to={onboardingPath("music", festivalId, params.get("next"))} replace />;
  }
  return <EditionMusicFlow key={festivalId} festivalId={festivalId} />;
}

function EditionMusicFlow({ festivalId }: { festivalId: string }): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { save: saveOnboarding } = useOnboarding();

  const { status, lineup, error, reload } = useLineup(festivalId);
  const favorites = useFavorites(festivalId ?? undefined);
  const { setMusic, setChoices } = useEditionProgress(festivalId);

  // P2: "Discover more artists" mode — skip weekend/day steps, show only unfavorited acts.
  const isDiscover = searchParams.get("discover") === "1";

  const [step, setStep] = useState(isDiscover ? 3 : 1); // 1=weekend, 2=days, 3=pick
  const [weekendChoice, setWeekendChoice] = useState<string | "both" | null>(() => {
    const saved = loadStore().onboarding;
    if (saved?.festivalId !== festivalId || !saved.weekendIds.length) return null;
    return saved.weekendIds.length > 1 ? "both" : saved.weekendIds[0]!;
  });
  const [selectedDays, setSelectedDays] = useState<Set<string> | null>(() => {
    const saved = loadStore().onboarding;
    return saved?.festivalId === festivalId && saved.dayKeys.length ? new Set(saved.dayKeys) : null;
  });
  const [swipeIndex, setSwipeIndex] = useState(0);
  const [swipeHistory, setSwipeHistory] = useState<{ index: number; favoritedActKey: string | null }[]>([]);
  const [pickMode, setPickMode] = useState<"swipe" | "grid">("swipe");

  const weekends = lineup?.weekends ?? [];
  const effectiveWeekend = weekendChoice ?? weekends[0]?.id ?? null;
  const weekendIds = useMemo(() => {
    if (!lineup) return [];
    if (effectiveWeekend === "both" || effectiveWeekend === null) return weekends.map((w) => w.id);
    return [effectiveWeekend];
  }, [lineup, effectiveWeekend, weekends]);

  const days = useMemo(() => (lineup ? daysForWeekends(lineup, weekendIds) : []), [lineup, weekendIds]);
  const activeDayKeys = selectedDays ?? new Set(days.map((d) => d.key));

  const dayIdByPerf = useMemo(() => {
    if (!lineup) return new Map<string, string>();
    const scope = new Set(weekendIds);
    const scoped = weekendIds.length === 0
      ? lineup.performances
      : lineup.performances.filter((p) => !p.weekendId || scope.has(p.weekendId));
    return festivalDayIdByPerformanceId(scoped);
  }, [lineup, weekendIds]);
  const dayOf = useCallback((p: PerformanceDto): string | null => dayIdByPerf.get(p.id) ?? p.day, [dayIdByPerf]);

  const acts = useMemo(() => {
    if (!lineup) return [];
    const filtered = lineup.performances.filter((p) => {
      const inWeekend = weekendIds.length === 0 || !p.weekendId || weekendIds.includes(p.weekendId);
      const resolvedDay = dayOf(p);
      const inDay = !resolvedDay || activeDayKeys.has(resolvedDay);
      return inWeekend && inDay;
    });
    return uniqueActs(filtered, { dayOf });
  }, [lineup, weekendIds, activeDayKeys, dayOf]);

  // P2/SA2: In discover mode, freeze the unfavorited queue once acts are available.
  // A ref stops the deck from shrinking when favorites change mid-swipe (index skips / broken undo).
  // Re-freezes only on a full remount (navigate away and back, or reload).
  const discoverQueueRef = useRef<Act[] | null>(null);
  if (isDiscover && discoverQueueRef.current === null && acts.length > 0) {
    discoverQueueRef.current = acts.filter((a) => !favorites.isFavorite(a.actKey));
  }
  const discoverActs = isDiscover ? (discoverQueueRef.current ?? []) : acts;

  const dayOrder = useMemo(() => days.filter((d) => activeDayKeys.has(d.key)), [days, activeDayKeys]);
  const { orderedActs, groups } = useMemo(
    () => groupActsByDay(isDiscover ? discoverActs : acts, dayOrder.map((d) => d.key)),
    [acts, discoverActs, isDiscover, dayOrder],
  );

  const prefetchUrls = useMemo(() => orderedActs.map((a) => a.imageUrl), [orderedActs]);
  usePhotoPrefetch(prefetchUrls, swipeIndex, PHOTO_WIDTH.card);

  // Loading / error states.
  if (status === "loading" || status === "idle") return <div className="ob"><LoadingState /></div>;
  if (status === "error" || !lineup) {
    return <div className="ob"><ErrorState message={error ?? "Could not load."} onRetry={reload} /></div>;
  }

  // Resolve a genuine deep link captured before onboarding (e.g. /j/:token).
  // safeNext rejects stale root "/" — only real deep links propagate.
  const rawNext = searchParams.get("next");
  const deepLink = safeNext(rawNext);

  const finish = (): void => {
    if (isDiscover) {
      // P2: return to lineup after discovering new artists.
      navigate("/lineup", { replace: true });
      return;
    }
    const seenActKeys = uniqueActs(lineup.performances).map((a) => a.actKey);
    const choices = {
      festivalId,
      weekendIds,
      dayKeys: [...activeDayKeys],
      completed: true,
      seenActKeys,
    };
    saveOnboarding(choices);
    setChoices(choices);
    setMusic("completed");
    // Resume the deep link if one exists; otherwise go to home (plan view).
    navigate(deepLink ? withAutoJoin(deepLink) : "/", { replace: true });
  };

  const next = (): void => setStep((s) => Math.min(s + 1, weekends.length <= 1 ? TOTAL_STEPS - 1 : TOTAL_STEPS));
  const back = (): void => {
    if (isDiscover) {
      // P2: back from discover → return to lineup.
      navigate("/lineup", { replace: true });
      return;
    }
    if (step === 1) {
      // Back from weekend step → go back to intent screen, preserving any deep link.
      navigate(onboardingPath("start", festivalId, rawNext), { replace: true });
      return;
    }
    setStep((s) => Math.max(s - 1, 1));
  };

  const pickToggle: ReactNode = (
    <div className="pick-toggle" role="tablist" aria-label="How do you want to pick?">
      <button
        type="button"
        role="tab"
        aria-selected={pickMode === "swipe"}
        className={`pt-seg${pickMode === "swipe" ? " on" : ""}`}
        onClick={() => setPickMode("swipe")}
      >
        <span className="ms">style</span> {t("ob.swipe")}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={pickMode === "grid"}
        className={`pt-seg${pickMode === "grid" ? " on" : ""}`}
        onClick={() => setPickMode("grid")}
      >
        <span className="ms">grid_view</span> {t("ob.grid")}
      </button>
    </div>
  );

  const toggleDay = (key: string): void => {
    const base = selectedDays ?? new Set(days.map((d) => d.key));
    const nextSet = new Set(base);
    if (nextSet.has(key)) nextSet.delete(key);
    else nextSet.add(key);
    setSelectedDays(nextSet);
  };

  const currentAct = orderedActs[swipeIndex];
  const dayProgress = dayProgressAt(groups, swipeIndex);
  const dayLabel = dayProgress ? dayOrder[dayProgress.dayIndex]?.weekdayLong ?? "" : "";
  const gridSections = groups.map((g) => ({
    label: dayOrder[g.dayIndex]?.weekdayLong ?? "More",
    dateLabel: dayOrder[g.dayIndex]?.dateLabel ?? "",
    acts: orderedActs.slice(g.start, g.start + g.count),
  }));
  const swipe = (keep: boolean): void => {
    let favoritedActKey: string | null = null;
    if (keep && currentAct && !favorites.isFavorite(currentAct.actKey)) {
      favorites.toggle(currentAct.actKey);
      favoritedActKey = currentAct.actKey;
    }
    setSwipeHistory((h) => [...h, { index: swipeIndex, favoritedActKey }]);
    setSwipeIndex((i) => i + 1);
  };
  const undoSwipe = (): void => {
    if (swipeHistory.length === 0) return;
    const last = swipeHistory[swipeHistory.length - 1]!;
    if (last.favoritedActKey && favorites.isFavorite(last.favoritedActKey)) favorites.toggle(last.favoritedActKey);
    setSwipeIndex(last.index);
    setSwipeHistory((h) => h.slice(0, -1));
  };

  // For single-weekend editions, skip the weekend step (LEIA: "dispensar escolha redundante").
  const skipWeekend = weekends.length <= 1;
  const adjustedTotal = isDiscover ? 1 : skipWeekend ? TOTAL_STEPS - 1 : TOTAL_STEPS;
  const adjustedStep = isDiscover ? 1 : step;
  const showDays = !isDiscover && step === (skipWeekend ? 1 : 2);
  const showPick = isDiscover || step === (skipWeekend ? 2 : 3);

  return (
    <div className="ob">
      <div className="ob-top">
        <button className="ob-back ms" onClick={back} style={{ visibility: "visible" }}>
          arrow_back
        </button>
        <div className="ob-dots">
          {Array.from({ length: adjustedTotal }, (_, i) => (
            <span key={i} className={`sd${i + 1 === adjustedStep ? " on" : ""}`} />
          ))}
        </div>
        <button className="ob-skip" onClick={finish}>
          {showPick ? t("ob.done") : t("ob.skip")}
        </button>
      </div>

      {!isDiscover && !skipWeekend && step === 1 && (
        <StepWeekend
          t={t}
          weekends={weekends}
          choice={effectiveWeekend}
          onChoose={(id) => { setWeekendChoice(id); setSelectedDays(null); }}
          onNext={next}
        />
      )}
      {showDays && (
        <StepDays t={t} days={days} isSelected={(k) => activeDayKeys.has(k)} onToggle={toggleDay} onNext={next} />
      )}
      {showPick &&
        (pickMode === "grid" ? (
          <StepGrid
            t={t}
            sections={gridSections}
            favoritesCount={favorites.count}
            isFavorite={favorites.isFavorite}
            onToggle={favorites.toggle}
            stageNameOf={(a) => stageNameFor(lineup, a)}
            onFinish={finish}
            modeToggle={pickToggle}
          />
        ) : (
          <StepSwipe
            t={t}
            act={currentAct}
            total={orderedActs.length}
            favoritesCount={favorites.count}
            stageName={currentAct ? stageNameFor(lineup, currentAct) : ""}
            dayTag={currentAct ? dayTag(currentAct, days, t) : ""}
            dayProgress={dayProgress}
            dayLabel={dayLabel}
            canUndo={swipeHistory.length > 0}
            onUndo={undoSwipe}
            onSwipe={swipe}
            onFinish={finish}
            modeToggle={pickToggle}
          />
        ))}
    </div>
  );
}

// ── Shared helpers ────────────────────────────────────────────────────────────

function stageNameFor(lineup: ReturnType<typeof useLineup>["lineup"], act: Act): string {
  const id = act.stageIds[0];
  return lineup?.stages.find((s) => s.id === id)?.name ?? "";
}

function dayTag(act: Act, days: DayInfo[], t: ReturnType<typeof useT>): string {
  const labels = act.days.map((key) => days.find((d) => d.key === key)?.weekdayShort ?? key);
  if (labels.length === 0) return "";
  if (labels.length === 1) return labels[0]!;
  return t("ob.plays", { days: labels.join(" + ") });
}

// ── Step components (extracted from OnboardingScreen) ─────────────────────────

function StepWeekend({
  t,
  weekends,
  choice,
  onChoose,
  onNext,
}: {
  t: ReturnType<typeof useT>;
  weekends: { id: string; name: string; startDate: string | null; endDate: string | null }[];
  choice: string | "both" | null;
  onChoose: (id: string | "both") => void;
  onNext: () => void;
}): JSX.Element {
  return (
    <>
      <div className="ob-body">
        <div className="ob-head">
          <h1>{t("ob.whichWeekend")}</h1>
          <p>{t("ob.weekendSub")}</p>
        </div>
        <div className="ob-options">
          {weekends.map((w) => (
            <button key={w.id} className={`opt${choice === w.id ? " sel" : ""}`} onClick={() => onChoose(w.id)}>
              <span className="opt-main">
                <span className="opt-title">{w.name}</span>
                <span className="opt-sub">{weekendDates(w) || t("ob.datesTba")}</span>
              </span>
              <span className="ms check">check_circle</span>
            </button>
          ))}
          {weekends.length > 1 && (
            <button className={`opt${choice === "both" ? " sel" : ""}`} onClick={() => onChoose("both")}>
              <span className="opt-main">
                <span className="opt-title">{t("ob.bothWeekends")}</span>
                <span className="opt-sub">{t("ob.bothSub")}</span>
              </span>
              <span className="ms check">check_circle</span>
            </button>
          )}
        </div>
      </div>
      <div className="ob-foot">
        <button className="btn btn-primary" onClick={onNext}>{t("ob.continue")}</button>
      </div>
    </>
  );
}

function StepDays({
  t,
  days,
  isSelected,
  onToggle,
  onNext,
}: {
  t: ReturnType<typeof useT>;
  days: DayInfo[];
  isSelected: (key: string) => boolean;
  onToggle: (key: string) => void;
  onNext: () => void;
}): JSX.Element {
  return (
    <>
      <div className="ob-body">
        <div className="ob-head">
          <h1>{t("ob.whichDays")}</h1>
          <p>{t("ob.daysSub")}</p>
        </div>
        <div className="ob-options">
          {days.map((d) => (
            <button key={d.key} className={`opt${isSelected(d.key) ? " sel" : ""}`} onClick={() => onToggle(d.key)}>
              <span className="opt-main">
                <span className="opt-title">{d.weekdayLong}</span>
                <span className="opt-sub">{d.dateLabel}</span>
              </span>
              <span className="ms check">check_circle</span>
            </button>
          ))}
        </div>
      </div>
      <div className="ob-foot">
        <button className="btn btn-primary" onClick={onNext}>{t("ob.startPicking")}</button>
      </div>
    </>
  );
}

function StepSwipe({
  t,
  act,
  total,
  favoritesCount,
  stageName,
  dayTag: dayTagText,
  dayProgress,
  dayLabel,
  canUndo,
  onUndo,
  onSwipe,
  onFinish,
  modeToggle,
}: {
  t: ReturnType<typeof useT>;
  act: Act | undefined;
  total: number;
  favoritesCount: number;
  stageName: string;
  dayTag: string;
  dayProgress: DayProgress | null;
  dayLabel: string;
  canUndo: boolean;
  onUndo: () => void;
  onSwipe: (keep: boolean) => void;
  onFinish: () => void;
  modeToggle: ReactNode;
}): JSX.Element {
  const progress = dayProgress?.pct ?? 100;
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [flyOut, setFlyOut] = useState<SwipeOutcome>(null);
  const [hasDragged, setHasDragged] = useState(false);
  const startX = useRef(0);
  const lastX = useRef(0);
  const lastT = useRef(0);
  const velocity = useRef(0);
  const committing = useRef(false);

  const commit = (outcome: Exclude<SwipeOutcome, null>): void => {
    if (committing.current) return;
    committing.current = true;
    haptic(outcome === "keep" ? "success" : "warning");
    setFlyOut(outcome);
    window.setTimeout(() => {
      onSwipe(outcome === "keep");
      setDx(0);
      setFlyOut(null);
      committing.current = false;
    }, 190);
  };

  const onPointerDown = (e: ReactPointerEvent): void => {
    if (committing.current) return;
    setHasDragged(true);
    setDragging(true);
    startX.current = e.clientX;
    lastX.current = e.clientX;
    lastT.current = e.timeStamp;
    velocity.current = 0;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent): void => {
    if (!dragging) return;
    const dt = e.timeStamp - lastT.current;
    if (dt > 0) velocity.current = (e.clientX - lastX.current) / dt;
    lastX.current = e.clientX;
    lastT.current = e.timeStamp;
    setDx(e.clientX - startX.current);
  };
  const onPointerUp = (): void => {
    if (!dragging) return;
    setDragging(false);
    const outcome = swipeRelease(dx, velocity.current);
    if (outcome) commit(outcome);
    else setDx(0);
  };

  if (!act) {
    return (
      <>
        <div className="ob-body">
          {modeToggle}
          <div className="state" style={{ margin: "auto 0" }}>
            <span className="ms">celebration</span>
            <h2>{t("ob.thatsEveryone")}</h2>
            <p>{favoritesCount === 1
              ? t("ob.favsSavedOne", { count: favoritesCount })
              : t("ob.favsSavedMany", { count: favoritesCount })}</p>
            {canUndo && (
              <button className="swipe-undo" onClick={onUndo}>
                <span className="ms" style={{ fontSize: 16 }}>undo</span> {t("ob.backToLast")}
              </button>
            )}
          </div>
        </div>
        <div className="ob-foot">
          <button className="btn btn-primary" onClick={onFinish}>{t("ob.seeMyPlan")}</button>
        </div>
      </>
    );
  }

  const drag = cardDragStyle(dx);
  const cardClass = `art-card${dragging ? " dragging" : ""}${flyOut ? ` flying-${flyOut}` : ""}`;

  return (
    <>
      <div className="ob-body is-swipe">
        {modeToggle}
        <div className="swipe-head">
          <div className="swipe-head-top">
            <div className="count">
              {dayProgress
                ? t("ob.dayProgress", { ordinal: dayProgress.ordinal, total: dayProgress.totalDays, pct: dayProgress.pct })
                : t("ob.actsCount", { count: total })}
            </div>
            <button className="swipe-undo sm" onClick={onUndo} disabled={!canUndo} aria-label="Undo last swipe">
              <span className="ms" style={{ fontSize: 15 }}>undo</span> {t("ob.undo")}
            </button>
          </div>
          <div className="swipe-bar"><div style={{ width: `${progress}%` }} /></div>
          {dayProgress && (
            <div className="swipe-day">
              {dayLabel ? `${dayLabel} · ` : ""}
              {Math.min(dayProgress.withinDay + 1, dayProgress.dayCount)} of {dayProgress.dayCount}
            </div>
          )}
        </div>
        <div className="swipe-q">
          <div className="q">{t("ob.wouldYouSee")}</div>
          <div className="hint">{t("ob.pickHint")}</div>
        </div>
        <div className="swipe-stage">
          <div
            className={cardClass}
            style={flyOut ? undefined : { transform: dx ? drag.transform : undefined }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <ArtistPhoto src={act.imageUrl} name={act.label} width={PHOTO_WIDTH.card} className="art-card-photo" />
            <div className="art-glow" />
            <div className="art-card-scrim" />
            <span className="swipe-stamp keep" style={{ opacity: drag.keepOpacity }} aria-hidden="true">{t("ob.keep")}</span>
            <span className="swipe-stamp skip" style={{ opacity: drag.skipOpacity }} aria-hidden="true">{t("ob.skipCard")}</span>
            <div className="art-inner">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span className="art-stage">
                  <span className="dot" style={{ background: stageColor(stageName) }} /> {stageName.toUpperCase()}
                </span>
                {dayTagText && <span className="art-day">{dayTagText}</span>}
              </div>
              <div className="art-caption">
                {!hasDragged && (
                  <div className="swipe-cue" aria-hidden="true">
                    <span className="ms">swipe</span> {t("ob.swipeCue")}
                  </div>
                )}
                <div className="art-name">{act.label}</div>
                {act.days.length > 1 && (
                  <div className="art-note">{t("ob.shownOnce", { count: act.days.length })}</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="swipe-actions">
        <button className="nah" data-haptic="warning" onClick={() => onSwipe(false)}>{t("ob.nah")}</button>
        <button className="yes" data-haptic="success" onClick={() => onSwipe(true)}>{t("ob.idSeeThis")}</button>
      </div>
    </>
  );
}

function StepGrid({
  t,
  sections,
  favoritesCount,
  isFavorite,
  onToggle,
  stageNameOf,
  onFinish,
  modeToggle,
}: {
  t: ReturnType<typeof useT>;
  sections: { label: string; dateLabel: string; acts: Act[] }[];
  favoritesCount: number;
  isFavorite: (actKey: string) => boolean;
  onToggle: (actKey: string) => void;
  stageNameOf: (act: Act) => string;
  onFinish: () => void;
  modeToggle: ReactNode;
}): JSX.Element {
  const total = sections.reduce((n, s) => n + s.acts.length, 0);
  return (
    <>
      <div className="ob-body ob-grid-body">
        {modeToggle}
        <div className="swipe-q">
          <div className="q">{t("ob.tapEveryone")}</div>
          <div className="hint">
            {t("ob.pickHint")}
            {favoritesCount > 0 ? ` ${t("ob.gridSaved", { count: favoritesCount })}` : ""}
          </div>
        </div>
        {sections.map((section, si) => (
          <section key={`${section.label}-${si}`} className="ob-grid-section">
            <div className="ob-grid-dayhead">
              <span className="ob-grid-dayname">{section.label}</span>
              {section.dateLabel && <span className="ob-grid-daydate">{section.dateLabel}</span>}
            </div>
            <div className="ob-grid">
              {section.acts.map((act) => {
                const on = isFavorite(act.actKey);
                const stage = stageNameOf(act);
                return (
                  <button
                    key={act.actKey}
                    type="button"
                    className={`gcard${on ? " on" : ""}`}
                    onClick={() => onToggle(act.actKey)}
                    aria-pressed={on}
                    aria-label={`${on ? "Remove" : "Add"} ${act.label}`}
                  >
                    <ArtistPhoto src={act.imageUrl} name={act.label} width={PHOTO_WIDTH.grid} className="gcard-photo" />
                    <span className="gcard-heart ms" aria-hidden="true">{on ? "favorite" : "favorite_border"}</span>
                    <span className="gcard-meta">
                      <span className="gcard-name">{act.label}</span>
                      {stage && (
                        <span className="gcard-sub">
                          <span className="dot" style={{ background: stageColor(stage) }} /> {stage}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        {total === 0 && (
          <div className="state">
            <span className="ms">search_off</span>
            <p>{t("ob.noArtists")}</p>
          </div>
        )}
      </div>
      <div className="ob-foot">
        <button className="btn btn-primary" onClick={onFinish}>{t("ob.seeMyPlan")}</button>
      </div>
    </>
  );
}
