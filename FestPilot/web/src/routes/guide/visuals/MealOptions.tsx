/**
 * Meal booking options for the "meals" article.
 *
 * DreamVille Breakfast / Brasa / Food Trucks comparison.
 * Data from approved meals article (s061, s109).
 * Visual reference: PDF page 47.
 */

interface MealOption {
  icon: string;
  nameEn: string;
  namePt: string;
  descEn: string;
  descPt: string;
  color: string;
  features: { en: string; pt: string; kind: "pro" | "neutral" | "warn" }[];
}

const OPTIONS: MealOption[] = [
  {
    icon: "egg_alt",
    nameEn: "DreamVille Breakfast",
    namePt: "Café da manhã DreamVille",
    descEn: "Eggs, fruit, bread, pão de queijo",
    descPt: "Ovos, frutas, pão, pão de queijo",
    color: "#2db6a6",
    features: [
      { en: "Good variety — I'd book again", pt: "Boa variedade — eu reservaria de novo", kind: "pro" },
      { en: "Check the new menu and time slot", pt: "Confira o novo cardápio e horário", kind: "neutral" },
    ],
  },
  {
    icon: "outdoor_grill",
    nameEn: "Brasa",
    namePt: "Brasa",
    descEn: "Barbecue and atmosphere",
    descPt: "Churrasco e ambiente",
    color: "var(--accent)",
    features: [
      { en: "I liked the barbecue in 2024", pt: "Gostei do churrasco em 2024", kind: "pro" },
      { en: "Check seating and serving times vs sets", pt: "⚠ Compare horário da janta com os shows", kind: "warn" },
    ],
  },
  {
    icon: "local_dining",
    nameEn: "Food Trucks",
    namePt: "Food Trucks",
    descEn: "Browse on the go",
    descPt: "Passeie e escolha",
    color: "var(--muted)",
    features: [
      { en: "Mesa Garden and vegetarian options", pt: "Mesa Garden e opções vegetarianas", kind: "pro" },
      { en: "Check the menu for locations", pt: "Confira o cardápio e locais", kind: "neutral" },
    ],
  },
];

interface Props {
  lang: "en" | "pt";
}

export function MealOptions({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual meal-options" data-testid="guide-visual-meals">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {OPTIONS.map((opt, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${opt.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span className="ms" style={{ fontSize: 22, color: opt.color }}>{opt.icon}</span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? opt.namePt : opt.nameEn}
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                  {lang === "pt" ? opt.descPt : opt.descEn}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 3, paddingLeft: 30 }}>
              {opt.features.map((f, j) => {
                const rawText = lang === "pt" ? f.pt : f.en;
                const isWarn = rawText.startsWith("⚠") || f.kind === "warn";
                const text = rawText.replace(/^⚠\s*/, "");
                const iconName = isWarn ? "warning" : f.kind === "pro" ? "check" : "remove";
                const iconColor = isWarn ? "var(--accent)" : f.kind === "pro" ? "#2db6a6" : "var(--muted)";
                return (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <span className="ms" style={{ fontSize: 13, color: iconColor }}>{iconName}</span>
                    <span style={{ fontSize: 12, color: "var(--ink)" }}>{text}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Allergy callout */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid #e74c3c" }}
      >
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "#e74c3c", verticalAlign: "middle", marginRight: 4 }}>warning</span>
          {lang === "pt"
            ? "Alergia alimentar? Mostre ao vendedor: \"Tenho alergia a ____. Há risco de contato com esse ingrediente?\""
            : "Food allergy? Show the vendor: \"Tenho alergia a ____. Há risco de contato com esse ingrediente?\""}
        </p>
      </div>
    </div>
  );
}
