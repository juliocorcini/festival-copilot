/**
 * Phrase template renderer — language cards with copy-to-clipboard.
 * Candidate file: web/src/routes/guide/visuals/PhraseTemplate.tsx
 *
 * Covers pattern from: PhraseCards.
 * Shows local phrases prominently with translation and optional pronunciation.
 * Tap to copy the local phrase (for showing on screen in noisy venues).
 */
import { useCallback, useState } from "react";
import type { PhrasePayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: PhrasePayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function PhraseTemplate({ data, lang }: Props): JSX.Element {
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

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {data.phrases.map((phrase, i) => {
          const isCopied = copiedIdx === i;
          return (
            <button
              key={i}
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
              aria-label={`Copy: ${phrase.local}`}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)", lineHeight: 1.4 }}>
                  {phrase.local}
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2, lineHeight: 1.3 }}>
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
              >
                {isCopied ? "check" : "content_copy"}
              </span>
            </button>
          );
        })}
      </div>

      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 10, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Se estiver barulhento, mostre a frase na tela."
          : "If it's too loud, show the phrase on your screen."}
      </p>
    </div>
  );
}
