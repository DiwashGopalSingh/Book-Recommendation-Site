'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  Search,
  Bookmark,
  LogOut,
  KeyRound,
  Sparkles,
  ArrowLeft,
  X,
  Loader2,
} from 'lucide-react';
import { loadCurrentUser, logoutUser, UserProfile } from '@/lib/auth';
import { SearchResultBook } from '@/lib/catalog/search';
import { SimilarBookMatch } from '@/lib/recommend/engine';
import { NavbarSearchResults } from './NavbarSearchResults';
import MyShelfModal from './MyShelfModal';

interface NavbarProps {
  onOpenAuth?: () => void;
  onOpenPreferences?: () => void;
  savedCount: number;
}

export function Navbar({ onOpenAuth, onOpenPreferences, savedCount }: NavbarProps) {
  const router = useRouter();
  const [navQuery, setNavQuery] = useState('');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const [isShelfModalOpen, setIsShelfModalOpen] = useState(false);
  const [shelfCount, setShelfCount] = useState(savedCount);
  const [loading, setLoading] = useState(false);
  const [liveResults, setLiveResults] = useState<SearchResultBook[]>([]);
  const [liveRecommendations, setLiveRecommendations] = useState<SimilarBookMatch[]>([]);
  const [totalResults, setTotalResults] = useState(0);

  useEffect(() => {
    setShelfCount(savedCount);
  }, [savedCount]);

  // Fetch real-time shelf count and listen for cross-component shelf changes
  useEffect(() => {
    let isMounted = true;
    const loadRealShelfCount = async () => {
      try {
        const res = await fetch('/api/shelves');
        if (res.ok) {
          const data = await res.json();
          if (isMounted && typeof data.totalShelved === 'number') {
            setShelfCount(data.totalShelved);
          }
        }
      } catch (err) {
        // silent fallback
      }
    };

    loadRealShelfCount();

    const handleShelfUpdated = (e: Event) => {
      const customEvt = e as CustomEvent;
      if (typeof customEvt?.detail?.count === 'number') {
        setShelfCount(customEvt.detail.count);
      } else {
        loadRealShelfCount();
      }
    };

    window.addEventListener('shelf-updated', handleShelfUpdated);
    return () => {
      isMounted = false;
      window.removeEventListener('shelf-updated', handleShelfUpdated);
    };
  }, []);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadCurrentUser().then(setUser).catch(() => setUser(null));
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Live debounced search & recommendation fetch
  useEffect(() => {
    const trimmed = navQuery.trim();
    if (!trimmed) {
      setLiveResults([]);
      setLiveRecommendations([]);
      setTotalResults(0);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timeoutId = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}&limit=5`);
        if (res.ok) {
          const data = await res.json();
          setLiveResults(data.books || []);
          setLiveRecommendations(data.recommendations || []);
          setTotalResults(data.total || 0);
          setIsOpen(true);
        }
      } catch (err) {
        console.error('Navbar live search error:', err);
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => clearTimeout(timeoutId);
  }, [navQuery]);

  // Prevent background scroll when mobile search overlay is open
  useEffect(() => {
    if (isMobileSearchOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileSearchOpen]);

  // Close search overlay on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setIsMobileSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsOpen(false);
    setIsMobileSearchOpen(false);
    if (navQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(navQuery.trim())}`);
    } else {
      router.push('/search');
    }
  };

  const handleSelectTopic = (q: string) => {
    setNavQuery(q);
    setIsOpen(false);
    setIsMobileSearchOpen(false);
    router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  const handleLogout = async () => {
    await logoutUser();
    setUser(null);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('library_active_session');
      window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user: null } }));
    }
    router.push('/');
  };

  const searchProps = { navQuery, totalResults, loading, liveResults, liveRecommendations,
    handleSearchSubmit, handleSelectTopic };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#E5DDD0] bg-[#FAF7F2]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3 group flex-none">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700/10 border border-teal-700/20 text-teal-700 group-hover:scale-105 transition-transform">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <span className="font-serif text-lg font-bold tracking-tight text-stone-900 group-hover:text-teal-700 transition-colors">
              Padhante
            </span>
            <span className="hidden sm:inline-block ml-1.5 text-[10px] font-bold uppercase tracking-wider text-teal-800 bg-teal-700/10 border border-teal-700/20 px-1.5 py-0.5 rounded">
              Community
            </span>
          </div>
        </Link>

        {/* Desktop Live Search Bar (hidden on phone, visible on md+) */}
        <div ref={containerRef} className="hidden md:block relative flex-1 max-w-lg mx-6">
          <form onSubmit={handleSearchSubmit} className="relative w-full">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 pointer-events-none" />
              <input
                type="text"
                value={navQuery}
                onFocus={() => {
                  setIsFocused(true);
                  setIsOpen(true);
                }}
                onChange={(e) => setNavQuery(e.target.value)}
                placeholder="Search classics, authors, philosophy, horror..."
                className="w-full h-10 pl-10 pr-9 rounded-xl bg-white/95 border border-[#E5DDD0] text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-teal-700/25 focus:border-teal-700 transition-all shadow-xs"
              />
              {loading ? (
                <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-teal-700 animate-spin" />
              ) : navQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setNavQuery('');
                    setLiveResults([]);
                    setLiveRecommendations([]);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 p-0.5 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </form>

          {/* Autocomplete & Recommendation Overlay Dropdown */}
          {isOpen && (
            <div className="absolute top-full left-0 right-0 mt-2 z-50 rounded-2xl border border-[#E5DDD0] bg-white/95 backdrop-blur-2xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 max-h-[75vh] overflow-y-auto">
              <NavbarSearchResults {...searchProps} closeAction={() => setIsOpen(false)} />
            </div>
          )}
        </div>

        {/* User Actions & Mobile Search Trigger */}
        <div className="flex items-center gap-2 sm:gap-3 flex-none ml-auto md:ml-0">
          {/* Mobile Search Button (< md) */}
          <button
            type="button"
            onClick={() => {
              setIsMobileSearchOpen(true);
              setIsOpen(true);
              setTimeout(() => {
                mobileInputRef.current?.focus();
              }, 60);
            }}
            className="md:hidden flex items-center justify-center h-9 w-9 rounded-lg border border-[#E5DDD0] bg-white text-stone-700 hover:text-teal-800 hover:border-teal-700/40 transition-all shadow-xs active:scale-95 cursor-pointer"
            aria-label="Search catalog"
            title="Search books, authors, genres"
          >
            <Search className="h-4 w-4 text-teal-700" />
          </button>

          {/* Shelves indicator (Opens My Shelf Modal) */}
          <button
            type="button"
            onClick={() => setIsShelfModalOpen(true)}
            className="flex items-center gap-1.5 text-xs text-stone-700 px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#E5DDD0] bg-white hover:border-teal-700 hover:bg-[#FAF7F2] transition-all cursor-pointer shadow-xs"
            title="Open My Reading Shelf"
          >
            <Bookmark className="h-3.5 w-3.5 text-teal-700" />
            <span className="hidden sm:inline font-medium">My Shelf:</span>
            <span className="font-bold text-stone-900">{shelfCount}</span>
          </button>

          {/* Preferences / Taste Profile */}
          {onOpenPreferences && (
            <button
              type="button"
              onClick={onOpenPreferences}
              className="flex items-center justify-center h-9 w-9 sm:w-auto sm:h-auto sm:gap-1.5 text-xs text-stone-700 px-2 sm:px-3 py-1.5 rounded-lg border border-[#E5DDD0] bg-white hover:border-amber-600 hover:bg-amber-50/60 transition-all cursor-pointer shadow-xs"
              title="Customize My Reading Preferences & Interests"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              <span className="hidden md:inline font-medium">Interests</span>
            </button>
          )}

          {user ? (
            /* Logged-In User Profile & Sign Out */
            <div className="flex items-center gap-1.5 sm:gap-2">
                <Link href="/forgot-password?manage=1" title="Manage password recovery" aria-label="Manage password recovery"
                  className="flex items-center gap-2 rounded-lg bg-teal-700/10 border border-teal-700/20 px-2 sm:px-3 py-1.5 text-xs text-teal-800 hover:bg-teal-100">
                  <KeyRound className="h-4 w-4" />
                  <span className="hidden sm:inline font-semibold">{user.name}</span>
                </Link>
              <button
                onClick={handleLogout}
                title="Sign Out of Library"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5DDD0] bg-white px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-stone-700 hover:text-red-700 hover:border-red-300 hover:bg-red-50 transition-all cursor-pointer shadow-xs"
              >
                <LogOut className="h-3.5 w-3.5 text-red-600" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            /* Unauthenticated -> Go to Login Page */
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-all"
            >
              <span>Sign In</span>
            </Link>
          )}
        </div>
      </div>

      {/* Mobile Full-Screen Search Modal */}
      {isMobileSearchOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-[#FAF7F2] flex flex-col animate-in fade-in duration-150">
          {/* Mobile Search Header */}
          <div className="flex items-center gap-2 px-3 py-2.5 border-b border-[#E5DDD0] bg-white shadow-xs">
            <button
              type="button"
              onClick={() => {
                setIsMobileSearchOpen(false);
                setIsOpen(false);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 active:scale-95 transition-all cursor-pointer flex-none"
              aria-label="Close search"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            <form onSubmit={handleSearchSubmit} className="relative flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 pointer-events-none" />
                <input
                  ref={mobileInputRef}
                  type="text"
                  value={navQuery}
                  onChange={(e) => setNavQuery(e.target.value)}
                  placeholder="Search books, authors, genres..."
                  className="w-full h-10 pl-9 pr-9 rounded-xl bg-stone-100/90 border border-transparent text-base text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/30 focus:border-teal-700 transition-all"
                  autoFocus
                />
                {loading ? (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-teal-700 animate-spin" />
                ) : navQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setNavQuery('');
                      setLiveResults([]);
                      setLiveRecommendations([]);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 p-1 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </form>
          </div>

          {/* Mobile Search Results (Scrollable body) */}
          <div className="flex-1 overflow-y-auto pb-12">
            <NavbarSearchResults {...searchProps} closeAction={() => {
              setIsMobileSearchOpen(false);
              setIsOpen(false);
            }} />
          </div>
        </div>
      )}

      {/* Interactive My Shelf Modal */}
      <MyShelfModal
        isOpen={isShelfModalOpen}
        onClose={() => setIsShelfModalOpen(false)}
        onShelfUpdated={setShelfCount}
      />
    </header>
  );
}
