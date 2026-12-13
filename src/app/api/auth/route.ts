import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, users } from "@/lib/db";
import { hashPassword, newRecoveryCode, passwordMatches } from "@/lib/passwords";
import { issueSession, revokeSession, sessionCookie, sessionLifetime, sessionReader } from "@/lib/session";

const credentials = z.object({
  action: z.enum(["signup", "signin"]),
  email: z.email().max(320), password: z.string().min(1).max(1024),
  name: z.string().trim().max(150).optional(),
});
const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET(req: NextRequest) {
  const user = await sessionReader(req);
  return NextResponse.json({ user: user && { id: user.id, name: user.name, email: user.email, preferences: user.preferences ?? undefined } }, { headers: privateHeaders });
}

export async function POST(req: NextRequest) {
  const parsed = credentials.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  const { action, password, name } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  const db = await getDatabase();
  let reader: typeof users.$inferSelect | undefined;
  if (action === "signup") {
    [reader] = await db.insert(users).values({
      email, displayName: name || "Community Reader", passwordHash: await hashPassword(password),
    }).onConflictDoNothing({ target: users.email }).returning();
    if (!reader) return NextResponse.json({ error: "An account already uses this email." }, { status: 409 });
  } else {
    [reader] = await db.select().from(users).where(eq(users.email, email));
    if (!await passwordMatches(password, reader?.passwordHash) || reader?.status !== "active") {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }
  }
  // Serialize session issuance with password resets. A concurrent password change
  // must not leave a new session authenticated with the old password.
  const { id, passwordHash } = reader;
  const issued = await db.transaction(async tx => {
    const [current] = await tx.select({ code: users.recoveryCodeHash }).from(users)
      .where(and(eq(users.id, id), eq(users.passwordHash, passwordHash!), eq(users.status, "active")))
      .for("update");
    if (!current) return null;
    const recovery = current.code ? null : newRecoveryCode();
    if (recovery) await tx.update(users).set({ recoveryCodeHash: recovery.hash }).where(eq(users.id, id));
    return { token: await issueSession(id, tx), recoveryCode: recovery?.code };
  });
  if (!issued) return NextResponse.json({ error: "Please sign in again." }, { status: 401, headers: privateHeaders });
  await revokeSession(req);
  const { token, recoveryCode } = issued;
  const response = NextResponse.json({ recoveryCode, user: { name: reader.displayName, email: reader.email, preferences: reader.readingPreferences ?? undefined } }, { headers: privateHeaders });
  response.cookies.set(sessionCookie, token, { httpOnly: true, sameSite: "lax", secure: req.nextUrl.protocol === "https:", path: "/", maxAge: sessionLifetime });
  return response;
}

export async function DELETE(req: NextRequest) {
  await revokeSession(req);
  const response = NextResponse.json({ success: true }, { headers: privateHeaders });
  response.cookies.delete(sessionCookie);
  return response;
}
