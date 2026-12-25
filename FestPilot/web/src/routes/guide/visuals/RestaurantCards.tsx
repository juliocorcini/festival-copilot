import { GuideIcon } from "./GuideIcon";

/**
 * Restaurant/dining cards for the "dining" article.
 *
 * Group dining options with Julio's picks.
 * Data from approved dining article (PDF p56).
 */

interface Restaurant {
  name: string;
  icon: string;
  color: string;
  typeEn: string;
  typePt: string;
  pickEn: string;
  pickPt: string;
}

const RESTAURANTS: Restaurant[] = [
  {
    name: "Barbacoa",
    icon: "outdoor_grill",
    color: "var(--accent)",
    typeEn: "Churrascaria",
    typePt: "Churrascaria",
    pickEn: "Ask if everyone must order the same option.",
    pickPt: "Pergunte se todos precisam pedir o mesmo.",
  },
  {
    name: "Coco Bambu",
    icon: "set_meal",
    color: "#2db6a6",
    typeEn: "Shared dishes",
    typePt: "Pratos para dividir",
    pickEn: "Order Camarão Internacional. Ask \"Serve quantas pessoas?\"",
    pickPt: "Peça Camarão Internacional. Pergunte \"Serve quantas pessoas?\"",
  },
  {
    name: "Rodízio",
    icon: "restaurant",
    color: "#e67e22",
    typeEn: "All-you-can-eat rounds",
    typePt: "Rodízio",
    pickEn: "Search for \"rodízio\" + sushi, pizza or churrasco.",
    pickPt: "Busque \"rodízio\" + sushi, pizza ou churrasco.",
  },
  {
    name: "Botanikafé",
    icon: "coffee",
    color: "#3498db",
    typeEn: "Café in Jardins",
    typePt: "Café nos Jardins",
    pickEn: "Save for coffee — Julio's calm pick.",
    pickPt: "Reserve para café — escolha tranquila do Julio.",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function RestaurantCards({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual restaurant-cards" data-testid="guide-visual-dining">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {RESTAURANTS.map((r, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${r.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <GuideIcon name={r.icon} size={20} color={r.color} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>{r.name}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>{lang === "pt" ? r.typePt : r.typeEn}</div>
              </div>
            </div>
            <p style={{ fontSize: 13, color: "var(--ink)", margin: "0 0 0 28px", lineHeight: 1.5 }}>
              {lang === "pt" ? r.pickPt : r.pickEn}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
