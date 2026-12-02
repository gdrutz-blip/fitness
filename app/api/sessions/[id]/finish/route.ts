import { handle, HttpError } from "@/lib/api";
import { sql } from "@/lib/db";
import { getSession, getWeek, weekState } from "@/lib/data";

export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = Number((await ctx.params).id);
  const session = await getSession(id);
  if (!session) throw new HttpError(404, "Session not found");
  await sql()`update sessions set finished_at = now() where id = ${id}`;
  const week = await getWeek(session.week_id);
  const state = await weekState(week!);
  // When the rotation is finished, the app asks Claude for next week's plan.
  return { rotationDone: !week!.completed_at && state.next === null };
});
