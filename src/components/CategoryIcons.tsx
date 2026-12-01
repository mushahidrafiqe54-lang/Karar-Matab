import React from 'react';

interface CategoryIconProps {
  id: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ id }) => {
  const strokeColor = '#184C27';
  const circleBg = 'bg-[#DCE5DD]';

  switch (id) {
    case 'cat-plan':
      return (
        <div className={`flex h-[78px] w-[78px] items-center justify-center rounded-full ${circleBg}`}>
          <svg
            viewBox="0 0 64 64"
            className="h-11 w-11"
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {/* Stomach / digestive icon */}
            <path d="M29 14v5c0 2.5-6.5 4.5-6.5 11.5 0 4.5 3.5 7 9.5 7 4 0 6-2 6-5.5 0-3-2-5-5.5-5" />
            <path d="M33.5 14v4.5c0 1.8 1.8 2.8 4 3.8 5.8 2.6 9.5 7.2 9.5 13.5 0 7.8-6.4 13.2-14.8 13.2-3.8 0-6.2-1.4-8.2-3.4-1.8-1.8-3.5-1.5-4.5.2l-1.5 2.7" />
            <path d="M23.5 43.5c2-1.8 5-1.2 8.2-.2" />
            <path d="M35.5 28.5c2.2 1 3.5 3 3.2 5.4" />
            <path d="M32 30.5c1-1 2.2-1 3 0s2 1 3 0" />
            <circle cx="34.5" cy="34.8" r="0.9" fill={strokeColor} stroke="none" />
            <circle cx="37.5" cy="36.2" r="0.9" fill={strokeColor} stroke="none" />
          </svg>
        </div>
      );

    case 'cat-joint':
      return (
        <div className={`flex h-[78px] w-[78px] items-center justify-center rounded-full ${circleBg}`}>
          <svg
            viewBox="0 0 64 64"
            className="h-11 w-11"
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {/* Joint / knee icon */}
            <path d="M26 15l7.5 12c1.2 2 1 4.4-.8 5.6-1.8 1.2-4.2.6-5.5-1.4L20 19" />
            <path d="M30.5 15l6.8 11" />
            <path d="M33.5 35.5c1.8-1.8 4.8-1.5 5.8 1 .7 1.8.7 4.2.7 6.8V50" />
            <path d="M36.8 39.5V50" />
            <path d="M40.5 36.5c1.6 1.8 2 4.5 2 8V50" />
            <path d="M23.5 26c-2 2.5-2 6 0 8.5" />
            <path d="M20.2 24c-2.8 3.6-2.8 8.8 0 12.5" />
            <path d="M41.5 26c2 2.5 2 6 0 8.5" />
            <path d="M44.8 24c2.8 3.6 2.8 8.8 0 12.5" />
          </svg>
        </div>
      );

    case 'cat-mens':
      return (
        <div className={`flex h-[78px] w-[78px] items-center justify-center rounded-full ${circleBg}`}>
          <svg
            viewBox="0 0 64 64"
            className="h-11 w-11"
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {/* Men's vitality mars symbol */}
            <circle cx="27" cy="37" r="12" />
            <circle cx="27" cy="37" r="7.5" />
            <path d="M35.5 28.5L47 17" />
            <path d="M37 17h10v10" />
          </svg>
        </div>
      );

    case 'cat-immunity':
      return (
        <div className={`flex h-[78px] w-[78px] items-center justify-center rounded-full ${circleBg}`}>
          <svg
            viewBox="0 0 64 64"
            className="h-11 w-11"
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {/* Immunity shield */}
            <path d="M32 12l16 6v14c0 11-7 18-16 21-9-3-16-10-16-21V18l16-6z" />
            <path d="M32 16.5l12 4.5v11c0 8.5-5 14-12 16.5-7-2.5-12-8-12-16.5V21l12-4.5z" />
            <path d="M33 23l-5 8h4l-1.5 7 6-9h-4l1.5-6z" />
            <circle cx="46" cy="43" r="7.5" fill="#DCE5DD" stroke={strokeColor} strokeWidth="1.9" />
            <path d="M46 39c2 2.5 3 4 3 5.2a3 3 0 0 1-6 0c0-1.2 1-2.7 3-5.2z" />
          </svg>
        </div>
      );

    case 'cat-hair':
      return (
        <div className={`flex h-[78px] w-[78px] items-center justify-center overflow-hidden rounded-full ${circleBg}`}>
          <img
            src="/assets/extracted/cat_5_raw_herbs.png"
            alt="Pure Raw Herbs"
            referrerPolicy="no-referrer"
            className="h-full w-full scale-110 rounded-full object-cover"
          />
        </div>
      );

    case 'cat-oils':
    default:
      return (
        <div className={`flex h-[78px] w-[78px] items-center justify-center rounded-full ${circleBg}`}>
          <svg
            viewBox="0 0 64 64"
            className="h-11 w-11"
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {/* Herbal dropper bottle */}
            <path d="M27 11c0-2 1.3-3 3-3s3 1 3 3v6h-6v-6z" />
            <rect x="24" y="17" width="12" height="5" rx="1" />
            <path d="M25 22l-4 5v22c0 1.5 1.2 3 3 3h12c1.8 0 3-1.5 3-3V27l-4-5" />
            <rect x="21" y="31" width="18" height="14" />
            <path d="M30 35v6M27 38h6" />
            <path d="M47 38c2.8 3.6 4.2 6 4.2 8a4.2 4.2 0 1 1-8.4 0c0-2 1.4-4.4 4.2-8z" />
          </svg>
        </div>
      );
  }
};
