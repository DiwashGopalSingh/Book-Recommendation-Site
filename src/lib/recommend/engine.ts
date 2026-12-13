import similaritiesData from "@/lib/catalog/book-similarities.json";
import type { ShelvedBookItem } from "@/lib/catalog/shelfStore";
import type { DiscoveryBook } from "@/lib/catalog/discovery";

export interface SimilarBookMatch {
  slug: string;
  title: string;
  authorName: string;
  authorSlug: string;
  year: number | null;
  coverUrl: string;
  genreBadge: string;
  genreSlug: string;
  audienceLevel: string;
  score: number;
  reason: string;
  sharedSubjects: string[];
}

export interface RecommendationResponse {
  isColdStart: boolean;
  explanationNote: string;
  recommendations: (SimilarBookMatch & { sourceShelvedTitle?: string })[];
}


const similarityWeights = new Map<string, { slug: string; score: number }[]>(Object.entries(similaritiesData));

export function getSimilarBooks(slug: string, limit = 8, catalog: DiscoveryBook[]): SimilarBookMatch[] {
  const available = new Map(catalog.map(book => [book.slug, book]));
  const target = available.get(slug);
  if (!target || !(limit > 0)) return [];
  available.delete(slug);
  const targetSubjects = new Set(target.subjects.map(s => s.toLowerCase()));

  const match = (candidate: DiscoveryBook, weight?: number): SimilarBookMatch => {
    const shared = candidate.subjects.filter(s => targetSubjects.has(s.toLowerCase()));
    const sameAuthor = target.authorSlug && candidate.authorSlug === target.authorSlug;
    const sameGenre = target.genreSlug && candidate.genreSlug === target.genreSlug;
    const score = weight ?? (shared.length * 2 + (sameGenre ? 2 : 0) + (sameAuthor ? 3 : 0)) / 10;
    let reason = sameGenre ? `Shared genre in ${candidate.genreBadge}` : "Related library title";
    if (sameAuthor) reason = `Same author (${candidate.authorName})`;
    else if (shared.length) reason = `Shared themes: ${shared.slice(0, 2).join(", ")}`;
    return {
      slug: candidate.slug, title: candidate.title, authorName: candidate.authorName,
      authorSlug: candidate.authorSlug, year: candidate.year, coverUrl: candidate.coverUrl,
      genreBadge: candidate.genreBadge, genreSlug: candidate.genreSlug,
      audienceLevel: candidate.audienceLevel, score: Math.min(1, score), reason, sharedSubjects: shared,
    };
  };

  // Preserve the graph's ranking while respecting the currently published catalog.
  const ranked: SimilarBookMatch[] = [];
  for (const neighbor of similarityWeights.get(slug) ?? []) {
    const candidate = available.get(neighbor.slug);
    if (!candidate) continue;
    ranked.push(match(candidate, neighbor.score));
    available.delete(neighbor.slug);
    if (ranked.length >= limit) return ranked;
  }

  // Metadata uses a different scoring scale. Only use it to fill remaining slots.
  const fallback = Array.from(available.values(), book => match(book))
    .filter(book => book.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked.concat(fallback.slice(0, limit - ranked.length));
}

/**
 * 2. Get Personalized Recommendations based on a user's shelved/rated books.
 * Transparent explanation generated for every recommendation.
 */
export interface UserPreferencesInput {
  genres?: string[];
  interests?: string[];
  readingGoal?: string;
}

type ShelfSignal = Pick<ShelvedBookItem, "slug" | "status" | "rating">;

const statusWeight = { want_to_read: 0.25, reading: 0.5, read: 1, did_not_finish: -1 };

function shelfWeight({ status, rating }: ShelfSignal) {
  // A rating is explicit feedback. Three stars are neutral, so status breaks the tie.
  return rating == null ? statusWeight[status] : (rating - 3) + 0.25 * statusWeight[status];
}

export function getPersonalizedRecommendations(
  shelf: ShelfSignal[] = [],
  limit = 8,
  preferences: UserPreferencesInput | undefined,
  catalog: DiscoveryBook[]
): RecommendationResponse {
  const hasShelved = shelf.length > 0;
  const hasPreferences = Boolean(
    preferences &&
      ((preferences.genres && preferences.genres.length > 0) ||
        (preferences.interests && preferences.interests.length > 0))
  );

  // If neither shelved books nor preferences are present, return curated cold-start landmark picks
  if (!hasShelved && !hasPreferences) {
    const coldStartSlugs = [
      "the-hound-of-the-baskervilles",
      "the-time-machine",
      "meditations",
      "moby-dick",
      "dracula",
      "pride-and-prejudice",
      "the-republic",
      "the-picture-of-dorian-gray"
    ];

    const coldStartBooks: SimilarBookMatch[] = coldStartSlugs
      .map((slug) => catalog.find((b) => b.slug === slug))
      .filter((b): b is DiscoveryBook => Boolean(b))
      .concat(catalog.filter(book => !coldStartSlugs.includes(book.slug)))
      .slice(0, limit)
      .map((b) => ({
        slug: b.slug,
        title: b.title,
        authorName: b.authorName,
        authorSlug: b.authorSlug,
        year: b.year,
        coverUrl: b.coverUrl,
        genreBadge: b.genreBadge,
        genreSlug: b.genreSlug,
        audienceLevel: b.audienceLevel,
        score: 0,
        reason: "Curated library classic to start your taste profile",
        sharedSubjects: b.subjects.slice(0, 2),
      }));

    return {
      isColdStart: true,
      explanationNote:
        "Curated starter landmarks across 10 genres. Complete your reading preferences or add books to your private shelf to unlock tailored recommendations.",
      recommendations: coldStartBooks.slice(0, limit),
    };
  }

  const shelfBySlug = new Map(shelf.map(entry => [entry.slug, entry]));
  const userBooks = catalog.flatMap(book => {
    const entry = shelfBySlug.get(book.slug);
    return entry ? [{ book, weight: shelfWeight(entry), subjects: new Set(book.subjects.map(s => s.toLowerCase().trim())) }] : [];
  });
  const explicitGenres = new Set(preferences?.genres || []);
  const explicitInterests = (preferences?.interests || []).map(i => i.toLowerCase().trim());
  const neutralBooks: DiscoveryBook[] = [];

  // Score candidate books that the user has NOT yet shelved
  const candidateScores: (SimilarBookMatch & { sourceShelvedTitle?: string })[] = [];

  for (const candidate of catalog) {
    if (shelfBySlug.has(candidate.slug)) continue; // Filter out already shelved books

    let score = 0;
    let explicitInterestMatch: string | null = null;
    let matchingSubjects: string[] = [];

    // Explicit Genre affinity
    const isExplicitGenre = explicitGenres.has(candidate.genreSlug);
    if (isExplicitGenre) {
      score += 2.2;
    }

    // Explicit Interest keywords affinity (against title, subjects, curator note)
    const bookSearchText = [
      candidate.title,
      candidate.curatorNote,
      candidate.description,
      ...candidate.subjects,
    ].join(' ').toLowerCase();

    for (const rawInterest of explicitInterests) {
      const interestTokens = rawInterest
        .split(/[\s,&/-]+/)
        .filter((tok) => tok.length > 3 && !['with', 'that', 'from'].includes(tok));
      
      const tokenMatches = interestTokens.filter((tok) => bookSearchText.includes(tok));
      if (tokenMatches.length >= 1) {
        score += 1.4 * (tokenMatches.length / interestTokens.length);
        if (!explicitInterestMatch) {
          explicitInterestMatch = rawInterest;
        }
      }
    }

    // Apply the same signed weight to every similarity signal from a shelf entry.
    let bestSourceBook: DiscoveryBook | undefined;
    let bestContribution = 0;
    for (const { book, weight, subjects } of userBooks) {
      const shared = candidate.subjects.filter(s => subjects.has(s.toLowerCase().trim()));
      const sameAuthor = candidate.authorSlug && candidate.authorSlug === book.authorSlug;
      const sameGenre = candidate.genreSlug && candidate.genreSlug === book.genreSlug;
      const neighbor = similarityWeights.get(book.slug)?.find(item => item.slug === candidate.slug);
      const affinity = (sameAuthor ? 1 : 0) + (sameGenre ? 0.48 : 0) + shared.length * 0.25 + (neighbor?.score ?? 0) * 1.5;
      const contribution = weight * affinity;
      score += contribution;
      if (contribution > bestContribution) {
        bestContribution = contribution;
        bestSourceBook = book;
        matchingSubjects = shared;
      }
    }

    if (score === 0) neutralBooks.push(candidate);
    if (score > 0) {
      let reason = "";
      if (explicitInterestMatch) {
        const titleCaseInterest = explicitInterestMatch
          .split(' ')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
        reason = `Matches your interest in "${titleCaseInterest}"`;
      } else if (isExplicitGenre) {
        reason = `Selected from your chosen genre: ${candidate.genreBadge}`;
      } else if (bestSourceBook) {
        reason = `Because you shelved "${bestSourceBook.title}"`;
      } else {
        reason = `Recommended for your ${candidate.genreBadge} taste profile`;
      }

      candidateScores.push({
        slug: candidate.slug,
        title: candidate.title,
        authorName: candidate.authorName,
        authorSlug: candidate.authorSlug,
        year: candidate.year,
        coverUrl: candidate.coverUrl,
        genreBadge: candidate.genreBadge,
        genreSlug: candidate.genreSlug,
        audienceLevel: candidate.audienceLevel,
        score,
        reason,
        sharedSubjects: matchingSubjects.slice(0, 3),
        sourceShelvedTitle: bestSourceBook?.title,
      });
    }
  }

  // Sort descending by calculated score
  candidateScores.sort((a, b) => b.score - a.score);

  const topRecommendations = candidateScores.slice(0, limit);
  if (hasShelved && topRecommendations.length === 0 && limit > 0) {
    const starter = getPersonalizedRecommendations([], limit, undefined, neutralBooks);
    return { ...starter, isColdStart: false, explanationNote: "Your shelf has no matching titles yet. Here are curated picks to explore." };
  }

  // Craft explanation note
  let explanationNote = "";
  if (hasPreferences && preferences?.genres && preferences.genres.length > 0) {
    const genreNames = preferences.genres
      .map((gSlug) => {
        const found = catalog.find((b) => b.genreSlug === gSlug);
        return found ? found.genreBadge : gSlug;
      })
      .slice(0, 3);

    explanationNote = `Curated for your selected preferences & interests (${genreNames.join(', ')})${
      hasShelved ? ` combined with ${userBooks.length} shelved titles` : ''
    }.`;
  } else if (hasShelved) {
    explanationNote = `Personalized for you based on ${userBooks.length} book${
      userBooks.length > 1 ? "s" : ""
    } on your private shelves.`;
  } else {
    explanationNote = `Curated library recommendations based on your preferences.`;
  }

  return {
    isColdStart: false,
    explanationNote,
    recommendations: topRecommendations,
  };
}
