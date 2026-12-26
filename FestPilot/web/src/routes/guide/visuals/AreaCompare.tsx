/**
 * Hotel area comparison for the "hotel-area" article.
 *
 * Shows key stay areas with practical comparison.
 * Data from approved hotel-area article + candidate JSON (s046-s049).
 * Visual reference: PDF page 33.
 */

interface Area {
  nameEn: string;
  namePt: string;
  icon: string;
  color: string;
  descEn: string;
  descPt: string;
  tipEn: string;
  tipPt: string;
}

const AREAS: Area[] = [
  {
    nameEn: "Near Itu",
    namePt: "Perto de Itu",
    icon: "holiday_village",
    color: "#2db6a6",
    descEn: "Potentially closer to Parque Maeda; compare the actual hotel address and route.",
    descPt: "Pode ficar mais perto do Parque Maeda; compare o endereço real do hotel e o trajeto.",
    tipEn: "⚠ Check that your return ride is booked on every festival day.",
    tipPt: "⚠ Confirme a reserva da volta em cada dia de festival.",
  },
  {
    nameEn: "Indaiatuba / Sorocaba / Campinas",
    namePt: "Indaiatuba / Sorocaba / Campinas",
    icon: "apartment",
    color: "var(--accent)",
    descEn: "Separate inland cities; compare hotel availability and actual road distance to Itu.",
    descPt: "Cidades diferentes no interior; compare hospedagem e distância rodoviária real até Itu.",
    tipEn: "⚠ Proximity alone does not guarantee a shuttle. Confirm return transport, or allow tolls and fuel if driving.",
    tipPt: "⚠ Proximidade não garante shuttle. Confirme a volta; de carro, calcule pedágio e combustível.",
  },
  {
    nameEn: "São Paulo",
    namePt: "São Paulo",
    icon: "location_city",
    color: "var(--muted)",
    descEn: "City base for sightseeing and city services; allow for longer travel to and from Parque Maeda.",
    descPt: "Base na capital para passeios e serviços; considere deslocamentos mais longos até o Parque Maeda.",
    tipEn: "Compare the hotel, nearest station, and confirmed shuttle return stop. Berrini is an area of São Paulo, not another city.",
    tipPt: "Compare o hotel, estação próxima e desembarque confirmado na volta. Berrini é uma região da capital, não outra cidade.",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function AreaCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual area-compare" data-testid="guide-visual-hotel-area">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {AREAS.map((area, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${area.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span className="ms" style={{ fontSize: 20, color: area.color }}>{area.icon}</span>
              <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                {lang === "pt" ? area.namePt : area.nameEn}
              </div>
            </div>
            <p style={{ fontSize: 13, color: "var(--ink)", margin: "0 0 4px 28px", lineHeight: 1.5 }}>
              {lang === "pt" ? area.descPt : area.descEn}
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: 28 }}>
              {(() => {
                const rawTip = lang === "pt" ? area.tipPt : area.tipEn;
                const isObligation = rawTip.startsWith("⚠");
                const tipText = rawTip.replace(/^⚠\s*/, "");
                return (
                  <>
                    <span className="ms" style={{ fontSize: 14, color: isObligation ? "var(--accent)" : area.color }}>
                      {isObligation ? "warning" : "tips_and_updates"}
                    </span>
                    <span style={{ fontSize: 12, color: isObligation ? "var(--ink)" : "var(--muted)", fontStyle: "italic" }}>
                      {tipText}
                    </span>
                  </>
                );
              })()}
            </div>
          </div>
        ))}
      </div>

      {/* Key advice */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}
      >
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>route</span>
          {lang === "pt"
            ? "Escolha primeiro o ponto de desembarque da VOLTA. Confirme ida e volta todos os dias, último horário e local exato no voucher; some o custo até o hotel antes de reservar."
            : "Start with the confirmed RETURN drop-off. Confirm both directions every day, last departure and exact voucher location; price the remaining ride to your hotel before booking."}
        </p>
      </div>
    </div>
  );
}
