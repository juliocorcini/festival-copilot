/**
 * Interactive packing checklist for the "packing" article.
 *
 * Four categories (On the plane, For long walks, Day bag, At camp) with
 * individual items extracted from the approved packing.json fragments.
 * State persists in localStorage so users can check items across sessions.
 *
 * Visual reference: PDF page 22.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";

// ---------------------------------------------------------------------------
// Checklist data — extracted from approved packing.json fragment texts
// ---------------------------------------------------------------------------

interface CheckCategory {
  headingEn: string;
  headingPt: string;
  icon: string;
  items: { en: string; pt: string }[];
}

const CATEGORIES: CheckCategory[] = [
  {
    headingEn: "On the plane",
    headingPt: "No avião",
    icon: "flight",
    items: [
      { en: "Passport", pt: "Passaporte" },
      { en: "Phone + cable", pt: "Celular + cabo" },
      { en: "Reservations (offline)", pt: "Reservas (offline)" },
      { en: "Change of clothes", pt: "Muda de roupa" },
      { en: "Prescriptions with medication", pt: "Receita com remédios" },
    ],
  },
  {
    headingEn: "For long walks",
    headingPt: "Para caminhar",
    icon: "hiking",
    items: [
      { en: "Broken-in shoes", pt: "Calçado já usado" },
      { en: "Dry socks", pt: "Meias secas" },
      { en: "Long trousers", pt: "Calça comprida" },
      { en: "Jacket", pt: "Jaqueta/agasalho" },
      { en: "Poncho / rain cover", pt: "Capa de chuva" },
      { en: "Wet bag", pt: "Saco para roupa molhada" },
    ],
  },
  {
    headingEn: "Day bag",
    headingPt: "Na mochila",
    icon: "backpack",
    items: [
      { en: "Earplugs", pt: "Protetores auriculares" },
      { en: "Sunscreen", pt: "Filtro solar" },
      { en: "Sunglasses", pt: "Óculos de sol" },
      { en: "Cable + extra layer", pt: "Cabo + agasalho extra" },
    ],
  },
  {
    headingEn: "At camp",
    headingPt: "No camping",
    icon: "camping",
    items: [
      { en: "Towel", pt: "Toalha" },
      { en: "Toiletries", pt: "Itens de higiene" },
      { en: "Shower sandals", pt: "Chinelos" },
      { en: "Sleepwear", pt: "Roupa de dormir" },
      { en: "Light / flashlight", pt: "Lanterna" },
      { en: "Insect repellent", pt: "Repelente" },
    ],
  },
];

const STORAGE_PREFIX = "fp.checklist.packing.";

function storageKey(editionSlug: string): string {
  return `${STORAGE_PREFIX}${editionSlug}`;
}

function loadChecked(editionSlug: string): Set<string> {
  try {
    // Try edition-scoped key first, then migrate from global key
    const scoped = localStorage.getItem(storageKey(editionSlug));
    if (scoped) return new Set(JSON.parse(scoped));
    const global = localStorage.getItem("festpilot-packing-checked");
    if (global) {
      const set = new Set<string>(JSON.parse(global));
      saveChecked(editionSlug, set);
      localStorage.removeItem("festpilot-packing-checked");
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

export function PackingChecklist({ lang }: Props): JSX.Element {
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
    <div className="guide-visual packing-checklist" data-testid="guide-visual-packing">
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
        const catChecked = cat.items.filter((_, ii) => checked.has(`${ci}-${ii}`)).length;
        return (
          <div key={ci} style={{ marginBottom: 16 }}>
            {/* Category header */}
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

            {/* Items */}
            {cat.items.map((item, ii) => {
              const key = `${ci}-${ii}`;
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
                  {/* Checkbox */}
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

                  {/* Label */}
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
    </div>
  );
}
