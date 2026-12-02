import Link from 'next/link';
import { ArrowRight, Compass, Layers, Sparkles } from 'lucide-react';
import type { SearchResultBook } from '@/lib/catalog/search';
import type { SimilarBookMatch } from '@/lib/recommend/engine';

const TRENDING_TOPICS = [
  { label: 'Sherlock Holmes', q: 'Sherlock' },
  { label: 'Time Travel', q: 'Time Machine' },
  { label: 'Stoicism', q: 'Meditations' },
  { label: 'Gothic Horror', q: 'Dracula' },
  { label: 'Classic Romance', q: 'Pride and Prejudice' },
  { label: 'Dystopian Sci-Fi', q: 'H.G. Wells' },
];

interface Props {
  navQuery: string;
  totalResults: number;
  loading: boolean;
  liveResults: SearchResultBook[];
  liveRecommendations: SimilarBookMatch[];
  handleSearchSubmit: () => void;
  handleSelectTopic: (query: string) => void;
  closeAction: () => void;
}

export function NavbarSearchResults({ navQuery, totalResults, loading, liveResults, liveRecommendations,
  handleSearchSubmit, handleSelectTopic, closeAction }: Props) {
  if (navQuery.trim()) {
    return (
      <div className="divide-y divide-[#E5DDD0]">
        {/* Results Section */}
        <div className="p-3">
          <div className="flex items-center justify-between px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
            <span>
              {navQuery.trim().length === 1
                ? `Books Starting With "${navQuery.trim().toUpperCase()}" (${totalResults})`
                : `Books Matching "${navQuery.trim()}" (${totalResults})`}
            </span>
            {loading && <span className="text-teal-600 lowercase font-normal">searching...</span>}
          </div>

          {liveResults.length > 0 ? (
            <div className="space-y-1">
              {liveResults.map((book) => (
                <Link
                  key={book.slug}
                  href={`/book/${book.slug}`}
                  onClick={closeAction}
                  className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-[#FAF7F2] active:bg-[#F2ECE1] border border-transparent hover:border-[#E5DDD0] transition-colors group"
                >
                  <img
                    src={book.coverUrl}
                    alt={book.title}
                    className="h-12 w-8.5 rounded object-cover flex-none bg-stone-100 shadow-xs"
                    loading="lazy"
                  />
                  <div className="flex-1 min-w-0">
                    <h4 className="font-serif font-bold text-sm text-stone-900 group-hover:text-teal-700 truncate">
                      {book.title}
                    </h4>
                    <p className="text-xs text-stone-500 truncate mt-0.5">
                      {book.authorName} · {book.firstPublishYear || 'Classic'}
                    </p>
                  </div>
                  <span className="flex-none text-[10px] font-semibold text-stone-600 bg-[#EFE9DF] px-2 py-0.5 rounded border border-[#DDD5C7]">
                    {book.genreBadge}
                  </span>
                </Link>
              ))}
            </div>
          ) : !loading ? (
            <div className="p-4 text-center text-xs text-stone-500">
              No direct title matches for &quot;{navQuery}&quot;. Check recommendations below!
            </div>
          ) : null}
        </div>

        {/* Recommendations Section */}
        {liveRecommendations.length > 0 && (
          <div className="p-3 bg-[#F7F3EB]">
            <div className="flex items-center gap-1.5 px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-teal-800">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              <span>Recommended Companions</span>
            </div>

            <div className="space-y-1">
              {liveRecommendations.slice(0, 3).map((reco) => (
                <Link
                  key={reco.slug}
                  href={`/book/${reco.slug}`}
                  onClick={closeAction}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-[#EDE7DD] active:bg-[#E2DBCF] border border-transparent hover:border-teal-700/20 transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={reco.coverUrl}
                      alt={reco.title}
                      className="h-10 w-7 rounded object-cover flex-none bg-stone-100 shadow-xs"
                      loading="lazy"
                    />
                    <div className="min-w-0">
                      <h5 className="font-serif font-bold text-xs text-stone-900 group-hover:text-teal-800 truncate">
                        {reco.title}
                      </h5>
                      <p className="text-[10px] text-teal-700 truncate">
                        {reco.reason}
                      </p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* See all results CTA */}
        <div className="p-3 bg-[#F1ECE3]">
          <button
            type="button"
            onClick={() => handleSearchSubmit()}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold text-teal-800 hover:text-teal-900 bg-teal-700/10 hover:bg-teal-700/20 active:bg-teal-700/30 border border-teal-700/30 transition-all cursor-pointer"
          >
            <span>Explore all {totalResults} catalog matches for &quot;{navQuery}&quot;</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-2.5">
        <Compass className="h-3.5 w-3.5 text-teal-700" />
        <span>Popular Searches &amp; Curated Genres</span>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {TRENDING_TOPICS.map((topic) => (
          <button
            key={topic.label}
            type="button"
            onClick={() => handleSelectTopic(topic.q)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EFE9DF] hover:bg-teal-700/10 active:bg-teal-700/20 border border-[#DDD5C7] hover:border-teal-700/30 text-stone-700 hover:text-teal-800 transition-all cursor-pointer"
          >
            {topic.label}
          </button>
        ))}
      </div>

      <div className="pt-3 border-t border-[#E5DDD0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-stone-500">
        <span className="flex items-center gap-1">
          <Layers className="h-3.5 w-3.5 text-teal-700" />
          <span>Browse the library catalog</span>
        </span>
        <button
          type="button"
          onClick={() => handleSearchSubmit()}
          className="font-semibold text-teal-800 hover:underline cursor-pointer text-left sm:text-right"
        >
          Open Full Catalog Search →
        </button>
      </div>
    </div>
  );
}
