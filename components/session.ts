"use client";
import type { DayKey } from "@/lib/program";

export async function api<T = unknown>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Logged out");
  }
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export async function startSession(day: DayKey): Promise<number> {
  const { id } = await api<{ id: number }>("/api/sessions", "POST", { day });
  return id;
}

/** Finish the day. Returns the URL to go to next. */
export async function finishSession(id: number): Promise<string> {
  const { rotationDone } = await api<{ rotationDone: boolean }>(`/api/sessions/${id}/finish`, "POST");
  return rotationDone ? "/?review=1" : "/";
}
