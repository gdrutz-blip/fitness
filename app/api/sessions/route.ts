import { handle, HttpError } from "@/lib/api";
import { currentWeek, startSession } from "@/lib/data";
import { isDayKey } from "@/lib/program";

export const POST = handle(async (request: Request) => {
  const { day } = (await request.json()) as { day?: string };
  if (!isDayKey(day)) throw new HttpError(400, "Unknown day");
  const week = await currentWeek();
  const session = await startSession(week.id, day);
  return { id: session.id };
});
