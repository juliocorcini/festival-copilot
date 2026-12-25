/**
 * Shopping options cards for the "shopping" article.
 *
 * Where to buy forgotten items in São Paulo.
 * Data from approved shopping article (PDF p54).
 */

interface Option {
  nameEn: string;
  namePt: string;
  icon: string;
  color: string;
  forEn: string;
  forPt: string;
  tipEn: string;
  tipPt: string;
}

const OPTIONS: Option[] = [
  {
    nameEn: "Near your hotel",
    namePt: "Perto do hotel",
    icon: "storefront",
    color: "var(--accent)",
    forEn: "Carrefour or Oxxo for essentials",
    forPt: "Carrefour ou Oxxo para itens essenciais",
    tipEn: "Check branch hours — they vary",
    tipPt: "Confira horário da filial — varia",
  },
  {
    nameEn: "Online delivery",
    namePt: "Entrega online",
    icon: "local_shipping",
    color: "#2db6a6",
    forEn: "Mercado Livre or Amazon Brasil",
    forPt: "Mercado Livre ou Amazon Brasil",
    tipEn: "Check delivery to your postcode (CEP). Ask hotel about parcels.",
    tipPt: "Confira entrega no seu CEP. Pergunte ao hotel sobre encomendas.",
  },
  {
    nameEn: "Shopping centres",
    namePt: "Shoppings",
    icon: "shopping_bag",
    color: "#e67e22",
    forEn: "Center Norte (north) or Cidade Jardim (luxury)",
    forPt: "Center Norte (norte) ou Cidade Jardim (luxo)",
    tipEn: "Check store hours before making the trip",
    tipPt: "Confira horários antes de ir",
  },
  {
    nameEn: "Rua 25 de Março",
    namePt: "Rua 25 de Março",
    icon: "store",
    color: "#3498db",
    forEn: "Street market for small items",
    forPt: "Comércio de rua para itens menores",
    tipEn: "Take care with valuables in crowded areas",
    tipPt: "Cuidado com pertences em áreas lotadas",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function ShoppingCards({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual shopping-cards" data-testid="guide-visual-shopping">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {OPTIONS.map((o, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${o.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span className="ms" style={{ fontSize: 20, color: o.color }}>{o.icon}</span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? o.namePt : o.nameEn}
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                  {lang === "pt" ? o.forPt : o.forEn}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: 28 }}>
              <span className="ms" style={{ fontSize: 14, color: o.color }}>tips_and_updates</span>
              <span style={{ fontSize: 12, color: "var(--muted)", fontStyle: "italic" }}>
                {lang === "pt" ? o.tipPt : o.tipEn}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="glass" style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}>
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>translate</span>
          {lang === "pt"
            ? "CEP = código postal. Retirada = pickup. Entrega = delivery."
            : "CEP means postcode. Retirada means pickup. Entrega means delivery."}
        </p>
      </div>
    </div>
  );
}
