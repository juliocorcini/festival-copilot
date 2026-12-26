import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useEditionGroups } from "./editionGroups";
import type { GroupDto } from "./types";

let edition: string|null = "edition-a";
const group=(id:string,festivalId:string):GroupDto=>({id,festivalId,name:id,emoji:null,createdByUserId:"me",memberCount:2,role:"owner",inviteToken:null});
let groups=[group("a1","edition-a"),group("a2","edition-a"),group("b1","edition-b"),group("b2","edition-b")];
let status:"loading"|"ready"|"error"="ready";
vi.mock("./groups",()=>({useMyGroups:()=>({groups,status,reload:vi.fn()})}));
vi.mock("./useLineup",()=>({useResolvedFestivalId:()=>edition}));

beforeEach(()=>{localStorage.clear();edition="edition-a";status="ready";groups=[group("a1","edition-a"),group("a2","edition-a"),group("b1","edition-b"),group("b2","edition-b")];});
describe("shared active squad by festival",()=>{
 it("remembers different squads for A/B and synchronizes other mounted consumers",()=>{
  const first=renderHook(()=>useEditionGroups());
  const second=renderHook(()=>useEditionGroups());
  expect(first.result.current.groups.map(g=>g.id)).toEqual(["a1","a2"]);
  act(()=>first.result.current.select("a2"));
  expect(first.result.current.active?.id).toBe("a2");
  expect(second.result.current.active?.id).toBe("a2");
  edition="edition-b";first.rerender();second.rerender();
  expect(first.result.current.active?.id).toBe("b1");
  act(()=>second.result.current.select("b2"));
  expect(first.result.current.active?.id).toBe("b2");
  edition="edition-a";first.rerender();second.rerender();
  expect(first.result.current.active?.id).toBe("a2");
  edition="edition-b";first.rerender();second.rerender();
  expect(first.result.current.active?.id).toBe("b2");
  expect(localStorage.getItem("fp.activeGroup.v2:edition-a")).toBe("a2");
 });
 it("does not take a legacy selection from the wrong festival and hides missing/failed membership",()=>{
  edition="edition-other";groups=[group("o1","edition-other"),group("a1","edition-a")];
  localStorage.setItem("fp.activeGroup.v1","a1");
  const {result,rerender}=renderHook(()=>useEditionGroups());
  expect(result.current.active?.id).toBe("o1");
  act(()=>result.current.select("a1"));
  expect(result.current.active?.id).toBe("o1");
  status="error";rerender();expect(result.current.active).toBeNull();
  status="ready";groups=[];rerender();expect(result.current.active).toBeNull();
  edition=null;rerender();expect(result.current.groups).toEqual([]);
 });
});
