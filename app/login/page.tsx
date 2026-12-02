"use client";
import { useState } from "react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) window.location.href = "/";
    else {
      setError((await res.json().catch(() => ({}))).error ?? "Couldn't log in");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card" style={{ marginTop: 60 }}>
      <h1>Workouts</h1>
      <p className="muted">Enter your app password. You'll stay logged in on this device.</p>
      <input type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
      {error && <p className="error">{error}</p>}
      <button className="btn block" style={{ marginTop: 12 }} disabled={busy || !password}>
        Log in
      </button>
    </form>
  );
}
