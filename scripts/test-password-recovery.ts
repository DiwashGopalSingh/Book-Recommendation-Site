import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import * as auth from "../src/app/api/auth/route";
import * as recovery from "../src/app/api/auth/recovery/route";
import { getDatabase, users } from "../src/lib/db";
import { sessionReader } from "../src/lib/session";
import { secretHash } from "../src/lib/passwords";
import { sendRecoveryEmail } from "../src/lib/recoveryEmail";

const request = (body: object, cookie = "") => new NextRequest("http://localhost/api/auth/recovery", {
  method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body),
});
const call = (body: object, cookie?: string) => recovery.POST(request(body, cookie));

export async function checkPasswordRecovery() {
  const db = await getDatabase();
  const email = "recovery@example.test";
  const password = "initial password";
  const where = eq(users.email, email);
  const account = async () => (await db.select().from(users).where(where))[0];
  const login = (value: string) => auth.POST(request({ action: "signin", email, password: value }));
  const signup = await auth.POST(request({ action: "signup", email, password }));
  const original = (await signup.json()).recoveryCode;
  assert.match(original, /^([A-F0-9]{4}-){7}[A-F0-9]{4}$/);
  assert.equal((await account()).recoveryCodeHash, secretHash(original.toLowerCase().replaceAll("-", "")));
  const cookie = signup.headers.get("set-cookie")!.split(";")[0];
  const second = await login(password);
  const otherCookie = second.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await second.json()).recoveryCode, undefined);
  assert.ok(await sessionReader(request({}, otherCookie)));
  const replace = { action: "replace", currentPassword: password };
  assert.equal((await call(replace)).status, 401);
  assert.equal((await call({ ...replace, currentPassword: "wrong" }, cookie)).status, 403);
  const code = (await (await call(replace, cookie)).json()).recoveryCode;
  const change = { action: "code", email, code, password: "another password" };
  assert.equal((await call({ ...change, code: original })).status, 400);
  assert.equal((await call({ ...change, email: "elsewhere@example.test" })).status, 400);
  assert.equal((await call({ ...change, password: "short" })).status, 400);
  assert.ok(await sessionReader(request({}, cookie)));
  const attempts = await Promise.all([call(change), call(change)]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [200, 400]);
  const fresh = (await attempts.find(r => r.ok)!.json()).recoveryCode;
  assert.ok(fresh && fresh !== code);
  assert.equal(await sessionReader(request({}, cookie)), null);
  assert.equal(await sessionReader(request({}, otherCookie)), null);
  assert.equal((await login(password)).status, 401);
  assert.equal((await login(change.password)).status, 200);
  assert.equal((await call(change)).status, 400);

  // Simulate a reader registered before recovery codes were introduced.
  await db.update(users).set({ recoveryCodeHash: null }).where(where);
  const legacy = await login(change.password);
  const legacyCode = (await legacy.json()).recoveryCode;
  assert.ok(legacyCode);
  for (let i = 0; i < 10; i++) assert.equal((await call(change)).status, 400);
  assert.equal((await call({ ...change, code: legacyCode })).status, 400);
  await db.update(users).set({ recoveryWindow: new Date(0) }).where(where);
  assert.equal((await call({ ...change, code: legacyCode, password })).status, 200);

  const config = { key: "test-only", from: "test@example.test", origin: "https://example.test" };
  const mail: string[] = [];
  const savedFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, options) => {
      mail.push(JSON.parse(String(options!.body)).text);
      return Response.json({ id: "test" });
    };
    await sendRecoveryEmail(config, email, "reset");
    assert.equal(mail.length, 0, "Never send reset links to unverified email addresses");
    await sendRecoveryEmail(config, email, "verify");
    const verify = mail[0].match(/#verify=([0-9a-f]{64})/)![1];
    assert.equal((await call({ action: "link", token: verify, password })).status, 400);
    assert.equal((await call({ action: "verify", token: verify })).status, 200);
    assert.equal((await call({ action: "verify", token: verify })).status, 400);
    await sendRecoveryEmail(config, email, "reset");
    await sendRecoveryEmail(config, email, "reset");
    assert.equal(mail.length, 2);
    const token = mail[1].match(/#reset=([0-9a-f]{64})/)![1];
    assert.equal((await account()).resetTokenHash, secretHash("reset:" + token));
    await db.update(users).set({ resetExpiresAt: new Date(0) }).where(where);
    const reset = { action: "link", token, password: "final password" };
    assert.equal((await call(reset)).status, 400);
    await sendRecoveryEmail(config, email, "reset");
    reset.token = mail[2].match(/#reset=([0-9a-f]{64})/)![1];
    assert.equal((await call(reset)).status, 200);
    assert.equal((await call(reset)).status, 400);
    assert.equal((await login(reset.password)).status, 200);
  } finally {
    globalThis.fetch = savedFetch;
    await db.delete(users).where(where);
  }
  console.log("Passed code, link, expiry, replay, throttling and session revocation checks.");
}
