import { handle, HttpError, int } from "@/lib/api";
import { readWahooScreenshot } from "@/lib/coach";
import { getSession } from "@/lib/data";
import { ready, sql } from "@/lib/db";

export const maxDuration = 120;

const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

export const POST = handle(async (request: Request) => {
  await ready();
  const b = (await request.json()) as { session_id?: number; mime?: string; data?: string };
  const id = int(b.session_id);
  const session = id ? await getSession(id) : null;
  if (!session) throw new HttpError(400, "Missing session");
  if (!b.mime || !ALLOWED.includes(b.mime) || !b.data) throw new HttpError(400, "Send a JPEG, PNG or WebP image");
  if (b.data.length > 4_000_000) throw new HttpError(413, "Image is too large");

  const [img] = await sql()<{ id: number }[]>`
    insert into cardio_images (session_id, mime, data) values (${id}, ${b.mime}, ${b.data}) returning id`;

  // Claude reads the graph now, so the numbers can be filled in and the weekly review has a description.
  try {
    const reading = await readWahooScreenshot(b.data, b.mime, session.day);
    await sql()`update cardio_images set summary = ${reading.summary} where id = ${img.id}`;
    return { id: img.id, reading };
  } catch (err) {
    console.error(err);
    return { id: img.id, reading: null, warning: err instanceof Error ? err.message : "Couldn't read the image" };
  }
});
