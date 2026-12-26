// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminGuideScreen } from "./AdminGuideScreen";
import { setAdminToken, clearAdminToken } from "./adminApi";
const TOKEN="synthetic-test-only";
const EDITION="festival-a";
const catalog=(edition:string,sources:Record<string,{url:string}>={})=>({edition,revision:1,categories:[],articles:[],sources});
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json"}});
let fetchMock: ReturnType<typeof vi.fn>;
let mode:"new"|"replay"|"conflict"|"unauth"|"bad-readback"="new";
let inserted:Record<string,unknown>|null;
beforeEach(()=>{
  mode="new";inserted=null;setAdminToken(TOKEN);
  fetchMock=vi.fn(async (url:RequestInfo|URL,init?:RequestInit)=>{
    const path=new URL(String(url),"http://localhost").pathname;
    const header=new Headers(init?.headers);
    expect(header.get("x-admin-token")).toBe(TOKEN);
    if(path.endsWith("/guide-editions"))return json({editions:[{slug:EDITION,revision:1,updatedAtUtc:"2026-12-26"},{slug:"festival-b",revision:1,updatedAtUtc:"2026-12-26"}]});
    if(path.endsWith("/evidence")) {
      expect(path).toBe("/admin/guides/"+EDITION+"/evidence");
      if(mode==="conflict")return json({error:"conflict"},409);
      if(mode==="unauth")return json({error:"unauthorized"},401);
      inserted=JSON.parse(String(init?.body));
      return json({evidence:{...inserted,editionSlug:EDITION},...(mode==="replay"?{replay:true}:{})},mode==="replay"?200:201);
    }
    if(path.endsWith("/guides/"+EDITION))return json(catalog(EDITION,inserted&&mode!=="bad-readback"?{s123:{url:"https://example.com/official"}}:{}));
    if(path.endsWith("/guides/festival-b"))return json(catalog("festival-b"));
    throw new Error("Unexpected request "+path);
  });
  vi.stubGlobal("fetch",fetchMock);
});
afterEach(()=>{cleanup();clearAdminToken();vi.unstubAllGlobals();});
const writes=()=>fetchMock.mock.calls.filter(([,opts])=>opts?.method==="POST");
async function open() {
  render(<MemoryRouter initialEntries={["/admin/guide?edition="+EDITION]}><AdminGuideScreen/></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button",{name:/Add evidence/}));
}
function fill(url="https://example.com/official") {
  fireEvent.change(screen.getByLabelText("Source ID"),{target:{value:"s123"}});
  fireEvent.change(screen.getByLabelText("HTTPS source URL"),{target:{value:url}});
}
function review() {fireEvent.click(screen.getByRole("button",{name:"Review source"}));}
function submit() {fireEvent.click(screen.getByRole("button",{name:"Add reviewed source"}));}
describe("guide evidence editor at actual AdminGuideScreen",()=>{
  it("authenticates, validates, previews, inserts only selected evidence and reads it back",async()=>{
    await open();fill("http://example.com");review();
    expect(await screen.findByRole("alert")).toHaveTextContent("HTTPS");
    expect(writes()).toHaveLength(0);
    fill();fireEvent.change(screen.getByLabelText("Title (EN)"),{target:{value:"Official guide"}});review();
    expect(screen.getByText("Confirm evidence for "+EDITION)).toBeTruthy();
    expect(writes()).toHaveLength(0);
    submit();
    await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent("Catalog readback confirmed"));
    expect(writes()).toHaveLength(1);
    expect(inserted).toEqual({id:"s123",url:"https://example.com/official",titleEn:"Official guide",titlePt:null,publisher:null,checkedAtUtc:null,validUntil:null});
    expect(fetchMock.mock.calls.filter(([url])=>String(url).endsWith("/guides/"+EDITION)).length).toBeGreaterThanOrEqual(2);
  });
  it("reports canonical idempotent replay without creating a second ID",async()=>{
    mode="replay";await open();fill();review();submit();
    await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent("identical replay"));
    expect(writes()).toHaveLength(1);
  });
  it("reports conflict without editing or claiming success",async()=>{
    mode="conflict";await open();fill();review();submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Nothing was overwritten");
    expect(screen.queryByRole("status")).toBeNull();expect(writes()).toHaveLength(1);
  });
  it("handles unauthorized response and does not claim publication",async()=>{
    mode="unauth";await open();fill();review();submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Unauthorized");
    expect(screen.queryByRole("status")).toBeNull();expect(writes()).toHaveLength(1);
  });
  it("does not confirm success if catalog readback differs",async()=>{
    mode="bad-readback";await open();fill();review();submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("catalog readback did not match");
    expect(screen.queryByRole("status")).toBeNull();expect(writes()).toHaveLength(1);
  });
  it("drops the pending preview on edition change",async()=>{
    await open();fill();review();
    fireEvent.change(screen.getByRole("combobox"),{target:{value:"festival-b"}});
    fireEvent.click(await screen.findByRole("button",{name:/Add evidence/}));
    expect(screen.getByText("festival-b",{selector:"strong"})).toBeTruthy();
    expect(screen.queryByRole("button",{name:"Add reviewed source"})).toBeNull();
    expect(writes()).toHaveLength(0);
  });
});
