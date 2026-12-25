import { GuideIcon } from "./GuideIcon";

/**
 * Brazilian food cards for the "food" article.
 *
 * Four food categories to try, with descriptions.
 * Data from approved food article (PDF p55).
 */

interface Food {
  nameEn: string;
  namePt: string;
  icon: string;
  color: string;
  whatEn: string;
  whatPt: string;
  tipEn: string;
  tipPt: string;
}

const FOODS: Food[] = [
  {
    nameEn: "Pastel de feira",
    namePt: "Pastel de feira",
    icon: "lunch_dining",
    color: "var(--accent)",
    whatEn: "Thin, crisp fried pastry. Try ground beef and egg.",
    whatPt: "Massa fina e crocante frita. Peça carne moída e ovo.",
    tipEn: "Find at a street market or pastelaria",
    tipPt: "Encontre na feira de rua ou pastelaria",
  },
  {
    nameEn: "Coxinha & pão de queijo",
    namePt: "Coxinha e pão de queijo",
    icon: "bakery_dining",
    color: "#e67e22",
    whatEn: "Chicken coxinha (potato dough). Small cheese bread.",
    whatPt: "Coxinha de frango (massa de batata). Pãozinho de queijo.",
    tipEn: "Try at any bakery (padaria)",
    tipPt: "Prove em qualquer padaria",
  },
  {
    nameEn: "Pizza, SP style",
    namePt: "Pizza paulistana",
    icon: "local_pizza",
    color: "#2db6a6",
    whatEn: "Stuffed crust (borda recheada). Requeijão spread.",
    whatPt: "Borda recheada. Requeijão como cobertura.",
    tipEn: "Ask about half-and-half combinations",
    tipPt: "Pergunte sobre combinações meio a meio",
  },
  {
    nameEn: "Sweets & drinks",
    namePt: "Doces e bebidas",
    icon: "icecream",
    color: "#3498db",
    whatEn: "Brigadeiro (chocolate sweet). Açaí with toppings. Guaraná.",
    whatPt: "Brigadeiro. Açaí com coberturas. Guaraná.",
    tipEn: "Guaraná is the Brazilian soft drink",
    tipPt: "Guaraná é o refrigerante brasileiro",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function FoodCards({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual food-cards" data-testid="guide-visual-food">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {FOODS.map((f, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 10px", borderTop: `3px solid ${f.color}`, textAlign: "center" }}
          >
            <GuideIcon name={f.icon} size={28} color={f.color} style={{ display: "block", marginBottom: 4 }} />
            <div style={{ fontSize: 13, fontWeight: 800, color: "var(--ink)", marginBottom: 4, lineHeight: 1.3 }}>
              {lang === "pt" ? f.namePt : f.nameEn}
            </div>
            <p style={{ fontSize: 11, color: "var(--ink)", margin: "0 0 6px", lineHeight: 1.4 }}>
              {lang === "pt" ? f.whatPt : f.whatEn}
            </p>
            <div style={{ fontSize: 10, color: "var(--muted)", fontStyle: "italic" }}>
              {lang === "pt" ? f.tipPt : f.tipEn}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
