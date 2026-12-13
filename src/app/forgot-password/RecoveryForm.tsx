"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { RecoveryCard, SaveRecoveryCode, actionStyle } from "@/components/auth/RecoveryCard";

const titles = {
  code: "Reset your password",
  request: "Email a reset link",
  link: "Choose a new password",
  verify: "Verify your email",
  replace: "Replace recovery code",
  enable: "Set up email recovery",
};
type Mode = keyof typeof titles;
const field = "mt-2 block w-full rounded-lg border border-white/20 bg-white/5 px-3 py-2.5 text-base text-white focus:border-teal-300 focus:outline-none";
const secondary = "text-sm text-teal-300 hover:underline";

export default function RecoveryForm({ login, manage, emailEnabled }: {
  login: string; manage: boolean; emailEnabled: boolean;
}) {
  const [mode, setMode] = useState<Mode>(manage ? "replace" : emailEnabled ? "request" : "code");
  const [token, setToken] = useState("");
  const [replacement, setReplacement] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // A fragment stays out of HTTP requests. Remove it from history on arrival.
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const intent = fragment.has("verify") ? "verify" : "reset";
    const secret = fragment.get(intent);
    if (!secret) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setToken(secret);
    setMode(intent === "verify" ? "verify" : "link");
  }, []);

  const managing = mode === "replace" || mode === "enable";
  const resetting = mode === "code" || mode === "link";
  function switchMode(next: Mode) {
    setMode(next);
    setNotice("");
    setError("");
    setToken("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const data = new FormData(event.currentTarget);
    if (resetting && data.get("password") !== data.get("confirm")) {
      setError("The passwords do not match.");
      return;
    }
    data.delete("confirm");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/recovery", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: mode, ...Object.fromEntries(data), token }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Please check your details.");
      } else if (mode === "request") {
        setNotice("If this address is verified for recovery, check your inbox and spam folder. The link expires in 15 minutes.");
      } else if (mode === "enable" || mode === "verify") {
        setNotice(mode === "verify" || result.verified
          ? "Your recovery email is verified."
          : "Open the verification link sent to your account email within 15 minutes.");
      } else {
        setReplacement(result.recoveryCode);
        if (resetting) {
          try {
            localStorage.removeItem("library_user");
            localStorage.setItem("library_account_change", String(Date.now()));
          } catch { /* Session revocation is handled on the server. */ }
        }
      }
      if (response.ok) setToken("");
    } catch {
      setError("Could not reach the recovery service. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (replacement) return (
    <SaveRecoveryCode code={replacement} reset={resetting}
      onContinue={() => window.location.replace(resetting ? login : "/")} />
  );

  return (
    <RecoveryCard title={titles[mode]}>
      {notice ? <p role="status" className="text-sm leading-6 text-teal-200">{notice}</p> : (
        <form key={mode} method="post" onSubmit={submit} className="space-y-4 text-sm text-neutral-200">
          {mode === "code" && <p>Use the one-time recovery code you saved when you signed up or signed in.</p>}
          {mode === "request" && <p>Enter the email address you verified for password recovery.</p>}
          {mode === "verify" && <p>Confirm this address for future password resets. Only continue if you requested this change.</p>}
          {mode === "replace" && <p>Generate a new private code for your account. Your previous code and any pending email links will stop working.</p>}
          {mode === "enable" && <p>Confirm your password to send a verification link to your account email.</p>}
          {(mode === "code" || mode === "request") && (
            <label className="block">Email address
              <input required type="email" name="email" autoComplete="username" maxLength={320} className={field} />
            </label>
          )}
          {mode === "code" && (
            <label className="block">Recovery code
              <input required name="code" autoComplete="off" spellCheck={false} maxLength={80} className={field + " font-mono"} />
            </label>
          )}
          {managing && (
            <label className="block">Current password
              <input required type="password" name="currentPassword" autoComplete="current-password" maxLength={1024} className={field} />
            </label>
          )}
          {resetting && (
            <>
              <label className="block">New password
                <input required type="password" name="password" autoComplete="new-password" minLength={8} maxLength={1024}
                  placeholder="At least 8 characters" className={field} />
              </label>
              <label className="block">Confirm new password
                <input required type="password" name="confirm" autoComplete="new-password" minLength={8} maxLength={1024} className={field} />
              </label>
              <p className="text-xs text-neutral-400">Changing your password signs you out on all devices.</p>
            </>
          )}
          {error && <p role="alert" className="text-rose-300">{error}</p>}
          <button disabled={busy} className={actionStyle} type="submit">
            {busy ? "Please wait…" : resetting ? "Reset password" : mode === "request" ? "Send reset link"
              : mode === "enable" ? "Send verification link" : mode === "verify" ? "Verify email" : "Generate new code"}
          </button>
        </form>
      )}
      <div className="flex flex-wrap justify-between gap-3">
        {emailEnabled && !busy && mode !== "verify" && (
          <button type="button" className={secondary} onClick={() => switchMode(
            managing ? (mode === "enable" ? "replace" : "enable") : mode === "request" ? "code" : "request"
          )}>
            {managing ? (mode === "enable" ? "Replace recovery code" : "Set up email recovery")
              : mode === "request" ? "Use a recovery code" : "Request an email link"}
          </button>
        )}
        <Link className={secondary} href={managing ? "/" : login}>{managing ? "Back to library" : "Back to sign in"}</Link>
      </div>
      {mode === "code" && <p className="text-xs leading-5 text-neutral-400">
        No saved code? If you still know your password, sign in and select the key icon next to Sign Out to create one.
        {!emailEnabled && " Email recovery is currently unavailable."}
      </p>}
    </RecoveryCard>
  );
}
