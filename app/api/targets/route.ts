import { handle, HttpError, int, num } from "@/lib/api";
import { getWeek, planFor } from "@/lib/data";
import { sql } from "@/lib/db";
import { snapBand, snapWeight } from "@/lib/equipment";
import { EXERCISE_BY_KEY } from "@/lib/program";

// Glen can override any target (e.g. set starting weights in week 1, or tweak Claude's number).
export const PUT = handle(async (request: Request) => {
  const b = (await request.json()) as { week_id?: number; exercise_key?: string; weight?: unknown; band?: string };
  const week = await getWeek(int(b.week_id) ?? 0);
  const ex = b.exercise_key ? EXERCISE_BY_KEY[b.exercise_key] : undefined;
  if (!week || !ex) throw new HttpError(400, "Unknown week or exercise");
  const plan = await planFor(week);
  const t = plan.exercises[ex.key];
  if (ex.equipment === "band") t.band = snapBand(b.band ?? null);
  else t.weight = snapWeight(num(b.weight), ex.equipment);
  await sql()`update weeks set plan = ${sql().json(JSON.parse(JSON.stringify(plan)))} where id = ${week.id}`;
  return { weight: t.weight, band: t.band };
});
