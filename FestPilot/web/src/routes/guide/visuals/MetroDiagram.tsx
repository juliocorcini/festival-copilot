/** São Paulo rail directions. Station names match local signs; line changes are explicit. */
import { LINES, RailLegs, TransitNotice, TransitSource, type RailLeg, type TransitLang } from "./TransitRoute";

export type RouteType = "gru-paulista" | "luz-transfer" | "none";

const GRU_TO_LUZ: RailLeg = {
  ...LINES.express, board: "Aeroporto–Guarulhos", direction: "Palmeiras–Barra Funda", exit: "Luz", transfer: true,
};
const LUZ_TO_PAULISTA: RailLeg = {
  ...LINES.l4, board: "Luz", direction: "Vila Sônia", exit: "Paulista–Pernambucanas",
  note: { pt: "República é apenas uma estação intermediária. Permaneça no mesmo trem.", en: "República is only an intermediate stop. Stay on the same train." },
};
const TO_MASP: RailLeg = { ...LINES.l2, board: "Consolação", direction: "Vila Prudente", exit: "Trianon-Masp" };

export function MetroDiagram({ route, lang }: { route: RouteType; lang: TransitLang }): JSX.Element {
  const pt = lang === "pt";
  return <div className="guide-visual metro-diagram" data-testid="guide-visual-metro">
    {route === "gru-paulista" ? <>
      <h3 style={{ fontSize: 16, margin: "0 0 6px" }}>{pt ? "GRU → Avenida Paulista" : "GRU → Paulista Avenue"}</h3>
      <TransitNotice lang={lang} pt="No aeroporto, siga o traslado gratuito até a estação Aeroporto–Guarulhos, próxima ao Terminal 1. A estação não fica dentro dos terminais." en="At the airport, take the free shuttle to Aeroporto–Guarulhos railway station, near Terminal 1. The station is not inside the terminals." />
      <RailLegs legs={[GRU_TO_LUZ, LUZ_TO_PAULISTA]} lang={lang} />
      <section style={{ marginTop: 13 }}>
        <h4 style={{ fontSize: 14, margin: "0 0 5px" }}>{pt ? "Opcional: MASP / Trianon" : "Optional: MASP / Trianon"}</h4>
        <TransitNotice lang={lang} pt="Use a conexão interna Paulista–Pernambucanas → Consolação para a Linha 2 Verde (não saia da estação)." en="Use the internal Paulista–Pernambucanas → Consolação connection to Line 2 Green (do not leave the station)." />
        <RailLegs legs={[TO_MASP]} lang={lang} />
      </section>
    </> : route === "luz-transfer" ? <>
      <h3 style={{ fontSize: 17, margin: "0 0 5px" }}>{pt ? "Estação da Luz" : "Luz Station"}</h3>
      <p style={{ fontSize: 13, lineHeight: 1.5, color: "var(--ink)", margin: "0 0 10px" }}>{pt ? "É um ponto de conexão entre o Expresso Aeroporto e a rede de metrô, com várias linhas e saídas. Siga a placa da linha e o sentido do seu destino." : "A connection hub between the Airport Express and the metro network, with several lines and exits. Follow the signs for your line and destination direction."}</p>
      <TransitNotice lang={lang} pt="Chegando do GRU? Desembarque em Luz (Expresso Aeroporto). Para Paulista, faça a transferência abaixo." en="Arriving from GRU? Get off at Luz (Airport Express). For Paulista Avenue, make the transfer below." />
      <RailLegs legs={[LUZ_TO_PAULISTA]} lang={lang} />
      <h4 style={{ fontSize: 14, margin: "14px 0 6px" }}>{pt ? "Outras conexões" : "Other connections"}</h4>
      <RailLegs legs={[{ ...LINES.l1, board: "Luz", direction: "Jabaquara", exit: "Sé" }]} lang={lang} />
      <TransitNotice lang={lang} pt="Para outros destinos, confira a placa da estação e o mapa oficial. Se for sair para a rua, confira a saída do seu destino." en="For other destinations, check the station signs and official map. If leaving the network, check which exit serves your destination." />
    </> : <TransitNotice lang={lang} pt="Consulte o mapa oficial para planejar o trajeto." en="Check the official map to plan your route." />}
    <TransitSource lang={lang} />
    <TransitSource lang={lang} href="https://www.triviatrens.com.br/linhas" label={{ pt: "Confira o Expresso Aeroporto (Trivia)", en: "Check Airport Express service (Trivia)" }} />
    <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4, textAlign: "center" }}>{pt ? "Rota esquemática, sem escala. Horários e serviço podem mudar; confirme antes de viajar." : "Schematic route, not to scale. Service and schedules may change; confirm before travelling."}</p>
  </div>;
}
