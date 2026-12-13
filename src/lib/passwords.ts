import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const digest = await derive(password, salt, 64) as Buffer;
  return salt + ":" + digest.toString("hex");
}

export async function passwordMatches(password: string, stored?: string | null) {
  const [salt, expected] = stored?.split(":") ?? [];
  const actual = await derive(password, salt || "unregistered-reader", 64) as Buffer;
  return /^[a-f0-9]{128}$/.test(expected ?? "") && timingSafeEqual(actual, Buffer.from(expected, "hex"));
}

// Only high-entropy, server-generated secrets use this fast digest.
export function secretHash(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

export function newRecoveryCode() {
  const raw = randomBytes(16).toString("hex");
  return { code: raw.match(/.{4}/g)!.join("-").toUpperCase(), hash: secretHash(raw) };
}
