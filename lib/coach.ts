import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { ready, sql } from "./db";
import { EQUIPMENT_DESCRIPTION } from "./equipment";
import {
  cardioForSessions,
  imagesForSessions,
  planFor,
  sessionsForWeek,
  setsForSessions,
  type Week,
} from "./data";
import { defaultPlan, sanitizePlan, targetText, type WeekPlan } from "./plan";
import { ALL_EXERCISES, DAYS, ROTATION, type DayKey } from "./program";

const MODEL = "claude-opus-5-5";

function client(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set. Add it in Vercel → Settings → Environment Variables.");
  }
  return new Anthropic();
}

export const ATHLETE_CONTEXT = `About the athlete (Glen):
- 41-year-old man, about 210 lb, father of three small children.
- Primary goals: longevity and healthspan. He wants to stay strong, durable and pain-free for decades, able to lift his kids now and maybe grandkids one day. Joint health, consistency and steady progress matter more than maximal numbers.
- Trains at home first thing in the morning, roughly 5:30–6:15 AM (about 45 minutes) before showering and getting the baby. Some days don't happen or get cut short, so sessions can be missed or partial.
- He follows the program as written and does not track RPE. If he hit the top of the rep range on every set, treat it as too easy and progress it. He wants to be pushed when he's earned it.
- The week is a rotation, not fixed weekdays: Strength 1, Strength 2, Zone 2 ride, Strength 3, Strength 4, Strength 5, Interval ride. A missed day shifts to the next day.

Equipment (weights are per hand):
${EQUIPMENT_DESCRIPTION}`;

function programText(): string {
  return ROTATION.map((d) => {
    const day = DAYS[d];
    if (day.kind === "cardio") return `${d} – ${day.name}: ${day.description}`;
    const lines = day.groups.flatMap((g) =>
      g.exercises.map(
        (e) =>
          `  ${e.label} ${e.name} [key=${e.key}, equipment=${e.equipment}] ${e.sets} sets × ${
            e.unit === "seconds" ? `${e.repHigh}s` : e.repLow === e.repHigh ? `${e.repLow} reps` : `${e.repLow}–${e.repHigh} reps`
          }`,
      ),
    );
    return `${d} – ${day.name} (${day.groups.map((g) => g.name).join(", ")}; exercises in a superset are done back to back):\n${lines.join("\n")}`;
  }).join("\n");
}

// ---------- Weekly review ----------

const ReviewSchema = z.object({
  summary: z
    .string()
    .describe("2–4 sentences for Glen about how the week went and the overall direction for next week."),
  days: z
    .array(
      z.object({
        day: z.enum(ROTATION as [DayKey, ...DayKey[]]),
        intro: z
          .string()
          .describe(
            "2–3 sentences shown when Glen opens this day: what changed from last week and the key numbers. Plain, encouraging, specific.",
          ),
        cue: z
          .string()
          .nullable()
          .describe(
            "Cardio days only: one-line target, e.g. '45 min, 78–85 RPM at resistance 50, HR under 135'. null for strength days.",
          ),
      }),
    )
    .describe("One entry for each of the 7 days in the rotation."),
  exercises: z
    .array(
      z.object({
        key: z.enum(ALL_EXERCISES.map((e) => e.key) as [string, ...string[]]),
        weight: z
          .number()
          .nullable()
          .describe("Per-hand weight in lb, chosen from the equipment list. null for bands, or bodyweight-only."),
        band: z.string().nullable().describe("Band or cable for band exercises, in Glen's words (keep what he logged unless changing it), else null."),
        sets: z.number().int(),
        rep_low: z.number().int().describe("0 for timed exercises."),
        rep_high: z.number().int().describe("0 for timed exercises."),
        seconds: z.number().int().nullable().describe("Duration per set for timed exercises, else null."),
        change: z.enum(["increase_weight", "increase_reps", "hold", "decrease", "deload", "new"]),
        note: z
          .string()
          .describe("Short reason or cue, under 15 words. Include any tempo or pause instruction here."),
      }),
    )
    .describe("One entry for every exercise key in the program."),
});

const REVIEW_SYSTEM = `You are Glen's strength and conditioning coach. Each time he finishes a rotation of his program, you review what he logged and set his targets for the next rotation.

${ATHLETE_CONTEXT}

How to coach:
- Decide the progression yourself for each exercise. Use the logged weights and reps against the targets. A sensible default is double progression: when every set reaches the top of the rep range, add the smallest available weight step and reset toward the bottom of the range; otherwise keep the weight and aim for more reps. Use your judgement beyond that (for example, unilateral sides should usually move together, and small isolation lifts can progress by reps longer before adding weight).
- Every weight must be one he owns (see the equipment list). Never suggest a weight outside it. Dumbbell steps are uneven (e.g. 10 → 15 → 17.5 → 20 → 25 → 27.5 → 30), so the next step up is sometimes 5 lb, not 2.5.
- When an exercise is at the heaviest weight he owns (for example single-arm kettlebell swings at 40 lb), progress it another way: more reps, a slower tempo, a pause, or more sets. Say how in the note (e.g. "3 × 15, 2-second hold at the top").
- For bands, keep the band he used unless he cleared the top of the range on every set; then suggest moving to a heavier band or cable in plain words.
- Missing or partial data is not failure. If an exercise wasn't logged, hold it. Don't punish a short or skipped session.
- If performance dropped across several lifts, or he has progressed for many weeks straight, consider a lighter week. Longevity first: prefer steady, sustainable progress and good joints over aggressive jumps.
- Keep total session time realistic for a 45-minute early-morning window. Don't add exercises.
- Cardio: Zone 2 should feel conversational (as a rough guide, heart rate near or below 180 minus age, about 139 bpm). Use his numbers and any Wahoo graph descriptions to give a concrete cue for the next ride: duration, cadence range, resistance level and/or power, and a heart-rate cap. For intervals, give the structure (work/rest, number of rounds) and targets, progressing gradually.
- Write the day intros to Glen directly ("you"), 2–3 short sentences, with the actual numbers that changed. No headings, no bullet points.`;

function fmtSet(s: { weight: number | null; band: string | null; reps: number | null; seconds: number | null }) {
  const load = s.band ?? (s.weight != null ? `${s.weight}` : "BW");
  const amount = s.seconds != null ? `${s.seconds}s` : s.reps != null ? `${s.reps}` : "?";
  return `${load}×${amount}`;
}

async function weekReport(week: Week, includeImages: boolean) {
  const plan = await planFor(week);
  const sessions = await sessionsForWeek(week.id);
  const ids = sessions.map((s) => s.id);
  const [sets, cardio, images] = await Promise.all([
    setsForSessions(ids),
    cardioForSessions(ids),
    imagesForSessions(ids),
  ]);

  const lines: string[] = [`=== Rotation ${week.number} (started ${new Date(week.started_at).toDateString()}) ===`];
  const imageBlocks: Anthropic.Beta.BetaContentBlockParam[] = [];

  for (const d of ROTATION) {
    const day = DAYS[d];
    const session = sessions.find((s) => s.day === d);
    const status = !session ? "not done" : session.finished_at ? "done" : "started, not finished";
    lines.push(`${d} ${day.name}: ${status}`);
    if (day.kind === "strength") {
      for (const e of day.groups.flatMap((g) => g.exercises)) {
        const t = plan.exercises[e.key];
        const logged = session ? sets.filter((s) => s.session_id === session.id && s.exercise_key === e.key) : [];
        lines.push(
          `  ${e.label} ${e.name}: target ${t ? targetText(e.key, t) : "-"} | logged ${
            logged.length ? logged.map(fmtSet).join(", ") : "nothing"
          }`,
        );
      }
    } else {
      const cue = plan.days[d]?.cue;
      if (cue) lines.push(`  Target: ${cue}`);
      const c = session && cardio.find((x) => x.session_id === session.id);
      if (c) {
        lines.push(
          `  Logged: ${[
            c.duration_min != null && `${c.duration_min} min`,
            c.avg_cadence != null && `avg cadence ${c.avg_cadence} rpm`,
            c.resistance != null && `resistance ${c.resistance}`,
            c.avg_hr != null && `avg HR ${c.avg_hr}`,
            c.avg_power != null && `avg power ${c.avg_power} W`,
          ]
            .filter(Boolean)
            .join(", ") || "no numbers"}${c.notes ? ` | notes: ${c.notes}` : ""}`,
        );
      }
      for (const img of images.filter((i) => session && i.session_id === session.id)) {
        if (img.summary) lines.push(`  Wahoo graph (read earlier): ${img.summary}`);
        if (includeImages) {
          const [row] = await sql()<{ data: string; mime: string }[]>`select data, mime from cardio_images where id = ${img.id}`;
          if (row) {
            imageBlocks.push({ type: "text", text: `Wahoo screenshot from ${d} ${day.name}, rotation ${week.number}:` });
            imageBlocks.push({
              type: "image",
              source: { type: "base64", media_type: row.mime as "image/jpeg", data: row.data },
            });
          }
        }
      }
    }
  }
  return { text: lines.join("\n"), imageBlocks, plan };
}

export interface ReviewResult {
  week: Week;
  plan: WeekPlan;
}

/**
 * Review the current rotation, write next rotation's plan, and start it.
 * Called automatically when the Interval ride is finished, or from the button on the home screen.
 */
export async function reviewAndStartNextWeek(current: Week): Promise<ReviewResult> {
  await ready();
  const db = sql();

  // Up to 3 earlier rotations for trend context (text only), plus this one with screenshots.
  const earlier = await db<Week[]>`
    select * from weeks where number < ${current.number} order by number desc limit 3`;
  const reports = [];
  for (const w of earlier.reverse()) reports.push((await weekReport(w, false)).text);
  const now = await weekReport(current, true);
  reports.push(now.text);

  const prompt = `Here is the program:
${programText()}

Here is Glen's training log, oldest first. Each strength line shows the target and what he logged as weight×reps per set (BW = bodyweight).

${reports.join("\n\n")}

Write the plan for rotation ${current.number + 1}: a target for every exercise key, an intro for each of the 7 days, cue lines for Z2 and INT, and a short overall summary.`;

  const response = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "high", format: betaZodOutputFormat(ReviewSchema) },
    system: REVIEW_SYSTEM,
    messages: [{ role: "user", content: [...now.imageBlocks, { type: "text", text: prompt }] }],
  });

  if (response.stop_reason === "refusal") throw new Error("Claude declined to write the plan. Try again.");
  if (response.stop_reason === "max_tokens") throw new Error("Claude's plan was cut off. Try again.");
  const out = response.parsed_output;
  if (!out) throw new Error("Claude's plan couldn't be read. Try again.");

  const plan: WeekPlan = {
    source: "claude",
    generated_at: new Date().toISOString(),
    summary: out.summary,
    days: Object.fromEntries(out.days.map((d) => [d.day, { intro: d.intro, ...(d.cue ? { cue: d.cue } : {}) }])),
    exercises: Object.fromEntries(
      out.exercises.map((e) => [
        e.key,
        {
          weight: e.weight,
          band: e.band,
          sets: e.sets,
          rep_low: e.rep_low,
          rep_high: e.rep_high,
          seconds: e.seconds,
          change: e.change,
          note: e.note,
        },
      ]),
    ),
  };
  const safe = sanitizePlan(plan, sanitizePlan(now.plan, defaultPlan()));

  const next = await db.begin(async (tx) => {
    await tx`update weeks set completed_at = now() where id = ${current.id} and completed_at is null`;
    const [w] = await tx<Week[]>`
      insert into weeks (number, plan) values (${current.number + 1}, ${tx.json(JSON.parse(JSON.stringify(safe)))})
      returning *`;
    return w;
  });
  return { week: next, plan: safe };
}

// ---------- Reading a Wahoo screenshot ----------

const ScreenshotSchema = z.object({
  summary: z
    .string()
    .describe(
      "2–4 sentences describing the workout shape from the graph: warmup/cooldown, steady vs intervals (count, work/rest durations), cadence, power, heart rate and resistance ranges and drift.",
    ),
  duration_min: z.number().nullable(),
  avg_cadence: z.number().nullable(),
  avg_hr: z.number().nullable(),
  avg_power: z.number().nullable(),
  resistance: z.number().nullable().describe("Resistance level if shown, else null."),
});

export type ScreenshotReading = z.infer<typeof ScreenshotSchema>;

export async function readWahooScreenshot(base64: string, mime: string, day: DayKey): Promise<ScreenshotReading> {
  const response = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(ScreenshotSchema) },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mime as "image/jpeg", data: base64 } },
          {
            type: "text",
            text: `This is a screenshot from the Wahoo app of an indoor bike workout (${DAYS[day].name}). Read the numbers you can see and describe the shape of the workout from the graph. Use null for any number that isn't shown.`,
          },
        ],
      },
    ],
  });
  if (!response.parsed_output) throw new Error("Couldn't read the screenshot.");
  return response.parsed_output;
}
