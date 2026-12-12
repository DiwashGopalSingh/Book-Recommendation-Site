import { validPageCount } from "./pageCount";
import { getDatabase, externalIds, works, editions, authors, workAuthors, subjects, workSubjects, curatedLists, curatedListItems } from "../db";
import { eq, asc, and, ne } from "drizzle-orm";

export interface BookDetail {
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
  curatorNote?: string;
  subjects: string[];
}

/**
 * Get curated list with works and editions
 */
export async function getCuratedListWithBooks(slug: string) {
  try {
    const db = await getDatabase();
    const list = await db
      .select()
      .from(curatedLists)
      .where(eq(curatedLists.slug, slug))
      .limit(1);

    if (list.length === 0) return null;

    const items = await db
      .select({
        position: curatedListItems.position,
        curatorNote: curatedListItems.note,
        workId: works.id,
        workSlug: works.slug,
        title: works.title,
        subtitle: works.subtitle,
        year: works.firstPublishYear,
        description: works.description,
        audienceLevel: works.audienceLevel,
        qualityScore: works.qualityScore,
      })
      .from(curatedListItems)
      .innerJoin(works, eq(curatedListItems.workId, works.id))
      .where(eq(curatedListItems.listId, list[0].id))
      .orderBy(asc(curatedListItems.position));

    const booksWithDetails: BookDetail[] = [];

    for (const item of items) {
      // Fetch Author
      const authorRes = await db
        .select({
          name: authors.name,
          slug: authors.slug,
        })
        .from(workAuthors)
        .innerJoin(authors, eq(workAuthors.authorId, authors.id))
        .where(eq(workAuthors.workId, item.workId))
        .limit(1);

      // Fetch Edition (cover & pages)
      const editionRes = await db
        .select({
          coverUrl: editions.coverUrl,
          pageCount: editions.pageCount,
        })
        .from(editions)
        .where(eq(editions.workId, item.workId))
        .orderBy(asc(editions.createdAt), asc(editions.id))
        .limit(1);

      // Fetch Subjects
      const subjectRes = await db
        .select({ name: subjects.name })
        .from(workSubjects)
        .innerJoin(subjects, eq(workSubjects.subjectId, subjects.id))
        .where(eq(workSubjects.workId, item.workId));

      booksWithDetails.push({
        id: item.workId,
        slug: item.workSlug,
        title: item.title,
        subtitle: item.subtitle,
        authorName: authorRes[0]?.name || "Unknown Author",
        authorSlug: authorRes[0]?.slug || "unknown",
        firstPublishYear: item.year,
        audienceLevel: item.audienceLevel,
        coverUrl: editionRes[0]?.coverUrl || "/books/moby-dick.jpg",
        pageCount: validPageCount(editionRes[0]?.pageCount),
        description: item.description,
        curatorNote: item.curatorNote || undefined,
        subjects: subjectRes.map((s) => s.name),
      });
    }

    return {
      list: list[0],
      books: booksWithDetails,
    };
  } catch (error) {
    console.error("Error fetching curated list:", error);
    return null;
  }
}

export async function getGutenbergId(workId: string, db: Awaited<ReturnType<typeof getDatabase>>) {
  const [row] = await db.select({ id: externalIds.externalId }).from(externalIds)
    .where(and(eq(externalIds.entityType, "work"), eq(externalIds.entityId, workId),
      eq(externalIds.source, "gutenberg"), ne(externalIds.externalId, ""))).limit(1);
  return row?.id;
}

/**
 * Get individual book detail by slug
 */
export async function getBookBySlug(slug: string) {
  const db = await getDatabase();
  const [work] = await db.select().from(works).where(and(eq(works.slug, slug), eq(works.status, "published")));
  if (!work) return null;

  const authorRes = await db
    .select({
      name: authors.name,
      slug: authors.slug,
      bio: authors.bio,
    })
    .from(workAuthors)
    .innerJoin(authors, eq(workAuthors.authorId, authors.id))
    .where(and(eq(workAuthors.workId, work.id), eq(workAuthors.role, "author")))
    .orderBy(asc(workAuthors.position), asc(workAuthors.authorId))
    .limit(1);

  const editionList = await db
    .select()
    .from(editions)
    .where(eq(editions.workId, work.id)).orderBy(asc(editions.createdAt), asc(editions.id));

  const subjectRes = await db
    .select({ name: subjects.name })
    .from(workSubjects)
    .innerJoin(subjects, eq(workSubjects.subjectId, subjects.id))
    .where(eq(workSubjects.workId, work.id));

  return {
    work,
    hasFullText: Boolean(await getGutenbergId(work.id, db)),
    author: authorRes[0] || null,
    editions: editionList,
    subjects: subjectRes.map((s) => s.name),
  };
}
