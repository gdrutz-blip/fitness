import { handle, HttpError } from "@/lib/api";
import { ready, sql } from "@/lib/db";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await ready();
  const id = Number((await ctx.params).id);
  const [row] = await sql()<{ mime: string; data: string }[]>`select mime, data from cardio_images where id = ${id}`;
  if (!row) throw new HttpError(404, "Not found");
  return new Response(Buffer.from(row.data, "base64"), {
    headers: { "content-type": row.mime, "cache-control": "private, max-age=31536000, immutable" },
  });
});

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await ready();
  const id = Number((await ctx.params).id);
  await sql()`delete from cardio_images where id = ${id}`;
  return { ok: true };
});
