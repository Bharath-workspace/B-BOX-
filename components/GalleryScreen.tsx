import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Menu, 
  Images, 
  Video, 
  Search, 
  X, 
  Download, 
  Copy, 
  Check, 
  Trash2, 
  Sparkles, 
  Paperclip, 
  Send, 
  Mic, 
  AudioLines,
  ChevronDown,
  Box,
  Clock,
  Calendar,
  AlertCircle,
  Plus,
  ArrowRight,
  ArrowUp
} from 'lucide-react';
import { galleryService, GalleryItem } from '../services/galleryService';
import { searchGalleryItems } from '../services/gallerySearchService';
import { StyleTemplateThumbnails } from './gallery/StyleTemplateAssets';
import { Attachment } from '../types';
import { useTypingGlow } from '../utils/useTypingGlow';

export interface StyleTemplate {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  prompt: string;
}

export const STYLE_TEMPLATES_8: StyleTemplate[] = [
  {
    id: 'paper-style',
    name: 'Paper Style',
    subtitle: 'Warm & artistic',
    category: 'Paper Art',
    prompt: 'Create an image in detailed Paper Style, with warm layered paper-craft cutouts, delicate relief shadows, rich textured depth, and an artistic composition. Subject: '
  },
  {
    id: 'ghibli-style',
    name: 'Ghibli Style',
    subtitle: 'Anime inspired',
    category: 'Anime',
    prompt: 'Create an image in a whimsical Studio Ghibli-inspired hand-painted anime aesthetic, with lush rolling hills, painted cumulus clouds, soft nostalgic lighting, and a serene atmosphere. Subject: '
  },
  {
    id: 'sketch-style',
    name: 'Sketch Style',
    subtitle: 'Pencil drawing',
    category: 'Drawing',
    prompt: 'Create a detailed pencil sketch drawing with expressive crosshatching, graphite texture, clean linework, and artistic shading. Subject: '
  },
  {
    id: 'cartoon-style',
    name: 'Cartoon Style',
    subtitle: 'Fun & vibrant',
    category: 'Cartoon',
    prompt: 'Create a fun, vibrant modern cartoon illustration with charming stylized characters, bold expressive contours, and bright playful colors. Subject: '
  },
  {
    id: 'realistic-style',
    name: 'Realistic Style',
    subtitle: 'Life-like details',
    category: 'Photo',
    prompt: 'Create a highly realistic photograph with natural lighting, sharp optical details, realistic depth of field, authentic textures, and believable atmosphere. Subject: '
  },
  {
    id: 'cyberpunk-style',
    name: 'Cyberpunk Style',
    subtitle: 'Futuristic & bold',
    category: 'Sci-Fi',
    prompt: 'Create a futuristic cyberpunk digital artwork with glowing neon magenta and cyan signs, rain-slicked city streets, soaring holographic architecture, and dramatic high-contrast night atmosphere. Subject: '
  },
  {
    id: 'watercolor-style',
    name: 'Watercolor Style',
    subtitle: 'Soft & dreamy',
    category: 'Painting',
    prompt: 'Create a soft, dreamy watercolor painting with fluid wet-on-wet pigments, delicate translucent washes, gentle splatters, and cold-pressed paper texture. Subject: '
  },
  {
    id: 'minimal-style',
    name: 'Minimal Style',
    subtitle: 'Clean & simple',
    category: 'Design',
    prompt: 'Create a minimalist modern aesthetic image with elegant negative space, clean geometric composition, restrained color palette, and calm serene atmosphere. Subject: '
  }
];

// Helper for relative timestamps matching reference (e.g. "2 days ago", "1 week ago")
function formatRelativeTime(timestamp: number): string {
  if (!timestamp) return 'Recently';
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / (1000 * 60));
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const weeks = Math.floor(days / 7);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (weeks === 1) return '1 week ago';
  if (weeks < 4) return `${weeks} weeks ago`;
  return new Date(timestamp).toLocaleDateString();
}

interface GalleryScreenProps {
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  userId: string | null | undefined;
  onOpenMenu: () => void;
  onSelectTemplate: (template: StyleTemplate) => void;
  onGenerateImageFromGallery: (prompt: string, attachments?: Attachment[], options?: { imageModel?: string; aspectRatio?: string }) => void;
  onPreviewImage: (url: string, item?: GalleryItem) => void;
  onSwitchToVideoStudio: () => void;
  onUseAsVideoReference?: (imageUrl: string, prompt?: string) => void;
  onBackToHome: () => void;
}

export const GalleryScreen: React.FC<GalleryScreenProps> = React.memo(({
  theme,
  uiStyle = 'glass',
  userId,
  onOpenMenu,
  onSelectTemplate,
  onGenerateImageFromGallery,
  onPreviewImage,
  onSwitchToVideoStudio,
  onUseAsVideoReference,
  onBackToHome
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const searchGlow = useTypingGlow();
  const composerGlow = useTypingGlow();

  // State
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMediaSegment, setActiveMediaSegment] = useState<'images' | 'videos'>('images');
  const [composerPrompt, setComposerPrompt] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [attachedImages, setAttachedImages] = useState<Attachment[]>([]);
  const [isDictating, setIsDictating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [imageModels, setImageModels] = useState<Array<{ id: string; name: string; accessBadge: string; description?: string }>>([
    { id: 'gemini-3.1-flash-lite-image', name: 'Gemini 3.1 Flash Lite Image', accessBadge: 'LIMIT: 0 (FREE)' },
    { id: 'gemini-nano-banana-2.1', name: 'Nano Banana 2.1', accessBadge: 'LIMIT: 0 (FREE)' },
    { id: 'gemini-2.5-flash-image', name: 'Gemini 2.5 Flash Image', accessBadge: 'LIMIT: 0 (FREE)' },
    { id: 'gemini-3.1-flash-image', name: 'Gemini 3.1 Flash Image', accessBadge: 'LIMIT: 0 (FREE)' },
    { id: 'gemini-3-pro-image', name: 'Gemini 3 Pro Image', accessBadge: 'PAID' }
  ]);
  const [selectedImageModel, setSelectedImageModel] = useState<string>('gemini-3.1-flash-lite-image');
  const [selectedAspectRatio, setSelectedAspectRatio] = useState<string>('16:9');
  const [isGeneratingInGallery, setIsGeneratingInGallery] = useState(false);
  const [galleryStatusBanner, setGalleryStatusBanner] = useState<{ type: 'error' | 'success' | 'info'; message: string } | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  // Load genuine saved images from database / storage
  const loadGallery = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await galleryService.getGalleryItems(userId);
      setItems(data);
    } catch (err) {
      console.warn("Failed to load user gallery items:", err);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadGallery();
    fetch('/api/gemini/image-models')
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.models && Array.isArray(data.models) && data.models.length > 0) {
          setImageModels(data.models);
          if (data.defaultModel) setSelectedImageModel(data.defaultModel);
        }
      })
      .catch(() => {});
  }, [loadGallery]);

  // Clean up voice recognition on unmount
  useEffect(() => {
    return () => {
      try {
        if (recognitionRef.current) recognitionRef.current.stop();
      } catch (e) {}
    };
  }, []);

  // Ranked search results
  const filteredItems = useMemo(() => {
    return searchGalleryItems(items, searchQuery);
  }, [items, searchQuery]);

  // Handle segmented switch
  const handleMediaSegmentChange = useCallback((segment: 'images' | 'videos') => {
    if (segment === 'videos') {
      setActiveMediaSegment('videos');
      onSwitchToVideoStudio();
    } else {
      setActiveMediaSegment('images');
    }
  }, [onSwitchToVideoStudio]);

  // Download action
  const handleDownload = useCallback((item: GalleryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const link = document.createElement('a');
    link.href = item.storageUrl || item.thumbnailUrl;
    link.download = `bbox-${item.id}.png`;
    link.target = '_blank';
    link.click();
  }, []);

  // Copy prompt action
  const handleCopyPrompt = useCallback((item: GalleryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(item.prompt);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 2000);
  }, []);

  // Delete action
  const handleDelete = useCallback(async (itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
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
  }, [userId]);

  // Handle clicking a template: pre-fills prompt in composer so user can edit it
  const handleTemplateClick = useCallback((template: StyleTemplate) => {
    setSelectedTemplateId(template.id);
    setComposerPrompt(template.prompt);
    composerInputRef.current?.focus();
  }, []);

  // Handle file attachment for reference images
  const handleAttachImage = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(',')[1];
      const previewUrl = URL.createObjectURL(file);
      const newAtt: Attachment = {
        id: `gal-att-${Date.now()}`,
        file,
        previewUrl,
        base64,
        mimeType: file.type,
        name: file.name,
        type: 'image'
      };
      setAttachedImages([newAtt]);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }, []);

  const removeAttachedImage = useCallback((id: string) => {
    setAttachedImages(prev => prev.filter(x => x.id !== id));
  }, []);

  // Voice dictation toggle
  const toggleVoiceDictation = useCallback(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (isDictating) {
      setIsDictating(false);
      try { recognitionRef.current?.stop(); } catch (e) {}
    } else {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.onresult = (event: any) => {
          let text = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            text += event.results[i][0].transcript;
          }
          if (text) {
            setComposerPrompt(prev => prev ? `${prev} ${text}` : text);
          }
        };
        recognition.onend = () => setIsDictating(false);
        recognition.onerror = () => setIsDictating(false);
        recognitionRef.current = recognition;
        recognition.start();
        setIsDictating(true);
      } catch (e) {
        setIsDictating(false);
      }
    }
  }, [isDictating]);

  // Bottom Composer Submit (Executes in-Gallery generation with auto-save + fallback chat option)
  const handleComposerSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = composerPrompt.trim();
    if ((!trimmed && attachedImages.length === 0) || isGeneratingInGallery) return;

    const chosenModelObj = imageModels.find(m => m.id === selectedImageModel);
    if (chosenModelObj?.accessBadge === 'PAID') {
      setGalleryStatusBanner({
        type: 'error',
        message: `${chosenModelObj.name} requires a Paid/Billed API tier and is blocked in Free-Only mode.`
      });
      return;
    }

    const finalPrompt = trimmed || 'Create artwork inspired by attached reference';
    setIsGeneratingInGallery(true);
    setGalleryStatusBanner({
      type: 'info',
      message: `Generating with ${selectedImageModel} (${selectedAspectRatio})...`
    });

    try {
      const parts: any[] = [];
      attachedImages.forEach((att, idx) => {
        if (att.base64 && att.mimeType) {
          parts.push({ text: `Reference Image ${idx + 1}:` });
          parts.push({ inlineData: { data: att.base64, mimeType: att.mimeType } });
        }
      });
      parts.push({ text: finalPrompt });

      const resp = await fetch('/api/gemini/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedImageModel,
          contents: { parts },
          isImageRequest: true,
          config: {
            imageConfig: {
              aspectRatio: selectedAspectRatio
            }
          }
        })
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.generatedImage) {
        const conciseMsg =
          data?.userMessage ||
          data?.error ||
          `Image generation failed (HTTP ${resp.status}).`;
        setGalleryStatusBanner({
          type: 'error',
          message: conciseMsg.includes('Studio Status')
            ? conciseMsg
            : `${conciseMsg} View details in Settings → Studio Status.`
        });
        return;
      }

      const dataUrl = data.generatedImage.startsWith('data:')
        ? data.generatedImage
        : `data:${data.mimeType || 'image/png'};base64,${data.generatedImage}`;

      const saved = await galleryService.saveToGallery(userId, dataUrl, finalPrompt, selectedAspectRatio);
      setItems(prev => [saved, ...prev]);
      setComposerPrompt('');
      setAttachedImages([]);
      setSelectedTemplateId(null);
      setGalleryStatusBanner({
        type: 'success',
        message: `Generated and saved to Gallery using ${data.servedModel || selectedImageModel}.`
      });
    } catch (err: any) {
      setGalleryStatusBanner({
        type: 'error',
        message: err?.message || 'Network error while generating image.'
      });
    } finally {
      setIsGeneratingInGallery(false);
    }
  }, [composerPrompt, attachedImages, isGeneratingInGallery, imageModels, selectedImageModel, selectedAspectRatio, userId]);

  return (
    <div
      className={`flex-1 flex flex-col h-screen overflow-hidden ${
        isGlass
          ? (isDark ? 'bg-transparent text-white' : 'bg-transparent text-slate-900')
          : (isDark ? 'bg-[#000000] text-white' : 'bg-[#F4F7FC] text-slate-900')
      } relative select-none`}
    >
      {/* Top Header Region */}
      <header
        className={`shrink-0 px-4 sm:px-8 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b z-30 transition-colors ${
          isGlass
            ? (isDark ? 'glass-surface border-white/10 rounded-none border-x-0 border-t-0' : 'glass-surface border-white/80 rounded-none border-x-0 border-t-0')
            : (isDark ? 'border-white/10 bg-[#080a0f]/95 backdrop-blur-md' : 'border-slate-200/80 bg-[#F4F7FC]/95 backdrop-blur-md')
        }`}
      >
        {/* Left: Menu button + Title & Subtitle */}
        <div className="flex items-center gap-3.5">
          <button
            onClick={onOpenMenu}
            className={`p-2.5 rounded-xl transition-all active:scale-95 shrink-0 cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : (isDark ? 'bg-[#0d0f15] border border-white/10 text-slate-300 hover:text-white' : 'bg-white border border-slate-200 text-slate-700 hover:text-blue-600 shadow-sm')
            }`}
            title="Open Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div>
            <h1
              style={!isDark ? { color: '#0050ff' } : undefined}
              className={`text-2xl sm:text-3xl font-bold tracking-tight font-sans ${
                isDark ? 'text-blue-400' : 'text-[#0050ff]'
              }`}
            >
              Gallery
            </h1>
            <p className={`text-xs sm:text-sm font-medium ${isDark ? 'text-slate-300/85' : 'text-slate-600'}`}>
              Explore your saved images or search by anything you remember.
            </p>
          </div>
        </div>

        {/* Right: Search bar & Segmented Media Selector */}
        <div className="flex items-center gap-3 w-full md:w-auto">
          {/* Long Rounded Search Bar with typing-reactive glow */}
          <div
            {...(isGlass ? searchGlow.wrapperProps : {})}
            className="relative group search-glow-wrapper flex-1 md:w-80 lg:w-96 rounded-2xl"
          >
            {isGlass && <div className="search-glow-backdrop" />}
            <div
              className={`relative z-10 flex items-center px-4 py-2.5 rounded-2xl transition-all ${
                isGlass
                  ? 'glass-input search-glow-surface'
                  : (isDark ? 'bg-[#0d0f15] border border-white/10 text-white' : 'bg-white/90 border border-slate-200 text-slate-900 shadow-sm')
              }`}
            >
              <Search className={`w-4 h-4 shrink-0 mr-2.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  searchGlow.triggerTypingGlow(e.currentTarget, e.target.value.length);
                }}
                onFocus={searchGlow.inputProps.onFocus}
                onBlur={searchGlow.inputProps.onBlur}
                onKeyUp={searchGlow.inputProps.onKeyUp}
                onClick={searchGlow.inputProps.onClick}
                placeholder="Search your images... (e.g. Defender, Mysore, showroom)"
                className={`w-full bg-transparent outline-none text-xs sm:text-sm font-medium ${
                  isDark ? 'text-white placeholder-slate-400' : 'text-slate-900 placeholder-slate-500'
                }`}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className={`p-1 rounded-full cursor-pointer ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'}`}
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Segmented Image / Video Selector */}
          <div
            className={`flex items-center p-1 rounded-2xl shrink-0 ${
              isGlass
                ? 'glass-surface'
                : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-white/80 border border-black/5 shadow-sm')
            }`}
          >
            <button
              onClick={() => handleMediaSegmentChange('images')}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                activeMediaSegment === 'images'
                  ? (isGlass ? 'glass-btn-primary' : 'bg-blue-600 text-white shadow-sm')
                  : (isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800')
              }`}
              title="Images"
            >
              <Images className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleMediaSegmentChange('videos')}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                activeMediaSegment === 'videos'
                  ? (isGlass ? 'glass-btn-primary' : 'bg-blue-600 text-white shadow-sm')
                  : (isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800')
              }`}
              title="Open Video Studio"
            >
              <Video className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Gallery Region */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 sm:px-8 pt-5 pb-36 custom-scrollbar"
      >
        <div className="max-w-7xl mx-auto space-y-7">
          {/* Section 1: Style Templates */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className={`w-4 h-4 ${isDark ? 'text-blue-400 fill-blue-400/20' : 'text-[#004fff] fill-[#004fff]/20'}`} />
              <h2
                style={!isDark ? { color: '#004fff' } : undefined}
                className={`text-base font-bold tracking-tight ${isDark ? 'text-blue-300' : 'text-[#004fff]'}`}
              >
                Style Templates
              </h2>
            </div>

            {/* Horizontally scrollable row of 8 template cards */}
            <div className="flex gap-3.5 overflow-x-auto pb-2 pt-0.5 no-scrollbar -mx-4 px-4 sm:-mx-8 sm:px-8 scroll-smooth">
              {STYLE_TEMPLATES_8.map((tmpl) => {
                const ThumbnailSvg = StyleTemplateThumbnails[tmpl.id];
                const isSelected = selectedTemplateId === tmpl.id;
                return (
                  <motion.div
                    key={tmpl.id}
                    whileHover={{ y: -3, scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleTemplateClick(tmpl)}
                    className={`shrink-0 w-36 sm:w-40 p-2.5 rounded-2xl text-left transition-all cursor-pointer relative ${
                      isGlass
                        ? `glass-card glass-surface ${isSelected ? 'ring-2 ring-blue-500 border-blue-400' : ''}`
                        : `border shadow-sm ${
                            isSelected
                              ? 'border-blue-400 ring-2 ring-blue-500/30 bg-blue-500/15'
                              : isDark
                              ? 'bg-[#0d0f15] border-white/10 hover:border-blue-400/40'
                              : 'bg-white border-slate-200 hover:border-blue-300'
                          }`
                    }`}
                  >
                    {/* Framed Image Preview */}
                    <div className={`aspect-[4/3] rounded-xl overflow-hidden mb-2.5 shadow-inner ${isDark ? 'bg-[#121620]' : 'bg-slate-100'}`}>
                      {ThumbnailSvg ? (
                        <ThumbnailSvg className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Images className="w-6 h-6 text-slate-400" />
                        </div>
                      )}
                    </div>

                    {/* Card Title & Subtitle */}
                    <div>
                      <h3 className={`font-bold text-xs sm:text-sm leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {tmpl.name}
                      </h3>
                      <p className={`text-[11px] mt-0.5 font-medium truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {tmpl.subtitle}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </section>

          {/* Section 2: Saved Images */}
          <section className="space-y-3 pt-1">
            <div className="flex items-center gap-2">
              <Images className={`w-4 h-4 ${isDark ? 'text-blue-400' : 'text-blue-600'}`} />
              <div>
                <h2 className={`text-base font-bold tracking-tight leading-none ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Saved Images
                </h2>
                <p className={`text-xs mt-1 font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Your generated and saved images from all chats.
                </p>
              </div>
            </div>

            {/* Loading Skeleton */}
            {isLoading && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 pt-2">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={`skel-${i}`}
                    className={`aspect-[16/10] rounded-2xl glass-shimmer ${
                      isGlass
                        ? 'glass-surface'
                        : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-slate-200/80')
                    }`}
                  />
                ))}
              </div>
            )}

            {/* Clean Empty State */}
            {!isLoading && items.length === 0 && (
              <div
                className={`py-16 px-6 rounded-3xl text-center flex flex-col items-center justify-center gap-3.5 mt-2 glass-enter-smooth ${
                  isGlass
                    ? 'glass-surface'
                    : (isDark ? 'bg-[#080a0f] border border-white/10' : 'bg-white border border-slate-200 shadow-sm')
                }`}
              >
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
                  isDark ? 'bg-blue-500/15 text-blue-400' : 'bg-blue-50 text-blue-600'
                }`}>
                  <Images className="w-7 h-7" />
                </div>
                <div className="space-y-1 max-w-sm">
                  <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Your saved images will appear here
                  </h3>
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Generate an image using the composer below or select a style template to create and save your artwork.
                  </p>
                </div>
              </div>
            )}

            {/* Search Has No Matches */}
            {!isLoading && items.length > 0 && filteredItems.length === 0 && (
              <div
                className={`py-12 px-6 rounded-3xl text-center flex flex-col items-center justify-center gap-3 mt-2 glass-enter-smooth ${
                  isGlass
                    ? 'glass-surface'
                    : (isDark ? 'bg-[#080a0f] border border-white/10' : 'bg-white border border-slate-200 shadow-sm')
                }`}
              >
                <AlertCircle className="w-7 h-7 text-amber-500" />
                <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  No matching images found
                </h3>
                <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Try searching with different terms or reset your query.
                </p>
                <button
                  onClick={() => setSearchQuery('')}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold mt-1 transition-all active:scale-95 cursor-pointer ${
                    isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  Clear Search
                </button>
              </div>
            )}

            {/* Genuine Saved Images Grid */}
            {!isLoading && filteredItems.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 pt-1">
                {filteredItems.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.25 }}
                    className={`group relative aspect-[16/10] rounded-2xl overflow-hidden transition-all duration-300 cursor-pointer ${
                      isGlass
                        ? 'glass-card glass-surface'
                        : `border shadow-sm hover:shadow-xl ${isDark ? 'border-white/10 bg-[#080a0f]' : 'border-slate-200/80 bg-white'}`
                    }`}
                    onClick={() => onPreviewImage(item.storageUrl || item.thumbnailUrl, item)}
                  >
                    <img
                      src={item.thumbnailUrl || item.storageUrl}
                      alt={item.prompt}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-106"
                    />

                    {/* Gradient overlay for readability */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />

                    {/* Top-Right Frosted-Glass Contextual Action Buttons */}
                    <div className="absolute top-2 right-2 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10">
                      {onUseAsVideoReference && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onUseAsVideoReference(item.storageUrl || item.thumbnailUrl, item.prompt);
                          }}
                          className="p-1.5 rounded-xl bg-blue-600/80 hover:bg-blue-500 text-white backdrop-blur-md border border-white/25 shadow-md transition-all active:scale-90 cursor-pointer"
                          title="Use as Video Reference"
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        onClick={(e) => handleCopyPrompt(item, e)}
                        className="p-1.5 rounded-xl bg-black/60 hover:bg-black/80 text-white backdrop-blur-md border border-white/20 shadow-md transition-all active:scale-90 cursor-pointer"
                        title="Copy prompt"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        onClick={(e) => handleDownload(item, e)}
                        className="p-1.5 rounded-xl bg-black/60 hover:bg-black/80 text-white backdrop-blur-md border border-white/20 shadow-md transition-all active:scale-90 cursor-pointer"
                        title="Download image"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirmId(item.id);
                        }}
                        className="p-1.5 rounded-xl bg-black/60 hover:bg-rose-600 text-white backdrop-blur-md border border-white/20 shadow-md transition-all active:scale-90 cursor-pointer"
                        title="Delete image"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Bottom Metadata */}
                    <div className="absolute bottom-0 inset-x-0 p-3 pointer-events-none">
                      <p className="text-white text-xs font-semibold line-clamp-1 leading-snug drop-shadow-md">
                        {item.prompt}
                      </p>
                      <span className="text-[10px] text-white/80 font-medium flex items-center gap-1 mt-0.5 drop-shadow">
                        <Calendar className="w-2.5 h-2.5 opacity-80" />
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>

                    {/* Delete Confirmation Overlay */}
                    {deleteConfirmId === item.id && (
                      <div
                        className="absolute inset-0 bg-black/85 backdrop-blur-sm z-20 flex flex-col items-center justify-center p-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <p className="text-white text-xs font-semibold mb-2.5">
                          Delete this image?
                        </p>
                        <div className="flex gap-2">
                          <button
                            onClick={(e) => handleDelete(item.id, e)}
                            disabled={isDeleting}
                            className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteConfirmId(null);
                            }}
                            className="px-3 py-1 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-xs font-medium cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Permanently Fixed Image-Generation Composer */}
      <div
        className={`fixed bottom-0 inset-x-0 p-4 sm:p-5 border-t z-40 transition-colors ${
          isGlass
            ? (isDark ? 'glass-surface border-white/10 rounded-none border-x-0 border-b-0' : 'glass-surface border-white/80 rounded-none border-x-0 border-b-0')
            : (isDark ? 'bg-[#080a0f]/95 border-white/10 shadow-[0_-10px_30px_rgba(0,0,0,0.65)] backdrop-blur-xl' : 'bg-[#F4F7FC]/95 border-slate-200/90 shadow-[0_-10px_30px_rgba(0,0,0,0.05)] backdrop-blur-xl')
        }`}
      >
        <div className="max-w-5xl mx-auto">
          <input
            type="file"
            ref={fileInputRef}
            accept="image/*"
            className="hidden"
            onChange={handleAttachImage}
          />

          {/* Live Generation Status / Error Banner */}
          {galleryStatusBanner && (
            <div
              className={`mb-2.5 px-3.5 py-2 rounded-2xl text-xs font-medium flex items-center justify-between gap-3 border ${
                galleryStatusBanner.type === 'error'
                  ? 'bg-rose-500/12 border-rose-500/30 text-rose-500 dark:text-rose-300'
                  : galleryStatusBanner.type === 'success'
                    ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                    : 'bg-blue-500/12 border-blue-500/30 text-blue-600 dark:text-blue-300'
              }`}
            >
              <span className="line-clamp-2">{galleryStatusBanner.message}</span>
              <button
                type="button"
                onClick={() => setGalleryStatusBanner(null)}
                className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Reference Image Attachment Chip */}
          {attachedImages.length > 0 && (
            <div className="flex items-center gap-2 mb-2 px-2">
              {attachedImages.map((att) => (
                <div
                  key={att.id}
                  className={`flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl text-xs font-medium shadow-sm glass-enter-smooth ${
                    isGlass
                      ? 'glass-surface'
                      : (isDark ? 'bg-[#0d0f15] border border-white/10 text-slate-200' : 'bg-white border border-slate-200 text-slate-800')
                  }`}
                >
                  <img
                    src={att.previewUrl}
                    alt="Reference"
                    className="w-6 h-6 rounded-lg object-cover"
                  />
                  <span className="truncate max-w-[160px] text-[11px] font-medium">
                    {att.name || 'Reference Image'}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeAttachedImage(att.id)}
                    className="p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    title="Remove reference"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div
            {...(isGlass ? composerGlow.wrapperProps : {})}
            className="relative group search-glow-wrapper rounded-full"
          >
            {isGlass && <div className="search-glow-backdrop" />}
            <form
              onSubmit={handleComposerSubmit}
              className={`relative z-10 flex items-center gap-2 sm:gap-2.5 px-3 sm:px-4 py-2 rounded-full transition-all ${
                isGlass
                  ? 'glass-panel-elevated search-glow-surface'
                  : (isDark ? 'bg-[#080a0f] border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.65)]' : 'bg-white border border-slate-200 shadow-lg')
              }`}
            >
              {/* Left Controls: Model & Aspect Ratio */}
              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  value={selectedImageModel}
                  onChange={(e) => setSelectedImageModel(e.target.value)}
                  aria-label="Image model"
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold outline-none cursor-pointer ${
                    isGlass
                      ? 'glass-btn-grey'
                      : (isDark ? 'bg-white/5 text-slate-200 border border-white/10' : 'bg-slate-100 text-slate-800 border border-slate-200')
                  }`}
                >
                  {imageModels.map(m => (
                    <option key={m.id} value={m.id} className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>
                      {m.name} ({m.accessBadge})
                    </option>
                  ))}
                </select>

                <select
                  value={selectedAspectRatio}
                  onChange={(e) => setSelectedAspectRatio(e.target.value)}
                  aria-label="Aspect ratio"
                  className={`hidden sm:block px-2 py-1 rounded-full text-[11px] font-mono font-semibold outline-none cursor-pointer ${
                    isGlass
                      ? 'glass-btn-grey'
                      : (isDark ? 'bg-white/5 text-slate-200 border border-white/10' : 'bg-slate-100 text-slate-800 border border-slate-200')
                  }`}
                >
                  {['16:9', '1:1', '9:16', '4:3', '3:4'].map(ar => (
                    <option key={ar} value={ar} className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>
                      {ar}
                    </option>
                  ))}
                </select>
              </div>

              {/* Center: Text Input */}
              <input
                ref={composerInputRef}
                type="text"
                value={composerPrompt}
                onChange={(e) => {
                  setComposerPrompt(e.target.value);
                  composerGlow.triggerTypingGlow(e.currentTarget, e.target.value.length);
                }}
                onFocus={composerGlow.inputProps.onFocus}
                onBlur={composerGlow.inputProps.onBlur}
                onKeyUp={composerGlow.inputProps.onKeyUp}
                onClick={composerGlow.inputProps.onClick}
                placeholder="Generate your images here"
                className={`flex-1 min-w-0 bg-transparent border-0 outline-none text-xs sm:text-sm font-medium px-2 py-1 ${
                  isDark ? 'text-white placeholder-slate-400' : 'text-slate-900 placeholder-slate-500'
                }`}
              />

              {/* Right Controls */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={toggleVoiceDictation}
                  className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                    isDictating
                      ? 'text-red-500 bg-red-100 dark:bg-red-950/50 animate-pulse'
                      : isDark
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title={isDictating ? 'Stop listening' : 'Dictate prompt'}
                >
                  <Mic className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                    attachedImages.length > 0
                      ? 'text-blue-500 bg-blue-500/10'
                      : isDark
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title="Attach reference image"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const trimmed = composerPrompt.trim();
                    if (!trimmed && attachedImages.length === 0) return;
                    onGenerateImageFromGallery(trimmed || 'Create artwork inspired by attached reference', attachedImages, {
                      imageModel: selectedImageModel,
                      aspectRatio: selectedAspectRatio
                    });
                    setComposerPrompt('');
                    setAttachedImages([]);
                  }}
                  disabled={!composerPrompt.trim() && attachedImages.length === 0}
                  className={`hidden md:flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                    composerPrompt.trim() || attachedImages.length > 0
                      ? (isGlass ? 'glass-btn-grey' : (isDark ? 'bg-white/10 text-slate-200 hover:bg-white/15' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'))
                      : 'opacity-40 cursor-not-allowed'
                  }`}
                  title="Send in Chat Assistant"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>Chat</span>
                </button>

                <button
                  type="submit"
                  disabled={isGeneratingInGallery || (!composerPrompt.trim() && attachedImages.length === 0)}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold transition-all ${
                    !isGeneratingInGallery && (composerPrompt.trim() || attachedImages.length > 0)
                      ? (isGlass ? 'glass-btn-primary cursor-pointer' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md cursor-pointer')
                      : (isGlass ? 'glass-btn-grey opacity-45 cursor-not-allowed' : 'opacity-40 bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed')
                  }`}
                  title="Generate & Save Image"
                >
                  {isGeneratingInGallery ? (
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                  ) : (
                    <ArrowUp className="w-4 h-4 stroke-[2.5]" />
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
});
