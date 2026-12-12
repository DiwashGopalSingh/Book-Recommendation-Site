import { sql } from "drizzle-orm";
import { getDatabase, works, editions, authors, workAuthors, subjects, workSubjects, curatedLists, curatedListItems, externalIds } from "./index";
import { runMigrations } from "./migrate";
import expansion from "../catalog/gutenberg-100.json";
import additions from "../catalog/gutenberg-additions.json";
import originalBooks from "../catalog/books-500.json";
import { CATALOG_GENRES } from "../catalog/books-500";

const subjectKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export async function runSeed() {
  await seedBatch("books-500-v1", originalBooks);
  await seedBatch("gutenberg-additions-v1", additions);
  await seedBatch("gutenberg-100-v1", expansion);
}

type SeedBook = Omit<(typeof originalBooks)[number], "pages" | "openLibraryWorkId" | "authorBio" | "year" | "curatorNote"> & {
  openLibraryWorkId?: string; pages?: number; pageCountSource?: string; authorBio?: string; year?: number; curatorNote?: string;
};

async function seedBatch(name: string, books: SeedBook[]) {
  const db = await getDatabase();
  await db.transaction(async tx => {
    // Serialize first-time initialization and record completion in the same transaction as the books.
    await tx.execute(sql`lock table works in share row exclusive mode`);
    await tx.execute(sql`create table if not exists drizzle.catalog_seeds (name text primary key)`);
    const marker = await tx.execute(sql`insert into drizzle.catalog_seeds values (${name})
      on conflict do nothing returning name`);
    // Drivers return either a row list (Postgres.js) or a result with rows (PGlite).
    const rows = Array.isArray(marker) ? marker : (marker as { rows: unknown[] }).rows;
    if (!rows.length) return;

    await tx.insert(curatedLists).values(CATALOG_GENRES.map(g => ({
      slug: g.slug, title: g.name, description: g.subtitle,
    }))).onConflictDoNothing();
    const authorValues = new Map(books.map(b => [b.authorSlug, {
      slug: b.authorSlug, name: b.authorName, bio: b.authorBio, bioSource: b.authorBio ? "Community Literary Encyclopedia" : undefined,
    }]));
    await tx.insert(authors).values([...authorValues.values()]).onConflictDoNothing();
    const subjectValues = new Map<string, typeof subjects.$inferInsert>();
    for (const book of books) {
      for (const name of [...book.subjects, book.genre]) {
        const normalizedKey = subjectKey(name);
        if (normalizedKey) subjectValues.set(normalizedKey, { name, normalizedKey });
      }
    }
    await tx.insert(subjects).values([...subjectValues.values()]).onConflictDoNothing();
    await tx.insert(works).values(books.map(b => ({
      slug: b.slug, title: b.title, subtitle: b.subtitle, originalLanguage: b.language,
      firstPublishYear: b.year, description: b.description, audienceLevel: b.audienceLevel as typeof works.$inferSelect.audienceLevel,
    }))).onConflictDoNothing();

    const workIds = new Map((await tx.select({id: works.id, slug: works.slug}).from(works)).map(w => [w.slug,w.id]));
    const authorIds = new Map((await tx.select({id: authors.id, slug: authors.slug}).from(authors)).map(a => [a.slug,a.id]));
    const subjectIds = new Map((await tx.select({id: subjects.id, key: subjects.normalizedKey}).from(subjects)).map(s => [s.key,s.id]));
    const listIds = new Map((await tx.select({id: curatedLists.id, slug: curatedLists.slug}).from(curatedLists)).map(l => [l.slug,l.id]));
    const hasEdition = new Set((await tx.select({id: editions.workId}).from(editions)).map(e => e.id));
    const hasMembership = new Set((await tx.select({work: curatedListItems.workId, list: curatedListItems.listId}).from(curatedListItems)).map(i => i.work + "/" + i.list));
    const editionRows: (typeof editions.$inferInsert)[] = [];
    const listRows: (typeof curatedListItems.$inferInsert)[] = [];
    const authorLinks: (typeof workAuthors.$inferInsert)[] = [];
    const subjectLinks: (typeof workSubjects.$inferInsert)[] = [];
    const identifiers: (typeof externalIds.$inferInsert)[] = [];
    const positions = new Map<string, number>();
    for (const item of await tx.select({ list: curatedListItems.listId, position: curatedListItems.position }).from(curatedListItems)) {
      positions.set(item.list, Math.max(positions.get(item.list) ?? 0, item.position + 1));
    }
    for (const b of books) {
      const workId = workIds.get(b.slug)!;
      const listId = listIds.get(b.genreSlug)!;
      const position = positions.get(listId) ?? 0;
      positions.set(listId, position + 1);
      if (!hasMembership.has(workId + "/" + listId)) listRows.push({workId, listId, position, note: b.curatorNote});
      if (!hasEdition.has(workId)) editionRows.push({workId, pageCount: b.pages, pageCountSource: b.pageCountSource,
        coverUrl: b.coverUrl, language: b.language,
        coverSource: b.coverUrl.startsWith("https://www.gutenberg.org/") ? "gutenberg" : "openlibrary_archive",
        coverAttribution: b.coverUrl.startsWith("https://www.gutenberg.org/") ? "Project Gutenberg" : "Public Domain / Open Library"});
      authorLinks.push({workId, authorId: authorIds.get(b.authorSlug)!});
      for (const name of new Set([...b.subjects, b.genre])) {
        const subjectId = subjectIds.get(subjectKey(name));
        if (subjectId) subjectLinks.push({workId, subjectId});
      }
      for (const [source, externalId] of [["gutenberg", b.gutenbergId], ["openlibrary", b.openLibraryWorkId]]) {
        if (externalId && source) identifiers.push({entityType: "work", entityId: workId, source, externalId});
      }
    }
    if (editionRows.length) await tx.insert(editions).values(editionRows);
    if (listRows.length) await tx.insert(curatedListItems).values(listRows);
    await tx.insert(workAuthors).values(authorLinks).onConflictDoNothing();
    await tx.insert(workSubjects).values(subjectLinks).onConflictDoNothing();
    if (identifiers.length) await tx.insert(externalIds).values(identifiers).onConflictDoNothing();
  });
}

if (require.main === module) {
  // Match the environment files Next.js will use to serve this catalog.
  require("@next/env").loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production" && !process.env.VERCEL);
  runMigrations().then(runSeed).then(() => {
    console.log("Catalog database ready.");
    process.exit(0);
  }).catch(error => { console.error(error); process.exit(1); });
}
