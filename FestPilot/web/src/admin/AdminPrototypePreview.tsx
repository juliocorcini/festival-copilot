/**
 * Admin-only prototype preview screen.
 *
 * Fetches prototype HTML from the authenticated Worker endpoint
 * (GET /admin/prototypes/a|b with x-admin-token), then renders via
 * srcdoc iframe. Draft content NEVER touches public URLs.
 */
import { useEffect, useState } from "react";
import { AdminHeader } from "./AdminUi";
import { API_BASE } from "../data/api";

const ADMIN_TOKEN_KEY = "fp.admin.token.v1";

interface ProtoConfig { id: string; label: string }

const PROTO_LIST: ProtoConfig[] = [
  { id: "a", label: "A — Search-first" },
  { id: "b", label: "B — Journey-first" },
];

type ViewMode = "side-by-side" | "a-only" | "b-only";
type DeviceWidth = 320 | 390 | 430;

const DEVICES: { width: DeviceWidth; label: string }[] = [
  { width: 320, label: "320px (small)" },
  { width: 390, label: "390px (iPhone 14)" },
  { width: 430, label: "430px (iPhone 14 Pro Max)" },
];

function usePrototypeHtml(id: string): { html: string | null; loading: boolean; error: string | null } {
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY) ?? "";
    setLoading(true);
    setError(null);
    fetch(`${API_BASE}/admin/prototypes/${id}`, {
      headers: { "x-admin-token": token },
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
        return r.text();
      })
      .then((t) => { setHtml(t); setLoading(false); })
      .catch((e) => { setError(e instanceof Error ? e.message : "failed"); setLoading(false); });
  }, [id]);

  return { html, loading, error };
}

function ProtoFrame({ id, label, width }: { id: string; label: string; width: number }): JSX.Element {
  const { html, loading, error } = usePrototypeHtml(id);

  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, color: "var(--ink)" }}>
        {label}
      </div>
      <div style={{
        width,
        height: 844,
        border: "2px solid var(--border)",
        borderRadius: 24,
        overflow: "hidden",
        background: "#000",
        boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
      }}>
        {loading && <div style={{ color: "#888", padding: 24 }}>Loading prototype…</div>}
        {error && <div style={{ color: "#c33", padding: 24 }}>Error: {error}</div>}
        {html && (
          <iframe
            srcDoc={html}
            title={label}
            sandbox="allow-scripts allow-same-origin"
            style={{ width: "100%", height: "100%", border: "none" }}
          />
        )}
      </div>
      <div style={{ fontSize: 11, color: "var(--ink-sub)", marginTop: 4 }}>
        {width}×844 · authenticated preview
      </div>
    </div>
  );
}

export function AdminPrototypePreview(): JSX.Element {
  const [mode, setMode] = useState<ViewMode>("side-by-side");
  const [device, setDevice] = useState<DeviceWidth>(390);

  const protos = mode === "a-only" ? [PROTO_LIST[0]]
    : mode === "b-only" ? [PROTO_LIST[1]]
    : PROTO_LIST;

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
          <ProtoFrame key={p.id} id={p.id} label={p.label} width={device} />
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
        Protótipos são servidos via API autenticada (admin token obrigatório).
      </div>
    </div>
  );
}
