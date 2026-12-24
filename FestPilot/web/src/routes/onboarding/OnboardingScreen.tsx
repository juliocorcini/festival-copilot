/**
 * Onboarding (#17): festival → weekend → days → swipe favorites. Selections persist locally
 * (DEC-041). Favoriting is by act/person (DEC-026/028) and an act shown once even across days.
 *
 * Step 01: festival discovery is explicit — the screen fetches the festival list itself and
 * passes the confirmed ID to `useLineup(festivalId)`. The global legacy shim is NOT used here;
 * this screen is the entry point where the user first selects a festival.
 */
import { useCallback, useEffect as useEffectReact, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { FestivalDto, PerformanceDto } from "../../data/types";
import { api } from "../../data/api";
import { useFavorites, useOnboarding, useProfile } from "../../data/localStore";
import { useIdentity } from "../../data/identity";
import { useLineup } from "../../data/useLineup";
import { isValidEmail } from "../../lib/validate";
import { cardDragStyle, swipeRelease, type SwipeOutcome } from "../../domain/swipe";
import { haptic } from "../../lib/haptics";
import { resolveOnboardingNext } from "../../app/onboardingRedirect";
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

const TOTAL_STEPS = 4;

export function OnboardingScreen(): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const onboarding = useOnboarding();
  const { profile, save: saveProfile } = useProfile();
  const identity = useIdentity();

  // Festival discovery: fetch the list first (lightweight), then load the lineup with an explicit ID.
  // The user confirms the festival in step 1 — the selection is never implicit or order-dependent.
  const [festivals, setFestivals] = useState<FestivalDto[]>([]);
  const [discoveredId, setDiscoveredId] = useState<string | null>(null);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  useEffectReact(() => {
    let cancelled = false;
    api.listFestivals()
      .then((list) => {
        if (cancelled) return;
        setFestivals(list);
        if (list.length === 1) setDiscoveredId(list[0].id);
      })
      .catch((err) => {
        if (!cancelled) setDiscoveryError(err instanceof Error ? err.message : String(err));
      });
    return () => { cancelled = true; };
  }, []);

  const { status, lineup, error, reload } = useLineup(discoveredId);
  const festivalId = lineup?.festival.id ?? discoveredId;
  // Festival name now comes from the festivals list inside StepFestival directly.
  const favorites = useFavorites(festivalId ?? undefined);

  const [step, setStep] = useState(1);
  const [weekendChoice, setWeekendChoice] = useState<string | "both" | null>(null);
  const [selectedDays, setSelectedDays] = useState<Set<string> | null>(null);
  const [swipeIndex, setSwipeIndex] = useState(0);
  // Undo last swipe: remember the index we were at and whether THAT swipe newly favorited the act
  // (so undo only un-favorites picks this swipe created, never pre-existing favorites).
  const [swipeHistory, setSwipeHistory] = useState<{ index: number; favoritedActKey: string | null }[]>([]);
  // How to pick favorites (R5.2): the swipe deck, or a 2-col photo grid. Both write the same store.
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

  // Resolve each act's day through the derived festival-day blocks (DEC-048), so the day filter and
  // the day tag match the timetable instead of trusting the occasionally mis-tagged source label.
  const dayIdByPerf = useMemo(() => {
    if (!lineup) return new Map<string, string>();
    const scope = new Set(weekendIds);
    const scoped =
      weekendIds.length === 0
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

  // Per-day grouping (R5.3, DEC-048): order acts into contiguous festival-day blocks so the swipe
  // deck advances day by day with per-day progress, and the grid shows a section per day. Each act
  // still appears once, under the earliest day it plays (DEC-026/028).
  const dayOrder = useMemo(() => days.filter((d) => activeDayKeys.has(d.key)), [days, activeDayKeys]);
  const { orderedActs, groups } = useMemo(
    () => groupActsByDay(acts, dayOrder.map((d) => d.key)),
    [acts, dayOrder]
  );

  // Prefetch photos ahead of the current swipe card (IMG-3): the first batch warms early (while the
  // user is still on the festival/day steps, since swipeIndex starts at 0), and the window follows
  // the deck — so each next card's image is already decoded and undo never re-fetches.
  const prefetchUrls = useMemo(() => orderedActs.map((a) => a.imageUrl), [orderedActs]);
  usePhotoPrefetch(prefetchUrls, swipeIndex, PHOTO_WIDTH.card);

  // First run: capture a lightweight identity (name required, email optional) before the picker
  // (DEC-060). Persist locally and best-effort sync to the server for admin metrics — never block
  // the user on the network. The lineup keeps loading in the background meanwhile.
  const saveIdentity = (name: string, email: string): void => {
    saveProfile({ name, ...(email ? { email } : {}) });
    void identity
      .ensure()
      .then(() => identity.updateProfile({ displayName: name, ...(email ? { email } : {}) }))
      .catch(() => undefined);
  };

  if (!profile?.name) {
    return (
      <div className="ob">
        <StepIdentity t={t} onDone={saveIdentity} />
      </div>
    );
  }

  // Festival discovery: show loading while fetching the festival list; show error if it fails.
  if (festivals.length === 0 && !discoveryError) return <div className="ob"><LoadingState /></div>;
  if (discoveryError) {
    return <div className="ob"><ErrorState message={discoveryError} onRetry={() => window.location.reload()} /></div>;
  }

  // Steps 2+ need the full lineup — wait until it loads.
  if (step >= 2 && (status === "loading" || status === "idle")) return <div className="ob"><LoadingState /></div>;
  if (step >= 2 && (status === "error" || !lineup)) {
    return <div className="ob"><ErrorState message={error ?? "Could not load."} onRetry={reload} /></div>;
  }

  const finish = (): void => {
    if (!lineup) return;
    // Capture the full festival's act keys as the baseline for the R4.3 "lineup updated" prompt:
    // any acts added (or favorited acts later pulled) after this point will surface a revisit nudge.
    const seenActKeys = uniqueActs(lineup.performances).map((a) => a.actKey);
    onboarding.save({
      festivalId: lineup.festival.id,
      weekendIds,
      dayKeys: [...activeDayKeys],
      completed: true,
      seenActKeys,
    });
    // Resume a deep link captured before onboarding (e.g. a squad invite), auto-joining when it's an
    // invite path; otherwise land on home (DEC-041).
    navigate(resolveOnboardingNext(searchParams.get("next")), { replace: true });
  };

  const next = (): void => setStep((s) => Math.min(s + 1, TOTAL_STEPS));
  const back = (): void => setStep((s) => Math.max(s - 1, 1));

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

  return (
    <div className="ob">
      <div className="ob-top">
        <button className="ob-back ms" onClick={back} style={{ visibility: step > 1 ? "visible" : "hidden" }}>
          arrow_back
        </button>
        <div className="ob-dots">
          {Array.from({ length: TOTAL_STEPS }, (_, i) => (
            <span key={i} className={`sd${i + 1 === step ? " on" : ""}`} />
          ))}
        </div>
        <button className="ob-skip" onClick={finish}>
          {step === TOTAL_STEPS ? t("ob.done") : t("ob.skip")}
        </button>
      </div>

      {step === 1 && (
        <StepFestival
          t={t}
          festivals={festivals}
          selectedId={discoveredId}
          onSelect={setDiscoveredId}
          onNext={next}
        />
      )}
      {step === 2 && (
        <StepWeekend
          t={t}
          weekends={weekends}
          choice={effectiveWeekend}
          onChoose={(id) => {
            setWeekendChoice(id);
            setSelectedDays(null);
          }}
          onNext={next}
        />
      )}
      {step === 3 && (
        <StepDays t={t} days={days} isSelected={(k) => activeDayKeys.has(k)} onToggle={toggleDay} onNext={next} />
      )}
      {step === 4 &&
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

function StepIdentity({ t, onDone }: { t: ReturnType<typeof useT>; onDone: (name: string, email: string) => void }): JSX.Element {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const emailOk = email.trim() === "" || isValidEmail(email);
  const canStart = name.trim().length >= 2 && emailOk;

  const submit = (): void => {
    if (canStart) onDone(name.trim(), email.trim());
  };

  return (
    <>
      <div className="ob-body">
        <div className="ob-head ob-id-head">
          <div className="label">{t("ob.welcome")}</div>
          <h1>{t("ob.whatName")}</h1>
          <p>{t("ob.nameSub")}</p>
        </div>

        <label className="label" htmlFor="ob-name">{t("ob.nameLabel")}</label>
        <input
          id="ob-name"
          className="field"
          value={name}
          maxLength={40}
          placeholder={t("ob.namePlaceholder")}
          autoComplete="given-name"
          autoFocus
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />

        <label className="label ob-id-emaillabel" htmlFor="ob-email">
          {t("ob.emailLabel")} <span className="ob-id-opt">{t("ob.emailOptional")}</span>
        </label>
        <input
          id="ob-email"
          className="field"
          type="email"
          inputMode="email"
          value={email}
          maxLength={120}
          placeholder="you@email.com"
          autoComplete="email"
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
        {!emailOk && <div className="ob-suggest-err">{t("ob.emailError")}</div>}
        <p className="ob-id-note">{t("ob.emailNote")}</p>
      </div>
      <div className="ob-foot">
        <button className="btn btn-primary" onClick={submit} disabled={!canStart}>{t("ob.letsGo")}</button>
      </div>
    </>
  );
}

function StepFestival({
  t,
  festivals,
  selectedId,
  onSelect,
  onNext,
}: {
  t: ReturnType<typeof useT>;
  festivals: FestivalDto[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNext: () => void;
}): JSX.Element {
  const [suggesting, setSuggesting] = useState(false);
  const [value, setValue] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const submit = (): void => {
    const trimmed = value.trim();
    if (trimmed.length < 2 || state === "sending") return;
    setState("sending");
    api
      .suggestFestival(trimmed)
      .then(() => setState("sent"))
      .catch(() => setState("error"));
  };

  return (
    <>
      <div className="ob-body">
        <div className="ob-head">
          <div className="label">{t("ob.stepN", { n: 1, total: TOTAL_STEPS })}</div>
          <h1>{t("ob.whichFestival")}</h1>
        </div>
        <div className="ob-options">
          {festivals.map((f) => (
            <button
              key={f.id}
              className={`opt${f.id === selectedId ? " sel" : ""}`}
              onClick={() => onSelect(f.id)}
            >
              <span className="opt-ico ob-fest-ico">
                <span className="ms">festival</span>
              </span>
              <span className="opt-main">
                <span className="opt-title">{f.name}</span>
              </span>
              <span className="ms check">check_circle</span>
            </button>
          ))}

          {!suggesting ? (
            <button className="opt" onClick={() => setSuggesting(true)}>
              <span className="opt-ico ob-suggest-ico">
                <span className="ms ob-suggest-ico-ms">add</span>
              </span>
              <span className="opt-main">
                <span className="opt-title ob-suggest-title">{t("ob.suggestFestival")}</span>
                <span className="opt-sub">{t("ob.suggestSub")}</span>
              </span>
            </button>
          ) : state === "sent" ? (
            <div className="ob-suggest-done">
              <span className="ms">check_circle</span>
              <span>{t("ob.suggestThanks", { name: value.trim() })}</span>
            </div>
          ) : (
            <div className="ob-suggest">
              <input
                className="ob-suggest-input"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  if (state === "error") setState("idle");
                }}
                onKeyDown={(e) => e.key === "Enter" && submit()}
                placeholder={t("ob.suggestPlaceholder")}
                aria-label={t("ob.suggestPlaceholder")}
                maxLength={80}
                autoFocus
              />
              <button
                className="ob-suggest-send"
                type="button"
                disabled={value.trim().length < 2 || state === "sending"}
                onClick={submit}
              >
                {state === "sending" ? t("ob.suggestSending") : t("ob.suggestSend")}
              </button>
              {state === "error" && <div className="ob-suggest-err">{t("ob.suggestError")}</div>}
            </div>
          )}
        </div>
      </div>
      <div className="ob-foot">
        <button className="btn btn-primary" disabled={!selectedId} onClick={onNext}>{t("ob.continue")}</button>
      </div>
    </>
  );
}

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
          <div className="label">{t("ob.stepN", { n: 2, total: TOTAL_STEPS })}</div>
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
          <div className="label">{t("ob.stepN", { n: 3, total: TOTAL_STEPS })}</div>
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

  // Real drag gesture (R5.1): right = keep, left = skip; the buttons stay as an explicit fallback.
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [flyOut, setFlyOut] = useState<SwipeOutcome>(null);
  const [hasDragged, setHasDragged] = useState(false);
  const startX = useRef(0);
  // Velocity sampling for flick-to-commit: last pointer x + timestamp, and the latest px/ms speed.
  const lastX = useRef(0);
  const lastT = useRef(0);
  const velocity = useRef(0);
  const committing = useRef(false);

  const commit = (outcome: Exclude<SwipeOutcome, null>): void => {
    if (committing.current) return;
    committing.current = true;
    // Distinct buzz per outcome (DEC: onboarding feedback): "I'll see this" = a rich success triple,
    // "skip" = a heavier discard pulse — so the hand knows the result without looking.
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
            <p>{favoritesCount === 1 ? t("ob.favsSavedOne", { count: favoritesCount }) : t("ob.favsSavedMany", { count: favoritesCount })}</p>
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
            <button
              className="swipe-undo sm"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo last swipe"
            >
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
              <div>
                <div className="art-name">{act.label}</div>
                {act.days.length > 1 && (
                  <div className="art-note">{t("ob.shownOnce", { count: act.days.length })}</div>
                )}
              </div>
            </div>
          </div>
          {!hasDragged && (
            <div className="swipe-cue" aria-hidden="true">
              <span className="ms">swipe</span> {t("ob.swipeCue")}
            </div>
          )}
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
