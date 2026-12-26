/**
 * Transport comparison for the "car" article.
 *
 * Compare official festival shuttle separately from private travel-partner excursions, van/sítio and rental cars.
 * Data from approved car article + candidate JSON (s050-s052).
 * Visual reference: PDF page 35.
 */

interface TransportOption {
  icon: string;
  nameEn: string;
  namePt: string;
  descEn: string;
  descPt: string;
  color: string;
  pros: { en: string; pt: string }[];
  cons: { en: string; pt: string }[];
  julioChoice?: boolean;
}

const OPTIONS: TransportOption[] = [
  {
    icon: "directions_bus",
    nameEn: "Official festival bus (shuttle)",
    namePt: "Ônibus oficial do festival (shuttle)",
    descEn: "Book the festival’s official transport separately, or verify inclusion in your ticket package.",
    descPt: "Reserve o transporte oficial do festival separadamente ou confirme se o pacote já inclui.",
    color: "#2db6a6",
    julioChoice: true,
    pros: [
      { en: "No parking needed", pt: "Sem estacionamento" },
      { en: "Check confirmed pickup and return in the voucher", pt: "Confira embarque e retorno confirmados no voucher" },
    ],
    cons: [
      { en: "Fixed departure times", pt: "Horários fixos" },
    ],
  },
  {
    icon: "directions_bus",
    nameEn: "Private travel-partner excursion",
    namePt: "Excursão privada de parceiro de viagem",
    descEn: "Private operators, such as Juca na Balada or Fritur, are distinct from the festival’s official shuttle; verify the current offer.",
    descPt: "Operadores privados, como Juca na Balada ou Fritur, não são o shuttle oficial do festival; confira a oferta atual.",
    color: "#2db6a6",
    pros: [
      { en: "Compare package and departure options", pt: "Compare pacotes e opções de embarque" },
    ],
    cons: [
      { en: "⚠ Verify operator, times, exact stops, baggage, ticket inclusions and refund terms", pt: "⚠ Confirme operadora, horários, pontos exatos, bagagem, ingresso incluído e regras de reembolso" },
    ],
  },
  {
    icon: "airport_shuttle",
    nameEn: "Van / Sítio",
    namePt: "Van / Sítio",
    descEn: "Country property with shared transport",
    descPt: "Propriedade rural com transporte compartilhado",
    color: "var(--accent)",
    pros: [
      { en: "Lodging or meals only if stated in the package", pt: "Refeições ou hospedagem somente se constarem no pacote" },
      { en: "Good for groups with luggage", pt: "Bom para grupos com malas" },
    ],
    cons: [
      { en: "⚠ Agree on last pickup first", pt: "⚠ Combine o último embarque antes" },
    ],
  },
  {
    icon: "directions_car",
    nameEn: "Rental Car",
    namePt: "Carro Alugado",
    descEn: "Freedom to explore the region; check city licence-plate driving restrictions with the rental company",
    descPt: "Liberdade para explorar a região; confira com a locadora as restrições de rodízio da capital",
    color: "var(--muted)",
    pros: [
      { en: "Leave when you want", pt: "Saia quando quiser" },
      { en: "Explore nearby towns", pt: "Explore cidades vizinhas" },
    ],
    cons: [
      { en: "Parking lines after last set", pt: "Fila no estacionamento após o show" },
      { en: "⚠ Designated driver needed", pt: "⚠ Precisa de motorista da vez" },
    ],
  },
];

interface Props {
  lang: "en" | "pt";
}

export function TransportCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual transport-compare" data-testid="guide-visual-car">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {OPTIONS.map((opt, i) => (
          <div
            key={i}
            className="glass"
            style={{
              borderRadius: 12,
              padding: "12px 14px",
              borderLeft: `3px solid ${opt.color}`,
              position: "relative",
            }}
          >
            {opt.julioChoice && (
              <span
                style={{
                  position: "absolute", top: 8, right: 10, fontSize: 10, fontWeight: 700,
                  color: opt.color, textTransform: "uppercase", letterSpacing: 0.5,
                }}
              >
                {lang === "pt" ? "Minha escolha" : "My pick"}
              </span>
            )}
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
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", paddingLeft: 30 }}>
              <div>
                {opt.pros.map((p, j) => (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2 }}>
                    <span className="ms" style={{ fontSize: 13, color: "#2db6a6" }}>add</span>
                    <span style={{ fontSize: 12, color: "var(--ink)" }}>{lang === "pt" ? p.pt : p.en}</span>
                  </div>
                ))}
              </div>
              <div>
                {opt.cons.map((c, j) => {
                  const rawText = lang === "pt" ? c.pt : c.en;
                  const isObligation = rawText.startsWith("⚠");
                  const text = rawText.replace(/^⚠\s*/, "");
                  return (
                    <div key={j} style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2 }}>
                      <span className="ms" style={{ fontSize: 13, color: isObligation ? "var(--accent)" : "var(--muted)" }}>
                        {isObligation ? "warning" : "remove"}
                      </span>
                      <span style={{ fontSize: 12, color: isObligation ? "var(--ink)" : "var(--muted)" }}>{text}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Callout */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}
      >
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5, fontStyle: "italic" }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>info</span>
          {lang === "pt"
            ? "Na ida Uber pode funcionar. Na volta, não conte com táxi/Uber. Reserve shuttle ou van antes."
            : "An Uber can work on the way in. Don't count on a taxi or Uber at closing. Book a shuttle or van in advance."}
        </p>
      </div>
    </div>
  );
}
