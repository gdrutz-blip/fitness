import { ready, sql } from "./db";
import { defaultPlan, type WeekPlan } from "./plan";
import { ROTATION, nextInRotation, type DayKey } from "./program";

export interface Week {
  id: number;
  number: number;
  started_at: string;
  completed_at: string | null;
  plan: WeekPlan | null;
}

export interface Session {
  id: number;
  week_id: number;
  day: DayKey;
  started_at: string;
  finished_at: string | null;
}

export interface SetRow {
  id: number;
  session_id: number;
  exercise_key: string;
  set_number: number;
  weight: number | null;
  band: string | null;
  reps: number | null;
  seconds: number | null;
  logged_at: string;
}

export interface CardioRow {
  session_id: number;
  duration_min: number | null;
  avg_cadence: number | null;
  resistance: number | null;
  avg_hr: number | null;
  avg_power: number | null;
  notes: string | null;
}

export interface CardioImage {
  id: number;
  session_id: number;
  mime: string;
  summary: string | null;
  created_at: string;
}

/** The rotation in progress. Creates week 1 on first launch. */
export async function currentWeek(): Promise<Week> {
  await ready();
  const db = sql();
  const [w] = await db<Week[]>`select * from weeks where completed_at is null order by id desc limit 1`;
  if (w) return w;
  const [{ n }] = await db<{ n: number }[]>`select coalesce(max(number), 0)::int as n from weeks`;
  const [created] = await db<Week[]>`insert into weeks (number) values (${n + 1}) returning *`;
  return created;
}

export async function getWeek(id: number): Promise<Week | null> {
  await ready();
  const [w] = await sql()<Week[]>`select * from weeks where id = ${id}`;
  return w ?? null;
}

export async function listWeeks(): Promise<Week[]> {
  await ready();
  return sql()<Week[]>`select * from weeks order by number desc`;
}

export async function sessionsForWeek(weekId: number): Promise<Session[]> {
  await ready();
  return sql()<Session[]>`select * from sessions where week_id = ${weekId} order by started_at`;
}

export async function getSession(id: number): Promise<Session | null> {
  await ready();
  const [s] = await sql()<Session[]>`select * from sessions where id = ${id}`;
  return s ?? null;
}

export async function setsForSessions(ids: number[]): Promise<SetRow[]> {
  if (ids.length === 0) return [];
  await ready();
  return sql()<SetRow[]>`select * from sets where session_id in ${sql()(ids)} order by session_id, exercise_key, set_number`;
}

export async function cardioForSessions(ids: number[]): Promise<CardioRow[]> {
  if (ids.length === 0) return [];
  await ready();
  return sql()<CardioRow[]>`select * from cardio where session_id in ${sql()(ids)}`;
}

export async function imagesForSessions(ids: number[]): Promise<CardioImage[]> {
  if (ids.length === 0) return [];
  await ready();
  return sql()<CardioImage[]>`
    select id, session_id, mime, summary, created_at from cardio_images
    where session_id in ${sql()(ids)} order by id`;
}

/** Most recent weight used for each exercise, from any earlier week. */
export async function lastWeights(): Promise<Record<string, { weight: number | null; band: string | null }>> {
  await ready();
  const rows = await sql()<{ exercise_key: string; weight: number | null; band: string | null }[]>`
    select distinct on (exercise_key) exercise_key, weight, band
    from sets where weight is not null or band is not null
    order by exercise_key, logged_at desc`;
  return Object.fromEntries(rows.map((r) => [r.exercise_key, { weight: r.weight, band: r.band }]));
}

/** The plan for a week: Claude's plan if there is one, otherwise the program as written. */
export async function planFor(week: Week): Promise<WeekPlan> {
  return week.plan ?? defaultPlan(await lastWeights());
}

export type DayStatus = "done" | "partial" | "in_progress" | "todo";

export interface WeekState {
  week: Week;
  sessions: Session[];
  status: Record<DayKey, DayStatus>;
  next: DayKey | null; // null = rotation finished, time for Claude's review
}

/**
 * Where Glen is in the rotation. A missed day doesn't skip ahead: the next day is
 * always the one after the most recently finished session.
 */
export async function weekState(week?: Week): Promise<WeekState> {
  const w = week ?? (await currentWeek());
  const sessions = await sessionsForWeek(w.id);
  const sets = await setsForSessions(sessions.map((s) => s.id));
  const cardio = await cardioForSessions(sessions.map((s) => s.id));
  const status = Object.fromEntries(ROTATION.map((d) => [d, "todo"])) as Record<DayKey, DayStatus>;
  for (const s of sessions) {
    if (!s.finished_at) status[s.day] = "in_progress";
    else {
      const hasData =
        sets.some((x) => x.session_id === s.id) || cardio.some((c) => c.session_id === s.id);
      status[s.day] = hasData ? "done" : "partial";
    }
  }
  return { week: w, sessions, status, next: computeNext(sessions) };
}

export function computeNext(sessions: Pick<Session, "day" | "started_at" | "finished_at">[]): DayKey | null {
  const open = sessions.filter((s) => !s.finished_at);
  if (open.length) return open[open.length - 1].day;
  const finished = sessions
    .filter((s) => s.finished_at)
    .sort((a, b) => String(a.finished_at).localeCompare(String(b.finished_at)));
  if (finished.length === 0) return ROTATION[0];
  const done = new Set(sessions.map((s) => s.day));
  // Next day after the last one finished that hasn't been done yet.
  let d: DayKey | null = finished[finished.length - 1].day;
  while ((d = nextInRotation(d)) !== null) if (!done.has(d)) return d;
  // Nothing left after it: the rotation is finished (days skipped on purpose stay skipped).
  return null;
}

export async function startSession(weekId: number, day: DayKey): Promise<Session> {
  await ready();
  const [s] = await sql()<Session[]>`
    insert into sessions (week_id, day) values (${weekId}, ${day})
    on conflict (week_id, day) do update set finished_at = null
    returning *`;
  return s;
}
