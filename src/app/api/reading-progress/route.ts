import { and, desc, eq, lt } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, readingPositions, works } from "@/lib/db";
import { sessionReader } from "@/lib/session";

const headers = { "Cache-Control": "private, no-store" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const position = z.object({
  slug: z.string().min(1), chapter: z.number().int().min(0).max(100000),
  offsetPercent: z.number().min(0).max(100), savedAt: z.number().int().positive().max(8640000000000000),
});

export async function GET(req: NextRequest) {
  const reader = await sessionReader(req);
  if (!reader) return json({ error: "Sign in required" }, 401);
  const slug = req.nextUrl.searchParams.get("slug");
  const db = await getDatabase();
  const items = await db.select({ slug: works.slug, title: works.title, chapter: readingPositions.chapter,
    offsetPercent: readingPositions.offsetPercent }).from(readingPositions)
    .innerJoin(works, eq(works.id, readingPositions.workId))
    .where(and(eq(readingPositions.userId, reader.id), eq(works.status, "published"), slug ? eq(works.slug, slug) : undefined))
    .orderBy(desc(readingPositions.savedAt)).limit(slug ? 1 : 5);
  return json({ items });
}

export async function POST(req: NextRequest) {
  const reader = await sessionReader(req);
  if (!reader) return json({ error: "Sign in required" }, 401);
  const result = position.safeParse(await req.json().catch(() => null));
  if (!result.success) return json({ error: "Invalid reading position" }, 400);
  const { slug, chapter, offsetPercent, savedAt } = result.data;
  const db = await getDatabase();
  const [work] = await db.select({ id: works.id }).from(works).where(and(eq(works.slug, slug), eq(works.status, "published")));
  if (!work) return json({ error: "Book unavailable" }, 404);
  const changes = { chapter, offsetPercent, savedAt: new Date(Math.min(Date.now(), savedAt)) };
  await db.insert(readingPositions).values({ userId: reader.id, workId: work.id, ...changes }).onConflictDoUpdate({
    target: [readingPositions.userId, readingPositions.workId], set: changes,
    setWhere: lt(readingPositions.savedAt, changes.savedAt),
  });
  return json({ saved: true });
}
