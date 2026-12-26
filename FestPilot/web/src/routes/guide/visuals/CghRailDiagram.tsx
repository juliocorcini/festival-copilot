/** Congonhas rail routes; the Line 17 trial schedule applies only to that line. */
import { LINES, RailLegs, TransitNotice, TransitSource, type RailLeg, type TransitLang } from "./TransitRoute";

const cghTo = (exit: string): RailLeg => ({ ...LINES.l17, board: "Aeroporto de Congonhas", direction: "Morumbi", exit, transfer: true });
const fromMorumbi = (exit: string, transfer = false): RailLeg => ({ ...LINES.l9, board: "Morumbi", direction: "Osasco", exit, transfer });
const fromCampoBelo = (exit: string, transfer = false): RailLeg => ({ ...LINES.l5, board: "Campo Belo", direction: "Chácara Klabin", exit, transfer });
const branches = [
  { pt: "Berrini", en: "Berrini", legs: [cghTo("Morumbi"), fromMorumbi("Berrini")] },
  { pt: "Pinheiros / Faria Lima", en: "Pinheiros / Faria Lima", legs: [cghTo("Morumbi"), fromMorumbi("Pinheiros")],
    optional: [{ ...LINES.l4, board: "Pinheiros", direction: "Luz", exit: "Faria Lima" }] },
  { pt: "Moema", en: "Moema", legs: [cghTo("Campo Belo"), fromCampoBelo("Moema")] },
  { pt: "Centro / Sé / Luz", en: "City centre / Sé / Luz", legs: [cghTo("Campo Belo"), fromCampoBelo("Santa Cruz", true), { ...LINES.l1, board: "Santa Cruz", direction: "Tucuruvi", exit: "Sé / Luz" }] },
  { pt: "Paulista / MASP", en: "Paulista Avenue / MASP", legs: [cghTo("Campo Belo"), fromCampoBelo("Chácara Klabin", true), { ...LINES.l2, board: "Chácara Klabin", direction: "Vila Madalena", exit: "Trianon-Masp / Consolação" }] },
];

export function CghRailDiagram({ lang }: { lang: TransitLang }): JSX.Element {
  const pt = lang === "pt";
  return <div className="guide-visual cgh-rail-diagram" data-testid="guide-visual-cgh-rail">
    <h3 style={{ fontSize: 16, margin: "0 0 5px" }}>{pt ? "Aeroporto de Congonhas (CGH)" : "Congonhas Airport (CGH)"}</h3>
    <TransitNotice lang={lang} pt="No terminal, siga o túnel de ligação até a Estação Aeroporto de Congonhas. Embarque na Linha 17 Ouro sentido Morumbi." en="From the terminal, follow the connecting tunnel to Aeroporto de Congonhas station. Board Line 17 Gold towards Morumbi." />
    <div style={{ display: "grid", gap: 14 }}>
      {branches.map(branch => <section key={branch.pt} style={{ minWidth: 0 }}>
        <h4 style={{ fontSize: 14, color: "var(--ink)", margin: "0 0 6px" }}>{branch[lang]}</h4>
        <RailLegs legs={branch.legs} lang={lang} />
        {branch.optional && <>
          <div style={{ fontSize: 12, fontWeight: 700, margin: "8px 0 5px", color: "var(--ink)" }}>{pt ? "Opcional: para Faria Lima, troque para a Linha 4 em Pinheiros." : "Optional: for Faria Lima, change to Line 4 at Pinheiros."}</div>
          <RailLegs legs={branch.optional} lang={lang} />
        </>}
      </section>)}
    </div>
    <section style={{ marginTop: 14 }}>
      <h4 style={{ margin: "0 0 5px", fontSize: 14 }}>{pt ? "Horário experimental da Linha 17 Ouro" : "Line 17 Gold trial operating hours"}</h4>
      <TransitNotice lang={lang} pt="Em 26/12/2026, somente a Linha 17 Ouro opera em horário experimental: 06h–22h, segunda a sábado. Não é garantia para 2027; confira domingos, feriados e o serviço no dia. Tenha alternativa de transporte." en="As of 26 Dec 2026, Line 17 Gold only has trial operating hours: 06:00–22:00, Monday–Saturday. This is not guaranteed for 2027; check Sundays, holidays and service on your travel day. Keep an alternative transport option." />
      <TransitSource lang={lang} href="https://www.metro.sp.gov.br/sua-viagem/linhas-estacoes/linha-17-ouro/" label={{ pt: "Confira o serviço da Linha 17 Ouro", en: "Check Line 17 Gold service" }} />
    </section>
    <TransitSource lang={lang}/>
    <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4, textAlign: "center" }}>{pt ? "Rotas esquemáticas, sem escala. Confirme as estações, sentidos e horários antes da viagem." : "Schematic routes, not to scale. Confirm stations, directions and schedules before travelling."}</p>
  </div>;
}
