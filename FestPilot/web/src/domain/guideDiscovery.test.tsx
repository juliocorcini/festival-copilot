import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import type { GuideArticle, GuideCatalog } from "./guide";
import { buildSearchIndex, searchGuide } from "./guideSearch";
import { relatedArticleLinks } from "./guideDiscovery";
import { chapterForSlug, JOURNEY_CHAPTERS, SAFETY_SLUGS, essentialPreview } from "./journeyChapters";
import { phaseForCategory } from "./guidePhases";
import { EMPTY_COMPANION, progressOf, saveArticleSlug, saveCompanionStore, loadCompanionStore } from "../data/companionStore";
import { ChecklistTemplate } from "../routes/guide/visuals/ChecklistTemplate";

const BR = "tomorrowland-brasil-2027";
function a(slug: string, overrides: Partial<GuideArticle> = {}): GuideArticle {
  return { slug, categoryId: "around-s-o-paulo", title: {en:slug,pt:slug}, summary:{en:"",pt:""}, keywords:"",
    related:null,next:null,actionId:"check",sourcePage:0,aliases:[],blocks:[],callout:null,pageContent:null,sourceIds:[],...overrides };
}
const street = a("sp-historic-centre-safety",{
  title:{en:"Is it safe to walk in the streets of São Paulo's historic centre?",pt:"É seguro caminhar nas ruas do centro histórico de São Paulo?"},
  summary:{en:"Distinguish the streets from rail stations.",pt:"Diferencie as ruas das estações."},
  aliases:["historic centre safety","segurança no centro histórico"],
  related:"luz-safety",
});
const metro = a("metro-how-to",{
  title:{en:"Metro or ride apps when the metro is closed?",pt:"Metrô ou Uber e 99 quando o metrô fecha?"},
  keywords:"metro fechado uber 99",
  related:"metro-app",
});
const station = a("luz-safety",{title:{en:"Do I leave Luz station to transfer?",pt:"Preciso sair da Estação da Luz para trocar de linha?"},next:"other",related:"metro-app"});
const body = a("packing",{title:{en:"Packing",pt:"Mala"},summary:{en:"Prepare for travel.",pt:"Prepare a viagem."},
  blocks:[{heading:{en:"Spare power bank",pt:"Bateria portátil reserva"},text:{en:"Keep lithium batteries in carry-on luggage.",pt:"Mantenha baterias de lítio na bagagem de mão."}}],
  pageContent:{en:["Try a water-resistant pouch","Save your original charging cable"],pt:["Use uma bolsa resistente à água","Guarde o cabo original do carregador"]}});
const generic = a("generic",{aliases:["metro","segurança"],summary:{en:"Other topics",pt:"Outros assuntos"}});
function catalog(articles:GuideArticle[],edition=BR):GuideCatalog { return {edition,revision:1,categories:[],sources:{},articles}; }
beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("FAQ discovery layer", () => {
  it("full question wins and the generic alias-only partial is excluded", () => {
    const index = buildSearchIndex([generic,metro,street,station]);
    expect(searchGuide(index,"metrô fechado Uber 99")[0]?.slug).toBe("metro-how-to");
    expect(searchGuide(index,"metrô fechado Uber 99").some(r=>r.slug==="generic")).toBe(false);
  });
  it("accents and punctuation are normalized, PT and EN discover the same canonical street FAQ", () => {
    const index = buildSearchIndex([street,station,generic]);
    const pt = searchGuide(index,"É seguro caminhar nas ruas do centro histórico de São Paulo?");
    const noAccent = searchGuide(index,"e seguro caminhar nas ruas do centro historico de sao paulo");
    const en = searchGuide(index,"Is it safe to walk in the streets of São Paulo's historic centre?");
    expect(pt[0]?.slug).toBe("sp-historic-centre-safety");
    expect(noAccent[0]?.slug).toBe(pt[0]?.slug);
    expect(en[0]?.slug).toBe(pt[0]?.slug);
    expect(searchGuide(index,"Preciso sair da Estação da Luz para trocar de linha?")[0]?.slug).toBe("luz-safety");
  });
  it("indexes approved fragment text and page transcripts and returns a bounded bilingual snippet", () => {
    const index=buildSearchIndex([body]);
    const found=searchGuide(index,"lithium batteries")[0];
    expect(found.slug).toBe("packing");
    expect(found.snippet?.en).toContain("lithium");
    expect(found.snippet?.pt).toContain("lítio");
    expect(searchGuide(index,"original charging cable")[0].snippet?.en).toContain("charging cable");
    expect(searchGuide(index,"cabo original do carregador")[0].snippet?.pt).toContain("carregador");
    expect(found.snippet?.en.length).toBeLessThanOrEqual(180);
    expect(searchGuide(index,"Packing")[0]?.snippet).toBeUndefined();
  });
  it("reverse child links only come from the same edition approved catalog and dedupe next/self", () => {
    const childDraft = {...a("draft-child",{related:"luz-safety"}),status:"draft"};
    const another = a("other",{related:"luz-safety"});
    const direct = a("metro-app");
    const c=catalog([station,street,childDraft,another,direct]);
    expect(relatedArticleLinks(c,BR,"luz-safety").map(x=>x.slug)).toEqual(["metro-app","sp-historic-centre-safety"]);
    expect(relatedArticleLinks(c,BR,"sp-historic-centre-safety").map(x=>x.slug)).toEqual(["luz-safety"]);
    expect(relatedArticleLinks(c,BR,"luz-safety",false).map(x=>x.slug)).toEqual(["metro-app"]);
    expect(relatedArticleLinks(c,"tomorrowland-belgium-2026","luz-safety")).toEqual([]);
    expect(relatedArticleLinks(catalog([station]),BR,"luz-safety")).toEqual([]);
  });
  it("Help exposes the emergency numbers even when its canonical parent is medical, but not drafts or another edition", () => {
    const help = a("help", { related: "rest", next: "festival-medical-help" });
    const emergency = a("brazil-emergency-numbers", { related: "festival-medical-help" });
    const lost = a("lost-belongings", { related: "help" });
    const rest = a("rest");
    const medical = a("festival-medical-help", { related: "help" });
    const list = [help, lost, rest, emergency, medical];
    expect(relatedArticleLinks(catalog(list), BR, "help").map(r => r.slug)).toEqual(["rest","brazil-emergency-numbers","lost-belongings"]);
    expect(relatedArticleLinks(catalog(list), BR, "help", false).map(r => r.slug)).toEqual(["rest"]);
    expect(relatedArticleLinks(catalog(list.filter(x=>x!==emergency)), BR, "help").some(r=>r.slug===emergency.slug)).toBe(false);
    const draft = {...emergency,status:"draft"};
    expect(relatedArticleLinks(catalog([help,draft]),BR,"help")).toEqual([]);
    expect(relatedArticleLinks(catalog(list,"another-edition"),BR,"help")).toEqual([]);
  });
  it("Essential keeps critical emergency and medical questions visible after the initial five, including collapsed chapters", () => {
    const items = ["allowed","tabs","pearls","meals","meetup","rest","help","lost-belongings","festival-medical-help","brazil-emergency-numbers"].map(slug=>a(slug));
    expect(essentialPreview(items,5).map(x=>x.slug)).toEqual(["allowed","tabs","pearls","meals","meetup","help","festival-medical-help","brazil-emergency-numbers"]);
    expect(essentialPreview(items,5,true).map(x=>x.slug)).toEqual(["allowed","help","festival-medical-help","brazil-emergency-numbers"]);
    expect(items).toHaveLength(10); // Complete still offers every published question.
  });
  it("discards common-word and substring noise when complete cross-language intents exist", () => {
    const voltage = a("brazil-voltage", { title:{en:"Will my charger work at 127 V or 220 V?",pt:"Qual a voltagem no Brasil?"}, keywords:"voltage voltagem tensao", summary:{en:"Check your voltage.",pt:"Confira a tensão."} });
    const shuttle = a("dreamville-shuttle", { title:{en:"Return shuttle",pt:"Shuttle de volta"}, summary:{en:"The return is after your stay.",pt:"A volta ocorre após a estadia."} });
    const pix = a("pix-traveler", {title:{en:"Can visitors use Pix?",pt:"Pix para visitantes"},keywords:"cpf pix",blocks:[{text:{en:"A Pix key can work without a CPF.",pt:"Uma chave Pix pode funcionar sem CPF."}}]});
    const meetup = a("meetup", {title:{en:"How do we meet without signal?",pt:"Como achar amigos sem sinal?"},keywords:"perdi lost meetup"});
    const esim = a("esim", {title:{en:"eSIM without CPF",pt:"eSIM sem CPF"},keywords:"cpf esim"});
    const lost = a("lost-belongings",{title:{en:"Lost phone or passport?",pt:"Perdi celular ou passaporte?"},keywords:"lost passport perdido passaporte"});
    const passes = a("passes",{title:{en:"Which pass should I buy?",pt:"Qual ingresso?"},keywords:"pass passes"});
    const idx = buildSearchIndex([voltage,shuttle,pix,meetup,esim,lost,passes]);
    for(const q of ["voltage","voltagem"])expect(searchGuide(idx,q).map(r=>r.slug)).toEqual(["brazil-voltage"]);
    expect(searchGuide(idx,"Pix sem CPF").map(r=>r.slug)).toEqual(["pix-traveler"]);
    for(const q of ["lost passport","passaporte perdido"])expect(searchGuide(idx,q).map(r=>r.slug)).toEqual(["lost-belongings"]);
    expect(searchGuide(idx,"volt").map(r=>r.slug)).toContain("brazil-voltage");
  });
  it("maps every approved candidate slug to a single explicit journey chapter, without injecting content", () => {
    const expected: Record<string,string> = {
      "sp-historic-centre-safety":"saopaulo","metro-how-to":"travel","brazil-voltage":"prep","pix-traveler":"prep",
      "festival-shuttle-stops":"travel","dreamville-shuttle":"travel","festival-ride-back":"travel","camp-first-hour":"stay",
      "festival-bottles-water":"festival","festival-water-refill":"festival","pearls-topup":"festival","pearls-balance-problem":"festival",
      "lost-belongings":"festival","festival-medical-help":"festival","brazil-emergency-numbers":"festival","festival-consent-respect":"festival",
      "sp-beach-water-safety":"explore","ilhabela-ferry":"explore",
    };
    for (const [slug, chapter] of Object.entries(expected)) {
      expect(chapterForSlug(slug)?.id).toBe(chapter);
      expect(JOURNEY_CHAPTERS.filter(c=>c.slugs.includes(slug))).toHaveLength(1);
    }
    expect(phaseForCategory(street.categoryId)?.id).toBe("viagem");
    expect(SAFETY_SLUGS.has(street.slug)).toBe(true);
    // An unpublished/omitted candidate is not fabricated by search/nav.
    expect(searchGuide(buildSearchIndex([station]),"ilhabela ferry")).toEqual([]);
  });
  it("preserves existing bookmark and actual checklist state after catalog expansion, save child separately", () => {
    const key = `guide:${BR}`;
    const saved=saveArticleSlug(EMPTY_COMPANION,key,station.slug);
    expect(saveCompanionStore(saved)).toBe(true);
    const data={storageKey:"faq-test-packing",categories:[{heading:{en:"Packing",pt:"Mala"},icon:"checklist",items:[{en:"Passport",pt:"Passaporte"}]}]};
    const first=render(<ChecklistTemplate data={data} lang="pt" articleSlug="packing"/>);
    fireEvent.click(screen.getByRole("checkbox",{name:"Passaporte"}));
    expect(screen.getByRole("checkbox",{name:"Passaporte"}).getAttribute("aria-checked")).toBe("true");
    first.unmount();
    buildSearchIndex([station,street,body]);
    const expanded=saveArticleSlug(loadCompanionStore(),key,street.slug);
    expect(saveCompanionStore(expanded)).toBe(true);
    expect(progressOf(loadCompanionStore(),key).savedArticleSlugs).toEqual([station.slug,street.slug]);
    expect(progressOf(loadCompanionStore(),"guide:another-edition").savedArticleSlugs).toEqual([]);
    render(<ChecklistTemplate data={data} lang="en" articleSlug="packing"/>);
    expect(screen.getByRole("checkbox",{name:"Passport"}).getAttribute("aria-checked")).toBe("true");
  });
});
