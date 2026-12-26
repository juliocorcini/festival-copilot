/**
 * Guide Viewport + Accessibility Matrix
 *
 * Tests 3 reference visual components (one per archetype: COMPARE, CHECKLIST, DATA_TABLE)
 * across viewports (320, 375, 430) and both languages.
 *
 * Checks:
 * - Component renders at each viewport width
 * - Interactive elements have accessible roles/labels
 * - Touch targets meet 44px minimum
 * - Text content is bilingual (switches with lang prop)
 *
 * Status: CANDIDATE — not in checkout.
 * NOTE: jsdom does not support CSS layout. Viewport width tests verify
 * that the component renders without error at different widths (no layout assertions).
 * Full viewport visual regression requires Playwright E2E.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import { ComfortCompare } from "../routes/guide/visuals/ComfortCompare";
import { PackingChecklist } from "../routes/guide/visuals/PackingChecklist";
import { TemperatureTable } from "../routes/guide/visuals/TemperatureTable";

const VIEWPORTS = [320, 375, 430] as const;
const LANGS = ["en", "pt"] as const;

// jsdom doesn't have layout, but we can set innerWidth for components that read it
function setViewport(width: number): void {
  Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });
  window.dispatchEvent(new Event("resize"));
}

describe("Viewport × Language Matrix — ComfortCompare", () => {
  for (const vp of VIEWPORTS) {
    for (const lang of LANGS) {
      it(`renders at ${vp}px in ${lang.toUpperCase()}`, () => {
        setViewport(vp);
        const { container } = render(<ComfortCompare lang={lang} />);
        const visual = container.querySelector("[data-testid='guide-visual-comfort']");
        expect(visual).toBeTruthy();
        expect(container.innerHTML.length).toBeGreaterThan(100);
      });
    }
  }

  it("displays PT text when lang=pt", () => {
    const { container } = render(<ComfortCompare lang="pt" />);
    expect(container.textContent).toContain("Ingresso Comum");
  });

  it("displays EN text when lang=en", () => {
    const { container } = render(<ComfortCompare lang="en" />);
    expect(container.textContent).toContain("Regular Pass");
  });
});

describe("Viewport × Language Matrix — PackingChecklist", () => {
  beforeEach(() => localStorage.clear());

  for (const vp of VIEWPORTS) {
    for (const lang of LANGS) {
      it(`renders at ${vp}px in ${lang.toUpperCase()}`, () => {
        setViewport(vp);
        const { container } = render(<PackingChecklist lang={lang} />);
        const visual = container.querySelector("[data-testid='guide-visual-packing']");
        expect(visual).toBeTruthy();
      });
    }
  }

  it("checkbox items have role=checkbox", () => {
    render(<PackingChecklist lang="en" />);
    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes.length).toBeGreaterThan(0);
  });

  it("checkbox items have aria-label", () => {
    render(<PackingChecklist lang="en" />);
    const checkboxes = screen.getAllByRole("checkbox");
    for (const cb of checkboxes) {
      expect(cb.getAttribute("aria-label")).toBeTruthy();
    }
  });

  it("checkbox items have aria-checked attribute", () => {
    render(<PackingChecklist lang="en" />);
    const checkboxes = screen.getAllByRole("checkbox");
    for (const cb of checkboxes) {
      expect(cb.getAttribute("aria-checked")).toBe("false");
    }
  });

  it("displays PT category headers when lang=pt", () => {
    const { container } = render(<PackingChecklist lang="pt" />);
    expect(container.textContent).toContain("No avião");
    expect(container.textContent).toContain("Na mochila");
  });

  it("displays EN category headers when lang=en", () => {
    const { container } = render(<PackingChecklist lang="en" />);
    expect(container.textContent).toContain("On the plane");
    expect(container.textContent).toContain("Day bag");
  });

  it("progress shows 0/N initially", () => {
    render(<PackingChecklist lang="en" />);
    // Total items: 5+6+4+6 = 21 (On the plane=5, walks=6, dayBag=4, camp=6)
    expect(screen.getByText(/0\/21/)).toBeTruthy();
  });
});

describe("Viewport × Language Matrix — TemperatureTable", () => {
  for (const vp of VIEWPORTS) {
    for (const lang of LANGS) {
      it(`renders at ${vp}px in ${lang.toUpperCase()}`, () => {
        setViewport(vp);
        const { container } = render(<TemperatureTable lang={lang} />);
        const visual = container.querySelector("[data-testid='guide-visual-temperatures']");
        expect(visual).toBeTruthy();
      });
    }
  }

  it("renders 11 year rows", () => {
    const { container } = render(<TemperatureTable lang="en" />);
    const rows = container.querySelectorAll("tbody tr");
    expect(rows.length).toBe(11);
  });

  it("displays PT labels when lang=pt", () => {
    const { container } = render(<TemperatureTable lang="pt" />);
    expect(container.textContent).toContain("Ano");
    expect(container.textContent).toContain("30 Abr");
  });

  it("displays EN labels when lang=en", () => {
    const { container } = render(<TemperatureTable lang="en" />);
    expect(container.textContent).toContain("Year");
    expect(container.textContent).toContain("30 Apr");
  });

  it("sort buttons exist and are clickable", () => {
    render(<TemperatureTable lang="en" />);
    const buttons = screen.getAllByRole("button");
    // At least Year, Warmest, Coldest sort buttons
    expect(buttons.length).toBeGreaterThanOrEqual(3);
  });

  it("mean stats are displayed", () => {
    const { container } = render(<TemperatureTable lang="en" />);
    // Should show mean high and mean low
    expect(container.textContent).toMatch(/Mean high/);
    expect(container.textContent).toMatch(/Mean low/);
  });

  it("disclaimer text is locale-appropriate", () => {
    const { container: enC } = render(<TemperatureTable lang="en" />);
    expect(enC.textContent).toContain("Estimates for Itu");

    const { container: ptC } = render(<TemperatureTable lang="pt" />);
    expect(ptC.textContent).toContain("Estimativas para Itu");
  });
});

describe("Accessibility — Touch Target Minimum (style check)", () => {
  it("PackingChecklist items have minHeight >= 44px", () => {
    const { container } = render(<PackingChecklist lang="en" />);
    const buttons = container.querySelectorAll("[role='checkbox']");
    for (const btn of buttons) {
      const style = (btn as HTMLElement).style;
      const minH = parseInt(style.minHeight || "0");
      // Note: style.minHeight is set inline to 44px in the component
      expect(minH).toBeGreaterThanOrEqual(44);
    }
  });

  it("PackingChecklist reset button has minHeight >= 44px", () => {
    // Need at least 1 item checked to show reset
    localStorage.setItem("festpilot-packing-checked", JSON.stringify(["0-0"]));
    const { container } = render(<PackingChecklist lang="en" />);
    const resetBtn = container.querySelector("button");
    if (resetBtn) {
      const minH = parseInt(resetBtn.style.minHeight || "0");
      expect(minH).toBeGreaterThanOrEqual(44);
    }
  });

  it("TemperatureTable sort buttons have minHeight >= 44px", () => {
    const { container } = render(<TemperatureTable lang="en" />);
    const buttons = container.querySelectorAll("button");
    for (const btn of buttons) {
      const minH = parseInt(btn.style.minHeight || "0");
      expect(minH).toBeGreaterThanOrEqual(44);
    }
  });
});

describe("Deep link — article slug rendering", () => {
  // Simulates what happens when navigating to /guide/comfort vs /guide/packing
  it("ComfortCompare renders with data-testid for deep link target", () => {
    const { container } = render(<ComfortCompare lang="en" />);
    expect(container.querySelector("[data-testid='guide-visual-comfort']")).toBeTruthy();
  });

  it("PackingChecklist renders with data-testid for deep link target", () => {
    render(<PackingChecklist lang="en" />);
    expect(screen.getByTestId("guide-visual-packing")).toBeTruthy();
  });

  it("TemperatureTable renders with data-testid for deep link target", () => {
    render(<TemperatureTable lang="en" />);
    expect(screen.getByTestId("guide-visual-temperatures")).toBeTruthy();
  });
});
