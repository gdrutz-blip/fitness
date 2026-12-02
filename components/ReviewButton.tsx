"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function ReviewButton({ auto = false, label = "Plan next week with Claude" }: { auto?: boolean; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  async function run() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/review", { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Claude couldn't finish the review");
      router.replace("/plan");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  useEffect(() => {
    if (auto && !started.current) {
      started.current = true;
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  return (
    <div style={{ marginTop: 10 }}>
      <button className="btn block" onClick={run} disabled={busy}>
        {busy ? "Claude is reviewing your week… (about a minute)" : label}
      </button>
      {error && <p className="error small">{error}</p>}
    </div>
  );
}
