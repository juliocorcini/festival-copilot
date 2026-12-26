import { test, expect } from "@playwright/test";
import type { FestivalDto, LineupDto, FestivalMapDto } from "../src/data/types";

test.use({ serviceWorkers: "block" });
const BE: FestivalDto = { id: "qa-be", name: "Tomorrowland Belgium 2026", slug: "qa-belgium", timezone: "Europe/Brussels", revision: 1, withTimetable: true };
const BR: FestivalDto = { id: "qa-br", name: "Tomorrowland Brasil 2027", slug: "qa-brasil", timezone: "America/Sao_Paulo", revision: 1, withTimetable: false };
const STAGE = "MAINSTAGE";
const lineup = (festival: FestivalDto): LineupDto => ({
  festival, hasLineup: true, hasTimetable: festival.withTimetable,
  weekends: [{ id: "w1",name:"W1",startDate:"2026-07-16",endDate:"2026-07-19" }],
  stages:[{id:"s1",sourceStageId:"s1",name:STAGE,sortOrder:0}],
  performances:[{id:"p1",sourcePerformanceId:"p1",name:"Sample Artist",day:"THURSDAY",dateLocal:"2026-07-16",
    weekendId:"w1",stageId:"s1",startAtUtc:"2026-07-16T16:00:00Z",endAtUtc:"2026-07-16T18:00:00Z",isPlaceholder:false,
    artists:[{id:"a1",name:"Sample Artist",imageUrl:null}]}],
});
const dto = (base:string): FestivalMapDto => ({
  festivalId:BE.id,assetSlug:"qa-map",baseNightUrl:base,baseDayUrl:base,revision:1,
  transform:{festival:"qa",venue:"De Schorre",canvas:{width:1000,height:1291},bbox:{west:0,east:1,south:0,north:1},
    affine:{a:1000,b:0,c:0,d:0,e:1291,f:0}, stages:[{name:STAGE,lng:0.5,lat:0.5,matched:true}],source:"Synthetic test transform"},
});
for (const viewport of [{width:320,height:568},{width:390,height:844}]) {
  for (const language of ["en","pt"]) {
    test(`map honest states and stage detail ${viewport.width}px-${language}`, async ({page,context})=>{
      await page.setViewportSize(viewport);
      let mapMode:"valid"|"invalid"="valid";
      await context.route("**/*",async route=>{
        const url=new URL(route.request().url());
        if(url.pathname==="/api/festivals")return route.fulfill({json:{festivals:[BE,BR]}});
        const match=url.pathname.match(/^\/api\/festivals\/(qa-be|qa-br)\/lineup$/);
        if(match)return route.fulfill({json:lineup(match[1]===BE.id?BE:BR)});
        if(url.pathname===`/api/festivals/${BR.id}/map`)return route.fulfill({status:404,json:{error:"not found"}});
        if(url.pathname===`/api/festivals/${BE.id}/map`)return route.fulfill({json:dto(mapMode==="valid"?"/maps/tomorrowland-deschorre.webp":"/qa-invalid-map.webp")});
        if(url.pathname==="/qa-invalid-map.webp")return route.fulfill({status:200,contentType:"text/html",body:"<html>Not a map</html>"});
        if(url.pathname.endsWith("/pois"))return route.fulfill({json:{pois:[]}});
        if(url.pathname==="/api/groups/mine")return route.fulfill({json:{groups:[]}});
        if(url.pathname.startsWith("/api/"))return route.fulfill({json:{}});
        if(!["localhost","127.0.0.1"].includes(url.hostname))return route.abort();
        return route.continue();
      });
      await page.addInitScript(({br,be,language})=>{
        const onboarding=(festivalId:string)=>({festivalId,weekendIds:["w1"],dayKeys:["THURSDAY"],completed:true});
        const progress=(festivalId:string)=>({intentSeen:true,lastIntent:"music",music:"completed",choices:onboarding(festivalId),savedArticleSlugs:[],travel:"notStarted"});
        if(!localStorage.getItem("fp.store.v1")){
          localStorage.setItem("fp.store.v1",JSON.stringify({v:1,profile:null,onboarding:onboarding(br.id),favorites:{},plans:{}}));
          localStorage.setItem("fp.companion.v1",JSON.stringify({schema:1,activeEditionKey:br.id,byEdition:{[br.id]:progress(br.id),[be.id]:progress(be.id)}}));
        }
        localStorage.setItem("fp.language",language);
      },{br:BR,be:BE,language});
      await page.goto("/map");
      await expect(page.getByTestId("map-unavailable")).toBeVisible();
      await expect(page.getByTestId("map-unavailable")).toContainText(language==="pt"?"O mapa do festival ainda não está disponível":"The festival map is not available yet");
      const emptyGap = await page.getByTestId("map-unavailable").evaluate(el => {
        const title = el.querySelector("strong")!.getBoundingClientRect();
        const hint = el.querySelector("p")!.getBoundingClientRect();
        return { gap: hint.top - title.bottom, centered: getComputedStyle(el).textAlign === "center" };
      });
      expect(emptyGap.gap).toBeLessThan(32);
      expect(emptyGap.centered).toBe(true);
      await expect(page.locator("img.base")).toHaveCount(0);
      await expect(page.locator(".stage-pin,.pres-pin")).toHaveCount(0);
      await page.screenshot({path:test.info().outputPath("no-map.png")});
      await page.goto("/lineup");
      await page.locator(".edition-switcher-trigger").click();
      await page.locator(`[data-edition-id="${BE.id}"]`).click();
      await expect(page.locator(".edition-switcher-trigger")).toContainText("Tomorrowland Belgium 2026");
      mapMode="invalid";
      await page.goto("/map");
      const error=page.getByTestId("map-error");
      await expect(error).toBeVisible();
      await expect(error).toContainText(language==="pt"?"imagem do mapa indisponível":"map image is unavailable");
      await expect(page.locator("img.base,.stage-pin,.pres-pin")).toHaveCount(0);
      await page.screenshot({path:test.info().outputPath("invalid-map.png")});
      mapMode="valid";
      await error.locator("button").click();
      await expect.poll(async()=>page.locator("img.base").evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
      await expect(page.locator(".topbar .title strong")).toHaveText("De Schorre");
      const stage=page.locator(".stage-pin");
      await expect(stage).toBeVisible();
      // Pointer target must be at least 44 CSS px and open the corresponding sheet.
      const circle=stage.locator("circle").first(); const hit=await circle.boundingBox();
      expect(hit!.width).toBeGreaterThanOrEqual(43);
      await stage.focus();
      await page.keyboard.press("Enter");
      const sheet=page.locator(".map .stage-sheet");
      await expect(sheet).toBeVisible();
      await expect(sheet.locator("h3")).toHaveText(STAGE);
      await expect.poll(async () => sheet.evaluate(el => Math.abs(el.getBoundingClientRect().bottom - document.querySelector(".map")!.getBoundingClientRect().bottom))).toBeLessThanOrEqual(1);
      const geometry=await sheet.evaluate(el=>{
        const r=el.getBoundingClientRect(), top=document.querySelector(".map .topbar")!.getBoundingClientRect();
        const close=el.querySelector(".stage-sheet-close")!.getBoundingClientRect();
        const nav=document.querySelector(".nav")!.getBoundingClientRect();
        const hit=document.elementFromPoint(close.x+close.width/2,close.y+close.height/2);
        return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,topbarBottom:top.bottom,navTop:nav.top,closeHit:!!hit&&el.contains(hit)};
      });

      expect(geometry.left).toBeGreaterThanOrEqual(0);
      expect(geometry.right).toBeLessThanOrEqual(viewport.width+1);
      expect(geometry.top).toBeGreaterThanOrEqual(geometry.topbarBottom-1);
      expect(geometry.bottom).toBeLessThanOrEqual(geometry.navTop+1);
      expect(geometry.closeHit).toBe(true);
      await page.screenshot({path:test.info().outputPath("stage-popup.png")});
      await sheet.locator(".stage-sheet-close").click();
      await expect(sheet).toHaveCount(0);
      await circle.click();
      await expect(sheet.locator("h3")).toHaveText(STAGE);
      await sheet.locator(".stage-sheet-close").click();
      await expect(sheet).toHaveCount(0);
      await expect(page.locator(".pres-pin")).toHaveCount(0);
    });
  }
}
