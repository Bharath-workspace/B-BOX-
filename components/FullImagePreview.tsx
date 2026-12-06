import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Download, 
  ChevronLeft, 
  ChevronRight, 
  Copy, 
  Share2, 
  Bookmark, 
  HardDrive, 
  Check, 
  ZoomIn, 
  ZoomOut, 
  RefreshCw,
  Sparkles,
  Video
} from 'lucide-react';
import { galleryService } from '../services/galleryService';
import { imagePrefetchService } from '../services/imagePrefetchService';

export interface FullscreenImageItem {
  url: string;
  id?: string;
  prompt?: string;
  aspectRatio?: string;
}

interface FullImagePreviewProps {
  imageUrl: string;
  onClose: () => void;
  // Scoped to current conversation only
  conversationImages?: FullscreenImageItem[];
  currentPrompt?: string;
  userId?: string | null;
  onRequireAuth?: () => void;
  onUseAsVideoReference?: (imageUrl: string, prompt?: string) => void;
  theme?: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
}

const EMPTY_CONVERSATION_IMAGES: FullscreenImageItem[] = [];

export const FullImagePreview: React.FC<FullImagePreviewProps> = ({ 
  imageUrl, 
  onClose,
  conversationImages = EMPTY_CONVERSATION_IMAGES,
  currentPrompt = '',
  userId = null,
  onRequireAuth,
  onUseAsVideoReference,
  theme = 'dark',
  uiStyle = 'glass'
}) => {
  // Normalize conversation images list with stable reference
  const imageList = React.useMemo(
    () => (conversationImages.length > 0 ? conversationImages : [{ url: imageUrl, prompt: currentPrompt }]),
    [conversationImages, imageUrl, currentPrompt]
  );

  const initialIndex = imageList.findIndex(img => img.url === imageUrl);
  const [currentIndex, setCurrentIndex] = useState(initialIndex >= 0 ? initialIndex : 0);

  const activeImage = imageList[currentIndex] || { url: imageUrl, prompt: currentPrompt };
  const currentUrl = activeImage.url;
  const currentImagePrompt = activeImage.prompt || currentPrompt;

  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isImgLoaded, setIsImgLoaded] = useState(false);
  const [displayUrl, setDisplayUrl] = useState<string>(() => imagePrefetchService.getResolvedUrl(currentUrl));
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [isSavingGallery, setIsSavingGallery] = useState(false);

  // Gesture state: Right-click drag-to-close on desktop
  const isRightClickDragging = useRef(false);
  const rightClickStart = useRef({ x: 0, y: 0 });
  const isLeftClickDragging = useRef(false);
  const leftClickStart = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // Resolve current display URL from prefetch cache & prefetch adjacent images with high priority
  useEffect(() => {
    setDisplayUrl(imagePrefetchService.getResolvedUrl(currentUrl));
    if (!currentUrl) return;
    imagePrefetchService.retain(currentUrl);
    void imagePrefetchService.prefetch(currentUrl, 'high');

    const prevItem = imageList[currentIndex - 1];
    const nextItem = imageList[currentIndex + 1];
    if (prevItem?.url) void imagePrefetchService.prefetch(prevItem.url, 'high');
    if (nextItem?.url) void imagePrefetchService.prefetch(nextItem.url, 'high');

    const unsub = imagePrefetchService.subscribe(currentUrl, (resolved) => {
      if (resolved) setDisplayUrl(resolved);
    });
    return () => {
      unsub();
      imagePrefetchService.release(currentUrl);
    };
  }, [currentUrl, currentIndex, imageList]);

  // Sync index when initial imageUrl changes
  useEffect(() => {
    const idx = imageList.findIndex(img => img.url === imageUrl);
    if (idx >= 0) setCurrentIndex(idx);
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setIsImgLoaded(false);
  }, [imageUrl, imageList]);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Keyboard navigation & Shortcuts
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowLeft') {
      if (currentIndex > 0) {
        setCurrentIndex(prev => prev - 1);
        setScale(1);
        setOffset({ x: 0, y: 0 });
      }
    } else if (e.key === 'ArrowRight') {
      if (currentIndex < imageList.length - 1) {
        setCurrentIndex(prev => prev + 1);
        setScale(1);
        setOffset({ x: 0, y: 0 });
      }
    }
  }, [currentIndex, imageList.length, onClose]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Navigate Previous
  const handlePrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
      setScale(1);
      setOffset({ x: 0, y: 0 });
    }
  };

  // Navigate Next
  const handleNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (currentIndex < imageList.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setScale(1);
      setOffset({ x: 0, y: 0 });
    }
  };

  // Helper to convert Image URL to Blob
  const getImageBlob = async (url: string): Promise<Blob> => {
    if (url.startsWith('data:')) {
      const parts = url.split(',');
      const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
      const bstr = atob(parts[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      return new Blob([u8arr], { type: mime });
    }

    const res = await fetch(url, { mode: 'cors' });
    return await res.blob();
  };

  // Action A — Save to device
  const handleSaveToDevice = async () => {
    setShowDownloadMenu(false);
    try {
      const blob = await getImageBlob(currentUrl);
      const dateStr = new Date().toISOString().split('T')[0];
      const filename = `bbox-generated-image-${dateStr}.png`;

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);
      showToast("Saved to device");
    } catch (err) {
      console.error("Save to device error:", err);
      // Fallback direct link download
      const link = document.createElement('a');
      link.href = currentUrl;
      link.download = `bbox-image-${Date.now()}.png`;
      link.target = '_blank';
      link.click();
      showToast("Download started");
    }
  };

  // Action B — Copy image
  const handleCopyImage = async () => {
    setShowDownloadMenu(false);
    try {
      if (!navigator.clipboard || !window.ClipboardItem) {
        showToast("Clipboard image copy not supported in this browser", "error");
        return;
      }

      // Convert to clean PNG Blob via canvas for maximum browser clipboard support
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = currentUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error("Could not get 2D canvas context");
      ctx.drawImage(img, 0, 0);

      canvas.toBlob(async (blob) => {
        if (!blob) {
          showToast("Failed to convert image for clipboard", "error");
          return;
        }
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob })
        ]);
        showToast("Image copied to clipboard!");
      }, 'image/png');
    } catch (err: any) {
      console.warn("Copy image to clipboard warning:", err);
      showToast("Unable to copy image directly to clipboard", "error");
    }
  };

  // Action C — Share image
  const handleShareImage = async () => {
    setShowDownloadMenu(false);
    try {
      const blob = await getImageBlob(currentUrl);
      const file = new File([blob], `bbox-image-${Date.now()}.png`, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'B-Box AI Generated Image',
          text: currentImagePrompt ? `Created with B-Box AI: "${currentImagePrompt}"` : 'Created with B-Box AI'
        });
        showToast("Shared successfully");
      } else if (navigator.share) {
        await navigator.share({
          title: 'B-Box AI Generated Image',
          text: currentImagePrompt ? `Created with B-Box AI: "${currentImagePrompt}"` : 'Created with B-Box AI',
          url: currentUrl.startsWith('http') ? currentUrl : window.location.href
        });
        showToast("Shared link");
      } else {
        // Fallback: copy image or save
        handleSaveToDevice();
        showToast("Sharing not supported; downloaded image instead", "info");
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.warn("Share image error:", err);
        showToast("Sharing unavailable on this device", "error");
      }
    }
  };

  // Action D — Save to B-Box Gallery
  const handleSaveToGallery = async () => {
    setShowDownloadMenu(false);
    setIsSavingGallery(true);
    try {
      await galleryService.saveToGallery(
        userId,
        currentUrl,
        currentImagePrompt || 'B-Box AI Generated Artwork',
        activeImage.aspectRatio || '16:9'
      );
      showToast(userId ? "Saved to your B-Box Gallery!" : "Saved to your Gallery (Guest Session)!");
    } catch (err) {
      console.error("Gallery save error:", err);
      showToast("Failed to save to Gallery. Please try again.", "error");
    } finally {
      setIsSavingGallery(false);
    }
  };

  // Mouse Right-Click Drag-To-Close Gesture (Section 11)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 2) {
      // Right mouse button
      const imgElem = imageRef.current;
      if (imgElem) {
        const rect = imgElem.getBoundingClientRect();
        const relativeX = e.clientX - rect.left;
        // Check if pointer began near the left side of the displayed image (left 40%)
        if (relativeX >= 0 && relativeX <= rect.width * 0.45) {
          isRightClickDragging.current = true;
          rightClickStart.current = { x: e.clientX, y: e.clientY };
        }
      }
    } else if (e.button === 0 && scale > 1) {
      // Left click pan when zoomed
      isLeftClickDragging.current = true;
      leftClickStart.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isRightClickDragging.current) {
      const dx = e.clientX - rightClickStart.current.x;
      if (dx > 0) {
        setOffset({ x: dx * 0.45, y: 0 }); // Elastic pull feedback
      }
    } else if (isLeftClickDragging.current && scale > 1) {
      setOffset({
        x: e.clientX - leftClickStart.current.x,
        y: e.clientY - leftClickStart.current.y
      });
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (isRightClickDragging.current) {
      const dx = e.clientX - rightClickStart.current.x;
      isRightClickDragging.current = false;
      if (dx > 75) {
        // Trigger requested exit gesture
        onClose();
        return;
      }
      setOffset({ x: 0, y: 0 });
    }
    if (isLeftClickDragging.current) {
      isLeftClickDragging.current = false;
    }
  };

  // Touch Swipe for mobile dismissal
  const touchStart = useRef({ x: 0, y: 0 });
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (scale === 1 && e.changedTouches.length === 1) {
      const dx = e.changedTouches[0].clientX - touchStart.current.x;
      const dy = Math.abs(e.changedTouches[0].clientY - touchStart.current.y);
      if (dx > 90 && dy < 60) {
        onClose();
      }
    }
  };

  // Zoom controls
  const handleZoomIn = (e: React.MouseEvent) => {
    e.stopPropagation();
    setScale(prev => Math.min(prev + 0.5, 4));
  };

  const handleZoomOut = (e: React.MouseEvent) => {
    e.stopPropagation();
    setScale(prev => {
      const next = Math.max(prev - 0.5, 1);
      if (next === 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handleResetZoom = (e: React.MouseEvent) => {
    e.stopPropagation();
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const isFirstImage = currentIndex <= 0;
  const isLastImage = currentIndex >= imageList.length - 1;
  const hasMultipleImages = imageList.length > 1;

  return (
    <AnimatePresence>
      <motion.div
        key="full-image-preview-overlay"
        ref={containerRef}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="fixed inset-0 z-[220] bg-black/92 backdrop-blur-lg flex flex-col items-center justify-between select-none overflow-hidden"
        onClick={onClose}
        onContextMenu={(e) => {
          if (isRightClickDragging.current) {
            e.preventDefault();
          }
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Top Header Bar */}
        <div 
          className="w-full h-20 px-6 sm:px-8 flex items-center justify-between z-[230] relative"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Left Side: Image Info or Counter */}
          <div className="flex items-center gap-3">
            {hasMultipleImages && (
              <span className="px-3.5 py-1.5 rounded-full bg-white/10 text-slate-200 text-xs font-mono font-semibold tracking-wider">
                {currentIndex + 1} / {imageList.length}
              </span>
            )}
            {currentImagePrompt && (
              <p className="hidden md:block text-xs font-medium text-slate-400 max-w-md truncate">
                {currentImagePrompt}
              </p>
            )}
          </div>

          {/* Right Side: Use as Video Reference, Download button & Close button */}
          <div className="flex items-center gap-3 relative">
            {onUseAsVideoReference && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onUseAsVideoReference(currentUrl, currentImagePrompt);
                  onClose();
                }}
                className="flex items-center gap-2 px-3.5 py-2.5 bg-white/10 hover:bg-blue-600/80 border border-white/15 rounded-2xl text-xs font-semibold text-white transition-all duration-200 active:scale-95 cursor-pointer"
                title="Animate or use this image as a reference frame in Video Studio"
              >
                <Video className="w-4 h-4 text-blue-300" />
                <span className="hidden sm:inline">Use in Video</span>
              </button>
            )}

            {/* Download Menu Trigger */}
            <div className="relative">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDownloadMenu(prev => !prev);
                }}
                className="flex items-center gap-2 px-4 py-2.5 glass-btn-primary rounded-2xl text-xs font-bold transition-all duration-200 active:scale-95 cursor-pointer"
                aria-label="Download menu"
              >
                <Download className="w-4 h-4" />
                <span>Download</span>
              </button>

              {/* Download Menu Dropdown */}
              <AnimatePresence>
                {showDownloadMenu && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: -8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: -8 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className={`absolute right-0 top-12 w-64 rounded-2xl shadow-2xl p-2 z-[250] flex flex-col gap-1 ${
                      uiStyle === 'glass'
                        ? 'glass-panel-elevated text-white'
                        : 'bg-[#080a0f]/95 backdrop-blur-lg border border-white/15'
                    }`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Action A: Save to device */}
                    <button
                      onClick={handleSaveToDevice}
                      className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    >
                      <HardDrive className="w-4 h-4 text-blue-400 shrink-0" />
                      <div className="flex flex-col">
                        <span>Save to device</span>
                        <span className="text-[10px] text-slate-400 font-normal">Original high-res image</span>
                      </div>
                    </button>

                    {/* Action B: Copy image */}
                    <button
                      onClick={handleCopyImage}
                      className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    >
                      <Copy className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div className="flex flex-col">
                        <span>Copy image</span>
                        <span className="text-[10px] text-slate-400 font-normal">Copy image data to clipboard</span>
                      </div>
                    </button>

                    {/* Action C: Share image */}
                    <button
                      onClick={handleShareImage}
                      className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 text-purple-400 shrink-0" />
                      <div className="flex flex-col">
                        <span>Share image</span>
                        <span className="text-[10px] text-slate-400 font-normal">Native app share sheet</span>
                      </div>
                    </button>

                    {/* Action D: Save to B-Box Gallery */}
                    <button
                      onClick={handleSaveToGallery}
                      disabled={isSavingGallery}
                      className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition-colors border-t border-white/10 mt-1 pt-2 cursor-pointer"
                    >
                      <Bookmark className="w-4 h-4 text-amber-400 shrink-0" />
                      <div className="flex flex-col">
                        <span>Save to B-Box Gallery</span>
                        <span className="text-[10px] text-slate-400 font-normal">Store in private library</span>
                      </div>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Close Button: Far right position per Section 8 */}
            <button
              onClick={onClose}
              aria-label="Close Preview"
              className="p-2.5 bg-white/10 hover:bg-rose-600 rounded-2xl text-white transition-all duration-200 active:scale-95"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Center Main Image Canvas */}
        <div 
          className="relative flex-1 w-full flex items-center justify-center p-4 sm:p-8 overflow-hidden"
          onClick={onClose}
        >
          {/* Previous Button (Left Side) */}
          <button
            onClick={handlePrev}
            disabled={isFirstImage}
            title={isFirstImage ? "No earlier images in this chat" : "Previous image"}
            className={`absolute left-4 sm:left-8 top-1/2 -translate-y-1/2 z-[230] p-3 rounded-full backdrop-blur-md border transition-all duration-200 ${
              isFirstImage
                ? 'opacity-25 border-transparent text-slate-600 cursor-not-allowed pointer-events-none'
                : 'bg-white/10 hover:bg-white/25 border-white/15 text-white active:scale-95 shadow-xl'
            }`}
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          {/* Main Loaded Image */}
          <motion.img
            ref={imageRef}
            key={currentUrl}
            src={displayUrl || currentUrl}
            alt={currentImagePrompt || "Full View"}
            onLoad={() => setIsImgLoaded(true)}
            onError={() => {
              if (displayUrl && displayUrl !== currentUrl) {
                imagePrefetchService.evict(currentUrl);
                setDisplayUrl(currentUrl);
              }
            }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ 
              opacity: isImgLoaded ? 1 : 0, 
              scale: isImgLoaded ? scale : 0.96 
            }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
              transition: isLeftClickDragging.current ? 'none' : 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
            className="max-w-[94%] max-h-[82vh] object-contain rounded-2xl shadow-2xl select-none"
          />

          {/* Next Button (Right Side) */}
          <button
            onClick={handleNext}
            disabled={isLastImage}
            title={isLastImage ? "No later images in this chat" : "Next image"}
            className={`absolute right-4 sm:right-8 top-1/2 -translate-y-1/2 z-[230] p-3 rounded-full backdrop-blur-md border transition-all duration-200 ${
              isLastImage
                ? 'opacity-25 border-transparent text-slate-600 cursor-not-allowed pointer-events-none'
                : 'bg-white/10 hover:bg-white/25 border-white/15 text-white active:scale-95 shadow-xl'
            }`}
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>

        {/* Bottom Floating Control Deck: Navigation & Zoom Controls */}
        <div 
          className="w-full pb-8 flex items-center justify-center z-[230] relative"
          onClick={(e) => e.stopPropagation()}
        >
          <div className={`px-4 sm:px-6 py-2.5 rounded-full flex items-center gap-3 sm:gap-4 shadow-2xl ${
            uiStyle === 'glass'
              ? 'glass-panel-elevated text-white'
              : 'bg-[#080a0f]/92 border border-white/15 backdrop-blur-xl'
          }`}>
            {/* Previous Image Navigation */}
            <button
              onClick={handlePrev}
              disabled={isFirstImage}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer"
              title={isFirstImage ? "No earlier images in this conversation" : "Previous image (Left arrow)"}
              aria-label="Previous image"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Previous</span>
            </button>

            {hasMultipleImages && (
              <span className="text-xs font-mono font-medium text-slate-400 px-1">
                {currentIndex + 1} / {imageList.length}
              </span>
            )}

            {/* Next Image Navigation */}
            <button
              onClick={handleNext}
              disabled={isLastImage}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer"
              title={isLastImage ? "No later images in this conversation" : "Next image (Right arrow)"}
              aria-label="Next image"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="w-px h-4 bg-white/15 mx-1" />

            <button
              onClick={handleZoomOut}
              disabled={scale <= 1}
              className="p-1.5 text-slate-400 hover:text-white disabled:opacity-30 transition-colors"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <span className="text-xs font-mono font-semibold text-slate-300 min-w-[36px] text-center">
              {Math.round(scale * 100)}%
            </span>

            <button
              onClick={handleZoomIn}
              disabled={scale >= 4}
              className="p-1.5 text-slate-400 hover:text-white disabled:opacity-30 transition-colors"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <div className="w-px h-4 bg-slate-700" />

            <button
              onClick={handleResetZoom}
              disabled={scale === 1 && offset.x === 0 && offset.y === 0}
              className="p-1.5 text-slate-400 hover:text-white disabled:opacity-30 transition-colors"
              title="Reset view"
              aria-label="Reset zoom"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Toast Feedback Notification */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className={`absolute bottom-24 z-[260] px-4 py-2.5 rounded-2xl shadow-2xl text-xs font-semibold flex items-center gap-2 border ${
                toastMessage.type === 'error'
                  ? 'bg-rose-950 border-rose-800 text-rose-200'
                  : uiStyle === 'glass'
                    ? 'glass-panel-elevated text-white'
                    : 'bg-[#080a0f] border-blue-500/30 text-white'
              }`}
            >
              {toastMessage.type === 'success' && <Check className="w-4 h-4 text-emerald-400" />}
              <span>{toastMessage.text}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </AnimatePresence>
  );
};

export default FullImagePreview;
