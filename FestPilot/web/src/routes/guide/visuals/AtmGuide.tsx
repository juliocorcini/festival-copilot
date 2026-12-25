/**
 * ATM & cash guide for the "atm" article.
 *
 * Visual ATM finder tips and cash guidance.
 * Data from approved atm article + candidate JSON (s020-s022).
 * Visual reference: PDF page 17.
 */

interface Props {
  lang: "en" | "pt";
}

export function AtmGuide({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual atm-guide" data-testid="guide-visual-atm">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {/* Banco24Horas */}
        <div className="glass" style={{ borderRadius: 12, padding: "12px 14px", borderLeft: "3px solid #e02020" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <span className="ms" style={{ fontSize: 22, color: "#e02020" }}>local_atm</span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>Banco24Horas</div>
              <div style={{ fontSize: 11, color: "var(--muted)" }}>
                {lang === "pt" ? "Caixa vermelho com logo 24h" : "Red ATM with 24h logo"}
              </div>
            </div>
          </div>
          <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
            {lang === "pt"
              ? "Busque \"Banco24Horas\" no Maps. Aceita cartões internacionais (Visa/Mastercard)."
              : "Search \"Banco24Horas\" on Maps. Accepts international cards (Visa/Mastercard)."}
          </p>
        </div>

        {/* International card ATMs */}
        <div className="glass" style={{ borderRadius: 12, padding: "12px 14px", borderLeft: "3px solid var(--accent)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <span className="ms" style={{ fontSize: 22, color: "var(--accent)" }}>credit_card</span>
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
              {lang === "pt" ? "Cartão estrangeiro" : "Foreign card"}
            </div>
          </div>
          <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
            {lang === "pt"
              ? "Consulte o localizador de ATMs da Visa ou Mastercard. Alguns bancos cobram IOF + spread. Verifique com seu banco antes de viajar."
              : "Check the Visa or Mastercard ATM locator. Some banks charge IOF + spread. Check with your bank before travelling."}
          </p>
        </div>

        {/* Pix */}
        <div className="glass" style={{ borderRadius: 12, padding: "12px 14px", borderLeft: "3px solid #2db6a6" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <span className="ms" style={{ fontSize: 22, color: "#2db6a6" }}>qr_code_2</span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>Pix</div>
              <div style={{ fontSize: 11, color: "var(--muted)" }}>
                {lang === "pt" ? "Pagamento instantâneo" : "Instant payment"}
              </div>
            </div>
          </div>
          <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
            {lang === "pt"
              ? "Se tiver conta brasileira ou app como Wise, Pix é aceito em quase todo lugar. Sem taxa adicional."
              : "If you have a Brazilian account or an app like Wise, Pix is accepted almost everywhere. No extra fee."}
          </p>
        </div>
      </div>
    </div>
  );
}
