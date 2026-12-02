// Glen's home-gym equipment. Every suggested weight is snapped to one of these.
import type { Equipment } from "./program";

function range(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let w = from; w <= to + 1e-9; w += step) out.push(Math.round(w * 10) / 10);
  return out;
}

// PowerBlocks: 5–70 lb in 2.5 lb steps. Fixed dumbbells (10/20/30/40/50) are
// already in this list. Weights are per dumbbell.
export const DUMBBELL_WEIGHTS = Array.from(
  new Set([...range(5, 70, 2.5), 10, 20, 30, 40, 50]),
).sort((a, b) => a - b);

// Adjustable kettlebell: 10–40 lb, assumed 5 lb steps.
export const KETTLEBELL_WEIGHTS = range(10, 40, 5);

export const BAND_LEVELS = ["Light", "Medium", "Heavy", "X-Heavy"] as const;

export const EQUIPMENT_DESCRIPTION = [
  "Adjustable bench (flat and incline)",
  "PowerBlock adjustable dumbbells, 5–70 lb per hand in 2.5 lb steps",
  "Fixed dumbbells: 10, 20, 30, 40, 50 lb",
  "Adjustable kettlebell, 10–40 lb in 5 lb steps",
  `Resistance bands: ${BAND_LEVELS.join(", ")}`,
].join("\n");

export function weightsFor(equipment: Equipment): number[] {
  if (equipment === "kettlebell") return KETTLEBELL_WEIGHTS;
  if (equipment === "dumbbell" || equipment === "bodyweight") return DUMBBELL_WEIGHTS;
  return [];
}

/** Snap a weight to the nearest one Glen can actually load. Ties go down. */
export function snapWeight(weight: number | null | undefined, equipment: Equipment): number | null {
  if (weight == null || !Number.isFinite(weight) || weight <= 0) return null;
  const options = weightsFor(equipment);
  if (options.length === 0) return null;
  let best = options[0];
  for (const w of options) {
    if (Math.abs(w - weight) < Math.abs(best - weight) - 1e-9) best = w;
  }
  return best;
}

export function snapBand(band: string | null | undefined): string | null {
  if (!band) return null;
  const hit = BAND_LEVELS.find((b) => b.toLowerCase() === band.trim().toLowerCase());
  return hit ?? null;
}
