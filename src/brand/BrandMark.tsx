import React from 'react';

export interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  framed?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<BrandMarkProps['size']>, string> = {
  sm: 'w-9 h-9',
  md: 'w-14 h-14',
  lg: 'w-24 h-24',
};

export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 'md',
  className = '',
  framed = true,
}) => {
  return (
    <svg
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} ${className}`}
    >
      {framed && (
        <rect
          width="128"
          height="128"
          rx="28"
          fill="var(--primary)"
        />
      )}
      <path
        d="M32 102 V56 C32 37 46 25.5 64 19 C82 25.5 96 37 96 56 V102 Z"
        stroke={framed ? 'var(--gold-soft)' : 'var(--gold)'}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={framed ? 'var(--primary-deep)' : 'var(--primary-tint)'}
      />
      <path
        d="M64 34 L67 39 L64 44 L61 39 Z"
        fill={framed ? 'var(--gold-soft)' : 'var(--gold)'}
      />
      <rect
        x="49"
        y="61"
        width="6.5"
        height="22"
        rx="3.25"
        fill={framed ? 'var(--gold-soft)' : 'var(--primary)'}
      />
      <rect
        x="60.75"
        y="52"
        width="6.5"
        height="34"
        rx="3.25"
        fill={framed ? 'var(--gold-soft)' : 'var(--primary)'}
      />
      <rect
        x="72.5"
        y="61"
        width="6.5"
        height="22"
        rx="3.25"
        fill={framed ? 'var(--gold-soft)' : 'var(--primary)'}
      />
    </svg>
  );
};
