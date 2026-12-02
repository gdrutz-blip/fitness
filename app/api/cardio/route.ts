import { handle, HttpError, int, num } from "@/lib/api";
import { ready, sql } from "@/lib/db";

export const PUT = handle(async (request: Request) => {
  await ready();
  const b = (await request.json()) as Record<string, unknown>;
  const id = int(b.session_id);
  if (!id) throw new HttpError(400, "Missing session");
  const notes = typeof b.notes === "string" ? b.notes.slice(0, 2000) : null;
  const [row] = await sql()`
    insert into cardio (session_id, duration_min, avg_cadence, resistance, avg_hr, avg_power, notes)
    values (${id}, ${num(b.duration_min)}, ${num(b.avg_cadence)}, ${num(b.resistance)}, ${num(b.avg_hr)}, ${num(b.avg_power)}, ${notes})
    on conflict (session_id) do update set
      duration_min = excluded.duration_min, avg_cadence = excluded.avg_cadence,
      resistance = excluded.resistance, avg_hr = excluded.avg_hr,
      avg_power = excluded.avg_power, notes = excluded.notes, updated_at = now()
    returning *`;
  return row;
});
