"use client";

import { useState, useEffect } from "react";
import { Bookmark, Check, Star, BookOpen, Clock, Trash2 } from "lucide-react";

import { confirmShelfRemoval } from "@/lib/confirmShelfRemoval";

interface Props {
  title: string;
  workId: string;
  workSlug: string;
}

export default function BookDetailClientActions({ workId, workSlug, title }: Props) {
  const [status, setStatus] = useState<string | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setStatus(null);
    setRating(null);
    async function loadShelfStatus() {
      const query = new URLSearchParams(workSlug ? { slug: workSlug } : { workId });
      try {
        const res = await fetch(`/api/shelves?${query}`, { signal: controller.signal, cache: "no-store" });
        if (res.status === 401) {
          setSavedMessage("Sign in to manage your shelf.");
          return;
        }
        if (!res.ok) throw new Error("Shelf unavailable");
        const { entry } = await res.json();
        if (controller.signal.aborted) return;
        setStatus(entry?.status ?? null);
        setRating(entry?.rating ?? null);
        setSavedMessage(null);
        setLoading(false);
      } catch {
        if (!controller.signal.aborted) setSavedMessage("Could not load your shelf. Reload to try again.");
      }
    }
    void loadShelfStatus();
    return () => controller.abort();
  }, [workId, workSlug]);

  const saveChange = async (changes: { status?: string; rating?: number | null }) => {
    if (loading || (changes.status && changes.status === status && changes.rating === undefined)) return;
    if (changes.status === "remove" && !confirmShelfRemoval(title)) return;
    setLoading(true);
    try {
      const res = await fetch("/api/shelves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workId, workSlug, ...changes }),
      });
      if (!res.ok) throw new Error("Shelf update failed");
      const { item, removed, totalShelved } = await res.json();
      setStatus(item?.status ?? null);
      setRating(item?.rating ?? null);
      if (removed) setSavedMessage("Removed from My Shelf");
      else if (changes.rating !== undefined) setSavedMessage(item.rating ? `Rated ${item.rating} stars` : "Rating cleared");
      else setSavedMessage(`Saved to ${formatShelfName(item.status)}`);
      window.dispatchEvent(new CustomEvent("shelf-updated", { detail: { count: totalShelved } }));
      setTimeout(() => setSavedMessage(null), 3000);
    } catch {
      setSavedMessage("Could not save your shelf change. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleRating = (star: number) => saveChange({
    ...(status ? {} : { status: "read" }),
    rating: rating === star ? null : star,
  });

  const formatShelfName = (s: string) => {
    switch (s) {
      case "want_to_read":
        return "Want to Read";
      case "reading":
        return "Currently Reading";
      case "read":
        return "Read";
      case "did_not_finish":
        return "Did Not Finish";
      default:
        return s;
    }
  };

  return (
    <div id="my-shelf" className="scroll-mt-24 flex flex-col gap-4 p-5 rounded-2xl bg-[var(--surface)] border border-[var(--line)] shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          My Private Shelf
        </h3>
        {savedMessage && (
          <span role="status" className="text-xs font-semibold text-[var(--shelf-teal)] animate-fade-in">
            {savedMessage}
          </span>
        )}
      </div>

      {/* Shelf Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => saveChange({ status: "want_to_read" })}
          aria-pressed={status === "want_to_read"}
          disabled={loading || status === "want_to_read"}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-all ${
            status === "want_to_read"
              ? "bg-[var(--shelf-teal)] text-white shadow-md shadow-[var(--shelf-teal)]/20"
              : "bg-white/80 dark:bg-zinc-800/80 hover:bg-white text-[var(--ink)] border border-[var(--line)]"
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>Want to Read</span>
        </button>

        <button
          onClick={() => saveChange({ status: "reading" })}
          aria-pressed={status === "reading"}
          disabled={loading || status === "reading"}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-all ${
            status === "reading"
              ? "bg-[var(--bookmark-amber)] text-white shadow-md shadow-[var(--bookmark-amber)]/20"
              : "bg-white/80 dark:bg-zinc-800/80 hover:bg-white text-[var(--ink)] border border-[var(--line)]"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Reading</span>
        </button>

        <button
          onClick={() => saveChange({ status: "read" })}
          aria-pressed={status === "read"}
          disabled={loading || status === "read"}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-all ${
            status === "read"
              ? "bg-[var(--moss)] text-white shadow-md shadow-[var(--moss)]/20"
              : "bg-white/80 dark:bg-zinc-800/80 hover:bg-white text-[var(--ink)] border border-[var(--line)]"
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          <span>Read</span>
        </button>

        <button
          onClick={() => saveChange({ status: "did_not_finish" })}
          aria-pressed={status === "did_not_finish"}
          disabled={loading || status === "did_not_finish"}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-all ${
            status === "did_not_finish"
              ? "bg-[var(--brick)] text-white shadow-md shadow-[var(--brick)]/20"
              : "bg-white/80 dark:bg-zinc-800/80 hover:bg-white text-[var(--ink)] border border-[var(--line)]"
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>DNF</span>
        </button>
      </div>

      {/* Remove from Shelf option if book is currently on any shelf */}
      {status && (
        <button
          type="button"
          onClick={() => saveChange({ status: "remove" })}
          disabled={loading}
          className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-medium text-red-500 hover:text-red-400 bg-red-500/10 hover:bg-red-500/15 border border-red-500/20 transition-all cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Remove from My Shelf</span>
        </button>
      )}

      {/* Private Rating */}
      <div className="pt-3 border-t border-[var(--line)]">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-[var(--muted)]">Private Rating</span>
          <span className="text-xs font-semibold text-[var(--ink)]">
            {rating ? `${rating} / 5` : "Not rated"}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              onClick={() => handleRating(star)}
              disabled={loading}
              className="p-1 text-[var(--muted)] hover:text-[var(--bookmark-amber)] transition-colors"
              title={`${star} stars`}
            >
              <Star
                className={`w-5 h-5 transition-transform hover:scale-110 ${
                  rating && rating >= star
                    ? "fill-[var(--bookmark-amber)] text-[var(--bookmark-amber)]"
                    : ""
                }`}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
