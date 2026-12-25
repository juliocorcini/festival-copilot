/**
 * Laroc venue highlight for the "laroc" article.
 *
 * Shows Laroc as a highlight venue card with transport info.
 * Data from approved laroc article (PDF p59).
 */

interface Props {
  lang: "en" | "pt";
}

export function LarocHighlight({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual laroc-highlight" data-testid="guide-visual-laroc">
      <div
        className="glass"
        style={{ borderRadius: 14, padding: "16px 14px", borderTop: "3px solid var(--accent)", textAlign: "center" }}
      >
        <span className="ms" style={{ fontSize: 32, color: "var(--accent)", display: "block", marginBottom: 6 }}>
          nightlife
        </span>
        <div style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", marginBottom: 2 }}>
          Laroc Valinhos
        </div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 4 }}>
          {lang === "pt" ? "#7 DJ Mag Top 100 Clubs 2026" : "#7 DJ Mag Top 100 Clubs 2026"}
        </div>
        <div style={{ fontSize: 12, color: "var(--accent)", fontWeight: 600, marginBottom: 12 }}>
          {lang === "pt"
            ? "\"Para mim, o melhor club do Brasil.\""
            : "\"For me, the best club in Brazil.\""}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, textAlign: "left" }}>
          <InfoRow
            icon="directions_bus"
            textEn="Take the Fritur bus from São Paulo"
            textPt="Pegue o ônibus Fritur de São Paulo"
            lang={lang}
          />
          <InfoRow
            icon="location_on"
            textEn="Valinhos — outside SP city"
            textPt="Valinhos — fora da capital"
            lang={lang}
          />
          <InfoRow
            icon="confirmation_number"
            textEn="Book bus + party ticket separately"
            textPt="Reserve ônibus + ingresso separadamente"
            lang={lang}
          />
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
        <AlsoCheckCard
          name={lang === "pt" ? "ARCA / Komplexo Tempo" : "ARCA / Komplexo Tempo"}
          descEn="SP venues — check event dates"
          descPt="Casas em SP — veja datas dos eventos"
          icon="event"
          lang={lang}
        />
        <AlsoCheckCard
          name="CAOS"
          descEn="Campinas calendar — if already in the region"
          descPt="Agenda Campinas — se já estiver na região"
          icon="schedule"
          lang={lang}
        />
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

function AlsoCheckCard({ name, descEn, descPt, icon, lang }: { name: string; descEn: string; descPt: string; icon: string; lang: "en" | "pt" }): JSX.Element {
  return (
    <div className="glass" style={{ borderRadius: 10, padding: "10px 14px", borderLeft: "3px solid var(--muted)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span className="ms" style={{ fontSize: 18, color: "var(--muted)" }}>{icon}</span>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>{name}</div>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>{lang === "pt" ? descPt : descEn}</div>
        </div>
      </div>
    </div>
  );
}
