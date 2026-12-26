// @vitest-environment jsdom
import { render,screen,fireEvent,waitFor } from "@testing-library/react";
import { afterEach,describe,it,expect,vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { EditorialContentEditor } from "./AdminGuideScreen";
import { adminSend } from "./adminApi";
vi.mock("./adminApi",()=>({adminSend:vi.fn().mockResolvedValue({ok:true})}));
const article={slug:"last-entry",category:"arrival",title:{en:"Entry",pt:"Entrada"},summary:{en:"Old EN",pt:"Antigo PT"},summaryKind:"official",status:"approved",keywords:null,action:"check",blocks:[],sourceIds:["s1"],related:null,next:null,revision:3,validUntil:null,pageContent:{en:["Old details"],pt:["Detalhes antigos"]}};
const sources={s1:{url:"https://example.com/source"}};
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
  it("requires bilingual content and official source before append",async()=>{
    const reload=vi.fn();
    render(<EditorialContentEditor article={article} editionSlug="festival-test" sources={sources} busy={false} onReload={reload}/>);
    fireEvent.click(screen.getByRole("button",{name:/Edit article text/}));
    const add=screen.getByRole("button",{name:"Add fragment for review"}) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("text En"),{target:{value:"New EN"}});
    fireEvent.change(screen.getByLabelText("text Pt"),{target:{value:"Novo PT"}});
    expect(add.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(add.disabled).toBe(false);
    fireEvent.click(add);
    await waitFor(()=>expect(reload).toHaveBeenCalledOnce());
    expect(adminSend).toHaveBeenCalledWith("/guides/festival-test/articles/last-entry/fragments","POST",expect.objectContaining({expectedRevision:3,id:expect.stringMatching(/^append_/),kind:"official",sourceIdsJson:'["s1"]'}));
  });
});
