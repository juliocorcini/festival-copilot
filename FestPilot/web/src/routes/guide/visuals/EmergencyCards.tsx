/**
 * Emergency contacts for the "help" article.
 *
 * SOS numbers + Portuguese phrase to show staff.
 * Data from approved help article + PDF page 70 (SOS).
 * Visual reference: PDF pages 51 + 70.
 */

interface EmergencyNumber {
  number: string;
  serviceEn: string;
  servicePt: string;
  icon: string;
  color: string;
}

const NUMBERS: EmergencyNumber[] = [
  { number: "192", serviceEn: "SAMU / Medical", servicePt: "SAMU / Médico", icon: "local_hospital", color: "#e74c3c" },
  { number: "190", serviceEn: "Police", servicePt: "Polícia", icon: "shield", color: "#3498db" },
  { number: "193", serviceEn: "Fire / Rescue", servicePt: "Bombeiros", icon: "local_fire_department", color: "var(--accent)" },
];

const PT_PHRASE = "Preciso de ajuda médica. Estamos perto de ________. Pode chamar a equipe agora?";
const EN_TRANSLATION = "I need medical help. We are near ________. Can you call the medical team now?";

interface Props {
  lang: "en" | "pt";
}

export function EmergencyCards({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual emergency-cards" data-testid="guide-visual-help">
      {/* Emergency numbers */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {NUMBERS.map((n) => (
          <div
            key={n.number}
            className="glass"
            style={{
              flex: "1 1 90px",
              borderRadius: 12,
              padding: "12px 10px",
              textAlign: "center",
              borderTop: `3px solid ${n.color}`,
            }}
          >
            <span className="ms" style={{ fontSize: 24, color: n.color, display: "block", marginBottom: 4 }}>
              {n.icon}
            </span>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)", letterSpacing: 1 }}>
              {n.number}
            </div>
            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
              {lang === "pt" ? n.servicePt : n.serviceEn}
            </div>
          </div>
        ))}
      </div>

      {/* Portuguese phrase to show staff */}
      <div
        className="glass"
        style={{
          borderRadius: 12,
          padding: "14px 14px",
          marginTop: 10,
          borderLeft: "3px solid #e74c3c",
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 700, color: "#e74c3c", textTransform: "uppercase", marginBottom: 6 }}>
          {lang === "pt" ? "Mostre à equipe" : "Show to staff"}
        </div>
        <p style={{ fontSize: 14, color: "var(--ink)", margin: 0, lineHeight: 1.6, fontWeight: 600 }}>
          {PT_PHRASE}
        </p>
        {lang === "en" && (
          <p style={{ fontSize: 12, color: "var(--muted)", margin: "6px 0 0", lineHeight: 1.4, fontStyle: "italic" }}>
            {EN_TRANSLATION}
          </p>
        )}
      </div>

      {/* At the festival tip */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--muted)" }}
      >
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--muted)", verticalAlign: "middle", marginRight: 4 }}>info</span>
          {lang === "pt"
            ? "No festival, procure a equipe e diga qual palco ou portão está mais perto. Peça Achados e Perdidos para itens perdidos."
            : "At the festival, alert staff and name the nearest stage or gate. Ask for Achados e Perdidos for lost items."}
        </p>
      </div>
    </div>
  );
}
