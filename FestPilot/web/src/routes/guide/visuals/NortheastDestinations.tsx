/**
 * Northeast destination cards for the "northeast" article.
 *
 * Comparison of 5 NE destinations from the PDF.
 * Data from approved northeast article (PDF p65).
 */

interface Destination {
  nameEn: string;
  namePt: string;
  state: string;
  icon: string;
  color: string;
  forEn: string;
  forPt: string;
  tipEn: string;
  tipPt: string;
}

const DESTINATIONS: Destination[] = [
  {
    nameEn: "Trancoso",
    namePt: "Trancoso",
    state: "BA",
    icon: "park",
    color: "#e67e22",
    forEn: "Beach town — Julio's pick",
    forPt: "Vila de praia — escolha do Julio",
    tipEn: "Fly to Porto Seguro + transfer to village",
    tipPt: "Voe para Porto Seguro + transfer até a vila",
  },
  {
    nameEn: "Salvador",
    namePt: "Salvador",
    state: "BA",
    icon: "music_note",
    color: "var(--accent)",
    forEn: "Music, food and historic centre",
    forPt: "Música, comida e centro histórico",
    tipEn: "Make time for more than just the beach",
    tipPt: "Reserve tempo para mais do que só a praia",
  },
  {
    nameEn: "João Pessoa",
    namePt: "João Pessoa",
    state: "PB",
    icon: "self_improvement",
    color: "#2db6a6",
    forEn: "Relaxed stay near the waterfront",
    forPt: "Estadia relaxante perto do mar",
    tipEn: "Julio's pick for a calm base",
    tipPt: "Escolha do Julio para uma base tranquila",
  },
  {
    nameEn: "Fortaleza",
    namePt: "Fortaleza",
    state: "CE",
    icon: "location_city",
    color: "#3498db",
    forEn: "City + beach trips nearby",
    forPt: "Cidade + passeios de praia próximos",
    tipEn: "Keep a day for the city before beach trips",
    tipPt: "Reserve um dia para a cidade antes das praias",
  },
  {
    nameEn: "Maragogi",
    namePt: "Maragogi",
    state: "AL",
    icon: "pool",
    color: "#1abc9c",
    forEn: "Natural pools — check tide tables",
    forPt: "Piscinas naturais — confira a tábua de marés",
    tipEn: "Compare transfers from Recife and Maceió",
    tipPt: "Compare transfers de Recife e Maceió",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function NortheastDestinations({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual northeast-destinations" data-testid="guide-visual-northeast">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {DESTINATIONS.map((d, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${d.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span className="ms" style={{ fontSize: 20, color: d.color }}>{d.icon}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? d.namePt : d.nameEn}
                  <span style={{ fontSize: 11, color: "var(--muted)", fontWeight: 400, marginLeft: 6 }}>{d.state}</span>
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                  {lang === "pt" ? d.forPt : d.forEn}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: 28 }}>
              <span className="ms" style={{ fontSize: 14, color: d.color }}>tips_and_updates</span>
              <span style={{ fontSize: 12, color: "var(--muted)", fontStyle: "italic" }}>
                {lang === "pt" ? d.tipPt : d.tipEn}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
