import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface PullChainLampProps {
  lightsOn: boolean;
  onToggle: () => void;
  compact?: boolean;
}

export const PullChainLamp: React.FC<PullChainLampProps> = ({
  lightsOn,
  onToggle,
  compact = false,
}) => {
  const [tugging, setTugging] = useState(false);

  const triggerToggle = () => {
    setTugging(true);
    onToggle();
    window.setTimeout(() => setTugging(false), 320);
  };

  return (
    <div
      className={`relative flex flex-col items-center select-none ${
        compact ? 'pt-0 pb-2' : 'pt-0 pb-3'
      }`}
    >
      {/* Conical Warm Light Beam Washing Down Over the Card */}
      <motion.div
        aria-hidden="true"
        animate={{
          opacity: lightsOn ? 1 : 0,
          scaleY: lightsOn ? 1 : 0.85,
        }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        style={{
          clipPath: 'polygon(37% 0%, 63% 0%, 100% 100%, 0% 100%)',
          transformOrigin: 'top center',
        }}
        className="pointer-events-none absolute top-[46px] left-1/2 -translate-x-1/2 h-[220px] w-[340px] bg-gradient-to-b from-[#FFF6D6]/90 via-[#FAF1D6]/40 to-transparent"
      />

      {/* Pendant Assembly */}
      <div className="relative z-10 flex flex-col items-center">
        {/* Hanging Cord from Top Edge */}
        <div
          className={`w-[2.5px] transition-colors duration-300 ${
            compact ? 'h-4' : 'h-6'
          } ${lightsOn ? 'bg-[#5B5549]' : 'bg-[#2C3034]'}`}
        />

        {/* Lamp Shade + Bulb + Interactive Pull Chain */}
        <div className="relative flex items-start justify-center">
          {/* Vintage Emerald Pendant Shade */}
          <svg
            viewBox="0 0 120 74"
            onClick={triggerToggle}
            role="button"
            tabIndex={0}
            aria-label={lightsOn ? 'Turn lamp lights off' : 'Turn lamp lights on'}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerToggle();
              }
            }}
            className={`${compact ? 'h-[60px] w-[104px]' : 'h-[70px] w-[118px]'} overflow-visible drop-shadow-[0_10px_18px_rgba(0,0,0,0.22)] cursor-pointer focus:outline-none`}
          >
            <defs>
              <linearGradient id="lamp-shade-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={lightsOn ? '#155E3F' : '#0D3826'} />
                <stop offset="55%" stopColor={lightsOn ? '#0C432B' : '#082519'} />
                <stop offset="100%" stopColor="#051B12" />
              </linearGradient>
              <linearGradient id="brass-cap-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#9D7D43" />
                <stop offset="50%" stopColor="#E6C67C" />
                <stop offset="100%" stopColor="#8B6C34" />
              </linearGradient>
              <radialGradient id="bulb-glow" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#FFEFA8" />
                <stop offset="100%" stopColor="#F5C451" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Inner Warm Glow Under Rim when On */}
            {lightsOn && (
              <ellipse
                cx="60"
                cy="55"
                rx="41"
                ry="8"
                fill="#FFEFA8"
                opacity="0.72"
              />
            )}

            {/* Glass Light Bulb */}
            <circle
              cx="60"
              cy="56"
              r="11.5"
              fill={lightsOn ? 'url(#bulb-glow)' : '#374151'}
              stroke={lightsOn ? '#FFF8DC' : '#4B5563'}
              strokeWidth="1"
            />
            {lightsOn && (
              <circle cx="60" cy="56" r="18" fill="#FFF1B8" opacity="0.32" />
            )}

            {/* Brass Top Collar */}
            <rect
              x="51"
              y="3"
              width="18"
              height="10"
              rx="3"
              fill="url(#brass-cap-grad)"
            />

            {/* Bell-Shaped Green Metal Shade */}
            <path
              d="M49 12 C42 15, 36 28, 28 38 C20 47, 13 51, 10 53 C14 57, 106 57, 110 53 C107 51, 100 47, 92 38 C84 28, 78 15, 71 12 Z"
              fill="url(#lamp-shade-grad)"
            />

            {/* Specular Highlight on Shade */}
            <path
              d="M47 16 C41 22, 34 36, 23 48"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>

          {/* Draggable / Tappable Beaded Brass Pull Chain */}
          <motion.button
            type="button"
            drag="y"
            dragConstraints={{ top: 0, bottom: 26 }}
            dragElastic={0.22}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 10 || info.velocity.y > 90) {
                triggerToggle();
              }
            }}
            onClick={(e) => {
              e.stopPropagation();
              triggerToggle();
            }}
            animate={
              tugging
                ? { y: [0, 14, -2, 0] }
                : { rotate: [0, 0.8, 0, -0.8, 0] }
            }
            transition={
              tugging
                ? { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
                : { duration: 4.2, repeat: Infinity, ease: 'easeInOut' }
            }
            whileHover={{ y: 3 }}
            whileTap={{ y: 12 }}
            aria-label={lightsOn ? 'Pull chain to turn lights off' : 'Pull chain to turn lights on'}
            title="Pull or click chain to toggle lights"
            style={{ transformOrigin: 'top center' }}
            className={`group absolute right-[20px] flex flex-col items-center cursor-grab active:cursor-grabbing focus:outline-none z-20 ${
              compact ? 'top-[40px]' : 'top-[48px]'
            }`}
          >
            {/* Beaded Gold Chain Links */}
            <div className="flex flex-col items-center gap-[1.5px]">
              {Array.from({ length: compact ? 9 : 11 }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-[3.5px] w-[3.5px] rounded-full transition-colors ${
                    lightsOn
                      ? 'bg-[#C9A65B] shadow-[0_0_2px_rgba(255,240,180,0.6)]'
                      : 'bg-[#8F7441]'
                  }`}
                />
              ))}
            </div>

            {/* Crystal / Brass Teardrop Pull Finial */}
            <span
              className={`mt-[1px] flex h-4.5 w-3 items-center justify-center rounded-full border transition-all duration-300 group-hover:scale-110 ${
                lightsOn
                  ? 'border-[#E6C67C] bg-gradient-to-b from-white via-[#FFF7D6] to-[#D6B15E] shadow-[0_0_10px_rgba(255,235,160,0.85)]'
                  : 'border-[#7E6536] bg-gradient-to-b from-[#9E8046] to-[#57431F] shadow-sm'
              }`}
            >
              <span className="h-2 w-1 rounded-full bg-white/50" />
            </span>
          </motion.button>
        </div>
      </div>

      {/* Lights Status Caption */}
      <div className="relative z-10 mt-1 text-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={lightsOn ? 'on' : 'off'}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.18 }}
            className={`font-['Playfair_Display',Georgia,serif] text-[15px] font-bold tracking-tight ${
              lightsOn ? 'text-[#142314]' : 'text-white'
            }`}
          >
            {lightsOn ? 'Lights on' : 'Lights off'}
          </motion.p>
        </AnimatePresence>
        <p
          className={`text-[10.5px] font-medium transition-colors duration-300 ${
            lightsOn ? 'text-[#6A675D]' : 'text-white/55'
          }`}
        >
          {lightsOn ? 'Pull the chain to dim the room' : 'Pull the chain to light the room'}
        </p>
      </div>
    </div>
  );
};
