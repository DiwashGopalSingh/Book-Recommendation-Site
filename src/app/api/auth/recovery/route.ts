import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, readerSessions, users } from "@/lib/db";
import { hashPassword, newRecoveryCode, passwordMatches, secretHash } from "@/lib/passwords";
import { recoveryMailConfig, sendRecoveryEmail } from "@/lib/recoveryEmail";
import { sessionCookie, sessionReader } from "@/lib/session";

const email = z.string().trim().toLowerCase().pipe(z.email().max(320));
const token = z.string().regex(/^[a-f0-9]{64}$/);
const password = z.string().min(8).max(1024);
const currentPassword = z.string().min(1).max(1024);
const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("request"), email }),
  z.object({ action: z.literal("enable"), currentPassword }),
  z.object({ action: z.literal("verify"), token }),
  z.object({ action: z.literal("replace"), currentPassword }),
  z.object({ action: z.literal("link"), token, password }),
  z.object({
    action: z.literal("code"), email, password,
    code: z.string().max(80).transform(value => value.toLowerCase().replace(/[\s-]/g, ""))
      .pipe(z.string().regex(/^[a-f0-9]{32}$/)),
  }),
]);

const reply = (data: object, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const invalid = () => reply({ error: "Invalid or expired recovery details. Check your code or request a new link." }, 400);
const unavailable = () => reply({ error: "Email recovery is unavailable. Use your saved recovery code." }, 503);
const clearedLink = { resetTokenHash: null, resetExpiresAt: null };
const clearedAttempts = { recoveryAttempts: 0, recoveryWindow: null };

export async function POST(req: NextRequest) {
  if (req.headers.get("sec-fetch-site") === "cross-site" ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json") return invalid();
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return invalid();
  const input = parsed.data;
  try {
    if (input.action === "request") {
      const config = recoveryMailConfig();
      if (!config) return unavailable();
      // Return the same response before looking up the address or contacting the sender.
      after(async () => {
        try { await sendRecoveryEmail(config, input.email, "reset"); }
        catch { console.error("Padhante could not deliver a password reset email."); }
      });
      return reply({ success: true }, 202);
    }

    const db = await getDatabase();
    if (input.action === "verify") {
      const [verified] = await db.update(users).set({ ...clearedLink, emailVerifiedAt: new Date() })
        .where(and(eq(users.status, "active"), isNull(users.emailVerifiedAt),
          eq(users.resetTokenHash, secretHash("verify:" + input.token)), gt(users.resetExpiresAt, new Date())))
        .returning({ id: users.id });
      return verified ? reply({ success: true }) : invalid();
    }

    if (input.action === "replace" || input.action === "enable") {
      const session = await sessionReader(req);
      if (!session) return reply({ error: "Sign in again to manage your recovery options." }, 401);
      const [account] = await db.select().from(users).where(eq(users.id, session.id));
      if (!account?.passwordHash || !await passwordMatches(input.currentPassword, account.passwordHash)) {
        return reply({ error: "Check your current password." }, 403);
      }
      if (input.action === "enable") {
        const config = recoveryMailConfig();
        if (!config || !account.email) return unavailable();
        if (!account.emailVerifiedAt) await sendRecoveryEmail(config, account.email, "verify");
        return reply({ verified: Boolean(account.emailVerifiedAt) });
      }
      const recovery = newRecoveryCode();
      const [updated] = await db.update(users)
        .set({ ...clearedAttempts, ...clearedLink, recoveryCodeHash: recovery.hash })
        .where(and(eq(users.id, account.id), eq(users.passwordHash, account.passwordHash), eq(users.status, "active")))
        .returning({ id: users.id });
      return updated ? reply({ recoveryCode: recovery.code }) : invalid();
    }

    // Lock the account before checking either secret. Only one simultaneous reset can win.
    return await db.transaction(async tx => {
      const [reader] = await tx.select().from(users).where(and(
        eq(users.status, "active"), isNotNull(users.passwordHash),
        input.action === "code" ? eq(users.email, input.email) : and(
          isNotNull(users.emailVerifiedAt), eq(users.resetTokenHash, secretHash("reset:" + input.token)),
          gt(users.resetExpiresAt, new Date())),
      )).for("update");
      if (!reader) return invalid();

      if (input.action === "code") {
        const now = new Date();
        const fresh = !reader.recoveryWindow || now.getTime() - reader.recoveryWindow.getTime() >= 10 * 60_000;
        const attempts = fresh ? 0 : reader.recoveryAttempts;
        if (attempts >= 10) return invalid();
        if (reader.recoveryCodeHash !== secretHash(input.code)) {
          await tx.update(users).set({ recoveryAttempts: attempts + 1, recoveryWindow: fresh ? now : reader.recoveryWindow })
            .where(eq(users.id, reader.id));
          return invalid();
        }
      }

      const recovery = newRecoveryCode();
      await tx.update(users).set({
        ...clearedLink, ...clearedAttempts, recoveryCodeHash: recovery.hash,
        passwordHash: await hashPassword(input.password), updatedAt: new Date(),
      }).where(eq(users.id, reader.id));
      await tx.delete(readerSessions).where(eq(readerSessions.userId, reader.id));
      const response = reply({ recoveryCode: recovery.code });
      response.cookies.delete(sessionCookie);
      return response;
    });
  } catch {
    return reply({ error: "Could not complete password recovery. Please try again." }, 503);
  }
}
