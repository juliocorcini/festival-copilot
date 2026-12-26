import { TransitSource, type TransitLang } from "./TransitRoute";

const PDF = "https://www.metro.sp.gov.br/wp-content/uploads/2026/07/mapa-da-rede.pdf";
const APP_LINKS = [
  { name: { pt: "Metrô de São Paulo", en: "São Paulo Metro" }, android: "https://play.google.com/store/apps/details?id=br.com.metrosp.appmetro", ios: "https://apps.apple.com/us/app/s%C3%A3o-paulo-metro-official/id712303110" },
  { name: { pt: "CPTM Oficial", en: "CPTM Official" }, android: "https://play.google.com/store/apps/details?id=br.gov.sp.cptm.mobile", ios: "https://apps.apple.com/us/app/cptm-oficial/id791347559" },
];
function AppLink({ href, label }: { href: string; label: string }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 44, minWidth: 0, fontSize: 12, padding: "8px 4px", textAlign: "center", textDecoration: "none", border: "1px solid var(--border)", borderRadius: 8, whiteSpace: "normal" }}>{label} <span aria-hidden="true">↗</span></a>;
}
export function OfficialMetroTools({ lang }: { lang: TransitLang }) {
  const pt = lang === "pt";
  return <section data-testid="metro-official-tools" style={{ display: "grid", gap: 10, marginBottom: 18, minWidth: 0 }}>
    <div className="glass" style={{ padding: 12, borderRadius: 12, borderLeft: "4px solid var(--accent)" }}>
      <h3 style={{ fontSize: 16, margin: "0 0 6px" }}><span className="ms" aria-hidden="true" style={{ verticalAlign: "middle", marginRight: 4 }}>map</span>{pt ? "Mapa oficial completo da rede" : "Full official network map"}</h3>
      <p style={{ fontSize: 13, lineHeight: 1.45, color: "var(--ink)", margin: "0 0 10px" }}>{pt ? "Mapa de metrô e trens (PDF oficial, julho de 2026). O site oficial não permite abrir o mapa incorporado aqui; abra no visualizador de PDF do celular para ampliar, deslocar e salvar." : "Metro and rail network map (official PDF, July 2026). The official site prevents embedded viewing; open in your phone's PDF viewer to zoom, pan and save."}</p>
      <a data-testid="metro-map-pdf" href={PDF} target="_blank" rel="noopener noreferrer" className="btn btn-primary" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 6, width: "100%", boxSizing: "border-box", minHeight: 44, textDecoration: "none", whiteSpace: "normal", textAlign: "center" }}>
        <span aria-hidden="true" className="ms">open_in_new</span>{pt ? "Abrir mapa PDF · zoom e download" : "Open map PDF · zoom and download"}
      </a>
      <p style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.4, margin: "8px 0 0" }}>{pt ? "Para guardar offline, use a opção baixar ou compartilhar do visualizador. Alguns navegadores baixam o PDF diretamente." : "To keep a copy offline, use your viewer's download or share option. Some browsers download the PDF directly."}</p>
      <TransitSource lang={lang} label={{ pt: "Verifique a versão mais recente", en: "Check for the latest version" }} />
    </div>
    <h3 style={{ fontSize: 15, margin: "3px 0 0" }}>{pt ? "Apps oficiais" : "Official apps"}</h3>
    {APP_LINKS.map(app => <div className="glass" key={app.android} style={{ padding: 10, borderRadius: 10, minWidth: 0 }}>
      <h4 style={{ fontSize: 14, margin: "0 0 7px" }}>{app.name[lang]}</h4>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 6 }}>
        <AppLink href={app.android} label="Google Play" />
        <AppLink href={app.ios} label="App Store" />
      </div>
    </div>)}
    <div className="glass" style={{ padding: 10, borderRadius: 10 }}>
      <p style={{ fontSize: 12, lineHeight: 1.45, margin: 0, color: "var(--ink)" }}>{pt ? "O Expresso Aeroporto é operado pela Trivia. Confira cada operadora antes da viagem; não dependa apenas do app CPTM." : "Airport Express is run by Trivia. Check each operator before travelling; don't rely on the CPTM app alone."}</p>
      <TransitSource lang={lang} href="https://www.triviatrens.com.br/linhas" label={{ pt: "Trivia — linhas e Expresso Aeroporto", en: "Trivia — rail lines and Airport Express" }} />
      <TransitSource lang={lang} href="https://www.metro.sp.gov.br/sua-viagem/direto-metro/" label={{ pt: "Situação atual do Metrô", en: "Current Metro service status" }} />
    </div>
  </section>;
}
