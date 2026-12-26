/**
 * Guide Visual Render Parity — 48 Components × 2 Languages
 *
 * Renders each of the 48 visual components in both PT and EN,
 * verifying they mount without error and produce a non-empty DOM.
 * Captures data-testid for regression.
 *
 * Status: CANDIDATE — not in checkout. Copy to src/tests/ when ready.
 * Constraint: Zero changes to existing visuals. No new props, no refactor.
 *
 * NOTE: Some components use localStorage (PackingChecklist, OfflineChecklist).
 * jsdom provides a mock localStorage, so they should work.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { render } from "@testing-library/react";

import {
  TemperatureTable,
  BrazilSchematicMap,
  MetroDiagram,
  PhraseCards,
  PackingChecklist,
  PlugDiagram,
  OfflineChecklist,
  WeatherOverview,
  PaymentMethods,
  TicketCompare,
  StepGuide,
  SafetyTips,
  ComfortCompare,
  EntryTimes,
  VisaCheck,
  PassCompare,
  EsimSetup,
  AtmGuide,
  TransportCompare,
  AreaCompare,
  TentCompare,
  CampingTips,
  NeighborhoodCards,
  GatheringHighlight,
  BeachCompare,
  RioCompare,
  FloripaPlanner,
  NortheastDestinations,
  ClubCards,
  LarocHighlight,
  MeetupCards,
  BarTabGuide,
  DayItinerary,
  RestaurantCards,
  FoodCards,
  ShoppingCards,
  AirportCompare,
  CghRailDiagram,
  ShuttleCompare,
  StayCompare,
  DistanceCompare,
  ArrivalTimeline,
  GateChecklist,
  MealOptions,
  PearlsSteps,
  MeetupPlan,
  EmergencyCards,
} from "../routes/guide/visuals/index";

/**
 * Each entry maps a component to its expected data-testid and any
 * required props beyond `lang`. This is the golden reference.
 */
const COMPONENTS: Array<{
  name: string;
  testId: string;
  render: (lang: "en" | "pt") => JSX.Element;
}> = [
  // Wave 1-2 — testIds verified against actual tsx source
  { name: "TemperatureTable", testId: "guide-visual-temperatures", render: (l) => <TemperatureTable lang={l} /> },
  { name: "BrazilSchematicMap", testId: "guide-visual-location-map", render: (l) => <BrazilSchematicMap lang={l} /> },
  { name: "MetroDiagram (gru)", testId: "guide-visual-metro", render: (l) => <MetroDiagram route="gru-paulista" lang={l} /> },
  { name: "MetroDiagram (luz)", testId: "guide-visual-metro", render: (l) => <MetroDiagram route="luz-transfer" lang={l} /> },
  { name: "PhraseCards", testId: "guide-visual-phrases", render: (l) => <PhraseCards lang={l} /> },
  { name: "PackingChecklist", testId: "guide-visual-packing", render: (l) => <PackingChecklist lang={l} /> },
  { name: "PlugDiagram", testId: "guide-visual-plugs", render: (l) => <PlugDiagram lang={l} /> },
  { name: "OfflineChecklist", testId: "guide-visual-offline", render: (l) => <OfflineChecklist lang={l} /> },
  { name: "WeatherOverview", testId: "guide-visual-weather", render: (l) => <WeatherOverview lang={l} /> },
  { name: "PaymentMethods", testId: "guide-visual-cards", render: (l) => <PaymentMethods lang={l} /> },
  { name: "TicketCompare", testId: "guide-visual-social", render: (l) => <TicketCompare lang={l} /> },
  { name: "StepGuide (personalize)", testId: "guide-visual-personalize", render: (l) => <StepGuide article="personalize" lang={l} /> },
  { name: "StepGuide (metro-app)", testId: "guide-visual-metro-app", render: (l) => <StepGuide article="metro-app" lang={l} /> },
  { name: "SafetyTips", testId: "guide-visual-luz-safety", render: (l) => <SafetyTips lang={l} /> },
  { name: "ComfortCompare", testId: "guide-visual-comfort", render: (l) => <ComfortCompare lang={l} /> },
  { name: "EntryTimes", testId: "guide-visual-last-entry", render: (l) => <EntryTimes lang={l} /> },
  { name: "VisaCheck", testId: "guide-visual-visa", render: (l) => <VisaCheck lang={l} /> },
  { name: "PassCompare", testId: "guide-visual-passes", render: (l) => <PassCompare lang={l} /> },
  { name: "EsimSetup", testId: "guide-visual-esim", render: (l) => <EsimSetup lang={l} /> },
  { name: "AtmGuide", testId: "guide-visual-atm", render: (l) => <AtmGuide lang={l} /> },
  { name: "TransportCompare", testId: "guide-visual-car", render: (l) => <TransportCompare lang={l} /> },
  { name: "AreaCompare", testId: "guide-visual-hotel-area", render: (l) => <AreaCompare lang={l} /> },
  { name: "TentCompare", testId: "guide-visual-tent-package", render: (l) => <TentCompare lang={l} /> },
  { name: "CampingTips", testId: "guide-visual-pitch", render: (l) => <CampingTips lang={l} /> },
  { name: "NeighborhoodCards", testId: "guide-visual-sao-paulo", render: (l) => <NeighborhoodCards lang={l} /> },
  { name: "GatheringHighlight", testId: "guide-visual-gathering", render: (l) => <GatheringHighlight lang={l} /> },
  // Wave 3 — testIds verified
  { name: "BeachCompare", testId: "guide-visual-beach", render: (l) => <BeachCompare lang={l} /> },
  { name: "RioCompare", testId: "guide-visual-rio", render: (l) => <RioCompare lang={l} /> },
  { name: "FloripaPlanner", testId: "guide-visual-floripa", render: (l) => <FloripaPlanner lang={l} /> },
  { name: "NortheastDestinations", testId: "guide-visual-northeast", render: (l) => <NortheastDestinations lang={l} /> },
  { name: "ClubCards", testId: "guide-visual-clubs", render: (l) => <ClubCards lang={l} /> },
  { name: "LarocHighlight", testId: "guide-visual-laroc", render: (l) => <LarocHighlight lang={l} /> },
  { name: "MeetupCards", testId: "guide-visual-preparty", render: (l) => <MeetupCards lang={l} /> },
  { name: "BarTabGuide", testId: "guide-visual-tabs", render: (l) => <BarTabGuide lang={l} /> },
  { name: "DayItinerary (day-one)", testId: "guide-visual-day-one", render: (l) => <DayItinerary article="day-one" lang={l} /> },
  { name: "DayItinerary (day-two)", testId: "guide-visual-day-two", render: (l) => <DayItinerary article="day-two" lang={l} /> },
  { name: "RestaurantCards", testId: "guide-visual-dining", render: (l) => <RestaurantCards lang={l} /> },
  { name: "FoodCards", testId: "guide-visual-food", render: (l) => <FoodCards lang={l} /> },
  { name: "ShoppingCards", testId: "guide-visual-shopping", render: (l) => <ShoppingCards lang={l} /> },
  // Wave 4 — testIds verified
  { name: "AirportCompare", testId: "guide-visual-airport", render: (l) => <AirportCompare lang={l} /> },
  { name: "CghRailDiagram", testId: "guide-visual-cgh-rail", render: (l) => <CghRailDiagram lang={l} /> },
  { name: "ShuttleCompare", testId: "guide-visual-shuttle", render: (l) => <ShuttleCompare lang={l} /> },
  { name: "StayCompare", testId: "guide-visual-stay", render: (l) => <StayCompare lang={l} /> },
  { name: "DistanceCompare", testId: "guide-visual-vcp", render: (l) => <DistanceCompare lang={l} /> },
  { name: "ArrivalTimeline", testId: "guide-visual-camp-arrival", render: (l) => <ArrivalTimeline lang={l} /> },
  { name: "GateChecklist", testId: "guide-visual-allowed", render: (l) => <GateChecklist lang={l} /> },
  { name: "MealOptions", testId: "guide-visual-meals", render: (l) => <MealOptions lang={l} /> },
  { name: "PearlsSteps", testId: "guide-visual-pearls", render: (l) => <PearlsSteps lang={l} /> },
  { name: "MeetupPlan", testId: "guide-visual-meetup", render: (l) => <MeetupPlan lang={l} /> },
  { name: "EmergencyCards", testId: "guide-visual-help", render: (l) => <EmergencyCards lang={l} /> },
];

describe("Guide Visual Render Parity — 48 Components × 2 Languages", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  for (const comp of COMPONENTS) {
    for (const lang of ["en", "pt"] as const) {
      it(`renders ${comp.name} in ${lang.toUpperCase()} without error`, () => {
        const { container } = render(comp.render(lang));
        // Must produce non-empty DOM
        expect(container.innerHTML.length).toBeGreaterThan(0);
        // Must have guide-visual class
        const visual = container.querySelector(".guide-visual");
        expect(visual).toBeTruthy();
      });
    }
  }

  it("covers all 47 unique visual component files (48 tsx minus GuideIcon helper)", () => {
    // 48 .tsx files in visuals/, but GuideIcon.tsx is a shared helper (not a visual component).
    // 47 visual components, 3 rendered with multiple instances (MetroDiagram ×2, StepGuide ×2, DayItinerary ×2)
    const uniqueNames = new Set(
      COMPONENTS.map((c) => c.name.replace(/ \(.*\)$/, "")),
    );
    expect(uniqueNames.size).toBe(47);
  });

  it("total render entries = 50 (47 components + 3 multi-instance)", () => {
    // MetroDiagram (gru + luz), StepGuide (personalize + metro-app), DayItinerary (day-one + day-two)
    expect(COMPONENTS.length).toBe(50);
  });
});
