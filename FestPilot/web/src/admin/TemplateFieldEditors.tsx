/**
 * Template Field Editors — friendly UI for all 13 template types.
 *
 * Architecture: reusable primitives + thin type editors + dispatcher.
 * JSON fallback available but NOT the normal path.
 *
 * Integration target: AdminGuideTemplateEditor.tsx
 *   Replace the <textarea> JSON editor with:
 *
 *   <TemplateFieldEditor
 *     type={templateType as TemplateType}
 *     payload={parsedPayload}
 *     onChange={(p) => setPayloadJson(JSON.stringify(p, null, 2))}
 *     edition={editionSlug}
 *     articleSlug={articleSlug}
 *   />
 *
 * File target: web/src/admin/TemplateFieldEditors.tsx
 */
import { useCallback, useState } from "react";
import type { TemplateType } from "../domain/guideTemplates";

// ═══════════════════════════════════════════════════════════════
// Core types
// ═══════════════════════════════════════════════════════════════

interface BiText { en: string; pt: string }

// ═══════════════════════════════════════════════════════════════
// PART 1: Reusable Primitives
// ═══════════════════════════════════════════════════════════════

// --- Style constants ---
const S = {
  border: "1px solid var(--border)",
  glass: "var(--glass)",
  ink: "var(--ink)",
  inkSub: "var(--ink-sub)",
  accent: "var(--accent, #f5a623)",
  radius: 6,
  gap: 6,
  font: 12,
  fontSm: 11,
  fontXs: 10,
};

const inputStyle = {
  width: "100%", padding: "4px 8px", borderRadius: S.radius,
  border: S.border, background: S.glass, color: S.ink,
  fontSize: S.font, boxSizing: "border-box" as const,
};

const textareaStyle = {
  ...inputStyle, minHeight: 60, resize: "vertical" as const, lineHeight: 1.5,
};

const labelStyle = {
  fontSize: S.fontSm, fontWeight: 600 as const, color: S.inkSub,
  display: "block" as const, marginBottom: 2,
};

const langBadge = { fontSize: S.fontXs, color: S.inkSub, marginBottom: 1 };

// --- BilingualField ---

function BilingualField({
  label, en, pt, onEn, onPt, multiline = false, placeholder,
}: {
  label: string;
  en: string; pt: string;
  onEn: (v: string) => void;
  onPt: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
}): JSX.Element {
  const Tag = multiline ? "textarea" : "input";
  const style = multiline ? textareaStyle : inputStyle;
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={labelStyle}>{label}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: S.gap }}>
        <div>
          <div style={langBadge}>🇬🇧 EN</div>
          <Tag value={en} onChange={(e) => onEn(e.target.value)} style={style}
            placeholder={placeholder ? `${placeholder} (EN)` : `${label} (English)`} />
        </div>
        <div>
          <div style={langBadge}>🇧🇷 PT</div>
          <Tag value={pt} onChange={(e) => onPt(e.target.value)} style={style}
            placeholder={placeholder ? `${placeholder} (PT)` : `${label} (Português)`} />
        </div>
      </div>
    </div>
  );
}

// --- IconField ---

function IconField({ label, value, onChange }: {
  label?: string; value: string; onChange: (v: string) => void;
}): JSX.Element {
  return (
    <div style={{ marginBottom: 8 }}>
      {label && <div style={labelStyle}>{label}</div>}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input value={value} onChange={(e) => onChange(e.target.value)}
          style={{ ...inputStyle, width: 160 }}
          placeholder="Material Symbol" />
        {value && <span className="ms" style={{ fontSize: 20 }}>{value}</span>}
        <a href="https://fonts.google.com/icons" target="_blank" rel="noreferrer"
          style={{ fontSize: S.fontXs, color: S.accent }}>Browse</a>
      </div>
    </div>
  );
}

// --- NumberField ---

function NumberField({ label, value, onChange, unit, min, max, step, width }: {
  label: string; value: number; onChange: (v: number) => void;
  unit?: string; min?: number; max?: number; step?: number; width?: number;
}): JSX.Element {
  return (
    <div style={{ display: "inline-flex", flexDirection: "column", marginRight: 12, marginBottom: 8 }}>
      <div style={labelStyle}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <input type="number" value={value} onChange={(e) => onChange(+e.target.value)}
          min={min} max={max} step={step}
          style={{ ...inputStyle, width: width ?? 70 }} />
        {unit && <span style={{ fontSize: S.fontXs, color: S.inkSub }}>{unit}</span>}
      </div>
    </div>
  );
}

// --- TextField (single-language) ---

function TextField({ label, value, onChange, placeholder, width }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; width?: string;
}): JSX.Element {
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={labelStyle}>{label}</div>
      <input value={value} onChange={(e) => onChange(e.target.value)}
        style={{ ...inputStyle, width: width ?? "100%" }} placeholder={placeholder} />
    </div>
  );
}

// --- SelectField ---

function SelectField<V extends string>({ label, value, onChange, options }: {
  label: string;
  value: V;
  onChange: (v: V) => void;
  options: Array<{ value: V; label: string }>;
}): JSX.Element {
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={labelStyle}>{label}</div>
      <select value={value} onChange={(e) => onChange(e.target.value as V)}
        style={{ ...inputStyle, width: "auto" }}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

// --- CheckField ---

function CheckField({ label, checked, onChange }: {
  label: string; checked: boolean; onChange: (v: boolean) => void;
}): JSX.Element {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: S.fontSm, cursor: "pointer", marginBottom: 4 }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

// --- ItemList: generic reorderable list ---

interface ItemListProps<T> {
  label: string;
  items: T[];
  onChange: (items: T[]) => void;
  renderItem: (item: T, index: number, update: (item: T) => void) => JSX.Element;
  createItem: () => T;
  itemLabel?: (item: T, index: number) => string;
  min?: number;
  max?: number;
}

function ItemList<T>({
  label, items, onChange, renderItem, createItem, itemLabel, min = 0, max = 50,
}: ItemListProps<T>): JSX.Element {
  const add = () => { if (items.length < max) onChange([...items, createItem()]); };
  const remove = (i: number) => { if (items.length > min) onChange(items.filter((_, j) => j !== i)); };
  const duplicate = (i: number) => {
    if (items.length >= max) return;
    const copy = JSON.parse(JSON.stringify(items[i])) as T;
    const next = [...items];
    next.splice(i + 1, 0, copy);
    onChange(next);
  };
  const moveUp = (i: number) => {
    if (i === 0) return;
    const next = [...items];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    onChange(next);
  };
  const moveDown = (i: number) => {
    if (i >= items.length - 1) return;
    const next = [...items];
    [next[i], next[i + 1]] = [next[i + 1], next[i]];
    onChange(next);
  };
  const update = (i: number) => (item: T) => {
    const next = [...items]; next[i] = item; onChange(next);
  };

  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <div style={labelStyle}>{label} ({items.length}{max < 50 ? `/${max}` : ""})</div>
        <button className="btn btn-ghost btn-sm" onClick={add}
          disabled={items.length >= max}
          style={{ fontSize: S.fontXs, color: S.accent }}>
          + Add
        </button>
      </div>
      {items.map((item, i) => (
        <div key={i} style={{
          padding: 8, marginBottom: S.gap, borderRadius: S.radius,
          border: S.border, background: "rgba(0,0,0,0.02)",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
            <span style={{ fontSize: S.fontSm, fontWeight: 700 }}>
              {itemLabel ? itemLabel(item, i) : `#${i + 1}`}
            </span>
            <div style={{ display: "flex", gap: 2 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => moveUp(i)} disabled={i === 0}
                title="Move up" style={{ fontSize: S.fontXs, padding: "0 4px" }}>↑</button>
              <button className="btn btn-ghost btn-sm" onClick={() => moveDown(i)} disabled={i >= items.length - 1}
                title="Move down" style={{ fontSize: S.fontXs, padding: "0 4px" }}>↓</button>
              <button className="btn btn-ghost btn-sm" onClick={() => duplicate(i)} disabled={items.length >= max}
                title="Duplicate" style={{ fontSize: S.fontXs, padding: "0 4px" }}>⧉</button>
              <button className="btn btn-ghost btn-sm" onClick={() => remove(i)} disabled={items.length <= min}
                title="Remove" style={{ fontSize: S.fontXs, padding: "0 4px", color: "#c33" }}>✕</button>
            </div>
          </div>
          {renderItem(item, i, update(i))}
        </div>
      ))}
      {items.length === 0 && <div style={{ fontSize: S.fontSm, color: S.inkSub, padding: 8 }}>No items. Click + Add.</div>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// PART 2: Type-Specific Editors (using primitives)
// ═══════════════════════════════════════════════════════════════

// --- Helpers ---
function bi(en = "", pt = ""): BiText { return { en, pt }; }
function updateBi(obj: BiText, lang: "en" | "pt", val: string): BiText {
  return { ...obj, [lang]: val };
}

// --- Compare ---

interface CompareOption { name: BiText; icon: string; headline?: BiText; color?: string; features: Array<{ text: BiText; included: boolean }> }

function CompareEditor({ payload, onChange }: EditorProps): JSX.Element {
  const options = (payload.options ?? []) as CompareOption[];
  const setOpts = (opts: CompareOption[]) => onChange({ ...payload, options: opts });

  return (
    <ItemList<CompareOption>
      label="Options"
      items={options}
      onChange={setOpts}
      min={2}
      max={6}
      createItem={() => ({ name: bi("New option", "Nova opção"), icon: "star", features: [] })}
      itemLabel={(o) => o.name.en || "Option"}
      renderItem={(opt, _i, update) => (
        <>
          <BilingualField label="Name" en={opt.name.en} pt={opt.name.pt}
            onEn={(v) => update({ ...opt, name: updateBi(opt.name, "en", v) })}
            onPt={(v) => update({ ...opt, name: updateBi(opt.name, "pt", v) })} />
          <div style={{ display: "flex", gap: 12 }}>
            <IconField label="Icon" value={opt.icon} onChange={(v) => update({ ...opt, icon: v })} />
            <TextField label="Color" value={opt.color ?? ""} onChange={(v) => update({ ...opt, color: v || undefined })} placeholder="#hex" width="100px" />
          </div>
          {opt.headline && (
            <BilingualField label="Headline" en={opt.headline.en} pt={opt.headline.pt}
              onEn={(v) => update({ ...opt, headline: updateBi(opt.headline!, "en", v) })}
              onPt={(v) => update({ ...opt, headline: updateBi(opt.headline!, "pt", v) })} />
          )}
          <ItemList<{ text: BiText; included: boolean }>
            label="Features"
            items={opt.features}
            onChange={(f) => update({ ...opt, features: f })}
            createItem={() => ({ text: bi(), included: true })}
            renderItem={(f, _fi, uf) => (
              <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                <CheckField label="" checked={f.included} onChange={(v) => uf({ ...f, included: v })} />
                <input value={f.text.en} onChange={(e) => uf({ ...f, text: updateBi(f.text, "en", e.target.value) })}
                  placeholder="EN" style={{ ...inputStyle, flex: 1 }} />
                <input value={f.text.pt} onChange={(e) => uf({ ...f, text: updateBi(f.text, "pt", e.target.value) })}
                  placeholder="PT" style={{ ...inputStyle, flex: 1 }} />
              </div>
            )}
          />
        </>
      )}
    />
  );
}

// --- Steps ---

interface StepItem { icon: string; heading: BiText; text: BiText }

function StepsEditor({ payload, onChange }: EditorProps): JSX.Element {
  const steps = (payload.steps ?? []) as StepItem[];
  return (
    <ItemList<StepItem>
      label="Steps"
      items={steps}
      onChange={(s) => onChange({ ...payload, steps: s })}
      min={1}
      max={20}
      createItem={() => ({ icon: `looks_${steps.length + 1}`, heading: bi(), text: bi() })}
      itemLabel={(s, i) => `Step ${i + 1}: ${s.heading.en || "..."}`}
      renderItem={(s, _i, u) => (
        <>
          <IconField label="Icon" value={s.icon} onChange={(v) => u({ ...s, icon: v })} />
          <BilingualField label="Heading" en={s.heading.en} pt={s.heading.pt}
            onEn={(v) => u({ ...s, heading: updateBi(s.heading, "en", v) })}
            onPt={(v) => u({ ...s, heading: updateBi(s.heading, "pt", v) })} />
          <BilingualField label="Text" en={s.text.en} pt={s.text.pt} multiline
            onEn={(v) => u({ ...s, text: updateBi(s.text, "en", v) })}
            onPt={(v) => u({ ...s, text: updateBi(s.text, "pt", v) })} />
        </>
      )}
    />
  );
}

// --- Checklist ---

interface ChecklistCategory { heading: BiText; icon: string; items: BiText[] }

function ChecklistEditor({ payload, onChange, edition, articleSlug }: EditorProps & { edition: string; articleSlug: string }): JSX.Element {
  const storageKey = (payload.storageKey ?? `${edition}-${articleSlug}`) as string;
  const categories = (payload.categories ?? []) as ChecklistCategory[];

  return (
    <>
      <TextField label="Storage Key (edition-scoped, prevents cross-edition bleed)"
        value={storageKey}
        onChange={(v) => onChange({ ...payload, storageKey: v })}
        placeholder={`${edition}-${articleSlug}`} />
      <ItemList<ChecklistCategory>
        label="Categories"
        items={categories}
        onChange={(c) => onChange({ ...payload, storageKey, categories: c })}
        min={1}
        max={15}
        createItem={() => ({ heading: bi(), icon: "checklist", items: [bi()] })}
        itemLabel={(c) => c.heading.en || "Category"}
        renderItem={(cat, _ci, uc) => (
          <>
            <BilingualField label="Heading" en={cat.heading.en} pt={cat.heading.pt}
              onEn={(v) => uc({ ...cat, heading: updateBi(cat.heading, "en", v) })}
              onPt={(v) => uc({ ...cat, heading: updateBi(cat.heading, "pt", v) })} />
            <IconField label="Icon" value={cat.icon} onChange={(v) => uc({ ...cat, icon: v })} />
            <ItemList<BiText>
              label="Items"
              items={cat.items}
              onChange={(items) => uc({ ...cat, items })}
              createItem={() => bi()}
              renderItem={(item, _ii, ui) => (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                  <input value={item.en} onChange={(e) => ui(updateBi(item, "en", e.target.value))}
                    placeholder="EN" style={inputStyle} />
                  <input value={item.pt} onChange={(e) => ui(updateBi(item, "pt", e.target.value))}
                    placeholder="PT" style={inputStyle} />
                </div>
              )}
            />
          </>
        )}
      />
    </>
  );
}

// --- Cards ---

interface CardItem { icon: string; heading: BiText; text: BiText; metric?: string; link?: string }

function CardsEditor({ payload, onChange }: EditorProps): JSX.Element {
  const cards = (payload.cards ?? []) as CardItem[];
  return (
    <ItemList<CardItem>
      label="Cards"
      items={cards}
      onChange={(c) => onChange({ ...payload, cards: c })}
      min={1}
      max={20}
      createItem={() => ({ icon: "info", heading: bi(), text: bi() })}
      itemLabel={(c) => c.heading.en || "Card"}
      renderItem={(card, _i, u) => (
        <>
          <IconField label="Icon" value={card.icon} onChange={(v) => u({ ...card, icon: v })} />
          <BilingualField label="Heading" en={card.heading.en} pt={card.heading.pt}
            onEn={(v) => u({ ...card, heading: updateBi(card.heading, "en", v) })}
            onPt={(v) => u({ ...card, heading: updateBi(card.heading, "pt", v) })} />
          <BilingualField label="Text" en={card.text.en} pt={card.text.pt} multiline
            onEn={(v) => u({ ...card, text: updateBi(card.text, "en", v) })}
            onPt={(v) => u({ ...card, text: updateBi(card.text, "pt", v) })} />
          <TextField label="Metric (optional)" value={card.metric ?? ""} onChange={(v) => u({ ...card, metric: v || undefined })} placeholder="e.g. €25/day" />
          <TextField label="Link (optional)" value={card.link ?? ""} onChange={(v) => u({ ...card, link: v || undefined })} placeholder="https://..." />
        </>
      )}
    />
  );
}

// --- Tips ---

type TipLevel = "high" | "medium" | "low";
interface TipItem { icon: string; heading: BiText; text: BiText; level: TipLevel }
const LEVEL_OPTIONS: Array<{ value: TipLevel; label: string }> = [
  { value: "high", label: "🔴 High" },
  { value: "medium", label: "🟡 Medium" },
  { value: "low", label: "🟢 Low" },
];

function TipsEditor({ payload, onChange }: EditorProps): JSX.Element {
  const tips = (payload.tips ?? []) as TipItem[];
  return (
    <ItemList<TipItem>
      label="Tips"
      items={tips}
      onChange={(t) => onChange({ ...payload, tips: t })}
      min={1}
      max={20}
      createItem={() => ({ icon: "lightbulb", heading: bi(), text: bi(), level: "medium" as TipLevel })}
      itemLabel={(t) => `${t.level === "high" ? "🔴" : t.level === "medium" ? "🟡" : "🟢"} ${t.heading.en || "Tip"}`}
      renderItem={(tip, _i, u) => (
        <>
          <div style={{ display: "flex", gap: 12 }}>
            <IconField label="Icon" value={tip.icon} onChange={(v) => u({ ...tip, icon: v })} />
            <SelectField label="Priority" value={tip.level} onChange={(v: TipLevel) => u({ ...tip, level: v })} options={LEVEL_OPTIONS} />
          </div>
          <BilingualField label="Heading" en={tip.heading.en} pt={tip.heading.pt}
            onEn={(v) => u({ ...tip, heading: updateBi(tip.heading, "en", v) })}
            onPt={(v) => u({ ...tip, heading: updateBi(tip.heading, "pt", v) })} />
          <BilingualField label="Text" en={tip.text.en} pt={tip.text.pt} multiline
            onEn={(v) => u({ ...tip, text: updateBi(tip.text, "en", v) })}
            onPt={(v) => u({ ...tip, text: updateBi(tip.text, "pt", v) })} />
        </>
      )}
    />
  );
}

// --- Schedule ---

interface ScheduleEntry { label: BiText; date?: string; time?: string; endTime?: string; highlight?: boolean }

function ScheduleEditor({ payload, onChange }: EditorProps): JSX.Element {
  const entries = (payload.entries ?? []) as ScheduleEntry[];
  return (
    <ItemList<ScheduleEntry>
      label="Schedule Entries"
      items={entries}
      onChange={(e) => onChange({ ...payload, entries: e })}
      min={1}
      max={30}
      createItem={() => ({ label: bi() })}
      itemLabel={(e) => `${e.time ?? ""} ${e.label.en || "Event"}`}
      renderItem={(entry, _i, u) => (
        <>
          <BilingualField label="Label" en={entry.label.en} pt={entry.label.pt}
            onEn={(v) => u({ ...entry, label: updateBi(entry.label, "en", v) })}
            onPt={(v) => u({ ...entry, label: updateBi(entry.label, "pt", v) })} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <div>
              <div style={labelStyle}>Date</div>
              <input type="date" value={entry.date ?? ""} onChange={(e) => u({ ...entry, date: e.target.value || undefined })}
                style={{ ...inputStyle, width: 150 }} />
            </div>
            <div>
              <div style={labelStyle}>Start</div>
              <input type="time" value={entry.time ?? ""} onChange={(e) => u({ ...entry, time: e.target.value || undefined })}
                style={{ ...inputStyle, width: 110 }} />
            </div>
            <div>
              <div style={labelStyle}>End</div>
              <input type="time" value={entry.endTime ?? ""} onChange={(e) => u({ ...entry, endTime: e.target.value || undefined })}
                style={{ ...inputStyle, width: 110 }} />
            </div>
            <CheckField label="Highlight" checked={entry.highlight ?? false} onChange={(v) => u({ ...entry, highlight: v })} />
          </div>
        </>
      )}
    />
  );
}

// --- Table ---

// --- Table (aligned with TablePayload: columns: TableColumn[], rows: Record[]) ---

interface TableCol { key: string; header: BiText; type: "text" | "number" | "boolean" | "icon"; align?: string }
const COL_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "boolean", label: "Boolean" },
  { value: "icon", label: "Icon" },
];

function TableEditor({ payload, onChange }: EditorProps): JSX.Element {
  const columns = (payload.columns ?? [{ key: "col1", header: bi("Column 1", "Coluna 1"), type: "text" }]) as TableCol[];
  const rows = (payload.rows ?? [{}]) as Record<string, string | number | boolean>[];

  const setColumns = (cols: TableCol[]) => {
    const colKeys = new Set(cols.map((c) => c.key));
    const cleanRows = rows.map((r) => {
      const clean: Record<string, string | number | boolean> = {};
      for (const key of colKeys) { clean[key] = r[key] ?? ""; }
      return clean;
    });
    onChange({ ...payload, columns: cols, rows: cleanRows });
  };

  return (
    <>
      <ItemList<TableCol>
        label="Columns"
        items={columns}
        onChange={setColumns}
        min={1}
        max={10}
        createItem={() => ({ key: `col${columns.length + 1}`, header: bi("Column", "Coluna"), type: "text" as const })}
        itemLabel={(c, i) => `${c.header.en || `Col ${i + 1}`} (${c.key})`}
        renderItem={(col, _i, u) => (
          <>
            <div style={{ display: "flex", gap: 8, marginBottom: 4 }}>
              <TextField label="Key" value={col.key} onChange={(v) => u({ ...col, key: v.replace(/[^a-zA-Z0-9_]/g, "") })} placeholder="column_key" width="120px" />
              <SelectField label="Type" value={col.type} onChange={(v) => u({ ...col, type: v as TableCol["type"] })} options={COL_TYPE_OPTIONS} />
            </div>
            <BilingualField label="Header" en={col.header.en} pt={col.header.pt}
              onEn={(v) => u({ ...col, header: updateBi(col.header, "en", v) })}
              onPt={(v) => u({ ...col, header: updateBi(col.header, "pt", v) })} />
          </>
        )}
      />
      <ItemList<Record<string, string | number | boolean>>
        label="Rows"
        items={rows}
        onChange={(r) => onChange({ ...payload, columns, rows: r })}
        min={1}
        max={50}
        createItem={() => Object.fromEntries(columns.map((c) => [c.key, ""]))}
        itemLabel={(_r, i) => `Row ${i + 1}`}
        renderItem={(row, _ri, uRow) => (
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${columns.length}, 1fr)`, gap: 4 }}>
            {columns.map((col) => (
              <div key={col.key}>
                <div style={{ fontSize: S.fontXs, color: S.inkSub }}>{col.header.en || col.key}</div>
                <input value={String(row[col.key] ?? "")}
                  onChange={(e) => {
                    const val = col.type === "number" ? (Number(e.target.value) || 0) :
                                col.type === "boolean" ? (e.target.value === "true") :
                                e.target.value;
                    uRow({ ...row, [col.key]: val });
                  }}
                  placeholder={col.type === "boolean" ? "true/false" : col.type}
                  style={inputStyle} />
              </div>
            ))}
          </div>
        )}
      />
      {payload.caption !== undefined && (
        <BilingualField label="Caption" en={(payload.caption as BiText)?.en ?? ""} pt={(payload.caption as BiText)?.pt ?? ""}
          onEn={(v) => onChange({ ...payload, caption: { ...(payload.caption as BiText ?? bi()), en: v } })}
          onPt={(v) => onChange({ ...payload, caption: { ...(payload.caption as BiText ?? bi()), pt: v } })} />
      )}
    </>
  );
}

// --- Highlight ---

function HighlightEditor({ payload, onChange }: EditorProps): JSX.Element {
  const p = payload as { name?: BiText; icon?: string; description?: BiText; features?: BiText[]; link?: string };
  return (
    <>
      <BilingualField label="Name" en={p.name?.en ?? ""} pt={p.name?.pt ?? ""}
        onEn={(v) => onChange({ ...payload, name: { ...(p.name ?? bi()), en: v } })}
        onPt={(v) => onChange({ ...payload, name: { ...(p.name ?? bi()), pt: v } })} />
      <IconField label="Icon" value={p.icon ?? ""} onChange={(v) => onChange({ ...payload, icon: v })} />
      <BilingualField label="Description" en={p.description?.en ?? ""} pt={p.description?.pt ?? ""} multiline
        onEn={(v) => onChange({ ...payload, description: { ...(p.description ?? bi()), en: v } })}
        onPt={(v) => onChange({ ...payload, description: { ...(p.description ?? bi()), pt: v } })} />
      <TextField label="Link (optional)" value={p.link ?? ""} onChange={(v) => onChange({ ...payload, link: v || undefined })} placeholder="https://..." />
      <ItemList<BiText>
        label="Features"
        items={p.features ?? []}
        onChange={(f) => onChange({ ...payload, features: f })}
        createItem={() => bi()}
        renderItem={(f, _i, u) => (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
            <input value={f.en} onChange={(e) => u(updateBi(f, "en", e.target.value))} placeholder="EN" style={inputStyle} />
            <input value={f.pt} onChange={(e) => u(updateBi(f, "pt", e.target.value))} placeholder="PT" style={inputStyle} />
          </div>
        )}
      />
    </>
  );
}

// --- Phrase ---

interface PhraseItem { local: string; pronunciation?: string; translation: BiText }

function PhraseEditor({ payload, onChange }: EditorProps): JSX.Element {
  const phrases = (payload.phrases ?? []) as PhraseItem[];
  return (
    <ItemList<PhraseItem>
      label="Phrases"
      items={phrases}
      onChange={(p) => onChange({ ...payload, phrases: p })}
      min={1}
      max={40}
      createItem={() => ({ local: "", translation: bi() })}
      itemLabel={(p) => p.local || "Phrase"}
      renderItem={(phrase, _i, u) => (
        <>
          <TextField label="Local phrase (original language)" value={phrase.local} onChange={(v) => u({ ...phrase, local: v })} placeholder="e.g. Bonjour" />
          <TextField label="Pronunciation (optional)" value={phrase.pronunciation ?? ""} onChange={(v) => u({ ...phrase, pronunciation: v || undefined })} placeholder="phonetic guide" />
          <BilingualField label="Translation" en={phrase.translation.en} pt={phrase.translation.pt}
            onEn={(v) => u({ ...phrase, translation: updateBi(phrase.translation, "en", v) })}
            onPt={(v) => u({ ...phrase, translation: updateBi(phrase.translation, "pt", v) })} />
        </>
      )}
    />
  );
}

// --- Info ---

interface InfoBlock { icon: string; heading: BiText; text: BiText }

function InfoEditor({ payload, onChange }: EditorProps): JSX.Element {
  const blocks = (payload.blocks ?? []) as InfoBlock[];
  return (
    <ItemList<InfoBlock>
      label="Info Blocks"
      items={blocks}
      onChange={(b) => onChange({ ...payload, blocks: b })}
      min={1}
      max={20}
      createItem={() => ({ icon: "info", heading: bi(), text: bi() })}
      itemLabel={(b) => b.heading.en || "Info"}
      renderItem={(block, _i, u) => (
        <>
          <IconField label="Icon" value={block.icon} onChange={(v) => u({ ...block, icon: v })} />
          <BilingualField label="Heading" en={block.heading.en} pt={block.heading.pt}
            onEn={(v) => u({ ...block, heading: updateBi(block.heading, "en", v) })}
            onPt={(v) => u({ ...block, heading: updateBi(block.heading, "pt", v) })} />
          <BilingualField label="Text" en={block.text.en} pt={block.text.pt} multiline
            onEn={(v) => u({ ...block, text: updateBi(block.text, "en", v) })}
            onPt={(v) => u({ ...block, text: updateBi(block.text, "pt", v) })} />
        </>
      )}
    />
  );
}

// --- Planner ---

interface PlannerDest { name: BiText; description: BiText; icon: string }

function PlannerEditor({ payload, onChange }: EditorProps): JSX.Element {
  const destinations = (payload.destinations ?? []) as PlannerDest[];
  return (
    <ItemList<PlannerDest>
      label="Destinations"
      items={destinations}
      onChange={(d) => onChange({ ...payload, destinations: d })}
      min={1}
      max={15}
      createItem={() => ({ name: bi(), description: bi(), icon: "place" })}
      itemLabel={(d) => d.name.en || "Destination"}
      renderItem={(dest, _i, u) => (
        <>
          <IconField label="Icon" value={dest.icon} onChange={(v) => u({ ...dest, icon: v })} />
          <BilingualField label="Name" en={dest.name.en} pt={dest.name.pt}
            onEn={(v) => u({ ...dest, name: updateBi(dest.name, "en", v) })}
            onPt={(v) => u({ ...dest, name: updateBi(dest.name, "pt", v) })} />
          <BilingualField label="Description" en={dest.description.en} pt={dest.description.pt} multiline
            onEn={(v) => u({ ...dest, description: updateBi(dest.description, "en", v) })}
            onPt={(v) => u({ ...dest, description: updateBi(dest.description, "pt", v) })} />
        </>
      )}
    />
  );
}

// --- Weather ---

interface WeatherMonth { month: BiText; tempHigh: number; tempLow: number; rain: number; icon: string }

function WeatherEditor({ payload, onChange }: EditorProps): JSX.Element {
  const months = (payload.months ?? []) as WeatherMonth[];
  return (
    <ItemList<WeatherMonth>
      label="Months"
      items={months}
      onChange={(m) => onChange({ ...payload, months: m })}
      min={1}
      max={12}
      createItem={() => ({ month: bi("Month", "Mês"), tempHigh: 20, tempLow: 10, rain: 50, icon: "thermostat" })}
      itemLabel={(m) => `${m.month.en}: ${m.tempLow}–${m.tempHigh}°C`}
      renderItem={(m, _i, u) => (
        <>
          <BilingualField label="Month" en={m.month.en} pt={m.month.pt}
            onEn={(v) => u({ ...m, month: updateBi(m.month, "en", v) })}
            onPt={(v) => u({ ...m, month: updateBi(m.month, "pt", v) })} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <NumberField label="High" value={m.tempHigh} onChange={(v) => u({ ...m, tempHigh: v })} unit="°C" min={-30} max={60} />
            <NumberField label="Low" value={m.tempLow} onChange={(v) => u({ ...m, tempLow: v })} unit="°C" min={-30} max={60} />
            <NumberField label="Rain" value={m.rain} onChange={(v) => u({ ...m, rain: v })} unit="mm" min={0} max={500} />
            <IconField value={m.icon} onChange={(v) => u({ ...m, icon: v })} />
          </div>
        </>
      )}
    />
  );
}

// ═══════════════════════════════════════════════════════════════
// PART 3: Dispatcher + JSON Fallback
// ═══════════════════════════════════════════════════════════════

interface EditorProps {
  payload: Record<string, unknown>;
  onChange: (p: Record<string, unknown>) => void;
}

function JsonFallback({ payload, onChange }: EditorProps): JSX.Element {
  const [raw, setRaw] = useState(JSON.stringify(payload, null, 2));
  const [err, setErr] = useState<string | null>(null);

  const apply = useCallback(() => {
    try { onChange(JSON.parse(raw)); setErr(null); }
    catch (e) { setErr(e instanceof Error ? e.message : "Invalid JSON"); }
  }, [raw, onChange]);

  return (
    <div>
      <div style={{ fontSize: S.fontSm, color: "#c8a020", marginBottom: 4 }}>
        ⚠ Raw JSON editor — prefer the visual editor above when available
      </div>
      <textarea value={raw} onChange={(e) => setRaw(e.target.value)}
        style={{ ...textareaStyle, minHeight: 200, fontFamily: "monospace" }} />
      {err && <div style={{ color: "#c33", fontSize: S.fontSm }}>{err}</div>}
      <button className="btn btn-ghost btn-sm" onClick={apply} style={{ marginTop: 4 }}>Apply JSON</button>
    </div>
  );
}

// --- Main exported dispatcher ---

export interface TemplateFieldEditorProps {
  type: TemplateType;
  payload: Record<string, unknown>;
  onChange: (p: Record<string, unknown>) => void;
  edition: string;
  articleSlug: string;
}

export function TemplateFieldEditor({ type, payload, onChange, edition, articleSlug }: TemplateFieldEditorProps): JSX.Element {
  const [mode, setMode] = useState<"visual" | "json">(type === "custom" ? "json" : "visual");

  const editor = (() => {
    if (mode === "json") return <JsonFallback payload={payload} onChange={onChange} />;
    switch (type) {
      case "compare": return <CompareEditor payload={payload} onChange={onChange} />;
      case "steps": return <StepsEditor payload={payload} onChange={onChange} />;
      case "checklist": return <ChecklistEditor payload={payload} onChange={onChange} edition={edition} articleSlug={articleSlug} />;
      case "cards": return <CardsEditor payload={payload} onChange={onChange} />;
      case "tips": return <TipsEditor payload={payload} onChange={onChange} />;
      case "schedule": return <ScheduleEditor payload={payload} onChange={onChange} />;
      case "table": return <TableEditor payload={payload} onChange={onChange} />;
      case "highlight": return <HighlightEditor payload={payload} onChange={onChange} />;
      case "phrase": return <PhraseEditor payload={payload} onChange={onChange} />;
      case "info": return <InfoEditor payload={payload} onChange={onChange} />;
      case "planner": return <PlannerEditor payload={payload} onChange={onChange} />;
      case "weather": return <WeatherEditor payload={payload} onChange={onChange} />;
      case "custom": return <JsonFallback payload={payload} onChange={onChange} />;
      default: return <JsonFallback payload={payload} onChange={onChange} />;
    }
  })();

  return (
    <div>
      {/* Mode toggle — only show if type !== custom */}
      {type !== "custom" && (
        <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
          <button className={`btn btn-ghost btn-sm`}
            style={{ fontSize: S.fontXs, fontWeight: mode === "visual" ? 700 : 400, borderBottom: mode === "visual" ? `2px solid ${S.accent}` : "none" }}
            onClick={() => setMode("visual")}>
            🎨 Visual Editor
          </button>
          <button className={`btn btn-ghost btn-sm`}
            style={{ fontSize: S.fontXs, fontWeight: mode === "json" ? 700 : 400, borderBottom: mode === "json" ? `2px solid ${S.accent}` : "none" }}
            onClick={() => setMode("json")}>
            {`{}`} JSON
          </button>
        </div>
      )}
      {editor}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// PART 4: Default Payloads / Presets
// ═══════════════════════════════════════════════════════════════

export function defaultPayload(type: TemplateType, edition: string, slug: string): Record<string, unknown> {
  switch (type) {
    case "compare": return {
      options: [
        { name: bi("Option A", "Opção A"), icon: "star", features: [{ text: bi("Feature 1", "Recurso 1"), included: true }] },
        { name: bi("Option B", "Opção B"), icon: "star_half", features: [{ text: bi("Feature 1", "Recurso 1"), included: false }] },
      ],
    };
    case "steps": return {
      steps: [
        { icon: "looks_one", heading: bi("First step", "Primeiro passo"), text: bi("Description here", "Descrição aqui") },
        { icon: "looks_two", heading: bi("Second step", "Segundo passo"), text: bi("Description here", "Descrição aqui") },
      ],
    };
    case "checklist": return {
      storageKey: `${edition}-${slug}`,
      categories: [{ heading: bi("Essential", "Essencial"), icon: "checklist", items: [bi("Item 1", "Item 1"), bi("Item 2", "Item 2")] }],
    };
    case "cards": return {
      cards: [{ icon: "info", heading: bi("Card title", "Título do card"), text: bi("Description", "Descrição") }],
    };
    case "tips": return {
      tips: [{ icon: "lightbulb", heading: bi("Important tip", "Dica importante"), text: bi("Details", "Detalhes"), level: "medium" }],
    };
    case "schedule": return {
      entries: [{ label: bi("Event name", "Nome do evento"), time: "12:00" }],
    };
    case "table": return {
      columns: [
        { key: "col1", header: bi("Column 1", "Coluna 1"), type: "text" },
        { key: "col2", header: bi("Column 2", "Coluna 2"), type: "text" },
      ],
      rows: [{ col1: "Value A", col2: "Value B" }],
    };
    case "highlight": return {
      name: bi("Highlight title", "Título destaque"), icon: "star", description: bi("Description", "Descrição"), features: [bi("Feature", "Recurso")],
    };
    case "phrase": return {
      phrases: [{ local: "Olá", pronunciation: "oh-LAH", translation: bi("Hello / Common greeting", "Olá / Saudação comum") }],
    };
    case "info": return {
      blocks: [{ icon: "info", heading: bi("Info heading", "Título info"), text: bi("Details", "Detalhes") }],
    };
    case "planner": return {
      destinations: [{ name: bi("Destination", "Destino"), description: bi("How to get there", "Como chegar"), icon: "place" }],
    };
    case "weather": return {
      months: [{ month: bi("Month", "Mês"), tempHigh: 25, tempLow: 15, rain: 50, icon: "thermostat" }],
    };
    case "custom": return {};
  }
}
