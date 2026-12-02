'use client';
import { memo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, Label, BottomGradient } from './FormControls';
import { BoxReveal } from './FormEffects';

type FieldType = 'text' | 'email' | 'password';

export type Field = {
  id?: string;
  label: string;
  required?: boolean;
  type: FieldType;
  placeholder?: string;
  value?: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

type AnimatedFormProps = {
  header: string;
  subHeader?: string;
  fields: Field[];
  submitButton: string;
  textVariantButton?: string;
  errorField?: string;
  fieldPerRow?: number;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  goTo?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  children?: React.ReactNode;
};

type Errors = {
  [key: string]: string;
};

export const AnimatedForm = memo(function AnimatedForm({
  header,
  subHeader,
  fields,
  submitButton,
  textVariantButton,
  errorField,
  onSubmit,
  goTo,
  children,
}: AnimatedFormProps) {
  const [visible, setVisible] = useState<boolean>(false);
  const [errors, setErrors] = useState<Errors>({});

  const toggleVisibility = () => setVisible(!visible);

  const validateForm = (event: FormEvent<HTMLFormElement>) => {
    const currentErrors: Errors = {};
    const formEl = event.target as HTMLFormElement;

    fields.forEach((field) => {
      const fieldKey = field.id || field.label;
      const value =
        field.value !== undefined
          ? field.value
          : (formEl[fieldKey]?.value ?? (formEl[field.label]?.value || ''));

      if (field.required && !value) {
        currentErrors[field.label] = `${field.label} is required`;
      }

      if (field.type === 'email' && value && !/\S+@\S+\.\S+/.test(value)) {
        currentErrors[field.label] = 'Invalid email address';
      }

      if (field.type === 'password' && value && value.length < 6) {
        currentErrors[field.label] =
          'Password must be at least 6 characters long';
      }
    });
    return currentErrors;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formErrors = validateForm(event);

    if (Object.keys(formErrors).length === 0) {
      onSubmit(event);
    } else {
      setErrors(formErrors);
    }
  };

  return (
    <section className='w-full flex flex-col gap-4'>
      <BoxReveal width='100%' boxColor='var(--skeleton)' duration={0.3}>
        <h2 className='font-bold text-3xl text-neutral-800 dark:text-neutral-100'>
          {header}
        </h2>
      </BoxReveal>

      {subHeader && (
        <BoxReveal width='100%' boxColor='var(--skeleton)' duration={0.3} className='pb-2'>
          <p className='text-neutral-600 text-sm max-w-sm dark:text-neutral-400'>
            {subHeader}
          </p>
        </BoxReveal>
      )}

      <form onSubmit={handleSubmit} className='w-full'>
        <section className='flex flex-col gap-3 mb-4 w-full'>
          {fields.map((field) => (
            <section key={field.label} className='flex flex-col gap-1.5 w-full'>
              <BoxReveal width='100%' boxColor='var(--skeleton)' duration={0.3}>
                <Label htmlFor={field.label}>
                  {field.label}{' '}
                  {field.required && <span className='text-red-500'>*</span>}
                </Label>
              </BoxReveal>

              <BoxReveal
                width='100%'
                boxColor='var(--skeleton)'
                duration={0.3}
                className='flex flex-col space-y-1 w-full'
              >
                <section className='relative w-full'>
                  <Input
                    type={
                      field.type === 'password'
                        ? visible
                          ? 'text'
                          : 'password'
                        : field.type
                    }
                    id={field.id || field.label}
                    name={field.id || field.label}
                    placeholder={field.placeholder}
                    value={field.value !== undefined ? field.value : undefined}
                    onChange={field.onChange}
                  />

                  {field.type === 'password' && (
                    <button
                      type='button'
                      onClick={toggleVisibility}
                      className='absolute inset-y-0 right-0 pr-3 flex items-center text-sm text-neutral-400 hover:text-neutral-200'
                    >
                      {visible ? (
                        <Eye className='h-4 w-4' />
                      ) : (
                        <EyeOff className='h-4 w-4' />
                      )}
                    </button>
                  )}
                </section>

                {errors[field.label] && (
                  <p className='text-red-400 text-xs mt-1'>
                    {errors[field.label]}
                  </p>
                )}
              </BoxReveal>
            </section>
          ))}
        </section>

        {children && (
          <div className='mb-4 w-full'>
            {children}
          </div>
        )}

        <BoxReveal width='100%' boxColor='var(--skeleton)' duration={0.3}>
          {errorField && (
            <div className='mb-4 rounded-lg bg-red-950/70 border border-red-500/40 px-3 py-2 text-xs text-red-200'>
              {errorField}
            </div>
          )}
        </BoxReveal>

        <BoxReveal
          width='100%'
          boxColor='var(--skeleton)'
          duration={0.3}
          overflow='visible'
        >
          <button
            className='bg-gradient-to-r from-indigo-500 via-indigo-600 to-purple-600 text-white relative group/btn block w-full rounded-md h-10 font-medium shadow-md outline-hidden hover:cursor-pointer hover:brightness-110 transition-all'
            type='submit'
          >
            {submitButton} &rarr;
            <BottomGradient />
          </button>
        </BoxReveal>

        {textVariantButton && goTo && (
          <BoxReveal width='100%' boxColor='var(--skeleton)' duration={0.3}>
            <section className='mt-4 text-center w-full'>
              <button
                type='button'
                className='text-sm text-indigo-400 hover:text-indigo-300 hover:underline cursor-pointer outline-hidden'
                onClick={goTo}
              >
                {textVariantButton}
              </button>
            </section>
          </BoxReveal>
        )}
      </form>
    </section>
  );
});
