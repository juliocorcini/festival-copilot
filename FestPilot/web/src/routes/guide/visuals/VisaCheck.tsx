/**
 * Visa check cards for the "visa" article.
 *
 * Shows actionable visa check steps with links.
 * Data from approved visa article + candidate JSON (s001-s003 sources).
 * Visual reference: PDF page 9.
 */

interface Props {
  lang: "en" | "pt";
}

export function VisaCheck({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual visa-check" data-testid="guide-visual-visa">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {/* Step 1 — Check your passport */}
        <Card
          icon="passport"
          step={1}
          headingEn="Check your passport"
          headingPt="Verifique seu passaporte"
          textEn="The eVisa portal serves US, Canadian and Australian passport holders. Apply early."
          textPt="O portal eVisa atende passaportes dos EUA, Canadá e Austrália. Solicite com antecedência."
          lang={lang}
          link="https://evisa.gov.br"
          linkLabel="eVisa portal ↗"
        />

        {/* Step 2 — Transit visas */}
        <Card
          icon="connecting_airports"
          step={2}
          headingEn="Check transit countries"
          headingPt="Confira países de escala"
          textEn="Check the countries on your way there AND back. Some require a transit visa even for a layover."
          textPt="Confira os países da ida E da volta. Alguns exigem visto de trânsito mesmo para escala."
          lang={lang}
        />

        {/* Step 3 — Save offline */}
        <Card
          icon="download"
          step={3}
          headingEn="Save documents offline"
          headingPt="Salve documentos offline"
          textEn="Save your insurance details and emergency contacts offline. See the Offline checklist."
          textPt="Salve o seguro e contatos de emergência offline. Veja o Checklist Offline."
          lang={lang}
        />
      </div>
    </div>
  );
}

function Card({
  icon, step, headingEn, headingPt, textEn, textPt, lang, link, linkLabel,
}: {
  icon: string; step: number;
  headingEn: string; headingPt: string;
  textEn: string; textPt: string;
  lang: "en" | "pt";
  link?: string; linkLabel?: string;
}): JSX.Element {
  return (
    <div className="glass" style={{ padding: "12px 14px", borderRadius: 10, borderLeft: "3px solid var(--accent)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <span
          style={{
            width: 24, height: 24, borderRadius: "50%", background: "var(--accent)",
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            fontSize: 12, fontWeight: 800, color: "var(--bg)", flexShrink: 0,
          }}
        >{step}</span>
        <span className="ms" style={{ fontSize: 18, color: "var(--accent)" }}>{icon}</span>
        <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
          {lang === "pt" ? headingPt : headingEn}
        </span>
      </div>
      <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5, paddingLeft: 32 }}>
        {lang === "pt" ? textPt : textEn}
      </p>
      {link && (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex", alignItems: "center", gap: 4,
            marginTop: 6, marginLeft: 32, fontSize: 12, color: "var(--accent)",
            textDecoration: "none", minHeight: 44, padding: "4px 0",
          }}
        >
          {linkLabel}
        </a>
      )}
    </div>
  );
}
