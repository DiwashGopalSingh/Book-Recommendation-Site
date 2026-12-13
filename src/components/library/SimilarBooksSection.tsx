'use client';

import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { SimilarBookMatch } from "@/lib/recommend/engine";

interface SimilarBooksSectionProps {
  currentBookTitle: string;
  similarBooks: SimilarBookMatch[];
}

export function SimilarBooksHeading({ title }: { title: string }) {
  return (
    <div className="mb-6">
      <h2 className="flex items-center gap-2 text-2xl md:text-3xl font-serif font-bold text-[var(--ink)]">
        <Sparkles aria-hidden="true" className="h-5 w-5 text-[var(--shelf-teal)]" />
        Similar Books
      </h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Padhante automatically finds books like <em className="font-semibold text-[var(--ink)]">{title}</em>{" "}
        by comparing details such as genre, subject and author.
      </p>
    </div>
  );
}

export default function SimilarBooksSection({
  currentBookTitle,
  similarBooks,
}: SimilarBooksSectionProps) {
  if (!similarBooks || similarBooks.length === 0) return null;

  return (
    <section className="mt-16 pt-12 border-t border-[var(--line)]">
      <SimilarBooksHeading title={currentBookTitle} />

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {similarBooks.map((book) => (
          <Link
            key={book.slug}
            href={`/book/${book.slug}`}
            className="group flex flex-col bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--shelf-teal)]/50 rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300 transform hover:-translate-y-1"
          >
            {/* Cover Container */}
            <div className="relative aspect-[2/3] w-full overflow-hidden bg-neutral-900/10">
              <img
                src={book.coverUrl}
                alt={book.title}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                loading="lazy"
              />

              {/* Genre pill */}
              <div className="absolute bottom-2 left-2 bg-white/95 text-stone-700 text-[9px] font-medium px-1.5 py-0.5 rounded border border-stone-200 backdrop-blur-xs">
                {book.genreBadge}
              </div>
            </div>

            {/* Book Info */}
            <div className="p-3 flex flex-col flex-1 justify-between">
              <div>
                <h3 className="font-serif font-bold text-sm text-[var(--ink)] line-clamp-1 group-hover:text-[var(--shelf-teal)] transition-colors">
                  {book.title}
                </h3>
                <p className="text-xs text-[var(--muted)] line-clamp-1 mt-0.5">
                  {book.authorName}
                </p>
              </div>

              {/* Transparent Reason Tag */}
              <div className="mt-2.5 pt-2 border-t border-[var(--line)]/60">
                <p className="text-[10px] font-medium text-[var(--shelf-teal)] line-clamp-2 leading-tight">
                  {book.reason}
                </p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
