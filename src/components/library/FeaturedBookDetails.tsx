import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { Star, Bookmark, BookOpen } from 'lucide-react';
import type { FeaturedBook } from './CoverflowHero';

interface Props {
  currentBook: FeaturedBook;
  shelf?: string;
  onShelfChange: (id: string, shelf: 'reading' | 'want_to_read') => void;
}

export function FeaturedBookDetails({ currentBook, shelf, onShelfChange }: Props) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={currentBook.id}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.25 }}
        className="mt-6 w-full max-w-2xl rounded-2xl border border-[#E5DDD0] bg-white/95 p-5 sm:p-6 backdrop-blur-xl shadow-xl text-center text-stone-900"
      >
        {/* Reason Tag */}
        <div className="inline-block text-xs font-bold text-amber-900 bg-amber-100/90 border border-amber-300/80 px-3 py-1 rounded-full mb-2.5 shadow-xs">
          ★ {currentBook.featuredReason}
        </div>

        {/* Title & Author */}
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
          {currentBook.title}
        </h2>
        <p className="text-sm font-semibold text-teal-700 mt-1">
          by {currentBook.author} ({currentBook.year})
        </p>

        <p className="text-xs sm:text-sm text-stone-600 mt-2.5 line-clamp-2 max-w-lg mx-auto leading-relaxed">
          {currentBook.description}
        </p>

        {/* Meta Stats Row */}
        <div className="mt-4 pt-3 border-t border-[#EAE3D6] flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-xs text-stone-500">
          <div className="flex items-center gap-1">
            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            <span className="font-bold text-stone-900">{currentBook.rating}</span>
            <span>({currentBook.ratingCount} reviews)</span>
          </div>
          <div>·</div>
          <div>{currentBook.pages} pages</div>
          <div>·</div>
          <div className="capitalize">{currentBook.genre}</div>
        </div>

        {/* Action Buttons: Shelves Tracker & Read Free */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            aria-pressed={shelf === 'want_to_read'}
            onClick={() => onShelfChange(currentBook.id, 'want_to_read')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
              shelf === 'want_to_read'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'border border-[#DDD5C7] bg-[#F3EDE3] text-stone-800 hover:bg-[#EAE2D6]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            Want to Read
          </button>

          <button
            type="button"
            aria-pressed={shelf === 'reading'}
            onClick={() => onShelfChange(currentBook.id, 'reading')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
              shelf === 'reading'
                ? 'bg-indigo-700 text-white shadow-sm'
                : 'border border-[#DDD5C7] bg-[#F3EDE3] text-stone-800 hover:bg-[#EAE2D6]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            {shelf === 'reading' ? 'Currently Reading' : 'Reading'}
          </button>

          <Link
            href={`/book/${currentBook.id}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-stone-800 bg-[#F3EDE3] hover:bg-[#EAE2D6] border border-[#DDD5C7] transition-all"
          >
            Book Details
          </Link>

          <a
            href={currentBook.readUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-teal-700 to-emerald-700 hover:brightness-105 shadow-sm transition-all"
          >
            Open reader &rarr;
          </a>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
