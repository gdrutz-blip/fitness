import { notFound } from "next/navigation";
import CardioLogger from "@/components/CardioLogger";
import StrengthLogger from "@/components/StrengthLogger";
import {
  cardioForSessions,
  currentWeek,
  imagesForSessions,
  planFor,
  sessionsForWeek,
  setsForSessions,
} from "@/lib/data";
import { sql } from "@/lib/db";
import { DAYS, isDayKey } from "@/lib/program";

export const dynamic = "force-dynamic";

export default async function DayPage({ params }: { params: Promise<{ day: string }> }) {
  const { day } = await params;
  if (!isDayKey(day)) notFound();
  const def = DAYS[day];
  const week = await currentWeek();
  const plan = await planFor(week);
  const session = (await sessionsForWeek(week.id)).find((s) => s.day === day) ?? null;

  // The same day in the previous rotation, to show "last time".
  const [prev] = await sql()<{ id: number }[]>`
    select s.id from sessions s join weeks w on w.id = s.week_id
    where s.day = ${day} and w.number < ${week.number}
    order by w.number desc limit 1`;

  const intro = plan.days[day]?.intro;
  const cue = plan.days[day]?.cue;

  const header = (
    <>
      <h1>{def.name}</h1>
      <p className="muted small">Rotation {week.number}</p>
      {(intro || cue) && (
        <div className="card coach">
          <div className="label">{plan.source === "claude" ? "From Claude" : "Week 1"}</div>
          {intro && <p>{intro}</p>}
          {cue && <p className="cue">{cue}</p>}
        </div>
      )}
    </>
  );

  if (def.kind === "cardio") {
    const ids = [session?.id, prev?.id].filter((x): x is number => !!x);
    const [cardio, images] = await Promise.all([cardioForSessions(ids), imagesForSessions(ids)]);
    const mine = cardio.find((c) => c.session_id === session?.id) ?? null;
    const last = cardio.find((c) => c.session_id === prev?.id) ?? null;
    return (
      <>
        {header}
        <CardioLogger
          day={day}
          sessionId={session?.id ?? null}
          finished={!!session?.finished_at}
          initial={mine}
          last={last}
          images={images.filter((i) => i.session_id === session?.id)}
        />
      </>
    );
  }

  const ids = [session?.id, prev?.id].filter((x): x is number => !!x);
  const sets = await setsForSessions(ids);
  const lastTime: Record<string, string> = {};
  for (const s of sets.filter((x) => x.session_id === prev?.id)) {
    const load = s.band ?? (s.weight != null ? `${s.weight}` : "BW");
    const amt = s.seconds != null ? `${s.seconds}s` : `${s.reps ?? "?"}`;
    lastTime[s.exercise_key] = (lastTime[s.exercise_key] ? lastTime[s.exercise_key] + ", " : "") + `${load}×${amt}`;
  }

  return (
    <>
      {header}
      <StrengthLogger
        day={day}
        weekId={week.id}
        sessionId={session?.id ?? null}
        finished={!!session?.finished_at}
        targets={plan.exercises}
        sets={sets.filter((s) => s.session_id === session?.id)}
        lastTime={lastTime}
      />
    </>
  );
}
