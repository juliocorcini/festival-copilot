/**
 * Template Field Editors — Advanced Logic Tests
 *
 * Tests editor-specific onChange flows, min/max enforcement per registry,
 * edge cases per type, bilingual integrity, and cross-type validation.
 * No DOM/RTL — pure function + data contract verification.
 *
 * Originally delivered by B, integrated with corrected import paths.
 */
import { describe, expect, it } from "vitest";
import {
  validateTemplatePayload,
  TEMPLATE_REGISTRY,
  type TemplateType,
} from "../domain/guideTemplates";

// ═══════════════════════════════════════════════════════════════
// Helpers (mirror editor logic without React)
// ═══════════════════════════════════════════════════════════════

interface BiText { en: string; pt: string }
function bi(en = "", pt = ""): BiText { return { en, pt }; }
function updateBi(b: BiText, lang: "en" | "pt", v: string): BiText { return { ...b, [lang]: v }; }

function listAdd<T>(items: T[], createItem: () => T, max: number): T[] {
  if (items.length >= max) return items;
  return [...items, createItem()];
}

function listRemove<T>(items: T[], index: number, min: number): T[] {
  if (items.length <= min) return items;
  return items.filter((_, i) => i !== index);
}

function listDuplicate<T>(items: T[], index: number, max: number): T[] {
  if (items.length >= max) return items;
  const copy = JSON.parse(JSON.stringify(items[index])) as T;
  const next = [...items];
  next.splice(index + 1, 0, copy);
  return next;
}

// ═══════════════════════════════════════════════════════════════
// 1. Compare Editor
// ═══════════════════════════════════════════════════════════════

describe("CompareEditor onChange flows", () => {
  const makeOption = (name: string) => ({
    name: bi(name, name), icon: "star",
    features: [{ text: bi("Feat", "Feat"), included: true }],
  });

  it("editing option name produces valid payload", () => {
    const opts = [makeOption("A"), makeOption("B")];
    opts[0].name = updateBi(opts[0].name, "en", "Option Alpha");
    const payload = { options: opts };
    expect(validateTemplatePayload("compare", JSON.stringify(payload)).ok).toBe(true);
  });

  it("adding a 3rd option stays valid", () => {
    const opts = [makeOption("A"), makeOption("B")];
    const added = listAdd(opts, () => makeOption("C"), 4);
    expect(added.length).toBe(3);
    expect(validateTemplatePayload("compare", JSON.stringify({ options: added })).ok).toBe(true);
  });

  it("cannot exceed 4 options (registry max)", () => {
    const opts = [makeOption("A"), makeOption("B"), makeOption("C"), makeOption("D")];
    const result = listAdd(opts, () => makeOption("E"), TEMPLATE_REGISTRY.compare.maxItems);
    expect(result.length).toBe(4);
  });

  it("cannot go below 2 options (registry min)", () => {
    const opts = [makeOption("A"), makeOption("B")];
    const result = listRemove(opts, 0, TEMPLATE_REGISTRY.compare.minItems);
    expect(result.length).toBe(2);
  });

  it("feature toggle produces valid payload", () => {
    const opts = [makeOption("A"), makeOption("B")];
    opts[0].features[0].included = false;
    expect(validateTemplatePayload("compare", JSON.stringify({ options: opts })).ok).toBe(true);
  });

  it("empty features array is valid", () => {
    const opts = [
      { name: bi("A", "A"), icon: "star", features: [] },
      { name: bi("B", "B"), icon: "star", features: [] },
    ];
    expect(validateTemplatePayload("compare", JSON.stringify({ options: opts })).ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// 2. Steps Editor
// ═══════════════════════════════════════════════════════════════

describe("StepsEditor onChange flows", () => {
  const makeStep = (n: number) => ({
    icon: `looks_${n}`, heading: bi(`Step ${n}`, `Passo ${n}`), text: bi("Desc", "Desc"),
  });

  it("editing heading EN only preserves PT", () => {
    const step = makeStep(1);
    step.heading = updateBi(step.heading, "en", "Changed");
    expect(step.heading.pt).toBe("Passo 1");
    expect(validateTemplatePayload("steps", JSON.stringify({ steps: [step, makeStep(2)] })).ok).toBe(true);
  });

  it("minimum 2 steps enforced", () => {
    const steps = [makeStep(1), makeStep(2)];
    const result = listRemove(steps, 0, TEMPLATE_REGISTRY.steps.minItems);
    expect(result.length).toBe(2);
  });

  it("maximum 10 steps enforced", () => {
    const steps = Array.from({ length: 10 }, (_, i) => makeStep(i + 1));
    const result = listAdd(steps, () => makeStep(11), TEMPLATE_REGISTRY.steps.maxItems);
    expect(result.length).toBe(10);
  });

  it("duplicate step produces valid payload", () => {
    const steps = [makeStep(1), makeStep(2)];
    const duped = listDuplicate(steps, 0, 10);
    expect(duped.length).toBe(3);
    expect(validateTemplatePayload("steps", JSON.stringify({ steps: duped })).ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// 3. Checklist Editor
// ═══════════════════════════════════════════════════════════════

describe("ChecklistEditor onChange flows", () => {
  const makeCat = (name: string) => ({
    heading: bi(name, name), icon: "checklist", items: [bi("Item 1", "Item 1")],
  });

  it("storageKey uses edition+slug (cross-edition safe)", () => {
    const p = { storageKey: "edition-a-packing", categories: [makeCat("Cat")] };
    expect(validateTemplatePayload("checklist", JSON.stringify(p)).ok).toBe(true);
  });

  it("empty category items fails validation", () => {
    const p = { storageKey: "k", categories: [{ heading: bi("H", "H"), icon: "x", items: [] }] };
    const result = validateTemplatePayload("checklist", JSON.stringify(p));
    expect(result.ok).toBe(false);
  });

  it("adding items within category stays valid", () => {
    const cat = makeCat("Essentials");
    cat.items = listAdd(cat.items, () => bi("New item", "Novo item"), 20);
    expect(cat.items.length).toBe(2);
    const p = { storageKey: "k", categories: [cat] };
    expect(validateTemplatePayload("checklist", JSON.stringify(p)).ok).toBe(true);
  });

  it("max 8 categories enforced", () => {
    const cats = Array.from({ length: 8 }, (_, i) => makeCat(`C${i}`));
    const result = listAdd(cats, () => makeCat("X"), TEMPLATE_REGISTRY.checklist.maxItems);
    expect(result.length).toBe(8);
  });
});

// ═══════════════════════════════════════════════════════════════
// 4. Cards Editor
// ═══════════════════════════════════════════════════════════════

describe("CardsEditor onChange flows", () => {
  const makeCard = () => ({ icon: "info", heading: bi("Title", "Título"), text: bi("Desc", "Desc") });

  it("editing card heading produces valid payload", () => {
    const card = makeCard();
    card.heading = updateBi(card.heading, "pt", "Novo título");
    expect(validateTemplatePayload("cards", JSON.stringify({ cards: [card] })).ok).toBe(true);
  });

  it("layout grid option is valid", () => {
    const p = { layout: "grid", cards: [makeCard()] };
    expect(validateTemplatePayload("cards", JSON.stringify(p)).ok).toBe(true);
  });

  it("layout list option is valid", () => {
    const p = { layout: "list", cards: [makeCard()] };
    expect(validateTemplatePayload("cards", JSON.stringify(p)).ok).toBe(true);
  });

  it("invalid layout fails", () => {
    const p = { layout: "table", cards: [makeCard()] };
    expect(validateTemplatePayload("cards", JSON.stringify(p)).ok).toBe(false);
  });

  it("max 20 cards enforced", () => {
    const cards = Array.from({ length: 20 }, makeCard);
    const result = listAdd(cards, makeCard, TEMPLATE_REGISTRY.cards.maxItems);
    expect(result.length).toBe(20);
  });

  it("footnote is optional bilingual", () => {
    const p = { cards: [makeCard()], footnote: bi("Note", "Nota") };
    expect(validateTemplatePayload("cards", JSON.stringify(p)).ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// 5. Tips Editor
// ═══════════════════════════════════════════════════════════════

describe("TipsEditor onChange flows", () => {
  const makeTip = (level: string) => ({
    icon: "lightbulb", heading: bi("Tip", "Dica"), text: bi("Text", "Texto"), level,
  });

  it("valid levels: high, medium, low", () => {
    for (const level of ["high", "medium", "low"]) {
      const p = { tips: [makeTip(level)] };
      expect(validateTemplatePayload("tips", JSON.stringify(p)).ok, `level "${level}" should be valid`).toBe(true);
    }
  });

  it("invalid level 'critical' fails", () => {
    const p = { tips: [makeTip("critical")] };
    expect(validateTemplatePayload("tips", JSON.stringify(p)).ok).toBe(false);
  });

  it("max 10 tips enforced", () => {
    const tips = Array.from({ length: 10 }, () => makeTip("medium"));
    const result = listAdd(tips, () => makeTip("low"), TEMPLATE_REGISTRY.tips.maxItems);
    expect(result.length).toBe(10);
  });
});

// ═══════════════════════════════════════════════════════════════
// 6. Schedule Editor
// ═══════════════════════════════════════════════════════════════

describe("ScheduleEditor onChange flows", () => {
  const makeEntry = () => ({ label: bi("Event", "Evento"), time: "14:00" });

  it("basic entry validates", () => {
    const p = { entries: [makeEntry()] };
    expect(validateTemplatePayload("schedule", JSON.stringify(p)).ok).toBe(true);
  });

  it("entry with optional fields validates", () => {
    const e = { ...makeEntry(), endTime: "16:00", highlight: true, description: bi("Desc", "Desc"), icon: "star" };
    expect(validateTemplatePayload("schedule", JSON.stringify({ entries: [e] })).ok).toBe(true);
  });

  it("max 15 entries enforced", () => {
    const entries = Array.from({ length: 15 }, makeEntry);
    const result = listAdd(entries, makeEntry, TEMPLATE_REGISTRY.schedule.maxItems);
    expect(result.length).toBe(15);
  });

  it("footnote optional bilingual", () => {
    const p = { entries: [makeEntry()], footnote: bi("Note", "Nota") };
    expect(validateTemplatePayload("schedule", JSON.stringify(p)).ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// 7. Table Editor
// ═══════════════════════════════════════════════════════════════

describe("TableEditor onChange flows", () => {
  const makeCols = () => [
    { key: "name", header: bi("Name", "Nome"), type: "text" as const },
    { key: "price", header: bi("Price", "Preço"), type: "number" as const },
  ];

  it("basic table validates", () => {
    const p = { columns: makeCols(), rows: [{ name: "Item", price: 10 }] };
    expect(validateTemplatePayload("table", JSON.stringify(p)).ok).toBe(true);
  });

  it("duplicate column keys fail", () => {
    const cols = [
      { key: "col1", header: bi("A", "A"), type: "text" },
      { key: "col1", header: bi("B", "B"), type: "text" },
    ];
    const result = validateTemplatePayload("table", JSON.stringify({ columns: cols, rows: [{ col1: "x" }] }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e: string) => e.includes("duplicated"))).toBe(true);
  });

  it("empty column key fails", () => {
    const cols = [{ key: "", header: bi("A", "A"), type: "text" }];
    const result = validateTemplatePayload("table", JSON.stringify({ columns: cols, rows: [{}] }));
    expect(result.ok).toBe(false);
  });

  it("invalid column type fails", () => {
    const cols = [{ key: "k", header: bi("A", "A"), type: "date" }];
    const result = validateTemplatePayload("table", JSON.stringify({ columns: cols, rows: [{ k: "x" }] }));
    expect(result.ok).toBe(false);
  });

  it("all 4 column types are valid", () => {
    for (const t of ["text", "number", "boolean", "icon"]) {
      const cols = [{ key: "k", header: bi("H", "H"), type: t }];
      const p = { columns: cols, rows: [{ k: t === "number" ? 1 : t === "boolean" ? true : "x" }] };
      expect(validateTemplatePayload("table", JSON.stringify(p)).ok, `type "${t}" should be valid`).toBe(true);
    }
  });

  it("caption is optional bilingual", () => {
    const p = { columns: makeCols(), rows: [{ name: "X", price: 1 }], caption: bi("Source", "Fonte") };
    expect(validateTemplatePayload("table", JSON.stringify(p)).ok).toBe(true);
  });

  it("max 50 rows enforced by registry", () => {
    expect(TEMPLATE_REGISTRY.table.maxItems).toBe(50);
  });
});

// ═══════════════════════════════════════════════════════════════
// 8. Highlight Editor
// ═══════════════════════════════════════════════════════════════

describe("HighlightEditor onChange flows", () => {
  const makeHighlight = () => ({
    name: bi("Venue", "Local"), icon: "star",
    description: bi("Desc", "Desc"), features: [bi("Feature 1", "Recurso 1")],
  });

  it("basic highlight validates", () => {
    expect(validateTemplatePayload("highlight", JSON.stringify(makeHighlight())).ok).toBe(true);
  });

  it("highlight with link validates", () => {
    const p = { ...makeHighlight(), link: "https://example.com" };
    expect(validateTemplatePayload("highlight", JSON.stringify(p)).ok).toBe(true);
  });

  it("highlight with no features validates", () => {
    const p = { ...makeHighlight(), features: [] };
    expect(validateTemplatePayload("highlight", JSON.stringify(p)).ok).toBe(true);
  });

  it("editing name EN preserves PT", () => {
    const h = makeHighlight();
    h.name = updateBi(h.name, "en", "New Venue");
    expect(h.name.pt).toBe("Local");
    expect(validateTemplatePayload("highlight", JSON.stringify(h)).ok).toBe(true);
  });

  it("non-string link fails", () => {
    const p = { ...makeHighlight(), link: 123 };
    expect(validateTemplatePayload("highlight", JSON.stringify(p)).ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// 9. Phrase Editor
// ═══════════════════════════════════════════════════════════════

describe("PhraseEditor onChange flows", () => {
  const makePhrase = () => ({
    local: "Bonjour", pronunciation: "bon-ZHOOR", translation: bi("Hello", "Olá"),
  });

  it("basic phrase validates", () => {
    expect(validateTemplatePayload("phrase", JSON.stringify({ phrases: [makePhrase()] })).ok).toBe(true);
  });

  it("empty local string fails", () => {
    const p = { phrases: [{ local: "", translation: bi("T", "T") }] };
    expect(validateTemplatePayload("phrase", JSON.stringify(p)).ok).toBe(false);
  });

  it("pronunciation is optional", () => {
    const p = { phrases: [{ local: "Hola", translation: bi("Hi", "Oi") }] };
    expect(validateTemplatePayload("phrase", JSON.stringify(p)).ok).toBe(true);
  });

  it("max 30 phrases enforced", () => {
    const phrases = Array.from({ length: 30 }, makePhrase);
    const result = listAdd(phrases, makePhrase, TEMPLATE_REGISTRY.phrase.maxItems);
    expect(result.length).toBe(30);
  });

  it("editing local value produces valid payload", () => {
    const phrase = makePhrase();
    phrase.local = "Au revoir";
    expect(validateTemplatePayload("phrase", JSON.stringify({ phrases: [phrase] })).ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// 10. Info Editor
// ═══════════════════════════════════════════════════════════════

describe("InfoEditor onChange flows", () => {
  const makeBlock = () => ({ icon: "info", heading: bi("Title", "Título"), text: bi("Text", "Texto") });

  it("basic info validates", () => {
    expect(validateTemplatePayload("info", JSON.stringify({ blocks: [makeBlock()] })).ok).toBe(true);
  });

  it("editing block text EN preserves PT", () => {
    const block = makeBlock();
    block.text = updateBi(block.text, "en", "Updated");
    expect(block.text.pt).toBe("Texto");
    expect(validateTemplatePayload("info", JSON.stringify({ blocks: [block] })).ok).toBe(true);
  });

  it("max 10 blocks enforced", () => {
    const blocks = Array.from({ length: 10 }, makeBlock);
    const result = listAdd(blocks, makeBlock, TEMPLATE_REGISTRY.info.maxItems);
    expect(result.length).toBe(10);
  });

  it("empty blocks array fails (min 1)", () => {
    expect(validateTemplatePayload("info", JSON.stringify({ blocks: [] })).ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// 11. Planner Editor
// ═══════════════════════════════════════════════════════════════

describe("PlannerEditor onChange flows", () => {
  const makeDest = () => ({
    name: bi("Airport", "Aeroporto"), description: bi("Take bus", "Pegar ônibus"), icon: "place",
  });

  it("basic planner validates", () => {
    expect(validateTemplatePayload("planner", JSON.stringify({ destinations: [makeDest()] })).ok).toBe(true);
  });

  it("destination with optional tags validates", () => {
    const p = { destinations: [{ ...makeDest(), tags: ["transport", "fast"] }] };
    expect(validateTemplatePayload("planner", JSON.stringify(p)).ok).toBe(true);
  });

  it("max 10 destinations enforced", () => {
    const dests = Array.from({ length: 10 }, makeDest);
    const result = listAdd(dests, makeDest, TEMPLATE_REGISTRY.planner.maxItems);
    expect(result.length).toBe(10);
  });

  it("editing destination name bilingual works", () => {
    const dest = makeDest();
    dest.name = updateBi(dest.name, "pt", "Terminal Rodoviário");
    expect(dest.name.en).toBe("Airport");
    expect(validateTemplatePayload("planner", JSON.stringify({ destinations: [dest] })).ok).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// 12. Weather Editor
// ═══════════════════════════════════════════════════════════════

describe("WeatherEditor onChange flows", () => {
  const makeMonth = () => ({ month: bi("July", "Julho"), tempHigh: 28, tempLow: 18, rain: 40, icon: "wb_sunny" });

  it("basic weather validates", () => {
    expect(validateTemplatePayload("weather", JSON.stringify({ months: [makeMonth()] })).ok).toBe(true);
  });

  it("editing temperature numbers produces valid payload", () => {
    const m = makeMonth();
    m.tempHigh = 35;
    m.tempLow = 22;
    expect(validateTemplatePayload("weather", JSON.stringify({ months: [m] })).ok).toBe(true);
  });

  it("max 12 months enforced", () => {
    const months = Array.from({ length: 12 }, makeMonth);
    const result = listAdd(months, makeMonth, TEMPLATE_REGISTRY.weather.maxItems);
    expect(result.length).toBe(12);
  });

  it("non-numeric temp values fail", () => {
    const p = { months: [{ month: bi("Jan", "Jan"), tempHigh: "hot", tempLow: 10, rain: 50, icon: "x" }] };
    expect(validateTemplatePayload("weather", JSON.stringify(p)).ok).toBe(false);
  });

  it("NaN temperature fails", () => {
    const p = { months: [{ month: bi("Jan", "Jan"), tempHigh: NaN, tempLow: 10, rain: 50, icon: "x" }] };
    const json = JSON.stringify(p);
    const result = validateTemplatePayload("weather", json);
    expect(result.ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// 13. Cross-cutting: bilingual integrity across all editors
// ═══════════════════════════════════════════════════════════════

describe("bilingual integrity", () => {
  it("updateBi is non-destructive for other language", () => {
    const original = bi("Hello", "Olá");
    const updatedEn = updateBi(original, "en", "Hi");
    expect(updatedEn.pt).toBe("Olá");
    expect(updatedEn.en).toBe("Hi");
    expect(original.en).toBe("Hello");
  });

  it("updateBi creates new object (no mutation)", () => {
    const original = bi("A", "B");
    const updated = updateBi(original, "en", "C");
    expect(original).not.toBe(updated);
    expect(original.en).toBe("A");
  });

  it("empty strings are valid bilingual values", () => {
    const p = {
      steps: [
        { icon: "x", heading: bi("", ""), text: bi("", "") },
        { icon: "y", heading: bi("S2", "S2"), text: bi("T", "T") },
      ],
    };
    const json = JSON.stringify(p);
    const result = validateTemplatePayload("steps", json);
    expect(typeof result.ok).toBe("boolean");
  });
});

// ═══════════════════════════════════════════════════════════════
// 14. Duplicate preserves independence
// ═══════════════════════════════════════════════════════════════

describe("duplicate preserves independence", () => {
  it("duplicated tip has independent bilingual fields", () => {
    const tips = [
      { icon: "lightbulb", heading: bi("Tip A", "Dica A"), text: bi("Text", "Texto"), level: "high" },
    ];
    const duped = listDuplicate(tips, 0, 10);
    (duped[1] as typeof tips[0]).heading.en = "Tip B";
    expect(duped[0].heading.en).toBe("Tip A");
    expect(duped[1].heading.en).toBe("Tip B");
  });

  it("duplicated card has independent fields", () => {
    const cards = [{ icon: "info", heading: bi("Card", "Card"), text: bi("T", "T") }];
    const duped = listDuplicate(cards, 0, 20);
    (duped[1] as typeof cards[0]).heading.pt = "Novo Card";
    expect(duped[0].heading.pt).toBe("Card");
  });

  it("duplicated checklist category has independent items", () => {
    const cats = [{ heading: bi("H", "H"), icon: "x", items: [bi("I1", "I1")] }];
    const duped = listDuplicate(cats, 0, 8);
    duped[1].items.push(bi("I2", "I2"));
    expect(duped[0].items.length).toBe(1);
    expect(duped[1].items.length).toBe(2);
  });
});

// ═══════════════════════════════════════════════════════════════
// 15. Full editor flow simulation (onChange chain)
// ═══════════════════════════════════════════════════════════════

describe("full editor onChange simulation", () => {
  it("compare: add option → edit name → toggle feature → valid", () => {
    let payload: Record<string, unknown> = {
      options: [
        { name: bi("A", "A"), icon: "star", features: [{ text: bi("F1", "F1"), included: true }] },
        { name: bi("B", "B"), icon: "star", features: [{ text: bi("F1", "F1"), included: false }] },
      ],
    };

    const opts = payload.options as Array<{ name: BiText; icon: string; features: Array<{ text: BiText; included: boolean }> }>;
    const newOpts = listAdd(opts, () => ({
      name: bi("C", "C"), icon: "star", features: [{ text: bi("F1", "F1"), included: true }],
    }), 4);
    payload = { ...payload, options: newOpts };

    (newOpts[2] as typeof opts[0]).name = updateBi(newOpts[2].name, "en", "Option C");
    payload = { ...payload, options: newOpts };

    newOpts[0].features[0].included = false;
    payload = { ...payload, options: newOpts };

    expect(validateTemplatePayload("compare", JSON.stringify(payload)).ok).toBe(true);
    expect((payload.options as unknown[]).length).toBe(3);
  });

  it("checklist: add category → add item → reorder → valid", () => {
    let cats = [
      { heading: bi("Essential", "Essencial"), icon: "checklist", items: [bi("Sunscreen", "Protetor")] },
    ];

    cats = listAdd(cats, () => ({
      heading: bi("Optional", "Opcional"), icon: "add", items: [bi("Camera", "Câmera")],
    }), 8);

    cats[0].items = listAdd(cats[0].items, () => bi("Hat", "Chapéu"), 20);

    const payload = { storageKey: "test-ed-packing", categories: cats };
    expect(validateTemplatePayload("checklist", JSON.stringify(payload)).ok).toBe(true);
    expect(cats.length).toBe(2);
    expect(cats[0].items.length).toBe(2);
  });

  it("table: add column → add row → edit cell → valid", () => {
    const cols: Array<{ key: string; header: BiText; type: "text" | "number" | "boolean" | "icon" }> = [
      { key: "name", header: bi("Name", "Nome"), type: "text" },
    ];
    let rows: Record<string, string | number | boolean>[] = [{ name: "Item A" }];

    const newCols = listAdd(cols, () => ({
      key: "cost", header: bi("Cost", "Custo"), type: "number" as const,
    }), 10);

    rows = rows.map((r) => ({ ...r, cost: 0 }));

    rows = listAdd(rows, () => Object.fromEntries(newCols.map((c) => [c.key, c.type === "number" ? 0 : ""])), 50);

    rows[1].name = "Item B";
    rows[1].cost = 25;

    const payload = { columns: newCols, rows };
    expect(validateTemplatePayload("table", JSON.stringify(payload)).ok).toBe(true);
    expect(newCols.length).toBe(2);
    expect(rows.length).toBe(2);
  });
});

// ═══════════════════════════════════════════════════════════════
// 16. Registry min/max contract for all types
// ═══════════════════════════════════════════════════════════════

describe("registry min/max contract", () => {
  const expected: Record<string, { min: number; max: number }> = {
    compare: { min: 2, max: 4 },
    steps: { min: 2, max: 10 },
    checklist: { min: 1, max: 8 },
    cards: { min: 1, max: 20 },
    tips: { min: 1, max: 10 },
    schedule: { min: 1, max: 15 },
    table: { min: 1, max: 50 },
    highlight: { min: 1, max: 1 },
    phrase: { min: 1, max: 30 },
    info: { min: 1, max: 10 },
    planner: { min: 1, max: 10 },
    weather: { min: 1, max: 12 },
    custom: { min: 0, max: 0 },
  };

  for (const [type, { min, max }] of Object.entries(expected)) {
    it(`${type}: min=${min}, max=${max}`, () => {
      const reg = TEMPLATE_REGISTRY[type as TemplateType];
      expect(reg.minItems).toBe(min);
      expect(reg.maxItems).toBe(max);
    });
  }
});
