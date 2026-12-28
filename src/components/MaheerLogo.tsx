import React, { useState } from 'react';

export const APP_ICON_SRC = '/src/assets/images/maheer_app_icon_1798421130225.jpg';
export const AMBIENT_ORB_SRC = '/src/assets/images/maheer_ambient_orb_1798421130525.jpg';
export const STUDIO_BANNER_SRC = '/src/assets/images/maheer_studio_banner_1798421131662.jpg';

interface MaheerLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  glow?: boolean;
  breathe?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MaheerLogoProps['size']>, string> = {
  xs: 'h-7 w-7 rounded-lg',
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-12 w-12 rounded-2xl',
  lg: 'h-20 w-20 rounded-3xl',
  xl: 'h-28 w-28 rounded-[28px]',
};

export const MaheerLogo: React.FC<MaheerLogoProps> = ({
  size = 'sm',
  glow = true,
  breathe = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#0b0816] ring-1 ring-violet-400/25 ${SIZE_CLASSES[size]} ${
        glow ? 'maheer-logo-glow' : ''
      } ${breathe ? 'animate-maheer-breathe' : ''} ${className}`}
    >
      {!imgFailed ? (
        <img
          src={APP_ICON_SRC}
          alt="MAHEER AI glowing emblem"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <svg viewBox="0 0 64 64" className="h-full w-full p-2" aria-label="MAHEER AI">
          <defs>
            <linearGradient id="maheerFallbackGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e9d5ff" />
              <stop offset="100%" stopColor="#7c3aed" />
            </linearGradient>
          </defs>
          <path d="M32 10 L40 24 L32 32 L24 24 Z" fill="url(#maheerFallbackGrad)" />
          <path d="M32 52 L13 31 L23 29 L32 41 L41 29 L51 31 Z" fill="url(#maheerFallbackGrad)" />
        </svg>
      )}
    </div>
  );
};
