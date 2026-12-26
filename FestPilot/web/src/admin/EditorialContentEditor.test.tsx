// @vitest-environment jsdom
import { render,screen,fireEvent,waitFor } from "@testing-library/react";
import { afterEach,describe,it,expect,vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { EditorialContentEditor } from "./AdminGuideScreen";
import { adminSend } from "./adminApi";
vi.mock("./adminApi",()=>({adminSend:vi.fn().mockResolvedValue({ok:true})}));
const article={slug:"last-entry",category:"arrival",title:{en:"Entry",pt:"Entrada"},summary:{en:"Old EN",pt:"Antigo PT"},summaryKind:"official",status:"approved",keywords:null,action:"check",blocks:[],sourceIds:["s1"],related:null,next:null,revision:3,validUntil:null,pageContent:{en:["Old details"],pt:["Detalhes antigos"]}};
const sources={s1:{url:"https://example.com/source"},s2:{url:"https://example.com/source2"}};
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe("editorial content editor",()=>{
  it("saves changed text only at the displayed revision; no auto approval",async()=>{
    const reload=vi.fn();
    render(<EditorialContentEditor article={article} editionSlug="festival-test" sources={sources} busy={false} onReload={reload}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    fireEvent.change(screen.getByLabelText("summary En"),{target:{value:"Updated EN"}});
    fireEvent.change(screen.getByLabelText("summary Pt"),{target:{value:"Atualizado PT"}});
    fireEvent.change(screen.getByLabelText("page Content En"),{target:{value:"One\nTwo"}});
    fireEvent.change(screen.getByLabelText("page Content Pt"),{target:{value:"Um\nDois"}});
    fireEvent.click(screen.getByRole("button",{name:"Save text for review"}));
    await waitFor(()=>expect(reload).toHaveBeenCalledOnce());
    expect(adminSend).toHaveBeenCalledTimes(1);
    expect(adminSend).toHaveBeenCalledWith("/guides/festival-test/articles/last-entry","PUT",{
      expectedRevision:3,summaryEn:"Updated EN",summaryPt:"Atualizado PT",pageContentEn:'["One","Two"]',pageContentPt:'["Um","Dois"]'});
  });
  it("edits titles, article sources and related/next without changing identity or auto approving",async()=>{
    const reload=vi.fn();
    render(<EditorialContentEditor article={article} editionSlug="festival-test" sources={sources} articleOptions={[{slug:"another",title:"Another"}]} busy={false} onReload={reload}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    fireEvent.change(screen.getByLabelText("title En"),{target:{value:"New title"}});
    fireEvent.change(screen.getByLabelText("title Pt"),{target:{value:"Novo titulo"}});
    fireEvent.click(screen.getByRole("checkbox",{name:"Article sources s2"}));
    fireEvent.change(screen.getByLabelText("Related article"),{target:{value:"another"}});
    fireEvent.click(screen.getByRole("button",{name:"Save text for review"}));
    await waitFor(()=>expect(reload).toHaveBeenCalledOnce());
    expect(adminSend).toHaveBeenCalledWith("/guides/festival-test/articles/last-entry","PUT",{
      expectedRevision:3,titleEn:"New title",titlePt:"Novo titulo",sourceIdsJson:'["s1","s2"]',relatedSlug:"another",summaryEn:"Old EN"
    });
  });
  it("stages keyword and alias corrections with CAS, without changing title or fragment data",async()=>{
    const reload=vi.fn();
    render(<EditorialContentEditor article={{...article,aliases:["Old alias"]}} editionSlug="festival-test" sources={sources} busy={false} onReload={reload}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    fireEvent.change(screen.getByLabelText("Keywords"),{target:{value:"updated keywords"}});
    fireEvent.change(screen.getByLabelText("Aliases (one per line)"),{target:{value:"New alias\nOutra pergunta"}});
    fireEvent.click(screen.getByRole("button",{name:"Save text for review"}));
    await waitFor(()=>expect(reload).toHaveBeenCalledOnce());
    expect(adminSend).toHaveBeenCalledWith("/guides/festival-test/articles/last-entry","PUT",
      {expectedRevision:3,keywords:"updated keywords",aliasesJson:'["New alias","Outra pergunta"]',summaryEn:"Old EN"});
  });
  it("changes callout kind alone for review and verifies the exact returned kind",async()=>{
    const old={...article,callout:{kind:"julio",title:{en:"Safety",pt:"Segurança"},text:{en:"Advice",pt:"Dica"}}};
    const reload=vi.fn().mockResolvedValue({articles:[{...old,revision:4,status:"review",callout:{...old.callout,kind:"practical"}}]});
    render(<EditorialContentEditor article={old} editionSlug="festival-test" sources={sources} busy={false} onReload={reload}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    fireEvent.change(screen.getByLabelText("Callout kind"),{target:{value:"practical"}});
    fireEvent.click(screen.getByRole("button",{name:"Save text for review"}));
    await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("Saved for review"));
    expect(adminSend).toHaveBeenCalledTimes(1);
    expect(adminSend).toHaveBeenCalledWith("/guides/festival-test/articles/last-entry","PUT",
      {expectedRevision:3,calloutKind:"practical",summaryEn:"Old EN"});
  });
  it("preserves unclassified null and rejects a selected kind without bilingual text",()=>{
    render(<EditorialContentEditor article={article} editionSlug="festival-test" sources={sources} busy={false} onReload={vi.fn()}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    const kind=screen.getByLabelText("Callout kind") as HTMLSelectElement;
    expect(kind.value).toBe("");
    fireEvent.change(kind,{target:{value:"practical"}});
    expect((screen.getByRole("button",{name:"Save text for review"}) as HTMLButtonElement).disabled).toBe(true);
    expect(adminSend).not.toHaveBeenCalled();
  });
  it("does not report success if the callout kind readback still disagrees",async()=>{
    const old={...article,callout:{kind:"julio",title:{en:"Safety",pt:"Segurança"},text:{en:"Advice",pt:"Dica"}}};
    const reload=vi.fn().mockResolvedValue({articles:[{...old,revision:4,status:"review"}]});
    render(<EditorialContentEditor article={old} editionSlug="festival-test" sources={sources} busy={false} onReload={reload}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    fireEvent.change(screen.getByLabelText("Callout kind"),{target:{value:"practical"}});
    fireEvent.click(screen.getByRole("button",{name:"Save text for review"}));
    await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("fresh revision not verified"));
  });
  it("clears classification as null and accepts backend default tip readback",async()=>{
    const old={...article,callout:{kind:"julio",title:{en:"Safety",pt:"Segurança"},text:{en:"Advice",pt:"Dica"}}};
    const reload=vi.fn().mockResolvedValue({articles:[{...old,revision:4,status:"review",callout:{...old.callout,kind:"tip"}}]});
    render(<EditorialContentEditor article={old} editionSlug="festival-test" sources={sources} busy={false} onReload={reload}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    fireEvent.change(screen.getByLabelText("Callout kind"),{target:{value:""}});
    fireEvent.click(screen.getByRole("button",{name:"Save text for review"}));
    await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("Saved for review"));
    expect(adminSend).toHaveBeenCalledTimes(1);
    expect(adminSend).toHaveBeenCalledWith("/guides/festival-test/articles/last-entry","PUT",
      {expectedRevision:3,calloutKind:null,summaryEn:"Old EN"});
  });
  it("edits precisely one existing fragment at original sort order, without replacing siblings",async()=>{
    const withBlocks={...article,blocks:[
      {id:"f1",sortOrder:4,kind:"official",status:"approved",heading:{en:"Old heading",pt:"Titulo antigo"},text:{en:"Wrong",pt:"Errado"},sourceIds:["s1"],validUntil:"2027-05-01",verifiedAt:"2026-12-01"},
      {id:"f2",sortOrder:7,kind:"practical",status:"approved",text:{en:"Keep",pt:"Preservar"},sourceIds:[]}
    ]};
    const reload=vi.fn();
    render(<EditorialContentEditor article={withBlocks} editionSlug="festival-test" sources={sources} busy={false} onReload={reload}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    fireEvent.click(screen.getByRole("button",{name:"Edit fragment #4"}));
    fireEvent.change(screen.getByLabelText("Existing text En"),{target:{value:"Correct"}});
    fireEvent.change(screen.getByLabelText("Existing text Pt"),{target:{value:"Correto"}});
    fireEvent.click(screen.getByRole("button",{name:"Save existing fragment for review"}));
    await waitFor(()=>expect(reload).toHaveBeenCalledOnce());
    expect(adminSend).toHaveBeenCalledTimes(1);
    expect(adminSend).toHaveBeenCalledWith("/guides/festival-test/articles/last-entry/fragments/4","PUT",
      {expectedRevision:3,textEn:"Correct",textPt:"Correto"});
    expect((screen.getByRole("button",{name:"Edit fragment #7"}) as HTMLButtonElement).disabled).toBe(true);
  });
  it("locks stale revision after conflict and never retries automatically",async()=>{
    vi.mocked(adminSend).mockRejectedValueOnce(new Error("revision conflict"));
    const reload=vi.fn();
    render(<EditorialContentEditor article={article} editionSlug="festival-test" sources={sources} busy={false} onReload={reload}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    fireEvent.change(screen.getByLabelText("title En"),{target:{value:"New"}});
    fireEvent.click(screen.getByRole("button",{name:"Save text for review"}));
    await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("revision conflict"));
    expect(adminSend).toHaveBeenCalledTimes(1);expect(reload).not.toHaveBeenCalled();
    expect((screen.getByRole("button",{name:"Save text for review"}) as HTMLButtonElement).disabled).toBe(true);
  });
  it("requires bilingual content and official source before append",async()=>{
    const reload=vi.fn();
    render(<EditorialContentEditor article={article} editionSlug="festival-test" sources={sources} busy={false} onReload={reload}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    const add=screen.getByRole("button",{name:"Add fragment for review"}) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("text En"),{target:{value:"New EN"}});
    fireEvent.change(screen.getByLabelText("text Pt"),{target:{value:"Novo PT"}});
    expect(add.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox",{name:"New fragment sources s1"}));
    expect(add.disabled).toBe(false);
    fireEvent.click(add);
    await waitFor(()=>expect(reload).toHaveBeenCalledOnce());
    expect(adminSend).toHaveBeenCalledWith("/guides/festival-test/articles/last-entry/fragments","POST",expect.objectContaining({expectedRevision:3,id:expect.stringMatching(/^append_/),kind:"official",sourceIdsJson:'["s1"]'}));
  });
});
