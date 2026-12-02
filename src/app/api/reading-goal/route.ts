import { and, eq, gte, lt } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, readingGoals, userBooks } from "@/lib/db";
import { sessionReader } from "@/lib/session";

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const settings = z.object({ target: z.number().int().min(1).max(10000), deadline: z.iso.date() });
const today = () => new Date().toISOString().slice(0, 10);

async function summary(db: Awaited<ReturnType<typeof getDatabase>>, goal: typeof readingGoals.$inferSelect) {
  const end = new Date(goal.deadline + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 1);
  const completed = await db.$count(userBooks, and(
    eq(userBooks.userId, goal.userId), eq(userBooks.status, "read"),
    gte(userBooks.finishedAt, goal.startedAt), lt(userBooks.finishedAt, end),
  ));
  return { target: goal.target, deadline: goal.deadline, completed };
}

export async function GET(req: NextRequest) {
  const reader = await sessionReader(req);
  if (!reader) return json({ error: "Sign in required" }, 401);
  const db = await getDatabase();
  const [goal] = await db.select().from(readingGoals).where(eq(readingGoals.userId, reader.id));
  return json({ goal: goal ? await summary(db, goal) : null });
}

export async function PUT(req: NextRequest) {
  const reader = await sessionReader(req);
  if (!reader) return json({ error: "Sign in required" }, 401);
  const input = settings.safeParse(await req.json().catch(() => null));
  if (!input.success || input.data.deadline < today()) {
    return json({ error: "Choose 1–10,000 books and a deadline of today or later (UTC)." }, 400);
  }
  const db = await getDatabase();
  const [goal] = await db.insert(readingGoals).values({ userId: reader.id, ...input.data })
    .onConflictDoUpdate({ target: readingGoals.userId, set: input.data }).returning();
  return json({ goal: await summary(db, goal) });
}

export async function DELETE(req: NextRequest) {
  const reader = await sessionReader(req);
  if (!reader) return json({ error: "Sign in required" }, 401);
  const db = await getDatabase();
  await db.delete(readingGoals).where(eq(readingGoals.userId, reader.id));
  return json({ goal: null });
}
