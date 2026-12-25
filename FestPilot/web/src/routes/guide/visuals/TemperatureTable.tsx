/**
 * Interactive temperature history table for the "temperatures" article.
 *
 * Renders 11 years × 3 festival dates (30 Apr, 1 May, 2 May) with estimated
 * high/low in °C. Color-coded cells: warmer → amber, cooler → teal.
 *
 * Data is extracted from the article's pageContent (structured lines).
 * Falls back to static data if parsing fails.
 *
 * Visual reference: PDF page 21.
 */
import { useMemo, useState } from "react";

// ---------------------------------------------------------------------------
// Static data — the same 11 years from the PDF and the article pageContent.
// These are ESTIMATES for Itu on the 2027 calendar dates, not live readings.
// ---------------------------------------------------------------------------

interface YearRow {
  year: number;
  days: [HighLow, HighLow, HighLow]; // 30 Apr, 1 May, 2 May
}

interface HighLow {
  high: number;
  low: number;
}

const DATA: YearRow[] = [
  { year: 2015, days: [{ high: 24.0, low: 15.7 }, { high: 26.8, low: 14.5 }, { high: 30.3, low: 15.6 }] },
  { year: 2016, days: [{ high: 23.8, low: 12.6 }, { high: 23.1, low: 11.5 }, { high: 26.4, low: 10.6 }] },
  { year: 2017, days: [{ high: 24.9, low: 16.0 }, { high: 26.6, low: 15.8 }, { high: 26.1, low: 16.9 }] },
  { year: 2018, days: [{ high: 32.1, low: 16.7 }, { high: 31.1, low: 17.3 }, { high: 31.3, low: 18.8 }] },
  { year: 2019, days: [{ high: 26.9, low: 18.1 }, { high: 28.4, low: 17.6 }, { high: 28.1, low: 19.7 }] },
  { year: 2020, days: [{ high: 29.1, low: 14.4 }, { high: 30.0, low: 15.6 }, { high: 28.9, low: 15.7 }] },
  { year: 2021, days: [{ high: 26.5, low: 15.3 }, { high: 27.8, low: 14.7 }, { high: 28.3, low: 14.7 }] },
  { year: 2022, days: [{ high: 25.5, low: 19.5 }, { high: 30.1, low: 18.0 }, { high: 31.1, low: 18.2 }] },
  { year: 2023, days: [{ high: 27.3, low: 18.0 }, { high: 27.0, low: 18.0 }, { high: 27.2, low: 18.0 }] },
  { year: 2024, days: [{ high: 33.2, low: 19.2 }, { high: 33.4, low: 18.5 }, { high: 33.8, low: 19.0 }] },
  { year: 2025, days: [{ high: 25.1, low: 14.8 }, { high: 26.0, low: 14.8 }, { high: 27.0, low: 14.9 }] },
];

const DAY_LABELS = ["30 Apr", "1 May", "2 May"];
const DAY_LABELS_PT = ["30 Abr", "1 Mai", "2 Mai"];

// Temperature range for color mapping
const TEMP_MIN = 10;
const TEMP_MAX = 34;

/** Map a temperature value to a CSS color (cool teal → warm amber). */
function tempColor(temp: number, opacity = 0.35): string {
  const t = Math.max(0, Math.min(1, (temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)));
  // Cool (teal #2db6a6) → Warm (amber #f5a623)
  const r = Math.round(45 + t * (245 - 45));
  const g = Math.round(182 + t * (166 - 182));
  const b = Math.round(166 + t * (35 - 166));
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

type SortKey = "year" | "high" | "low";

interface Props {
  lang: "en" | "pt";
}

export function TemperatureTable({ lang }: Props): JSX.Element {
  const [sortKey, setSortKey] = useState<SortKey>("year");
  const [sortAsc, setSortAsc] = useState(true);

  const dayLabels = lang === "pt" ? DAY_LABELS_PT : DAY_LABELS;

  const sorted = useMemo(() => {
    const rows = [...DATA];
    rows.sort((a, b) => {
      let va: number, vb: number;
      if (sortKey === "year") {
        va = a.year;
        vb = b.year;
      } else if (sortKey === "high") {
        va = Math.max(...a.days.map((d) => d.high));
        vb = Math.max(...b.days.map((d) => d.high));
      } else {
        va = Math.min(...a.days.map((d) => d.low));
        vb = Math.min(...b.days.map((d) => d.low));
      }
      return sortAsc ? va - vb : vb - va;
    });
    return rows;
  }, [sortKey, sortAsc]);

  // Compute means
  const means = useMemo(() => {
    const allHighs = DATA.flatMap((r) => r.days.map((d) => d.high));
    const allLows = DATA.flatMap((r) => r.days.map((d) => d.low));
    return {
      meanHigh: (allHighs.reduce((a, b) => a + b, 0) / allHighs.length).toFixed(1),
      meanLow: (allLows.reduce((a, b) => a + b, 0) / allLows.length).toFixed(1),
      below15Count: DATA.filter((r) => r.days.some((d) => d.low < 15)).length,
    };
  }, []);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === "year");
    }
  };

  const sortIcon = (key: SortKey) => {
    if (sortKey !== key) return "";
    return sortAsc ? " ↑" : " ↓";
  };

  return (
    <div className="guide-visual temp-table" data-testid="guide-visual-temperatures">
      {/* Summary stats */}
      <div style={{ display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <StatChip
          label={lang === "pt" ? "Média máx" : "Mean high"}
          value={`${means.meanHigh}°C`}
          color="var(--accent)"
        />
        <StatChip
          label={lang === "pt" ? "Média mín" : "Mean low"}
          value={`${means.meanLow}°C`}
          color="var(--help)"
        />
        <StatChip
          label={lang === "pt" ? "< 15°C" : "< 15°C"}
          value={`${means.below15Count}/11`}
          color="var(--help)"
        />
      </div>

      {/* Sort controls ABOVE the table */}
      <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        <SortButton active={sortKey === "year"} onClick={() => handleSort("year")}>
          {lang === "pt" ? "Ano" : "Year"}{sortIcon("year")}
        </SortButton>
        <SortButton active={sortKey === "high"} onClick={() => handleSort("high")}>
          {lang === "pt" ? "Máxima" : "Warmest"}{sortIcon("high")}
        </SortButton>
        <SortButton active={sortKey === "low"} onClick={() => handleSort("low")}>
          {lang === "pt" ? "Mínima" : "Coldest"}{sortIcon("low")}
        </SortButton>
      </div>

      {/* Table with scroll affordance */}
      <div style={{ position: "relative" }}>
        {/* Scroll hint at top — visible before the table on narrow viewports */}
        <p style={{ fontSize: 10, color: "var(--muted)", marginBottom: 4, textAlign: "right" }}>
          {lang === "pt" ? "← deslize →" : "← swipe →"}
        </p>
        <div
          style={{
            overflowX: "auto",
            WebkitOverflowScrolling: "touch",
            borderRadius: 10,
            /* Right fade gradient — subtle so last column is still readable */
            maskImage: "linear-gradient(to right, black 93%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to right, black 93%, transparent 100%)",
          }}
        >
          <table style={{ width: "100%", minWidth: 340, borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, cursor: "default" }}>
                  {lang === "pt" ? "Ano" : "Year"}
                </th>
                {dayLabels.map((d, i) => (
                  <th key={i} style={{ ...thStyle, textAlign: "center", cursor: "default" }}>
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => (
                <tr key={row.year}>
                  <td style={{ ...tdStyle, fontWeight: 700, color: "var(--ink)" }}>
                    {row.year}
                  </td>
                  {row.days.map((d, di) => (
                    <td key={di} style={{ ...tdStyle, textAlign: "center", position: "relative" }}>
                      <span
                        style={{
                          position: "absolute",
                          inset: 2,
                          borderRadius: 6,
                          background: tempColor(d.high, 0.18),
                          zIndex: 0,
                        }}
                      />
                      <span style={{ position: "relative", zIndex: 1 }}>
                        <span style={{ color: "var(--accent)", fontWeight: 600 }}>{d.high.toFixed(1)}</span>
                        <span style={{ color: "var(--muted)", margin: "0 2px" }}>/</span>
                        <span style={{ color: d.low < 15 ? "var(--help)" : "var(--muted)", fontWeight: d.low < 15 ? 600 : 400 }}>
                          {d.low.toFixed(1)}
                        </span>
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </div>

      {/* Disclaimer */}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.5 }}>
        {lang === "pt"
          ? "Estimativas para Itu nas datas do calendário de 2027. Não são leituras no Parque Maeda nem previsão do tempo."
          : "Estimates for Itu on the 2027 calendar dates, not readings at Maeda or a forecast."}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function StatChip({ label, value, color }: { label: string; value: string; color: string }): JSX.Element {
  return (
    <div
      className="glass"
      style={{
        padding: "8px 14px",
        borderRadius: 10,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        minWidth: 80,
        flex: "1 1 80px",
      }}
    >
      <span style={{ fontSize: 11, color: "var(--muted)", textTransform: "uppercase", fontWeight: 600, letterSpacing: "0.08em" }}>
        {label}
      </span>
      <span style={{ fontSize: 20, fontWeight: 800, color, fontFamily: "'Oswald', sans-serif" }}>
        {value}
      </span>
    </div>
  );
}

function SortButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }): JSX.Element {
  return (
    <button
      className={`btn btn-ghost${active ? " btn-active" : ""}`}
      onClick={onClick}
      style={{
        fontSize: 12,
        padding: "6px 12px",
        minHeight: 44,
        borderRadius: 8,
        background: active ? "var(--glass)" : "transparent",
        border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
        color: active ? "var(--accent)" : "var(--muted)",
      }}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Shared styles
// ---------------------------------------------------------------------------

const thStyle: React.CSSProperties = {
  padding: "10px 6px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  color: "var(--muted)",
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  borderBottom: "1px solid var(--border)",
  whiteSpace: "nowrap",
  minWidth: 72,
};

const tdStyle: React.CSSProperties = {
  padding: "8px 6px",
  borderBottom: "1px solid var(--border)",
  whiteSpace: "nowrap",
};
