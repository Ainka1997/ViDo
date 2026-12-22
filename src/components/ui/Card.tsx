import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  hoverable = false,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`bg-[var(--surface)] border border-[var(--line)] rounded-[19px] p-5 transition-all duration-150 ${
        hoverable
          ? 'hover:border-[var(--line-strong)] hover:shadow-[0_4px_14px_rgba(43,64,30,0.04)] cursor-pointer'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
