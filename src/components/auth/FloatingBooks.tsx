'use client';
import { memo } from 'react';
import { motion } from 'motion/react';
import Image from 'next/image';
import { PENGUIN_CLASSICS_BOOKS, type PenguinBook } from './floatingBookData';

type FloatingBooksDisplayProps = {
  books?: PenguinBook[];
};

export const TechOrbitDisplay = memo(function TechOrbitDisplay({
  books = PENGUIN_CLASSICS_BOOKS,
}: FloatingBooksDisplayProps) {
  return (
    <section className='relative h-full w-full overflow-hidden select-none pointer-events-none'>
      {books.map((book) => {
        return (
          <motion.div
            key={book.id}
            style={{
              position: 'absolute',
              left: book.left,
              top: book.top,
              zIndex: book.zIndex,
            }}
            initial={{
              x: 0,
              y: 0,
              rotate: book.initRotate,
              scale: book.scale,
            }}
            animate={{
              y: book.floatDeltaY,
              x: book.floatDeltaX,
              rotate: [
                book.initRotate,
                book.initRotate + 4,
                book.initRotate - 5,
                book.initRotate + 2,
                book.initRotate,
              ],
            }}
            transition={{
              duration: book.duration,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: book.delay,
            }}
          >
            {/* Realistic 3D Penguin Classics Book Cover */}
            <div className='relative h-40 w-28 sm:h-48 sm:w-34 overflow-hidden rounded-[4px] border border-neutral-700/60 bg-neutral-900 shadow-[0_16px_36px_rgba(0,0,0,0.85),0_4px_12px_rgba(0,0,0,0.6)]'>
              {/* Spine highlight overlay for book realistic depth */}
              <div className='pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-white/20 via-black/30 to-transparent z-10' />

              <Image
                src={book.cover}
                alt={book.title}
                fill
                sizes='160px'
                className='object-cover'
                priority
              />

              {/* Penguin Classics subtle banner */}
              <div className='absolute top-0 inset-x-0 bg-black/85 py-0.5 px-1.5 flex items-center justify-between z-10 border-b border-black/80'>
                <span className='text-[8px] font-bold tracking-widest uppercase text-neutral-300'>
                  PENGUIN
                </span>
                <span className='text-[8px] font-semibold text-neutral-400'>
                  {book.genre}
                </span>
              </div>
            </div>
          </motion.div>
        );
      })}
    </section>
  );
});
