import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AdminMapEditorScreen } from "./AdminMapEditorScreen";
import { fetchFestivalMap, fetchLineupDashboard, saveFestivalMap } from "./adminApi";
vi.mock("./adminApi", () => ({ AdminError: class extends Error {}, fetchFestivalMap: vi.fn(), fetchLineupDashboard: vi.fn(), saveFestivalMap: vi.fn(), uploadMapAsset: vi.fn() }));
const transform = { festival:"test-fest", venue:"Test venue", canvas:{width:100,height:100}, bbox:{west:0,east:1,south:0,north:1}, affine:{a:100,b:0,c:0,d:0,e:100,f:0}, source:"test", stages:[{name:"MAIN",lng:0.5,lat:0.5,matched:true}], controlPoints:[{id:"a",x:0,y:0,lng:0,lat:0},{id:"b",x:100,y:0,lng:1,lat:0},{id:"c",x:0,y:100,lng:0,lat:1}] };
const currentMap = { festivalId:"f1", assetSlug:"test-fest", baseNightUrl:"/maps/test.webp",baseDayUrl:"/maps/test.webp", revision:5, transform };
function mount(){ return render(<MemoryRouter initialEntries={["/admin/festivals/f1/map"]}><Routes><Route path="/admin/festivals/:id/map" element={<AdminMapEditorScreen />} /></Routes></MemoryRouter>); }
beforeEach(()=>{vi.resetAllMocks();vi.mocked(fetchFestivalMap).mockResolvedValue({map:currentMap});vi.mocked(fetchLineupDashboard).mockResolvedValue({festival:{name:"Festival",slug:"test-fest"},stages:[{name:"MAIN"}]} as never);vi.mocked(saveFestivalMap).mockResolvedValue({ok:true,revision:6});vi.stubGlobal("confirm",vi.fn(()=>true));});
afterEach(()=>vi.unstubAllGlobals());
describe("admin map editor with synthetic data",()=>{
  it("accepts explicit zero GCP coordinates, saves stage edits with CAS and reopens them",async()=>{
    const first=mount();const fit=await screen.findByRole("button",{name:/fit affine/i});expect(fit).toBeEnabled();fireEvent.click(fit);
    const card=first.container.querySelector(".map-editor-stage-coords") as HTMLElement;
    const [lng,lat]=within(card).getAllByRole("spinbutton");fireEvent.change(lng!,{target:{value:"0.25"}});fireEvent.change(lat!,{target:{value:"0.75"}});
    fireEvent.click(screen.getByRole("button",{name:/save map/i}));await waitFor(()=>expect(saveFestivalMap).toHaveBeenCalled());
    const input=vi.mocked(saveFestivalMap).mock.calls[0]![1];expect(input.expectedRevision).toBe(5);expect(input.transform.controlPoints?.[0]).toMatchObject({lng:0,lat:0});expect(input.transform.stages[0]).toMatchObject({lng:0.25,lat:0.75});
    first.unmount();vi.mocked(fetchFestivalMap).mockResolvedValue({map:{...currentMap,revision:6,transform:input.transform}});const second=mount();await screen.findByRole("button",{name:/fit affine/i});const coords=within(second.container.querySelector(".map-editor-stage-coords") as HTMLElement).getAllByRole("spinbutton");expect(coords[0]).toHaveValue(0.25);expect(coords[1]).toHaveValue(0.75);
  });
  it("does not allow fitting collinear control points",async()=>{
    vi.mocked(fetchFestivalMap).mockResolvedValue({map:{...currentMap,transform:{...transform,controlPoints:[{id:"a",x:0,y:0,lng:0,lat:0},{id:"b",x:50,y:50,lng:1,lat:1},{id:"c",x:100,y:100,lng:2,lat:2}]}}});mount();const fit=await screen.findByRole("button",{name:/fit affine/i});expect(fit).toBeDisabled();
  });
});
