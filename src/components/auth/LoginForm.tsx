'use client';
import { memo } from 'react';
import Image from 'next/image';
import { AnimatedForm, type Field } from './AnimatedForm';
import { TechOrbitDisplay } from './FloatingBooks';

interface AuthTabsProps {
  formFields: {
    header: string;
    subHeader?: string;
    fields: Field[];
    submitButton: string;
    textVariantButton?: string;
    errorField?: string;
  };
  goTo: (event: React.MouseEvent<HTMLButtonElement>) => void;
  handleSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  children?: React.ReactNode;
}

export const AuthTabs = memo(function AuthTabs({
  formFields,
  goTo,
  handleSubmit,
  children,
}: AuthTabsProps) {
  return (
    <div className='relative flex min-h-screen w-full items-center justify-center bg-neutral-950 text-white overflow-hidden'>
      {/* Background Layer 1: Authentic Historic Library Bookshelves (Entire Section) */}
      <div className='absolute inset-0 z-0 pointer-events-none select-none'>
        <Image
          src='/books-bg.jpg'
          alt='Historic Library Bookshelves Background'
          fill
          priority
          sizes='100vw'
          className='object-cover object-center opacity-65 filter brightness-85 contrast-110'
        />
        {/* Cinematic atmospheric vignette overlays */}
        <div className='absolute inset-0 bg-neutral-950/35' />
        <div className='absolute inset-0 bg-gradient-to-t from-neutral-950/85 via-transparent to-neutral-950/50' />
        <div className='absolute inset-0 bg-radial-[ellipse_at_center] from-transparent via-neutral-950/20 to-neutral-950/60' />
      </div>

      {/* Background Layer 2: Floating Books Layer (Behind the login card) */}
      <div className='absolute inset-0 z-10 pointer-events-none select-none overflow-hidden'>
        <TechOrbitDisplay />
      </div>

      {/* Foreground Layer 3: Centered Login Section IN FRONT of all floating books */}
      <div className='relative z-30 w-full max-w-md px-4 sm:px-6 py-10 pointer-events-auto'>
        <div className='w-full rounded-2xl border border-white/15 bg-neutral-950/90 p-6 sm:p-8 backdrop-blur-2xl shadow-[0_25px_70px_rgba(0,0,0,0.95),0_0_50px_rgba(0,0,0,0.8)]'>
          <AnimatedForm
            {...formFields}
            fieldPerRow={1}
            onSubmit={handleSubmit}
            goTo={goTo}
            googleLogin='Login with Google'
          >
            {children}
          </AnimatedForm>
        </div>
      </div>
    </div>
  );
});
