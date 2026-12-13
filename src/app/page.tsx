'use client';

import { ReadingGoal } from "@/components/library/ReadingGoal";
import { ContinueReading } from "@/components/library/ContinueReading";
import type { GenreShelfData } from '@/components/library/shelfData';
import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { SaveRecoveryCode } from '@/components/auth/RecoveryCard';
import { Navbar, CoverflowHero, ShelfSection, type FeaturedBook, PersonalizedRecommendationsSection } from '@/components/library';
import { AuthTabs, PreferencesOnboardingModal } from '@/components/auth';
import {
  loadCurrentUser,
  signInUser,
  signUpUser,
  UserProfile,
  UserPreferences,
} from '@/lib/auth';
import {
  BookOpen,
  ShieldCheck,
  Sparkles,
  Lock,
  Layers,
  Compass,
  CheckCircle2,
} from 'lucide-react';

export default function CommunityLibraryPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [genreShelves, setGenreShelves] = useState<GenreShelfData[]>([]);
  const [featuredBooks, setFeaturedBooks] = useState<FeaturedBook[]>([]);
  const [catalogError, setCatalogError] = useState(false);
  useEffect(() => {
    if (!currentUser) return;
    let controller: AbortController;
    async function loadCatalog() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      setCatalogError(false);
      try {
        const response = await fetch('/api/genres', { signal });
        if (!response.ok) throw new Error('Catalog unavailable');
        const data = await response.json();
        setGenreShelves(data.shelves);
        setFeaturedBooks(data.featuredBooks);
      } catch {
        if (!signal.aborted) setCatalogError(true);
      }
    }
    void loadCatalog();
    window.addEventListener('shelf-updated', loadCatalog);
    return () => {
      window.removeEventListener('shelf-updated', loadCatalog);
      controller.abort();
    };
  }, [currentUser]);
  const [authChecked, setAuthChecked] = useState(false);
  const [shelfStatuses, setShelfStatuses] = useState<Record<string, string>>({});
  const savedBooks = useMemo(() => Object.keys(shelfStatuses), [shelfStatuses]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeGenreFilter, setActiveGenreFilter] = useState<string>('all');
  const [isPreferencesModalOpen, setIsPreferencesModalOpen] = useState(false);

  // Login form state
  const [isSignUp, setIsSignUp] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string>();

  // Check authentication on mount - opens with Login section unless actively signed in
  useEffect(() => {
    let active = true;
    loadCurrentUser().then(user => { if (active) setCurrentUser(user); })
      .catch(() => { if (active) setCurrentUser(null); })
      .finally(() => { if (active) setAuthChecked(true); });

    const handleAuthChanged = (e: Event) => {
      const customEvt = e as CustomEvent;
      if (customEvt?.detail?.user) {
        setCurrentUser(customEvt.detail.user);
      } else {
        setCurrentUser(null);
      }
    };

    window.addEventListener('auth-changed', handleAuthChanged);
    return () => { active = false; window.removeEventListener('auth-changed', handleAuthChanged); };
  }, []);

  // Load real saved shelves on mount
  useEffect(() => {
    setShelfStatuses({});
    if (!currentUser) return;
    let isMounted = true;
    let latestRequest = 0;
    const fetchShelvedBooks = async () => {
      const request = ++latestRequest;
      try {
        const res = await fetch('/api/shelves');
        if (res.ok) {
          const data = await res.json();
          if (isMounted && request === latestRequest && Array.isArray(data.shelves)) {
            setShelfStatuses(Object.fromEntries(data.shelves.map((book: { slug: string; status: string }) => [book.slug, book.status])));
          }
        }
      } catch (err) {
        console.error('Failed to load user shelves:', err);
      }
    };

    fetchShelvedBooks();

    const handleShelfUpdated = () => {
      fetchShelvedBooks();
    };

    window.addEventListener('shelf-updated', handleShelfUpdated);
    return () => {
      isMounted = false;
      window.removeEventListener('shelf-updated', handleShelfUpdated);
    };
  }, [currentUser?.email]);

  const handleInputChange = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }));
    if (authError) setAuthError(null);
  };

  const handleToggleMode = () => {
    setIsSignUp((prev) => !prev);
    setAuthError(null);
  };

  const handlePreferencesComplete = (preferences: UserPreferences) => {
    setIsPreferencesModalOpen(false);
    setCurrentUser(previous => previous && ({ ...previous, preferences }));
    setStatusMessage("Your reading preferences have been saved to your account.");
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleLoginSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (authLoading) return;
    setAuthLoading(true);
    setAuthError(null);

    if (isSignUp) {
      const result = await signUpUser(formData.name, formData.email, formData.password);
      if (result.success && result.user) {
        setRecoveryCode(result.recoveryCode);
        setFormData({ name: '', email: '', password: '' });
        setCurrentUser(result.user);
        setIsPreferencesModalOpen(true);
        setStatusMessage(`Account created! Welcome, ${result.user.name}. Let's personalize your library.`);
        setTimeout(() => setStatusMessage(null), 3000);
      } else {
        setAuthError(result.error || 'Failed to create account.');
      }
      setAuthLoading(false);
    } else {
      const result = await signInUser(formData.email, formData.password);
      if (result.success && result.user) {
        setRecoveryCode(result.recoveryCode);
        setFormData({ name: '', email: '', password: '' });
        setStatusMessage(`Welcome back, ${result.user.name}! Opening library...`);
        setCurrentUser(result.user);
        setTimeout(() => setStatusMessage(null), 3000);
      } else {
        setAuthError(result.error || 'Invalid credentials.');
      }
      setAuthLoading(false);
    }
  };

  const saveShelfStatus = async (bookId: string, newStatus: 'want_to_read' | 'reading') => {
    try {
      const res = await fetch('/api/shelves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: bookId, status: newStatus }),
      });
      if (!res.ok) throw new Error('Shelf update failed');
      const data = await res.json();
      window.dispatchEvent(new CustomEvent('shelf-updated', { detail: { count: data.totalShelved } }));
      const messages = {
        want_to_read: 'Book saved to Want to Read',
        reading: 'Book saved to Reading',
      };
      setStatusMessage(messages[newStatus]);
    } catch {
      setStatusMessage('Could not save your shelf change. Please try again.');
    }
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const showShelfMessage = (message: string) => {
    setStatusMessage(message);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  if (recoveryCode) {
    return <SaveRecoveryCode code={recoveryCode} onContinue={() => setRecoveryCode(undefined)} />;
  }

  // SSR loading skeleton
  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center text-stone-900 px-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700/10 text-teal-800 border border-teal-700/20 mb-4 animate-pulse">
          <BookOpen className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium text-stone-600">Opening library portal...</p>
      </div>
    );
  }

  // =========================================================================
  // 1. FIRST SCREEN: LOGIN SECTION (Opens with login section if not signed in)
  // =========================================================================
  if (!currentUser) {
    const signInFields = {
      header: 'Sign In to Library',
      subHeader: 'Access your private reading shelves, bookmarks, and public-domain catalog.',
      errorField: authError || undefined,
      fields: [
        {
          id: 'email',
          label: 'Email Address',
          required: true,
          placeholder: 'reader@library.community',
          type: 'email' as const,
          value: formData.email,
          onChange: handleInputChange('email'),
        },
        {
          id: 'password',
          label: 'Password',
          required: true,
          placeholder: '••••••••',
          type: 'password' as const,
          value: formData.password,
          onChange: handleInputChange('password'),
        },
      ],
      submitButton: authLoading ? 'Signing In...' : 'Sign In to Account',
      textVariantButton: "Don't have an account? Create Free Account",
    };

    const signUpFields = {
      header: 'Create Free Account',
      subHeader: 'Join the community library. 100% free, private shelves, zero tracking.',
      errorField: authError || undefined,
      fields: [
        {
          id: 'name',
          label: 'Display Name / Nickname',
          required: true,
          placeholder: 'e.g. Elizabeth Bennet',
          type: 'text' as const,
          value: formData.name,
          onChange: handleInputChange('name'),
        },
        {
          id: 'email',
          label: 'Email Address',
          required: true,
          placeholder: 'reader@library.community',
          type: 'email' as const,
          value: formData.email,
          onChange: handleInputChange('email'),
        },
        {
          id: 'password',
          label: 'Password',
          required: true,
          placeholder: '•••••••• (min 6 characters)',
          type: 'password' as const,
          value: formData.password,
          onChange: handleInputChange('password'),
        },
      ],
      submitButton: authLoading ? 'Creating Account...' : 'Create Free Account',
      textVariantButton: 'Already have an account? Sign In',
    };

    return (
      <main className="relative min-h-screen w-full bg-neutral-950 overflow-hidden">
        {/* Floating Toast Notification */}
        {statusMessage && (
          <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-neutral-900/95 px-4 py-3 text-sm text-teal-300 shadow-2xl backdrop-blur-md border border-teal-500/30 animate-in fade-in slide-in-from-bottom-3 duration-300">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Top Header */}
        <header className="absolute top-0 left-0 right-0 z-40 flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-500/20 text-teal-400 border border-teal-500/30">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <span className="font-serif text-base font-bold text-white tracking-wide">
                Padhante
              </span>
              <span className="hidden sm:inline-block ml-2 text-[10px] uppercase font-semibold text-teal-400 bg-teal-950/80 border border-teal-500/30 px-1.5 py-0.5 rounded">
                Member Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-neutral-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span className="hidden sm:inline">Tracker-Free · Private Reading Protection</span>
          </div>
        </header>

        {/* Auth Box & Background */}
        <AuthTabs
          formFields={isSignUp ? signUpFields : signInFields}
          handleSubmit={handleLoginSubmit}
          goTo={handleToggleMode}
        >
          {!isSignUp && <Link href="/forgot-password" className="block text-right text-sm text-teal-300 hover:underline">Forgot password?</Link>}
        </AuthTabs>
      </main>
    );
  }

  // =========================================================================
  // 2. MAIN SECTION: COMMUNITY LIBRARY (Shown after user logs in)
  // =========================================================================

  const userPreferredGenres = currentUser?.preferences?.genres || [];

  // Reorder shelves so user's preferred genres appear at the top
  const sortedShelves = [...genreShelves].sort((a, b) => {
    const aMatch = userPreferredGenres.includes(a.slug);
    const bMatch = userPreferredGenres.includes(b.slug);
    if (aMatch && !bMatch) return -1;
    if (!aMatch && bMatch) return 1;
    return 0;
  });

  const displayedShelves =
    activeGenreFilter === 'all'
      ? sortedShelves
      : genreShelves.filter((shelf) => shelf.slug === activeGenreFilter);

  const totalCatalogBooks = genreShelves.reduce((acc, s) => acc + s.books.length, 0);

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1C1917] transition-colors selection:bg-teal-200">
      {/* Global Navigation Bar */}
      <Navbar
        savedCount={savedBooks.length}
        onOpenPreferences={() => setIsPreferencesModalOpen(true)}
      />

      {/* Floating Status Notification Toast */}
      {statusMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-3 text-sm text-teal-300 shadow-2xl backdrop-blur-md border border-teal-500/30 animate-in fade-in slide-in-from-bottom-3 duration-300">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <span>{statusMessage}</span>
        </div>
      )}

      <ContinueReading key={currentUser.email} />
      <ReadingGoal key={`goal-${currentUser.email}`} />

      {/* Hero Section: 3D Coverflow Rack Carousel */}
      <section id="featured-hero" className="w-full bg-[#FAF7F2]">
        {catalogError && <p role="alert">Could not load the book catalog. Please refresh to try again.</p>}
        {featuredBooks.length > 0 && <CoverflowHero books={featuredBooks}
          onSelectShelf={saveShelfStatus}
          shelfStatuses={shelfStatuses}
        />}
      </section>

      {/* Stage B: Personalized RecSys Section Based on User Shelves & Preferences */}
      <section className="w-full bg-[#FAF7F2]">
        <PersonalizedRecommendationsSection
          savedBooks={savedBooks}
          preferences={currentUser?.preferences}
          onShelfMessage={showShelfMessage}
          onEditPreferences={() => setIsPreferencesModalOpen(true)}
        />
      </section>

      {/* Genre Exploration Banner & Pills Bar */}
      <div className="sticky top-0 z-30 border-y border-[#E5DDD0] bg-[#FAF7F2]/95 backdrop-blur-md px-4 py-3 shadow-xs">
        <div className="mx-auto max-w-[1400px]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-teal-700/10 text-teal-800 border border-teal-700/20 text-xs">
                <Compass className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-stone-800">
                Browse By Literary Genre
              </span>
              <span className="rounded-full bg-teal-700/10 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 border border-teal-700/20">
                {totalCatalogBooks} Curated Volumes
              </span>
              {userPreferredGenres.length > 0 && (
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-500/30">
                  <Sparkles className="h-3 w-3 text-amber-600" />
                  <span>Prioritizing Your Favorite Genres</span>
                </span>
              )}
            </div>

            <div className="hidden md:flex items-center gap-2 text-xs text-stone-600 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>50 Landmark Works per Genre · Arranged &amp; Verified</span>
            </div>
          </div>

          {/* Horizontally scrollable genre filter pills */}
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            <button
              onClick={() => setActiveGenreFilter('all')}
              className={`flex-none rounded-lg px-3 py-1.5 font-medium transition-all ${
                activeGenreFilter === 'all'
                  ? 'bg-teal-700 text-white shadow-sm'
                  : 'bg-[#EFE9DF] text-stone-700 hover:bg-[#E4DDD0] hover:text-stone-900 border border-[#DDD5C7]'
              }`}
            >
              All Genres ({totalCatalogBooks})
            </button>

            {genreShelves.map((shelf) => {
              const isPreferred = userPreferredGenres.includes(shelf.slug);
              const isActive = activeGenreFilter === shelf.slug;
              return (
                <button
                  key={shelf.slug}
                  onClick={() => setActiveGenreFilter(shelf.slug)}
                  className={`flex-none inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all ${
                    isActive
                      ? 'bg-teal-700 text-white shadow-sm'
                      : isPreferred
                      ? 'bg-amber-100/90 text-amber-900 border border-amber-300 hover:bg-amber-200/80 font-semibold'
                      : 'bg-[#EFE9DF] text-stone-700 hover:bg-[#E4DDD0] hover:text-stone-900 border border-[#DDD5C7]'
                  }`}
                >
                  {isPreferred && !isActive && <Sparkles className="h-3 w-3 text-amber-600" />}
                  <span>{shelf.badge} ({shelf.books.length})</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Community Content Shelves Arranged by Genre (prioritizing user preferences) */}
      <main id="shelves" className="w-full bg-[#FAF7F2] pb-20">
        {displayedShelves.map((shelf) => {
          const isPreferred = userPreferredGenres.includes(shelf.slug);
          return (
            <ShelfSection
              key={shelf.slug}
              title={shelf.title}
              subtitle={`${shelf.subtitle} · ${shelf.books.length} curated volumes`}
              tagBadge={isPreferred ? '★ Matches Your Reading Interests' : undefined}
              books={shelf.books}
              onShelfMessage={showShelfMessage}
              savedBooks={savedBooks}
            />
          );
        })}
      </main>

      {/* Preferences & Interests Onboarding / Customization Modal */}
      {isPreferencesModalOpen && <PreferencesOnboardingModal key={currentUser.email}
        isOpen={isPreferencesModalOpen}
        user={currentUser}
        onComplete={handlePreferencesComplete}
        onClose={() => setIsPreferencesModalOpen(false)}
      />}

      {/* Footer */}
      <footer className="w-full border-t border-[#E5DDD0] bg-[#F1EAE0] py-12 text-stone-600">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700/10 text-teal-800 border border-teal-700/20">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif text-base font-bold text-stone-900">
                Padhante Community Library
              </p>
              <p className="text-xs text-stone-500">
                {totalCatalogBooks} books across {genreShelves.length} genres. 100% tracker-free.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-stone-600">
            <span className="flex items-center gap-1 text-emerald-700 font-medium">
              <ShieldCheck className="h-3.5 w-3.5" />
              Surveillance-Free Catalog
            </span>
            <span>·</span>
            <span>Project Gutenberg &amp; Open Library Public Domain</span>
            <span>·</span>
            <span className="text-stone-600">
              Signed in as <strong className="text-teal-800">{currentUser?.name}</strong>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
