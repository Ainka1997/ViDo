import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-semibold transition-all duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer select-none whitespace-nowrap';

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 rounded-[9px] gap-1.5',
    md: 'text-sm px-4 py-2 rounded-[11px] gap-2',
    lg: 'text-sm sm:text-base px-5 py-2.5 rounded-[12px] gap-2',
  }[size];

  const variantStyles = {
    primary:
      'bg-[var(--lime)] text-[var(--lime-ink)] hover:bg-[var(--lime-hover)] hover:-translate-y-[1px] active:translate-y-0 focus-visible:outline-[var(--accent)] font-bold',
    secondary:
      'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] hover:bg-[var(--surface-hover)] hover:border-[var(--line-strong)] focus-visible:outline-[var(--accent)]',
    ghost:
      'bg-transparent text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] focus-visible:outline-[var(--accent)]',
    danger:
      'bg-[var(--red)] text-white hover:brightness-95 active:brightness-90 focus-visible:outline-[var(--red)]',
  }[variant];

  return (
    <button
      className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
};
