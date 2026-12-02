"use client";
import { useEffect, useRef, useState } from "react";

let audio: AudioContext | null = null;

/** Call from a tap so the phone allows sound later. */
export function unlockAudio() {
  try {
    if (!audio) audio = new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    /* no sound available */
  }
}

/** Three short beeps plus a vibration. */
export function alarm() {
  try {
    navigator.vibrate?.([300, 150, 300, 150, 500]);
  } catch {
    /* no vibration */
  }
  try {
    if (!audio) audio = new AudioContext();
    const now = audio.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = i === 2 ? 1320 : 880;
      gain.gain.setValueAtTime(0.0001, now + i * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.5, now + i * 0.35 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.35 + 0.25);
      osc.connect(gain).connect(audio.destination);
      osc.start(now + i * 0.35);
      osc.stop(now + i * 0.35 + 0.3);
    }
  } catch {
    /* no sound */
  }
}

/** Keep the screen on while a timer runs. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    navigator.wakeLock
      .request("screen")
      .then((l) => {
        if (cancelled) void l.release();
        else lock = l;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      void lock?.release();
    };
  }, [active]);
}

/** Seconds left until `endsAt` (ms timestamp), ticking. Uses the clock, so it stays right if the phone sleeps. */
export function useRemaining(endsAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt == null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [endsAt]);
  return endsAt == null ? 0 : Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function fmt(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

const REST_KEY = "restSeconds";
export function getRestDefault(): number {
  try {
    const v = Number(localStorage.getItem(REST_KEY));
    return v >= 15 && v <= 600 ? v : 90;
  } catch {
    return 90;
  }
}
function setRestDefault(v: number) {
  try {
    localStorage.setItem(REST_KEY, String(v));
  } catch {
    /* ignore */
  }
}

/** Bar above the Finish button that counts down rest after a round. */
export function RestTimer(props: { endsAt: number; onChange: (endsAt: number | null) => void; label: string }) {
  const left = useRemaining(props.endsAt);
  const fired = useRef(false);
  useWakeLock(left > 0);

  useEffect(() => {
    fired.current = false;
  }, [props.endsAt]);
  useEffect(() => {
    if (left === 0 && !fired.current) {
      fired.current = true;
      alarm();
    }
  }, [left]);

  function adjust(delta: number) {
    const next = Math.max(Date.now() + 5000, props.endsAt + delta * 1000);
    setRestDefault(Math.min(600, Math.max(15, getRestDefault() + delta)));
    props.onChange(next);
  }

  return (
    <div className={`rest-bar ${left === 0 ? "done" : ""}`} role="timer" aria-live="polite">
      <div>
        <div style={{ flex: 1 }}>
          <div className="small">{left === 0 ? "Rest over. Go!" : props.label}</div>
          <div className="rest-time">{fmt(left)}</div>
        </div>
        {left > 0 && (
          <>
            <button className="btn secondary" onClick={() => adjust(-15)} aria-label="15 seconds less">
              −15
            </button>
            <button className="btn secondary" onClick={() => adjust(15)} aria-label="15 seconds more">
              +15
            </button>
          </>
        )}
        <button className="btn secondary" onClick={() => props.onChange(null)}>
          {left === 0 ? "Close" : "Skip"}
        </button>
      </div>
    </div>
  );
}

/** Countdown button for timed sets (farmer's walk, carries, holds). */
export function HoldTimer(props: { seconds: number; onDone: (seconds: number) => void }) {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const left = useRemaining(endsAt);
  useWakeLock(endsAt != null);

  useEffect(() => {
    if (endsAt != null && left === 0) {
      setEndsAt(null);
      alarm();
      props.onDone(props.seconds);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, endsAt]);

  function toggle() {
    unlockAudio();
    if (endsAt == null) {
      // 3-second lead-in to pick up the weights.
      const start = Date.now() + 3000;
      setStartedAt(start);
      setEndsAt(start + props.seconds * 1000);
    } else {
      setEndsAt(null);
      const held = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
      props.onDone(held);
    }
  }

  const running = endsAt != null;
  const lead = running && left > props.seconds;
  return (
    <button className={`hold-btn ${running ? "running" : ""}`} onClick={toggle} aria-label={running ? "Stop timer" : "Start timer"}>
      {!running ? `▶ ${props.seconds}s` : lead ? `Get ready ${left - props.seconds}` : `■ ${fmt(left)}`}
    </button>
  );
}
