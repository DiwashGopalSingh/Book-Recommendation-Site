import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { readFileSync } from "node:fs";
import originals from "../src/lib/catalog/books-500.json";
import additions from "../src/lib/catalog/gutenberg-additions.json";
import expansion from "../src/lib/catalog/gutenberg-100.json";
import similarities from "../src/lib/catalog/book-similarities.json";
import { GENRE_FILTERS } from "../src/lib/catalog/books-500";
import { getDiscoveryBooks } from "../src/lib/catalog/discovery";
import { getSimilarBooks } from "../src/lib/recommend/engine";
import { runSeed } from "../src/lib/db/seed";
import { mutateShelfItem, getAllShelvedBooks } from "../src/lib/catalog/shelfStore";
import { formatPageCount } from "../src/lib/catalog/pageCount";
import { getBookBySlug } from "../src/lib/catalog/queries";
import * as genres from "../src/app/api/genres/route";
import * as authApi from "../src/app/api/auth/route";
import { checkPasswordRecovery } from "./test-password-recovery";
import * as prefsApi from "../src/app/api/preferences/route";
import * as goalsApi from "../src/app/api/reading-goal/route";
import * as marksApi from "../src/app/api/reader-marks/route";
import * as progressApi from "../src/app/api/reading-progress/route";
import * as shelvesApi from "../src/app/api/shelves/route";
import * as read from "../src/app/api/books/[slug]/read/route";
import { NextRequest } from "next/server";
import * as schema from "../src/lib/db/schema";
import { issueSession } from "../src/lib/session";
import * as search from "../src/app/api/search/route";
import * as feedback from "../src/app/api/recommendations/feedback/route";
import * as recommendations from "../src/app/api/recommendations/route";

async function checkSimilarities() {
  const seedSlugs = [...originals, ...additions, ...expansion].map(book => book.slug);
  const slugs = new Set(seedSlugs);
  assert.equal(slugs.size, seedSlugs.length, "Duplicate seed slug");
  assert.deepEqual(new Set(Object.keys(similarities)), slugs,
    "Similarity graph is out of date. Run npm run reco:build and commit the result.");

  const catalog = await getDiscoveryBooks();
  for (const [slug, matches] of Object.entries(similarities)) {
    assert.equal(matches.length, Math.min(10, slugs.size - 1), slug);
    const seen = new Set([slug]);
    let lastScore = 1;
    for (const { slug: other, score } of matches) {
      assert.ok(slugs.has(other) && !seen.has(other), `Invalid match: ${slug} -> ${other}`);
      assert.ok(Number.isFinite(score) && score > 0 && score <= lastScore, slug);
      lastScore = score;
      seen.add(other);
    }
    const results = getSimilarBooks(slug, matches.length, catalog);
    assert.deepEqual(results.map(({ slug, score }) => ({ slug, score })), matches, slug);
  }

  // A hidden or removed neighbor must be skipped without discarding the rest.
  const [first, second] = similarities["the-book-of-dragons"];
  const filtered = catalog.filter(book => book.slug !== first.slug);
  const results = getSimilarBooks("the-book-of-dragons", 10, filtered);
  assert.equal(results[0].slug, second.slug);
  assert.equal(results.length, 10);
  assert.ok(results.every(book => book.slug !== first.slug));
  console.log(`Verified similarity rankings for all ${slugs.size} seed books.`);
}

async function checkGutenbergRepair(client: PGlite) {
  const migration = readFileSync("drizzle/0008_repair_gutenberg_editions.sql", "utf8");
  const links = async () => (await client.query<{ slug: string; id: string }>(`
    SELECT w.slug, e.external_id AS id FROM external_ids e JOIN works w ON w.id = e.entity_id
    WHERE e.source = 'gutenberg' AND e.entity_type = 'work' ORDER BY w.slug
  `)).rows;
  const seeded = await links();
  const catalog = [...originals, ...additions, ...expansion];
  const expected = new Map(catalog.filter(book => book.gutenbergId).map(book => [book.slug, book.gutenbergId]));
  assert.equal(seeded.length, expected.size);
  for (const { slug, id } of seeded) assert.equal(id, expected.get(slug), slug);
  assert.equal(expected.get("the-story-of-doctor-dolittle"), "501");
  assert.equal(expected.get("the-voyages-of-doctor-dolittle"), "1154");
  assert.equal(expected.get("the-perfume-of-the-lady-in-black"), "75258");
  assert.equal(expected.get("the-call-of-cthulhu"), "68283");
  assert.equal(expected.has("paris-in-the-twentieth-century"), false);

  // Recreate the swapped IDs, a wrong edition, and an unverified link on an
  // already-seeded installation. A separate manual correction must survive.
  await client.exec("BEGIN");
  try {
    await client.exec(`
      DELETE FROM external_ids WHERE source = 'gutenberg' AND external_id IN ('501', '1154', '75258');
      INSERT INTO external_ids (entity_type, entity_id, source, external_id)
      SELECT 'work', w.id, 'gutenberg', old.id FROM works w JOIN (VALUES
        ('the-story-of-doctor-dolittle', '1154'),
        ('the-voyages-of-doctor-dolittle', '501'),
        ('the-perfume-of-the-lady-in-black', '65001'),
        ('paris-in-the-twentieth-century', '65002')
      ) AS old(slug, id) ON old.slug = w.slug;
      UPDATE external_ids SET external_id = 'manual' WHERE source = 'gutenberg' AND external_id = '68283';
    `);
    await client.exec(migration);
    assert.deepEqual(await links(), seeded.map(row => row.id === "68283" ? { ...row, id: "manual" } : row));
  } finally {
    await client.exec("ROLLBACK");
  }
}

async function checkPageCounts(client: PGlite) {
  for (const count of [null, undefined, 0, -1]) assert.equal(formatPageCount(count), null);
  assert.equal(formatPageCount(1), "1 page");
  assert.equal(formatPageCount(250), "250 pages");

  const catalog = [...additions, ...expansion];
  const expected = new Map(catalog.map(book => [book.slug, book]));
  const readLengths = async () => (await client.query<{ slug: string; pages: number; source: string }>(`
    SELECT w.slug, e.page_count AS pages, e.page_count_source AS source
    FROM editions e JOIN works w ON w.id = e.work_id
    WHERE e.cover_source = 'gutenberg' ORDER BY w.slug
  `)).rows;
  const seeded = await readLengths();
  assert.equal(seeded.length, 104);
  for (const row of seeded) {
    const book = expected.get(row.slug);
    assert.ok(book && Number.isInteger(row.pages) && row.pages > 0, row.slug);
    assert.equal(row.pages, book.pages);
    assert.equal(row.source, book.pageCountSource);
    assert.match(row.source, /^OL\d+M$/);
  }

  // Replay the data update on an already-seeded database, including a manual edit.
  const [, backfill] = readFileSync("drizzle/0009_catalog_page_counts.sql", "utf8").split("--> statement-breakpoint");
  await client.exec("BEGIN");
  try {
    await client.exec("UPDATE editions SET page_count = NULL, page_count_source = NULL WHERE cover_source = 'gutenberg'");
    await client.exec(backfill);
    assert.deepEqual(await readLengths(), seeded);
    await client.exec("UPDATE editions SET page_count = 250, page_count_source = NULL WHERE page_count_source = 'OL7049439M'");
    await client.exec(backfill);
    const manual = (await readLengths()).find(row => row.slug === "the-golden-threshold");
    assert.equal(manual?.pages, 250);
    assert.equal(manual?.source, null);
  } finally {
    await client.exec("ROLLBACK");
  }
}

async function checkDiscovery() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  Object.assign(globalThis, { padhanteDatabase: Promise.resolve(db) });
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
    await checkPasswordRecovery();
    const find = async (query: string) => {
      const response = await search.GET(new NextRequest("http://localhost/api/search?" + query));
      assert.equal(response.status, 200);
      return response.json();
    };

    const before = await find("q=a&limit=500");
    assert.equal(before.total, 0);
    assert.equal(await getBookBySlug("moby-dick"), null);
    const readerRequest = new NextRequest("http://localhost/api/books/moby-dick/read");
    const readerParams = { params: Promise.resolve({ slug: "moby-dick" }) };
    assert.equal((await read.GET(readerRequest, readerParams)).status, 404);
    const [first, second] = await db.insert(schema.works).values([
      { slug: "test-almanac", title: "Test Almanac" },
      { slug: "test-atlas", title: "Test Atlas" },
      { slug: "hidden-almanac", title: "Hidden Almanac", status: "hidden" },
      { slug: "moby-dick", title: "Moby Dick" },
    ]).returning();
    const [topic] = await db.insert(schema.subjects).values({ name: "Rare charts", normalizedKey: "rare-charts" }).returning();
    const [author] = await db.insert(schema.authors).values({ name: "Discovery Test Author", slug: "discovery-test-author" }).returning();
    await db.insert(schema.workAuthors).values({ workId: first.id, authorId: author.id });
    assert.equal((await find("q=Discovery%20Test%20Author")).books[0].slug, first.slug);
    await db.insert(schema.workSubjects).values([first, second].map(work => ({ workId: work.id, subjectId: topic.id })));
    const matches = await find("q=a&limit=500");
    assert.equal(matches.total, before.total + 2);
    assert.equal((await find("q=Moby%20Dick")).total, 1);
    assert.equal((await find("q=Test%20Almanac&subject=Rare%20charts")).total, 1);
    assert.equal((await find("q=Hidden%20Almanac")).total, 0);
    const slugs: string[] = [];
    for (let offset = 0; offset < matches.total; offset += 24) {
      const page = await find("q=a&offset=" + offset);
      slugs.push(...page.books.map((book: { slug: string }) => book.slug));
    }
    assert.deepEqual(slugs, matches.books.map((book: { slug: string }) => book.slug));
    assert.equal(new Set(slugs).size, matches.total);
    assert.ok(slugs.includes("test-almanac") && slugs.includes("test-atlas"));
    assert.equal((await find("q=a&offset=" + matches.total)).books.length, 0);

    const [reader] = await db.insert(schema.users).values({ displayName: "Test reader", email: "prefs@example.test" }).returning();
    await db.insert(schema.userBooks).values({ userId: reader.id, workId: first.id, status: "read" });
    const headers = { cookie: "cl_session=" + await issueSession(reader.id) };
    const goalUrl = "http://localhost/api/reading-goal";
    const deadline = new Date().toISOString().slice(0, 10);
    const goalRequest = () => new NextRequest(goalUrl, { headers });
    const putGoal = (target: number) => goalsApi.PUT(new NextRequest(goalUrl, { method: "PUT", headers,
      body: JSON.stringify({ target, deadline }) }));
    const getGoal = async () => (await (await goalsApi.GET(goalRequest())).json()).goal;
    assert.equal((await goalsApi.GET(new NextRequest(goalUrl))).status, 401);
    assert.equal((await putGoal(0)).status, 400);
    assert.equal((await putGoal(2)).status, 200);
    assert.equal((await getGoal()).completed, 0);
    await mutateShelfItem(reader.id, second.slug, { status: "read" });
    await mutateShelfItem(reader.id, second.slug, { status: "read", rating: 4 });
    assert.equal((await getGoal()).completed, 1);
    await putGoal(1);
    assert.deepEqual(await getGoal(), { target: 1, completed: 1, deadline });
    const [visitor] = await db.insert(schema.users).values({ displayName: "Goal isolation test" }).returning();
    const visitorHeaders = { cookie: "cl_session=" + await issueSession(visitor.id) };
    const prefsUrl = "http://localhost/api/preferences";
    const prefs = { genres: ["sci-fi"], interests: ["Time travel"], readingGoal: "Deep Scholar" };
    const secondDevice = { cookie: "cl_session=" + await issueSession(reader.id) };
    const marksRequest = (cookie: string, method = "GET", body?: unknown) =>
      new NextRequest("http://localhost/api/reader-marks?slug=" + first.slug, {
        headers: { cookie }, method, body: body === undefined ? undefined : JSON.stringify(body),
      });
    const listMarks = async (cookie: string) => (await (await marksApi.GET(marksRequest(cookie))).json()).items;
    const mark = { kind: "highlight", chapter: 1, paragraph: 2, start: 4, end: 11, quote: "passage", note: "My note" };
    assert.equal((await marksApi.GET(marksRequest(""))).status, 401);
    assert.equal((await marksApi.POST(marksRequest("", "POST", mark))).status, 401);
    assert.equal((await marksApi.POST(marksRequest(headers.cookie, "POST", { ...mark, end: 99 }))).status, 400);
    for (let attempt = 0; attempt < 2; attempt++) {
      assert.equal((await marksApi.POST(marksRequest(headers.cookie, "POST", mark))).status, 200);
    }
    const stored = await listMarks(secondDevice.cookie);
    assert.equal(stored.length, 1);
    assert.equal(stored[0].note, mark.note);
    const savedId = { id: stored[0].id };
    assert.deepEqual(await listMarks(visitorHeaders.cookie), []);
    assert.equal((await marksApi.PATCH(marksRequest(visitorHeaders.cookie, "PATCH", { ...savedId, note: "Other" }))).status, 404);
    assert.equal((await marksApi.DELETE(marksRequest(visitorHeaders.cookie, "DELETE", savedId))).status, 404);
    assert.equal((await marksApi.PATCH(marksRequest(secondDevice.cookie, "PATCH", { ...savedId, note: "Updated" }))).status, 200);
    assert.equal((await listMarks(headers.cookie))[0].note, "Updated");
    for (const paragraph of [2, 3]) {
      assert.equal((await marksApi.POST(marksRequest(headers.cookie, "POST", {
        ...mark, kind: "bookmark", paragraph, start: 0, end: 0,
      }))).status, 200);
    }
    assert.equal((await listMarks(secondDevice.cookie)).length, 3);
    assert.equal((await marksApi.DELETE(marksRequest(headers.cookie, "DELETE", savedId))).status, 200);
    assert.equal((await listMarks(secondDevice.cookie)).length, 2);
    const writePrefs = (preferences: typeof prefs, cookie: string, importOnly = false) =>
      prefsApi.PUT(new NextRequest(prefsUrl, { method: "PUT", headers: { cookie },
        body: JSON.stringify({ email: reader.email, preferences, importOnly }) }));
    const readPrefs = async (cookie: string) =>
      (await (await authApi.GET(new NextRequest("http://localhost/api/auth", { headers: { cookie } }))).json()).user.preferences;
    assert.equal((await writePrefs(prefs, "", true)).status, 401);
    assert.equal((await writePrefs(prefs, headers.cookie, true)).status, 200);
    assert.deepEqual(await readPrefs(secondDevice.cookie), prefs);
    const cleared = { ...prefs, genres: [], interests: [] };
    assert.equal((await writePrefs(cleared, secondDevice.cookie)).status, 200);
    assert.deepEqual((await (await writePrefs(prefs, headers.cookie, true)).json()).preferences, cleared);
    assert.deepEqual(await readPrefs(headers.cookie), cleared);
    assert.equal((await writePrefs(prefs, visitorHeaders.cookie)).status, 409);
    assert.equal(await readPrefs(visitorHeaders.cookie), undefined);
    const visitorGoal = await goalsApi.GET(new NextRequest(goalUrl, { headers: visitorHeaders }));
    assert.equal((await visitorGoal.json()).goal, null);
    await goalsApi.DELETE(new NextRequest(goalUrl, { method: "DELETE", headers: visitorHeaders }));
    assert.equal((await getGoal()).completed, 1);
    await mutateShelfItem(reader.id, second.slug, { status: "reading" });
    assert.equal((await getGoal()).completed, 0);
    await goalsApi.DELETE(goalRequest());
    assert.equal(await getGoal(), null);
    const progressUrl = "http://localhost/api/reading-progress";
    const progressRequest = (chapter: number, savedAt: number) => new NextRequest(progressUrl, {
      method: "POST", headers, body: JSON.stringify({ slug: first.slug, chapter, offsetPercent: 42, savedAt }),
    });
    const timestamp = Date.now();
    assert.equal((await progressApi.GET(new NextRequest(progressUrl))).status, 401);
    assert.equal((await progressApi.POST(progressRequest(2, timestamp))).status, 200);
    assert.equal((await progressApi.POST(progressRequest(1, timestamp - 1000))).status, 200);
    assert.equal((await progressApi.POST(progressRequest(-1, timestamp))).status, 400);
    for (const url of [progressUrl, progressUrl + "?slug=" + first.slug]) {
      const result = await (await progressApi.GET(new NextRequest(url, { headers }))).json();
      assert.deepEqual(result.items, [{ slug: first.slug, title: first.title, chapter: 2, offsetPercent: 42 }]);
    }
    const shelfUrl = "http://localhost/api/shelves";
    for (const status of ["reading", "want_to_read", "reading", "reading"]) {
      const saved = await shelvesApi.POST(new NextRequest(shelfUrl, {
        method: "POST", headers, body: JSON.stringify({ slug: second.slug, status }),
      }));
      assert.equal(saved.status, 200);
      const refreshed = await shelvesApi.GET(new NextRequest(shelfUrl + "?slug=" + second.slug, { headers }));
      assert.equal((await refreshed.json()).entry.status, status);
    }
    const postShelf = (changes: object) => shelvesApi.POST(new NextRequest(shelfUrl, {
      method: "POST", headers, body: JSON.stringify({ slug: second.slug, ...changes }),
    }));
    const beforeQuickSave = await mutateShelfItem(reader.id, second.slug, {
      status: "read", rating: 4, privateNote: "Keep this note",
    });
    const quickSave = { status: "want_to_read", addOnly: true };
    const staleSave = await (await postShelf(quickSave)).json();
    assert.equal(staleSave.alreadySaved, true);
    assert.deepEqual(staleSave.item, beforeQuickSave?.item);
    assert.equal((await postShelf({ status: null })).status, 400);
    assert.equal((await postShelf({ status: "remove", addOnly: true })).status, 400);
    assert.deepEqual((await getAllShelvedBooks(reader.id, second.slug))[0], beforeQuickSave?.item);
    const moved = await (await postShelf({ status: "reading" })).json();
    assert.equal(moved.item.rating, 4);
    assert.equal(moved.item.privateNote, "Keep this note");
    const removed = await (await postShelf({ status: "remove" })).json();
    assert.equal(removed.removed, true);
    assert.equal(removed.item, null);
    const added = await (await postShelf(quickSave)).json();
    assert.equal(added.alreadySaved, false);
    assert.equal(added.item.status, "want_to_read");
    assert.equal(added.item.rating, null);
    assert.equal(added.totalShelved, removed.totalShelved + 1);
    await mutateShelfItem(reader.id, second.slug, { status: "remove" });
    const url = "http://localhost/api/recommendations";
    for (const response of [
      await recommendations.GET(new NextRequest(url, { headers })),
      await recommendations.POST(new NextRequest(url, { method: "POST", headers, body: "{}" })),
    ]) {
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.isColdStart, false);
      assert.ok(data.recommendations.some((book: { slug: string }) => book.slug === second.slug));
      assert.ok(data.recommendations.every((book: { slug: string }) => book.slug !== first.slug));
    }
    const feedbackRequest = (dismissed: boolean, cookie = headers.cookie) => new NextRequest(url + "/feedback", {
      method: "PUT", headers: { cookie }, body: JSON.stringify({ slug: second.slug, dismissed }),
    });
    const suggestions = async (cookie: string) =>
      (await (await recommendations.GET(new NextRequest(url, { headers: { cookie } }))).json())
        .recommendations.map((b: { slug: string }) => b.slug);
    assert.equal((await feedback.PUT(feedbackRequest(true, ""))).status, 401);
    assert.equal((await feedback.PUT(feedbackRequest(true))).status, 204);
    assert.equal((await feedback.PUT(feedbackRequest(true))).status, 204);
    assert.ok(!(await suggestions(headers.cookie)).includes(second.slug));
    assert.ok((await suggestions(visitorHeaders.cookie)).includes(second.slug));
    const filteredPost = await recommendations.POST(new NextRequest(url, { method: "POST", headers, body: "{}" }));
    assert.ok(!(await filteredPost.json()).recommendations.some((b: { slug: string }) => b.slug === second.slug));
    assert.equal((await getAllShelvedBooks(reader.id, second.slug)).length, 0);
    assert.equal((await feedback.PUT(feedbackRequest(false))).status, 204);
    assert.ok((await suggestions(headers.cookie)).includes(second.slug));
    // Change feedback on the same book while keeping the catalog and reader fixed.
    async function relatedScore(status: typeof schema.userBooks.$inferSelect.status, rating: number | null) {
      await mutateShelfItem(reader.id, first.slug, { status, rating });
      const response = await recommendations.POST(new NextRequest(url, { method: "POST", headers, body: "{}" }));
      assert.equal(response.status, 200);
      const data = await response.json();
      const related = data.recommendations.find((b: { slug: string }) => b.slug === second.slug);
      assert.ok(data.recommendations.every((b: object) => !("matchPercentage" in b)));
      return related?.score as number | undefined;
    }
    const want = await relatedScore("want_to_read", null);
    const reading = await relatedScore("reading", null);
    const finished = await relatedScore("read", null);
    const favorite = await relatedScore("read", 5);
    assert.ok(want && reading && finished && favorite);
    assert.ok(want < reading && reading < finished && finished < favorite);
    assert.equal(await relatedScore("read", 1), undefined);
    assert.equal(await relatedScore("did_not_finish", null), undefined);
    const negative = await (await recommendations.GET(new NextRequest(url, { headers }))).json();
    assert.deepEqual(negative.recommendations.map((b: { slug: string }) => b.slug), ["moby-dick"]);
    const starter = await (await recommendations.GET(new NextRequest(url))).json();
    assert.ok(starter.isColdStart && starter.recommendations.length);
    assert.ok(starter.recommendations.every((b: object) => !("matchPercentage" in b)));

    const similar = await recommendations.GET(new NextRequest(url + "?slug=" + first.slug));
    assert.equal((await similar.json()).similar[0].slug, second.slug);
    await runSeed();
    await checkGutenbergRepair(client);
    await checkPageCounts(client);
    await checkSimilarities();
    assert.equal((await find("q=The%20Golden%20Threshold")).books[0].pageCount, 98);
    assert.equal((await find("q=Test%20Almanac")).books[0].pageCount, null);
    assert.equal((await find("q=Paris%20in%20the%20Twentieth%20Century&fullText=1")).total, 0);
    const readable = await find("fullText=1&limit=500");
    assert.ok(readable.total > 0 && readable.total < (await find("limit=1")).total);
    assert.ok(readable.books.every((book: { hasFullText: boolean }) => book.hasFullText));
    assert.equal((await find("q=Moby%20Dick&fullText=1")).books[0].slug, "moby-dick");
    assert.equal((await find("q=Test%20Almanac&fullText=1")).total, 0);
    assert.equal((await find("fullText=1&limit=1&offset=1")).books[0].slug, readable.books[1].slug);
    assert.equal((await find("q=The%20Golden%20Threshold&fullText=1")).books[0].authorName, "Sarojini Naidu");
    const workCount = await db.$count(schema.works);
    assert.equal(expansion.length, 100);
    assert.equal(new Set(expansion.map(book => book.gutenbergId)).size, 100);
    const nextPage = await find("fullText=1&limit=500&offset=500");
    const readableSlugs = new Set([...readable.books, ...nextPage.books].map(book => book.slug));
    assert.ok(expansion.every(book => readableSlugs.has(book.slug)));
    assert.equal(workCount, 607); // 604 seed slugs, plus three test-only works
    assert.equal(await db.$count(schema.editions), 604);
    assert.equal(await db.$count(schema.curatedListItems), 604);
    const book = (await getBookBySlug("moby-dick"))?.work;
    assert.ok(book);
    const freshBook = (await getBookBySlug("dracula"))?.work;
    assert.ok(freshBook);
    assert.equal((await mutateShelfItem(reader.id, freshBook.slug, { status: "reading" }))?.item?.workId, freshBook.id);
    const saved = await mutateShelfItem(reader.id, book.slug, { status: "want_to_read" });
    assert.equal(saved?.item?.workId, book.id);
    await db.update(schema.works).set({ title: "Catalog edit" }).where(eq(schema.works.id, book.id));
    await runSeed();
    assert.equal(await db.$count(schema.works), workCount);
    assert.equal(await db.$count(schema.editions), 604);
    assert.equal(await db.$count(schema.curatedListItems), 604);
    assert.equal((await find("q=Catalog%20edit")).books[0].slug, book.slug);
    assert.equal((await getAllShelvedBooks(reader.id, book.id))[0].title, "Catalog edit");
    const shelves = await (await genres.GET()).json();
    assert.equal(shelves.totalBooks, workCount - 1);
    // Compare the actual titles, since equal counts can still hide mismatches.
    for (const { slug, label } of GENRE_FILTERS) {
      const shelf = shelves.shelves.find((entry: { slug: string }) => entry.slug === slug);
      assert.ok(shelf?.books.length, label);
      const expected = shelf.books.map((book: { id: string }) => book.id).sort();
      for (const subject of new Set([label, slug])) {
        const result = await find(new URLSearchParams({ subject, limit: "500" }).toString());
        assert.equal(result.total, expected.length, subject);
        assert.deepEqual(result.books.map((book: { slug: string }) => book.slug).sort(), expected, subject);
      }
    }
    console.log(`Verified search membership for all ${GENRE_FILTERS.length} genre shelves.`);
    const lengths = new Map<string, number | null>();
    for (const shelf of shelves.shelves) {
      for (const card of shelf.books) lengths.set(card.id, card.pages);
    }
    for (const seed of [...originals, ...additions, ...expansion]) {
      assert.equal(lengths.get(seed.slug), seed.pages, seed.slug);
    }
    assert.equal(lengths.get("test-almanac"), null);
    assert.ok(shelves.shelves.some((s: { books: { title: string }[] }) => s.books.some(b => b.title === "Catalog edit")));
    const featuredSlug = shelves.featuredBooks[0].id;
    const [otherReader] = await db.insert(schema.users).values({ displayName: "Second reader" }).returning();
    async function checkRating(average: number | null, count: number) {
      const result = await (await genres.GET()).json();
      type Summary = { id: string; rating: number | null; ratingCount: number };
      const cards = result.shelves.flatMap((group: { books: Summary[] }) => group.books);
      for (const list of [cards, result.featuredBooks]) {
        const card = list.find((item: Summary) => item.id === featuredSlug);
        assert.deepEqual([card.rating, card.ratingCount], [average, count]);
      }
    }
    await checkRating(null, 0);
    await mutateShelfItem(reader.id, featuredSlug, { rating: 3.5 });
    await mutateShelfItem(otherReader.id, featuredSlug, { rating: 5 });
    await checkRating(4.3, 2);
    await mutateShelfItem(reader.id, featuredSlug, { rating: 4 });
    await checkRating(4.5, 2);
    await mutateShelfItem(otherReader.id, featuredSlug, { rating: null });
    await checkRating(4, 1);
    await mutateShelfItem(reader.id, featuredSlug, { status: "remove" });
    await checkRating(null, 0);
    const originalFetch = globalThis.fetch;
    let fetchedUrl = "";
    globalThis.fetch = async input => {
      fetchedUrl = String(input);
      return new Response("The opening paragraph. ".repeat(40));
    };
    try {
      assert.equal((await getBookBySlug("moby-dick"))?.hasFullText, true);
      const notes = await read.GET(readerRequest, { params: Promise.resolve({ slug: "test-almanac" }) });
      const noteData = await notes.json();
      assert.equal(noteData.source, "curated");
      assert.equal(noteData.book.pages, null);
      const dragons = await read.GET(readerRequest, { params: Promise.resolve({ slug: "the-book-of-dragons" }) });
      assert.equal((await dragons.json()).book.pages, 160);
      fetchedUrl = "";
      const fetchText = globalThis.fetch;
      const getReaderBook = (slug: string) => read.GET(readerRequest, { params: Promise.resolve({ slug }) });
      assert.equal((await (await getReaderBook("paris-in-the-twentieth-century")).json()).source, "curated");
      assert.equal(fetchedUrl, "");
      assert.equal((await getReaderBook("ligeia")).status, 503); // No reliable section boundaries
      globalThis.fetch = async () => new Response(
        "LIGEIA\r\nMORELLA\r\nAnother story.\r\nLIGEIA\r\n\r\n" +
        "Ligeia's story. ".repeat(100) + "\r\n\r\nMORELLA\r\nAnother story."
      );
      const story = await (await getReaderBook("ligeia")).json();
      assert.equal(story.source, "gutenberg");
      const paragraphs = story.chapters[0].paragraphs.join(" ");
      assert.match(paragraphs, /Ligeia's story/);
      assert.doesNotMatch(paragraphs, /Another story|MORELLA/);
      globalThis.fetch = async () => new Response(null, { status: 503 });
      assert.equal((await read.GET(readerRequest, readerParams)).status, 503);
      globalThis.fetch = async (input, init) => String(input).startsWith("https://www.gutenberg.org/")
        ? new Response(null, { status: 503 }) : fetchText(input, init);
      const response = await read.GET(readerRequest, readerParams);
      const data = await response.json();
      assert.equal(response.status, 200);
      assert.equal(data.book.title, "Catalog edit");
      assert.equal(data.source, "gutenberg");
      assert.ok(data.chapters[0].paragraphs[0].includes("The opening paragraph."));
      assert.equal(fetchedUrl, "https://gutenberg.pglaf.org/cache/epub/2701/pg2701.txt");
    } finally {
      globalThis.fetch = originalFetch;
    }
    await db.update(schema.works).set({ status: "hidden" }).where(eq(schema.works.id, book.id));
    assert.equal((await read.GET(readerRequest, readerParams)).status, 404);
    assert.equal(await mutateShelfItem(reader.id, book.slug, { status: "read" }), null);
    console.log("Passed seed, repeat seed, shelf, reader visibility, catalog, pagination, single-letter search, and recommendation checks.");
  } finally {
    await client.close();
  }
}

checkDiscovery().catch(error => { console.error(error); process.exitCode = 1; });
