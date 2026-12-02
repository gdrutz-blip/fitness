// Glen's training program: a 7-day rotation (not fixed weekdays).
// Seeded from the Boostcamp "November 2026 Five Day Split".
// To change the program, edit this file. Exercise `key`s are stored with every
// logged set, so keep a key the same if you only rename an exercise.

export type DayKey = "S1" | "S2" | "Z2" | "S3" | "S4" | "S5" | "INT";
export const ROTATION: DayKey[] = ["S1", "S2", "Z2", "S3", "S4", "S5", "INT"];

export type Equipment = "dumbbell" | "kettlebell" | "band" | "bodyweight";

export interface Exercise {
  key: string;
  label: string; // "1A", "1B", "2"
  name: string;
  sets: number;
  repLow: number;
  repHigh: number;
  unit: "reps" | "seconds";
  equipment: Equipment;
  hint?: string;
}

export interface Group {
  name: string; // "Superset 1"
  exercises: Exercise[];
}

export interface StrengthDay {
  key: DayKey;
  kind: "strength";
  name: string;
  groups: Group[];
}

export interface CardioDay {
  key: DayKey;
  kind: "cardio";
  name: string;
  description: string;
}

export type Day = StrengthDay | CardioDay;

const ex = (
  key: string,
  label: string,
  name: string,
  repLow: number,
  repHigh: number,
  equipment: Equipment,
  extra: Partial<Exercise> = {},
): Exercise => ({ key, label, name, sets: 3, repLow, repHigh, unit: "reps", equipment, ...extra });

export const DAYS: Record<DayKey, Day> = {
  S1: {
    key: "S1",
    kind: "strength",
    name: "Strength 1",
    groups: [
      {
        name: "Superset 1",
        exercises: [
          ex("incline_db_press", "1A", "Incline Bench Press (Dumbbell)", 6, 10, "dumbbell"),
          ex("chest_supported_row", "1B", "Chest Supported Row (Dumbbell)", 6, 10, "dumbbell"),
          ex("lateral_raise", "1C", "Lateral Raise (Dumbbell)", 12, 15, "dumbbell"),
        ],
      },
    ],
  },
  S2: {
    key: "S2",
    kind: "strength",
    name: "Strength 2",
    groups: [
      {
        name: "Superset 1",
        exercises: [
          ex("bss_left", "1A", "Bulgarian Split Squat (Dumbbell), left", 8, 10, "dumbbell"),
          ex("bss_right", "1B", "Bulgarian Split Squat (Dumbbell), right", 8, 10, "dumbbell"),
          ex("band_face_pull", "1C", "Band Face Pull", 12, 15, "band"),
          ex("back_extension", "1D", "Back Extension", 12, 15, "bodyweight", {
            hint: "Bodyweight, or hold a dumbbell",
          }),
        ],
      },
    ],
  },
  Z2: {
    key: "Z2",
    kind: "cardio",
    name: "Zone 2 ride",
    description: "Steady zone 2 on the exercise bike (Wahoo).",
  },
  S3: {
    key: "S3",
    kind: "strength",
    name: "Strength 3",
    groups: [
      {
        name: "Superset 1",
        exercises: [
          ex("seated_ohp", "1A", "Seated Overhead Press (Dumbbell)", 6, 10, "dumbbell"),
          ex("sa_row_left", "1B", "Single Arm Row (Dumbbell), left", 6, 10, "dumbbell"),
          ex("sa_row_right", "1C", "Single Arm Row (Dumbbell), right", 6, 10, "dumbbell"),
          ex("seated_curl", "1D", "Seated Dumbbell Curl", 8, 10, "dumbbell"),
        ],
      },
    ],
  },
  S4: {
    key: "S4",
    kind: "strength",
    name: "Strength 4",
    groups: [
      {
        name: "Superset 1",
        exercises: [
          ex("db_rdl", "1A", "Romanian Deadlift (Dumbbell)", 8, 10, "dumbbell"),
          ex("db_bench", "1B", "Bench Press (Dumbbell)", 6, 10, "dumbbell"),
        ],
      },
      {
        name: "Exercise 2",
        exercises: [
          ex("farmers_walk", "2", "Farmer's Walk", 60, 60, "dumbbell", { unit: "seconds" }),
        ],
      },
    ],
  },
  S5: {
    key: "S5",
    kind: "strength",
    name: "Strength 5",
    groups: [
      {
        name: "Superset 1",
        exercises: [
          ex("db_pullover", "1A", "Pullover (Dumbbell)", 12, 15, "dumbbell"),
          ex("hammer_curl", "1B", "Hammer Curl (Dumbbell)", 12, 15, "dumbbell"),
          ex("kb_swing", "1C", "Single Arm Kettlebell Swing", 12, 12, "kettlebell"),
          ex("dead_bug", "1D", "Dead Bug", 15, 15, "bodyweight"),
        ],
      },
    ],
  },
  INT: {
    key: "INT",
    kind: "cardio",
    name: "Interval ride",
    description: "Intervals on the exercise bike (Wahoo).",
  },
};

export const ALL_EXERCISES: (Exercise & { day: DayKey })[] = ROTATION.flatMap((d) => {
  const day = DAYS[d];
  return day.kind === "strength"
    ? day.groups.flatMap((g) => g.exercises.map((e) => ({ ...e, day: d })))
    : [];
});

export const EXERCISE_BY_KEY = Object.fromEntries(ALL_EXERCISES.map((e) => [e.key, e]));

export function isDayKey(v: unknown): v is DayKey {
  return typeof v === "string" && (ROTATION as string[]).includes(v);
}

export function nextInRotation(day: DayKey): DayKey | null {
  const i = ROTATION.indexOf(day);
  return i >= 0 && i < ROTATION.length - 1 ? ROTATION[i + 1] : null;
}
