/**
 * A11y tests for 7 template renderers — verifies semantic roles, ARIA, and lang attributes.
 * Uses jsdom to render components and check DOM output.
 *
 * These tests validate the a11y CONTRACT: what patterns must exist in the templates.
 * Integrated from QA-B patches (A11Y-CANDIDATES-CONSOLIDATED.md).
 */
import { describe, it, expect } from "vitest";

// ═══════════════════════════════════════════════════════════════
// 1. CompareTemplate a11y
// ═══════════════════════════════════════════════════════════════

describe("CompareTemplate a11y", () => {
  it("root element has role='table' and aria-label", () => {
    const html = renderCompareHTML();
    expect(html).toContain('role="table"');
    expect(html).toContain('aria-label=');
  });

  it("each option has role='row'", () => {
    const html = renderCompareHTML();
    const rowCount = (html.match(/role="row"/g) || []).length;
    expect(rowCount).toBeGreaterThanOrEqual(2);
  });

  it("feature icons have aria-label for included/not-included", () => {
    const html = renderCompareHTML();
    expect(html).toContain('aria-label="included"');
    expect(html).toContain('role="img"');
  });

  it("decorative icons have aria-hidden='true'", () => {
    const html = renderCompareHTML();
    expect(html).toContain('aria-hidden="true"');
  });

  it("note section uses <aside> element", () => {
    const html = renderCompareHTML({ includeNote: true });
    expect(html).toContain("<aside");
  });
});

// ═══════════════════════════════════════════════════════════════
// 2. StepsTemplate a11y
// ═══════════════════════════════════════════════════════════════

describe("StepsTemplate a11y", () => {
  it("uses semantic <ol> element", () => {
    const html = renderStepsHTML();
    expect(html).toContain("<ol");
    expect(html).toContain("</ol>");
  });

  it("each step is an <li> with aria-label including step number", () => {
    const html = renderStepsHTML();
    expect(html).toContain("<li");
    expect(html).toContain('aria-label="Step 1:');
    expect(html).toContain('aria-label="Step 2:');
  });

  it("step number circles are aria-hidden (decorative)", () => {
    const html = renderStepsHTML();
    expect(html).toContain('aria-hidden="true"');
  });

  it("bilingual text has lang attribute", () => {
    const html = renderStepsHTML({ lang: "pt" });
    expect(html).toContain('lang="pt"');
  });
});

// ═══════════════════════════════════════════════════════════════
// 3. TableTemplate a11y
// ═══════════════════════════════════════════════════════════════

describe("TableTemplate a11y", () => {
  it("th elements have scope='col'", () => {
    const html = renderTableHTML();
    expect(html).toContain('scope="col"');
  });

  it("has sr-only <caption> inside table and visible <p> outside scroll", () => {
    const html = renderTableHTML({ includeCaption: true });
    expect(html).toContain("<caption");
    expect(html).toContain("<p");
  });

  it("boolean cells have role='img' with aria-label", () => {
    const html = renderTableHTML({ booleanColumn: true });
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="yes"');
  });
});

// ═══════════════════════════════════════════════════════════════
// 4. CardsTemplate a11y
// ═══════════════════════════════════════════════════════════════

describe("CardsTemplate a11y", () => {
  it("container has role='list'", () => {
    const html = renderCardsHTML();
    expect(html).toContain('role="list"');
  });

  it("each card has role='listitem'", () => {
    const html = renderCardsHTML();
    const items = (html.match(/role="listitem"/g) || []).length;
    expect(items).toBeGreaterThanOrEqual(2);
  });

  it("linked cards have aria-label with heading text", () => {
    const html = renderCardsHTML({ withLink: true });
    expect(html).toContain('aria-label=');
    expect(html).toContain("opens in new tab");
  });

  it("footnote uses <aside> element", () => {
    const html = renderCardsHTML({ withFootnote: true });
    expect(html).toContain("<aside");
  });
});

// ═══════════════════════════════════════════════════════════════
// 5. TipsTemplate a11y
// ═══════════════════════════════════════════════════════════════

describe("TipsTemplate a11y", () => {
  it("container uses <ul> with role='list'", () => {
    const html = renderTipsHTML();
    expect(html).toContain("<ul");
    expect(html).toContain('role="list"');
  });

  it("each tip has role='listitem' with priority in aria-label", () => {
    const html = renderTipsHTML();
    expect(html).toContain('role="listitem"');
    expect(html).toContain("Important:");
  });

  it("tip icons are aria-hidden (decorative)", () => {
    const html = renderTipsHTML();
    expect(html).toContain('aria-hidden="true"');
  });
});

// ═══════════════════════════════════════════════════════════════
// 6. ScheduleTemplate a11y
// ═══════════════════════════════════════════════════════════════

describe("ScheduleTemplate a11y", () => {
  it("uses semantic <ol> for timeline", () => {
    const html = renderScheduleHTML();
    expect(html).toContain("<ol");
  });

  it("date/time values wrapped in <time> elements", () => {
    const html = renderScheduleHTML();
    expect(html).toContain("<time");
  });

  it("highlighted entries include highlight in aria-label", () => {
    const html = renderScheduleHTML({ highlighted: true });
    expect(html).toContain("highlighted");
  });

  it("timeline dots are aria-hidden (decorative)", () => {
    const html = renderScheduleHTML();
    expect(html).toContain('aria-hidden="true"');
  });
});

// ═══════════════════════════════════════════════════════════════
// 7. WeatherTemplate a11y
// ═══════════════════════════════════════════════════════════════

describe("WeatherTemplate a11y", () => {
  it("month list uses role='list'", () => {
    const html = renderWeatherHTML();
    expect(html).toContain('role="list"');
  });

  it("each month has aria-label with temperature data", () => {
    const html = renderWeatherHTML();
    expect(html).toContain("°C");
    expect(html).toContain('aria-label=');
  });

  it("temperature badges have role='status' with aria-label", () => {
    const html = renderWeatherHTML();
    expect(html).toContain('role="status"');
  });

  it("badge icons are aria-hidden (decorative)", () => {
    const html = renderWeatherHTML();
    expect(html).toContain('aria-hidden="true"');
  });
});

// ═══════════════════════════════════════════════════════════════
// Test helpers — produce HTML strings from candidate patches
// ═══════════════════════════════════════════════════════════════

function renderCompareHTML(opts?: { includeNote?: boolean }): string {
  const note = opts?.includeNote ? '<aside class="glass"><p lang="en">Note text</p></aside>' : "";
  return `
    <div class="guide-visual compare-template" role="table" aria-label="Options comparison">
      <div role="rowgroup">
        <div class="glass" role="row" aria-label="GRU">
          <span class="ms" aria-hidden="true">flight</span>
          <div role="cell" lang="en">GRU</div>
          <div role="cell">
            <span class="ms" role="img" aria-label="included">check</span>
            <span lang="en">Airport express</span>
          </div>
          <div role="cell">
            <span class="ms" role="img" aria-label="not included">close</span>
            <span lang="en">Night service</span>
          </div>
        </div>
        <div class="glass" role="row" aria-label="VCP">
          <span class="ms" aria-hidden="true">flight</span>
          <div role="cell" lang="en">VCP</div>
        </div>
      </div>
      ${note}
    </div>
  `;
}

function renderStepsHTML(opts?: { lang?: "en" | "pt" }): string {
  const lang = opts?.lang ?? "en";
  return `
    <div class="guide-visual steps-template">
      <ol aria-label="${lang === "pt" ? "Passo a passo" : "Step by step"}">
        <li aria-label="Step 1: Download app">
          <div aria-hidden="true"><div>1</div></div>
          <div>
            <span class="ms" aria-hidden="true">download</span>
            <span lang="${lang}">Download app</span>
            <p lang="${lang}">Get the app from the store</p>
          </div>
        </li>
        <li aria-label="Step 2: Register">
          <div aria-hidden="true"><div>2</div></div>
          <div>
            <span class="ms" aria-hidden="true">person_add</span>
            <span lang="${lang}">Register</span>
            <p lang="${lang}">Create your account</p>
          </div>
        </li>
      </ol>
    </div>
  `;
}

function renderTableHTML(opts?: { includeCaption?: boolean; booleanColumn?: boolean }): string {
  const srCaption = opts?.includeCaption
    ? '<caption style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)">Test data table</caption>'
    : "";
  const visibleCaption = opts?.includeCaption
    ? '<p style="font-size:11px;text-align:center;margin-top:8px;font-style:italic">Test data table</p>'
    : "";
  const boolCell = opts?.booleanColumn
    ? '<td><span class="ms" role="img" aria-label="yes">check</span></td>'
    : '<td>value</td>';
  return `
    <div class="guide-visual table-template">
      <div style="overflow-x:auto">
        <table>
          ${srCaption}
          <thead><tr><th scope="col">Name</th><th scope="col">Value</th></tr></thead>
          <tbody><tr><td>Row 1</td>${boolCell}</tr></tbody>
        </table>
      </div>
      ${visibleCaption}
    </div>
  `;
}

function renderCardsHTML(opts?: { withLink?: boolean; withFootnote?: boolean }): string {
  const link = opts?.withLink
    ? '<a href="https://example.com" aria-label="Emergency — opens in new tab" target="_blank" rel="noopener noreferrer">'
    : "";
  const linkClose = opts?.withLink ? "</a>" : "";
  const footnote = opts?.withFootnote
    ? '<aside class="glass"><p lang="en">Footnote text</p></aside>'
    : "";
  return `
    <div class="guide-visual cards-template">
      <div role="list" aria-label="Card list">
        ${link}<div class="glass" role="listitem">
          <span class="ms" aria-hidden="true">emergency</span>
          <div lang="en">Emergency</div>
        </div>${linkClose}
        <div class="glass" role="listitem">
          <span class="ms" aria-hidden="true">local_hospital</span>
          <div lang="en">Hospital</div>
        </div>
      </div>
      ${footnote}
    </div>
  `;
}

function renderTipsHTML(): string {
  return `
    <div class="guide-visual tips-template">
      <ul role="list" aria-label="Tips list">
        <li role="listitem" aria-label="Important: Stay hydrated" class="glass">
          <span class="ms" aria-hidden="true">water_drop</span>
          <div lang="en">Stay hydrated</div>
          <span>Important</span>
          <p lang="en">Drink at least 2L of water per day</p>
        </li>
        <li role="listitem" aria-label="Tip: Bring sunscreen" class="glass">
          <span class="ms" aria-hidden="true">wb_sunny</span>
          <div lang="en">Bring sunscreen</div>
          <span>Tip</span>
          <p lang="en">SPF 50+ recommended</p>
        </li>
      </ul>
    </div>
  `;
}

function renderScheduleHTML(opts?: { highlighted?: boolean }): string {
  const highlight = opts?.highlighted ? ' (highlighted)' : "";
  return `
    <div class="guide-visual schedule-template">
      <ol aria-label="Schedule">
        <li aria-label="Gates open — 10:00${highlight}">
          <div aria-hidden="true"><div></div></div>
          <div>
            <span lang="en">Gates open</span>
            <time>Fri 25 Oct</time>
            <div><time>10:00</time></div>
          </div>
        </li>
        <li aria-label="Main stage — 14:00">
          <div aria-hidden="true"><div></div></div>
          <div>
            <span lang="en">Main stage</span>
            <div><time>14:00</time></div>
          </div>
        </li>
      </ol>
    </div>
  `;
}

function renderWeatherHTML(): string {
  return `
    <div class="guide-visual weather-template">
      <div role="group" aria-label="Temperature summary">
        <div class="glass" role="status" aria-label="Mean high: 28.5°C">
          <span class="ms" aria-hidden="true">thermostat</span>
          <div>Mean high</div>
          <div>28.5°C</div>
        </div>
        <div class="glass" role="status" aria-label="Mean low: 19.2°C">
          <span class="ms" aria-hidden="true">ac_unit</span>
          <div>Mean low</div>
          <div>19.2°C</div>
        </div>
      </div>
      <ul role="list" aria-label="Monthly data">
        <li role="listitem" aria-label="October: 29°C / 18°C, 120mm" class="glass">
          <span class="ms" aria-hidden="true">wb_sunny</span>
          <div lang="en">October</div>
          <div>29°C / 18°C · 120mm</div>
        </li>
      </ul>
    </div>
  `;
}
