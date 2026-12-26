/**
 * Offline preparation checklist for the "offline" article.
 *
 * Three categories (First stop, Bookings, Ride back) with
 * checkable items extracted from the approved offline.json fragments.
 * State persists in localStorage.
 *
 * Visual reference: PDF page 10.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";

// ---------------------------------------------------------------------------
// Checklist data — extracted from approved offline.json fragment texts
// ---------------------------------------------------------------------------

interface CheckCategory {
  headingEn: string;
  headingPt: string;
  icon: string;
  items: { en: string; pt: string }[];
}

const CATEGORIES: CheckCategory[] = [
  {
    headingEn: "Your first stop in Brazil",
    headingPt: "Primeira parada no Brasil",
    icon: "pin_drop",
    items: [
      { en: "Full address (neighbourhood + number)", pt: "Endereço completo (bairro + número)" },
      { en: "Local map downloaded", pt: "Mapa da região baixado" },
      { en: "Shuttle pickup point (if going to camp)", pt: "Ponto de embarque do shuttle (se for ao camping)" },
    ],
  },
  {
    headingEn: "Your bookings and vouchers",
    headingPt: "Reservas e vouchers",
    icon: "confirmation_number",
    items: [
      { en: "Booking confirmations downloaded", pt: "Confirmações de reservas baixadas" },
      { en: "Bracelet voucher (after personalization)", pt: "Voucher da pulseira (após personalização)" },
      { en: "Original ID ready", pt: "Documento original em mãos" },
    ],
  },
  {
    headingEn: "The ride back",
    headingPt: "A volta",
    icon: "home",
    items: [
      { en: "Return stop saved", pt: "Ponto de volta salvo" },
      { en: "Last departure time noted", pt: "Último horário anotado" },
      { en: "Sleep address saved", pt: "Endereço de onde vai dormir" },
      { en: "Meeting spot + backup time agreed", pt: "Ponto de encontro + horário alternativo combinados" },
    ],
  },
];

const STORAGE_PREFIX = "fp.checklist.offline.";

function storageKey(editionSlug: string): string {
  return `${STORAGE_PREFIX}${editionSlug}`;
}

function loadChecked(editionSlug: string): Set<string> {
  try {
    const scoped = localStorage.getItem(storageKey(editionSlug));
    if (scoped) return new Set(JSON.parse(scoped));
    const global = localStorage.getItem("festpilot-offline-checked");
    if (global) {
      const set = new Set<string>(JSON.parse(global));
      saveChecked(editionSlug, set);
      localStorage.removeItem("festpilot-offline-checked");
      return set;
    }
  } catch { /* ignore */ }
  return new Set();
}

function saveChecked(editionSlug: string, checked: Set<string>): void {
  try {
    localStorage.setItem(storageKey(editionSlug), JSON.stringify([...checked]));
  } catch { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function OfflineChecklist({ lang }: Props): JSX.Element {
  const { slug } = useParams<{ slug: string }>();
  const editionSlug = slug ?? "unknown";
  const [checked, setChecked] = useState<Set<string>>(() => loadChecked(editionSlug));

  useEffect(() => {
    saveChecked(editionSlug, checked);
  }, [checked, editionSlug]);

  const totalItems = useMemo(() => CATEGORIES.reduce((sum, c) => sum + c.items.length, 0), []);
  const checkedCount = checked.size;

  const toggle = useCallback((key: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const resetAll = useCallback(() => {
    setChecked(new Set());
  }, []);

  return (
    <div className="guide-visual offline-checklist" data-testid="guide-visual-offline">
      {/* Progress bar */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>
            {checkedCount}/{totalItems} {lang === "pt" ? "itens" : "items"}
          </span>
          {checkedCount > 0 && (
            <button
              onClick={resetAll}
              style={{
                fontSize: 12,
                color: "var(--muted)",
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: "4px 8px",
                minHeight: 44,
                minWidth: 44,
              }}
            >
              {lang === "pt" ? "Limpar" : "Reset"}
            </button>
          )}
        </div>
        <div style={{ height: 4, borderRadius: 2, background: "var(--border)", overflow: "hidden" }}>
          <div
            style={{
              height: "100%",
              width: `${totalItems > 0 ? (checkedCount / totalItems) * 100 : 0}%`,
              background: checkedCount === totalItems ? "#2db6a6" : "var(--accent)",
              borderRadius: 2,
              transition: "width 0.3s ease",
            }}
          />
        </div>
      </div>

      {/* Categories */}
      {CATEGORIES.map((cat, ci) => {
        const catChecked = cat.items.filter((_, ii) => checked.has(`off-${ci}-${ii}`)).length;
        return (
          <div key={ci} style={{ marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span className="ms" style={{ fontSize: 18, color: catChecked === cat.items.length ? "#2db6a6" : "var(--accent)" }}>
                {cat.icon}
              </span>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
                {lang === "pt" ? cat.headingPt : cat.headingEn}
              </span>
              <span style={{ fontSize: 11, color: "var(--muted)", marginLeft: "auto" }}>
                {catChecked}/{cat.items.length}
              </span>
            </div>

            {cat.items.map((item, ii) => {
              const key = `off-${ci}-${ii}`;
              const isChecked = checked.has(key);
              return (
                <button
                  key={key}
                  onClick={() => toggle(key)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    width: "100%",
                    padding: "10px 12px",
                    minHeight: 44,
                    background: "none",
                    border: "none",
                    borderBottom: "1px solid var(--border)",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                  role="checkbox"
                  aria-checked={isChecked}
                  aria-label={lang === "pt" ? item.pt : item.en}
                >
                  <span
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 6,
                      border: isChecked ? "2px solid var(--accent)" : "2px solid var(--border)",
                      background: isChecked ? "var(--accent)" : "transparent",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      transition: "all 0.15s ease",
                    }}
                  >
                    {isChecked && (
                      <span className="ms" style={{ fontSize: 16, color: "var(--bg)", fontWeight: 700 }}>
                        check
                      </span>
                    )}
                  </span>
                  <span
                    style={{
                      fontSize: 14,
                      color: isChecked ? "var(--muted)" : "var(--ink)",
                      textDecoration: isChecked ? "line-through" : "none",
                      transition: "color 0.15s, text-decoration 0.15s",
                    }}
                  >
                    {lang === "pt" ? item.pt : item.en}
                  </span>
                </button>
              );
            })}
          </div>
        );
      })}

      {/* Julio's tip (from callout) */}
      <div
        className="glass"
        style={{ padding: "12px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--accent)", marginBottom: 4 }}>
          {lang === "pt" ? "Meu teste antes de sair" : "My quick test"}
        </div>
        <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          {lang === "pt"
            ? "Ative o modo avião e abra os arquivos. Se algum pedir login, baixe uma cópia."
            : "Turn on airplane mode and open each file. If it asks you to sign in, save a local copy."}
        </p>
      </div>
    </div>
  );
}
