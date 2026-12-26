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
import { createPortal } from "react-dom";
import { useT } from "../i18n";
import type { FestivalDto } from "../data/types";
import { api } from "../data/api";
import { useResolvedFestivalId } from "../data/useLineup";
import { onboardingPath } from "./onboardingRedirect";
import {
  loadCompanionStore,
  selectFestival,
  isEditionConfigured,
} from "../data/companionStore";
import { FitText } from "./FitText";

interface EditionSwitcherProps {
  /** Current festival name to display on the button. */
  festivalName: string;
  /** Optional suffix after the name (e.g. " · Friday"). */
  suffix?: string;
}

/**
 * Compact edition-switch trigger + bottom sheet.
 * When only one festival exists, renders as plain text (no chevron, no sheet).
 */
export function EditionSwitcher({ festivalName, suffix }: EditionSwitcherProps): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const currentFestivalId = useResolvedFestivalId();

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

  // Escape closes the dialog; Tab cycles through its usable controls, not the obscured nav.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") { e.preventDefault(); handleClose(); return; }
      if (e.key !== "Tab" || !sheetRef.current) return;
      const buttons = Array.from(sheetRef.current.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (!first || !last) { e.preventDefault(); return; }
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !buttons.includes(active as HTMLButtonElement))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (active === last || !buttons.includes(active as HTMLButtonElement))) {
        e.preventDefault(); first.focus();
      }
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

    setSwitching(true);
    const selection = selectFestival(target.id, target.slug);
    setSwitching(false);
    if (!selection) return;
    setOpen(false);
    if (!selection.configured) {
      navigate(onboardingPath("start", target.id));
    }
    // Configured editions remain on the current screen. The reactive lineup hook
    // switches cache keys and AppLayout resets edition-specific UI immediately.
  }, [currentFestivalId, switching, navigate]);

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

      {open && createPortal(
        <>
          <div className="edition-scrim" onClick={handleClose} aria-hidden="true" />
          <div
            ref={sheetRef}
            className="edition-sheet"
            role="dialog"
            aria-modal="true"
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
                  const isConfigured = isEditionConfigured(store, f.id);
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
        </>,
        document.body
      )}
    </>
  );
}
