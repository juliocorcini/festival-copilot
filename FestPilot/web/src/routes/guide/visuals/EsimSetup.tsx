/**
 * eSIM setup guide for the "esim" article.
 *
 * Step-by-step eSIM activation with provider options.
 * Data from approved esim article + candidate JSON (s016-s019).
 * Visual reference: PDF page 16.
 */

interface Props {
  lang: "en" | "pt";
}

export function EsimSetup({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual esim-setup" data-testid="guide-visual-esim">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {/* Option A: Claro Flex Pass */}
        <div className="glass" style={{ borderRadius: 12, padding: "12px 14px", borderLeft: "3px solid #e02020" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span className="ms" style={{ fontSize: 20, color: "#e02020" }}>sim_card</span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>Claro Flex Pass</div>
              <div style={{ fontSize: 11, color: "var(--muted)" }}>
                {lang === "pt" ? "Sem ir à loja · eSIM" : "No store visit · eSIM"}
              </div>
            </div>
            <span
              style={{
                marginLeft: "auto", fontSize: 10, fontWeight: 700, color: "#2db6a6",
                textTransform: "uppercase", letterSpacing: 0.5,
              }}
            >
              {lang === "pt" ? "Minha escolha" : "My pick"}
            </span>
          </div>
          <ol style={{ margin: 0, paddingLeft: 20 }}>
            <Step n={1} lang={lang}
              en="Download the Claro flex app"
              pt="Baixe o app Claro flex" />
            <Step n={2} lang={lang}
              en={`In Brazil, tap "I'm an international visitor"`}
              pt={`No Brasil, toque em "I'm an international visitor"`} />
            <Step n={3} lang={lang}
              en="Have passport, local address and 3D Secure card ready"
              pt="Tenha passaporte, endereço local e cartão 3D Secure" />
          </ol>
        </div>

        {/* Option B: Claro Pré */}
        <div className="glass" style={{ borderRadius: 12, padding: "12px 14px", borderLeft: "3px solid var(--accent)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span className="ms" style={{ fontSize: 20, color: "var(--accent)" }}>storefront</span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>Claro Pré</div>
              <div style={{ fontSize: 11, color: "var(--muted)" }}>
                {lang === "pt" ? "Recargas · eSIM ou chip" : "Top up · eSIM or physical SIM"}
              </div>
            </div>
          </div>
          <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
            {lang === "pt"
              ? "Sem CPF, leve o passaporte a uma loja Claro. Eles ativam eSIM ou chip físico. Pergunte quando os dados expiram."
              : "Without a CPF, take your passport to a Claro store. They can activate eSIM or physical SIM. Ask when your data expires."}
          </p>
        </div>

        {/* Backup: TIM */}
        <div className="glass" style={{ borderRadius: 12, padding: "10px 14px", borderLeft: "3px solid var(--muted)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="ms" style={{ fontSize: 18, color: "var(--muted)" }}>phone_callback</span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>
                {lang === "pt" ? "Plano B: TIM Pré" : "Backup: TIM Pré"}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>
                {lang === "pt" ? "Ligue *144 com passaporte e endereço" : "Call *144 with passport and local address"}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Step({ n: _n, en, pt, lang }: { n: number; en: string; pt: string; lang: "en" | "pt" }): JSX.Element {
  return (
    <li style={{ fontSize: 13, color: "var(--ink)", lineHeight: 1.6, marginBottom: 2 }}>
      {lang === "pt" ? pt : en}
    </li>
  );
}
