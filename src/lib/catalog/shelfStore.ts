import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDatabase, userBooks, works } from "@/lib/db";
import { getDiscoveryBooks, type DiscoveryBook } from "./discovery";

type ShelfRow = typeof userBooks.$inferSelect;

const isWorkId = (key: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key);
const matchesWork = (key: string) => isWorkId(key) ? eq(works.id, key) : eq(works.slug, key);

function formatItem(row: ShelfRow, work: DiscoveryBook) {

  return {
    id: row.id, workId: row.workId, slug: work.slug, title: work.title,
    authorName: work.authorName, coverUrl: work.coverUrl,
    genreBadge: work.genreBadge, genreSlug: work.genreSlug,
    status: row.status, rating: row.rating, privateNote: row.privateNote ?? undefined,
    addedAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
  };
}

export type ShelvedBookItem = ReturnType<typeof formatItem>;

export async function getAllShelvedBooks(userId: string, key?: string) {
  const db = await getDatabase();
  const rows = await db.select({ entry: userBooks })
    .from(userBooks).innerJoin(works, eq(userBooks.workId, works.id))
    .where(and(eq(userBooks.userId, userId), key ? matchesWork(key) : undefined))
    .orderBy(desc(userBooks.updatedAt));
  if (!rows.length) return [];
  const books = await getDiscoveryBooks(inArray(works.id, rows.map(row => row.entry.workId)), db);
  const byId = new Map(books.map(book => [book.id, book]));
  return rows.flatMap(({ entry }) => {
    const book = byId.get(entry.workId);
    return book ? [formatItem(entry, book)] : [];
  });
}

export async function mutateShelfItem(userId: string, key: string, changes: {
  status?: ShelfRow["status"] | "remove"; addOnly?: boolean; rating?: number | null; privateNote?: string | null;
}) {
  const db = await getDatabase();
  return db.transaction(async tx => {
    const [work] = await getDiscoveryBooks(matchesWork(key), tx);
    if (!work) return null;
    const removed = changes.status === "remove";
    let alreadySaved = false;
    let item: ShelvedBookItem | null = null;
    const entry = and(eq(userBooks.userId, userId), eq(userBooks.workId, work.id));
    if (changes.status === "remove") {
      await tx.delete(userBooks).where(entry);
    } else if (changes.addOnly) {
      // Search and recommendation cards can be stale. Never overwrite an existing shelf entry.
      const [inserted] = await tx.insert(userBooks).values({ userId, workId: work.id, status: "want_to_read" })
        .onConflictDoNothing({ target: [userBooks.userId, userBooks.workId] }).returning();
      alreadySaved = !inserted;
      const row = inserted ?? (await tx.select().from(userBooks).where(entry).limit(1))[0];
      if (row) item = formatItem(row, work);
    } else {
      const status = changes.status;
      const { rating, privateNote } = changes;
      const [row] = await tx.insert(userBooks).values({
        userId, workId: work.id, status: status ?? "want_to_read", finishedAt: status === "read" ? sql`now()` : null, rating, privateNote,
      }).onConflictDoUpdate({
        target: [userBooks.userId, userBooks.workId],
        set: {
          status, rating, privateNote, updatedAt: new Date(),
          finishedAt: status === undefined ? undefined : status === "read"
            ? sql`case when ${userBooks.status} = 'read' then ${userBooks.finishedAt} else now() end`
            : null,
        },
      }).returning();
      item = formatItem(row, work);
    }
    const totalShelved = await tx.$count(userBooks, eq(userBooks.userId, userId));
    return { success: true, item, removed, alreadySaved, totalShelved };
  });
}
