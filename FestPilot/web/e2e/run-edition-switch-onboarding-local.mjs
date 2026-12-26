/**
 * Deterministic mobile browser regression for festival switches and onboarding pick height.
 * Run against an isolated local build:
 * VITE_API_URL=http://127.0.0.1:4298 npm run build
 * node e2e/run-edition-switch-onboarding-local.mjs
 * No real account or API traffic: all requests outside the fixture/static listener are aborted.
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const DIST=resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
const OUT=process.env.FP_QA_OUTPUT ?? "/tmp/festpilot-switch-onboarding-qa";
await mkdir(OUT,{recursive:true});
const BR={id:"qa-br27",slug:"tomorrowland-brasil-2027",name:"Tomorrowland Brasil 2027",timezone:"America/Sao_Paulo",revision:1,withTimetable:false};
const BE={id:"qa-be26",slug:"tomorrowland-belgium-2026",name:"Tomorrowland Belgium 2026",timezone:"Europe/Brussels",revision:1,withTimetable:true};
const weekend=(id,name,startDate,endDate)=>({id,name,startDate,endDate});
const BRW=weekend("br-w1","Brasil weekend","2027-04-30","2027-05-02");
const BEW1=weekend("be-w1","Belgium weekend 1","2026-07-17","2026-07-19");
const BEW2=weekend("be-w2","Belgium weekend 2","2026-07-24","2026-07-26");
const perf=(festival,w,name,num)=>({id:festival.id+"-p"+num,sourcePerformanceId:String(num),name,day:"FRIDAY",dateLocal:w.startDate,weekendId:w.id,stageId:festival.withTimetable?festival.id+"-stage":null,startAtUtc:festival.withTimetable?w.startDate+"T18:00:00Z":null,endAtUtc:festival.withTimetable?w.startDate+"T19:00:00Z":null,isPlaceholder:false,artists:[{id:festival.id+"-a"+num,name,imageUrl:null}]});
const fixture=(f)=>f.id===BR.id?{festival:BR,weekends:[BRW],stages:[],performances:[perf(BR,BRW,"BR ONLY Alpha",1),perf(BR,BRW,"BR ONLY Beta",2)],hasLineup:true,hasTimetable:false}:{festival:BE,weekends:[BEW1,BEW2],stages:[{id:BE.id+"-stage",sourceStageId:"stage",name:"Main",sortOrder:0}],performances:[perf(BE,BEW1,"BE W1 Artist",1),perf(BE,BEW2,"BE W2 Alpha",2),perf(BE,BEW2,"BE W2 Beta",3)],hasLineup:true,hasTimetable:true};
const MIME={".html":"text/html",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".json":"application/json",".woff2":"font/woff2"};
const server=createServer(async(req,res)=>{let p=new URL(req.url,"http://127.0.0.1").pathname;if(!extname(p))p="/index.html";try{const f=resolve(DIST,"."+p);if(!f.startsWith(DIST+"/"))throw Error("invalid path");res.writeHead(200,{"Content-Type":MIME[extname(p)]||"application/octet-stream"});res.end(await readFile(f));}catch{res.writeHead(404);res.end("missing");}});
await new Promise(resolve=>server.listen(4297,"127.0.0.1",resolve));
let browser;
const report=[];
async function data(page){return page.evaluate(()=>({v1:JSON.parse(localStorage.getItem("fp.store.v1")||"{}"),comp:JSON.parse(localStorage.getItem("fp.companion.v1")||"{}"),slug:localStorage.getItem("fp.festival.slug")}));}
async function screen(page,tag){await page.screenshot({path:join(OUT,tag+".png")});}
async function waitText(page,s){await page.getByText(s,{exact:true}).first().waitFor({timeout:12000});}
async function assertSelection(page,f,completed){const d=await data(page);assert.equal(d.v1.onboarding.festivalId,f.id);assert.equal(d.comp.activeEditionKey,f.id);assert.equal(d.v1.onboarding.completed,completed);assert.equal(d.slug,f.slug);}
async function assertPick(page,prefix,mode,tag){const body=page.locator(".ob > .ob-body");await body.waitFor();assert.equal(await body.count(),1,"day step must not coexist with artist step");const b=await body.evaluate(e=>({h:e.getBoundingClientRect().height,view:innerHeight,bottom:e.getBoundingClientRect().bottom}));assert.ok(b.h>=b.view*.66,JSON.stringify(b));assert.ok(b.bottom<=b.view+1);if(mode==="swipe"){await page.locator(".art-name").waitFor();assert.ok((await page.locator(".art-name").innerText()).startsWith(prefix));const controls=await page.locator(".swipe-actions").evaluate(e=>e.getBoundingClientRect().bottom);assert.ok(controls<=b.view+1);}else{await page.locator(".gcard-name").first().waitFor();const names=await page.locator(".gcard-name").allTextContents();assert.ok(names.every(n=>n.startsWith(prefix)),JSON.stringify(names));}await screen(page,tag);return b.h/b.view;}
async function makePage(lang,width,height,failBE=false){const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:lang==="pt"?"pt-BR":"en-US",serviceWorkers:"block"});await context.addInitScript(l=>{localStorage.setItem("fp.language",l)},lang);const requests=[];let offlineBE=failBE;await context.route("**/*",async route=>{const u=new URL(route.request().url());if(u.hostname!=="127.0.0.1")return route.abort();if(u.port==="4297")return route.continue();if(u.port!=="4298")return route.abort();if(u.pathname==="/api/festivals")return route.fulfill({json:{festivals:[BR,BE]},headers:{"access-control-allow-origin":"*"}});const m=u.pathname.match(/^\/api\/festivals\/([^/]+)\/lineup$/);if(m){const f=m[1]===BR.id?BR:m[1]===BE.id?BE:null;requests.push(m[1]);if(!f || (offlineBE&&f.id===BE.id))return route.abort();return route.fulfill({json:fixture(f),headers:{"access-control-allow-origin":"*"}});}return route.fulfill({status:404,body:"{}",headers:{"access-control-allow-origin":"*"}});});return {context,page:await context.newPage(),requests,setOfflineBE:v=>{offlineBE=v;}};}
async function goLineup(page){await page.locator('a[href="/lineup"]').first().click();await page.locator(".edition-switcher-trigger").waitFor({timeout:12000});}
async function switchTo(page,f){await page.locator(".edition-switcher-trigger").click();await page.locator(`[data-edition-id="${f.id}"]`).click();}
try {
 browser=await chromium.launch({headless:true});
 for(const [lang,width,height] of [["pt",320,640],["en",390,844]]){
  const {context,page,requests}=await makePage(lang,width,height);
  const tag=lang+"-"+width;
  await page.goto("http://127.0.0.1:4297/onboarding");
  await waitText(page,BR.name);await page.getByText(BR.name,{exact:true}).click();await page.locator(".ob-foot .btn-primary").click();
  await page.locator('[data-intent="music"]').click();
  await page.locator(".ob-foot .btn-primary").waitFor();await page.locator(".ob-foot .btn-primary").click();
  const brHeight=await assertPick(page,"BR ONLY","swipe","br-swipe-"+tag);
  await page.locator(".pt-seg").nth(1).click();const gridHeight=await assertPick(page,"BR ONLY","grid","br-grid-"+tag);
  await page.locator(".gcard").first().click();await page.locator(".ob-skip").click();
  await page.waitForURL("http://127.0.0.1:4297/");
  await assertSelection(page,BR,true);const br=(await data(page)).v1.favorites[BR.id];assert.equal(br.length,1);
  await goLineup(page);await switchTo(page,BE);
  await page.waitForURL(u=>u.pathname==="/onboarding/start"&&u.searchParams.get("edition")===BE.id);
  await assertSelection(page,BE,false);await screen(page,"be-intent-"+tag);
  await page.locator('[data-intent="music"]').click();await page.waitForURL(u=>u.pathname==="/onboarding/music"&&u.searchParams.get("edition")===BE.id);
  await waitText(page,BEW2.name);await page.getByText(BEW2.name,{exact:true}).click();await page.locator(".ob-foot .btn-primary").click();
  await page.locator(".ob-foot .btn-primary").click();
  const beHeight=await assertPick(page,"BE W2","swipe","be-swipe-"+tag);
  await page.locator(".pt-seg").nth(1).click();await assertPick(page,"BE W2","grid","be-grid-"+tag);
  await page.locator(".gcard").first().click();await page.locator(".ob-skip").click();await page.waitForURL("http://127.0.0.1:4297/");
  await assertSelection(page,BE,true);let state=await data(page);const be=state.v1.favorites[BE.id];assert.equal(be.length,1);assert.deepEqual(state.v1.favorites[BR.id],br);assert.deepEqual(state.v1.onboarding.weekendIds,[BEW2.id]);
  await goLineup(page);await switchTo(page,BR);await page.waitForFunction(()=>JSON.parse(localStorage.getItem("fp.store.v1")).onboarding.festivalId==="qa-br27");
  await assertSelection(page,BR,true);assert.equal(new URL(page.url()).pathname,"/lineup");await page.locator(".edition-switcher-trigger").getByText(BR.name,{exact:false}).waitFor();await screen(page,"br-return-"+tag);state=await data(page);assert.deepEqual(state.v1.favorites[BR.id],br);assert.deepEqual(state.v1.favorites[BE.id],be);assert.deepEqual(state.v1.onboarding.weekendIds,[BRW.id]);
  await switchTo(page,BE);await page.waitForFunction(()=>JSON.parse(localStorage.getItem("fp.store.v1")).onboarding.festivalId==="qa-be26");
  await assertSelection(page,BE,true);assert.deepEqual((await data(page)).v1.onboarding.weekendIds,[BEW2.id]);assert.equal(new URL(page.url()).pathname,"/lineup");assert.ok(requests.includes(BR.id)&&requests.includes(BE.id));await screen(page,"be-return-"+tag);
  await page.getByTestId("discover-more-artists").click();
  await page.waitForURL(u=>u.pathname==="/onboarding/music"&&u.searchParams.get("discover")==="1"&&u.searchParams.get("edition")===BE.id);
  await assertPick(page,"BE W2","swipe","be-discover-"+tag);
  assert.equal((await page.locator(".art-name").innerText()).toUpperCase(),"BE W2 BETA");
  await page.locator(".ob-skip").click();await page.waitForURL("http://127.0.0.1:4297/lineup");
  report.push(`${tag}: BR→BE setup→BR direct→BE direct; isolated favorites and restored W2; swipe/grid body ratios BR ${brHeight.toFixed(2)}/${gridHeight.toFixed(2)} BE ${beHeight.toFixed(2)}; API fixture request IDs ${requests.join(",")}`);
  await context.close();
 }
 const {context,page}=await makePage("pt",390,844,true);
 await page.goto("http://127.0.0.1:4297/onboarding");
 await waitText(page,BR.name);await page.getByText(BR.name,{exact:true}).click();await page.locator(".ob-foot .btn-primary").click();await page.locator('[data-intent="guide"]').waitFor();await page.locator('[data-intent="trip"]').click();
 await page.goto("http://127.0.0.1:4297/lineup");await page.locator(".edition-switcher-trigger").waitFor();await switchTo(page,BE);await page.locator('[data-intent="music"]').click();await page.locator(".ob .state").waitFor({timeout:20000});assert.equal(await page.locator(".art-name").count(),0);assert.equal(await page.locator(".gcard-name").count(),0);await assertSelection(page,BE,false);await screen(page,"be-offline-pt");report.push("Offline target: selected BE, fetch failure shows error, never renders BR artist.");
 await context.close();
 await writeFile(join(OUT,"report.txt"),report.join("\n")+"\n");console.log(report.join("\n"));
} finally {if(browser)await browser.close();server.close();}

