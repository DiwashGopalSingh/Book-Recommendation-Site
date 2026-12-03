import { and, asc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, readerMarks, works } from "@/lib/db";
import { sessionReader } from "@/lib/session";

const reply = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});
const location = z.number().int().min(0).max(10000000);
const note = z.string().max(2000);
const draft = z.object({
  kind: z.enum(["bookmark", "highlight"]), chapter: location, paragraph: location,
  start: location, end: location, quote: z.string().min(1).max(4000), note,
}).refine(m => m.kind === "bookmark" ? m.start === 0 && m.end === 0 :
  m.end > m.start && m.end - m.start === m.quote.length);

async function handle(req: NextRequest) {
  const reader = await sessionReader(req);
  if (!reader) return reply({ error: "Sign in required" }, 401);
  const db = await getDatabase();
  const slug = req.nextUrl.searchParams.get("slug");
  if (!slug) return reply({ error: "A book is required" }, 400);
  const [work] = await db.select({ id: works.id }).from(works).where(and(eq(works.slug, slug), eq(works.status, "published")));
  if (!work) return reply({ error: "Book unavailable" }, 404);
  const scope = and(eq(readerMarks.userId, reader.id), eq(readerMarks.workId, work.id));
  if (req.method === "GET") {
    const items = await db.select().from(readerMarks).where(scope)
      .orderBy(asc(readerMarks.chapter), asc(readerMarks.paragraph), asc(readerMarks.start));
    return reply({ items });
  }
  const body = await req.json().catch(() => null);
  if (req.method === "POST") {
    const mark = draft.safeParse(body);
    if (!mark.success) return reply({ error: "Invalid passage or note" }, 400);
    await db.insert(readerMarks).values({ ...mark.data, userId: reader.id, workId: work.id }).onConflictDoNothing();
    return reply({ saved: true });
  }
  const result = (req.method === "PATCH" ? z.object({ id: z.uuid(), note }) : z.object({ id: z.uuid() })).safeParse(body);
  if (!result.success) return reply({ error: "Invalid mark" }, 400);
  const where = and(scope, eq(readerMarks.id, result.data.id));
  const changed = req.method === "DELETE" ? await db.delete(readerMarks).where(where).returning({ id: readerMarks.id })
    : await db.update(readerMarks).set({ note: body.note }).where(where).returning({ id: readerMarks.id });
  return changed.length ? reply({ saved: true }) : reply({ error: "Mark unavailable" }, 404);
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
