export interface CatalogBook {
  slug: string;
  title: string;
  subtitle?: string;
  authorName: string;
  authorSlug: string;
  authorBio: string;
  year: number;
  language: string;
  pages: number;
  subjects: string[];
  audienceLevel: 'children' | 'teen' | 'adult' | 'all';
  coverUrl: string;
  description: string;
  curatorNote: string;
  genre: string;
  genreSlug: string;
  genreBadge: string;
  gutenbergId?: string;
  openLibraryWorkId?: string;
}

export interface GenreDefinition {
  slug: string;
  name: string;
  badge: string;
  filterLabel?: string;
  subtitle: string;
}

export const CATALOG_GENRES: GenreDefinition[] = [
  {
    "slug": "mystery-crime",
    "name": "Mystery, Detective & Crime",
    "badge": "Mystery & Crime",
    "subtitle": "Brilliant sleuths, labyrinthine whodunits, and chilling criminal masterminds"
  },
  {
    "slug": "sci-fi",
    "filterLabel": "Science Fiction",
    "name": "Science Fiction & Speculative Fiction",
    "badge": "Sci-Fi",
    "subtitle": "Cosmic odysseys, visionary technology, time paradoxes, and alien worlds"
  },
  {
    "slug": "philosophy",
    "filterLabel": "Philosophy & Ethics",
    "name": "Philosophy, Ethics & Wisdom",
    "badge": "Philosophy",
    "subtitle": "Foundational ethics, Stoic discipline, existential inquiries, and ancient wisdom"
  },
  {
    "slug": "adventure",
    "name": "Epic Adventure & Sea Voyages",
    "badge": "Adventure",
    "subtitle": "Treasure expeditions, perilous voyages, uncharted wilderness, and heroic quests"
  },
  {
    "slug": "gothic-horror",
    "name": "Gothic, Horror & Supernatural Chills",
    "badge": "Gothic & Horror",
    "subtitle": "Cursed ancestral manors, psychological nightmares, and cosmic dread"
  },
  {
    "slug": "romance-society",
    "filterLabel": "Romance & Society",
    "name": "Romance, Society & Manners",
    "badge": "Romance",
    "subtitle": "Sparkling drawing-room wit, passionate devotion, and piercing social satire"
  },
  {
    "slug": "history-biography",
    "name": "Historical Chronicles & Memoirs",
    "badge": "History & Life",
    "subtitle": "Eyewitness historical accounts, landmark autobiographies, and transformative eras"
  },
  {
    "slug": "childrens-ya",
    "name": "Children's & Young Adult Classics",
    "badge": "Children's & YA",
    "subtitle": "Enchanted wonderlands, childhood friendships, and timeless coming-of-age tales"
  },
  {
    "slug": "poetry-verse",
    "name": "Poetry, Epics & Classical Verse",
    "badge": "Poetry & Epics",
    "subtitle": "Monumental heroic epics, lyrical meditations, and impassioned poetic reflections"
  },
  {
    "slug": "wit-satire",
    "name": "Wit, Satire & Timeless Comedy",
    "badge": "Wit & Satire",
    "subtitle": "Pungent social parodies, sparkling comedies of errors, and joyous humor"
  }
];

// Shared search URLs use display labels. Resolve those, shelf names and badges
// to the same stable IDs that the homepage uses to group books.
export const GENRE_FILTERS = CATALOG_GENRES.map(({ slug, name, badge, filterLabel = badge }) => ({
  slug,
  label: filterLabel,
  aliases: [slug, name, badge, filterLabel].map(value => value.toLowerCase()),
}));

export function resolveSubject(value?: string | null) {
  const key = value?.trim().toLowerCase();
  if (!key || key === "all" || key === "all subjects") return { genre: undefined, topic: "" };
  const genre = GENRE_FILTERS.find(filter => filter.aliases.includes(key));
  return { genre, topic: genre ? "" : key };
}
