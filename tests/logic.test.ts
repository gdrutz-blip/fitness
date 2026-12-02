import { test } from "node:test";
import assert from "node:assert/strict";
import { DUMBBELL_WEIGHTS, KETTLEBELL_WEIGHTS, snapBand, snapWeight } from "../lib/equipment";
import { defaultPlan, sanitizePlan } from "../lib/plan";
import { computeNext } from "../lib/data";
import { ALL_EXERCISES } from "../lib/program";

test("dumbbells match the PowerBlocks (no 12.5, 22.5, 32.5…)", () => {
  assert.deepEqual(DUMBBELL_WEIGHTS.slice(0, 9), [5, 7.5, 10, 15, 17.5, 20, 25, 27.5, 30]);
  assert.equal(DUMBBELL_WEIGHTS.at(-1), 70);
  for (const bad of [12.5, 22.5, 32.5, 42.5, 52.5, 62.5]) assert.ok(!DUMBBELL_WEIGHTS.includes(bad));
  assert.deepEqual(KETTLEBELL_WEIGHTS, [20, 25, 30, 35, 40]);
});

test("weights snap to equipment", () => {
  assert.equal(snapWeight(41, "dumbbell"), 40);
  assert.equal(snapWeight(12.5, "dumbbell"), 10); // can't make 12.5; tie goes down
  assert.equal(snapWeight(23, "dumbbell"), 25);
  assert.equal(snapWeight(90, "dumbbell"), 70);
  assert.equal(snapWeight(2, "dumbbell"), 5);
  assert.equal(snapWeight(27, "kettlebell"), 25);
  assert.equal(snapWeight(10, "kettlebell"), 20);
  assert.equal(snapWeight(55, "kettlebell"), 40);
  assert.equal(snapWeight(null, "dumbbell"), null);
  assert.equal(snapWeight(0, "bodyweight"), null);
  assert.equal(snapWeight(20, "band"), null);
  assert.equal(snapBand("  red loop band "), "red loop band");
  assert.equal(snapBand("   "), null);
});

const t = (day: string, minute: number, finished = true) => ({
  day: day as never,
  started_at: `2026-12-0${1 + Math.floor(minute / 60)}T05:${String(minute % 60).padStart(2, "0")}:00Z`,
  finished_at: finished ? `2026-12-0${1 + Math.floor(minute / 60)}T06:${String(minute % 60).padStart(2, "0")}:00Z` : null,
});

test("rotation: next day follows the last finished one", () => {
  assert.equal(computeNext([]), "S1");
  assert.equal(computeNext([t("S1", 1)]), "S2");
  assert.equal(computeNext([t("S1", 1), t("S2", 2)]), "Z2");
  // An unfinished session is picked up again.
  assert.equal(computeNext([t("S1", 1), t("S2", 2, false)]), "S2");
  // Jumping ahead on purpose continues from there.
  assert.equal(computeNext([t("S1", 1), t("S3", 2)]), "S4");
  // Finished the interval ride: rotation is done.
  assert.equal(computeNext(["S1", "S2", "Z2", "S3", "S4", "S5", "INT"].map((d, i) => t(d, i + 1))), null);
});

test("sanitizePlan fills gaps and snaps Claude's numbers", () => {
  const base = defaultPlan();
  const plan = defaultPlan();
  plan.exercises = {
    incline_db_press: { ...base.exercises.incline_db_press, weight: 46, rep_low: 6, rep_high: 10 },
    band_face_pull: { ...base.exercises.band_face_pull, band: "medium", weight: 20 },
    kb_swing: { ...base.exercises.kb_swing, weight: 33 },
    farmers_walk: { ...base.exercises.farmers_walk, weight: 72, seconds: 75 },
  };
  const safe = sanitizePlan(plan, base);
  assert.equal(Object.keys(safe.exercises).length, ALL_EXERCISES.length);
  assert.equal(safe.exercises.incline_db_press.weight, 45);
  assert.equal(safe.exercises.band_face_pull.band, "medium");
  assert.equal(safe.exercises.band_face_pull.weight, null);
  assert.equal(safe.exercises.kb_swing.weight, 35);
  assert.equal(safe.exercises.farmers_walk.weight, 70);
  assert.equal(safe.exercises.farmers_walk.seconds, 75);
});
