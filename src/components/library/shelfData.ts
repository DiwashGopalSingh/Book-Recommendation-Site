import type { BookItem } from './BookShelfCarousel';

export interface GenreShelfData {
  slug: string;
  title: string;
  badge: string;
  subtitle: string;
  books: BookItem[];
}

