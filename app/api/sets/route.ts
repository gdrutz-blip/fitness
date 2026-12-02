import { handle, HttpError, int, num } from "@/lib/api";
import { ready, sql } from "@/lib/db";
import { snapBand } from "@/lib/equipment";
import { EXERCISE_BY_KEY } from "@/lib/program";

interface Body {
  session_id?: number;
  exercise_key?: string;
  set_number?: number;
  weight?: unknown;
  band?: string | null;
  reps?: unknown;
  seconds?: unknown;
}

function keys(b: Body) {
  const session_id = int(b.session_id);
  const set_number = int(b.set_number);
  if (!session_id || !set_number || !b.exercise_key || !EXERCISE_BY_KEY[b.exercise_key]) {
    throw new HttpError(400, "Missing session, exercise or set number");
  }
  return { session_id, set_number, exercise_key: b.exercise_key };
}

export const PUT = handle(async (request: Request) => {
  await ready();
  const b = (await request.json()) as Body;
  const k = keys(b);
  const weight = num(b.weight);
  const band = snapBand(b.band ?? null);
  const reps = int(b.reps);
  const seconds = int(b.seconds);
  const [row] = await sql()`
    insert into sets (session_id, exercise_key, set_number, weight, band, reps, seconds)
    values (${k.session_id}, ${k.exercise_key}, ${k.set_number}, ${weight}, ${band}, ${reps}, ${seconds})
    on conflict (session_id, exercise_key, set_number) do update
      set weight = excluded.weight, band = excluded.band, reps = excluded.reps,
          seconds = excluded.seconds, logged_at = now()
    returning *`;
  return row;
});

export const DELETE = handle(async (request: Request) => {
  await ready();
  const k = keys((await request.json()) as Body);
  await sql()`delete from sets where session_id = ${k.session_id} and exercise_key = ${k.exercise_key} and set_number = ${k.set_number}`;
  return { ok: true };
});
