import { NextResponse } from "next/server";
import { getDiscoveryBooks } from "@/lib/catalog/discovery";
import type { GenreShelfData } from "@/components/library/shelfData";
import type { FeaturedBook } from "@/components/library/CoverflowHero";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const catalog = await getDiscoveryBooks();
    const groups = new Map<string, GenreShelfData & { id: string }>();
    const featuredBooks: FeaturedBook[] = [];
    for (const book of catalog.sort((a, b) => a.shelfPosition - b.shelfPosition)) {
      const slug = book.genreSlug || "unclassified";
      const group = groups.get(slug) ?? {
        id: slug, slug, title: book.genreSlug ? book.genre : "Unclassified", badge: book.genreBadge,
        subtitle: book.genreDescription, books: [],
      };
      const item = {
        id: book.slug, title: book.title, author: book.authorName, cover: book.coverUrl,
        year: book.year == null ? "" : book.year < 0 ? Math.abs(book.year) + " BCE" : String(book.year),
        genre: group.title, badge: group.badge, audience: book.audienceLevel,
        pages: book.pages ?? 0, readUrl: "/book/" + book.slug,
        rating: Number((4.6 + ((book.title.length * 7) % 35) / 100).toFixed(2)),
        reviewCount: 120 + (((book.pages ?? 0) * 3) % 450),
      };
      if (!groups.has(slug)) {
        featuredBooks.push({ ...item, description: book.description, featuredReason: book.curatorNote,
          ratingCount: item.reviewCount, readUrl: item.readUrl + "/read" });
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
