import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useNavigate } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LineupScreen } from "./LineupScreen";
import { TimetableScreen } from "./TimetableScreen";
import { MyPlanScreen } from "./MyPlanScreen";
import type { LineupDto, PerformanceDto } from "../data/types";
import type { LineupState } from "../data/useLineup";
import { EMPTY_STORE, loadStore, saveStore } from "../data/localStore";

let response: LineupState;
vi.mock("../data/useLineup",()=>({useLineupLegacy:()=>response}));
vi.mock("../data/useTravelMatrix",()=>({useTravelMatrix:()=>({minutesBetween:()=>8})}));
vi.mock("../app/EditionSwitcher",()=>({EditionSwitcher:({festivalName}:{festivalName:string})=><span>{festivalName}</span>}));

const performance=(id:string,day:string,date:string,timed:boolean):PerformanceDto=>({id,sourcePerformanceId:id,name:id,day,dateLocal:date,weekendId:"w1",stageId:timed?"stage":null,startAtUtc:timed?date+"T18:00:00Z":null,endAtUtc:timed?date+"T19:00:00Z":null,isPlaceholder:false,artists:[{id,name:id,imageUrl:null}]});
function makeLineup(id:string,day:string,artist:string,timed:boolean):LineupDto{
 return {festival:{id,name:id,slug:id,timezone:"Europe/Brussels",revision:1,withTimetable:timed},weekends:[{id:"w1",name:"W1",startDate:null,endDate:null}],stages:timed?[{id:"stage",sourceStageId:"stage",name:"Mainstage",sortOrder:0}]:[],performances:[performance(artist,day,day==="FRIDAY"?"2026-07-17":"2026-07-18",timed)],hasLineup:true,hasTimetable:timed};
}
function setEdition(id:string,day:string,artist:string,timed=true){
 response={status:"ready",lineup:makeLineup(id,day,artist,timed),error:null,reload:vi.fn()};
 act(()=>saveStore({...loadStore(),onboarding:{festivalId:id,weekendIds:["w1"],dayKeys:[day],completed:true}}));
}
function UI({path}:{path:string}){
 return <MemoryRouter initialEntries={[path]}><Controls/><Routes>
  <Route path="/lineup" element={<LineupScreen/>}/>
  <Route path="/timetable" element={<TimetableScreen/>}/>
  <Route path="/plan" element={<MyPlanScreen/>}/>
  <Route path="/trip" element={<span>Trip route</span>}/>
 </Routes></MemoryRouter>
}
function Controls(){const navigate=useNavigate();return <button onClick={()=>navigate("/plan?section=trip")}>Legacy trip link</button>;}
beforeEach(()=>{localStorage.clear();sessionStorage.clear();saveStore({...EMPTY_STORE});setEdition("belgium","FRIDAY","Belgium Artist");});
describe("festival-specific music views",()=>{
 it("resets invalid day filter when switching to lineup-only Brazil and persists favorites to Brazil only",async()=>{
  const {rerender}=render(<UI path="/lineup"/>);
  fireEvent.click(screen.getByRole("button",{name:/Select day|Selecionar dia/i}));
  fireEvent.click(screen.getByRole("option",{name:/Friday|sexta/i}));
  expect(screen.getByText("Belgium Artist")).toBeInTheDocument();
  setEdition("brazil","SATURDAY","Brazil Artist",false);
  rerender(<UI path="/lineup"/>);
  expect(screen.queryByText("Belgium Artist")).not.toBeInTheDocument();
  expect(screen.getByText("Brazil Artist")).toBeInTheDocument();
  expect(screen.queryByRole("tab",{name:/Timetable|Horários/i})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:/Add Brazil Artist to favorites|Adicionar Brazil Artist aos favoritos/i}));
  expect(loadStore().favorites.brazil).toEqual(["Brazil Artist"]);
  expect(loadStore().favorites.belgium).toBeUndefined();
 });
 it("uses a valid day when timetable switches to a different edition and keeps scheduled sets visible",()=>{
  const {rerender}=render(<UI path="/timetable"/>);
  fireEvent.click(screen.getByRole("button",{name:/Select day|Selecionar dia/i}));
  fireEvent.click(screen.getByRole("option",{name:/Friday|sexta/i}));
  expect(screen.getByText("Belgium Artist")).toBeInTheDocument();
  setEdition("other","SATURDAY","Other Artist");
  rerender(<UI path="/timetable"/>);
  expect(screen.getByText("Other Artist")).toBeInTheDocument();
  expect(screen.queryByText("Belgium Artist")).not.toBeInTheDocument();
 });
 it("routes the legacy plan trip query safely on a same-route navigation",async()=>{
  const errors=vi.spyOn(console,"error");
  try {
    render(<UI path="/plan"/>);
    fireEvent.click(screen.getByText("Legacy trip link"));
    await waitFor(()=>expect(screen.getByText("Trip route")).toBeInTheDocument());
    expect(errors.mock.calls.flat().join(" ")).not.toMatch(/Rendered fewer hooks|Cannot update a component/);
  } finally { errors.mockRestore(); }
 });
});
