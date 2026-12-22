import React from 'react';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'md',
  className = '',
  ...props
}) => {
  const baseStyles = 'inline-flex items-center font-semibold rounded-[6px] select-none';

  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5',
  }[size];

  const variantStyles = {
    neutral: 'bg-[var(--rail)] text-[var(--muted)] border border-[var(--line)]',
    accent: 'bg-[var(--accent-soft)] text-[var(--accent-ink)]',
    success: 'bg-[var(--green-soft)] text-[var(--green)]',
    warning: 'bg-[var(--amber-soft)] text-[var(--amber)]',
    danger: 'bg-[var(--red-soft)] text-[var(--red)]',
  }[variant];

  return (
    <span className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`} {...props}>
      {children}
    </span>
  );
};
