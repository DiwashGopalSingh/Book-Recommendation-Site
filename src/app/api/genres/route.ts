import { avg, count, isNotNull } from "drizzle-orm";
import { getDatabase, userBooks } from "@/lib/db";
import { NextResponse } from "next/server";
import { getDiscoveryBooks } from "@/lib/catalog/discovery";
import type { GenreShelfData } from "@/components/library/shelfData";
import type { FeaturedBook } from "@/components/library/CoverflowHero";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDatabase();
    const [catalog, totals] = await Promise.all([
      getDiscoveryBooks(undefined, db),
      db.select({ workId: userBooks.workId, average: avg(userBooks.rating), count: count() })
        .from(userBooks).where(isNotNull(userBooks.rating)).groupBy(userBooks.workId),
    ]);
    const ratingsByWork = new Map(totals.map(row => [row.workId, row]));
    const groups = new Map<string, GenreShelfData & { id: string }>();
    const featuredBooks: FeaturedBook[] = [];
    for (const book of catalog.sort((a, b) => a.shelfPosition - b.shelfPosition)) {
      const slug = book.genreSlug || "unclassified";
      const group = groups.get(slug) ?? {
        id: slug, slug, title: book.genreSlug ? book.genre : "Unclassified", badge: book.genreBadge,
        subtitle: book.genreDescription, books: [],
      };
      const ratings = ratingsByWork.get(book.id);
      const item = {
        id: book.slug, title: book.title, author: book.authorName, cover: book.coverUrl,
        year: book.year == null ? "" : book.year < 0 ? Math.abs(book.year) + " BCE" : String(book.year),
        genre: group.title, badge: group.badge, audience: book.audienceLevel,
        pages: book.pages ?? 0, readUrl: "/book/" + book.slug,
        rating: ratings ? Number(Number(ratings.average).toFixed(1)) : null,
        ratingCount: ratings?.count ?? 0,
        reviewCount: ratings?.count ?? 0, // Existing API clients use this name for the count.
      };
      if (!groups.has(slug)) {
        featuredBooks.push({ ...item, description: book.description, featuredReason: book.curatorNote,
          readUrl: item.readUrl + "/read" });
      }
      group.books.push(item);
      groups.set(slug, group);
    }
    return NextResponse.json({ totalBooks: catalog.length, genresCount: groups.size,
      shelves: [...groups.values()], featuredBooks });
  } catch (error) {
    console.error("GET /api/genres error:", error);
    return NextResponse.json({ error: "Failed to load genre shelves" }, { status: 500 });
  }
}
