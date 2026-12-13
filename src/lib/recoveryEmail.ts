import { randomBytes } from "node:crypto";
import { and, eq, isNotNull, isNull, lte, or } from "drizzle-orm";
import { getDatabase, users } from "./db";
import { secretHash } from "./passwords";

export function recoveryMailConfig() {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.PASSWORD_RESET_FROM?.trim();
  const origin = process.env.PASSWORD_RESET_ORIGIN?.trim().replace(/\/$/, "");
  // Never derive the destination of a reset link from the incoming Host header.
  if (!key || !from || !origin || !/^https:\/\/[a-z0-9.-]+$/i.test(origin)) return null;
  return { key, from, origin };
}

export type RecoveryMailConfig = NonNullable<ReturnType<typeof recoveryMailConfig>>;

export async function sendRecoveryEmail(config: RecoveryMailConfig, email: string, purpose: "verify" | "reset") {
  const db = await getDatabase();
  const token = randomBytes(32).toString("hex");
  const hash = secretHash(purpose + ":" + token);
  const verifying = purpose === "verify";
  // One live link per account. Repeated requests cannot invalidate a delivered link.
  const [claimed] = await db.update(users).set({
    resetTokenHash: hash, resetExpiresAt: new Date(Date.now() + 15 * 60_000),
  }).where(and(
    eq(users.email, email), eq(users.status, "active"), isNotNull(users.passwordHash),
    verifying ? isNull(users.emailVerifiedAt) : isNotNull(users.emailVerifiedAt),
    or(isNull(users.resetExpiresAt), lte(users.resetExpiresAt, new Date())),
  )).returning({ id: users.id });
  if (!claimed) return;

  const action = verifying ? "Verify your recovery email" : "Reset your password";
  const link = config.origin + "/forgot-password#" + purpose + "=" + token;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + config.key, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: config.from, to: [email], subject: action + " for Padhante",
        text: action + " by opening this link within 15 minutes.\n\n" + link +
          "\n\nIf you did not request this, ignore this message. Never share this link.",
      }),
    });
    if (!response.ok) throw new Error("Mail delivery rejected");
  } catch {
    // Release only this failed delivery so the reader can request a fresh link.
    await db.update(users).set({ resetTokenHash: null, resetExpiresAt: null })
      .where(and(eq(users.id, claimed.id), eq(users.resetTokenHash, hash)));
    throw new Error("Recovery email delivery failed");
  }
}
