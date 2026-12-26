import { expect, test } from "@playwright/test";
import type { GuideArticle, GuideCatalog } from "../src/domain/guide";

test.use({ serviceWorkers: "block" });
const ED = "qa-guide-search";
const guide = `/f/${ED}/guide`;
const journey = `/f/${ED}/journey`;
const pair = (en:string,pt:string) => ({en,pt});
const art = (slug:string, title:GuideArticle["title"], keywords:string, categoryId="gates-lockers-pearls", overrides:Partial<GuideArticle>={}):GuideArticle => ({
  slug, title, keywords, categoryId, summary:pair("QA fixture only.","Apenas teste."), related:null, next:null, actionId:"check",
  sourcePage:0, aliases:[], blocks:[], callout:null, pageContent:null, sourceIds:[], ...overrides,
});
const catalog:GuideCatalog = {
  edition:ED, revision:1, sources:{source:{url:"https://example.com/fixture"}},
  categories:[
    {id:"gates-lockers-pearls",name:pair("Festival","Festival")},
    {id:"phone-money-power",name:pair("Before","Antes")},
    {id:"from-the-airport",name:pair("Travel","Viagem")},
    {id:"explore",name:pair("City","Cidade")},
  ],
  articles:[
    art("brazil-voltage",pair("Is Brazil's voltage 127 V or 220 V?","Qual a voltagem no Brasil?"),"voltage voltagem tensao","phone-money-power"),
    art("pix-traveler",pair("Can foreign visitors use Pix?","Estrangeiro consegue pagar com Pix?"),"pix cpf","phone-money-power",{blocks:[{text:pair("Without your own CPF or Brazilian account.","Sem seu CPF ou conta brasileira.")}]}),
    art("esim",pair("Which eSIM without CPF?","Qual eSIM sem CPF?"),"cpf esim","phone-money-power"),
    art("metro-how-to",pair("How do I use São Paulo's metro and trains?","Como usar o metrô e os trens de São Paulo?"),"metro ticket bilhete cptm","from-the-airport"),
    art("sp-historic-centre-safety",pair("Safety in streets around Luz and Sé","Segurança nas ruas da Luz e Sé"),"seguranca luz","explore",{aliases:["segurança na luz"]}),
    art("dreamville-shuttle",pair("Which shuttle takes me to DreamVille?","Qual shuttle leva ao DreamVille?"),"shuttle dreamville volta","from-the-airport",{summary:pair("Return after camping.","A volta ocorre depois do camping.")}),
    art("passes",pair("Which pass should I buy?","Qual ingresso compro?"),"pass passes","phone-money-power"),
    art("allowed",pair("Gate rules","Regras de entrada"),"entry"),
    art("tabs",pair("Bar tabs","Comandas"),"tabs"),
    art("pearls",pair("Pearls","Pearls"),"pearls"),
    art("meals",pair("Meals","Refeições"),"meals"),
    art("meetup",pair("Meet friends without signal","Encontre amigos sem sinal"),"lost meetup"),
    art("rest",pair("Rest between sets","Descanso entre sets"),"rest"),
    art("help",pair("Where can I get help?","Onde procurar ajuda?"),"help ajuda",undefined,{related:"rest",next:"festival-medical-help"}),
    art("lost-belongings",pair("I lost my phone, card or passport, what now?","Perdi celular, cartão ou passaporte. E agora?"),"lost passport passaporte perdido",undefined,{
      related:"help",next:"festival-medical-help",sourceIds:["source"],
      blocks:Array.from({length:8},(_,i)=>({heading:pair(`Step ${i+1}`,`Etapa ${i+1}`),text:pair("Document your lost passport and contact your consulate. This is fixture text for scroll geometry only.","Documente o passaporte perdido e consulte seu consulado. Este texto é apenas um teste de rolagem.")})),
    }),
    art("festival-medical-help",pair("Where is medical help?","Onde há atendimento médico?"),"medical medico",undefined,{related:"help",next:"brazil-emergency-numbers"}),
    art("brazil-emergency-numbers",pair("Which emergency numbers should I use?","Quais números de emergência uso?"),"emergency emergencia",undefined,{related:"festival-medical-help"}),
  ],
};

for(const language of ["en","pt"])for(const viewport of [{width:320,height:568},{width:390,height:844}]){
  test(`search context, related back and essential safety ${language} ${viewport.width}`,async({page,context})=>{
    await page.setViewportSize(viewport);
    await context.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.pathname===`/api/guides/${ED}`)return route.fulfill({json:catalog});
      if(url.pathname.startsWith("/api/"))return route.fulfill({json:{}});
      if(!["localhost","127.0.0.1"].includes(url.hostname))return route.abort();
      await route.continue();
    });
    await page.addInitScript(({ed,language})=>{
      localStorage.setItem("fp.language",language);
      if(!localStorage.getItem("fp.companion.v1"))localStorage.setItem("fp.companion.v1",JSON.stringify({
        schema:1,activeEditionKey:null,byEdition:{[`guide:${ed}`]:{intentSeen:false,music:"notStarted",travel:"notStarted",savedArticleSlugs:[],journeyPersonaDone:true}}
      }));
    },{ed:ED,language});
    await page.goto(guide);
    const search=page.getByTestId("guide-search");
    await expect(search).toBeVisible();
    const searches:[string,string,string?][]=[
      ["segurança na Luz","sp-historic-centre-safety"],["metro ticket","metro-how-to"],["CPTM","metro-how-to"],
      ["Pix sem CPF","pix-traveler","meetup"],["voltage","brazil-voltage","dreamville-shuttle"],
      ["shuttle DreamVille","dreamville-shuttle"],["lost passport","lost-belongings","passes"],
    ];
    for(const [query,expected,unrelated] of searches){
      await search.fill(query);
      const results=page.getByTestId("guide-search-results");
      await expect(results.locator("a").first()).toHaveAttribute("href",`${guide}/${expected}`);
      if(unrelated)await expect(results.locator(`a[href="${guide}/${unrelated}"]`)).toHaveCount(0);
    }
    const clear=page.getByRole("button",{name:language==="pt"?"Limpar pesquisa":"Clear search"});
    await expect(clear).toBeVisible();
    const geometry=await search.evaluate(el=>{
      const input = el.getBoundingClientRect(), btn=el.parentElement!.querySelector("button")!.getBoundingClientRect();
      return {padding:parseFloat(getComputedStyle(el).paddingRight),inputType:(el as HTMLInputElement).type,
        fits:btn.top>=input.top-1&&btn.bottom<=input.bottom+1&&btn.right<=input.right+1, target:btn.width};
    });
    expect(geometry.padding).toBeGreaterThanOrEqual(48);
    expect(geometry.fits).toBe(true);
    expect(geometry.target).toBeGreaterThanOrEqual(44);
    // Text input + searchbox semantics prevent any browser-native cancel
    // from competing with the single touch-sized custom button.
    expect(geometry.inputType).toBe("text");
    await expect(page.getByRole("searchbox")).toHaveCount(1);
    await expect(clear).toHaveCount(1);
    await page.screenshot({path:test.info().outputPath("search-results.png")});
    await page.getByTestId("guide-article-lost-belongings").click();
    await expect(page).toHaveURL(`${guide}/lost-belongings`);
    const related=page.getByTestId("guide-related");
    await related.scrollIntoViewIfNeeded();
    const before=await page.locator("#main").evaluate(el=>el.scrollTop);
    expect(before).toBeGreaterThan(100);
    await related.click();
    await expect(page).toHaveURL(`${guide}/help`);
    await expect(page.locator(`a[href="${guide}/brazil-emergency-numbers"]`)).toBeVisible();
    const back=page.getByRole("button",{name:"Back",exact:true});
    await back.click();
    await expect(page).toHaveURL(`${guide}/lost-belongings`);
    await expect.poll(async()=>Math.abs(await page.locator("#main").evaluate(el=>el.scrollTop)-before)).toBeLessThanOrEqual(8);
    await back.click();
    await expect(page).toHaveURL(guide);
    await expect(page.getByTestId("guide-search")).toHaveValue("lost passport");
    await page.getByRole("button",{name:language==="pt"?"Limpar pesquisa":"Clear search"}).click();
    await expect(search).toHaveValue("");
    // Journey: safety articles are present in the Essential preview, remaining articles accessible in Complete.
    await page.goto(journey);
    const section=page.locator('[data-chapter-id="festival"]');
    const emergency=section.locator(`a[href="${guide}/brazil-emergency-numbers"]`);
    const medical=section.locator(`a[href="${guide}/festival-medical-help"]`);
    await expect(emergency).toBeVisible();
    await expect(medical).toBeVisible();
    await expect(section.locator(`a[href="${guide}/lost-belongings"]`)).toHaveCount(0);
    await page.getByRole("radio",{name:language==="pt"?"Completo":"Complete",exact:true}).click();
    await expect(section.locator(`a[href="${guide}/lost-belongings"]`)).toBeVisible();
    await page.getByRole("radio",{name:language==="pt"?"Essencial":"Essential",exact:true}).click();
    await medical.scrollIntoViewIfNeeded();
    const scroll=page.locator(".journey-scroll");
    const journeyY=await scroll.evaluate(el=>el.scrollTop);
    expect(journeyY).toBeGreaterThan(100);
    await medical.click();
    await expect(page).toHaveURL(`${guide}/festival-medical-help`);
    await page.getByTestId("guide-related").click();
    await expect(page).toHaveURL(`${guide}/help`);
    await page.getByRole("button",{name:"Back",exact:true}).click();
    await expect(page).toHaveURL(`${guide}/festival-medical-help`);
    await page.getByRole("button",{name:"Back",exact:true}).click();
    await expect(page).toHaveURL(journey);
    await expect.poll(async()=>Math.abs(await scroll.evaluate(el=>el.scrollTop)-journeyY)).toBeLessThanOrEqual(60);
    await expect(medical).toBeVisible();
  });
}
