/**
 * Real Chromium smoke with synthetic public catalog fixtures. No API writes,
 * actual festival data or admin credentials. Verifies the integrated BR-only
 * visual layer and regional map at narrow mobile widths.
 */
import { test, expect } from "@playwright/test";
import type { GuideArticle, GuideCatalog } from "../src/domain/guide";
test.use({ serviceWorkers: "block" });
const ED = "tomorrowland-brasil-2027";
const OTHER = "tomorrowland-belgium-2026";
const pair = (en:string, pt:string) => ({en,pt});
const art=(slug:string,title:GuideArticle["title"],categoryId:string,extra:Partial<GuideArticle>={}):GuideArticle=>({
  slug,title,categoryId,summary:pair("QA summary only.","Resumo de teste."),keywords:"",related:null,next:null,actionId:"check",
  sourcePage:0,aliases:[],blocks:[],callout:null,pageContent:null,sourceIds:[],...extra,
});
const ferry=art("ilhabela-ferry",pair("Ferry crossing fixture","Travessia de balsa: teste"),"beaches-extra-days",{
  related:"location",sourceIds:["source"],callout:{title:pair("Fixture note","Nota de teste"),text:pair("A note, not a travel instruction.","Uma nota, não uma instrução de viagem.")},
  blocks:[{heading:pair("First reviewed detail","Primeiro detalhe revisado"),text:pair("A detailed fixture paragraph, including caveats. No live claims.","Um parágrafo de teste com ressalvas. Sem informações reais.")},
    {heading:pair("Second reviewed detail","Segundo detalhe revisado"),text:pair("Another source block.","Outro bloco de fonte.")}],
});
const metro=art("metro-how-to",pair("Metro fixture","Metrô: teste"),"from-the-airport",{
  blocks:[{heading:pair("1. Find","1. Encontre"),text:pair("Synthetic first step.","Primeira etapa de teste.")},{heading:pair("2. Read","2. Leia"),text:pair("Synthetic second step.","Segunda etapa de teste.")}],
});
const location=art("location",pair("Where is the festival?","Onde fica o festival?"),"from-the-airport");
const catalog:GuideCatalog={edition:ED,revision:1,categories:[
  {id:"beaches-extra-days",name:pair("Explore","Explorar")},{id:"from-the-airport",name:pair("Travel","Viagem")},
],articles:[location,metro,ferry],sources:{source:{url:"https://example.com/fixture"}}};
for(const lang of ["en","pt"] as const) for(const width of [320,390]){
  test(`FAQ visuals, ferry and geographic map ${lang} ${width}`,async({page,context})=>{
    await page.setViewportSize({width,height:width===320?568:844});
    await context.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.pathname===`/api/guides/${ED}`)return route.fulfill({json:catalog});
      if(url.pathname===`/api/guides/${OTHER}`)return route.fulfill({json:{...catalog,edition:OTHER}});
      if(url.pathname.startsWith("/api/"))return route.fulfill({json:{}});
      if(!["localhost","127.0.0.1"].includes(url.hostname))return route.abort();
      await route.continue();
    });
    await page.addInitScript(({ed,language})=>{
      localStorage.setItem("fp.language",language);
      if(!localStorage.getItem("fp.companion.v1"))localStorage.setItem("fp.companion.v1",JSON.stringify({schema:1,activeEditionKey:null,byEdition:{[`guide:${ed}`]:{intentSeen:false,music:"notStarted",travel:"notStarted",savedArticleSlugs:[],journeyPersonaDone:true,journeyMode:"complete"}}}));
    },{ed:ED,language:lang});
    await page.goto(`/f/${ED}/guide/ilhabela-ferry`);
    const body=page.getByTestId("reviewed-faq-blocks");
    await expect(body).toHaveAttribute("data-layout","cards");
    await expect(body.getByRole("listitem")).toHaveCount(ferry.blocks.length);
    for(const block of ferry.blocks)await expect(page.getByText(block.text[lang],{exact:true})).toHaveCount(1);
    const image=page.locator('img[src="/assets/journey/ilhabela-ferry.webp"]');
    await expect(image).toBeVisible();
    await expect.poll(()=>image.evaluate(async el=>{await (el as HTMLImageElement).decode();return (el as HTMLImageElement).naturalWidth;})).toBe(1440);
    await expect(image).toHaveAttribute("alt",lang==="pt"?/Ilustração da travessia/:/Illustration of the ferry crossing/);
    await expect(page.getByTestId("guide-callout")).toBeVisible();
    await expect(page.getByTestId("guide-source-source")).toHaveAttribute("href","https://example.com/fixture");
    await page.getByTestId("guide-save").click();
    await expect(page.getByTestId("guide-save")).toContainText(lang==="pt"?"Remover":"Unsave");
    await page.getByTestId("guide-save").click();
    await expect(page.getByTestId("guide-save")).toContainText(lang==="pt"?"Salvar":"Save");
    const noOverflow=await body.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&Array.from(el.querySelectorAll("li")).every(li=>li.scrollWidth<=li.clientWidth+1));
    expect(noOverflow).toBe(true);
    await image.scrollIntoViewIfNeeded();
    await image.scrollIntoViewIfNeeded();
    await page.screenshot({path:test.info().outputPath("reviewed-ferry.png")});
    await page.goto(`/f/${ED}/guide/metro-how-to`);
    await expect(page.getByTestId("reviewed-faq-blocks").locator("ol")).toBeVisible();
    await expect(page.getByTestId("reviewed-faq-blocks").getByRole("listitem")).toHaveCount(2);
    await expect(page.locator('img[src="/assets/journey/ilhabela-ferry.webp"]')).toHaveCount(0);
    await page.goto(`/f/${ED}/journey`);
    const map=page.getByTestId("journey-regional-map");
    await expect(map).toBeVisible();
    await map.scrollIntoViewIfNeeded();
    await expect(map.locator("svg")).toBeVisible();
    await expect(map.getByTestId("regional-land")).toHaveCount(1);
    const terrain = map.getByTestId("regional-landcover");
    await expect(terrain).toHaveAttribute("href",/^data:image\/png;base64,/);
    const terrainSize = await terrain.evaluate(async el => {
      const img = new Image(); img.src = el.getAttribute("href")!; await img.decode();
      return [img.naturalWidth,img.naturalHeight];
    });
    expect(terrainSize).toEqual([320,320]);
    await expect(map.getByTestId("regional-landcover-legend")).toContainText(lang==="pt"?"Cobertura do solo (2021)":"Land cover (2021)");
    const distances=map.getByTestId("regional-distances");
    await expect(distances).toContainText(lang==="pt"?"Distâncias em linha reta":"Straight-line distances");
    await expect(distances).toContainText(lang==="pt"?"Não são distâncias rodoviárias":"Not road distances");
    const fromMaeda=map.getByTestId("regional-distance-from-maeda");
    const cityAirport=map.getByTestId("regional-distance-city-airport");
    await expect(fromMaeda.locator("li")).toHaveCount(7);
    await expect(cityAirport.locator("li")).toHaveCount(3);
    await expect(map.getByTestId("regional-distance-maeda-campinas")).toContainText("≈ 57 km");
    await expect(map.getByTestId("regional-distance-maeda-sp")).toContainText("≈ 76 km");
    await expect(map.getByTestId("regional-distance-city-cgh")).toContainText("≈ 9 km");
    await expect(map.getByTestId("regional-distance-city-gru")).toContainText("≈ 7 km");
    const distanceLayout=await distances.evaluate(el=>({
      overflow:el.scrollWidth>el.clientWidth+1,
      overlaps:[...el.querySelectorAll("li")].some(li=>{
        const label=li.firstElementChild!.getBoundingClientRect(),val=li.children[1].getBoundingClientRect();
        return li.scrollWidth>li.clientWidth+1 || label.right>val.left-1;
      })
    }));
    expect(distanceLayout).toEqual({overflow:false,overlaps:false});
    await fromMaeda.screenshot({path:test.info().outputPath("regional-distances-maeda.png")});
    await cityAirport.screenshot({path:test.info().outputPath("regional-distances-airports.png")});
    const names=await map.locator("dd").allTextContents();
    if(lang==="pt") expect(names).toEqual(["Aeroporto Internacional de São Paulo–Guarulhos","Aeroporto de São Paulo–Congonhas","Aeroporto Internacional de Viracopos (Campinas)"]);
    else expect(names).toEqual(["São Paulo–Guarulhos International Airport","São Paulo–Congonhas Airport","Viracopos International Airport (Campinas)"]);
    const layout=await map.locator("svg").evaluate(svg=>{
      const outer=svg.getBoundingClientRect();
      const labels=Array.from(svg.querySelectorAll('g[data-testid^="region-point-"] text')).map(el=>({name:el.textContent??"",r:el.getBoundingClientRect()}));
      const clipped=labels.filter(({r})=>r.left<outer.left-1||r.right>outer.right+1||r.top<outer.top-1||r.bottom>outer.bottom+1).map(x=>x.name);
      const overlaps:string[]=[];
      for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
        const a=labels[i],b=labels[j],w=Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left),h=Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top);
        if(w>1&&h>1)overlaps.push(a.name+" / "+b.name);
      }
      return {clipped,overlaps,width:outer.width};
    });
    expect(layout.width).toBeLessThanOrEqual(width);
    expect(layout.clipped).toEqual([]);
    expect(layout.overlaps).toEqual([]);
    await map.locator("svg").screenshot({path:test.info().outputPath("regional-map.png")});
    await map.locator("figcaption").screenshot({path:test.info().outputPath("regional-map-legend.png")});
    // The inline terrain remains decodable with browser networking disabled.
    await context.setOffline(true);
    expect(await terrain.evaluate(async el => {const img=new Image();img.src=el.getAttribute("href")!;await img.decode();return img.naturalWidth;})).toBe(320);
    await expect(map.getByTestId("regional-distance-city-gru")).toContainText("≈ 7 km");
    await context.setOffline(false);
    // Same unrelated slug in a different edition never receives the BR-specific asset or layout.
    await page.goto(`/f/${OTHER}/guide/ilhabela-ferry`);
    await expect(page.getByTestId("guide-article-detail")).toBeVisible();
    await expect(page.getByTestId("reviewed-faq-blocks")).toHaveCount(0);
    await expect(page.locator('img[src="/assets/journey/ilhabela-ferry.webp"]')).toHaveCount(0);
    await expect(page.getByText(ferry.blocks[0].text[lang],{exact:true})).toBeVisible();
    // Optional uncached image must fail closed without hiding the source text.
    await context.route("**/assets/journey/ilhabela-ferry.webp",route=>route.abort());
    await page.goto(`/f/${ED}/guide/ilhabela-ferry`);
    await expect(page.getByTestId("reviewed-faq-blocks")).toBeVisible();
    await expect(page.locator('img[src="/assets/journey/ilhabela-ferry.webp"]')).toHaveCount(0);
    await expect(page.getByTestId("guide-source-source")).toBeVisible();
  });
}
