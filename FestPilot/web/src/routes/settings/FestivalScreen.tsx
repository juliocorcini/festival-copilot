/**
 * Festival & weekend settings (DEC-048 + Step 02 edition switch).
 *
 * Two sections:
 * 1. **Edition selector** — lists all available festivals from the API; the user taps
 *    to switch the active edition. On switch the companion store saves the outgoing
 *    edition's progress, activates the new one, and V1 onboarding is re-pointed so
 *    the whole app scopes to the new festival.
 * 2. **Weekend & day picker** — same as before: scope the active festival's view to
 *    specific weekends and days. Applies on tap (no Save button).
 */
import { useEffect, useMemo, useState } from "react";
import { StackHeader } from "../../app/StackHeader";
import { useLineup } from "../../data/useLineup";
import { useOnboarding } from "../../data/localStore";
import { daysForWeekends, weekendDates, type DayInfo } from "../../lib/festival";
import { useT } from "../../i18n";
import { ErrorState, LoadingState } from "../../ui/states";
import { api } from "../../data/api";
import type { FestivalDto } from "../../data/types";
import {
  useActiveEdition,
  loadCompanionStore,
  saveCompanionStore,
  switchEdition,
} from "../../data/companionStore";
import { resolvePersistedFestivalId } from "../../data/lineupCache";
import { loadStore } from "../../data/localStore";

type WeekendChoice = string | "both";

export function FestivalScreen(): JSX.Element {
  const t = useT();
  const { onboarding, save } = useOnboarding();
  const { switchTo } = useActiveEdition();

  // Discover the persisted festival ID for the lineup hook.
  const currentFestivalId = resolvePersistedFestivalId();
  const { status, lineup, error, reload } = useLineup(currentFestivalId);

  // Fetch all festivals for the edition selector.
  const [festivals, setFestivals] = useState<FestivalDto[]>([]);
  const [festLoading, setFestLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    api
      .listFestivals()
      .then((list) => {
        if (!cancelled) setFestivals(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setFestLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const weekends = lineup?.weekends ?? [];
  const storedWeekendIds = onboarding?.weekendIds ?? [];
  const [choice, setChoice] = useState<WeekendChoice>(
    storedWeekendIds.length === 1 ? storedWeekendIds[0]! : "both"
  );
  const [selectedDays, setSelectedDays] = useState<Set<string> | null>(
    onboarding?.dayKeys && onboarding.dayKeys.length > 0 ? new Set(onboarding.dayKeys) : null
  );
  const [justSaved, setJustSaved] = useState(false);

  const weekendIds = useMemo(() => {
    if (!lineup) return [];
    return choice === "both" ? weekends.map((w) => w.id) : [choice];
  }, [lineup, choice, weekends]);

  const days = useMemo<DayInfo[]>(
    () => (lineup ? daysForWeekends(lineup, weekendIds) : []),
    [lineup, weekendIds]
  );
  const activeDayKeys = selectedDays ?? new Set(days.map((d) => d.key));

  // ---- Edition switch handler ----
  const handleEditionSwitch = async (targetFestival: FestivalDto): Promise<void> => {
    if (targetFestival.id === currentFestivalId) return;

    // Fetch the target festival's lineup to get its weekends/days.
    let targetLineup;
    try {
      targetLineup = await api.getLineup(targetFestival.id);
    } catch {
      return;
    }

    // 1. Save companion store. If the save fails (quota), abort — no half-switch.
    const store = loadCompanionStore();
    const nextStore = switchEdition(store, targetFestival.id);
    const companionSaved = saveCompanionStore(nextStore);
    if (!companionSaved) return;

    // Keep persisted slug in sync for immediate guide navigation.
    if (targetFestival.slug) {
      try { localStorage.setItem("fp.festival.slug", targetFestival.slug); } catch { /* storage disabled */ }
    }

    // 2. Save V1 onboarding to point to the new festival.
    const targetWeekendIds = targetLineup.weekends.map((w) => w.id);
    const targetDayKeys = targetLineup.performances
      .map((p) => p.day)
      .filter((d, i, a) => d && a.indexOf(d) === i) as string[];

    save({
      festivalId: targetFestival.id,
      weekendIds: targetWeekendIds,
      dayKeys: targetDayKeys.length > 0 ? targetDayKeys : ["FRIDAY"],
      completed: onboarding?.completed ?? true,
      ...(onboarding?.seenActKeys ? { seenActKeys: [] } : {}),
    });

    // 3. Verify V1 actually persisted — saveStore silently catches quota errors.
    //    If V1 didn't persist, rollback companion and restore V1 React state.
    const v1Check = loadStore();
    if (v1Check.onboarding?.festivalId !== targetFestival.id) {
      saveCompanionStore(store);
      if (onboarding) save(onboarding);
      return;
    }

    // 4. Both stores persisted — update React state and reload lineup.
    switchTo(targetFestival.id);

    // IDB offline data for the previous edition is NOT deleted: the read path
    // validates catalog.edition === slug, so stale data is never served. If the
    // user switches back, old data can still be served. Superseded on re-prepare.

    // Reset local UI state for the new festival's weekends/days.
    setChoice(targetWeekendIds.length === 1 ? targetWeekendIds[0]! : "both");
    setSelectedDays(null);

    // Force lineup reload for the new festival.
    reload();
  };

  if (status === "loading" && festLoading) {
    return (
      <>
        <StackHeader title={t("settings.festival")} backTo="/settings" />
        <div className="screen">
          <LoadingState />
        </div>
      </>
    );
  }
  if (status === "error" || !lineup) {
    return (
      <>
        <StackHeader title={t("settings.festival")} backTo="/settings" />
        <div className="screen">
          {/* Edition selector even when lineup fails — allows switching away. */}
          {festivals.length > 1 && (
            <section className="glass" style={{ padding: 16 }}>
              <span className="label">{t("settings.edition")}</span>
              <p className="row-sub" style={{ margin: "6px 0 12px" }}>{t("settings.editionNote")}</p>
              <div className="ob-options" data-testid="edition-selector" style={{ gap: 8 }}>
                {festivals.map((f) => (
                  <button
                    key={f.id}
                    className={`opt${f.id === currentFestivalId ? " sel" : ""}`}
                    aria-pressed={f.id === currentFestivalId}
                    data-edition-id={f.id}
                    onClick={() => handleEditionSwitch(f)}
                  >
                    <span className="opt-main">
                      <span className="opt-title">{f.name}</span>
                      <span className="opt-sub">{f.timezone}</span>
                    </span>
                    <span className="ms check">check_circle</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          <ErrorState message={error ?? "Could not load."} onRetry={reload} />
        </div>
      </>
    );
  }

  const persist = (nextChoice: WeekendChoice, nextDays: Set<string> | null): void => {
    const ids = nextChoice === "both" ? weekends.map((w) => w.id) : [nextChoice];
    const dayInfos = daysForWeekends(lineup, ids);
    const dayKeys = [...(nextDays ?? new Set(dayInfos.map((d) => d.key)))];
    save({
      festivalId: lineup.festival.id,
      weekendIds: ids,
      dayKeys,
      completed: true,
      ...(onboarding?.seenActKeys ? { seenActKeys: onboarding.seenActKeys } : {}),
    });
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
  };

  const chooseWeekend = (id: WeekendChoice): void => {
    setChoice(id);
    setSelectedDays(null);
    persist(id, null);
  };

  const toggleDay = (key: string): void => {
    const base = selectedDays ?? new Set(days.map((d) => d.key));
    const next = new Set(base);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    if (next.size === 0) return;
    setSelectedDays(next);
    persist(choice, next);
  };

  return (
    <>
      <StackHeader title={t("settings.festival")} backTo="/settings" />
      <div className="screen">
        {/* Edition selector: visible when multiple festivals exist. */}
        {festivals.length > 1 && (
          <section className="glass" style={{ padding: 16 }}>
            <span className="label">{t("settings.edition")}</span>
            <p className="row-sub" style={{ margin: "6px 0 12px" }}>{t("settings.editionNote")}</p>
            <div className="ob-options" data-testid="edition-selector" style={{ gap: 8 }}>
              {festivals.map((f) => (
                <button
                  key={f.id}
                  className={`opt${f.id === currentFestivalId ? " sel" : ""}`}
                  aria-pressed={f.id === currentFestivalId}
                  data-edition-id={f.id}
                  onClick={() => handleEditionSwitch(f)}
                >
                  <span className="opt-main">
                    <span className="opt-title">{f.name}</span>
                    <span className="opt-sub">{f.timezone}</span>
                  </span>
                  <span className="ms check">check_circle</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Weekend picker for the active festival. */}
        <section className="glass" style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
            <span className="label">{t("festival.weekendQ")}</span>
            <span className={`save-flash${justSaved ? " on" : ""}`} aria-live="polite">
              <span className="ms" style={{ fontSize: 16 }}>check_circle</span>
              {t("festival.saved")}
            </span>
          </div>
          <p className="row-sub" style={{ margin: "6px 0 12px" }}>{t("festival.weekendNote")}</p>
          <div className="ob-options" style={{ gap: 8 }}>
            {weekends.map((w) => (
              <button
                key={w.id}
                className={`opt${choice === w.id ? " sel" : ""}`}
                aria-pressed={choice === w.id}
                onClick={() => chooseWeekend(w.id)}
              >
                <span className="opt-main">
                  <span className="opt-title">{w.name}</span>
                  <span className="opt-sub">{weekendDates(w) || "Dates TBA"}</span>
                </span>
                <span className="ms check">check_circle</span>
              </button>
            ))}
            {weekends.length > 1 && (
              <button
                className={`opt${choice === "both" ? " sel" : ""}`}
                aria-pressed={choice === "both"}
                onClick={() => chooseWeekend("both")}
              >
                <span className="opt-main">
                  <span className="opt-title">{t("festival.both")}</span>
                  <span className="opt-sub">{t("festival.bothSub")}</span>
                </span>
                <span className="ms check">check_circle</span>
              </button>
            )}
          </div>
        </section>

        {days.length > 1 && (
          <section className="glass" style={{ padding: 16 }}>
            <span className="label">{t("festival.daysQ")}</span>
            <p className="row-sub" style={{ margin: "6px 0 12px" }}>{t("festival.daysNote")}</p>
            <div className="ob-options" style={{ gap: 8 }}>
              {days.map((d) => (
                <button
                  key={d.key}
                  className={`opt${activeDayKeys.has(d.key) ? " sel" : ""}`}
                  aria-pressed={activeDayKeys.has(d.key)}
                  onClick={() => toggleDay(d.key)}
                >
                  <span className="opt-main">
                    <span className="opt-title">{d.weekdayLong}</span>
                    <span className="opt-sub">{d.dateLabel}</span>
                  </span>
                  <span className="ms check">check_circle</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
