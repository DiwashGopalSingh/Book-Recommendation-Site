# Padhante

Padhante is a Next.js book discovery site. Readers can browse genre shelves, search the catalog, read available Project Gutenberg texts, and track books on a private shelf. Recommendations use selected interests, shelf status, star ratings, and similarities between books.

## Run locally

Use Node.js 22 and npm. From the repository root run:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Development startup applies Drizzle migrations and seeds 500 catalog works from `src/lib/catalog/books-500.json`. With no database URL, the app stores its local PGlite database in `.pglite_data/`. Subsequent starts preserve catalog edits and shelf entries.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Migrate, seed, and start the development server |
| `npm run db:migrate` | Apply database migrations |
| `npm run db:seed` | Apply migrations and import the seed catalog once |
| `npm run typecheck` | Check TypeScript with `tsc --noEmit` |
| `npm test` | Run integration tests with an isolated in-memory PGlite database |
| `npm run build` | Build the production Next.js application |
| `npm start` | Serve the production build |
| `npm run reco:build` | Rebuild book similarity scores with Node.js |
| `npm run reco:py` | Rebuild the same score file with Python 3 |

GitHub Actions runs installation, type checking, tests, and a production build for pushes and pull requests. The integration tests cover catalog seeding, search, shelves, reader visibility, and recommendation feedback.

## Catalog and reader

Published works in PostgreSQL supply search, recommendations, book details, the reader, and shelves. Curated lists and list items are active: they supply the seeded genre collections, book order, and editorial notes. Administrators can import additional books through `POST /api/ingest`.

Signed-in readers can resume their five most recently opened full-text books from **Continue reading** on the homepage. Each book page also offers a resume link. The reader saves the chapter and relative scroll position in the account. Guests can return to their place in the same browser.

The reader at `/book/[slug]/read` looks up the work’s Gutenberg identifier, fetches its text, and splits it into chapters or reading sections. When full text is unavailable, it displays the available editorial notes. Cover download scripts under `scripts/fetch-*-covers.js` and `scripts/fetch-covers.js` save selected Open Library images into `public/books/` using the shared downloader.

## Private reading goals

Signed-in readers can set one book-count goal and a deadline on the homepage. Progress counts books on their Read shelf marked finished after creating the goal and through the deadline (UTC). Editing the target preserves the start date. Removing a goal leaves the shelf intact.

## Recommendation pipeline

Signed-in readers can select **Not interested** on a personalized recommendation to hide that title from future suggestions. **Undo** restores its eligibility. Feedback is private and leaves the reader’s shelf and rating untouched.

After updating the seed catalog, run either `npm run reco:build` or `npm run reco:py`. Both read `books-500.json` and write `src/lib/catalog/book-similarities.json`. Commit the regenerated file with the dataset change. At request time the app ranks published database records using this graph, author and subject overlap, and the reader’s preferences and shelf feedback. Imported books can participate through their database metadata.

## Deployment

Connect a hosted PostgreSQL database such as Neon to the Vercel project. Set `DATABASE_URL` or `POSTGRES_URL` in each deployment environment that needs database access. The build command in `vercel.json` runs migrations and seeding before building. Reader accounts, sessions, and shelves use this database. Favorite genres, interests, and reading pace are saved to the account and load on other devices. Older browser settings are imported only when the account has no saved preferences.

## Schema roadmap

The schema includes series membership, managed-account relationships (`managedBy`), and an account audience limit (`audienceCeiling`). Series browsing, manager controls, and enforcement of the audience limit are roadmap features. Existing columns and migrations are retained for compatibility.

## License

See the [MIT License](LICENSE).
