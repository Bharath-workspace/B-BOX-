import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Menu,
  Search,
  SlidersHorizontal,
  MoreVertical,
  Plus,
  Paperclip,
  Mic,
  ArrowUp,
  Film,
  Images,
  Video,
  Trash2,
  X,
  Clock,
  Sparkles,
  RefreshCw,
  ArrowRightLeft
} from 'lucide-react';
import type {
  VideoAspectRatio,
  VideoModelDescriptor,
  VideoProject,
  VideoProjectAsset
} from '../../types/video';
import { uploadVideoStudioFile } from '../../services/videoProjectService';
import { VideoCustomDropdown } from './VideoCustomDropdown';

interface VideoStudioHomeProps {
  projects: VideoProject[];
  models: VideoModelDescriptor[];
  selectedModel: VideoModelDescriptor;
  onOpenModelsModal: (anchorRect?: DOMRect) => void;
  onCreateAndOpenProject: (params: {
    prompt?: string;
    aspectRatio?: VideoAspectRatio;
    durationSec?: number;
    assets?: VideoProjectAsset[];
    autoGenerate?: boolean;
  }) => void;
  onOpenProject: (project: VideoProject) => void;
  onDeleteProject: (projectId: string) => void;
  onOpenMenu: () => void;
  onSwitchToImages?: () => void;
  onRefreshCatalog?: () => void;
  initialPrompt?: string;
  initialAssets?: VideoProjectAsset[];
  theme: 'light' | 'dark';
  uiStyle: 'glass' | 'classic';
}

const HOME_VIDEO_IDEAS = [
  {
    label: 'Cinema Reveal',
    prompt: 'Slow cinematic orbital tracking shot around a futuristic matte-black electric rover parked on wet basalt under aurora skies.'
  },
  {
    label: 'Animate Frame',
    prompt: 'Gentle atmospheric motion: morning mist drifts across emerald mountains while warm sunlight breaks over the ridge.'
  },
  {
    label: 'Macro Nature',
    prompt: 'Ultra-crisp macro shot of morning dew drops glistening on emerald leaves with shallow depth of field and golden rim light.'
  },
  {
    label: '60s Storyboard',
    prompt: 'Create a 60-second multi-scene coastal journey from twilight lighthouse interior out to dramatic ocean cliffs at sunrise.'
  }
];

export const VideoStudioHome: React.FC<VideoStudioHomeProps> = ({
  projects,
  selectedModel,
  onOpenModelsModal,
  onCreateAndOpenProject,
  onOpenProject,
  onDeleteProject,
  onOpenMenu,
  onSwitchToImages,
  onRefreshCatalog,
  initialPrompt = '',
  initialAssets = [],
  theme,
  uiStyle
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  const [promptInput, setPromptInput] = useState(initialPrompt);
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [durationSec, setDurationSec] = useState<number>(60);
  const [attachedAssets, setAttachedAssets] = useState<VideoProjectAsset[]>(initialAssets);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'Completed' | 'Draft' | 'Failed'>('all');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [isDictating, setIsDictating] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (initialPrompt) setPromptInput(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    if (initialAssets && initialAssets.length > 0) {
      setAttachedAssets((prev) => {
        const merged = [...prev];
        for (const a of initialAssets) {
          if (!merged.some((m) => m.id === a.id)) merged.push(a);
        }
        return merged;
      });
    }
  }, [initialAssets]);

  // Global shortcut Ctrl+Shift+O / Cmd+Shift+O for New Project
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        onCreateAndOpenProject({ prompt: '', aspectRatio, durationSec, assets: attachedAssets, autoGenerate: false });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCreateAndOpenProject, aspectRatio, durationSec, attachedAssets]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (filterStatus !== 'all' && p.status !== filterStatus) return false;
      if (q) {
        const hay = `${p.title} ${p.prompt} ${p.modelId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, searchQuery, filterStatus]);

  const handleFileAttach = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);
    setUploadErr(null);
    const added: VideoProjectAsset[] = [];
    for (const file of Array.from(files)) {
      try {
        const asset = await uploadVideoStudioFile(file);
        added.push(asset);
      } catch (err: any) {
        setUploadErr(err?.message || `Upload rejected for ${file.name}`);
      }
    }
    if (added.length > 0) setAttachedAssets((prev) => [...prev, ...added]);
    setIsUploading(false);
  };

  const toggleVoice = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    if (isDictating) {
      setIsDictating(false);
      try { recognitionRef.current?.stop(); } catch {}
      return;
    }
    try {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.onresult = (ev: any) => {
        const text = ev.results?.[0]?.[0]?.transcript || '';
        if (text) setPromptInput((prev) => (prev ? `${prev} ${text}` : text));
      };
      rec.onend = () => setIsDictating(false);
      rec.onerror = () => setIsDictating(false);
      recognitionRef.current = rec;
      rec.start();
      setIsDictating(true);
    } catch {
      setIsDictating(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed && attachedAssets.length === 0) return;
    onCreateAndOpenProject({
      prompt: trimmed || 'Create atmospheric motion from the attached reference assets',
      aspectRatio,
      durationSec,
      assets: attachedAssets,
      autoGenerate: true
    });
  };

  return (
    <div
      style={{ fontFamily: 'var(--font-main)' }}
      className={`flex-1 flex flex-col h-screen overflow-y-auto relative custom-scrollbar ${
        isGlass
          ? isDark
            ? 'bg-[#0b0d11]/95 text-white'
            : 'bg-[#f4f7fc] text-slate-900'
          : isDark
            ? 'bg-[#111215] text-white'
            : 'bg-[#f4f7fc] text-slate-900'
      }`}
    >
      {/* Top Bar */}
      <header className="w-full px-4 sm:px-7 py-4 flex items-center justify-between gap-3 relative z-30">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMenu}
            className={`p-2.5 rounded-2xl transition-all cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : isDark
                  ? 'bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-slate-200'
                  : 'bg-white border border-slate-200 text-slate-700 hover:text-blue-600 shadow-sm'
            }`}
            title="Open Sidebar Menu"
          >
            <Menu className="w-4.5 h-4.5" />
          </button>

          {onSwitchToImages && (
            <div
              className={`flex items-center p-1 rounded-2xl border ${
                isGlass
                  ? 'glass-surface'
                  : isDark
                    ? 'bg-white/[0.05] border-white/[0.10]'
                    : 'bg-white border-slate-200 shadow-sm'
              }`}
            >
              <button
                type="button"
                onClick={onSwitchToImages}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Switch to Image Gallery"
              >
                <Images className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Images</span>
              </button>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 text-white shadow-sm">
                <Video className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Video</span>
              </div>
            </div>
          )}
        </div>

        {/* Top-right floating search/filter/more capsule */}
        <div className="flex items-center gap-2 relative">
          {searchOpen && (
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full border ${
                isDark ? 'bg-[#1a1c22] border-white/[0.15] text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'
              }`}
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects..."
                autoFocus
                className="bg-transparent text-xs outline-none w-36 sm:w-48"
              />
              {searchQuery && (
                <button type="button" onClick={() => setSearchQuery('')} className="opacity-60 hover:opacity-100 cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <div
            className={`flex items-center gap-1 px-2 py-1.5 rounded-full border ${
              isGlass
                ? 'glass-surface'
                : isDark
                  ? 'bg-[#1a1c22]/90 border-white/[0.12] text-slate-200'
                  : 'bg-white border-slate-200 text-slate-700 shadow-sm'
            }`}
          >
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              className="p-1.5 rounded-full hover:bg-white/[0.10] transition-colors cursor-pointer"
              title="Search Video Projects"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                setShowFilterMenu((prev) => !prev);
              }}
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                filterStatus !== 'all' ? 'text-blue-400 bg-blue-500/15' : 'hover:bg-white/[0.10]'
              }`}
              title="Filter by status"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowFilterMenu(false);
                setShowMoreMenu((prev) => !prev);
              }}
              className="p-1.5 rounded-full hover:bg-white/[0.10] transition-colors cursor-pointer"
              title="Studio actions"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          {showFilterMenu && (
            <div
              className={`absolute right-0 top-12 w-44 p-1.5 rounded-2xl border z-40 ${
                isDark ? 'bg-[#181a20] border-white/[0.14] shadow-2xl' : 'bg-white border-slate-200 shadow-xl'
              }`}
            >
              {(['all', 'Completed', 'Draft', 'Failed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setFilterStatus(st);
                    setShowFilterMenu(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                    filterStatus === st
                      ? 'bg-blue-600/20 text-blue-400'
                      : isDark
                        ? 'hover:bg-white/[0.08] text-slate-200'
                        : 'hover:bg-slate-100 text-slate-800'
                  }`}
                >
                  {st === 'all' ? 'All Projects' : st}
                </button>
              ))}
            </div>
          )}

          {showMoreMenu && (
            <div
              className={`absolute right-0 top-12 w-48 p-1.5 rounded-2xl border z-40 ${
                isDark ? 'bg-[#181a20] border-white/[0.14] shadow-2xl' : 'bg-white border-slate-200 shadow-xl'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setShowMoreMenu(false);
                  onOpenModelsModal(rect);
                }}
                className={`w-full flex items-center gap-2 text-left px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                  isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                }`}
              >
                <Film className="w-3.5 h-3.5 text-blue-400" />
                <span>Browse Ranked Models</span>
              </button>
              {onRefreshCatalog && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onRefreshCatalog();
                  }}
                  className={`w-full flex items-center gap-2 text-left px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                    isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Refresh Capabilities</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Hero Prompt Section with Radial Blue Glow */}
      <section className="relative px-4 pt-4 pb-9 flex flex-col items-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[min(92vw,760px)] h-64 rounded-full blur-3xl opacity-75"
          style={{
            background: isDark
              ? 'radial-gradient(ellipse at center, rgba(16, 78, 165, 0.45) 0%, rgba(11, 35, 80, 0.25) 45%, rgba(0,0,0,0) 75%)'
              : 'radial-gradient(ellipse at center, rgba(37, 99, 235, 0.20) 0%, rgba(96, 165, 250, 0.12) 45%, rgba(255,255,255,0) 75%)'
          }}
        />

        <motion.h1
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 text-xl sm:text-2xl font-bold tracking-tight text-center mb-6"
        >
          What do you want to create today?
        </motion.h1>

        {/* Central Composer Card */}
        <form
          onSubmit={handleSubmit}
          className={`relative z-20 w-full max-w-2xl rounded-[26px] border p-4 transition-all ${
            isGlass
              ? 'glass-panel-elevated'
              : isDark
                ? 'bg-[#202226]/95 border-white/[0.12] shadow-[0_20px_60px_rgba(0,0,0,0.65)]'
                : 'bg-white border-slate-200 shadow-xl'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".png,.jpg,.jpeg,.webp,.gif,.svg,.mp4,.webm,.mov,.mp3,.wav,.pdf,.txt,.html,.htm"
            className="hidden"
            onChange={(e) => {
              void handleFileAttach(e.target.files);
              e.target.value = '';
            }}
          />

          {attachedAssets.length > 0 && (
            <div className={`flex flex-wrap gap-2 mb-3 pb-2.5 border-b ${isDark ? 'border-white/[0.10]' : 'border-slate-200'}`}>
              {attachedAssets.map((asset) => (
                <div
                  key={asset.id}
                  className={`flex items-center gap-2 px-2.5 py-1 rounded-xl text-xs border ${
                    isDark ? 'bg-black/35 border-white/[0.10]' : 'bg-slate-100 border-slate-200'
                  }`}
                >
                  {asset.kind === 'image' && asset.previewUrl && (
                    <img src={asset.previewUrl} alt={asset.name} className="w-5 h-5 rounded object-cover" />
                  )}
                  <span className="truncate max-w-[140px]">{asset.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachedAssets((prev) => prev.filter((a) => a.id !== asset.id))}
                    className="opacity-60 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {uploadErr && <div className="mb-2 text-[11px] text-rose-400">{uploadErr}</div>}

          <textarea
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            rows={2}
            placeholder="Describe what you want to create..."
            className={`w-full bg-transparent outline-none resize-none text-sm sm:text-[15px] leading-relaxed ${
              isDark ? 'text-white placeholder:text-slate-400' : 'text-slate-900 placeholder:text-slate-500'
            }`}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {/* Ranked Models Floating Trigger + Custom Google-Sans Dropdowns */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => onOpenModelsModal(e.currentTarget.getBoundingClientRect())}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.12] text-slate-100'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                <span>Models</span>
                <span className="opacity-70 font-normal hidden sm:inline">
                  • {selectedModel.name} {selectedModel.version ? `(${selectedModel.version})` : ''}
                </span>
                {!selectedModel.isConfigured && (
                  <span title="Temporarily routed via Google Video Engine" className="inline-flex">
                    <ArrowRightLeft className="w-3 h-3 text-blue-400 shrink-0" />
                  </span>
                )}
              </button>

              <VideoCustomDropdown<VideoAspectRatio>
                value={aspectRatio}
                onChange={setAspectRatio}
                ariaLabel="Aspect Ratio"
                size="xs"
                theme={theme}
                uiStyle={uiStyle}
                options={[
                  { value: '16:9', label: '16:9', description: 'Widescreen' },
                  { value: '9:16', label: '9:16', description: 'Vertical Reels' },
                  { value: '1:1', label: '1:1', description: 'Square' },
                  { value: '4:3', label: '4:3', description: 'Classic Cinema' },
                  { value: '3:4', label: '3:4', description: 'Portrait Frame' }
                ]}
              />

              <VideoCustomDropdown<number>
                value={durationSec}
                onChange={setDurationSec}
                ariaLabel="Target Duration"
                size="xs"
                theme={theme}
                uiStyle={uiStyle}
                options={[
                  { value: 5, label: '5s' },
                  { value: 8, label: '8s' },
                  { value: 10, label: '10s' },
                  { value: 15, label: '15s' },
                  { value: 30, label: '30s' },
                  { value: 60, label: '60s (1m)' },
                  { value: 180, label: '3m' },
                  { value: 300, label: '5m' },
                  { value: 600, label: '10m' }
                ]}
              />
            </div>

            {/* Attach + Mic + Submit */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className={`p-2 rounded-full transition-colors cursor-pointer ${
                  isDark ? 'text-slate-300 hover:bg-white/[0.10]' : 'text-slate-600 hover:bg-slate-100'
                }`}
                title="Attach images, video frames, audio, scripts, or docs"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleVoice}
                className={`p-2 rounded-full transition-colors cursor-pointer ${
                  isDictating
                    ? 'text-rose-400 bg-rose-500/15 animate-pulse'
                    : isDark
                      ? 'text-slate-300 hover:bg-white/[0.10]'
                      : 'text-slate-600 hover:bg-slate-100'
                }`}
                title="Voice dictation"
              >
                <Mic className="w-4 h-4" />
              </button>

              <button
                type="submit"
                disabled={!promptInput.trim() && attachedAssets.length === 0}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                  promptInput.trim() || attachedAssets.length > 0
                    ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-md cursor-pointer'
                    : isDark
                      ? 'bg-white/[0.15] text-slate-400 cursor-not-allowed'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
                title="Create Video Project"
              >
                <ArrowUp className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </form>

        {/* Quick Creation Suggestions */}
        <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 mt-4 max-w-2xl">
          {HOME_VIDEO_IDEAS.map((idea) => (
            <button
              key={idea.label}
              type="button"
              onClick={() => setPromptInput(idea.prompt)}
              className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-all cursor-pointer ${
                isDark
                  ? 'border-white/[0.10] bg-white/[0.04] hover:bg-white/[0.10] text-slate-300'
                  : 'border-slate-200 bg-white hover:border-blue-400 text-slate-700'
              }`}
            >
              {idea.label}
            </button>
          ))}
        </div>
      </section>

      {/* 3-Column Project Grid Led by '+' New Project Card */}
      <section className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-7 pb-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Card 1: New Project (+ with ^⇧O badge) */}
          <button
            type="button"
            onClick={() =>
              onCreateAndOpenProject({
                prompt: '',
                aspectRatio,
                durationSec,
                assets: attachedAssets,
                autoGenerate: false
              })
            }
            className={`group aspect-[16/10] rounded-3xl border flex flex-col items-center justify-center gap-3 transition-all cursor-pointer ${
              isDark
                ? 'bg-[#202226]/90 hover:bg-[#272a30] border-white/[0.10] hover:border-blue-500/45'
                : 'bg-white hover:bg-blue-50/40 border-slate-200 hover:border-blue-400 shadow-sm'
            }`}
          >
            <Plus className={`w-11 h-11 stroke-[1.5] transition-transform group-hover:scale-110 ${isDark ? 'text-slate-300' : 'text-slate-500'}`} />
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                isDark ? 'border-white/[0.14] bg-black/25 text-slate-400' : 'border-slate-200 bg-slate-100 text-slate-500'
              }`}
            >
              ^⇧O
            </span>
          </button>

          {/* Saved / Recent Video Projects */}
          {filteredProjects.map((proj) => {
            const firstVideo = proj.finalVideoUrl || proj.cards.find((c) => c.videoUrl)?.videoUrl;
            const firstImage =
              proj.thumbnailUrl ||
              proj.cards.find((c) => c.imageUrl)?.imageUrl ||
              proj.assets.find((a) => a.kind === 'image')?.previewUrl;

            return (
              <div
                key={proj.id}
                onClick={() => onOpenProject(proj)}
                className={`group relative aspect-[16/10] rounded-3xl border overflow-hidden cursor-pointer transition-all ${
                  isDark
                    ? 'bg-[#1a1c20] border-white/[0.10] hover:border-blue-500/50 hover:shadow-[0_0_24px_rgba(59,130,246,0.18)]'
                    : 'bg-white border-slate-200 hover:border-blue-400 shadow-sm hover:shadow-md'
                }`}
              >
                {firstVideo ? (
                  <video
                    src={firstVideo}
                    muted
                    playsInline
                    className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity"
                  />
                ) : firstImage ? (
                  <img
                    src={firstImage}
                    alt={proj.title}
                    className="w-full h-full object-cover opacity-80 group-hover:opacity-95 transition-opacity"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col justify-between p-4 pb-16">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-medium px-2 py-0.5 rounded-md ${
                            isDark ? 'bg-white/[0.08] text-slate-300' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {proj.aspectRatio} • {proj.durationSec >= 60 ? `${Math.round(proj.durationSec / 60)}m` : `${proj.durationSec}s`}
                        </span>
                        <span
                          className={`text-[10px] flex items-center gap-1 ${
                            isDark ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          <Clock className="w-2.5 h-2.5" />
                          <span>{new Date(proj.updatedAt).toLocaleDateString()}</span>
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                          proj.status === 'Completed'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : proj.status === 'Failed'
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-blue-500/15 text-blue-400'
                        }`}
                      >
                        {proj.status}
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed line-clamp-3 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      {proj.prompt || 'Blank canvas workspace'}
                    </p>
                  </div>
                )}

                {/* Gradient Footer & Delete (strictly anchored below reserved pb-16 content) */}
                <div className="absolute inset-x-0 bottom-0 px-4 py-3 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{proj.title}</div>
                    <div className="text-[10px] text-white/75 truncate">
                      {proj.modelId} • {proj.cards.length} {proj.cards.length === 1 ? 'card' : 'cards'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteProject(proj.id);
                    }}
                    className="p-1.5 rounded-xl bg-black/55 hover:bg-rose-600 text-white opacity-0 group-hover:opacity-100 transition-all cursor-pointer shrink-0"
                    title="Delete project"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {filteredProjects.length < 5 &&
            Array.from({ length: Math.max(0, 5 - filteredProjects.length) }).map((_, idx) => (
              <div
                key={`placeholder-${idx}`}
                className={`hidden sm:flex aspect-[16/10] rounded-3xl border items-center justify-center text-xs ${
                  isDark
                    ? 'bg-[#1a1c20]/45 border-white/[0.04] text-slate-600'
                    : 'bg-white/45 border-slate-200/60 text-slate-400'
                }`}
              >
                {idx === 0 && filteredProjects.length === 0 ? 'Your video projects appear here' : ''}
              </div>
            ))}
        </div>
      </section>
    </div>
  );
};

export default VideoStudioHome;
