# Padhante

Padhante is a Next.js book discovery site. Readers can browse genre shelves, search the catalog, read available Project Gutenberg texts inside the website, and track books on a private shelf. Recommendations use selected interests, shelf status, star ratings, and similarities between books.

[Open Padhante](https://padhante.vercel.app/) · [Browse full-text editions](https://padhante.vercel.app/search?fullText=1)

## Features

- **Book discovery** with genre shelves, title and author search, audience filters, pagination, and a **Full text available** filter. Copy the search URL to share the same query, filters and results page. Changing the query or filters takes you back to page 1.
- **In-browser reading** with chapter navigation, paper/sepia/night themes, font controls, and fullscreen mode.
- **Continue reading** with saved chapter and relative scroll position across signed-in devices.
- **Private bookmarks and highlights** with optional notes and links back to saved passages.
- **Personal shelves and ratings** for books you want to read, are reading, have finished, or did not finish.
- **Private reading goals** with a book-count target, deadline, and progress from your Read shelf.
- **Personalized recommendations** with **Not interested** feedback and **Undo**.
- **Synced reading preferences** for favorite genres, interests, and reading pace.
- **Password recovery** using a private one-time code, with optional verified email links.

Sign in to open search, book details, and the reader. Account features use the connected database. Reader appearance settings are stored in the current browser.

## Run locally

Use Node.js 22 and npm.

```sh
git clone https://github.com/DiwashGopalSingh/Book-Recommendation-Site.git
cd Book-Recommendation-Site
npm ci
npm run dev
```

Development startup applies Drizzle migrations and imports the seed catalog. With no database URL, the app stores its local PGlite database in `.pglite_data/`. Each seed batch is recorded once, and subsequent starts preserve catalog edits and shelf entries. Open the app at [localhost:3000](http://localhost:3000).

To use hosted PostgreSQL locally, put its connection string in `.env.local` before starting the app.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
```

`POSTGRES_URL` is also supported. `DATABASE_URL` takes precedence when both are set.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Migrate, seed, and start the development server |
| `npm run db:migrate` | Apply database migrations using the process environment |
| `npm run db:seed` | Load Next.js environment files, apply migrations, and import pending seed batches |
| `npm run typecheck` | Check TypeScript with `tsc --noEmit` |
| `npm test` | Run cover-downloader tests and integration tests with an isolated in-memory PGlite database |
| `npm run build` | Build the production Next.js application |
| `npm start` | Serve the production build |
| `npm run reco:build` | Rebuild book similarity scores with Node.js |
| `npm run reco:py` | Rebuild the same score file with Python 3 |

For a local production build, run `npm run db:seed`, `npm run build`, and `npm start` in that order.

## Password recovery

Save the code shown at sign-up or on your first password sign-in after this update. Keep it in a password manager or another private place. Select the key icon beside Sign Out to replace it using your current password.

If you forget your password, choose [Forgot password?](https://padhante.vercel.app/forgot-password) on either sign-in screen. Enter your account email, recovery code and new password. A successful reset signs out all devices, invalidates old recovery details and shows a new code once. Your shelf, highlights and reading progress stay on your account.

Codes work without an email service. To also enable email links, configure these server-only environment variables in Vercel and redeploy.

| Variable | Value |
| --- | --- |
| `RESEND_API_KEY` | A Resend API key with sending permission |
| `PASSWORD_RESET_FROM` | A sender address on a domain verified with Resend |
| `PASSWORD_RESET_ORIGIN` | `https://padhante.vercel.app` for production, or the trusted HTTPS origin of your own deployment |

With email configured, sign in, select the key icon and choose **Set up email recovery**. Confirm your password and open the verification email. Only verified addresses can receive password reset links. Each link works once for 15 minutes. The app stores hashes of recovery secrets. If you lose both your password and code before verifying an address, the account cannot be recovered through email alone.

## Catalog and reader

Published works in the database supply search, recommendations, book details, the reader, and shelves. Curated lists and list items supply the genre collections, book order, and editorial notes.

The seed catalog contains **604 books**, including **558 with linked Gutenberg editions** and **46 with editorial notes only**.

| Seed file | Books | Linked Gutenberg editions |
| --- | --- | --- |
| [books-500.json](src/lib/catalog/books-500.json) | 500 | 454 |
| [gutenberg-additions.json](src/lib/catalog/gutenberg-additions.json) | 4 | 4 |
| [gutenberg-100.json](src/lib/catalog/gutenberg-100.json) | 100 | 100 |
| **Total** | **604** | **558** |

Book lengths refer to print editions. For the 104 Gutenberg additions, the **Print length** link on each book page opens the Open Library edition used for the count. The digital reader divides text into sections independently of print pagination. If a future import lacks a page count, the detail page displays **Unavailable** and the shelf omits the length.

The **Full text available** filter uses the stored Gutenberg identifiers. Loading an edition also depends on its source being reachable. The production check compares full-text search with the seed catalog and opens sample books to verify their contents. Individual text downloads for every linked edition remain unverified.

Choose **Read on Padhante** to open `/book/[slug]/read`. The reader fetches the edition on the server, retries through the Gutenberg foundation mirror when needed, and splits the text into chapters or reading sections. A failed full-text download shows a **Try again** button. For selected works published in anthologies, the reader uses section headings to isolate the requested text. Books without a verified edition display their editorial notes.

Signed-in readers can resume their five most recently opened full-text books from **Continue reading** on the homepage. Each book page also offers a resume link. The reader saves the chapter and relative scroll position in the account.

Administrators can import additional books through `POST /api/ingest?count=60`, with a supported count of 1–150. For new bundled catalog batches, register a new seed marker in [seed.ts](src/lib/db/seed.ts) and include the dataset in both recommendation scripts so existing databases can import it.

Cover download scripts under `scripts/fetch-*-covers.js` and `scripts/fetch-covers.js` save selected Open Library images into `public/books/` using the shared downloader.

## Bookmarks, highlights, and notes

In a full-text book, select the bookmark icon beside a paragraph to save that location. Select text within one paragraph, optionally enter a private note, and choose **Save highlight**.

Open **Saved passages** to jump to a bookmark or highlight, add or edit its note, or remove it. A highlight supports up to 4,000 characters and a note up to 2,000 characters.

Saved passages belong to the signed-in account and load on another device using the same account. Reopening **Saved passages** refreshes the list. Highlight rendering checks the stored quote against the current paragraph text so an edition change can be reported when revisiting a passage.

## Private reading goals

Signed-in readers can set one book-count goal and a deadline on the homepage. Progress counts books on their Read shelf marked finished after creating the goal and through the deadline (UTC). Editing the target preserves the start date. Removing a goal leaves the shelf intact.

## Recommendation pipeline

Signed-in readers can select **Not interested** on a personalized recommendation to hide that title from future suggestions. **Undo** restores its eligibility. Feedback is private and leaves the reader’s shelf and rating untouched.

After updating the seed catalog, run either `npm run reco:build` or `npm run reco:py`. Both read the three seed files listed above and write the ten closest matches per book to `src/lib/catalog/book-similarities.json`. Run `npm test` to check coverage and rankings, then commit the regenerated file with the dataset change.

Book pages show published matches in the saved order. If a book has no saved matches or some matches are unavailable, the app fills open slots using author, genre and subject overlap. This also supports books imported directly into the database.

Personalized recommendations combine the graph with the reader's preferences and shelf feedback. Shelf status and ratings affect the strength and direction of recommendation signals.

## Stack and project layout

The app uses Next.js 15, React 19, TypeScript, Tailwind CSS, Drizzle ORM, and Zod. PostgreSQL supports deployed storage, and PGlite provides a local database. Motion and Lucide support the interface.

| Path | Purpose |
| --- | --- |
| `src/app/` | Pages and API routes |
| `src/components/auth/` | Sign-in and preference onboarding |
| `src/components/library/` | Shelves, reader annotations, goals, and recommendation components |
| `src/lib/catalog/` | Catalog queries, seed datasets, and search |
| `src/lib/recommend/` | Recommendation ranking |
| `src/lib/db/` and `drizzle/` | Database schema, seeding, and migrations |
| `scripts/` | Tests, cover downloads, and recommendation generators |
| `.github/workflows/` | CI and production checks |

## Deployment

Connect a hosted PostgreSQL database such as Neon to the Vercel project. Set `DATABASE_URL` or `POSTGRES_URL` in each deployment environment that needs database access.

The build command in [vercel.json](vercel.json) runs migrations and seeding before building.

```sh
npm run db:seed && npm run build
```

Vercel deployments require hosted PostgreSQL. Reader accounts, sessions, shelves, reading positions, goals, recommendation feedback, bookmarks, and highlights use this database. Favorite genres, interests, and reading pace are saved to the account and load on other devices. Older browser preferences are imported when the account has no saved preferences.

## Verification

[CI](.github/workflows/ci.yml) runs installation, TypeScript checks, tests and a production build on pushes and pull requests. Chrome tests cover shared search links through sign-in, refresh, browser history, shelf controls and reader highlights.

Integration tests cover catalog seeding, pagination, full-text filtering, shelves, reading goals, preferences, reader visibility, recommendation feedback, and saved-passage access across accounts and sessions.

After a successful production deployment, the [production workflow](.github/workflows/production-catalog.yml) checks rating data, the added books in full-text search, and the text of *The Book of Dragons* through Padhante’s reader API.

## Schema roadmap

The schema includes series membership, managed-account relationships (`managedBy`), and an account audience limit (`audienceCeiling`). Series browsing, manager controls, and enforcement of the audience limit are roadmap features. Existing columns and migrations are retained for compatibility.

## License

See the [MIT License](LICENSE).
