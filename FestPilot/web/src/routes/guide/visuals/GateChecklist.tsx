/**
 * Gate checklist for the "allowed" article.
 *
 * Category-based visual for items to check before entering.
 * Data from approved allowed article (s001).
 * Visual reference: PDF page 43.
 *
 * NOTE: The article instructs users to "check the festival list" rather
 * than listing specific items. This visual shows CHECK CATEGORIES, not
 * specific allowed/prohibited items — those change per edition.
 */

interface CheckCategory {
  icon: string;
  labelEn: string;
  labelPt: string;
  noteEn: string;
  notePt: string;
  color: string;
}

const CATEGORIES: CheckCategory[] = [
  {
    icon: "backpack",
    labelEn: "Bags",
    labelPt: "Mochilas",
    noteEn: "Size limits may differ by gate",
    notePt: "Limite de tamanho pode variar por portão",
    color: "#2db6a6",
  },
  {
    icon: "water_drop",
    labelEn: "Liquids & bottles",
    labelPt: "Líquidos e garrafas",
    noteEn: "Check hydration pack rules",
    notePt: "Confira regras de mochila de hidratação",
    color: "#3498db",
  },
  {
    icon: "fastfood",
    labelEn: "Food & cans",
    labelPt: "Alimentos e latas",
    noteEn: "Sealed food — check both lists",
    notePt: "Alimentos lacrados — confira as duas listas",
    color: "var(--accent)",
  },
  {
    icon: "flag",
    labelEn: "Flags & supports",
    labelPt: "Bandeiras e suportes",
    noteEn: "Size and pole restrictions",
    notePt: "Restrições de tamanho e haste",
    color: "var(--muted)",
  },
  {
    icon: "medication",
    labelEn: "Medication",
    labelPt: "Medicamentos",
    noteEn: "Bring prescription or doctor's note",
    notePt: "Leve receita ou declaração médica",
    color: "#9B59B6",
  },
  {
    icon: "badge",
    labelEn: "ID",
    labelPt: "Documento",
    noteEn: "Required for entry",
    notePt: "Obrigatório para entrar",
    color: "#e74c3c",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function GateChecklist({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual gate-checklist" data-testid="guide-visual-allowed">
      {/* Two-list reminder */}
      <div
        className="glass"
        style={{ borderRadius: 10, padding: "10px 14px", marginBottom: 10, borderLeft: "3px solid var(--accent)" }}
      >
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>checklist</span>
          {lang === "pt"
            ? "Confira as listas do festival E do DreamVille — as regras podem ser diferentes."
            : "Check both the festival AND the DreamVille list — rules can differ."}
        </p>
      </div>

      {/* Category grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {CATEGORIES.map((cat, i) => (
          <div
            key={i}
            className="glass"
            style={{
              borderRadius: 10,
              padding: "10px 10px",
              borderTop: `3px solid ${cat.color}`,
              textAlign: "center",
            }}
          >
            <span className="ms" style={{ fontSize: 24, color: cat.color, display: "block", marginBottom: 4 }}>
              {cat.icon}
            </span>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>
              {lang === "pt" ? cat.labelPt : cat.labelEn}
            </div>
            <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 2, lineHeight: 1.3 }}>
              {lang === "pt" ? cat.notePt : cat.noteEn}
            </div>
          </div>
        ))}
      </div>

      {/* Accessibility note */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid #3498db" }}
      >
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "#3498db", verticalAlign: "middle", marginRight: 4 }}>accessible</span>
          {lang === "pt"
            ? "Precisa de acessibilidade? Contate o organizador com o tipo do ingresso antes da viagem."
            : "Need accessibility arrangements? Contact the organizer with your ticket type before the trip."}
        </p>
      </div>
    </div>
  );
}
