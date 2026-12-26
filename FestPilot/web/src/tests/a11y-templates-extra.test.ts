/**
 * A11y tests for the remaining 5 template renderers (source-level verification).
 * Reads .tsx source code and verifies a11y patterns are present.
 * Integrated from QA-B patches (A11Y-CANDIDATES-CONSOLIDATED.md).
 */
import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const TEMPLATE_DIR = path.resolve(__dirname, "../routes/guide/visuals");

/** Read a template .tsx file and return its source */
function readTsx(name: string): string {
  return fs.readFileSync(path.join(TEMPLATE_DIR, `${name}.tsx`), "utf8");
}

// ── PlannerTemplate ──

describe("PlannerTemplate a11y", () => {
  const src = readTsx("PlannerTemplate");

  it("uses semantic <ul> with role='list'", () => {
    expect(src).toContain("<ul");
    expect(src).toContain('role="list"');
    expect(src).toContain("aria-label=");
  });

  it("each destination is a <li> with role='listitem'", () => {
    expect(src).toContain("<li");
    expect(src).toContain('role="listitem"');
  });

  it("destination icons are aria-hidden (decorative)", () => {
    expect(src).toContain('aria-hidden="true"');
  });

  it("bilingual text has lang attribute", () => {
    expect(src).toContain("lang={lang}");
  });

  it("tag container has role='group' with aria-label", () => {
    expect(src).toContain('role="group"');
    const groupMatch = src.match(/role="group"[\s\S]{0,100}aria-label=/);
    expect(groupMatch).not.toBeNull();
  });
});

// ── HighlightTemplate ──

describe("HighlightTemplate a11y", () => {
  const src = readTsx("HighlightTemplate");

  it("uses semantic <article> element", () => {
    expect(src).toContain("<article");
  });

  it("article has aria-label with name", () => {
    expect(src).toMatch(/article[\s\S]*?aria-label=/);
  });

  it("feature list uses role='list' with role='listitem'", () => {
    expect(src).toContain("<ul");
    expect(src).toContain('role="list"');
    expect(src).toContain("<li");
    expect(src).toContain('role="listitem"');
  });

  it("decorative icons have aria-hidden='true'", () => {
    const hiddenCount = (src.match(/aria-hidden="true"/g) || []).length;
    expect(hiddenCount).toBeGreaterThanOrEqual(2);
  });

  it("external link has aria-label with 'opens in new tab'", () => {
    expect(src).toContain("opens in new tab");
  });

  it("bilingual text has lang attribute", () => {
    expect(src).toContain("lang={lang}");
  });
});

// ── InfoTemplate ──

describe("InfoTemplate a11y", () => {
  const src = readTsx("InfoTemplate");

  it("uses semantic <ul> with role='list'", () => {
    expect(src).toContain("<ul");
    expect(src).toContain('role="list"');
  });

  it("each block is a <li> with role='listitem'", () => {
    expect(src).toContain("<li");
    expect(src).toContain('role="listitem"');
  });

  it("headings use semantic <h3> element", () => {
    expect(src).toContain("<h3");
  });

  it("decorative icons have aria-hidden='true'", () => {
    expect(src).toContain('aria-hidden="true"');
  });

  it("bilingual text has lang attribute", () => {
    expect(src).toContain("lang={lang}");
  });
});

// ── ChecklistTemplate ──

describe("ChecklistTemplate a11y", () => {
  const src = readTsx("ChecklistTemplate");

  it("progress bar has role='progressbar' with aria-valuenow/min/max", () => {
    expect(src).toContain('role="progressbar"');
    expect(src).toContain("aria-valuenow=");
    expect(src).toContain("aria-valuemin={0}");
    expect(src).toContain("aria-valuemax=");
  });

  it("progress counter has aria-live='polite'", () => {
    expect(src).toContain('aria-live="polite"');
  });

  it("each category has role='group' with aria-label", () => {
    expect(src).toContain('role="group"');
    const groupMatch = src.match(/role="group"[\s\S]{0,100}aria-label=/);
    expect(groupMatch).not.toBeNull();
  });

  it("category icons have aria-hidden='true'", () => {
    expect(src).toContain('aria-hidden="true"');
  });

  it("preserves role='checkbox' and aria-checked on items", () => {
    expect(src).toContain('role="checkbox"');
    expect(src).toContain("aria-checked=");
    expect(src).toContain("aria-label=");
  });

  it("bilingual text has lang attribute", () => {
    expect(src).toContain("lang={lang}");
  });
});

// ── PhraseTemplate ──

describe("PhraseTemplate a11y", () => {
  const src = readTsx("PhraseTemplate");

  it("phrase container uses role='list' with aria-label", () => {
    expect(src).toContain("<ul");
    expect(src).toContain('role="list"');
    expect(src).toContain("aria-label=");
  });

  it("each phrase is wrapped in <li> with role='listitem'", () => {
    expect(src).toContain("<li");
    expect(src).toContain('role="listitem"');
  });

  it("copy icon has aria-hidden='true' (decorative)", () => {
    expect(src).toContain('aria-hidden="true"');
  });

  it("copy feedback uses aria-live='polite'", () => {
    expect(src).toContain('aria-live="polite"');
  });

  it("local phrase uses optional localeLang prop (not hardcoded)", () => {
    expect(src).not.toContain('lang="pt-BR"');
    expect(src).toContain("localeLang");
    expect(src).toContain("localeLang?: string");
  });

  it("button aria-label includes pronunciation when available", () => {
    expect(src).toContain("pronunciationSuffix");
    expect(src).toContain("pronounced");
  });
});
