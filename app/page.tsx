import Link from "next/link";
import ReviewButton from "@/components/ReviewButton";
import { planFor, weekState, type DayStatus } from "@/lib/data";
import { DAYS, ROTATION } from "@/lib/program";

export const dynamic = "force-dynamic";

const STATUS_TEXT: Record<DayStatus, string> = {
  done: "Done",
  partial: "Skipped",
  in_progress: "In progress",
  todo: "",
};

export default async function Today({ searchParams }: { searchParams: Promise<{ review?: string }> }) {
  const { review } = await searchParams;
  const state = await weekState();
  const plan = await planFor(state.week);
  const next = state.next;

  return (
    <>
      <h1>Rotation {state.week.number}</h1>
      <p className="muted small">
        Started {new Date(state.week.started_at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
      </p>

      {plan.source === "claude" && plan.summary && (
        <div className="card coach">
          <div className="label">Claude&apos;s plan for this rotation</div>
          <p>{plan.summary}</p>
        </div>
      )}

      {next ? (
        <div className="card">
          <div className="muted small">{state.status[next] === "in_progress" ? "Pick up where you left off" : "Up next"}</div>
          <h2 style={{ marginTop: 2 }}>{DAYS[next].name}</h2>
          {plan.days[next]?.cue && <p className="cue">{plan.days[next]!.cue}</p>}
          <Link className="btn block" href={`/day/${next}`} style={{ marginTop: 10 }}>
            {state.status[next] === "in_progress" ? "Continue" : "Open workout"}
          </Link>
        </div>
      ) : (
        <div className="card coach">
          <div className="label">Rotation finished</div>
          <p>Nice work. Claude will review this rotation and write next week&apos;s targets.</p>
          <ReviewButton auto={review === "1"} />
        </div>
      )}

      <h2>This rotation</h2>
      <div className="card">
        <ul className="days">
          {ROTATION.map((d) => {
            const s = state.status[d];
            const isNext = d === next && s === "todo";
            return (
              <li key={d}>
                <Link href={`/day/${d}`}>
                  <span className="name">{DAYS[d].name}</span>
                  {isNext ? <span className="chip next">Next</span> : s !== "todo" && <span className={`chip ${s}`}>{STATUS_TEXT[s]}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {next && (
        <details className="card">
          <summary className="small muted">Finish this rotation early</summary>
          <p className="small">
            If you&apos;re skipping the rest of this rotation, Claude can review what you logged and plan the next one now.
          </p>
          <ReviewButton label="Review and start next rotation" />
        </details>
      )}
    </>
  );
}
