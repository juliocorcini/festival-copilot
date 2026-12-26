import type { BilingualText } from "../../../domain/guideTemplates";

export type TransitLang = "en" | "pt";
export interface RailLeg {
  board: string;
  line: BilingualText;
  color: string;
  direction: string;
  exit: string;
  transfer?: boolean;
  note?: BilingualText;
}

export const LINES = {
  express: { line: { pt: "Expresso Aeroporto (Trivia)", en: "Airport Express (Trivia)" }, color: "#006633" },
  l1: { line: { pt: "Linha 1 Azul", en: "Line 1 Blue" }, color: "#0455a1" },
  l2: { line: { pt: "Linha 2 Verde", en: "Line 2 Green" }, color: "#008060" },
  l4: { line: { pt: "Linha 4 Amarela", en: "Line 4 Yellow" }, color: "#e0b600" },
  l5: { line: { pt: "Linha 5 Lilás", en: "Line 5 Lilac" }, color: "#9b59b6" },
  l9: { line: { pt: "Linha 9 Esmeralda", en: "Line 9 Emerald" }, color: "#008e80" },
  l17: { line: { pt: "Linha 17 Ouro", en: "Line 17 Gold" }, color: "#b68a35" },
} satisfies Record<string, Pick<RailLeg, "line" | "color">>;

export function RouteLabel({ lang, pt, en }: { lang: TransitLang; pt: string; en: string }) {
  return <span>{lang === "pt" ? pt : en}</span>;
}

export function RailLegs({ legs, lang }: { legs: RailLeg[]; lang: TransitLang }) {
  return <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
    {legs.map((leg, i) => <li key={i} className="glass" style={{ borderRadius: 10, padding: "10px 11px", borderLeft: `4px solid ${leg.color}`, minWidth: 0, overflowWrap: "anywhere" }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink)" }}>{leg.line[lang]}</div>
      <div style={{ fontSize: 13, lineHeight: 1.45, marginTop: 4, color: "var(--ink)" }}>
        <strong>{lang === "pt" ? "Embarque:" : "Board at:"}</strong> {leg.board}<br />
        <strong>{lang === "pt" ? "Sentido:" : "Direction:"}</strong> {leg.direction}<br />
        <strong>{lang === "pt" ? "Desembarque:" : "Get off at:"}</strong> {leg.exit}
      </div>
      {leg.transfer && <div style={{ marginTop: 5, fontSize: 12, fontWeight: 700, color: "var(--accent)" }}>
        <span aria-hidden="true">↳ </span>{lang === "pt" ? "Troque de linha aqui" : "Change lines here"}
      </div>}
      {!leg.transfer && <div style={{ marginTop: 5, fontSize: 12, fontWeight: 700, color: "var(--ink)" }}>
        <span aria-hidden="true">✓ </span>{lang === "pt" ? "Destino" : "Destination"}
      </div>}
      {leg.note && <p style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.45, margin: "6px 0 0" }}>{leg.note[lang]}</p>}
    </li>)}
  </ol>;
}

export function TransitNotice({ lang, pt, en }: { lang: TransitLang; pt: string; en: string }) {
  return <p className="glass" style={{ padding: "10px 12px", borderRadius: 10, color: "var(--ink)", fontSize: 12, lineHeight: 1.5, margin: "10px 0" }}>{lang === "pt" ? pt : en}</p>;
}

export function TransitSource({ lang, href = "https://www.metro.sp.gov.br/sua-viagem/mapa-da-rede/", label }: { lang: TransitLang; href?: string; label?: BilingualText }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" style={{ width: "100%", minHeight: 44, display: "flex", justifyContent: "center", alignItems: "center", gap: 5, marginTop: 10, textDecoration: "none", whiteSpace: "normal", textAlign: "center", fontSize: 12, padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 10, boxSizing: "border-box", color: "var(--ink)" }}>
    <span aria-hidden="true" className="ms">map</span>{label?.[lang] ?? (lang === "pt" ? "Mapa oficial da rede de metrô e trens" : "Official metro and rail network map")} <span aria-hidden="true">↗</span>
  </a>;
}
