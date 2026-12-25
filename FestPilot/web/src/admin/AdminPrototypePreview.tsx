/**
 * Admin-only prototype preview screen.
 *
 * Shows Guide UX prototypes (A: search-first, B: journey-first) in mobile-sized
 * frames for Julio to compare side-by-side or individually on mobile.
 * Only accessible behind AdminGate (requires admin token).
 */
import { useState } from "react";
import { AdminHeader } from "./AdminUi";

const PROTOTYPES = [
  { id: "a", label: "A — Search-first", src: "/prototype-a-search-first.html" },
  { id: "b", label: "B — Journey-first", src: "/prototype-b-journey-first.html" },
] as const;

type ViewMode = "side-by-side" | "a-only" | "b-only";
type DeviceWidth = 320 | 390 | 430;

const DEVICES: { width: DeviceWidth; label: string }[] = [
  { width: 320, label: "320px (small)" },
  { width: 390, label: "390px (iPhone 14)" },
  { width: 430, label: "430px (iPhone 14 Pro Max)" },
];

export function AdminPrototypePreview(): JSX.Element {
  const [mode, setMode] = useState<ViewMode>("side-by-side");
  const [device, setDevice] = useState<DeviceWidth>(390);

  const protos = mode === "a-only" ? [PROTOTYPES[0]]
    : mode === "b-only" ? [PROTOTYPES[1]]
    : PROTOTYPES;

  return (
    <div>
      <AdminHeader
        eyebrow="Guide UX"
        title="Prototype comparison"
        action={
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, color: "var(--ink-sub)" }}>View:</span>
            {(["side-by-side", "a-only", "b-only"] as const).map((m) => (
              <button
                key={m}
                className={`btn btn-sm ${mode === m ? "" : "btn-ghost"}`}
                onClick={() => setMode(m)}
                style={mode === m ? { background: "var(--accent)", color: "#fff" } : {}}
              >
                {m === "side-by-side" ? "A vs B" : m === "a-only" ? "A only" : "B only"}
              </button>
            ))}
            <span style={{ fontSize: 12, color: "var(--ink-sub)", marginLeft: 8 }}>Device:</span>
            {DEVICES.map((d) => (
              <button
                key={d.width}
                className={`btn btn-sm ${device === d.width ? "" : "btn-ghost"}`}
                onClick={() => setDevice(d.width)}
                style={device === d.width ? { background: "var(--accent)", color: "#fff" } : {}}
              >
                {d.label}
              </button>
            ))}
          </div>
        }
      />

      <div style={{
        display: "flex",
        gap: 24,
        justifyContent: "center",
        flexWrap: "wrap",
        padding: "16px 0",
      }}>
        {protos.map((p) => (
          <div key={p.id} style={{ textAlign: "center" }}>
            <div style={{
              fontSize: 14,
              fontWeight: 700,
              marginBottom: 8,
              color: "var(--ink)",
            }}>
              {p.label}
            </div>
            <div style={{
              width: device,
              height: 844,
              border: "2px solid var(--border)",
              borderRadius: 24,
              overflow: "hidden",
              background: "#000",
              boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
            }}>
              <iframe
                src={p.src}
                title={p.label}
                style={{
                  width: "100%",
                  height: "100%",
                  border: "none",
                }}
              />
            </div>
            <div style={{ fontSize: 11, color: "var(--ink-sub)", marginTop: 4 }}>
              {device}×844 · <a href={p.src} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>Open full</a>
            </div>
          </div>
        ))}
      </div>

      <div style={{
        padding: 16,
        marginTop: 16,
        borderRadius: 8,
        border: "1px solid var(--border)",
        background: "var(--glass)",
        fontSize: 13,
        color: "var(--ink-sub)",
      }}>
        <strong>Instruções:</strong> Compare os protótipos lado a lado ou individualmente.
        Use os botões de device para testar em diferentes larguras.
        Clique "Open full" para abrir cada protótipo em tela cheia no celular.
        <br /><br />
        <strong>Links diretos para mobile:</strong>
        <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>
          <li><code>/prototype-a-search-first.html</code> — Search-first (A)</li>
          <li><code>/prototype-b-journey-first.html</code> — Journey-first (B)</li>
        </ul>
      </div>
    </div>
  );
}
