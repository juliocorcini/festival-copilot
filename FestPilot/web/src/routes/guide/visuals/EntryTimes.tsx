/**
 * Entry times schedule for the "last-entry" article.
 *
 * Visual timeline showing festival hours and last-entry cutoffs per day.
 * Data verified against s001 (tomorrowland gate times page) + candidate JSON.
 * Visual reference: PDF page 8.
 */

interface DaySchedule {
  dayEn: string;
  dayPt: string;
  date: string;
  festivalHours: string;
  lastEntry: string;
  highlight?: boolean;
}

const SCHEDULE: DaySchedule[] = [
  { dayEn: "Thursday", dayPt: "Quinta", date: "29 APR", festivalHours: "—", lastEntry: "—", highlight: false },
  { dayEn: "Friday", dayPt: "Sexta", date: "30 APR", festivalHours: "13:00 – 01:00", lastEntry: "22:00" },
  { dayEn: "Saturday", dayPt: "Sábado", date: "01 MAY", festivalHours: "13:00 – 01:00", lastEntry: "22:00" },
  { dayEn: "Sunday", dayPt: "Domingo", date: "02 MAY", festivalHours: "13:00 – 00:00", lastEntry: "21:00", highlight: true },
];

interface Props {
  lang: "en" | "pt";
}

export function EntryTimes({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual entry-times" data-testid="guide-visual-last-entry">
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {SCHEDULE.map((day, i) => (
          <div
            key={i}
            className="glass"
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto",
              gap: 8,
              padding: "10px 14px",
              borderRadius: 10,
              borderLeft: `3px solid ${day.lastEntry === "—" ? "var(--muted)" : day.highlight ? "#e74c3c" : "var(--accent)"}`,
              opacity: day.lastEntry === "—" ? 0.6 : 1,
            }}
          >
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
                {lang === "pt" ? day.dayPt : day.dayEn}
                <span style={{ fontSize: 12, color: "var(--muted)", marginLeft: 6, fontWeight: 400 }}>{day.date}</span>
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                {day.festivalHours === "—"
                  ? (lang === "pt" ? "The Gathering (DreamVille)" : "The Gathering (DreamVille)")
                  : `${lang === "pt" ? "Festival" : "Festival"}: ${day.festivalHours}`}
              </div>
            </div>
            {day.lastEntry !== "—" && (
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>
                  {lang === "pt" ? "Entrada até" : "Entry by"}
                </div>
                <div style={{ fontSize: 18, fontWeight: 800, color: day.highlight ? "#e74c3c" : "var(--accent)" }}>
                  {day.lastEntry}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* DreamVille checkout note */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--muted)" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className="ms" style={{ fontSize: 16, color: "var(--muted)" }}>luggage</span>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>
            {lang === "pt"
              ? "03 MAI — Saia do DreamVille até o meio-dia de segunda."
              : "03 MAY — Leave DreamVille by noon on Monday."}
          </span>
        </div>
      </div>
    </div>
  );
}
