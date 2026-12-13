"use client";

import { useState, type ReactNode } from "react";
import { BookOpen, Check, Copy, KeyRound } from "lucide-react";

export function RecoveryCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen grid place-items-center bg-neutral-950 px-4 py-10 text-white"
      style={{ backgroundImage: "linear-gradient(#09090bcc, #09090bf2), url('/books-bg.jpg')", backgroundSize: "cover" }}>
      <section className="w-full max-w-md space-y-5 rounded-2xl border border-white/15 bg-neutral-950/95 p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center gap-2 font-serif text-lg tracking-wide text-teal-300">
          <BookOpen className="h-5 w-5" /> Padhante
        </div>
        <h1 className="font-serif text-3xl font-semibold">{title}</h1>
        {children}
      </section>
    </main>
  );
}

export const actionStyle = "block w-full rounded-lg bg-teal-300 px-4 py-3 text-center font-semibold text-teal-950 hover:bg-teal-200 disabled:opacity-60";

export function SaveRecoveryCode({ code, onContinue, reset = false }: {
  code: string; onContinue: () => void; reset?: boolean;
}) {
  const [copy, setCopy] = useState("Copy code");
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopy("Copied");
    } catch {
      setCopy("Select and copy the code above");
    }
  }

  return (
    <RecoveryCard title={reset ? "Password changed" : "Save your recovery code"}>
      {reset && <p role="status" className="text-sm text-teal-200">All devices have been signed out. Save your new recovery code before signing in again.</p>}
      <p className="text-sm leading-6 text-neutral-300">
        Use this one-time code if you forget your password. Store it in a password manager or write it down somewhere private.
        Anyone with your code and email can reset your password.
      </p>
      <div className="space-y-3 rounded-xl border border-teal-300/25 bg-teal-950/35 p-4 text-center">
        <code className="block select-all break-words font-mono text-lg tracking-wide text-teal-100">{code}</code>
        <button type="button" onClick={copyCode} className="inline-flex items-center gap-2 text-sm font-semibold text-teal-300">
          {copy === "Copied" ? <Check size={16} /> : <Copy size={16} />} <span aria-live="polite">{copy}</span>
        </button>
      </div>
      <p className="flex gap-2 text-xs leading-5 text-neutral-400"><KeyRound size={16} className="shrink-0" />
        This code is shown only once. You can replace it from your account while signed in.
      </p>
      <button type="button" className={actionStyle} onClick={onContinue}>
        {reset ? "Continue to sign in" : "I’ve saved my code"}
      </button>
    </RecoveryCard>
  );
}
