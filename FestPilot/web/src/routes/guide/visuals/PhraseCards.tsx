/**
 * Portuguese phrase mini-cards for the "phrases" article.
 *
 * Shows 9 useful phrases as cards: Portuguese prominently, English below.
 * Each card has a copy-to-clipboard button for the Portuguese line.
 * Designed for noisy environments — show your phone to the person.
 *
 * Data: extracted from approved phrases.json pageContentEn/Pt pairs.
 * Visual reference: PDF page 57.
 */
import { useCallback, useState } from "react";

// ---------------------------------------------------------------------------
// Phrase data — exact pairs from the approved candidate JSON
// ---------------------------------------------------------------------------

interface Phrase {
  pt: string;
  en: string;
  /** Optional category icon (Material Symbols Rounded name) */
  icon?: string;
}

const PHRASES: Phrase[] = [
  { pt: "Onde fica o embarque?", en: "Where do I board?", icon: "directions_bus" },
  { pt: "É aqui a fila do ônibus para Itu?", en: "Is this the line for the bus to Itu?", icon: "queue" },
  { pt: "Onde posso encher a garrafa?", en: "Where can I refill my bottle?", icon: "water_drop" },
  { pt: "Posso pagar por aproximação?", en: "Can I tap my card?", icon: "contactless" },
  { pt: "A conta, por favor.", en: "Could we get the bill, please?", icon: "receipt_long" },
  { pt: "Esse prato serve duas pessoas?", en: "Does this dish serve two people?", icon: "restaurant" },
  { pt: "Você pode escrever para mim?", en: "Could you write it down for me?", icon: "edit_note" },
  { pt: "Perdi minha pulseira.", en: "I lost my bracelet.", icon: "search" },
  { pt: "Preciso de ajuda. Onde fica o posto médico?", en: "I need help. Where is the first aid post?", icon: "medical_services" },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function PhraseCards({ lang }: Props): JSX.Element {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleCopy = useCallback(async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Fallback: select text
    }
  }, []);

  return (
    <div className="guide-visual phrase-cards" data-testid="guide-visual-phrases">
      {/* Intro */}
      <p style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12, lineHeight: 1.4 }}>
        {lang === "pt"
          ? "Toque para copiar a frase em português e mostre na tela."
          : "Tap to copy the Portuguese phrase and show it on screen."}
      </p>

      {/* Cards grid */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {PHRASES.map((p, i) => (
          <button
            key={i}
            className="glass"
            onClick={() => handleCopy(p.pt, i)}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              padding: "12px 14px",
              borderRadius: 10,
              border: copiedIdx === i ? "1px solid var(--accent)" : "1px solid transparent",
              cursor: "pointer",
              textAlign: "left",
              minHeight: 44,
              width: "100%",
              background: copiedIdx === i ? "rgba(245, 166, 35, 0.08)" : undefined,
              transition: "border-color 0.2s, background 0.2s",
            }}
            aria-label={`Copy: ${p.pt}`}
          >
            {/* Icon */}
            {p.icon && (
              <span
                className="ms"
                style={{
                  fontSize: 20,
                  color: copiedIdx === i ? "var(--accent)" : "var(--muted)",
                  flexShrink: 0,
                  marginTop: 2,
                }}
              >
                {p.icon}
              </span>
            )}

            {/* Text */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)", lineHeight: 1.4 }}>
                {p.pt}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2, lineHeight: 1.3 }}>
                {p.en}
              </div>
            </div>

            {/* Copy indicator */}
            <span
              className="ms"
              style={{
                fontSize: 18,
                color: copiedIdx === i ? "var(--accent)" : "var(--muted)",
                flexShrink: 0,
                opacity: copiedIdx === i ? 1 : 0.5,
                marginTop: 2,
              }}
            >
              {copiedIdx === i ? "check" : "content_copy"}
            </span>
          </button>
        ))}
      </div>

      {/* Disclaimer */}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 10, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Se estiver barulhento, mostre a frase na tela."
          : "If it's too loud to talk, show the phrase on your screen."}
      </p>
    </div>
  );
}
