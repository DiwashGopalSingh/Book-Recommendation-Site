import { and, eq, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, users } from "@/lib/db";
import { sessionReader } from "@/lib/session";

const labels = z.array(z.string().trim().min(1).max(160)).max(64);
const input = z.object({
  preferences: z.object({ genres: labels, interests: labels, readingGoal: z.string().trim().max(160).optional() }),
  importOnly: z.boolean().optional(),
  email: z.string(),
});
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function PUT(req: NextRequest) {
  const reader = await sessionReader(req);
  if (!reader) return json({ error: "Sign in required" }, 401);
  const result = input.safeParse(await req.json().catch(() => null));
  if (!result.success) return json({ error: "Invalid reading preferences" }, 400);
  if (result.data.email !== reader.email) return json({ error: "Your signed-in account changed. Refresh and try again." }, 409);

  const db = await getDatabase();
  const { preferences, importOnly } = result.data;
  const [updated] = await db.update(users).set({ readingPreferences: preferences })
    .where(and(eq(users.id, reader.id), importOnly ? isNull(users.readingPreferences) : undefined))
    .returning({ preferences: users.readingPreferences });
  if (updated) return json(updated);
  const [existing] = await db.select({ preferences: users.readingPreferences }).from(users).where(eq(users.id, reader.id));
  return json(existing);
}
