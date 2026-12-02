import { eq } from "drizzle-orm";
import { getDatabase, recommendationDismissals } from "@/lib/db";
import { getDiscoveryBooks } from "@/lib/catalog/discovery";
import { NextRequest, NextResponse } from "next/server";
import { getSimilarBooks, getPersonalizedRecommendations } from "@/lib/recommend/engine";
import { getAllShelvedBooks } from "@/lib/catalog/shelfStore";
import { sessionReader } from "@/lib/session";

async function personalized(req: NextRequest, limit: number, preferences?: Parameters<typeof getPersonalizedRecommendations>[2], guestSlugs: string[] = []) {
  const reader = await sessionReader(req);
  const catalog = await getDiscoveryBooks();
  if (!reader) {
    const shelf = (Array.isArray(guestSlugs) ? guestSlugs : [])
      .filter(slug => typeof slug === "string")
      .map(slug => ({ slug, status: "want_to_read" as const, rating: null }));
    return getPersonalizedRecommendations(shelf, limit, preferences, catalog);
  }
  const db = await getDatabase();
  const [shelf, dismissals] = await Promise.all([
    getAllShelvedBooks(reader.id),
    db.select({ id: recommendationDismissals.workId }).from(recommendationDismissals)
      .where(eq(recommendationDismissals.userId, reader.id)),
  ]);
  const hidden = new Set(dismissals.map(row => row.id));
  return getPersonalizedRecommendations(shelf, limit, reader.preferences ?? preferences, catalog.filter(book => !hidden.has(book.id)));
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");
    const limit = parseInt(searchParams.get("limit") || "8", 10);

    // If a book slug is specified, return similar books for that specific work
    if (slug) {
      const similar = getSimilarBooks(slug, limit, await getDiscoveryBooks());
      return NextResponse.json({
        bookSlug: slug,
        similar,
      });
    }

    const reco = await personalized(req, limit);
    return NextResponse.json(reco, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("GET /api/recommendations error:", error);
    return NextResponse.json(
      { error: "Failed to generate recommendations" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { limit = 8, preferences } = body;
    const reco = await personalized(req, limit, preferences, body.shelvedSlugs);
    return NextResponse.json(reco, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("POST /api/recommendations error:", error);
    return NextResponse.json(
      { error: "Failed to process personalized recommendation request" },
      { status: 500 }
    );
  }
}

