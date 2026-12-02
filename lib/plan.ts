import { ALL_EXERCISES, DAYS, EXERCISE_BY_KEY, ROTATION, type DayKey } from "./program";
import { snapBand, snapWeight } from "./equipment";

export type Change = "increase_weight" | "increase_reps" | "hold" | "decrease" | "deload" | "new";

export interface ExerciseTarget {
  weight: number | null; // per dumbbell / kettlebell, lb
  band: string | null;
  sets: number;
  rep_low: number;
  rep_high: number;
  seconds: number | null; // for timed exercises (farmer's walk)
  change: Change;
  note: string;
}

export interface WeekPlan {
  source: "claude" | "default";
  generated_at: string;
  summary: string;
  days: Partial<Record<DayKey, { intro: string; cue?: string }>>;
  exercises: Record<string, ExerciseTarget>;
}

/** Week 1 (before Claude has seen any data): the program as written, weights from last time if any. */
export function defaultPlan(lastWeights: Record<string, { weight: number | null; band: string | null }> = {}): WeekPlan {
  const exercises: Record<string, ExerciseTarget> = {};
  for (const e of ALL_EXERCISES) {
    const last = lastWeights[e.key];
    exercises[e.key] = {
      weight: last?.weight ?? null,
      band: last?.band ?? null,
      sets: e.sets,
      rep_low: e.unit === "seconds" ? 0 : e.repLow,
      rep_high: e.unit === "seconds" ? 0 : e.repHigh,
      seconds: e.unit === "seconds" ? e.repHigh : null,
      change: "new",
      note: "",
    };
  }
  const days: WeekPlan["days"] = {};
  for (const d of ROTATION) {
    days[d] = {
      intro:
        DAYS[d].kind === "cardio"
          ? "Baseline week. Ride as you normally would, then log a few numbers and add your Wahoo screenshot so Claude can set next week's targets."
          : "Baseline week. Pick weights you'd normally use for these rep ranges and log every set. Claude will set next week's numbers from what you log.",
    };
  }
  return {
    source: "default",
    generated_at: new Date().toISOString(),
    summary: "",
    days,
    exercises,
  };
}

/** Make sure every exercise has a target and every weight is one Glen can load. */
export function sanitizePlan(plan: WeekPlan, fallback: WeekPlan): WeekPlan {
  const exercises: Record<string, ExerciseTarget> = {};
  for (const e of ALL_EXERCISES) {
    const t = plan.exercises[e.key] ?? fallback.exercises[e.key];
    const isTimed = e.unit === "seconds";
    exercises[e.key] = {
      ...t,
      weight: e.equipment === "band" ? null : snapWeight(t.weight, e.equipment),
      band: e.equipment === "band" ? snapBand(t.band) ?? fallback.exercises[e.key]?.band ?? null : null,
      sets: clampInt(t.sets, 1, 6, e.sets),
      rep_low: isTimed ? 0 : clampInt(t.rep_low, 1, 30, e.repLow),
      rep_high: isTimed ? 0 : clampInt(Math.max(t.rep_high, t.rep_low), 1, 30, e.repHigh),
      seconds: isTimed ? clampInt(t.seconds ?? e.repHigh, 10, 300, e.repHigh) : null,
      note: t.note ?? "",
    };
  }
  return { ...plan, exercises };
}

function clampInt(v: unknown, lo: number, hi: number, dflt: number): number {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : dflt;
  return Math.min(hi, Math.max(lo, n));
}

export function targetText(key: string, t: ExerciseTarget): string {
  const e = EXERCISE_BY_KEY[key];
  const load =
    e?.equipment === "band"
      ? t.band ?? "band"
      : t.weight != null
        ? `${t.weight} lb`
        : e?.equipment === "bodyweight"
          ? "bodyweight"
          : "pick a weight";
  const reps = t.seconds != null ? `${t.seconds}s` : t.rep_low === t.rep_high ? `${t.rep_low}` : `${t.rep_low}–${t.rep_high}`;
  return `${t.sets} × ${reps} @ ${load}`;
}
