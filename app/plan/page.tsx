import TargetEditor from "@/components/TargetEditor";
import { currentWeek, planFor } from "@/lib/data";
import { DAYS, ROTATION } from "@/lib/program";

export const dynamic = "force-dynamic";

const CHANGE_TEXT: Record<string, string> = {
  increase_weight: "Weight up",
  increase_reps: "Reps up",
  hold: "Hold",
  decrease: "Lighter",
  deload: "Deload",
  new: "",
};

export default async function PlanPage() {
  const week = await currentWeek();
  const plan = await planFor(week);

  return (
    <>
      <h1>Plan · rotation {week.number}</h1>
      {plan.source === "claude" ? (
        <div className="card coach">
          <div className="label">Claude&apos;s review</div>
          <p>{plan.summary}</p>
          <p className="small muted">Written {new Date(plan.generated_at).toLocaleString()}</p>
        </div>
      ) : (
        <div className="card coach">
          <div className="label">Week 1</div>
          <p>
            This is your baseline rotation. Set your starting weights below (or just pick them as you go). When you finish the
            Interval ride, Claude reviews the rotation and writes next week&apos;s targets.
          </p>
        </div>
      )}
      <p className="small muted">You can change any weight here. It snaps to weights your equipment can make.</p>

      {ROTATION.map((d) => {
        const day = DAYS[d];
        const info = plan.days[d];
        return (
          <section key={d} className="card">
            <h2 style={{ marginTop: 0 }}>{day.name}</h2>
            {plan.source === "claude" && info?.intro && <p className="small">{info.intro}</p>}
            {info?.cue && <p className="cue">{info.cue}</p>}
            {day.kind === "strength" &&
              day.groups.flatMap((g) =>
                g.exercises.map((e) => {
                  const t = plan.exercises[e.key];
                  return (
                    <div key={e.key} className="ex-head" style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
                      <span className="ex-label">{e.label}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600 }}>
                          {e.name}{" "}
                          {CHANGE_TEXT[t.change] && <span className={`change ${t.change}`}>· {CHANGE_TEXT[t.change]}</span>}
                        </div>
                        <div className="small">
                          {t.sets} × {e.unit === "seconds" ? `${t.seconds}s` : t.rep_low === t.rep_high ? t.rep_low : `${t.rep_low}–${t.rep_high}`}
                        </div>
                        {t.note && <div className="small muted">{t.note}</div>}
                      </div>
                      <div style={{ width: "7.5em" }}>
                        <TargetEditor weekId={week.id} exercise={e} weight={t.weight} band={t.band} />
                      </div>
                    </div>
                  );
                }),
              )}
          </section>
        );
      })}
    </>
  );
}
