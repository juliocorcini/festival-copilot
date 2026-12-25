import { GuideIcon } from "./GuideIcon";

/**
 * Bar tab / comanda guide for the "tabs" article.
 *
 * Step-by-step explanation of how comandas work in Brazil.
 * Data from approved tabs article (PDF p61).
 */

interface Step {
  num: number;
  icon: string;
  titleEn: string;
  titlePt: string;
  descEn: string;
  descPt: string;
}

const STEPS: Step[] = [
  {
    num: 1,
    icon: "badge",
    titleEn: "Get a comanda",
    titlePt: "Pegue a comanda",
    descEn: "A card or app (like Zig) that tracks your orders. Don't lose it.",
    descPt: "Cartão ou app (como Zig) que registra seus pedidos. Não perca.",
  },
  {
    num: 2,
    icon: "local_bar",
    titleEn: "Order with the comanda",
    titlePt: "Peça com a comanda",
    descEn: "Show or scan it at each bar. Orders are added to your tab.",
    descPt: "Mostre ou escaneie em cada bar. Os pedidos são somados.",
  },
  {
    num: 3,
    icon: "receipt_long",
    titleEn: "Settle the bill",
    titlePt: "Acerte a conta",
    descEn: "Pay the total at the end. Ask if admission credit (consumação) is included.",
    descPt: "Pague o total no final. Pergunte se a consumação mínima está inclusa.",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function BarTabGuide({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual bar-tab-guide" data-testid="guide-visual-tabs">
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {STEPS.map((s) => (
          <div key={s.num} className="glass" style={{ borderRadius: 12, padding: "12px 14px", display: "flex", gap: 12 }}>
            <div style={{
              width: 32, height: 32, borderRadius: "50%", background: "var(--accent)",
              color: "#fff", display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 15, fontWeight: 800, flexShrink: 0,
            }}>
              {s.num}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                <GuideIcon name={s.icon} size={18} color="var(--accent)" />
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? s.titlePt : s.titleEn}
                </div>
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
                {lang === "pt" ? s.descPt : s.descEn}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <TermCard
          termEn="Consumação"
          termPt="Consumação"
          descEn="Minimum spend included in admission"
          descPt="Gasto mínimo incluso na entrada"
          lang={lang}
        />
        <TermCard
          termEn="Lista"
          termPt="Lista"
          descEn="Guest list — may close early"
          descPt="Lista de convidados — pode fechar cedo"
          lang={lang}
        />
      </div>
    </div>
  );
}

function TermCard({ termEn, termPt, descEn, descPt, lang }: { termEn: string; termPt: string; descEn: string; descPt: string; lang: "en" | "pt" }): JSX.Element {
  return (
    <div className="glass" style={{ flex: 1, borderRadius: 10, padding: "10px 12px", textAlign: "center" }}>
      <div style={{ fontSize: 13, fontWeight: 800, color: "var(--accent)", marginBottom: 2 }}>
        {lang === "pt" ? termPt : termEn}
      </div>
      <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.4 }}>
        {lang === "pt" ? descPt : descEn}
      </div>
    </div>
  );
}
