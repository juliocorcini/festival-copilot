/**
 * Social vs Full ticket comparison for the "social" article.
 *
 * Visual comparison of ticket types available, with key differences
 * and eligibility rules. No invented prices.
 *
 * Data: from approved social.json with sources s013-s014.
 * Visual reference: PDF page 13.
 */

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function TicketCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual ticket-compare" data-testid="guide-visual-social">
      {/* Comparison cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
        {/* Social ticket */}
        <div
          className="glass"
          style={{
            borderRadius: 12,
            padding: 14,
            borderTop: "3px solid #2db6a6",
            textAlign: "center",
          }}
        >
          <span className="ms" style={{ fontSize: 28, color: "#2db6a6", display: "block", marginBottom: 6 }}>
            volunteer_activism
          </span>
          <div style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)" }}>Social</div>
          <div
            style={{
              fontSize: 20,
              fontWeight: 800,
              color: "#2db6a6",
              fontFamily: "'Oswald', sans-serif",
              margin: "6px 0",
            }}
          >
            -40%
          </div>
          <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.3 }}>
            {lang === "pt"
              ? "Aceita qualquer nacionalidade"
              : "Open to all nationalities"}
          </div>
          <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 4, lineHeight: 1.3 }}>
            {lang === "pt"
              ? "R$ 30 de doação automática"
              : "R$ 30 auto donation"}
          </div>
        </div>

        {/* Full price ticket */}
        <div
          className="glass"
          style={{
            borderRadius: 12,
            padding: 14,
            borderTop: "3px solid var(--accent)",
            textAlign: "center",
          }}
        >
          <span className="ms" style={{ fontSize: 28, color: "var(--accent)", display: "block", marginBottom: 6 }}>
            confirmation_number
          </span>
          <div style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)" }}>
            {lang === "pt" ? "Inteira" : "Full Price"}
          </div>
          <div
            style={{
              fontSize: 20,
              fontWeight: 800,
              color: "var(--accent)",
              fontFamily: "'Oswald', sans-serif",
              margin: "6px 0",
            }}
          >
            100%
          </div>
          <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.3 }}>
            {lang === "pt"
              ? "Sem requisitos especiais"
              : "No special requirements"}
          </div>
        </div>
      </div>

      {/* Meia-entrada info */}
      <div
        className="glass"
        style={{ padding: "12px 14px", borderRadius: 10, marginTop: 10, borderLeft: "3px solid var(--accent)" }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--accent)", marginBottom: 4 }}>
          Meia-entrada (50%)
        </div>
        <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          {lang === "pt"
            ? "Reservada a brasileiros que atendam aos critérios: estudantes elegíveis, PcD, 60+ e docentes da rede pública paulista."
            : "Reserved for Brazilian citizens meeting the criteria: eligible students, people with disabilities, 60+, and SP public school teachers."}
        </p>
      </div>

      {/* Practical details */}
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <InfoChip
          icon="shopping_cart"
          text={lang === "pt" ? "Até 6 por conta" : "Up to 6 per account"}
        />
        <InfoChip
          icon="credit_card"
          text={lang === "pt" ? "Crédito pessoal" : "Personal credit card"}
        />
        <InfoChip
          icon="qr_code_2"
          text="Pix"
        />
      </div>
    </div>
  );
}

function InfoChip({ icon, text }: { icon: string; text: string }): JSX.Element {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        fontSize: 11,
        color: "var(--muted)",
        padding: "6px 10px",
        borderRadius: 20,
        background: "var(--glass)",
      }}
    >
      <span className="ms" style={{ fontSize: 14 }}>{icon}</span>
      {text}
    </div>
  );
}
