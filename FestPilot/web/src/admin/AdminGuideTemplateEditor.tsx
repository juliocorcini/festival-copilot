/**
 * Admin template editor — select type, edit payload JSON, validate, preview.
 *
 * Embedded in AdminGuideScreen's ArticleDetail panel. Uses:
 * - TEMPLATE_REGISTRY / TEMPLATE_TYPES for type list + validation
 * - validateTemplatePayload for domain checks
 * - TemplateRenderer for live preview
 * - adminSend to persist via PUT article endpoint
 */

import { useCallback, useMemo, useState } from "react";
import {
  TEMPLATE_REGISTRY,
  TEMPLATE_TYPES,
  validateTemplatePayload,
  type TemplateType,
} from "../domain/guideTemplates";
import { TemplateRenderer } from "../routes/guide/visuals/TemplateRenderer";
import { adminSend } from "./adminApi";

interface AdminGuideTemplateEditorProps {
  editionSlug: string;
  articleSlug: string;
  revision: number;
  currentType: string | null;
  currentPayload: string | null;
  onSaved: () => void;
}

export function AdminGuideTemplateEditor({
  editionSlug,
  articleSlug,
  revision,
  currentType,
  currentPayload,
  onSaved,
}: AdminGuideTemplateEditorProps): JSX.Element {
  const [templateType, setTemplateType] = useState<string>(currentType ?? "");
  const [payloadJson, setPayloadJson] = useState<string>(
    currentPayload ? formatJson(currentPayload) : "",
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [previewLang, setPreviewLang] = useState<"en" | "pt">("en");
  const [showPreview, setShowPreview] = useState(false);

  const validation = useMemo(() => {
    if (!templateType) return { ok: true, errors: [] as string[] };
    if (!payloadJson.trim()) return { ok: false, errors: ["Payload is empty"] };
    return validateTemplatePayload(templateType, payloadJson);
  }, [templateType, payloadJson]);

  const parsedPayload = useMemo(() => {
    if (!payloadJson.trim()) return null;
    try { return JSON.parse(payloadJson); } catch { return null; }
  }, [payloadJson]);

  const hasChanges = useMemo(() => {
    const typeChanged = (templateType || null) !== currentType;
    const payloadChanged = (() => {
      if (!payloadJson.trim() && !currentPayload) return false;
      try {
        const a = JSON.stringify(JSON.parse(payloadJson));
        const b = currentPayload ? JSON.stringify(JSON.parse(currentPayload)) : "";
        return a !== b;
      } catch { return payloadJson !== (currentPayload ?? ""); }
    })();
    return typeChanged || payloadChanged;
  }, [templateType, payloadJson, currentType, currentPayload]);

  const handleSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const payload: Record<string, unknown> = { expectedRevision: revision };
      if (templateType) {
        payload.templateType = templateType;
        payload.templatePayload = payloadJson.trim() || null;
      } else {
        payload.templateType = null;
        payload.templatePayload = null;
      }
      await adminSend(`/guides/${editionSlug}/articles/${articleSlug}`, "PUT", payload);
      setMessage("✓ Template saved (revision bumped, article demoted to review)");
      onSaved();
    } catch (err: unknown) {
      setMessage(`✗ ${err instanceof Error ? err.message : "Save failed"}`);
    } finally {
      setSaving(false);
    }
  }, [saving, templateType, payloadJson, editionSlug, articleSlug, revision, onSaved]);

  const handleClear = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setMessage(null);
    try {
      await adminSend(`/guides/${editionSlug}/articles/${articleSlug}`, "PUT", {
        expectedRevision: revision,
        templateType: null,
        templatePayload: null,
      });
      setTemplateType("");
      setPayloadJson("");
      setMessage("✓ Template cleared");
      onSaved();
    } catch (err: unknown) {
      setMessage(`✗ ${err instanceof Error ? err.message : "Clear failed"}`);
    } finally {
      setSaving(false);
    }
  }, [saving, editionSlug, articleSlug, revision, onSaved]);

  const registryEntry = templateType ? TEMPLATE_REGISTRY[templateType as TemplateType] : null;

  return (
    <div style={{ border: "1px solid var(--accent, #f5a623)", borderRadius: 8, padding: 12, marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "var(--accent)" }}>
          <span className="ms" style={{ fontSize: 16, verticalAlign: "middle" }}>dashboard_customize</span>
          {" "}Template Editor
        </h4>
        {currentType && (
          <button
            className="btn btn-ghost btn-sm"
            style={{ fontSize: 11, color: "#c33" }}
            disabled={saving}
            onClick={() => void handleClear()}
          >
            Clear template
          </button>
        )}
      </div>

      {/* Type selector */}
      <div style={{ marginBottom: 8 }}>
        <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 2 }}>Template Type</label>
        <select
          value={templateType}
          onChange={(e) => setTemplateType(e.target.value)}
          style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)", fontSize: 13 }}
        >
          <option value="">— None (text-only article) —</option>
          {TEMPLATE_TYPES.map((t) => {
            const reg = TEMPLATE_REGISTRY[t];
            return (
              <option key={t} value={t}>
                {reg.icon} {reg.label.en} ({t}) — v{reg.version}
                {!reg.editorReady ? " [code-only]" : ""}
              </option>
            );
          })}
        </select>
        {registryEntry && (
          <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
            Items: {registryEntry.minItems}–{registryEntry.maxItems}
            {!registryEntry.editorReady && " · ⚠ No visual editor — JSON only"}
          </div>
        )}
      </div>

      {/* Payload JSON editor */}
      {templateType && (
        <>
          <div style={{ marginBottom: 8 }}>
            <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 2 }}>Payload JSON</label>
            <textarea
              value={payloadJson}
              onChange={(e) => setPayloadJson(e.target.value)}
              rows={12}
              spellCheck={false}
              style={{
                width: "100%", padding: 8, borderRadius: 6, border: "1px solid var(--border)",
                background: "var(--bg)", color: "var(--ink)", fontSize: 12, fontFamily: "monospace",
                resize: "vertical", boxSizing: "border-box", lineHeight: 1.4,
              }}
              placeholder={`{\n  // ${registryEntry?.label.en ?? templateType} payload\n}`}
            />
          </div>

          {/* Validation status */}
          <div style={{ marginBottom: 8, fontSize: 12 }}>
            {validation.ok ? (
              <span style={{ color: "#2a8" }}>✓ Payload valid for <b>{templateType}</b></span>
            ) : (
              <div style={{ color: "#c33" }}>
                ✗ Validation errors:
                <ul style={{ margin: "4px 0 0 16px", padding: 0 }}>
                  {validation.errors.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              </div>
            )}
          </div>

          {/* Format button */}
          <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
            <button
              className="btn btn-ghost btn-sm"
              style={{ fontSize: 11 }}
              onClick={() => { try { setPayloadJson(JSON.stringify(JSON.parse(payloadJson), null, 2)); } catch { /* invalid JSON */ } }}
            >
              Format JSON
            </button>
            <button
              className="btn btn-ghost btn-sm"
              style={{ fontSize: 11 }}
              onClick={() => setShowPreview(!showPreview)}
            >
              {showPreview ? "Hide preview" : "Show preview"}
            </button>
            {showPreview && (
              <button
                className="btn btn-ghost btn-sm"
                style={{ fontSize: 11 }}
                onClick={() => setPreviewLang(previewLang === "en" ? "pt" : "en")}
              >
                {previewLang === "en" ? "🇬🇧 EN" : "🇧🇷 PT"}
              </button>
            )}
          </div>

          {/* Live preview */}
          {showPreview && parsedPayload && validation.ok && (
            <div style={{ border: "1px dashed var(--border)", borderRadius: 8, padding: 12, marginBottom: 8, background: "var(--bg)" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted)", marginBottom: 6 }}>
                Preview ({previewLang.toUpperCase()})
              </div>
              <TemplateRenderer
                templateType={templateType as TemplateType}
                payload={parsedPayload}
                lang={previewLang}
                articleSlug={articleSlug}
              />
            </div>
          )}
        </>
      )}

      {/* Save / status */}
      {message && (
        <div style={{
          padding: "6px 10px", marginBottom: 8, borderRadius: 6, fontSize: 12,
          background: message.startsWith("✓") ? "rgba(42,136,66,0.15)" : "rgba(204,51,51,0.15)",
          color: message.startsWith("✓") ? "#2a8" : "#c33",
        }}>
          {message}
        </div>
      )}

      {hasChanges && (
        <button
          className="btn btn-sm"
          style={{ background: "var(--accent)", color: "#000", fontWeight: 700 }}
          disabled={saving || (!templateType && !currentType) || (!!templateType && !validation.ok)}
          onClick={() => void handleSave()}
        >
          {saving ? "Saving…" : "Save template"}
        </button>
      )}
    </div>
  );
}

function formatJson(json: string): string {
  try { return JSON.stringify(JSON.parse(json), null, 2); }
  catch { return json; }
}
