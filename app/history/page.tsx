import Link from "next/link";
import { cardioForSessions, listWeeks, setsForSessions, type SetRow } from "@/lib/data";
import { sql } from "@/lib/db";
import { ALL_EXERCISES, DAYS } from "@/lib/program";

export const dynamic = "force-dynamic";

function best(sets: SetRow[]): string {
  if (!sets.length) return "";
  const top = [...sets].sort(
    (a, b) => (b.weight ?? 0) - (a.weight ?? 0) || (b.reps ?? b.seconds ?? 0) - (a.reps ?? a.seconds ?? 0),
  )[0];
  const load = top.band ?? (top.weight != null ? `${top.weight}` : "BW");
  const amt = top.seconds != null ? `${top.seconds}s` : `${top.reps ?? "?"}`;
  return `${load}×${amt}`;
}

export default async function HistoryPage() {
  const weeks = (await listWeeks()).slice(0, 8);
  const sessions = weeks.length
    ? await sql()<{ id: number; week_id: number; day: string }[]>`
        select id, week_id, day from sessions where week_id in ${sql()(weeks.map((w) => w.id))}`
    : [];
  const ids = sessions.map((s) => s.id);
  const [sets, cardio] = await Promise.all([setsForSessions(ids), cardioForSessions(ids)]);
  const weekOf = Object.fromEntries(sessions.map((s) => [s.id, s.week_id]));
  const cols = [...weeks].reverse();

  return (
    <>
      <h1>History</h1>
      <p className="small muted">Best set per rotation (weight × reps, per hand). Wider on desktop.</p>
      <div className="card" style={{ overflowX: "auto" }}>
        <table className="hist">
          <thead>
            <tr>
              <th>Exercise</th>
              {cols.map((w) => (
                <th key={w.id}>R{w.number}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ALL_EXERCISES.map((e) => (
              <tr key={e.key}>
                <td>
                  <span className="muted small">{e.day} </span>
                  {e.name}
                </td>
                {cols.map((w) => (
                  <td key={w.id}>{best(sets.filter((s) => s.exercise_key === e.key && weekOf[s.session_id] === w.id))}</td>
                ))}
              </tr>
            ))}
            {(["Z2", "INT"] as const).map((d) => (
              <tr key={d}>
                <td>{DAYS[d].name}</td>
                {cols.map((w) => {
                  const s = sessions.find((x) => x.week_id === w.id && x.day === d);
                  const c = s && cardio.find((x) => x.session_id === s.id);
                  return (
                    <td key={w.id} className="small">
                      {c
                        ? [c.duration_min && `${c.duration_min}m`, c.avg_cadence && `${c.avg_cadence}rpm`, c.avg_hr && `${c.avg_hr}bpm`]
                            .filter(Boolean)
                            .join(" ")
                        : ""}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Claude&apos;s reviews</h2>
      {weeks.filter((w) => w.plan?.source === "claude").length === 0 && (
        <p className="muted">None yet. The first one arrives when you finish your first rotation.</p>
      )}
      {weeks
        .filter((w) => w.plan?.source === "claude")
        .map((w) => (
          <div key={w.id} className="card">
            <h3>Plan for rotation {w.number}</h3>
            <p>{w.plan!.summary}</p>
          </div>
        ))}
      <p className="small">
        <Link href="/plan">See the current plan →</Link>
      </p>
    </>
  );
}
