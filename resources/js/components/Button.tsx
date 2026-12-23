import type { ButtonHTMLAttributes } from 'react';

const variants = {
  primary: 'border-none bg-linear-135 from-brand to-brand-warm px-3.5 py-2.5 text-white',
  danger: 'border-none bg-linear-135 from-brand to-brand-strong px-3.5 py-2.5 text-white',
  approve: 'border-none bg-success-soft px-3.5 py-2.5 text-success',
  reject: 'border-none bg-danger-soft px-3.5 py-2.5 text-danger',
  secondary: 'border-2 border-solid border-cream-dark bg-white px-5 py-2 text-ink',
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
};

export default function Button({ variant = 'primary', type = 'button', className = '', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`cursor-pointer rounded-full font-sans text-sm font-bold disabled:cursor-not-allowed disabled:opacity-70 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
