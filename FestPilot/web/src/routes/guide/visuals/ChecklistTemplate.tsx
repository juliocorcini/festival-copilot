/**
 * Checklist template renderer — data-driven interactive checklist.
 * A11y-patched candidate (NOT production).
 *
 * Changes vs original (already B+ rated):
 * 1. role="progressbar" with aria-valuenow/min/max on progress bar
 * 2. role="group" with aria-label on each category
 * 3. lang attribute on bilingual text
 * 4. aria-hidden="true" on decorative category icons
 * 5. aria-live="polite" on progress counter
 *
 * Preserves existing: role="checkbox", aria-checked, aria-label on items.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChecklistPayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: ChecklistPayload; lang: "en" | "pt"; articleSlug: string }
function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

const STORAGE_PREFIX = "festpilot-checklist-";

function loadChecked(key: string): Set<string> {
  try { const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`); if (raw) return new Set(JSON.parse(raw)); } catch { /* safe */ }
  return new Set();
}
function saveChecked(key: string, checked: Set<string>): void {
  try { localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify([...checked])); } catch { /* full */ }
}

export function ChecklistTemplate({ data, lang }: Props): JSX.Element {
  const [checked, setChecked] = useState<Set<string>>(() => loadChecked(data.storageKey));
  useEffect(() => { saveChecked(data.storageKey, checked); }, [checked, data.storageKey]);

  const totalItems = useMemo(() => data.categories.reduce((s, c) => s + c.items.length, 0), [data.categories]);
  const checkedCount = checked.size;
  const pct = totalItems > 0 ? (checkedCount / totalItems) * 100 : 0;
  const toggle = useCallback((key: string) => { setChecked((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; }); }, []);
  const resetAll = useCallback(() => { setChecked(new Set()); }, []);

  return (
    <div className="guide-visual checklist-template">
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <span
            style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}
            aria-live="polite"
          >
            {checkedCount}/{totalItems} {lang === "pt" ? "itens" : "items"}
          </span>
          {checkedCount > 0 && (
            <button onClick={resetAll} style={{ fontSize: 12, color: "var(--muted)", background: "none", border: "none", cursor: "pointer", padding: "4px 8px", minHeight: 44, minWidth: 44 }}
              aria-label={lang === "pt" ? "Limpar seleção" : "Reset selection"}>{lang === "pt" ? "Limpar" : "Reset"}</button>
          )}
        </div>
        <div
          style={{ height: 4, borderRadius: 2, background: "var(--border)", overflow: "hidden" }}
          role="progressbar"
          aria-valuenow={checkedCount}
          aria-valuemin={0}
          aria-valuemax={totalItems}
          aria-label={lang === "pt" ? `Progresso: ${checkedCount} de ${totalItems}` : `Progress: ${checkedCount} of ${totalItems}`}
        >
          <div style={{ height: "100%", width: `${pct}%`, background: checkedCount === totalItems ? "#2db6a6" : "var(--accent)", borderRadius: 2, transition: "width 0.3s ease" }} />
        </div>
      </div>
      {data.categories.map((cat, ci) => {
        const catChecked = cat.items.filter((_, ii) => checked.has(`${ci}-${ii}`)).length;
        return (
          <div
            key={ci}
            role="group"
            aria-label={`${t(cat.heading, lang)} — ${catChecked}/${cat.items.length}`}
            style={{ marginBottom: 16 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span
                className="ms"
                style={{ fontSize: 18, color: catChecked === cat.items.length ? "#2db6a6" : "var(--accent)" }}
                aria-hidden="true"
              >
                {cat.icon}
              </span>
              <span
                style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}
                lang={lang}
              >
                {t(cat.heading, lang)}
              </span>
              <span style={{ fontSize: 11, color: "var(--muted)", marginLeft: "auto" }}>
                {catChecked}/{cat.items.length}
              </span>
            </div>
            {cat.items.map((item, ii) => {
              const key = `${ci}-${ii}`;
              const isChecked = checked.has(key);
              return (
                <button key={key} onClick={() => toggle(key)} role="checkbox" aria-checked={isChecked} aria-label={t(item, lang)}
                  style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "10px 12px", minHeight: 44, background: "none", border: "none", borderBottom: "1px solid var(--border)", cursor: "pointer", textAlign: "left" }}>
                  <span
                    style={{ width: 22, height: 22, borderRadius: 6, border: isChecked ? "2px solid var(--accent)" : "2px solid var(--border)", background: isChecked ? "var(--accent)" : "transparent", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "all 0.15s ease" }}
                    aria-hidden="true"
                  >
                    {isChecked && <span className="ms" style={{ fontSize: 16, color: "var(--bg)", fontWeight: 700 }}>check</span>}
                  </span>
                  <span
                    style={{ fontSize: 14, color: isChecked ? "var(--muted)" : "var(--ink)", textDecoration: isChecked ? "line-through" : "none", transition: "color 0.15s, text-decoration 0.15s" }}
                    lang={lang}
                  >
                    {t(item, lang)}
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
