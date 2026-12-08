import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Film, ArrowRight, Sparkles } from 'lucide-react';
import type { StoreVideo } from '../types/store';

interface VideoShowcaseSectionProps {
  videos: StoreVideo[];
  onViewProduct?: (productId: string) => void;
  getProductImage?: (productId?: string) => string | undefined;
}

function getEmbedUrl(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url) return null;

  // YouTube (watch, youtu.be, shorts, embed)
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/
  );
  if (ytMatch?.[1]) {
    return `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`;
  }

  // Vimeo
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch?.[1]) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  }

  return null;
}

export const VideoShowcaseSection: React.FC<VideoShowcaseSectionProps> = ({
  videos,
  onViewProduct,
  getProductImage,
}) => {
  const [activeId, setActiveId] = useState<string>(videos[0]?.id || '');

  useEffect(() => {
    if (videos.length > 0 && !videos.some((v) => v.id === activeId)) {
      setActiveId(videos[0].id);
    }
  }, [videos, activeId]);

  if (videos.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#CBE7C8] dark:border-emerald-900 bg-[#F7FBF6] dark:bg-[#0D2112] px-6 py-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#023F12]/10 dark:bg-emerald-500/15 text-[#023F12] dark:text-[#86EFAC]">
          <Film className="h-6 w-6" />
        </div>
        <h3 className="text-sm font-extrabold text-[#142314] dark:text-white">
          Karar Matab Video Showcase
        </h3>
        <p className="mt-1 max-w-md mx-auto text-xs text-gray-600 dark:text-emerald-200/75 leading-relaxed">
          Authentic Unani formulation preparation, Hakeem guidance, and remedy demonstrations published by our Admin will appear here.
        </p>
      </div>
    );
  }

  const activeVideo = videos.find((v) => v.id === activeId) || videos[0];
  const embedUrl = getEmbedUrl(activeVideo.videoUrl);
  const activePoster =
    activeVideo.thumbnailUrl || getProductImage?.(activeVideo.productId) || undefined;

  return (
    <div
      className={`grid grid-cols-1 gap-5 ${
        videos.length > 1 ? 'lg:grid-cols-12' : 'max-w-[780px] mx-auto'
      }`}
    >
      {/* Main Featured Cinema Player */}
      <div className={videos.length > 1 ? 'lg:col-span-7' : 'w-full'}>
        <motion.div
          layout
          className="overflow-hidden rounded-[22px] border border-white/10 bg-[#0B0C0E] shadow-[0_18px_48px_rgba(0,0,0,0.22)]"
        >
          <div className="relative aspect-video w-full bg-black">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeVideo.id}
                initial={{ opacity: 0.4, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0.4 }}
                transition={{ duration: 0.25 }}
                className="h-full w-full"
              >
                {embedUrl ? (
                  <iframe
                    src={embedUrl}
                    title={activeVideo.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full border-0"
                  />
                ) : (
                  <video
                    key={activeVideo.videoUrl}
                    src={activeVideo.videoUrl}
                    poster={activePoster}
                    controls
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-contain bg-black"
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-gradient-to-b from-[#13161A] to-[#0B0C0E] text-white">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0AA725]/20 border border-[#0AA725]/40 px-2.5 py-0.5 text-[10px] font-bold text-[#86EFAC]">
                  <Sparkles className="h-2.5 w-2.5" />
                  Official Karar Matab Video
                </span>
              </div>
              <h3 className="text-base font-extrabold tracking-tight text-white truncate">
                {activeVideo.title}
              </h3>
              {activeVideo.caption && (
                <p className="mt-1 text-xs text-white/75 leading-relaxed line-clamp-2">
                  {activeVideo.caption}
                </p>
              )}
            </div>

            {activeVideo.productId && onViewProduct && (
              <button
                type="button"
                onClick={() => onViewProduct(activeVideo.productId!)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white text-[#0B0C0E] px-4 py-2 text-xs font-extrabold shadow-sm hover:bg-[#C9E828] hover:text-[#022C0D] transition-colors cursor-pointer"
              >
                <span>{activeVideo.productTitle || 'View Remedy'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </motion.div>
      </div>

      {/* Playlist Sidebar */}
      {videos.length > 1 && (
        <div className="lg:col-span-5 flex flex-col gap-2.5 max-h-[430px] overflow-y-auto pr-1">
          {videos.map((vid, idx) => {
            const selected = vid.id === activeVideo.id;
            const thumb = vid.thumbnailUrl || getProductImage?.(vid.productId);
            return (
              <motion.button
                key={vid.id}
                type="button"
                whileHover={{ x: 3 }}
                transition={{ duration: 0.18 }}
                onClick={() => setActiveId(vid.id)}
                className={`flex items-center gap-3.5 rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#0B0C0E] border-emerald-500/50 text-white shadow-md'
                    : 'bg-[#F3F4F6] dark:bg-[#0D2112] border-black/6 dark:border-emerald-900 text-[#142314] dark:text-white hover:border-[#0AA725]/50'
                }`}
              >
                <div className="relative flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/85">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={vid.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover opacity-85"
                    />
                  ) : (
                    <Film className="h-5 w-5 text-emerald-300/80" />
                  )}
                  <span
                    className={`absolute inset-0 flex items-center justify-center ${
                      selected ? 'bg-black/35' : 'bg-black/25'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full ${
                        selected
                          ? 'bg-[#C9E828] text-[#022C0D]'
                          : 'bg-white/90 text-[#023F12]'
                      }`}
                    >
                      <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                    </span>
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      selected ? 'text-[#86EFAC]' : 'text-[#0AA725]'
                    }`}
                  >
                    Video {idx + 1}
                    {vid.productTitle ? ` • ${vid.productTitle}` : ''}
                  </span>
                  <h4 className="mt-0.5 text-[13px] font-extrabold leading-snug line-clamp-2">
                    {vid.title}
                  </h4>
                  {vid.caption && (
                    <p
                      className={`mt-0.5 text-[11px] line-clamp-1 ${
                        selected ? 'text-white/70' : 'text-gray-500 dark:text-emerald-200/70'
                      }`}
                    >
                      {vid.caption}
                    </p>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
};
