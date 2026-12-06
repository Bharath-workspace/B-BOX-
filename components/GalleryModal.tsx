import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Images, 
  Trash2, 
  Download, 
  Maximize2, 
  RefreshCw, 
  AlertCircle,
  Clock,
  Sparkles
} from 'lucide-react';
import { galleryService, GalleryItem } from '../services/galleryService';
import { FullscreenImageItem } from './FullImagePreview';
import { imagePrefetchService } from '../services/imagePrefetchService';

interface GalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string | null;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  onOpenViewer: (item: FullscreenImageItem, allItems: FullscreenImageItem[]) => void;
  onRequireAuth?: () => void;
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  isOpen,
  onClose,
  userId,
  theme,
  uiStyle = 'glass',
  onOpenViewer,
  onRequireAuth
}) => {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const isDark = theme === 'dark';

  const loadGallery = async () => {
    if (!userId) {
      setItems([]);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const data = await galleryService.getGalleryItems(userId);
      setItems(data);
      void imagePrefetchService.prefetchBatch(data.map(d => d.thumbnailUrl || d.storageUrl), 'high');
    } catch (err: any) {
      console.error("Failed to load gallery:", err);
      setError("Unable to load your saved gallery. Please check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadGallery();
    }
  }, [isOpen, userId]);

  const handleDelete = async (itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!userId) return;
    setIsDeleting(true);
    try {
      await galleryService.deleteFromGallery(userId, itemId);
      setItems(prev => prev.filter(x => x.id !== itemId));
      setDeleteConfirmId(null);
    } catch (err) {
      console.error("Delete failed:", err);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownloadSingle = (item: GalleryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const link = document.createElement('a');
    link.href = item.storageUrl || item.thumbnailUrl;
    link.download = `bbox-gallery-${item.id}.png`;
    link.target = '_blank';
    link.click();
  };

  const handleCardClick = (item: GalleryItem) => {
    const allGalleryItems: FullscreenImageItem[] = items.map(g => ({
      url: g.storageUrl || g.thumbnailUrl,
      id: g.id,
      prompt: g.prompt,
      aspectRatio: g.aspectRatio
    }));
    onOpenViewer({
      url: item.storageUrl || item.thumbnailUrl,
      id: item.id,
      prompt: item.prompt,
      aspectRatio: item.aspectRatio
    }, allGalleryItems);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 md:p-10 select-none"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, y: 20, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          exit={{ scale: 0.95, y: 20, opacity: 0 }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className={`relative w-full max-w-5xl h-[88vh] rounded-[32px] border flex flex-col overflow-hidden transition-colors ${
            uiStyle === 'glass'
              ? 'glass-panel-elevated text-slate-900 dark:text-white'
              : isDark ? 'bg-[#080a0f] border-white/10 text-white shadow-2xl' : 'bg-white border-slate-100 text-slate-800 shadow-2xl'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 sm:px-8 py-5 border-b border-slate-200/50 dark:border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-500/15 text-blue-500 flex items-center justify-center">
                <Images className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight">Saved Gallery</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  {userId ? `${items.length} saved artwork${items.length === 1 ? '' : 's'}` : 'Sign in to access your gallery'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {userId && (
                <button
                  onClick={loadGallery}
                  disabled={isLoading}
                  className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
                    uiStyle === 'glass' ? 'glass-btn-grey' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400'
                  }`}
                  title="Refresh gallery"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                </button>
              )}
              <button
                onClick={onClose}
                className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
                  uiStyle === 'glass' ? 'glass-btn-grey' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto p-6 sm:p-8">
            {!userId ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6">
                <div className="w-16 h-16 rounded-3xl bg-blue-500/10 text-blue-500 flex items-center justify-center mb-4">
                  <Images className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold mb-2">Sign in to view your gallery</h3>
                <p className="text-sm text-slate-400 max-w-sm mb-6">
                  Save your favorite generated images to access them anytime across all your devices.
                </p>
                {onRequireAuth && (
                  <button
                    onClick={() => {
                      onClose();
                      onRequireAuth();
                    }}
                    className={`px-6 py-2.5 rounded-2xl font-bold text-xs uppercase tracking-wider active:scale-95 transition-all cursor-pointer ${
                      uiStyle === 'glass' ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/20'
                    }`}
                  >
                    Sign In
                  </button>
                )}
              </div>
            ) : isLoading ? (
              <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-400">
                <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
                <span className="text-xs font-mono">Loading your saved images...</span>
              </div>
            ) : error ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6">
                <AlertCircle className="w-10 h-10 text-rose-500 mb-3" />
                <p className="text-sm text-slate-400 max-w-sm mb-4">{error}</p>
                <button
                  onClick={loadGallery}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    uiStyle === 'glass'
                      ? 'glass-btn-grey'
                      : isDark ? 'bg-[#0d0f15] hover:bg-white/10 text-slate-200 border border-white/10' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Retry
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6">
                <div className={`w-16 h-16 rounded-3xl flex items-center justify-center mb-4 ${
                  uiStyle === 'glass' ? 'glass-surface text-slate-400' : (isDark ? 'bg-[#0d0f15] text-slate-400' : 'bg-slate-100 text-slate-400')
                }`}>
                  <Sparkles className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold mb-1">Your gallery is empty</h3>
                <p className="text-sm text-slate-400 max-w-sm">
                  Click on any generated image in chat, tap Download, and choose <span className="font-semibold text-blue-500">"Save to B-Box Gallery"</span> to collect your artwork here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {items.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className={`group relative rounded-3xl overflow-hidden border transition-all duration-300 hover:shadow-xl cursor-pointer ${
                      uiStyle === 'glass'
                        ? 'glass-card glass-surface'
                        : isDark ? 'bg-[#0d0f15] border-white/10 hover:border-blue-500/30' : 'bg-slate-50/60 border-slate-200/60 hover:border-blue-200'
                    }`}
                    onClick={() => handleCardClick(item)}
                    onMouseEnter={() => {
                      if (item.storageUrl) void imagePrefetchService.prefetch(item.storageUrl, 'high');
                    }}
                  >
                    {/* Image Preview Container */}
                    <div className={`relative aspect-video w-full overflow-hidden ${isDark ? 'bg-[#06080d]' : 'bg-slate-100'}`}>
                      <img
                        src={imagePrefetchService.getResolvedUrl(item.thumbnailUrl || item.storageUrl)}
                        alt={item.prompt}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                      
                      {/* Hover Overlay Controls */}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCardClick(item);
                          }}
                          className="p-2.5 rounded-full bg-white/20 hover:bg-white text-white hover:text-slate-900 backdrop-blur-md transition-all active:scale-95 shadow-md"
                          title="Open Fullscreen Viewer"
                        >
                          <Maximize2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => handleDownloadSingle(item, e)}
                          className="p-2.5 rounded-full bg-white/20 hover:bg-white text-white hover:text-slate-900 backdrop-blur-md transition-all active:scale-95 shadow-md"
                          title="Download Image"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteConfirmId(item.id);
                          }}
                          className="p-2.5 rounded-full bg-rose-600/60 hover:bg-rose-600 text-white backdrop-blur-md transition-all active:scale-95 shadow-md"
                          title="Remove from Gallery"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Aspect Ratio Badge */}
                      <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-mono backdrop-blur-sm">
                        {item.aspectRatio || '16:9'}
                      </span>
                    </div>

                    {/* Metadata Footer */}
                    <div className="p-4 flex flex-col gap-1">
                      <p className="text-xs font-semibold line-clamp-1 text-slate-700 dark:text-slate-200">
                        {item.prompt || 'Generated Artwork'}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    {/* Delete Confirmation Overlay */}
                    {deleteConfirmId === item.id && (
                      <div 
                        className="absolute inset-0 z-30 bg-black/85 backdrop-blur-sm p-4 flex flex-col items-center justify-center text-center gap-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <p className="text-xs font-bold text-white">Remove from Gallery?</p>
                        <p className="text-[11px] text-slate-300 max-w-[200px]">
                          This removes the image from your saved library. The chat record remains intact.
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <button
                            onClick={() => setDeleteConfirmId(null)}
                            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={(e) => handleDelete(item.id, e)}
                            disabled={isDeleting}
                            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                          >
                            {isDeleting ? 'Removing...' : 'Remove'}
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default GalleryModal;
