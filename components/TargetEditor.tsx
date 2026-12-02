"use client";
import { useState } from "react";
import { BAND_LEVELS, weightsFor } from "@/lib/equipment";
import type { Exercise } from "@/lib/program";
import { api } from "./session";

export default function TargetEditor(props: { weekId: number; exercise: Exercise; weight: number | null; band: string | null }) {
  const e = props.exercise;
  const [value, setValue] = useState(e.equipment === "band" ? props.band ?? "" : props.weight != null ? String(props.weight) : "");
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");

  async function change(v: string) {
    setValue(v);
    setState("saving");
    try {
      await api("/api/targets", "PUT", {
        week_id: props.weekId,
        exercise_key: e.key,
        ...(e.equipment === "band" ? { band: v } : { weight: v || null }),
      });
      setState("saved");
    } catch {
      setState("error");
    }
  }

  return (
    <>
      <select aria-label={`Target for ${e.name}`} value={value} onChange={(ev) => change(ev.target.value)}>
        {e.equipment === "band" ? (
          <>
            <option value="">Band</option>
            {BAND_LEVELS.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </>
        ) : (
          <>
            <option value="">{e.equipment === "bodyweight" ? "BW" : "—"}</option>
            {weightsFor(e.equipment).map((w) => (
              <option key={w} value={String(w)}>
                {w} lb
              </option>
            ))}
          </>
        )}
      </select>
      <div className="small muted" style={{ minHeight: "1.2em" }}>
        {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Couldn't save" : ""}
      </div>
    </>
  );
}
