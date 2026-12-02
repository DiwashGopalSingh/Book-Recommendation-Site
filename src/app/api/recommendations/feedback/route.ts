import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, recommendationDismissals, works } from "@/lib/db";
import { sessionReader } from "@/lib/session";

const input = z.object({ slug: z.string().min(1), dismissed: z.boolean() });

export async function PUT(req: NextRequest) {
  const reader = await sessionReader(req);
  if (!reader) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid feedback" }, { status: 400 });
  const db = await getDatabase();
  const [work] = await db.select({ id: works.id }).from(works)
    .where(and(eq(works.slug, parsed.data.slug), eq(works.status, "published")));
  if (!work) return NextResponse.json({ error: "Book unavailable" }, { status: 404 });
  const key = { userId: reader.id, workId: work.id };
  if (parsed.data.dismissed) {
    await db.insert(recommendationDismissals).values(key).onConflictDoNothing();
  } else {
    await db.delete(recommendationDismissals).where(and(
      eq(recommendationDismissals.userId, key.userId), eq(recommendationDismissals.workId, key.workId)));
  }
  return new NextResponse(null, { status: 204 });
}
