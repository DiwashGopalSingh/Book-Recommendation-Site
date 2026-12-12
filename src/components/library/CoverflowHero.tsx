'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { FeaturedBookDetails } from './FeaturedBookDetails';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  MoveHorizontal,
  Flame,
} from 'lucide-react';

export interface FeaturedBook {
  id: string;
  title: string;
  author: string;
  year: string;
  genre: string;
  audience: 'children' | 'teen' | 'adult' | 'all' | 'unknown';
  cover: string;
  description: string;
  pages: number | null;
  readUrl: string;
  rating: number | null;
  ratingCount: number;
  featuredReason: string;
}

interface CoverflowHeroProps {
  books: FeaturedBook[];
  onSelectShelf: (bookId: string, shelf: 'want_to_read' | 'reading') => void;
  shelfStatuses: Record<string, string>;
}

export function CoverflowHero({
  books,
  onSelectShelf,
  shelfStatuses,
}: CoverflowHeroProps) {
  const router = useRouter();
  const [selectedIndex, setActiveIndex] = useState(Math.min(2, books.length - 1));
  const activeIndex = Math.min(selectedIndex, books.length - 1);

  // Real-time drag-clicking states
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const hasDragged = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const nextSlide = () => {
    setActiveIndex((prev) => (prev + 1) % books.length);
  };

  const prevSlide = () => {
    setActiveIndex((prev) => (prev - 1 + books.length) % books.length);
  };

  const currentBook = books[activeIndex];

  // Drag interaction handlers
  const handlePointerDown = (clientX: number) => {
    setIsDragging(true);
    setDragStartX(clientX);
    setDragOffset(0);
    hasDragged.current = false;
  };

  const handlePointerMove = (clientX: number) => {
    if (!isDragging) return;
    const diff = clientX - dragStartX;
    setDragOffset(diff);
    if (Math.abs(diff) > 8) {
      hasDragged.current = true;
    }
  };

  const handlePointerUp = () => {
    if (!isDragging) return;
    setIsDragging(false);

    const threshold = 40; // minimum drag distance in pixels to trigger slide
    if (dragOffset < -threshold) {
      nextSlide();
    } else if (dragOffset > threshold) {
      prevSlide();
    }
    setDragOffset(0);
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') prevSlide();
      if (e.key === 'ArrowRight') nextSlide();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [books.length]);

  return (
    <section className="relative w-full overflow-hidden bg-[#FAF7F2] py-10 md:py-16 text-stone-900 select-none">
      {/* Subtle Atmospheric Warm Cream Glow */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[750px] h-[360px] bg-amber-200/25 blur-[140px] rounded-full" />
        <div className="absolute top-1/3 left-1/3 w-[450px] h-[260px] bg-teal-200/20 blur-[120px] rounded-full" />
      </div>

      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
        {/* Header Title with Design System Typography */}
        <div className="text-center mb-6 md:mb-8">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-600/30 bg-amber-100/70 text-xs font-bold text-amber-900 mb-2.5 backdrop-blur-md shadow-xs">
            <Flame className="w-3.5 h-3.5 text-amber-600" />
            Most Popular Landmark Books
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-stone-900">
            Discover Your Next Chapter
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-stone-600 max-w-xl mx-auto">
            14 of the world’s most celebrated literary classics. Drag or swipe across the rack to explore.
          </p>

          {/* Interactive Drag Hint */}
          <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#E5DDD0] bg-white/90 px-3.5 py-1 text-[11px] font-medium text-stone-700 shadow-xs backdrop-blur-sm">
            <MoveHorizontal className="w-3 h-3 text-teal-700 animate-pulse" />
            <span>Click &amp; Drag horizontally to slide books</span>
          </div>
        </div>

        {/* 3D Coverflow Container */}
        <div className="relative flex flex-col items-center">
          {/* Navigation Arrows */}
          <div className="absolute inset-y-0 left-1 sm:left-4 z-40 flex items-center pointer-events-auto">
            <button
              onClick={prevSlide}
              aria-label="Previous Book"
              className="p-2 sm:p-2.5 rounded-full border border-[#E5DDD0] bg-white text-stone-700 hover:text-stone-900 hover:bg-[#FAF7F2] transition-all hover:scale-105 active:scale-95 shadow-md"
            >
              <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </div>

          <div className="absolute inset-y-0 right-1 sm:right-4 z-40 flex items-center pointer-events-auto">
            <button
              onClick={nextSlide}
              aria-label="Next Book"
              className="p-2 sm:p-2.5 rounded-full border border-[#E5DDD0] bg-white text-stone-700 hover:text-stone-900 hover:bg-[#FAF7F2] transition-all hover:scale-105 active:scale-95 shadow-md"
            >
              <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </div>

          {/* 3D Cards Stage with Drag-Click Support */}
          <div
            ref={containerRef}
            onMouseDown={(e) => handlePointerDown(e.clientX)}
            onMouseMove={(e) => handlePointerMove(e.clientX)}
            onMouseUp={handlePointerUp}
            onMouseLeave={handlePointerUp}
            onTouchStart={(e) => handlePointerDown(e.touches[0].clientX)}
            onTouchMove={(e) => handlePointerMove(e.touches[0].clientX)}
            onTouchEnd={handlePointerUp}
            className={`relative w-full h-[330px] sm:h-[400px] flex items-center justify-center select-none touch-pan-y ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{ perspective: '1150px' }}
          >
            {books.map((book, index) => {
              const step = typeof window !== 'undefined' && window.innerWidth < 640 ? 115 : 165;
              const dragFraction = isDragging ? dragOffset / step : 0;

              // Infinite circular loop distance calculation
              const N = books.length;
              let circularDiff = (index - activeIndex) % N;
              if (circularDiff > N / 2) circularDiff -= N;
              if (circularDiff < -N / 2) circularDiff += N;

              const effectiveOffset = circularDiff + dragFraction;
              const absOffset = Math.abs(effectiveOffset);

              // Render visible slides in range (±3.8 covers 7 books seamlessly)
              if (absOffset > 3.8) return null;

              // Calculate 3D transforms for Coverflow effect with dynamic drag displacement
              const translateX = effectiveOffset * step;
              const rotateY = Math.max(-40, Math.min(40, -effectiveOffset * 28));
              const translateZ = -38 * absOffset + (absOffset < 0.6 ? 50 * (1 - absOffset * 1.66) : 0);
              const scale = Math.max(0.74, 1.05 - absOffset * 0.12);
              const zIndex = Math.round(50 - absOffset * 10);
              const opacity = Math.max(0.12, 1 - absOffset * 0.28);

              return (
                <motion.div
                  key={book.id}
                  initial={false}
                  onClick={(e) => {
                    if (hasDragged.current) {
                      e.preventDefault();
                      e.stopPropagation();
                      return;
                    }
                    if (index === activeIndex) {
                      router.push(`/book/${book.id}`);
                    } else {
                      setActiveIndex(index);
                    }
                  }}
                  title={index === activeIndex ? `Open ${book.title}` : `View ${book.title}`}
                  className="absolute will-change-transform cursor-pointer"
                  style={{
                    zIndex,
                  }}
                  animate={{
                    x: translateX,
                    rotateY,
                    z: translateZ,
                    scale,
                    opacity,
                  }}
                  transition={{
                    type: isDragging ? 'tween' : 'spring',
                    stiffness: 280,
                    damping: 26,
                    duration: isDragging ? 0.05 : undefined,
                  }}
                >
                  <div
                    className={`relative w-44 h-64 sm:w-56 sm:h-80 rounded-lg overflow-hidden transition-all duration-300 ${
                      Math.abs(effectiveOffset) < 0.5
                        ? 'ring-2 ring-teal-600 shadow-[0_20px_45px_rgba(50,30,10,0.22),0_0_35px_rgba(13,148,136,0.25)]'
                        : 'shadow-[0_12px_28px_rgba(50,30,10,0.12)] filter brightness-95 hover:brightness-100'
                    }`}
                  >
                    {/* Spine Realistic Depth Gradient */}
                    <div className="pointer-events-none absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-white/30 via-black/30 to-transparent z-10" />

                    <Image
                      src={book.cover}
                      alt={book.title}
                      fill
                      sizes="(max-width: 640px) 180px, 240px"
                      className="object-cover pointer-events-none"
                      priority={absOffset <= 1}
                    />

                    {/* Badge Top Left */}
                    <div className="absolute top-2 left-2 z-20">
                      <span className="px-2 py-0.5 rounded bg-black/80 backdrop-blur-md text-[10px] font-semibold tracking-wider uppercase text-teal-300 border border-teal-500/30">
                        {book.audience}
                      </span>
                    </div>

                    {/* Book Spine / Genre Top Banner */}
                    <div className="absolute top-0 inset-x-0 bg-neutral-950/80 py-1 px-2 flex items-center justify-between z-10 border-b border-white/10">
                      <span className="text-[9px] font-bold tracking-widest uppercase text-white">
                        CLASSIC
                      </span>
                      <span className="text-[9px] font-semibold text-neutral-300">
                        {book.genre}
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          <FeaturedBookDetails currentBook={currentBook} shelf={shelfStatuses[currentBook.id]}
            onShelfChange={onSelectShelf} />

          {/* Dots Indicator */}
          <div className="mt-6 flex items-center gap-1.5 max-w-full overflow-x-auto py-1">
            {books.map((_, index) => (
              <button
                key={index}
                onClick={() => setActiveIndex(index)}
                aria-label={`Go to slide ${index + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  index === activeIndex ? 'w-6 bg-teal-700' : 'w-1.5 bg-stone-300 hover:bg-stone-400'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
