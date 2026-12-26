import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GlobalPingBanner } from "./GlobalPingBanner";
import { api } from "../data/api";
import type { GroupDto, GroupPresenceDto } from "../data/types";

let edition="a";
const group=(id:string,festivalId:string):GroupDto=>({id,festivalId,name:id,emoji:null,createdByUserId:"me",memberCount:2,role:"owner",inviteToken:null});
let groups=[group("ga","a"),group("gb","b")];
vi.mock("../data/groups",()=>({useMyGroups:()=>({groups,status:"ready",reload:vi.fn()})}));
vi.mock("../data/useLineup",()=>({useResolvedFestivalId:()=>edition}));
vi.mock("../data/identity",()=>({useIdentity:()=>({user:{id:"me"},hasProfile:true})}));
vi.mock("../data/api",()=>({api:{getGroupPresence:vi.fn(),listSafetyPoints:vi.fn()}}));
const roster=(id:string,fromName:string):GroupPresenceDto=>({
 groupId:id, memberCount:2,liveCount:0,members:[],precise:[],me:{shareMode:"stage",live:false,liveSecondsLeft:null},
 inbox:[{id:"ping-"+id,fromUserId:"friend",fromName,kind:"locate",createdAtUtc:new Date().toISOString()}],
});
function Location(){const l=useLocation();return <span>{l.pathname}</span>;}
function UI(){return <MemoryRouter><GlobalPingBanner/><Location/></MemoryRouter>}
beforeEach(()=>{
 localStorage.clear();edition="a";groups=[group("ga","a"),group("gb","b")];vi.resetAllMocks();
 vi.mocked(api.getGroupPresence).mockImplementation(async id=>roster(id,id==="ga"?"Alice":"Bob"));
 vi.mocked(api.listSafetyPoints).mockResolvedValue([]);
});
describe("global squad ping edition/group scope",()=>{
 it("polls the current edition, not the first group in the account",async()=>{
  edition="b";
  render(<UI/>);
  await waitFor(()=>expect(api.getGroupPresence).toHaveBeenCalledWith("gb",expect.any(AbortSignal)));
  expect(screen.getByText(/Bob asked|Bob perguntou/)).toBeInTheDocument();
  expect(api.getGroupPresence).not.toHaveBeenCalledWith("ga",expect.any(AbortSignal));
 });
 it("drops an old alert and routes the new alert to its own group after edition switch",async()=>{
  const {rerender}=render(<UI/>);
  await screen.findByText(/Alice asked|Alice perguntou/);
  edition="b";
  rerender(<UI/>);
  expect(screen.queryByText(/Alice asked|Alice perguntou/)).not.toBeInTheDocument();
  await screen.findByText(/Bob asked|Bob perguntou/);
  fireEvent.click(screen.getByText(/Bob asked|Bob perguntou/));
  expect(screen.getByText("/squad/gb/where")).toBeInTheDocument();
 });
 it("ignores late response from previous edition",async()=>{
  let resolve!: (r:GroupPresenceDto)=>void;
  vi.mocked(api.getGroupPresence).mockImplementation(id=>id==="ga"?new Promise(r=>resolve=r):Promise.resolve(roster("gb","Bob")));
  const {rerender}=render(<UI/>);
  edition="b";
  rerender(<UI/>);
  await screen.findByText(/Bob asked|Bob perguntou/);
  await act(async()=>resolve(roster("ga","Alice")));
  expect(screen.queryByText(/Alice asked|Alice perguntou/)).not.toBeInTheDocument();
  expect(screen.getByText(/Bob asked|Bob perguntou/)).toBeInTheDocument();
 });
});
