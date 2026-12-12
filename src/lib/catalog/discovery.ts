import { validPageCount } from "./pageCount";
import { CATALOG_GENRES, type CatalogBook } from "./books-500";
import { getDatabase } from "../db";
import type { SQL } from "drizzle-orm";

export type DiscoveryBook = Pick<CatalogBook, "slug" | "title" | "subtitle" | "authorName" | "authorSlug" |
  "coverUrl" | "subjects" | "description" | "curatorNote" | "genre" | "genreBadge" | "genreSlug"> & {
  id: string;
  authorBio: string;
  year: number | null;
  pages: number | null;
  audienceLevel: CatalogBook["audienceLevel"] | "unknown";
  shelfPosition: number;
  genreDescription: string;
};

export async function getDiscoveryBooks(filter?: SQL, connection?: Awaited<ReturnType<typeof getDatabase>>): Promise<DiscoveryBook[]> {
  const db = connection ?? await getDatabase();
  const rows = await db.query.works.findMany({
    where: (work, { and, eq }) => and(eq(work.status, "published"), filter),
    orderBy: (work, { asc }) => asc(work.slug),
    with: {
      workAuthors: {
        where: (link, { eq }) => eq(link.role, "author"),
        orderBy: (link, { asc }) => [asc(link.position), asc(link.authorId)],
        limit: 1, with: { author: true },
      },
      editions: { orderBy: (edition, { asc }) => [asc(edition.createdAt), asc(edition.id)], limit: 1 },
      curatedListItems: { orderBy: (item, { asc }) => asc(item.position), with: { list: true } },
      workSubjects: { with: { subject: true } },
    },
  });

  return rows.map(work => {
    const author = work.workAuthors[0]?.author;
    const edition = work.editions[0];
    const subjects = work.workSubjects.map(link => link.subject.name).sort();
    const labels = new Set(subjects.map(name => name.toLowerCase()));
    const membership = work.curatedListItems.find(item => item.list.status === "published");
    const genre = CATALOG_GENRES.find(g => g.slug === membership?.list.slug) ?? CATALOG_GENRES.find(g => [g.slug, g.name, g.badge].some(label => labels.has(label.toLowerCase())));
    return {
      id: work.id, slug: work.slug, title: work.title, subtitle: work.subtitle ?? undefined,
      authorBio: author?.bio ?? "", authorName: author?.name ?? "Unknown Author", authorSlug: author?.slug ?? "",
      year: work.firstPublishYear, pages: validPageCount(edition?.pageCount), audienceLevel: work.audienceLevel,
      coverUrl: edition?.coverUrl ?? "/books/moby-dick.jpg", subjects,
      description: work.description ?? "", curatorNote: membership?.note ?? "",
      genre: membership?.list.title ?? genre?.name ?? subjects[0] ?? "", genreBadge: genre?.badge ?? subjects[0] ?? "Unclassified",
      shelfPosition: membership?.position ?? Number.MAX_SAFE_INTEGER, genreDescription: membership?.list.description ?? genre?.subtitle ?? "",
      genreSlug: membership?.list.slug ?? genre?.slug ?? "",
    };
  });
}

