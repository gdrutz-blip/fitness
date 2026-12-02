"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BAND_SUGGESTIONS, weightsFor } from "@/lib/equipment";
import type { ExerciseTarget } from "@/lib/plan";
import { DAYS, type DayKey, type Exercise, type StrengthDay } from "@/lib/program";
import { api, finishSession, startSession } from "./session";
import { HoldTimer, RestTimer, getRestDefault, unlockAudio } from "./timers";

interface SetRow {
  exercise_key: string;
  set_number: number;
  weight: number | null;
  band: string | null;
  reps: number | null;
  seconds: number | null;
}

interface Entry {
  weight: string;
  band: string;
  amount: string; // reps or seconds
  saved: boolean;
}

const CHANGE_TEXT: Record<string, string> = {
  increase_weight: "Weight up",
  increase_reps: "Reps up",
  hold: "Hold",
  decrease: "Lighter",
  deload: "Deload",
  new: "",
};

function targetLine(e: Exercise, t: ExerciseTarget | undefined) {
  if (!t) return "";
  const reps = e.unit === "seconds" ? `${t.seconds ?? e.repHigh}s` : t.rep_low === t.rep_high ? `${t.rep_low}` : `${t.rep_low}–${t.rep_high}`;
  const load =
    e.equipment === "band" ? t.band ?? "band" : t.weight != null ? `${t.weight} lb` : e.equipment === "bodyweight" ? "bodyweight" : "your choice";
  return `${t.sets} × ${reps} @ ${load}`;
}

export default function StrengthLogger(props: {
  day: DayKey;
  weekId: number;
  sessionId: number | null;
  finished: boolean;
  targets: Record<string, ExerciseTarget>;
  sets: SetRow[];
  lastTime: Record<string, string>;
}) {
  const router = useRouter();
  const def = DAYS[props.day] as StrengthDay;
  const [sessionId, setSessionId] = useState(props.sessionId);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [restLabel, setRestLabel] = useState("Rest");

  const initial = useMemo(() => {
    const m: Record<string, Entry> = {};
    for (const g of def.groups)
      for (const e of g.exercises) {
        const t = props.targets[e.key];
        const sets = Math.max(t?.sets ?? e.sets, ...props.sets.filter((s) => s.exercise_key === e.key).map((s) => s.set_number));
        for (let n = 1; n <= sets; n++) {
          const s = props.sets.find((x) => x.exercise_key === e.key && x.set_number === n);
          m[`${e.key}#${n}`] = s
            ? {
                weight: s.weight != null ? String(s.weight) : "",
                band: s.band ?? "",
                amount: String((e.unit === "seconds" ? s.seconds : s.reps) ?? ""),
                saved: true,
              }
            : {
                weight: t?.weight != null ? String(t.weight) : "",
                band: t?.band ?? "",
                amount: e.unit === "seconds" ? String(t?.seconds ?? e.repHigh) : "",
                saved: false,
              };
        }
      }
    return m;
  }, [def, props.sets, props.targets]);
  const [entries, setEntries] = useState(initial);

  const setsFor = (e: Exercise) =>
    Object.keys(entries).filter((k) => k.startsWith(`${e.key}#`)).length;
  const rounds = Math.max(...def.groups.flatMap((g) => g.exercises.map(setsFor)));

  function update(id: string, patch: Partial<Entry>) {
    setEntries((prev) => {
      const next = { ...prev, [id]: { ...prev[id], ...patch, saved: false } };
      // Carry a changed weight forward to later sets of the same exercise that aren't logged yet.
      if (patch.weight !== undefined || patch.band !== undefined) {
        const [key, n] = id.split("#");
        for (const k of Object.keys(next)) {
          const [k2, n2] = k.split("#");
          if (k2 === key && Number(n2) > Number(n) && !next[k].saved) next[k] = { ...next[k], ...patch };
        }
      }
      return next;
    });
  }

  async function ensureSession() {
    if (sessionId) return sessionId;
    const id = await startSession(props.day);
    setSessionId(id);
    return id;
  }

  /** Start the rest timer once every exercise in this round of the superset is logged. */
  function maybeRest(e: Exercise, n: number) {
    const g = def.groups.find((x) => x.exercises.some((y) => y.key === e.key));
    if (!g) return;
    const inRound = g.exercises.filter((x) => entries[`${x.key}#${n}`]);
    const done = inRound.every((x) => x.key === e.key || entries[`${x.key}#${n}`].saved);
    if (!done) return;
    const more = g.exercises.some((x) => entries[`${x.key}#${n + 1}`]);
    setRestLabel(more ? `Rest before ${g.exercises.length > 1 ? "round" : "set"} ${n + 1}` : "Rest");
    setRestEndsAt(Date.now() + getRestDefault() * 1000);
  }

  async function save(e: Exercise, n: number) {
    unlockAudio();
    const id = `${e.key}#${n}`;
    const entry = entries[id];
    setBusy(id);
    setError("");
    try {
      const sid = await ensureSession();
      if (entry.saved) {
        await api("/api/sets", "DELETE", { session_id: sid, exercise_key: e.key, set_number: n });
        setEntries((p) => ({ ...p, [id]: { ...p[id], saved: false } }));
      } else {
        await api("/api/sets", "PUT", {
          session_id: sid,
          exercise_key: e.key,
          set_number: n,
          weight: e.equipment === "band" ? null : entry.weight || null,
          band: e.equipment === "band" ? entry.band || null : null,
          reps: e.unit === "reps" ? entry.amount || null : null,
          seconds: e.unit === "seconds" ? entry.amount || null : null,
        });
        setEntries((p) => ({ ...p, [id]: { ...p[id], saved: true } }));
        maybeRest(e, n);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  async function finish() {
    setBusy("finish");
    setError("");
    try {
      const sid = await ensureSession();
      const to = await finishSession(sid);
      router.push(to);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(null);
    }
  }

  function addSet(e: Exercise) {
    const n = setsFor(e) + 1;
    const prev = entries[`${e.key}#${n - 1}`];
    setEntries((p) => ({ ...p, [`${e.key}#${n}`]: { weight: prev?.weight ?? "", band: prev?.band ?? "", amount: "", saved: false } }));
  }

  const loggedCount = Object.values(entries).filter((x) => x.saved).length;

  return (
    <>
      {def.groups.map((g) => (
        <section key={g.name} className="card">
          <h2 style={{ marginTop: 0 }}>{g.exercises.length > 1 ? `${g.name}: ${g.exercises.map((e) => e.label).join(" → ")}` : g.name}</h2>
          {g.exercises.map((e) => {
            const t = props.targets[e.key];
            return (
              <div key={e.key}>
                <div className="ex-head">
                  <span className="ex-label">{e.label}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{e.name}</div>
                    <div className="target">
                      Target: {targetLine(e, t)}{" "}
                      {t && CHANGE_TEXT[t.change] && <span className={`change ${t.change}`}>· {CHANGE_TEXT[t.change]}</span>}
                    </div>
                    {t?.note && <div className="small muted">{t.note}</div>}
                    {props.lastTime[e.key] && <div className="small muted">Last time: {props.lastTime[e.key]}</div>}
                    {e.hint && <div className="small muted">{e.hint}</div>}
                  </div>
                </div>
              </div>
            );
          })}

          {Array.from({ length: Math.max(...g.exercises.map(setsFor)) }, (_, i) => i + 1).map((n) => (
            <div key={n} className="round" style={{ marginTop: 14 }}>
              <h3>{g.exercises.length > 1 ? `Round ${n}` : `Set ${n}`}</h3>
              {g.exercises
                .filter((e) => entries[`${e.key}#${n}`])
                .map((e) => {
                  const id = `${e.key}#${n}`;
                  const en = entries[id];
                  const t = props.targets[e.key];
                  const options = weightsFor(e.equipment);
                  return (
                    <div key={id} className={`setrow ${en.saved ? "saved" : ""}`}>
                      <span className="who">{e.label}</span>
                      {e.unit === "seconds" ? (
                        <HoldTimer
                          seconds={t?.seconds ?? e.repHigh}
                          onDone={(s) => update(id, { amount: String(s) })}
                        />
                      ) : (
                        <span className="exname">{e.name}</span>
                      )}
                      {e.equipment === "band" ? (
                        <input
                          type="text"
                          aria-label="Band or cable"
                          list="band-suggestions"
                          placeholder="Band"
                          value={en.band}
                          onChange={(ev) => update(id, { band: ev.target.value })}
                        />
                      ) : (
                        <select aria-label="Weight (lb)" value={en.weight} onChange={(ev) => update(id, { weight: ev.target.value })}>
                          <option value="">{e.equipment === "bodyweight" ? "BW" : "lb"}</option>
                          {options.map((w) => (
                            <option key={w} value={String(w)}>
                              {w} lb
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        type="number"
                        inputMode="numeric"
                        aria-label={e.unit === "seconds" ? "Seconds" : "Reps"}
                        placeholder={e.unit === "seconds" ? "sec" : t ? (t.rep_low === t.rep_high ? `${t.rep_low}` : `${t.rep_low}–${t.rep_high}`) : "reps"}
                        value={en.amount}
                        onChange={(ev) => update(id, { amount: ev.target.value })}
                      />
                      <button
                        className={`tick ${en.saved ? "on" : ""}`}
                        aria-label={en.saved ? "Logged (tap to undo)" : "Log set"}
                        disabled={busy === id || (!en.saved && !en.amount)}
                        onClick={() => save(e, n)}
                      >
                        ✓
                      </button>
                    </div>
                  );
                })}
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            {g.exercises.map((e) => (
              <button key={e.key} className="btn secondary small" style={{ padding: "6px 10px" }} onClick={() => addSet(e)}>
                + set {e.label}
              </button>
            ))}
          </div>
        </section>
      ))}
      {rounds === 0 && <p className="muted">No exercises.</p>}
      <datalist id="band-suggestions">
        {Array.from(new Set([...Object.values(entries).map((x) => x.band).filter(Boolean), ...BAND_SUGGESTIONS])).map((b) => (
          <option key={b} value={b} />
        ))}
      </datalist>
      {error && <p className="error">{error}</p>}

      {restEndsAt != null && <RestTimer endsAt={restEndsAt} label={restLabel} onChange={setRestEndsAt} />}

      <div className="footer-bar">
        <div>
          <span className="muted small" style={{ alignSelf: "center" }}>
            {loggedCount} set{loggedCount === 1 ? "" : "s"} logged
          </span>
          <button className="btn" onClick={finish} disabled={busy === "finish"}>
            {props.finished ? "Save & close" : loggedCount ? "Finish workout" : "Mark as skipped"}
          </button>
        </div>
      </div>
    </>
  );
}
