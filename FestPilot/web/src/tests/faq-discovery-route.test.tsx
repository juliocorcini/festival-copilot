import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { GuideScreen } from "../routes/guide/GuideScreen";
import type { GuideArticle, GuideCatalog } from "../domain/guide";
import { buildSearchIndex, searchGuide } from "../domain/guideSearch";

const edition="tomorrowland-brasil-2027";
function a(slug:string, overrides:Partial<GuideArticle>={}):GuideArticle {
  return {slug,categoryId:"around-s-o-paulo",title:{en:slug,pt:slug},summary:{en:"",pt:""},keywords:"",related:null,next:null,actionId:"check",sourcePage:0,aliases:[],blocks:[],callout:null,pageContent:null,sourceIds:[],...overrides};
}
const parent=a("station-transfer",{title:{en:"Station transfer",pt:"Baldeação na estação"},summary:{en:"General station advice",pt:"Orientação geral da estação"}});
const child=a("sp-historic-centre-safety",{
  related:parent.slug,title:{en:"Safety in historic-centre streets",pt:"Segurança nas ruas do centro histórico"},
  summary:{en:"Plan a street route",pt:"Planeje o trajeto na rua"},
  blocks:[{heading:{en:"Street awareness",pt:"Atenção na rua"},text:{en:"Check the route before walking, avoid distraction",pt:"Confira o trajeto antes de caminhar, evite distração"}}],
  sourceIds:["source01"],
});
const cat:GuideCatalog={edition,revision:1,categories:[],articles:[parent,child],sources:{source01:{url:"https://example.com/source"}}};
vi.mock("../data/useGuide",()=>({
  useGuide:(slug:string)=>({
    catalog:slug===edition?cat:null, loading:false, isPreview:false, isOffline:false, error:null,
    articleBySlug:(s:string)=>slug===edition?cat.articles.find(a=>a.slug===s):undefined,
    search:(q:string)=>slug===edition?searchGuide(buildSearchIndex(cat.articles),q):[],
  }),
}));
function mount(path:string) {
  return render(<MemoryRouter initialEntries={[path]}><main id="main"><Routes>
    <Route path="/f/:slug/guide" element={<GuideScreen/>}/>
    <Route path="/f/:slug/guide/:article" element={<GuideScreen/>}/>
  </Routes></main></MemoryRouter>);
}
beforeEach(()=>{ localStorage.clear(); sessionStorage.clear(); localStorage.setItem("fp.language","pt"); });
afterEach(cleanup);
describe("FAQ discovery route integration",()=>{
  it("finds a body match and shows a localized, useful snippet rather than a fake deep anchor",()=>{
    mount(`/f/${edition}/guide`);
    fireEvent.change(screen.getByTestId("guide-search"),{target:{value:"evite distração"}});
    expect(screen.getByTestId("guide-search-results")).toBeTruthy();
    expect(screen.getByTestId("guide-search-snippet-sp-historic-centre-safety").textContent).toContain("evite distração");
    const link=screen.getByTestId("guide-article-sp-historic-centre-safety");
    expect(link.getAttribute("href")).toBe(`/f/${edition}/guide/sp-historic-centre-safety`);
    fireEvent.click(link);
    expect(screen.getByTestId("guide-article-detail")).toBeTruthy();
    expect(screen.getByTestId("reviewed-faq-blocks").getAttribute("data-layout")).toBe("checklist");
    expect(screen.getAllByText("Confira o trajeto antes de caminhar, evite distração")).toHaveLength(1);
    expect(screen.getByTestId("guide-save")).toBeTruthy();
    expect(screen.getByTestId("guide-share")).toBeTruthy();
    expect(screen.getByTestId("guide-source-source01").getAttribute("href")).toBe("https://example.com/source");
  });
  it("opens direct child route without onboarding and shows reversible parent/child links",()=>{
    mount(`/f/${edition}/guide/sp-historic-centre-safety`);
    expect(screen.getByRole("heading",{level:1}).textContent).toBe(child.title.pt);
    const main = document.getElementById("main")!;
    main.scrollTop = 315;
    fireEvent.click(screen.getByTestId("guide-related"));
    expect(screen.getByRole("heading",{level:1}).textContent).toBe(parent.title.pt);
    expect(screen.getByTestId("guide-related").getAttribute("href")).toBe(`/f/${edition}/guide/${child.slug}`);
    expect(main.scrollTop).toBe(0);
    fireEvent.click(screen.getByRole("button",{name:"Back"}));
    expect(screen.getByRole("heading",{level:1}).textContent).toBe(child.title.pt);
    expect(main.scrollTop).toBe(315);
    // A direct deep-link doesn't go to an unrelated prior page.
    fireEvent.click(screen.getByRole("button",{name:"Back"}));
    expect(screen.getByTestId("guide-search")).toBeTruthy();
  });
  it("catalog → result → related → Back → Back restores the original search",()=>{
    mount(`/f/${edition}/guide`);
    fireEvent.change(screen.getByTestId("guide-search"),{target:{value:"evite distração"}});
    fireEvent.click(screen.getByTestId("guide-article-sp-historic-centre-safety"));
    fireEvent.click(screen.getByTestId("guide-related"));
    fireEvent.click(screen.getByRole("button",{name:"Back"}));
    expect(screen.getByRole("heading",{level:1}).textContent).toBe(child.title.pt);
    fireEvent.click(screen.getByRole("button",{name:"Back"}));
    expect((screen.getByTestId("guide-search") as HTMLInputElement).value).toBe("evite distração");
    const clear = screen.getByRole("button",{name:"Limpar pesquisa"});
    fireEvent.click(clear);
    expect((screen.getByTestId("guide-search") as HTMLInputElement).value).toBe("");
  });
});
