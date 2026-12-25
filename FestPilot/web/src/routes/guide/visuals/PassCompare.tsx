/**
 * Pass comparison for the "passes" article.
 *
 * Side-by-side comparison of Day Pass, Full Madness, and DreamVille.
 * Data from approved passes article + candidate JSON (s011, s003, s012).
 * Visual reference: PDF page 12.
 */

interface PassOption {
  nameEn: string;
  namePt: string;
  icon: string;
  daysEn: string;
  daysPt: string;
  accentColor: string;
  perks: { en: string; pt: string; included: boolean }[];
  julioChoice?: boolean;
}

const PASSES: PassOption[] = [
  {
    nameEn: "Day Pass",
    namePt: "Day Pass",
    icon: "confirmation_number",
    daysEn: "1 day",
    daysPt: "1 dia",
    accentColor: "var(--muted)",
    perks: [
      { en: "One festival day", pt: "Um dia de festival", included: true },
      { en: "⚠ Match shuttle to this date", pt: "⚠ Combine o shuttle com a data", included: false },
      { en: "Camping", pt: "Camping", included: false },
    ],
  },
  {
    nameEn: "Full Madness",
    namePt: "Full Madness",
    icon: "local_activity",
    daysEn: "Fri – Sun",
    daysPt: "Sex – Dom",
    accentColor: "var(--accent)",
    perks: [
      { en: "Three festival days", pt: "Três dias de festival", included: true },
      { en: "⚠ Budget for 3 round trips", pt: "⚠ Inclua 3 idas e voltas no custo", included: false },
      { en: "Camping", pt: "Camping", included: false },
    ],
  },
  {
    nameEn: "DreamVille",
    namePt: "DreamVille",
    icon: "camping",
    daysEn: "Thu – Mon",
    daysPt: "Qui – Seg",
    accentColor: "#2db6a6",
    julioChoice: true,
    perks: [
      { en: "Three festival days", pt: "Três dias de festival", included: true },
      { en: "Walk back after last set", pt: "Volta a pé depois do show", included: true },
      { en: "Camping + Gathering", pt: "Camping + Gathering", included: true },
    ],
  },
];

interface Props {
  lang: "en" | "pt";
}

export function PassCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual pass-compare" data-testid="guide-visual-passes">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {PASSES.map((pass, i) => (
          <div
            key={i}
            className="glass"
            style={{
              borderRadius: 12,
              padding: "12px 14px",
              borderLeft: `3px solid ${pass.accentColor}`,
              position: "relative",
            }}
          >
            {pass.julioChoice && (
              <span
                style={{
                  position: "absolute", top: 8, right: 10, fontSize: 10, fontWeight: 700,
                  color: pass.accentColor, textTransform: "uppercase", letterSpacing: 0.5,
                }}
              >
                {lang === "pt" ? "Minha escolha" : "My pick"}
              </span>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span className="ms" style={{ fontSize: 20, color: pass.accentColor }}>{pass.icon}</span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? pass.namePt : pass.nameEn}
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                  {lang === "pt" ? pass.daysPt : pass.daysEn}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 3, paddingLeft: 28 }}>
              {pass.perks.map((perk, j) => {
                const isWarning = (lang === "pt" ? perk.pt : perk.en).startsWith("⚠");
                const text = (lang === "pt" ? perk.pt : perk.en).replace(/^⚠\s*/, "");
                return (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span className="ms" style={{ fontSize: 14, color: isWarning ? "var(--accent)" : perk.included ? "#2db6a6" : "var(--muted)" }}>
                      {isWarning ? "warning" : perk.included ? "check" : "close"}
                    </span>
                    <span style={{ fontSize: 12, color: isWarning ? "var(--ink)" : perk.included ? "var(--ink)" : "var(--muted)" }}>
                      {text}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
