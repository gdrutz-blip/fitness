import { handle } from "@/lib/api";
import { reviewAndStartNextWeek } from "@/lib/coach";
import { currentWeek } from "@/lib/data";

// Claude can take a minute or two to think through the week.
export const maxDuration = 300;

export const POST = handle(async () => {
  const week = await currentWeek();
  const { week: next } = await reviewAndStartNextWeek(week);
  return { week: next.number };
});
