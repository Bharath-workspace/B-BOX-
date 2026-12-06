import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Image as ImageIcon, AlertCircle } from 'lucide-react';
import { imagePersistenceService } from '../services/imagePersistenceService';
import { imagePrefetchService } from '../services/imagePrefetchService';

interface GeneratedImageProps {
  imageId: string;
  chatId: string;
  userId: string | null;
  prompt: string;
  aspectRatio?: string;
  fallbackBase64?: string;
  initialImageUrl?: string;
  onClick: (resolvedUrl: string) => void;
}

const normalizeDataUrl = (raw: string): string =>
  raw.startsWith('data:') ? raw : `data:image/png;base64,${raw}`;

export const GeneratedImage: React.FC<GeneratedImageProps> = React.memo(({
  imageId,
  chatId,
  userId,
  prompt,
  aspectRatio = '16:9',
  fallbackBase64,
  initialImageUrl,
  onClick
}) => {
  const initialCanonical = initialImageUrl
    ? initialImageUrl
    : fallbackBase64
      ? normalizeDataUrl(fallbackBase64)
      : '';

  const [canonicalUrl, setCanonicalUrl] = useState<string>(initialCanonical);
  const [imageUrl, setImageUrl] = useState<string>(() =>
    initialCanonical ? imagePrefetchService.getResolvedUrl(initialCanonical) : ''
  );
  const [status, setStatus] = useState<'Generating' | 'Restoring' | 'Completed' | 'Failed'>(() => {
    if (initialCanonical) return 'Completed';
    return 'Restoring';
  });
  const [retryCount, setRetryCount] = useState<number>(0);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const isLoadedRef = useRef<boolean>(false);

  const updateLoaded = useCallback((loaded: boolean) => {
    isLoadedRef.current = loaded;
    setIsLoaded(loaded);
  }, []);

  // Retain active canonical URL so LRU eviction never revokes an actively displayed Blob URL
  useEffect(() => {
    if (!canonicalUrl) return;
    imagePrefetchService.retain(canonicalUrl);
    return () => {
      imagePrefetchService.release(canonicalUrl);
    };
  }, [canonicalUrl]);

  // Subscribe to prefetch completion for canonicalUrl so fast worker downloads upgrade src if still loading
  useEffect(() => {
    if (!canonicalUrl) return;
    void imagePrefetchService.prefetch(canonicalUrl, 'high');
    const unsubscribe = imagePrefetchService.subscribe(canonicalUrl, (resolved) => {
      if (!resolved) return;
      setImageUrl((prev) => {
        if (prev === resolved) return prev;
        // Avoid flickering if the canonical HTTP image has already finished loading
        if (isLoadedRef.current && prev === canonicalUrl) return prev;
        return resolved;
      });
    });
    return unsubscribe;
  }, [canonicalUrl]);

  useEffect(() => {
    let active = true;

    const applyResolvedImage = (targetCanonical: string) => {
      const resolved = imagePrefetchService.getResolvedUrl(targetCanonical);
      setCanonicalUrl(targetCanonical);
      setImageUrl(resolved);
      setStatus('Completed');
      void imagePrefetchService.prefetch(targetCanonical, 'high');
    };

    const findImage = async () => {
      // 1. Initial assignment from parameters
      if (initialImageUrl) {
        applyResolvedImage(initialImageUrl);
        return;
      }

      // 2. Direct data present in memory - render immediately with zero delay
      if (fallbackBase64) {
        applyResolvedImage(normalizeDataUrl(fallbackBase64));
        return;
      }

      // If user is not authenticated or image ID format is not database-stored
      if (!userId || !imageId || imageId.startsWith('guest-')) {
        setStatus('Failed');
        return;
      }

      setStatus('Restoring');
      updateLoaded(false);

      try {
        const result = await imagePersistenceService.getOrRestoreImageUrls(userId, imageId);

        if (!active) return;

        if (result.status === 'Completed' && result.thumbnail) {
          applyResolvedImage(result.thumbnail);
          if (result.original && result.original !== result.thumbnail) {
            void imagePrefetchService.prefetch(result.original, 'normal');
          }
          setRetryCount(0);
        } else if (result.status === 'Generating' || result.status === 'Restoring') {
          setStatus('Restoring');
          if (retryCount < 5) {
            setTimeout(() => {
              if (active) setRetryCount(prev => prev + 1);
            }, 1500);
          } else {
            fallbackToStaticOrError();
          }
        } else {
          triggerRecovery();
        }
      } catch (err) {
        console.error("Error inside GeneratedImage fetch:", err);
        if (active) triggerRecovery();
      }
    };

    const triggerRecovery = () => {
      if (!active) return;
      if (retryCount < 3) {
        setTimeout(() => {
          if (active) setRetryCount(prev => prev + 1);
        }, 2000);
      } else {
        fallbackToStaticOrError();
      }
    };

    const fallbackToStaticOrError = () => {
      if (fallbackBase64) {
        applyResolvedImage(normalizeDataUrl(fallbackBase64));
      } else {
        setStatus('Failed');
      }
    };

    findImage();

    return () => {
      active = false;
    };
  }, [imageId, userId, retryCount, fallbackBase64, initialImageUrl, updateLoaded]);

  const handleImageClick = useCallback(() => {
    if (status !== 'Completed' || (!canonicalUrl && !imageUrl)) return;
    onClick(canonicalUrl || imageUrl);
  }, [status, canonicalUrl, imageUrl, onClick]);

  const handleImageLoad = useCallback(() => {
    updateLoaded(true);
  }, [updateLoaded]);

  const handleImageError = useCallback(() => {
    // If a prefetched blob URL failed for any reason, evict it and fall back to the canonical URL
    if (canonicalUrl && imageUrl !== canonicalUrl) {
      imagePrefetchService.evict(canonicalUrl);
      setImageUrl(canonicalUrl);
      return;
    }
    setStatus('Failed');
  }, [canonicalUrl, imageUrl]);

  return (
    <div className="relative mt-5 max-w-xl overflow-hidden rounded-3xl select-none">
      <AnimatePresence mode="wait">
        {status === 'Restoring' && (
          <motion.div
            key="loading-box"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="glass-surface glass-shimmer flex flex-col items-center justify-center p-8 rounded-3xl border border-blue-500/15 min-h-[180px] w-full"
          >
            <div className="relative flex items-center justify-center">
              <ImageIcon className="w-8 h-8 text-blue-500/60 animate-pulse" />
            </div>
          </motion.div>
        )}

        {status === 'Failed' && (
          <motion.div
            key="error-box"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center p-6 bg-rose-500/5 dark:bg-rose-500/10 border border-rose-500/20 rounded-3xl min-h-[140px] w-full"
          >
            <AlertCircle className="w-8 h-8 text-rose-500 mb-2" />
            <span className="text-xs text-rose-600 dark:text-rose-400 font-medium font-mono text-center px-4">
              Unable to load image. Please try generating it again.
            </span>
          </motion.div>
        )}

        {status === 'Completed' && imageUrl && (
          <motion.div
            key="image-content"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="group relative cursor-pointer rounded-3xl transition-all duration-300 hover:shadow-[0_0_28px_rgba(59,130,246,0.28)] dark:hover:shadow-[0_0_28px_rgba(56,189,248,0.22)]"
            onClick={handleImageClick}
          >
            {/* Soft glass shimmer loader underneath for instantaneous seamless rendering */}
            {!isLoaded && (
              <div className="absolute inset-0 glass-surface glass-shimmer rounded-3xl" />
            )}
            
            <img
              src={imageUrl}
              alt={prompt || "Generated Image"}
              onLoad={handleImageLoad}
              onError={handleImageError}
              className={`rounded-3xl border border-slate-200/60 dark:border-white/10 transition-all duration-300 group-hover:scale-[1.015] object-contain w-full max-h-[500px] shadow-sm ${
                isLoaded ? 'opacity-100 filter-none' : 'opacity-0 blur-sm'
              }`}
              decoding="async"
              referrerPolicy="no-referrer"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
