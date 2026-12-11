import React, { useState } from 'react';
import { CakeSlice } from 'lucide-react';

interface ArtisanalImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const ArtisanalImage: React.FC<ArtisanalImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const [hasError, setHasError] = useState(false);

  if (hasError || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-emerald-200/50 via-[#f4f1e8] to-amber-100/60 dark:from-emerald-900/50 dark:via-[#0f1913] dark:to-amber-900/40 text-[#1e654c] dark:text-[#6ee7b7] ${className}`}
        role="img"
        aria-label={alt}
      >
        <CakeSlice className="w-5 h-5 opacity-75" />
        {fallbackLabel && (
          <span className="mt-1 text-[10px] font-medium px-1 text-center line-clamp-1">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
      loading="lazy"
    />
  );
};
