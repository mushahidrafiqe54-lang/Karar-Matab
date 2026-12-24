import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Film, ArrowRight, Sparkles, ExternalLink, Loader2, ShoppingCart } from 'lucide-react';
import type { StoreVideo } from '../types/store';
import {
  resolveClientVideoSource,
  isSafeHttpWebUrl,
  isSafeVideoStreamUrl,
  type ResolvedVideoSource,
} from '../utils/videoUrl';

interface UniversalVideoPlayerProps {
  videoUrl: string;
  title: string;
  posterUrl?: string;
  compact?: boolean;
  onResolvedMeta?: (meta: { platform: string; thumbnailUrl?: string; canonicalUrl?: string }) => void;
}

export const UniversalVideoPlayer: React.FC<UniversalVideoPlayerProps> = ({
  videoUrl,
  title,
  posterUrl,
  compact = false,
  onResolvedMeta,
}) => {
  const clientInitial = useMemo(() => resolveClientVideoSource(videoUrl), [videoUrl]);
  const [resolved, setResolved] = useState<ResolvedVideoSource>(clientInitial);
  const [resolving, setResolving] = useState<boolean>(Boolean(clientInitial.needsServerResolve));
  const [serverChecked, setServerChecked] = useState<boolean>(false);

  useEffect(() => {
    setResolved(clientInitial);
    setServerChecked(false);

    if (!clientInitial.needsServerResolve || !clientInitial.normalizedUrl) {
      setResolving(false);
      onResolvedMeta?.({
        platform: clientInitial.platform,
        thumbnailUrl: clientInitial.autoThumbnailUrl,
        canonicalUrl: clientInitial.normalizedUrl,
      });
      return;
    }

    const controller = new AbortController();
    setResolving(true);

    fetch(`/api/videos/resolve?url=${encodeURIComponent(clientInitial.normalizedUrl)}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (controller.signal.aborted || !data) return;
        setServerChecked(true);
        const nextKind =
          data.kind === 'embed' && data.embedUrl && isSafeHttpWebUrl(data.embedUrl)
            ? 'embed'
            : data.kind === 'video' && data.streamUrl && isSafeVideoStreamUrl(data.streamUrl)
            ? 'video'
            : 'external';

        const nextState: ResolvedVideoSource = {
          kind: nextKind,
          platform: typeof data.platform === 'string' && data.platform ? data.platform : clientInitial.platform,
          originalUrl: videoUrl,
          normalizedUrl:
            typeof data.canonicalUrl === 'string' && isSafeHttpWebUrl(data.canonicalUrl)
              ? data.canonicalUrl
              : clientInitial.normalizedUrl,
          embedUrl:
            nextKind === 'embed' && isSafeHttpWebUrl(data.embedUrl) ? data.embedUrl : undefined,
          streamUrl:
            nextKind === 'video' && isSafeVideoStreamUrl(data.streamUrl) ? data.streamUrl : undefined,
          autoThumbnailUrl:
            typeof data.thumbnailUrl === 'string' && isSafeHttpWebUrl(data.thumbnailUrl)
              ? data.thumbnailUrl
              : clientInitial.autoThumbnailUrl,
          isVertical: Boolean(data.isVertical ?? clientInitial.isVertical),
        };
        setResolved(nextState);
        onResolvedMeta?.({
          platform: nextState.platform,
          thumbnailUrl: nextState.autoThumbnailUrl,
          canonicalUrl: nextState.normalizedUrl,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setServerChecked(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setResolving(false);
        }
      });

    return () => controller.abort();
  }, [videoUrl, clientInitial]);

  const handleNativeVideoError = async () => {
    if (!serverChecked && resolved.normalizedUrl && isSafeHttpWebUrl(resolved.normalizedUrl)) {
      setResolving(true);
      setServerChecked(true);
      try {
        const res = await fetch(
          `/api/videos/resolve?url=${encodeURIComponent(resolved.normalizedUrl)}`
        );
        if (res.ok) {
          const data = await res.json();
          if (data.kind === 'embed' && data.embedUrl && isSafeHttpWebUrl(data.embedUrl)) {
            setResolved((prev) => ({
              ...prev,
              kind: 'embed',
              platform: data.platform || prev.platform,
              embedUrl: data.embedUrl,
              autoThumbnailUrl: data.thumbnailUrl || prev.autoThumbnailUrl,
              isVertical: Boolean(data.isVertical ?? prev.isVertical),
            }));
            return;
          }
          if (
            data.kind === 'video' &&
            data.streamUrl &&
            data.streamUrl !== resolved.streamUrl &&
            isSafeVideoStreamUrl(data.streamUrl)
          ) {
            setResolved((prev) => ({
              ...prev,
              kind: 'video',
              platform: data.platform || prev.platform,
              streamUrl: data.streamUrl,
              autoThumbnailUrl: data.thumbnailUrl || prev.autoThumbnailUrl,
            }));
            return;
          }
        }
      } catch {
        // Fall through to external fallback
      } finally {
        setResolving(false);
      }
    }

    setResolved((prev) => ({
      ...prev,
      kind: 'external',
    }));
  };

  const effectivePoster = posterUrl || resolved.autoThumbnailUrl || undefined;
  const openHref = isSafeHttpWebUrl(resolved.normalizedUrl)
    ? resolved.normalizedUrl
    : isSafeHttpWebUrl(videoUrl)
    ? videoUrl
    : '';

  if (resolving) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-black text-white/80">
        <Loader2 className="h-7 w-7 animate-spin text-[#86EFAC]" />
        <span className="text-xs font-semibold">Loading {resolved.platform} video...</span>
      </div>
    );
  }

  if (resolved.kind === 'embed' && resolved.embedUrl && isSafeHttpWebUrl(resolved.embedUrl)) {
    if (resolved.isVertical && !compact) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-black py-2">
          <div className="h-full max-h-[500px] aspect-[9/16] w-auto overflow-hidden rounded-xl bg-black shadow-lg">
            <iframe
              key={resolved.embedUrl}
              src={resolved.embedUrl}
              title={title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="h-full w-full border-0"
            />
          </div>
        </div>
      );
    }

    return (
      <iframe
        key={resolved.embedUrl}
        src={resolved.embedUrl}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className="h-full w-full border-0"
      />
    );
  }

  if (resolved.kind === 'video' && resolved.streamUrl && isSafeVideoStreamUrl(resolved.streamUrl)) {
    return (
      <video
        key={resolved.streamUrl}
        src={resolved.streamUrl}
        poster={effectivePoster}
        controls
        playsInline
        preload="metadata"
        onError={handleNativeVideoError}
        className="h-full w-full object-contain bg-black"
      />
    );
  }

  // Fallback Card when external host blocks inline embedding
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#0B1B10] via-[#0B0C0E] to-[#022C0D] p-5 text-center text-white">
      {effectivePoster && (
        <img
          src={effectivePoster}
          alt={title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-30 blur-[1px]"
        />
      )}
      <div className="relative z-10 flex max-w-sm flex-col items-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#0AA725] text-white shadow-lg shadow-[#0AA725]/35">
          <Play className="h-6 w-6 fill-current ml-0.5" />
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#86EFAC]">
          {resolved.platform}
        </p>
        <h4 className="mt-1 text-sm font-extrabold text-white line-clamp-2">{title}</h4>
        {openHref && (
          <a
            href={openHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[#0B0C0E] shadow hover:bg-[#C9E828] hover:text-[#022C0D] transition-colors"
          >
            <span>Watch Video on {resolved.platform}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
};

interface VideoShowcaseSectionProps {
  videos: StoreVideo[];
  onViewProduct?: (productId: string) => void;
  onAddToCartProduct?: (productId: string) => void;
  getProductImage?: (productId?: string) => string | undefined;
  getProductPriceLabel?: (productId?: string) => string | undefined;
}

export const VideoShowcaseSection: React.FC<VideoShowcaseSectionProps> = ({
  videos,
  onViewProduct,
  onAddToCartProduct,
  getProductImage,
  getProductPriceLabel,
}) => {
  const [activeId, setActiveId] = useState<string>(videos[0]?.id || '');
  const [activeMeta, setActiveMeta] = useState<{
    platform: string;
    thumbnailUrl?: string;
    canonicalUrl?: string;
  } | null>(null);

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
  const activeClientSource = resolveClientVideoSource(activeVideo.videoUrl);
  const activePoster =
    activeVideo.thumbnailUrl ||
    activeMeta?.thumbnailUrl ||
    activeClientSource.autoThumbnailUrl ||
    getProductImage?.(activeVideo.productId) ||
    undefined;

  const isVerticalStage = Boolean(activeClientSource.isVertical);
  const externalWatchHref = isSafeHttpWebUrl(activeMeta?.canonicalUrl || '')
    ? activeMeta!.canonicalUrl!
    : isSafeHttpWebUrl(activeClientSource.normalizedUrl)
    ? activeClientSource.normalizedUrl
    : '';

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
          <div
            className={`relative w-full bg-black ${
              isVerticalStage ? 'h-[430px] sm:h-[490px]' : 'aspect-video'
            }`}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={activeVideo.id}
                initial={{ opacity: 0.4, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0.4 }}
                transition={{ duration: 0.25 }}
                className="h-full w-full"
              >
                <UniversalVideoPlayer
                  videoUrl={activeVideo.videoUrl}
                  title={activeVideo.title}
                  posterUrl={activePoster}
                  onResolvedMeta={setActiveMeta}
                />
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-gradient-to-b from-[#13161A] to-[#0B0C0E] text-white">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0AA725]/20 border border-[#0AA725]/40 px-2.5 py-0.5 text-[10px] font-bold text-[#86EFAC]">
                  <Sparkles className="h-2.5 w-2.5" />
                  Official Karar Matab Video
                </span>
                {(activeMeta?.platform || activeClientSource.platform) && (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/80">
                    {activeMeta?.platform || activeClientSource.platform}
                  </span>
                )}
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

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {externalWatchHref && (
                <a
                  href={externalWatchHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/5 px-3 py-2 text-[11px] font-bold text-white/90 hover:bg-white/15 transition-colors"
                  title="Open source video link in a new tab"
                >
                  <span>Source</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {activeVideo.productId && onAddToCartProduct && (
                <button
                  type="button"
                  onClick={() => onAddToCartProduct(activeVideo.productId!)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#0AA725] text-white px-3.5 py-2 text-xs font-extrabold shadow-sm hover:bg-[#098d20] transition-colors cursor-pointer"
                >
                  <ShoppingCart className="h-3.5 w-3.5" />
                  <span>
                    Add{getProductPriceLabel?.(activeVideo.productId) ? ` · ${getProductPriceLabel(activeVideo.productId)}` : ' to Cart'}
                  </span>
                </button>
              )}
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
          </div>
        </motion.div>
      </div>

      {/* Playlist Sidebar */}
      {videos.length > 1 && (
        <div className="lg:col-span-5 flex flex-col gap-2.5 max-h-[430px] overflow-y-auto pr-1">
          {videos.map((vid, idx) => {
            const selected = vid.id === activeVideo.id;
            const resolvedThumbMeta = resolveClientVideoSource(vid.videoUrl);
            const thumb =
              vid.thumbnailUrl ||
              resolvedThumbMeta.autoThumbnailUrl ||
              getProductImage?.(vid.productId);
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
                    {resolvedThumbMeta.platform || `Video ${idx + 1}`}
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
