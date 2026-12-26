import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useNavigate } from "react-router-dom";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { LockInScreen } from "./LockInScreen";
import type { LineupDto, PerformanceDto } from "../../data/types";
import type { LineupState } from "../../data/useLineup";
import { EMPTY_STORE, loadStore, saveStore, planKey } from "../../data/localStore";

let response: LineupState;
vi.mock("../../data/useLineup", () => ({ useLineupLegacy: () => response }));
vi.mock("../../data/useTravelMatrix", () => ({ useTravelMatrix: () => ({ minutesBetween: () => 8 }) }));

const performance = (id: string, day: string, date: string): PerformanceDto => ({
  id, sourcePerformanceId: id, name: id, day, dateLocal: date, weekendId: "w1", stageId: "s1",
  startAtUtc: date + "T18:00:00Z", endAtUtc: date + "T19:00:00Z", isPlaceholder: false,
  artists: [{id, name:id, imageUrl:null}],
});
function lineup(festivalId="belgium"): LineupDto {
  return {
    festival: {id:festivalId, name:festivalId, slug:festivalId, timezone:"Europe/Brussels", revision:1, withTimetable:true},
    weekends:[{id:"w1",name:"Weekend 1",startDate:null,endDate:null}],
    stages:[{id:"s1",name:"Mainstage",sourceStageId:"s1",sortOrder:0}],
    performances:[performance("Friday Artist","FRIDAY","2026-07-17"), performance("Saturday Artist","SATURDAY","2026-07-18")],
    hasLineup:true, hasTimetable:true,
  };
}
function Harness() {
  const navigate=useNavigate();
  return <><button onClick={()=>navigate("/lockin?day=SATURDAY")}>Switch day</button>
    <Routes><Route path="/lockin" element={<LockInScreen/>}/><Route path="/lineup" element={<div>Lineup route</div>}/></Routes></>;
}
function renderScreen(path="/lockin?day=FRIDAY") {
 return render(<MemoryRouter initialEntries={[path]}><Harness /></MemoryRouter>);
}
beforeEach(()=>{
  localStorage.clear();
  response={status:"ready",lineup:lineup(),error:null,reload:vi.fn()};
  saveStore({...EMPTY_STORE, onboarding:{festivalId:"belgium",weekendIds:["w1"],dayKeys:["FRIDAY","SATURDAY"],completed:true},favorites:{belgium:["Friday Artist"]}});
});
describe("LockIn scope", ()=>{
  it("never copies a completed Friday resolver to Saturday without favorites",async()=>{
    renderScreen();
    await waitFor(()=>expect(loadStore().plans[planKey("belgium","FRIDAY")]?.slots[0]?.label).toBe("Friday Artist"));
    fireEvent.click(screen.getByText("Switch day"));
    await screen.findByText(/No favorites yet|Nenhum favorito ainda/i);
    expect(loadStore().plans[planKey("belgium","SATURDAY")]).toBeUndefined();
    expect(loadStore().plans[planKey("belgium","FRIDAY")]?.slots[0]?.label).toBe("Friday Artist");
  });
  it("does not retain the completed resolver across editions sharing the same day key",async()=>{
    const {rerender}=renderScreen();
    await waitFor(()=>expect(loadStore().plans[planKey("belgium","FRIDAY")]?.slots[0]?.label).toBe("Friday Artist"));
    const other=lineup("other");
    other.performances=[performance("Other Artist","FRIDAY","2026-09-18")];
    response={status:"ready",lineup:other,error:null,reload:vi.fn()};
    act(()=>saveStore({...loadStore(),onboarding:{festivalId:"other",weekendIds:["w1"],dayKeys:["FRIDAY"],completed:true},favorites:{...loadStore().favorites,other:["Other Artist"]}}));
    rerender(<MemoryRouter initialEntries={["/lockin?day=FRIDAY"]}><Harness /></MemoryRouter>);
    await waitFor(()=>expect(loadStore().plans[planKey("other","FRIDAY")]?.slots[0]?.label).toBe("Other Artist"));
    expect(loadStore().plans[planKey("belgium","FRIDAY")]?.slots[0]?.label).toBe("Friday Artist");
  });
  it("shows fetch failure and an actionable retry instead of indefinite loading",()=>{
    response={status:"error",lineup:null,error:"Network disconnected",reload:vi.fn()};
    renderScreen();
    expect(screen.getByRole("alert")).toHaveTextContent("Network disconnected");
    fireEvent.click(screen.getByRole("button",{name:/Try again|Tentar novamente/i}));
    expect(response.reload).toHaveBeenCalledOnce();
  });
  it("redirects a lineup-only Brazil deep link without writing any plan",async()=>{
    const brazil=lineup("brazil");
    brazil.hasTimetable=false;brazil.festival.withTimetable=false;
    brazil.performances=brazil.performances.map(p=>({...p,startAtUtc:null,endAtUtc:null,stageId:null}));
    response={status:"ready",lineup:brazil,error:null,reload:vi.fn()};
    saveStore({...EMPTY_STORE,onboarding:{festivalId:"brazil",weekendIds:["w1"],dayKeys:["FRIDAY"],completed:true},favorites:{brazil:["Friday Artist"]}});
    renderScreen();
    await screen.findByText("Lineup route");
    expect(loadStore().plans).toEqual({});
  });
});
