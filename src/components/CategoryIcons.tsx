import React from 'react';

interface CategoryIconProps {
  id: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ id }) => {
  const strokeColor = '#184C27';
  const circleShell =
    'relative flex h-[78px] w-[78px] items-center justify-center overflow-hidden rounded-full bg-[#DCE5DD] transition-colors duration-300';
  const yellowHoverFill = (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 scale-0 rounded-full bg-[#FACC15] opacity-0 transition-all duration-300 ease-out group-hover:scale-100 group-hover:opacity-100"
    />
  );
  const svgIconClass =
    'relative z-10 h-11 w-11 transition-transform duration-300 ease-out group-hover:scale-110';

  switch (id) {
    case 'cat-plan':
      return (
        <div className={circleShell}>
          {yellowHoverFill}
          <svg
            viewBox="0 0 64 64"
            className={svgIconClass}
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {/* Classic stomach / gut care icon */}
            <path d="M28.5 14v5.5c0 2.5 3.5 4.2 3.5 8 0 4-3.2 6.8-7.5 6.8-4.5 0-7.5 2.8-7.5 7.7v7" />
            <path d="M33.5 14v4.2c0 1.4 1.2 2 2.8 1.8 6.8-.8 11.7 4.4 11.7 11.5 0 8.8-7.2 14.5-16.5 14.5-2.6 0-5-.7-7.2-1.8-1.4-.7-2.8.2-2.8 1.8v3" />
            <path d="M34 31.5c1.2-1.2 2.6-1.2 3.6 0s2.4 1.2 3.6 0" />
            <circle cx="34.5" cy="36.2" r="1" fill={strokeColor} stroke="none" />
            <circle cx="38.2" cy="34.8" r="1" fill={strokeColor} stroke="none" />
            <circle cx="36.8" cy="39" r="0.9" fill={strokeColor} stroke="none" />
          </svg>
        </div>
      );

    case 'cat-joint':
      return (
        <div className={circleShell}>
          {yellowHoverFill}
          <svg
            viewBox="0 0 64 64"
            className={svgIconClass}
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {/* Knee joint & ligament/tendon icon */}
            <path d="M21 50V35c0-2.5-.8-4.5-2-6.5" />
            <path d="M25 50V34c0-3.5-1.5-6.5-4.5-10" />
            <path d="M29.5 50V39c0-2.5 2.2-4 4.2-4s4.3 1.5 4.3 4v11" />
            <path d="M34.5 50V40" />
            <circle cx="35.5" cy="29.5" r="3.6" />
            <path d="M24.5 18.5l7.5 8.5" />
            <path d="M28 15.5l5.5 6.2" />
            <path d="M32.5 14.5c5.2 4.8 8.5 10.2 8.5 17.5v18" />
            <path d="M36.5 14.5c5.5 5.2 8.5 11 8.5 18.5v17" />
          </svg>
        </div>
      );

    case 'cat-mens':
      return (
        <div className={circleShell}>
          {yellowHoverFill}
          <svg
            viewBox="0 0 64 64"
            className={svgIconClass}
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
        <div className={circleShell}>
          {yellowHoverFill}
          <svg
            viewBox="0 0 64 64"
            className={svgIconClass}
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
            <circle
              cx="46"
              cy="43"
              r="7.5"
              className="fill-[#DCE5DD] transition-colors duration-300 group-hover:fill-[#FACC15]"
              stroke={strokeColor}
              strokeWidth="1.9"
            />
            <path d="M46 39c2 2.5 3 4 3 5.2a3 3 0 0 1-6 0c0-1.2 1-2.7 3-5.2z" />
          </svg>
        </div>
      );

    case 'cat-hair':
      return (
        <div className={circleShell}>
          {yellowHoverFill}
          <img
            src="/assets/extracted/cat_5_raw_herbs.png"
            alt="Pure Raw Herbs"
            referrerPolicy="no-referrer"
            className="relative z-10 h-full w-full scale-110 rounded-full object-cover mix-blend-multiply transition-transform duration-300 ease-out group-hover:scale-115"
          />
        </div>
      );

    case 'cat-oils':
    default:
      return (
        <div className={circleShell}>
          {yellowHoverFill}
          <svg
            viewBox="0 0 64 64"
            className={svgIconClass}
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
