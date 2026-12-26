import { GuideIcon } from "./GuideIcon";

/**
 * São Paulo neighborhood cards for the "sao-paulo" article.
 *
 * Compare São Paulo areas; exact hotel and return-trip locations matter more than area labels.
 * Data from approved sao-paulo article + candidate JSON (s046, s053).
 * Visual reference: PDF page 34.
 */

interface Neighborhood {
  nameEn: string;
  namePt: string;
  icon: string;
  color: string;
  forEn: string;
  forPt: string;
  tipEn: string;
  tipPt: string;
}

const NEIGHBORHOODS: Neighborhood[] = [
  {
    nameEn: "Avenida Paulista / Jardins",
    namePt: "Avenida Paulista / Jardins",
    icon: "museum", color: "var(--accent)",
    forEn: "Avenue and surrounding districts: museums, cafés and city sightseeing.",
    forPt: "Avenida e bairros do entorno: museus, cafés e passeios urbanos.",
    tipEn: "MASP and Parque Trianon; compare access to Trianon-Masp or Consolação (Line 2 Green) and Paulista-Pernambucanas (Line 4 Yellow). Liberdade is a separate district.",
    tipPt: "MASP e Parque Trianon; compare o acesso a Trianon-Masp ou Consolação (Linha 2 Verde) e Paulista-Pernambucanas (Linha 4 Amarela). Liberdade é outro bairro.",
  },
  {
    nameEn: "Pinheiros / Vila Madalena", namePt: "Pinheiros / Vila Madalena",
    icon: "restaurant", color: "#2db6a6",
    forEn: "Restaurants, cafés, bars and street art in two distinct areas.",
    forPt: "Restaurantes, cafés, bares e arte de rua em duas áreas distintas.",
    tipEn: "Compare Pinheiros, Faria Lima and Fradique Coutinho (Line 4 Yellow) or Vila Madalena (Line 2 Green). Check your actual walking route.",
    tipPt: "Compare Pinheiros, Faria Lima e Fradique Coutinho (Linha 4 Amarela) ou Vila Madalena (Linha 2 Verde). Confira o percurso real a pé.",
  },
  {
    nameEn: "Itaim Bibi / Faria Lima", namePt: "Itaim Bibi / Faria Lima",
    icon: "nightlife", color: "var(--muted)",
    forEn: "Restaurants, nightlife and business locations.",
    forPt: "Restaurantes, vida noturna e região de negócios.",
    tipEn: "Compare hotel prices and walking distance to a station; some addresses need a connecting bus or ride.",
    tipPt: "Compare preços de hospedagem e distância a pé até uma estação; alguns endereços exigem ônibus ou carro por aplicativo.",
  },
  {
    nameEn: "Vila Mariana", namePt: "Vila Mariana",
    icon: "museum", color: "#3498db",
    forEn: "Residential and commercial area; consider it for day-to-day city travel.",
    forPt: "Região residencial e comercial; considere para deslocamentos cotidianos pela cidade.",
    tipEn: "Check Vila Mariana (Line 1 Blue) or Ana Rosa (Lines 1 Blue and 2 Green) relative to your actual address.",
    tipPt: "Confira Vila Mariana (Linha 1 Azul) ou Ana Rosa (Linhas 1 Azul e 2 Verde) em relação ao endereço real.",
  },
  {
    nameEn: "Moema", namePt: "Moema",
    icon: "restaurant", color: "#9b59b6",
    forEn: "Restaurants, shops and accommodation; practical to compare for CGH airport.",
    forPt: "Restaurantes, comércio e hospedagem; vale comparar para quem usa o aeroporto CGH.",
    tipEn: "Check Moema or Eucaliptos (Line 5 Lilac); compare the actual route to the airport or confirmed festival bus stop.",
    tipPt: "Confira Moema ou Eucaliptos (Linha 5 Lilás); compare o trajeto real até o aeroporto ou embarque confirmado do festival.",
  },
  {
    nameEn: "Perdizes", namePt: "Perdizes",
    icon: "apartment", color: "#e67e22",
    forEn: "Residential and commercial area in western São Paulo.",
    forPt: "Região residencial e comercial na zona oeste de São Paulo.",
    tipEn: "Check connections via Palmeiras-Barra Funda (Line 3 Red) or Santuário N. Sra. de Fátima–Sumaré (Line 2 Green). Check whether Line 6 Orange service at Perdizes is actually available on your travel day; do not rely on construction plans.",
    tipPt: "Confira conexões por Palmeiras-Barra Funda (Linha 3 Vermelha) ou Santuário N. Sra. de Fátima–Sumaré (Linha 2 Verde). Verifique se o serviço da Linha 6 Laranja em Perdizes está realmente disponível no dia; não conte com previsões de obras.",
  },
  {
    nameEn: "Alto de Pinheiros", namePt: "Alto de Pinheiros",
    icon: "apartment", color: "#2db6a6",
    forEn: "Residential area; useful if you prefer travelling around western São Paulo.",
    forPt: "Área residencial; opção para quem vai circular pela zona oeste.",
    tipEn: "Depending on the address, compare access to Vila Madalena (Line 2 Green) or Cidade Universitária (Line 9 Emerald). A bus or ride may be needed.",
    tipPt: "Conforme o endereço, compare o acesso a Vila Madalena (Linha 2 Verde) ou Cidade Universitária (Linha 9 Esmeralda). Pode ser preciso ônibus ou corrida.",
  },
  {
    nameEn: "Brooklin / Berrini", namePt: "Brooklin / Berrini",
    icon: "apartment", color: "#9b59b6",
    forEn: "Business and hotel area; compare locations against the confirmed festival pickup and return stop.",
    forPt: "Região de negócios e hotéis; compare locais com o embarque e desembarque do festival confirmados.",
    tipEn: "Check Brooklin (Line 5 Lilac), Berrini (Line 9 Emerald) or Brooklin Paulista (Line 17 Gold; separate operating hours). They are distinct stations.",
    tipPt: "Confira Brooklin (Linha 5 Lilás), Berrini (Linha 9 Esmeralda) ou Brooklin Paulista (Linha 17 Ouro; horários próprios). São estações diferentes.",
  },
  {
    nameEn: "Campo Belo", namePt: "Campo Belo",
    icon: "apartment", color: "#b68a35",
    forEn: "Residential area with shops and accommodation; compare access to CGH and the city.",
    forPt: "Área residencial com comércio e hospedagem; compare acesso a CGH e à cidade.",
    tipEn: "Campo Belo connects Line 5 Lilac and Line 17 Gold; check the latter’s operating hours and exact hotel distance.",
    tipPt: "Campo Belo conecta a Linha 5 Lilás e a Linha 17 Ouro; confira os horários desta última e a distância real do hotel.",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function NeighborhoodCards({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual neighborhood-cards" data-testid="guide-visual-sao-paulo">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {NEIGHBORHOODS.map((n, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${n.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <GuideIcon name={n.icon} size={20} color={n.color} style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? n.namePt : n.nameEn}
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                  {lang === "pt" ? n.forPt : n.forEn}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: 28 }}>
              <GuideIcon name="tips_and_updates" size={14} color={n.color} style={{ flexShrink: 0 }} />
              <span style={{ fontSize: 12, color: "var(--ink)", lineHeight: 1.5, minWidth: 0, overflowWrap: "anywhere" }}>
                {lang === "pt" ? n.tipPt : n.tipEn}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="glass" style={{ padding: "12px 14px", borderRadius: 10, marginTop: 10, borderLeft: "3px solid var(--accent)" }}>
        <strong style={{ fontSize: 14 }}>{lang === "pt" ? "Antes de reservar" : "Before you book"}</strong>
        <p style={{ fontSize: 12, margin: "5px 0 0", lineHeight: 1.5 }}>
          {lang === "pt"
            ? "Nenhum bairro é garantia de segurança ou transporte. Confira o endereço, percurso a pé, serviço nas datas da viagem, acesso à recepção e entrada tarde da noite. Priorize distância real ao metrô e ao ponto confirmado de VOLTA do festival."
            : "No neighbourhood guarantees safety or transport. Check the address, actual walking route, service on your dates, reception and late-night access. Prioritize real distance to rail and the confirmed festival RETURN stop."}
        </p>
        <a href="https://www.metro.sp.gov.br/sua-viagem/mapa-da-rede/" target="_blank" rel="noopener noreferrer" style={{ color: "var(--ink)", display: "inline-flex", alignItems: "center", minHeight: 44, fontSize: 12, textDecoration: "underline" }}>{lang === "pt" ? "Mapa oficial da rede" : "Official rail network map"} ↗</a>
      </div>
    </div>
  );
}
