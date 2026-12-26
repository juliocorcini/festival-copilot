// @vitest-environment jsdom
import { render,screen,fireEvent,waitFor,cleanup } from "@testing-library/react";
import { afterEach,describe,it,expect,vi } from "vitest";
import { GuideDraftBatchEditor,parseDraftBatch,type DraftBatchCatalog } from "./GuideDraftBatchEditor";
import { adminGet,adminSend } from "./adminApi";
vi.mock("./adminApi",()=>({adminGet:vi.fn(),adminSend:vi.fn()}));
const edition="synthetic-festival";
const catalog:DraftBatchCatalog={edition,categories:[{id:"general"}],sources:{s1:{url:"https://example.com/rules"}},articles:[]};
const a={slug:"new-guide",categoryId:"general",titleEn:"New topic",titlePt:"Novo tema",summaryEn:"Summary",summaryPt:"Resumo",summaryKind:"official",actionId:"read",sourceIdsJson:'["s1"]',keywords:"guide"};
const f={id:"append_synthetic_0001",headingEn:"Rule",headingPt:"Regra",textEn:"Sample rule",textPt:"Regra de exemplo",kind:"official",sourceIdsJson:'["s1"]',verifiedAtUtc:null,validUntil:null};
const input={edition,articles:[{article:a,fragments:[f]}]};
const created={...a,revision:1,summaryStatus:"draft",sourceIdsJson:"[]",keywords:null};
const saved={...a,revision:2,summaryStatus:"draft"};
const finalCatalog:DraftBatchCatalog={...catalog,articles:[{slug:a.slug,categoryId:a.categoryId,title:{en:a.titleEn,pt:a.titlePt},summary:{en:a.summaryEn,pt:a.summaryPt},summaryKind:a.summaryKind,status:"draft",revision:3,actionId:a.actionId,keywords:a.keywords,sourceIds:["s1"],blocks:[{id:f.id,sortOrder:0,kind:f.kind,status:"review",heading:{en:f.headingEn,pt:f.headingPt},text:{en:f.textEn,pt:f.textPt},sourceIds:["s1"],verifiedAt:null,validUntil:null}]}]};
afterEach(()=>{cleanup();vi.resetAllMocks();});
function previewJson(data:unknown=input){
  render(<GuideDraftBatchEditor edition={edition} catalog={catalog} onClose={vi.fn()}/>);
  fireEvent.change(screen.getByLabelText("Paste draft batch JSON"),{target:{value:JSON.stringify(data)}});
  fireEvent.click(screen.getByRole("button",{name:"Validate and preview"}));
}
describe("reviewed draft batches",()=>{
  it("rejects existing slugs, duplicate IDs, unknown source and approval fields before writes",()=>{
    expect(()=>parseDraftBatch(JSON.stringify(input),finalCatalog,edition)).toThrow(/already exists/);
    expect(()=>parseDraftBatch(JSON.stringify({...input,articles:[{article:a,fragments:[f,f]}]}),catalog,edition)).toThrow(/duplicate/);
    expect(()=>parseDraftBatch(JSON.stringify({...input,articles:[{article:{...a,sourceIdsJson:'["bad"]'},fragments:[f]}]}),catalog,edition)).toThrow(/source/);
    expect(()=>parseDraftBatch(JSON.stringify({...input,articles:[{article:{...a,status:"approved"},fragments:[f]}]}),catalog,edition)).toThrow(/prohibited/);
    expect(()=>parseDraftBatch(JSON.stringify({...input,edition:"other"}),catalog,edition)).toThrow(/selected edition/);
    expect(adminSend).not.toHaveBeenCalled();
  });
  it("requires preview, then creates only new draft and review fragment, using CAS with readback",async()=>{
    vi.mocked(adminGet).mockResolvedValueOnce(catalog).mockResolvedValueOnce(finalCatalog);
    vi.mocked(adminSend).mockResolvedValueOnce({article:created}).mockResolvedValueOnce({article:saved}).mockResolvedValueOnce({ok:true,revision:3,replayed:false,fragment:{...f,status:"review",sortOrder:0,articleSlug:a.slug,editionSlug:edition}});
    previewJson();
    expect(screen.getByLabelText("Exact draft preview").textContent).toContain(f.textPt);
    expect(adminSend).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button",{name:"Create reviewed drafts"}));
    await waitFor(()=>expect(screen.getByLabelText("Draft batch progress").textContent).toContain("complete"));
    const {keywords,sourceIdsJson,...body}=a;
    expect(adminSend).toHaveBeenNthCalledWith(1,"/guides/"+edition+"/articles","POST",body);
    expect(adminSend).toHaveBeenNthCalledWith(2,"/guides/"+edition+"/articles/"+a.slug,"PUT",{expectedRevision:1,keywords,sourceIdsJson});
    expect(adminSend).toHaveBeenNthCalledWith(3,"/guides/"+edition+"/articles/"+a.slug+"/fragments","POST",{...f,expectedRevision:2});
    expect(adminSend).toHaveBeenCalledTimes(3);
    expect((screen.getByRole("button",{name:"Create reviewed drafts"}) as HTMLButtonElement).disabled).toBe(true);
  });
  it("preserves aliases, links, callout, validity and article source IDs in draft-only CAS metadata",async()=>{
    const target={...finalCatalog.articles[0],slug:"existing-topic",status:"approved",blocks:[]};
    const withTarget={...catalog,articles:[target]};
    const callout={kind:"official",title:{en:"Note",pt:"Nota"},text:{en:"Check the source",pt:"Confira a fonte"}};
    const extra={sourcePage:0 as const,aliases:["other title"],related:target.slug,next:null,callout,validUntil:"2099-01-01T00:00:00.000Z"};
    const {sourceIdsJson,...aWithoutJson}=a;
    const inData={edition,articles:[{article:{...aWithoutJson,sourceIds:["s1"],...extra},fragments:[f]}]};
    const metadata={sourceIdsJson,keywords:a.keywords,aliasesJson:'["other title"]',relatedSlug:target.slug,nextSlug:null,
      validUntil:extra.validUntil,calloutKind:callout.kind,calloutTitleEn:callout.title.en,calloutTitlePt:callout.title.pt,
      calloutTextEn:callout.text.en,calloutTextPt:callout.text.pt};
    vi.mocked(adminGet).mockResolvedValueOnce(withTarget).mockResolvedValueOnce({...finalCatalog,articles:[target,{...finalCatalog.articles[0],...extra}]});
    vi.mocked(adminSend).mockResolvedValueOnce({article:created}).mockResolvedValueOnce({article:{...saved,...metadata}}).mockResolvedValueOnce({ok:true,revision:3,replayed:false,fragment:{...f,status:"review",sortOrder:0,articleSlug:a.slug,editionSlug:edition}});
    render(<GuideDraftBatchEditor edition={edition} catalog={withTarget} onClose={vi.fn()}/>);
    fireEvent.change(screen.getByLabelText("Paste draft batch JSON"),{target:{value:JSON.stringify(inData)}});
    fireEvent.click(screen.getByRole("button",{name:"Validate and preview"}));
    expect(screen.getByLabelText("Exact draft preview").textContent).toContain("Confira a fonte");
    fireEvent.click(screen.getByRole("button",{name:"Create reviewed drafts"}));
    await waitFor(()=>expect(screen.getByLabelText("Draft batch progress").textContent).toContain("complete"));
    expect(adminSend).toHaveBeenNthCalledWith(2,"/guides/"+edition+"/articles/"+a.slug,"PUT",{expectedRevision:1,...metadata});
    expect(adminSend).toHaveBeenCalledTimes(3);
  });
  it("permits sibling forward links, rejects unrelated targets and unsupported sourcePage/callout kind",()=>{
    const forward={edition,articles:[{article:{...a,related:"later-topic"},fragments:[f]},{article:{...a,slug:"later-topic"},fragments:[{...f,id:"append_synthetic_0002"}]}]};
    expect(parseDraftBatch(JSON.stringify(forward),catalog,edition).articles[0].article.related).toBe("later-topic");
    expect(()=>parseDraftBatch(JSON.stringify({...input,articles:[{article:{...a,next:"unknown-topic"},fragments:[f]}]}),catalog,edition)).toThrow(/must target/);
    expect(()=>parseDraftBatch(JSON.stringify({...input,articles:[{article:{...a,sourcePage:17},fragments:[f]}]}),catalog,edition)).toThrow(/non-zero page/);
    expect(()=>parseDraftBatch(JSON.stringify({...input,articles:[{article:{...a,callout:{kind:"tip",title:{en:"Tip",pt:"Dica"},text:{en:"Text",pt:"Texto"}}},fragments:[f]}]}),catalog,edition)).toThrow(/unsupported/);
  });
  it("stops before creating if another editor created the slug after preview",async()=>{
    vi.mocked(adminGet).mockResolvedValueOnce(finalCatalog);
    previewJson();fireEvent.click(screen.getByRole("button",{name:"Create reviewed drafts"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("already exists"));
    expect(adminSend).not.toHaveBeenCalled();
  });
  it("stops on fragment conflict, reports incomplete new draft and never attempts later articles or retries",async()=>{
    vi.mocked(adminGet).mockResolvedValueOnce(catalog);
    vi.mocked(adminSend).mockResolvedValueOnce({article:created}).mockResolvedValueOnce({article:saved}).mockRejectedValueOnce(new Error("revision conflict"));
    const input2={edition,articles:[...input.articles,{article:{...a,slug:"later-topic"},fragments:[{...f,id:"append_synthetic_0002"}]}]};
    previewJson(input2);fireEvent.click(screen.getByRole("button",{name:"Create reviewed drafts"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("revision conflict"));
    expect(adminSend).toHaveBeenCalledTimes(3);
    expect(screen.getByLabelText("Draft batch progress").textContent).toContain("later-topic: pending");
    expect((screen.getByRole("button",{name:"Create reviewed drafts"}) as HTMLButtonElement).disabled).toBe(true);
    expect(adminGet).toHaveBeenCalledTimes(1);
  });
  it("rejects readback mismatch instead of treating an unverified draft as complete",async()=>{
    vi.mocked(adminGet).mockResolvedValueOnce(catalog).mockResolvedValueOnce({...finalCatalog,articles:[{...finalCatalog.articles[0],status:"approved"}]});
    vi.mocked(adminSend).mockResolvedValueOnce({article:created}).mockResolvedValueOnce({article:saved}).mockResolvedValueOnce({ok:true,revision:3,replayed:false,fragment:{...f,status:"review",sortOrder:0,articleSlug:a.slug,editionSlug:edition}});
    previewJson();fireEvent.click(screen.getByRole("button",{name:"Create reviewed drafts"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("Final readback differs"));
    expect(screen.getByLabelText("Draft batch progress").textContent).toContain("stopped");
  });
});
