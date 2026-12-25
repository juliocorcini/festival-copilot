/**
 * Comfort vs Regular pass comparison for the "comfort" article.
 *
 * Visual side-by-side comparison of pass types with key features.
 * Data from approved comfort.json with sources s015, s011.
 * Visual reference: PDF page 14.
 */

interface Props {
  lang: "en" | "pt";
}

export function ComfortCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual comfort-compare" data-testid="guide-visual-comfort">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
        {/* Regular */}
        <div className="glass" style={{ borderRadius: 12, padding: 14, borderTop: "3px solid var(--muted)" }}>
          <span className="ms" style={{ fontSize: 24, color: "var(--muted)", display: "block", marginBottom: 6 }}>
            groups
          </span>
          <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
            {lang === "pt" ? "Ingresso Comum" : "Regular Pass"}
          </div>
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            <Feature icon="check" text={lang === "pt" ? "Acesso a todos os palcos" : "Access to all stages"} />
            <Feature icon="check" text={lang === "pt" ? "Pista de dança" : "Dance floor"} />
            <Feature icon="close" text={lang === "pt" ? "Sem terraço coberto" : "No covered terrace"} muted />
            <Feature icon="close" text={lang === "pt" ? "Sem bar exclusivo" : "No exclusive bar"} muted />
          </div>
        </div>

        {/* Comfort */}
        <div className="glass" style={{ borderRadius: 12, padding: 14, borderTop: "3px solid var(--accent)" }}>
          <span className="ms" style={{ fontSize: 24, color: "var(--accent)", display: "block", marginBottom: 6 }}>
            deck
          </span>
          <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
            Comfort
          </div>
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            <Feature icon="check" text={lang === "pt" ? "Acesso a todos os palcos" : "Access to all stages"} />
            <Feature icon="check" text={lang === "pt" ? "Terraço coberto" : "Covered terrace"} accent />
            <Feature icon="check" text={lang === "pt" ? "Bares exclusivos" : "Exclusive bars"} accent />
            <Feature icon="check" text={lang === "pt" ? "Abrigo da chuva" : "Rain shelter"} accent />
          </div>
        </div>
      </div>

      {/* Julio's take */}
      <div
        className="glass"
        style={{ padding: "12px 14px", borderRadius: 10, marginTop: 10, borderLeft: "3px solid var(--accent)" }}
      >
        <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5, fontStyle: "italic" }}>
          {lang === "pt"
            ? "\"Quando a turma fica na pista, prefiro o ingresso comum.\""
            : "\"When my friends are on the dance floor, I prefer a regular pass.\""}
        </p>
      </div>
    </div>
  );
}

function Feature({ icon, text, muted, accent }: { icon: string; text: string; muted?: boolean; accent?: boolean }): JSX.Element {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span
        className="ms"
        style={{
          fontSize: 14,
          color: muted ? "var(--muted)" : accent ? "var(--accent)" : "#2db6a6",
        }}
      >
        {icon}
      </span>
      <span style={{ fontSize: 12, color: muted ? "var(--muted)" : "var(--ink)" }}>{text}</span>
    </div>
  );
}
