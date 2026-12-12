"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, Check } from "lucide-react";

interface Props {
  slug: string;
  title: string;
  saved: boolean;
  iconOnly?: boolean;
  onMessage: (message: string) => void;
  onSaved?: (slug: string) => void;
}

export function ShelfSaveAction({ slug, title, saved, iconOnly, onMessage, onSaved }: Props) {
  const [pending, setPending] = useState(false);
  const position = iconOnly
    ? "absolute top-2 right-2 z-20 p-2 rounded-full shadow-xs"
    : "mt-3 w-full gap-1.5 py-1.5 px-2 rounded-xl border text-xs font-semibold";
  const style = `${position} flex items-center justify-center transition-colors`;

  if (saved) {
    return (
      <Link href={`/book/${slug}#my-shelf`} prefetch={false}
        aria-label={`Manage shelf for ${title}`} title="Manage shelf"
        className={`${style} bg-teal-700 text-white hover:bg-teal-800 border-transparent`}>
        <Check className="h-4 w-4" />
        {!iconOnly && <span>Manage shelf</span>}
      </Link>
    );
  }

  async function save() {
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch("/api/shelves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, status: "want_to_read", addOnly: true }),
      });
      if (response.status === 401) {
        onMessage("Sign in to save books to your shelf.");
        return;
      }
      if (!response.ok) throw new Error("Shelf update failed");
      const data = await response.json();
      onSaved?.(slug);
      window.dispatchEvent(new CustomEvent("shelf-updated", { detail: { count: data.totalShelved } }));
      onMessage(data.alreadySaved ? `“${title}” is already on your shelf.` : `Added “${title}” to Want to Read.`);
    } catch {
      onMessage("Could not save this book. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <button type="button" disabled={pending} onClick={save} aria-label={`Add ${title} to Want to Read`}
      title="Want to Read"
      className={`${style} bg-white/95 text-stone-800 border-stone-200 hover:bg-teal-700 hover:text-white disabled:opacity-60`}>
      <Bookmark className="h-4 w-4" />
      {!iconOnly && <span>{pending ? "Saving…" : "Want to Read"}</span>}
    </button>
  );
}
