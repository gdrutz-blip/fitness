// Glen's home-gym equipment. Every suggested weight is snapped to one of these.
import type { Equipment } from "./program";

function range(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let w = from; w <= to + 1e-9; w += step) out.push(Math.round(w * 10) / 10);
  return out;
}

// PowerBlocks: 5–70 lb. Every 5 lb, plus the x7.5 half-steps (7.5, 17.5, 27.5…).
// They can't make 12.5, 22.5, 32.5 and so on. Fixed dumbbells (10/20/30/40/50)
// are already in this list. Weights are per dumbbell.
export const DUMBBELL_WEIGHTS = Array.from(
  new Set([...range(5, 70, 2.5).filter((w) => w % 10 !== 2.5), 10, 20, 30, 40, 50]),
).sort((a, b) => a - b);

// Adjustable kettlebell: 20–40 lb in 5 lb steps. 40 lb is the heaviest.
export const KETTLEBELL_WEIGHTS = range(20, 40, 5);

// Glen has many bands and cables of different resistances, so a band is free text
// ("red band", "heavy cable"…). These are just suggestions in the app.
export const BAND_SUGGESTIONS = ["Light", "Medium", "Heavy", "X-Heavy"];

export const EQUIPMENT_DESCRIPTION = [
  "Adjustable bench (flat and incline)",
  `PowerBlock adjustable dumbbells, per hand: ${DUMBBELL_WEIGHTS.join(", ")} lb (they cannot make 12.5, 22.5, 32.5, 42.5, 52.5 or 62.5)`,
  "Fixed dumbbells: 10, 20, 30, 40, 50 lb",
  "Adjustable kettlebell: 20, 25, 30, 35, 40 lb. 40 lb is the heaviest he owns.",
  "Lots of resistance bands and cables of different strengths. Describe band changes in words (e.g. 'next heavier band').",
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

/** Bands are free text; just tidy it up. */
export function snapBand(band: string | null | undefined): string | null {
  const t = (band ?? "").trim().slice(0, 40);
  return t ? t : null;
}
