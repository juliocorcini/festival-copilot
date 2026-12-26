// @vitest-environment jsdom
import { render,screen,within,cleanup } from "@testing-library/react";
import { afterEach,describe,it,expect } from "vitest";
import { ReviewedFaqBlocks, reviewedFaqLayout, REVIEWED_FAQ_LAYOUTS } from "./ReviewedFaqBlocks";
import { GUIDE_ICON_PATHS } from "./guide-icon-paths";
import { VISUAL_SLUGS } from "./index";
import { chapterForSlug } from "../../../domain/journeyChapters";
const edition="tomorrowland-brasil-2027";
const blocks=[
  {heading:{en:"First source heading",pt:"Primeiro título"},text:{en:"Original text, not inferred.",pt:"Texto original, sem inferência."}},
  {heading:{en:"Second source heading",pt:"Segundo título"},text:{en:"Second fact and caveat.",pt:"Segundo fato e ressalva."}},
  {text:{en:"Unheaded block.",pt:"Bloco sem título."}},
];
const canonical=[
  "sp-historic-centre-safety","metro-how-to","brazil-voltage","pix-traveler","festival-ride-back","lost-belongings",
  "festival-medical-help","brazil-emergency-numbers","festival-shuttle-stops","dreamville-shuttle","ticket-checkout",
  "no1-ticket","festival-mobile-signal","itu-rain","vcp-to-sao-paulo","ticket-waiting-list","festival-entry-id",
  "camp-first-hour","pearls-topup","pearls-balance-problem","festival-consent-respect","sp-beach-water-safety","ilhabela-ferry",
];
afterEach(cleanup);
describe("reviewed independent FAQ presentation",()=>{
  it("covers exactly the 23 requested slugs without collision with previous hardcoded visuals or missing journey chapters",()=>{
    expect(Object.keys(REVIEWED_FAQ_LAYOUTS).sort()).toEqual(canonical.sort());
    for(const slug of canonical) {
      const layout=reviewedFaqLayout(edition,{slug,blocks});
      expect(layout).toBeDefined();
      expect(GUIDE_ICON_PATHS[layout!.icon]).toBeDefined();
      expect(VISUAL_SLUGS.has(slug)).toBe(false);
      expect(chapterForSlug(slug)).toBeDefined();
    }
  });
  it.each(["tomorrowland-brasil-2028","tomorrowland-belgium-2026","another-edition"])("does not inherit layouts in %s",other=>{
    expect(reviewedFaqLayout(other,{slug:"metro-how-to",blocks})).toBeUndefined();
  });
  it("does not override a real template or render for an empty/unknown article",()=>{
    expect(reviewedFaqLayout(edition,{slug:"metro-how-to",blocks,templateType:"checklist",templatePayload:"{}"})).toBeUndefined();
    expect(reviewedFaqLayout(edition,{slug:"metro-how-to",blocks:[]})).toBeUndefined();
    expect(reviewedFaqLayout(edition,{slug:"toString",blocks})).toBeUndefined();
  });
  it.each(["en","pt"] as const)("renders complete source blocks exactly once in original order (%s)",lang=>{
    const {container}=render(<ReviewedFaqBlocks lang={lang} blocks={blocks} layout={REVIEWED_FAQ_LAYOUTS["metro-how-to"]}/>);
    const list=screen.getByRole("list");
    expect(list.tagName).toBe("OL");
    const items=within(list).getAllByRole("listitem");
    expect(items).toHaveLength(blocks.length);
    blocks.forEach((b,i)=>{
      expect(within(items[i]).getByText(b.text[lang])).toBeTruthy();
      expect(screen.getAllByText(b.text[lang])).toHaveLength(1);
      if(b.heading) expect(within(items[i]).getByRole("heading",{level:2}).textContent).toBe(b.heading[lang]);
    });
    expect(container.querySelectorAll("img")).toHaveLength(0);
    expect(container.querySelectorAll("button,input,a")).toHaveLength(0);
  });
  it("does not add a synthetic sequence to safety or emergency advice",()=>{
    render(<ReviewedFaqBlocks lang="pt" blocks={blocks} layout={REVIEWED_FAQ_LAYOUTS["brazil-emergency-numbers"]}/>);
    expect(screen.getByRole("list").tagName).toBe("UL");
    expect(screen.getByTestId("reviewed-faq-blocks").getAttribute("data-layout")).toBe("emergency");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });
  it("keeps missing Portuguese text accessible via the existing English fallback",()=>{
    render(<ReviewedFaqBlocks lang="pt" blocks={[{heading:{en:"English heading",pt:""},text:{en:"English content",pt:""}}]} layout={REVIEWED_FAQ_LAYOUTS["pix-traveler"]}/>);
    expect(screen.getByText("English heading")).toBeTruthy();
    expect(screen.getByText("English content")).toBeTruthy();
  });
});
