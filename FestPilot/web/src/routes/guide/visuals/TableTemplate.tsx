/**
 * TableTemplate — a11y patched candidate.
 * Changes: scope="col" on th, <caption> element, aria-label on boolean cells.
 * Candidate: replace web/src/routes/guide/visuals/TableTemplate.tsx
 */
import type { TablePayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: TablePayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

function CellValue({ value, type, lang }: { value: unknown; type: string; lang: "en" | "pt" }): JSX.Element {
  if (type === "boolean") {
    const checked = value === true || value === "true";
    return (
      <span
        className="ms"
        role="img"
        aria-label={checked ? (lang === "pt" ? "sim" : "yes") : (lang === "pt" ? "não" : "no")}
        style={{ fontSize: 16, color: checked ? "#2db6a6" : "var(--muted)" }}
      >
        {checked ? "check" : "close"}
      </span>
    );
  }
  if (type === "icon") {
    return <span className="ms" aria-hidden="true" style={{ fontSize: 18, color: "var(--accent)" }}>{String(value ?? "")}</span>;
  }
  if (type === "number") {
    return <span style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600 }}>{String(value ?? "")}</span>;
  }
  return <>{String(value ?? "")}</>;
}

export function TableTemplate({ data, lang }: Props): JSX.Element {
  return (
    <div className="guide-visual table-template">
      <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 13,
            minWidth: data.columns.length > 3 ? 400 : undefined,
          }}
        >
          {data.caption && (
            <caption style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }}>
              {t(data.caption, lang)}
            </caption>
          )}
          <thead>
            <tr>
              {data.columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  style={{
                    padding: "10px 12px",
                    borderBottom: "2px solid var(--accent)",
                    fontSize: 11,
                    fontWeight: 700,
                    color: "var(--accent)",
                    textAlign: col.align ?? "left",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    whiteSpace: "nowrap",
                  }}
                >
                  {t(col.header, lang)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, ri) => (
              <tr
                key={ri}
                style={{
                  background: ri % 2 === 0 ? "transparent" : "rgba(0,0,0,0.02)",
                }}
              >
                {data.columns.map((col) => (
                  <td
                    key={col.key}
                    style={{
                      padding: "8px 12px",
                      borderBottom: "1px solid var(--border)",
                      color: "var(--ink)",
                      textAlign: col.align ?? "left",
                      whiteSpace: col.type === "number" ? "nowrap" : undefined,
                    }}
                  >
                    <CellValue value={row[col.key]} type={col.type} lang={lang} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.caption && (
        <p style={{ fontSize: 11, color: "var(--muted)", textAlign: "center", marginTop: 8, fontStyle: "italic" }}>
          {t(data.caption, lang)}
        </p>
      )}
    </div>
  );
}
