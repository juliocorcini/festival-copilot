/**
 * Phrase template renderer — language cards with copy-to-clipboard.
 * A11y-patched candidate (NOT production).
 *
 * Changes vs original (already C+ rated):
 * 1. role="list" on phrase container
 * 2. <li> with role="listitem" wrapping each button
 * 3. aria-hidden="true" on icon span (decorative)
 * 4. aria-live="polite" on copy feedback
 * 5. lang attributes: local phrase uses optional localeLang prop (not hardcoded)
 *    - localeLang provided → sets lang on local phrase (e.g. "pt-BR" for Brazil, "nl" for Belgium)
 *    - localeLang absent → no lang attribute (honest: we don't know the language)
 * 6. pronunciation in aria-label for screen readers
 */
import { useCallback, useState } from "react";
import type { PhrasePayload, BilingualText } from "../../../domain/guideTemplates";

interface Props {
  data: PhrasePayload;
  lang: "en" | "pt";
  /** BCP-47 tag for the local phrases (e.g. "pt-BR", "nl"). Omit if unknown. */
  localeLang?: string;
}

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function PhraseTemplate({ data, lang, localeLang }: Props): JSX.Element {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleCopy = useCallback(async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch { /* clipboard unavailable */ }
  }, []);

  return (
    <div className="guide-visual phrase-template">
      <p style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12, lineHeight: 1.4 }}>
        {lang === "pt"
          ? "Toque para copiar a frase e mostre na tela."
          : "Tap to copy the phrase and show it on screen."}
      </p>

      <ul
        role="list"
        aria-label={lang === "pt" ? "Frases úteis" : "Useful phrases"}
        style={{ display: "flex", flexDirection: "column", gap: 8, listStyle: "none", margin: 0, padding: 0 }}
      >
        {data.phrases.map((phrase, i) => {
          const isCopied = copiedIdx === i;
          const pronunciationSuffix = phrase.pronunciation ? `, pronounced ${phrase.pronunciation}` : "";
          return (
            <li key={i} role="listitem">
              <button
                className="glass"
                onClick={() => handleCopy(phrase.local, i)}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: isCopied ? "1px solid var(--accent)" : "1px solid transparent",
                  cursor: "pointer",
                  textAlign: "left",
                  minHeight: 44,
                  width: "100%",
                  background: isCopied ? "rgba(245, 166, 35, 0.08)" : undefined,
                  transition: "border-color 0.2s, background 0.2s",
                }}
                aria-label={`${lang === "pt" ? "Copiar" : "Copy"}: ${phrase.local}${pronunciationSuffix}`}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)", lineHeight: 1.4 }}
                    {...(localeLang ? { lang: localeLang } : {})}
                  >
                    {phrase.local}
                  </div>
                  <div
                    style={{ fontSize: 12, color: "var(--muted)", marginTop: 2, lineHeight: 1.3 }}
                    lang={lang}
                  >
                    {t(phrase.translation, lang)}
                  </div>
                  {phrase.pronunciation && (
                    <div style={{ fontSize: 11, color: "var(--accent)", marginTop: 2, fontStyle: "italic" }}>
                      /{phrase.pronunciation}/
                    </div>
                  )}
                </div>
                <span
                  className="ms"
                  style={{
                    fontSize: 18,
                    color: isCopied ? "var(--accent)" : "var(--muted)",
                    flexShrink: 0,
                    opacity: isCopied ? 1 : 0.5,
                    marginTop: 2,
                  }}
                  aria-hidden="true"
                >
                  {isCopied ? "check" : "content_copy"}
                </span>
              </button>
              {isCopied && (
                <span aria-live="polite" className="sr-only" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }}>
                  {lang === "pt" ? "Frase copiada" : "Phrase copied"}
                </span>
              )}
            </li>
          );
        })}
      </ul>

      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 10, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Se estiver barulhento, mostre a frase na tela."
          : "If it's too loud, show the phrase on your screen."}
      </p>
    </div>
  );
}
