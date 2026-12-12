import { NextRequest, NextResponse } from "next/server";
import { getDiscoveryBooks } from "@/lib/catalog/discovery";
import { getDatabase, works } from "@/lib/db";
import { getGutenbergId } from "@/lib/catalog/queries";
import { eq } from "drizzle-orm";


interface ReaderChapter {
  id: number;
  title: string;
  subtitle?: string;
  paragraphs: string[];
}

interface ReaderResponse {
  book: {
    slug: string;
    title: string;
    subtitle?: string;
    authorName: string;
    authorBio?: string;
    coverUrl: string;
    year: number;
    pages: number | null;
    genre: string;
    audienceLevel: string;
    curatorNote?: string;
    description?: string;
  };
  totalChapters: number;
  chapters: ReaderChapter[];
  source: "gutenberg" | "curated";
}

// In-memory cache for parsed books
const cache = new Map<string, ReaderChapter[]>();

function cleanGutenbergText(raw: string): string {
  // Strip start boilerplate
  const startMatch = raw.match(/\*\*\* START OF TH(?:E|IS) PROJECT GUTENBERG[^\n\r]*\*\*\*/i);
  let text = startMatch ? raw.substring(startMatch.index! + startMatch[0].length) : raw;

  // Strip end boilerplate
  const endMatch = text.match(/\*\*\* END OF TH(?:E|IS) PROJECT GUTENBERG[^\n\r]*\*\*\*/i);
  if (endMatch) {
    text = text.substring(0, endMatch.index);
  }

  // Remove illustration notes and transcriber markers
  text = text.replace(/\[Illustration:[^\]]*\]/gi, "");
  text = text.replace(/\[Illustration\]/gi, "");
  text = text.replace(/\[Transcriber's Note:[^\]]*\]/gi, "");

  return text.trim();
}

// These editions collect several works. Use standalone headings, skipping
// the contents page, and fail closed if the publisher changes the boundaries.
const anthologySections: Record<string, [RegExp, RegExp]> = {
  "2147": [/^THE MURDERS IN THE RUE MORGUE$/i, /^THE MYSTERY OF MARIE ROG[EÉ]T\b/i],
  "2149": [/^LIGEIA$/i, /^MORELLA$/i],
  "25016": [/^The White People$/i, /^The Great God Pan$/i],
  "12383": [/^THE PRELUDE,$/i, /^APPENDIX\.$/i],
  "270": [/^THE RELUCTANT DRAGON$/i, /^A DEPARTURE$/i],
};

function selectWork(text: string, editionId: string): string {
  const section = anthologySections[editionId];
  if (!section) return text;
  const lines = text.split(/\r?\n/);
  const [start, end] = section;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!start.test(lines[i].trim())) continue;
    const stop = lines.findIndex((line, j) => j > i && end.test(line.trim()));
    if (stop < 0) return "";
    const work = lines.slice(i, stop).join("\n").trim();
    return work.length > 1000 ? work : "";
  }
  return "";
}

function parseTextIntoChapters(cleanText: string, bookTitle: string): ReaderChapter[] {
  // Try splitting by standard Chapter/Book/Part/Act patterns
  const chapterRegex = /(?=(?:\r?\n){2,}(?:CHAPTER|Chapter|BOOK|Book|ACT|Act|PART|Part|STAVE|Stave|CANTO|Canto)\s+(?:[0-9IVXLCDM]+|[A-Za-z]+)\b)/;
  const rawParts = cleanText.split(chapterRegex);

  const chapters: ReaderChapter[] = [];

  if (rawParts.length > 1) {
    let chapterIndex = 1;
    for (let i = 0; i < rawParts.length; i++) {
      const part = rawParts[i].trim();
      if (!part) continue;

      // Extract chapter heading
      const lines = part.split(/\r?\n/).map(l => l.trim());
      let title = `Chapter ${chapterIndex}`;
      let subtitle: string | undefined = undefined;
      let contentStartIndex = 0;

      if (lines.length > 0) {
        const firstLine = lines[0];
        if (/^(?:CHAPTER|Chapter|BOOK|Book|ACT|Act|PART|Part|STAVE|Stave|CANTO|Canto)/i.test(firstLine)) {
          title = firstLine.replace(/[\.\:\â€”\-]+$/, "").trim();
          contentStartIndex = 1;


        }
      }

      // Extract paragraphs: split by 2 or more newlines, join internal linebreaks
      const bodyLines = lines.slice(contentStartIndex);
      const joinedBody = bodyLines.join("\n");
      const paragraphs = joinedBody
        .split(/\n{2,}/)
        .map(p => p.replace(/\r?\n/g, " ").replace(/\s{2,}/g, " ").trim())
        .filter(p => p.length > 0 && !p.startsWith("Produced by ") && !p.startsWith("End of the Project Gutenberg"));

      if (paragraphs.length > 0) {
        chapters.push({
          id: chapterIndex,
          title,

          paragraphs,
        });
        chapterIndex++;
      }
    }
  }

  // Fallback: If chapter splitting didn't yield clean chapters, split by word count chunks (~900 words per section)
  if (chapters.length === 0) {
    const allParagraphs = cleanText
      .split(/\r?\n\r?\n+/)
      .map(p => p.replace(/\r?\n/g, " ").replace(/\s{2,}/g, " ").trim())
      .filter(Boolean);

    const paragraphsPerSection = 10;
    let sectionNum = 1;

    for (let i = 0; i < allParagraphs.length; i += paragraphsPerSection) {
      const chunk = allParagraphs.slice(i, i + paragraphsPerSection);
      if (chunk.length > 0) {
        chapters.push({
          id: sectionNum,
          title: sectionNum === 1 ? `Opening Section â€” ${bookTitle}` : `Section ${sectionNum}`,
          paragraphs: chunk,
        });
        sectionNum++;
      }
    }
  }

  return chapters;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  const db = await getDatabase();
  const [book] = await getDiscoveryBooks(eq(works.slug, slug), db);
  if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });
  const gutenbergId = await getGutenbergId(book.id, db);
  const { title, description, curatorNote, authorBio } = book;
  const bookMeta = {
    slug, title, description, curatorNote, authorBio, subtitle: book.subtitle, authorName: book.authorName,
    coverUrl: book.coverUrl, year: book.year ?? 0, pages: book.pages,
    genre: book.genre, audienceLevel: book.audienceLevel,
  };
  let chapters: ReaderChapter[] = [];
  let source: "gutenberg" | "curated" = "curated";

  const cached = gutenbergId && cache.get(gutenbergId);
  if (cached) {
    chapters = cached;
    source = "gutenberg";
  } else if (gutenbergId) {
    for (const origin of ["https://www.gutenberg.org", "https://gutenberg.pglaf.org"]) {
      try {
        const res = await fetch(`${origin}/cache/epub/${gutenbergId}/pg${gutenbergId}.txt`, {
          signal: AbortSignal.timeout(6000), cache: "no-store",
        });
        if (!res.ok || res.headers.get("content-type")?.includes("text/html")) continue;
        const rawText = await res.text();
        if (!rawText.trim() || /^\s*<(?:!doctype|html)/i.test(rawText)) continue;
        const text = selectWork(cleanGutenbergText(rawText), gutenbergId);
        if (!text) continue;
        chapters = parseTextIntoChapters(text, title);
        if (chapters.length) {
          source = "gutenberg";
          break;
        }
      } catch (err) {
        console.warn(`[Reader API] Could not fetch edition ${gutenbergId} from ${origin}`, err);
      }
    }
  }

  if (gutenbergId && chapters.length === 0) {
    return NextResponse.json({ error: "The full text could not be loaded. Please try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  if (chapters.length === 0) {
    chapters = [{
      id: 1,
      title: "About this book",
      subtitle: "Editorial notes Â· Full text unavailable",
      paragraphs: [description, curatorNote, authorBio].filter(Boolean),
    }];
  }

  const responseData: ReaderResponse = {
    book: bookMeta,
    totalChapters: chapters.length,
    chapters,
    source,
  };

  // Cache in-memory
  if (source === "gutenberg" && gutenbergId && !cached) cache.set(gutenbergId, chapters);

  return NextResponse.json(responseData, { headers: { "Cache-Control": "no-store" } });
}
