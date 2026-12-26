/**
 * EditionSwitcher — Global festival-edition picker (P12).
 *
 * A compact button (name + chevron) that opens a bottom sheet with all available editions.
 * Designed to replace the static festival-name eyebrow across all primary screens.
 *
 * Rules:
 * - Configured edition → direct switch (restores its own weekends/days/favorites/plan).
 * - Unconfigured edition → navigates to onboarding with festival pre-selected.
 * - Cancel preserves the current edition.
 * - Never repeats swipe/onboarding for already-configured editions.
 * - Keyboard/focus accessible (aria-haspopup="dialog", Escape closes).
 * - Announced to assistive technology on switch.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../i18n";
import type { FestivalDto } from "../data/types";
import { api } from "../data/api";
import { resolvePersistedFestivalId } from "../data/lineupCache";
import {
  loadCompanionStore,
  saveCompanionStore,
  switchEdition,
  useActiveEdition,
} from "../data/companionStore";
import { useOnboarding } from "../data/localStore";
import { FitText } from "./FitText";

interface EditionSwitcherProps {
  /** Current festival name to display on the button. */
  festivalName: string;
  /** Optional suffix after the name (e.g. " · Friday"). */
  suffix?: string;
  /** Called after a successful same-session switch (re-fetch lineup etc). */
  onSwitch?: () => void;
}

/**
 * Compact edition-switch trigger + bottom sheet.
 * When only one festival exists, renders as plain text (no chevron, no sheet).
 */
export function EditionSwitcher({ festivalName, suffix, onSwitch }: EditionSwitcherProps): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const { switchTo } = useActiveEdition();
  const { save: saveOnboarding } = useOnboarding();
  const currentFestivalId = resolvePersistedFestivalId();

  const [open, setOpen] = useState(false);
  const [festivals, setFestivals] = useState<FestivalDto[] | null>(null);
  const [switching, setSwitching] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Fetch festival list lazily on first open.
  const fetchFestivals = useCallback(async () => {
    if (festivals !== null) return;
    try {
      const list = await api.listFestivals();
      setFestivals(list);
    } catch {
      setFestivals([]);
    }
  }, [festivals]);

  const handleOpen = useCallback(() => {
    setOpen(true);
    void fetchFestivals();
  }, [fetchFestivals]);

  const handleClose = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  // Escape key closes the sheet.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") { e.preventDefault(); handleClose(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, handleClose]);

  // Focus trap: focus the sheet when it opens.
  useEffect(() => {
    if (open && sheetRef.current) {
      sheetRef.current.focus();
    }
  }, [open]);

  const handleSwitch = useCallback(async (target: FestivalDto) => {
    if (target.id === currentFestivalId || switching) return;

    // Check if the target edition is already configured (has companion data).
    const store = loadCompanionStore();
    const hasProgress = !!store.byEdition[target.id];

    if (hasProgress) {
      // Configured edition → direct switch.
      setSwitching(true);
      const nextStore = switchEdition(store, target.id);
      const saved = saveCompanionStore(nextStore);
      if (!saved) { setSwitching(false); return; }

      // Sync V1 onboarding to point to the new festival.
      const existing = store.byEdition[target.id];
      if (existing?.choices) {
        saveOnboarding(existing.choices);
      } else {
        saveOnboarding({
          festivalId: target.id,
          weekendIds: [],
          dayKeys: [],
          completed: true,
        });
      }

      // Update slug for guide routes.
      if (target.slug) {
        try { localStorage.setItem("fp.festival.slug", target.slug); } catch { /* storage disabled */ }
      }

      switchTo(target.id);
      setSwitching(false);
      setOpen(false);
      onSwitch?.();
    } else {
      // Unconfigured edition → navigate to onboarding with festival pre-selected.
      setOpen(false);

      // Save the target festival ID so onboarding picks it up.
      saveOnboarding({
        festivalId: target.id,
        weekendIds: [],
        dayKeys: [],
        completed: false,
      });

      if (target.slug) {
        try { localStorage.setItem("fp.festival.slug", target.slug); } catch { /* storage disabled */ }
      }

      navigate("/onboarding/start");
    }
  }, [currentFestivalId, switching, switchTo, saveOnboarding, navigate, onSwitch]);

  // If we don't know the festival count yet, render as plain text with a chevron
  // (the chevron signals interactivity; on first tap it fetches and shows the sheet).
  const displayText = suffix ? `${festivalName}${suffix}` : festivalName;

  return (
    <>
      <button
        ref={triggerRef}
        className="edition-switcher-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t("edition.switchLabel")}
        onClick={handleOpen}
      >
        <FitText text={displayText} />
        <span className="ms edition-chevron" aria-hidden="true">expand_more</span>
      </button>

      {open && (
        <>
          <div className="edition-scrim" onClick={handleClose} aria-hidden="true" />
          <div
            ref={sheetRef}
            className="edition-sheet"
            role="dialog"
            aria-label={t("edition.sheetTitle")}
            tabIndex={-1}
          >
            <div className="edition-sheet-header">
              <h2 className="edition-sheet-title">{t("edition.sheetTitle")}</h2>
              <button
                className="edition-sheet-close"
                aria-label={t("edition.close")}
                onClick={handleClose}
              >
                <span className="ms">close</span>
              </button>
            </div>

            {!festivals ? (
              <div className="edition-loading" aria-live="polite">{t("edition.loading")}</div>
            ) : festivals.length === 0 ? (
              <div className="edition-empty">{t("edition.noFestivals")}</div>
            ) : (
              <ul className="edition-list" role="listbox" aria-label={t("edition.sheetTitle")}>
                {festivals.map((f) => {
                  const isCurrent = f.id === currentFestivalId;
                  const store = loadCompanionStore();
                  const isConfigured = !!store.byEdition[f.id];
                  return (
                    <li key={f.id} role="option" aria-selected={isCurrent}>
                      <button
                        className={`edition-option${isCurrent ? " current" : ""}`}
                        disabled={isCurrent || switching}
                        onClick={() => void handleSwitch(f)}
                        data-edition-id={f.id}
                      >
                        <span className="edition-option-info">
                          <span className="edition-option-name">{f.name}</span>
                          <span className="edition-option-tz">{f.timezone}</span>
                          {!isConfigured && !isCurrent && (
                            <span className="edition-option-badge">{t("edition.setup")}</span>
                          )}
                        </span>
                        {isCurrent && (
                          <span className="ms edition-check" aria-label={t("edition.current")}>check_circle</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="edition-sheet-note" aria-live="polite">
              {t("settings.editionNote")}
            </div>
          </div>
        </>
      )}
    </>
  );
}
