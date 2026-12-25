/**
 * The Gathering event highlight for the "gathering" article.
 *
 * Shows the Thursday party as an event card with key details.
 * Data from approved gathering article + candidate JSON (s003, s060, s002).
 * Visual reference: PDF page 41.
 */

interface Props {
  lang: "en" | "pt";
}

export function GatheringHighlight({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual gathering-highlight" data-testid="guide-visual-gathering">
      {/* Event card */}
      <div
        className="glass"
        style={{
          borderRadius: 14,
          padding: "16px 14px",
          borderTop: "3px solid var(--accent)",
          textAlign: "center",
        }}
      >
        <span className="ms" style={{ fontSize: 32, color: "var(--accent)", display: "block", marginBottom: 6 }}>
          celebration
        </span>
        <div style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", marginBottom: 2 }}>
          The Gathering
        </div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>
          {lang === "pt" ? "Quinta, 29 de abril" : "Thursday, 29 April"}
        </div>

        {/* Key points */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, textAlign: "left" }}>
          <InfoRow
            icon="how_to_reg"
            textEn="Included with DreamVille & Global Journey"
            textPt="Incluso no DreamVille e Global Journey"
            lang={lang}
          />
          <InfoRow
            icon="groups"
            textEn="One dance floor for the whole group"
            textPt="Uma pista para toda a turma"
            lang={lang}
          />
          <InfoRow
            icon="handshake"
            textEn="Meet your neighbours before the stages split the group"
            textPt="Conheça os vizinhos antes de se dividir pelos palcos"
            lang={lang}
          />
        </div>
      </div>

      {/* Julio's tip */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}
      >
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5, fontStyle: "italic" }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>
            local_bar
          </span>
          {lang === "pt"
            ? "\"Adoro começar com as nossas bebidas no camping. Confiram as regras de cada área antes.\""
            : "\"I love starting with our own drinks at camp. Check the drink rules for each area first.\""}
        </p>
      </div>
    </div>
  );
}

function InfoRow({ icon, textEn, textPt, lang }: { icon: string; textEn: string; textPt: string; lang: "en" | "pt" }): JSX.Element {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span className="ms" style={{ fontSize: 18, color: "var(--accent)", flexShrink: 0 }}>{icon}</span>
      <span style={{ fontSize: 13, color: "var(--ink)" }}>{lang === "pt" ? textPt : textEn}</span>
    </div>
  );
}
