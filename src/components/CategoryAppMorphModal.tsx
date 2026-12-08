import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CategoryItem } from '../data/catalog';
import { CategoryIcon } from './CategoryIcons';
import { GlowingOrbitalRing } from './MotionPrimitives';

const MORPH_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 32,
  mass: 0.88,
};

const CATEGORY_SPLASH_GRADIENTS: Record<string, string> = {
  'cat-plan': 'linear-gradient(145deg, #0D3B23 0%, #19623D 52%, #298153 100%)',
  'cat-joint': 'linear-gradient(145deg, #103A29 0%, #1F6B4B 52%, #318962 100%)',
  'cat-mens': 'linear-gradient(145deg, #0E3D28 0%, #1C6645 52%, #2B845B 100%)',
  'cat-immunity': 'linear-gradient(145deg, #0F3F23 0%, #1B683B 52%, #2E8A55 100%)',
  'cat-hair': 'linear-gradient(145deg, #134125 0%, #246C3E 52%, #358C54 100%)',
  'cat-oils': 'linear-gradient(145deg, #0E3C26 0%, #1A6341 52%, #2A8158 100%)',
};

interface CategoryAppMorphModalProps {
  openedCategoryId: string | null;
  categories: CategoryItem[];
  isHomeRoute: boolean;
  onClose: () => void;
  onOpenFullPage: (categoryId: string) => void;
}

export const CategoryAppMorphModal: React.FC<CategoryAppMorphModalProps> = ({
  openedCategoryId,
  categories,
  isHomeRoute,
  onClose,
  onOpenFullPage,
}) => {
  const onCloseRef = React.useRef(onClose);
  const onOpenFullPageRef = React.useRef(onOpenFullPage);
  onCloseRef.current = onClose;
  onOpenFullPageRef.current = onOpenFullPage;

  const activeCategory = openedCategoryId
    ? categories.find((c) => c.id === openedCategoryId) || null
    : null;

  useEffect(() => {
    if (!openedCategoryId) return;

    // 1. After ~2.75s of the 3-second orbital splash, swap route silently underneath
    const navTimer = window.setTimeout(() => {
      onOpenFullPageRef.current(openedCategoryId);
    }, 2750);

    // 2. Lift the splash curtain smoothly at 3.0s to reveal the full category page underneath
    const closeTimer = window.setTimeout(() => {
      onCloseRef.current();
    }, 3000);

    return () => {
      window.clearTimeout(navTimer);
      window.clearTimeout(closeTimer);
    };
  }, [openedCategoryId]);

  const splashGradient = activeCategory
    ? CATEGORY_SPLASH_GRADIENTS[activeCategory.id] || CATEGORY_SPLASH_GRADIENTS['cat-plan']
    : CATEGORY_SPLASH_GRADIENTS['cat-plan'];

  return (
    <AnimatePresence>
      {activeCategory && (
        <motion.div
          key={`category-fullscreen-splash-${activeCategory.id}`}
          layoutId={isHomeRoute ? `category-app-morph-${activeCategory.id}` : undefined}
          initial={isHomeRoute ? undefined : { opacity: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } }}
          transition={MORPH_SPRING}
          onClick={() => {
            onOpenFullPageRef.current(activeCategory.id);
            onCloseRef.current();
          }}
          style={{ background: splashGradient }}
          role="status"
          aria-live="polite"
          aria-label={`Opening ${activeCategory.label}`}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 text-center text-white cursor-pointer select-none"
        >
          <motion.div
            initial={{ scale: 0.78, opacity: 0.7 }}
            animate={{ scale: 1.28, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 280, damping: 22 }}
            className="flex items-center justify-center"
          >
            <GlowingOrbitalRing
              tone="gold"
              ringPadding="p-[6px]"
              innerClassName="bg-white/95 rounded-full p-2 shadow-[0_24px_65px_rgba(0,0,0,0.36)]"
            >
              <CategoryIcon id={activeCategory.id} />
            </GlowingOrbitalRing>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12, duration: 0.28 }}
            className="mt-9 text-2xl sm:text-4xl font-extrabold tracking-tight text-white"
          >
            {activeCategory.label}
          </motion.h2>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.88 }}
            transition={{ delay: 0.2, duration: 0.25 }}
            className="mt-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-100"
          >
            Karar Matab · Unani Remedies
          </motion.p>

          <div className="mt-6 h-1 w-44 overflow-hidden rounded-full bg-white/20">
            <motion.div
              key={`progress-${activeCategory.id}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 2.9, ease: 'linear' }}
              style={{ transformOrigin: 'left center' }}
              className="h-full w-full rounded-full bg-gradient-to-r from-[#4ADE80] via-[#C9E828] to-[#FACC15]"
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
