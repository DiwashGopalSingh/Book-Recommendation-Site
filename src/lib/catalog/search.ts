import { getDiscoveryBooks, type DiscoveryBook } from "./discovery";
import { resolveSubject } from "./books-500";
import { getSimilarBooks, SimilarBookMatch } from "@/lib/recommend/engine";

import { and, eq, ne } from "drizzle-orm";
import { externalIds, getDatabase } from "@/lib/db";

export interface SearchResultBook {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  authorName: string;
  authorSlug: string;
  firstPublishYear: number | null;
  audienceLevel: string;
  coverUrl: string;
  pageCount: number | null;
  description: string | null;
  subjects: string[];
  genre: string;
  genreBadge: string;
  genreSlug: string;
  hasFullText: boolean;
  relevanceScore?: number;
}

export interface SearchFilters {
  fullText?: boolean;
  query?: string;
  audienceLevel?: string;
  subject?: string;
  sortBy?: "relevance" | "year_desc" | "year_asc" | "title";
  limit?: number;
  offset?: number;
}

function stripArticles(title: string): string {
  return title.toLowerCase().replace(/^(the|a|an)\s+/, "").trim();
}

function cleanString(str: string): string {
  return str.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").trim();
}

export async function searchCatalog(filters: SearchFilters): Promise<{
  books: SearchResultBook[];
  total: number;
  recommendations: SimilarBookMatch[];
}> {
  const {
    query = "",
    audienceLevel,
    subject,
    sortBy = "relevance",
    limit = 24,
    offset = 0,
  } = filters;

  const rawQuery = query.trim().toLowerCase();
  const cleanQ = cleanString(rawQuery);
  if (rawQuery && !cleanQ) return { books: [], total: 0, recommendations: [] };
  const isSingleLetter = rawQuery.length === 1 && /[a-z0-9]/.test(rawQuery);
  const { genre, topic } = resolveSubject(subject);

  const db = await getDatabase();
  const [books, identifiers] = await Promise.all([
    getDiscoveryBooks(undefined, db),
    db.select({ workId: externalIds.entityId }).from(externalIds).where(and(
      eq(externalIds.entityType, "work"), eq(externalIds.source, "gutenberg"), ne(externalIds.externalId, "")
    )),
  ]);
  const readableIds = new Set(identifiers.map(row => row.workId));
  const catalog = filters.fullText ? books.filter(book => readableIds.has(book.id)) : books;
  const candidates: { book: DiscoveryBook; score: number }[] = [];

  for (const b of catalog) {
    // 1. Audience Filter
    if (audienceLevel && audienceLevel !== "all") {
      if (b.audienceLevel !== audienceLevel && b.audienceLevel !== "all") {
        continue;
      }
    }

    // Genre filters match the homepage shelf exactly. Other subject queries
    // still support partial text matches, including on imported books.
    if (genre && b.genreSlug !== genre.slug) continue;
    if (topic && !b.genre.toLowerCase().includes(topic) &&
        !b.genreBadge.toLowerCase().includes(topic) &&
        !b.subjects.some(s => s.toLowerCase().includes(topic))) continue;

    // 3. Search Matching
    if (!rawQuery) {
      // Empty query: default library order
      candidates.push({ book: b, score: 10 });
      continue;
    }

    const titleLower = b.title.toLowerCase();
    const titleClean = cleanString(b.title);
    const strippedTitle = stripArticles(titleLower);
    const titleWords = titleClean.split(/\s+/);
    const authorLower = b.authorName.toLowerCase();
    const authorClean = cleanString(b.authorName);

    if (isSingleLetter) {
      // A) SINGLE LETTER SEARCH:
      // Match the beginning of any title word, ranking full-title prefixes first.
      const rawStarts = titleLower.startsWith(rawQuery);
      const strippedStarts = strippedTitle.startsWith(rawQuery);
      const wordStarts = titleWords.some((w) => w.startsWith(rawQuery));

      if (rawStarts || strippedStarts || wordStarts) {
        let letterScore = 0;
        if (rawStarts) letterScore = 100;
        else if (strippedStarts) letterScore = 80;
        else letterScore = 40;

        candidates.push({ book: b, score: letterScore });
      }
    } else {
      // B) NAME / TITLE SEARCH:
      // ONLY show books whose title or author directly matches what the user wrote!
      let titleScore = 0;

      // 1. Exact title match
      if (titleLower === rawQuery || titleClean === cleanQ) {
        titleScore = 1000;
      }
      // 2. Title starts with query
      else if (titleLower.startsWith(rawQuery) || strippedTitle.startsWith(rawQuery)) {
        titleScore = 500;
      }
      // 3. Word in title starts with query
      else if (titleWords.some((w) => w.startsWith(cleanQ))) {
        titleScore = 300;
      }
      // 4. Title contains query as substring
      else if (titleClean.includes(cleanQ) || titleLower.includes(rawQuery)) {
        titleScore = 200;
      }
      // 5. Author name contains query (e.g. user typed author's name)
      else if (authorLower.includes(rawQuery) || authorClean.includes(cleanQ)) {
        titleScore = 150;
      }
      // 6. Multi-word title matching (e.g. user typed "hound baskerville")
      else {
        const queryTokens = cleanQ.split(/\s+/).filter((t) => t.length > 1);
        if (queryTokens.length > 1) {
          const allTokensInTitle = queryTokens.every(
            (t) => titleClean.includes(t) || authorClean.includes(t)
          );
          if (allTokensInTitle) {
            titleScore = 180;
          }
        }
      }

      // ONLY include books that matched the title/author!
      if (titleScore > 0) {
        candidates.push({ book: b, score: titleScore });
      }
    }
  }

  // Sorting
  if (sortBy === "year_desc") {
    candidates.sort((a, b) => (b.book.year || 0) - (a.book.year || 0));
  } else if (sortBy === "year_asc") {
    candidates.sort((a, b) => (a.book.year || 0) - (b.book.year || 0));
  } else if (sortBy === "title") {
    candidates.sort((a, b) => stripArticles(a.book.title).localeCompare(stripArticles(b.book.title)));
  } else {
    // Relevance sort (higher score first, then alphabetically by title)
    candidates.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return stripArticles(a.book.title).localeCompare(stripArticles(b.book.title));
    });
  }

  const total = candidates.length;
  const paginated = candidates.slice(offset, offset + limit);

  const formattedBooks: SearchResultBook[] = paginated.map(({ book, score }) => ({
    id: book.slug,
    slug: book.slug,
    title: book.title,
    subtitle: book.subtitle || null,
    authorName: book.authorName,
    authorSlug: book.authorSlug,
    firstPublishYear: book.year,
    audienceLevel: book.audienceLevel,
    coverUrl: book.coverUrl,
    pageCount: book.pages,
    description: book.description,
    subjects: book.subjects,
    genre: book.genre,
    genreBadge: book.genreBadge,
    genreSlug: book.genreSlug,
    hasFullText: readableIds.has(book.id),
    relevanceScore: score,
  }));

  // Generate recommendations:
  // When a book name is searched, recommend companion books based on the #1 match
  // Exclude books already shown in the search results
  let recommendations: SimilarBookMatch[] = [];

  if (formattedBooks.length > 0) {
    const topSlug = formattedBooks[0].slug;
    const directResultsSlugs = new Set(formattedBooks.map((fb) => fb.slug));
    recommendations = getSimilarBooks(topSlug, 6, catalog).filter(
      (r) => !directResultsSlugs.has(r.slug)
    );
  } else if (rawQuery) {
    // With no results, use a fixed starting book for similarity suggestions.
    recommendations = getSimilarBooks("the-hound-of-the-baskervilles", 6, catalog);
  }

  return {
    books: formattedBooks,
    total,
    recommendations,
  };
}
