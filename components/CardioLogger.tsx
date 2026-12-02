"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { DayKey } from "@/lib/program";
import { api, finishSession, startSession } from "./session";

type Fields = {
  duration_min: string;
  avg_cadence: string;
  resistance: string;
  avg_hr: string;
  avg_power: string;
  notes: string;
};

interface Row {
  duration_min: number | null;
  avg_cadence: number | null;
  resistance: number | null;
  avg_hr: number | null;
  avg_power: number | null;
  notes: string | null;
}

interface Img {
  id: number;
  summary: string | null;
}

const NUMBER_FIELDS: { key: keyof Fields; label: string }[] = [
  { key: "duration_min", label: "Time (min)" },
  { key: "avg_cadence", label: "Avg cadence (RPM)" },
  { key: "resistance", label: "Resistance level" },
  { key: "avg_hr", label: "Avg heart rate" },
  { key: "avg_power", label: "Avg power (W)" },
];

const str = (v: number | string | null | undefined) => (v == null ? "" : String(v));

/** Shrink a phone screenshot before upload (keeps it readable for Claude, small for the database). */
async function compress(file: File): Promise<{ mime: string; data: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.85);
  return { mime: "image/jpeg", data: url.slice(url.indexOf(",") + 1) };
}

export default function CardioLogger(props: {
  day: DayKey;
  sessionId: number | null;
  finished: boolean;
  initial: Row | null;
  last: Row | null;
  images: Img[];
}) {
  const router = useRouter();
  const [sessionId, setSessionId] = useState(props.sessionId);
  const [f, setF] = useState<Fields>({
    duration_min: str(props.initial?.duration_min),
    avg_cadence: str(props.initial?.avg_cadence),
    resistance: str(props.initial?.resistance),
    avg_hr: str(props.initial?.avg_hr),
    avg_power: str(props.initial?.avg_power),
    notes: props.initial?.notes ?? "",
  });
  const [images, setImages] = useState(props.images);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function ensureSession() {
    if (sessionId) return sessionId;
    const id = await startSession(props.day);
    setSessionId(id);
    return id;
  }

  async function save(fields = f) {
    const sid = await ensureSession();
    await api("/api/cardio", "PUT", { session_id: sid, ...fields });
  }

  async function upload(file: File) {
    setBusy("upload");
    setError("");
    setMsg("Uploading, then Claude reads the graph…");
    try {
      const sid = await ensureSession();
      const img = await compress(file);
      const res = await api<{ id: number; reading: null | Record<string, number | string | null>; warning?: string }>(
        "/api/cardio/image",
        "POST",
        { session_id: sid, ...img },
      );
      setImages((p) => [...p, { id: res.id, summary: (res.reading?.summary as string) ?? null }]);
      if (res.reading) {
        // Fill in any numbers you haven't typed yet.
        const next = { ...f };
        for (const { key } of NUMBER_FIELDS) {
          const v = res.reading[key];
          if (!next[key] && v != null) next[key] = String(v);
        }
        setF(next);
        await save(next);
        setMsg("Claude read the screenshot and filled in what it could. Check the numbers.");
      } else {
        setMsg(res.warning ? `Saved the screenshot, but ${res.warning}` : "Saved the screenshot.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setMsg("");
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: number) {
    if (!window.confirm("Remove this screenshot?")) return;
    await api(`/api/cardio/image/${id}`, "DELETE");
    setImages((p) => p.filter((i) => i.id !== id));
  }

  async function finish() {
    setBusy("finish");
    setError("");
    try {
      await save();
      const to = await finishSession(sessionId ?? (await ensureSession()));
      router.push(to);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(null);
    }
  }

  const last = props.last;
  return (
    <>
      {last && (
        <p className="small muted">
          Last time:{" "}
          {[
            last.duration_min != null && `${last.duration_min} min`,
            last.avg_cadence != null && `${last.avg_cadence} RPM`,
            last.resistance != null && `level ${last.resistance}`,
            last.avg_hr != null && `${last.avg_hr} bpm`,
            last.avg_power != null && `${last.avg_power} W`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Wahoo screenshot</h2>
        <p className="small muted">
          After your ride, add a screenshot of the workout graph from the Wahoo app. Claude reads it and fills in the numbers below.
        </p>
        <label className="btn secondary block" style={{ marginTop: 8 }}>
          {busy === "upload" ? "Working…" : "Add screenshot"}
          <input
            type="file"
            accept="image/*"
            hidden
            disabled={busy === "upload"}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload(file);
            }}
          />
        </label>
        {msg && <p className="small">{msg}</p>}
        {images.map((i) => (
          <div key={i.id} className="shot">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <a href={`/api/cardio/image/${i.id}`} target="_blank" rel="noreferrer">
              <img src={`/api/cardio/image/${i.id}`} alt="Wahoo workout screenshot" />
            </a>
            <div style={{ flex: 1 }}>
              <p className="small">{i.summary ?? "Not read yet."}</p>
              <button className="btn secondary small" style={{ padding: "4px 10px" }} onClick={() => remove(i.id)}>
                Remove
              </button>
            </div>
          </div>
        ))}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Numbers</h2>
        <div className="grid2">
          {NUMBER_FIELDS.map(({ key, label }) => (
            <label key={key} className="field">
              {label}
              <input
                type="number"
                inputMode="decimal"
                value={f[key]}
                onChange={(e) => setF({ ...f, [key]: e.target.value })}
                onBlur={() => save().catch((e) => setError(String(e.message ?? e)))}
              />
            </label>
          ))}
        </div>
        <label className="field" style={{ marginTop: 10 }}>
          Notes (optional)
          <textarea
            value={f.notes}
            onChange={(e) => setF({ ...f, notes: e.target.value })}
            onBlur={() => save().catch((e) => setError(String(e.message ?? e)))}
            placeholder="How did it feel? Anything Claude should know?"
          />
        </label>
      </section>
      {error && <p className="error">{error}</p>}

      <div className="footer-bar">
        <div>
          <button className="btn" onClick={finish} disabled={busy !== null}>
            {props.finished ? "Save & close" : "Finish ride"}
          </button>
        </div>
      </div>
    </>
  );
}
