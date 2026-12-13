"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ShelfSaveAction } from "@/components/library/ShelfSaveAction";
import {
  Search,
  ArrowLeft,
  BookOpen,
  Sparkles,
  X,
  Layers,
} from "lucide-react";
import type { SearchResultBook } from "@/lib/catalog/search";
import type { SimilarBookMatch } from "@/lib/recommend/engine";

const AUDIENCE_FILTERS = [
  { label: "All Ages", value: "all" },
  { label: "Children", value: "children" },
  { label: "Teens", value: "teen" },
  { label: "Adults", value: "adult" },
];

const SUBJECT_FILTERS = [
  "All Subjects",
  "Mystery & Crime",
  "Science Fiction",
  "Philosophy & Ethics",
  "Adventure",
  "Gothic & Horror",
  "Romance & Society",
  "History & Life",
  "Children's & YA",
  "Poetry & Epics",
  "Wit & Satire",
];

const PAGE_SIZE = 24;

type SearchChange = { page: number } | Partial<Record<"q" | "audience" | "subject" | "fullText", string>>;

function updateSearch(change: SearchChange, method: "pushState" | "replaceState" = "pushState") {
  // Start with the live URL so a filter click also includes the latest keystroke.
  const url = new URL(window.location.href);
  const params = url.searchParams;
  if ("page" in change) {
    if (change.page > 1) params.set("page", String(change.page));
    else params.delete("page");
  } else {
    for (const [key, value] of Object.entries(change)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    params.delete("page");
  }
  if (url.href !== window.location.href) window.history[method](null, "", url);
}

function SearchPageContent() {
  const searchParams = useSearchParams();
  const query = searchParams.get("q") || "";
  const audience = searchParams.get("audience") || "all";
  const subject = searchParams.get("subject") || "All Subjects";
  const fullText = searchParams.get("fullText") === "1";
  const rawPage = searchParams.get("page") ?? "1";
  const page = /^[1-9]\d*$/.test(rawPage) && Number.isSafeInteger(Number(rawPage) * PAGE_SIZE)
    ? Number(rawPage) : 1;
  const offset = (page - 1) * PAGE_SIZE;
  const [input, setInput] = useState(query);
  const lastTypedUrl = useRef<string | null>(null);
  const [searchError, setSearchError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [books, setBooks] = useState<SearchResultBook[]>([]);
  const [recommendations, setRecommendations] = useState<SimilarBookMatch[]>([]);
  const [total, setTotal] = useState(0);
  const [tookMs, setTookMs] = useState(0);
  // Never render the previous results under a new URL's page number, even
  // during the render before the new fetch effect runs.
  const requestKey = JSON.stringify([query, audience, subject, fullText, rawPage, retry]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = loadedKey !== requestKey;
  const [savedBooks, setSavedBooks] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Update the address immediately. Group successive keystrokes into one history entry.
  function changeQuery(value: string) {
    setInput(value);
    updateSearch({ q: value }, lastTypedUrl.current === window.location.href ? "replaceState" : "pushState");
    lastTypedUrl.current = window.location.href;
  }

  useEffect(() => {
    // Back/Forward can change the text while the search input is still focused.
    if (lastTypedUrl.current !== window.location.href) {
      lastTypedUrl.current = null;
      setInput(query);
    }
  }, [query]);

  // Fetch search results and recommendations
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const requestedUrl = window.location.href;
    setLoadedKey(null);
    setSearchError(false);

    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
    if (fullText) params.set("fullText", "1");
    if (query) params.set("q", query);
    if (audience && audience !== "all") params.set("audience", audience);
    if (subject && subject !== "All Subjects") params.set("subject", subject);

    async function loadResults() {
      try {
        if (rawPage !== String(page)) {
          if (window.location.href === requestedUrl) updateSearch({ page }, "replaceState");
          return;
        }
        const res = await fetch(`/api/search?${params}`, { signal });
        if (!res.ok) throw new Error("Search request failed");
        const data = await res.json();
        if (signal.aborted) return;
        const lastPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
        if (page > lastPage) {
          if (window.location.href === requestedUrl) updateSearch({ page: lastPage }, "replaceState");
          return;
        }
        setBooks(data.books || []);
        setRecommendations(data.recommendations || []);
        setTotal(data.total || 0);
        setTookMs(data.tookMs || 0);
        setLoadedKey(requestKey);
      } catch (err) {
        if (signal.aborted) return;
        setSearchError(true);
        console.error("Search fetch error:", err);
        setLoadedKey(requestKey);
      }
    }

    const timer = setTimeout(loadResults, lastTypedUrl.current === requestedUrl ? 180 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, audience, subject, fullText, rawPage, page, offset, requestKey]);

  useEffect(() => {
    let active = true;
    fetch('/api/shelves', { cache: 'no-store' }).then(async response => {
      if (!response.ok) return;
      const data = await response.json();
      if (active) {
        const slugs = data.shelves.map((book: { slug: string }) => book.slug);
        setSavedBooks(previous => Array.from(new Set<string>([...slugs, ...previous])));
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      {/* Header */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-[var(--paper)]/90 border-b border-[var(--line)] px-3 sm:px-6 py-3 sm:py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2.5 sm:gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-[var(--muted)] hover:text-[var(--shelf-teal)] transition-colors group flex-none"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            <span className="hidden sm:inline">Back to Library</span>
          </Link>

          {/* Search input in header */}
          <div className="relative flex-1 max-w-xl">
            <Search className="absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400 pointer-events-none" />
            <input
              type="text"
              value={input}
              onChange={(e) => changeQuery(e.target.value)}
              onBlur={() => { lastTypedUrl.current = null; }}
              placeholder="Search by book title or author"
              className="w-full h-10 pl-9 sm:pl-10 pr-9 rounded-xl bg-[var(--surface)] border border-[var(--line)] text-base sm:text-sm text-[var(--ink)] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[var(--shelf-teal)]/40 transition-all shadow-xs"
              autoFocus
            />
            {input && (
              <button
                onClick={() => changeQuery("")}
                className="absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 p-1 cursor-pointer"
                aria-label="Clear query"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="text-xs font-semibold text-[var(--shelf-teal)] uppercase tracking-wider hidden md:block flex-none">
            {loading ? "Searching the catalog..." : searchError ? "" : `${total} books found (${tookMs}ms)`}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[var(--line)] mb-8">
          {/* Audience Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[var(--muted)] uppercase tracking-wider mr-1">
              Audience:
            </span>
            {AUDIENCE_FILTERS.map((f) => (
              <button
                key={f.value}
                aria-pressed={audience === f.value}
                onClick={() => audience !== f.value && updateSearch({ audience: f.value === "all" ? "" : f.value })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  audience === f.value
                    ? "bg-[var(--shelf-teal)] text-white shadow-sm"
                    : "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)] hover:bg-neutral-100 dark:hover:bg-zinc-800"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Subject Dropdown / Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[var(--muted)] uppercase tracking-wider mr-1">
              Genre:
            </span>
            {SUBJECT_FILTERS.map((subj) => (
              <button
                key={subj}
                aria-pressed={subject === subj}
                onClick={() => subject !== subj && updateSearch({ subject: subj === "All Subjects" ? "" : subj })}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  subject === subj
                    ? "bg-[var(--bookmark-amber)] text-white font-semibold shadow-sm"
                    : "bg-[var(--surface)] border border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {subj}
              </button>
            ))}
          </div>
          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={fullText} onChange={event => updateSearch({ fullText: event.target.checked ? "1" : "" })} />
            Full text available
          </label>
        </div>

        {/* Floating Toast */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-neutral-900/95 px-4 py-3 text-sm text-teal-300 shadow-2xl backdrop-blur-md border border-teal-500/30 animate-in fade-in slide-in-from-bottom-3 duration-300">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Results Grid */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="aspect-[2/3] rounded-2xl bg-[var(--surface)] border border-[var(--line)] animate-pulse"
              />
            ))}
          </div>
        ) : searchError ? (
          <div role="alert" className="py-12 text-center">
            <p>Could not load your search results.</p>
            <button className="mt-3 underline" onClick={() => setRetry(value => value + 1)}>Try again</button>
          </div>
        ) : books.length === 0 ? (
          /* Empty Search State with Smart Recommendations */
          <div className="py-12 flex flex-col items-center">
            <div className="text-center max-w-lg mb-10">
              <BookOpen className="w-12 h-12 text-[var(--muted)] mx-auto mb-4 stroke-[1.5]" />
              <h3 className="font-serif text-2xl font-bold mb-2">No exact match for &quot;{query}&quot;</h3>
              <p className="text-sm text-[var(--muted)] leading-relaxed">
                Try another title or change your search filters.
              </p>
              <button
                onClick={() => updateSearch({ q: "", audience: "", subject: "", fullText: "" })}
                className="mt-4 px-4 py-2 rounded-xl bg-[var(--shelf-teal)] text-white text-xs font-semibold hover:brightness-110 shadow-sm cursor-pointer"
              >
                Clear Filters & Show All Books
              </button>
            </div>

            {/* Recommendations Grid for Empty Search */}
            {recommendations.length > 0 && (
              <div className="w-full">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--shelf-teal)] uppercase tracking-wider mb-4">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Curated Recommended Volumes</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
                  {recommendations.map((reco) => (
                    <div
                      key={reco.slug}
                      className="group relative flex flex-col rounded-2xl bg-[var(--surface)] border border-[var(--line)] overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300"
                    >
                      <Link href={`/book/${reco.slug}`} className="relative aspect-[2/3] w-full overflow-hidden bg-neutral-900 block">
                        <img
                          src={reco.coverUrl}
                          alt={reco.title}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          loading="lazy"
                        />
                        <div className="absolute bottom-2 left-2 bg-white/95 text-stone-700 text-[9px] font-medium px-1.5 py-0.5 rounded border border-stone-200 shadow-xs">
                          {reco.genreBadge}
                        </div>
                      </Link>

                      <div className="p-3.5 flex flex-col flex-1 justify-between">
                        <div>
                          <Link
                            href={`/book/${reco.slug}`}
                            className="font-serif font-bold text-sm text-[var(--ink)] hover:text-[var(--shelf-teal)] line-clamp-1 transition-colors"
                          >
                            {reco.title}
                          </Link>
                          <p className="text-xs text-[var(--muted)] line-clamp-1 mt-0.5">
                            {reco.authorName} · {reco.year}
                          </p>
                        </div>
                        <div className="mt-2.5 pt-2 border-t border-[var(--line)]/50">
                          <p className="text-[10px] text-[var(--shelf-teal)] line-clamp-2">
                            {reco.reason}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Active Results State */
          <div>
            {/* Search Results Header */}
            <div className="flex items-center justify-between mb-6 pb-3 border-b border-[var(--line)]">
              <div>
                <h2 className="text-xl md:text-2xl font-serif font-bold text-[var(--ink)]">
                  {query.trim().length === 1
                    ? `Titles With a Word Starting With "${query.trim().toUpperCase()}"`
                    : query.trim()
                    ? `Books Matching "${query.trim()}"`
                    : "Complete Library Catalog"}
                </h2>
                <p className="text-xs text-[var(--muted)] mt-1">
                  Showing {offset + 1}-{offset + books.length} of {total} title{total === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
              {books.map((book) => {
                const isSaved = savedBooks.includes(book.slug);
                return (
                  <div
                    key={book.id}
                    className="group relative flex flex-col rounded-2xl bg-[var(--surface)] border border-[var(--line)] overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300"
                  >
                    {/* Cover */}
                    <Link
                      href={`/book/${book.slug}`}
                      className="relative aspect-[2/3] w-full overflow-hidden bg-neutral-900 block"
                    >
                      <img
                        src={book.coverUrl}
                        alt={book.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                      <div className="absolute top-2 right-2 bg-white/95 text-stone-800 text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider border border-stone-200 shadow-xs">
                        {book.audienceLevel}
                      </div>
                      <div className="absolute bottom-2 left-2 bg-white/95 text-stone-700 text-[9px] font-medium px-1.5 py-0.5 rounded border border-stone-200 shadow-xs">
                        {book.genreBadge}
                      </div>
                    </Link>

                    {/* Book Details */}
                    <div className="p-3.5 flex flex-col flex-1 justify-between">
                      <div>
                        <Link
                          href={`/book/${book.slug}`}
                          className="font-serif font-bold text-sm text-[var(--ink)] hover:text-[var(--shelf-teal)] line-clamp-1 transition-colors"
                        >
                          {book.title}
                        </Link>
                        <p className="text-xs text-[var(--muted)] line-clamp-1 mt-0.5">
                          {book.authorName} · {book.firstPublishYear || "Classic"}
                        </p>
                        {book.hasFullText ? (
                          <Link href={`/book/${book.slug}/read`} className="text-xs font-semibold text-[var(--shelf-teal)] underline">
                            Read on Padhante
                          </Link>
                        ) : <span className="text-xs text-[var(--muted)]">Editorial notes only</span>}
                      </div>

                      <ShelfSaveAction slug={book.slug} title={book.title} saved={isSaved}
                        onMessage={setToastMessage}
                        onSaved={slug => setSavedBooks(previous => previous.includes(slug) ? previous : [...previous, slug])}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {total > PAGE_SIZE && (
              <nav aria-label="Search result pages" className="mt-6 flex items-center justify-center gap-4 text-sm">
                <button disabled={page === 1} onClick={() => updateSearch({ page: page - 1 })}
                  className="rounded border px-3 py-2 disabled:opacity-40">Previous</button>
                <span aria-live="polite">Page {page} of {Math.ceil(total / PAGE_SIZE)}</span>
                <button disabled={page * PAGE_SIZE >= total} onClick={() => updateSearch({ page: page + 1 })}
                  className="rounded border px-3 py-2 disabled:opacity-40">Next</button>
              </nav>
            )}

            {/* Smart Recommendations Below Results */}
            {recommendations.length > 0 && (
              <section className="mt-16 pt-10 border-t border-[var(--line)]">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--shelf-teal)] uppercase tracking-wider mb-1">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>Recommended Related Classics</span>
                    </div>
                    <h2 className="text-xl md:text-2xl font-serif font-bold text-[var(--ink)]">
                      You Might Also Enjoy
                    </h2>
                    <p className="text-xs text-[var(--muted)] mt-0.5">
                      Matched by genre and thematic affinity to your search results
                    </p>
                  </div>
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[var(--muted)] bg-[var(--surface)] px-3 py-1 rounded-full border border-[var(--line)]">
                    <Layers className="w-3.5 h-3.5 text-[var(--shelf-teal)]" />
                    <span>Content RecSys</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
                  {recommendations.slice(0, 6).map((reco) => (
                    <div
                      key={reco.slug}
                      className="group relative flex flex-col rounded-2xl bg-[var(--surface)] border border-[var(--line)] overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300"
                    >
                      <Link href={`/book/${reco.slug}`} className="relative aspect-[2/3] w-full overflow-hidden bg-neutral-900 block">
                        <img
                          src={reco.coverUrl}
                          alt={reco.title}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          loading="lazy"
                        />
                        <div className="absolute bottom-2 left-2 bg-white/95 text-stone-700 text-[9px] font-medium px-1.5 py-0.5 rounded border border-stone-200 shadow-xs">
                          {reco.genreBadge}
                        </div>
                      </Link>

                      <div className="p-3.5 flex flex-col flex-1 justify-between">
                        <div>
                          <Link
                            href={`/book/${reco.slug}`}
                            className="font-serif font-bold text-sm text-[var(--ink)] hover:text-[var(--shelf-teal)] line-clamp-1 transition-colors"
                          >
                            {reco.title}
                          </Link>
                          <p className="text-xs text-[var(--muted)] line-clamp-1 mt-0.5">
                            {reco.authorName} · {reco.year}
                          </p>
                        </div>
                        <div className="mt-2.5 pt-2 border-t border-[var(--line)]/50">
                          <p className="text-[10px] text-[var(--shelf-teal)] line-clamp-2">
                            {reco.reason}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--paper)] flex items-center justify-center">Loading search catalog...</div>}>
      <SearchPageContent />
    </Suspense>
  );
}
