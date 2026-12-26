import { GuideIcon } from "./GuideIcon";

/**
 * Brazilian food cards for the "food" article.
 *
 * Eight food ideas, including classic São Paulo dishes and destinations.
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
  source?: string;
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
    nameEn: "Mortadella sandwich",
    namePt: "Sanduíche de mortadela",
    icon: "lunch_dining",
    color: "#c47f43",
    whatEn: "A classic São Paulo sandwich piled high with sliced mortadella, a seasoned cold cut.",
    whatPt: "Clássico paulistano recheado com generosas fatias de mortadela, um embutido temperado.",
    tipEn: "Mercadão (Municipal Market), Rua da Cantareira 306, Sé",
    tipPt: "Mercadão (Mercado Municipal), Rua da Cantareira 306, Sé",
    source: "https://todospelocentro.prefeitura.sp.gov.br/eventos/roteiro-mercado-municipal",
  },
  {
    nameEn: "Salt cod pastel",
    namePt: "Pastel de bacalhau",
    icon: "bakery_dining",
    color: "#d39b31",
    whatEn: "A crisp, deep-fried pastry filled with seasoned salt cod (bacalhau).",
    whatPt: "Massa fina e crocante frita, recheada com bacalhau temperado.",
    tipEn: "Another traditional choice at the Mercadão",
    tipPt: "Outra escolha tradicional do Mercadão",
    source: "https://todospelocentro.prefeitura.sp.gov.br/eventos/roteiro-mercado-municipal",
  },
  {
    nameEn: "Feijoada",
    namePt: "Feijoada",
    icon: "restaurant",
    color: "#2db6a6",
    whatEn: "Black bean stew with pork, typically served with rice, collard greens, farofa (toasted cassava flour) and orange.",
    whatPt: "Ensopado de feijão-preto com carne suína, geralmente servido com arroz, couve, farofa e laranja.",
    tipEn: "Check the restaurant's menu; serving days can vary",
    tipPt: "Confira o cardápio do restaurante; os dias de serviço variam",
  },
  {
    nameEn: "Pork shoulder sandwich",
    namePt: "Lanche de pernil",
    icon: "lunch_dining",
    color: "#d87946",
    whatEn: "Slow-roasted pork shoulder in bread. Estadão Bar e Lanches has served this São Paulo classic since 1968.",
    whatPt: "Pernil suíno assado no pão. O Estadão Bar e Lanches serve esse clássico paulistano desde 1968.",
    tipEn: "Estadão: Viaduto Nove de Julho 193, Centro",
    tipPt: "Estadão: Viaduto Nove de Julho 193, Centro",
    source: "https://www.estadaolanches.com.br/historia.html",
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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
        {FOODS.map((f, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 10px", borderTop: `3px solid ${f.color}`, textAlign: "center", minWidth: 0, overflowWrap: "anywhere" }}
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
            {f.source && (
              <a href={f.source} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 44, color: "var(--ink)", fontSize: 11, textDecoration: "underline", lineHeight: 1.3 }}>
                {lang === "pt" ? "Fonte oficial" : "Official source"} ↗
              </a>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
