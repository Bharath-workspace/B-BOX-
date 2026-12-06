import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Search,
  Sparkles,
  Check,
  Volume2,
  Image as ImageIcon,
  Film,
  Layers,
  Clock,
  Activity,
  RefreshCw,
  ShieldAlert,
  Move3d,
  ArrowRightLeft,
  Award
} from 'lucide-react';
import type {
  VideoAccessBadge,
  VideoModelDescriptor,
  VideoModelQualityTier
} from '../../types/video';
import { VideoCustomDropdown } from './VideoCustomDropdown';

interface VideoModelSelectorPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  anchorRect?: DOMRect | null;
  models: VideoModelDescriptor[];
  selectedModelId: string;
  onSelectModel: (model: VideoModelDescriptor) => void;
  onRunLiveProbe?: () => Promise<void>;
  isProbing?: boolean;
  theme: 'light' | 'dark';
  uiStyle: 'glass' | 'classic';
}

const BADGE_STYLES: Record<VideoAccessBadge, string> = {
  FREE: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  'FREE TIER': 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  PAID: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  UNAVAILABLE: 'bg-slate-500/15 text-slate-400 border-slate-500/25',
  'COMING SOON': 'bg-purple-500/15 text-purple-400 border-purple-500/30'
};

const TIER_SECTIONS: Array<{
  tier: VideoModelQualityTier;
  heading: string;
  sub: string;
  accentClass: string;
}> = [
  {
    tier: 'TOP',
    heading: 'TOP — BEST MODELS',
    sub: 'Highest fidelity, motion coherence, and multi-scene consistency',
    accentClass: 'text-blue-400 border-blue-500/25 bg-blue-500/10'
  },
  {
    tier: 'MIDDLE',
    heading: 'MIDDLE — GOOD MODELS',
    sub: 'Balanced cinematic quality, stylized rendering, and iteration speed',
    accentClass: 'text-cyan-400 border-cyan-500/25 bg-cyan-500/10'
  },
  {
    tier: 'BOTTOM',
    heading: 'BOTTOM — BASIC MODELS',
    sub: 'Rapid drafts, legacy presets, and lightweight previews',
    accentClass: 'text-slate-400 border-white/[0.10] bg-white/[0.04]'
  }
];

export const VideoModelSelectorPopover: React.FC<VideoModelSelectorPopoverProps> = ({
  isOpen,
  onClose,
  anchorRect,
  models,
  selectedModelId,
  onSelectModel,
  onRunLiveProbe,
  isProbing = false,
  theme,
  uiStyle
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const popoverRef = useRef<HTMLDivElement>(null);

  const [queryText, setQueryText] = useState('');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [capabilityFilter, setCapabilityFilter] = useState<'all' | 'i2v' | 'audio' | 'ref' | 'extend' | 'motion'>('all');
  const [tierFilter, setTierFilter] = useState<'all' | VideoModelQualityTier>('all');
  const [viewportSize, setViewportSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800
  }));

  useEffect(() => {
    const onResize = () => setViewportSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onMouseDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [isOpen, onClose]);

  const providers = useMemo(() => {
    const map = new Map<string, string>();
    models.forEach((m) => map.set(m.providerId, m.providerName));
    return Array.from(map.entries());
  }, [models]);

  const filteredModels = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return models
      .filter((m) => {
        if (providerFilter !== 'all' && m.providerId !== providerFilter) return false;
        if (tierFilter !== 'all' && (m.qualityTier || 'MIDDLE') !== tierFilter) return false;
        if (capabilityFilter === 'i2v' && !m.supportedModes.includes('image_to_video')) return false;
        if (capabilityFilter === 'audio' && !m.supportsAudio) return false;
        if (capabilityFilter === 'ref' && !m.supportsReferenceImages) return false;
        if (capabilityFilter === 'extend' && !m.supportsExtension) return false;
        if (capabilityFilter === 'motion' && !m.supportsMotionControl) return false;
        if (q) {
          const hay = `${m.name} ${m.version || ''} ${m.id} ${m.providerName} ${m.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.rankingScore || 0) - (a.rankingScore || 0));
  }, [models, providerFilter, tierFilter, capabilityFilter, queryText]);

  const groupedByTier = useMemo(() => {
    return TIER_SECTIONS.map((sec) => ({
      ...sec,
      items: filteredModels.filter((m) => (m.qualityTier || 'MIDDLE') === sec.tier)
    })).filter((g) => g.items.length > 0);
  }, [filteredModels]);

  // Compute compact anchored floating position within viewport bounds
  const popoverPosition = useMemo<React.CSSProperties>(() => {
    const vw = viewportSize.w;
    const vh = viewportSize.h;
    const isNarrow = vw < 640;
    const width = isNarrow ? Math.max(296, vw - 24) : Math.min(540, vw - 32);
    const maxHeight = Math.min(560, vh - 32);

    if (isNarrow || !anchorRect) {
      return {
        left: Math.max(12, Math.round((vw - width) / 2)),
        top: Math.max(16, Math.round((vh - maxHeight) / 2)),
        width,
        maxHeight
      };
    }

    const spaceBelow = vh - anchorRect.bottom - 14;
    const spaceAbove = anchorRect.top - 14;
    const preferAbove = spaceBelow < 340 && spaceAbove > spaceBelow;

    const top = preferAbove
      ? Math.max(14, Math.round(anchorRect.top - Math.min(maxHeight, spaceAbove) - 10))
      : Math.max(14, Math.min(vh - maxHeight - 14, Math.round(anchorRect.bottom + 10)));

    const left = Math.max(14, Math.min(vw - width - 14, Math.round(anchorRect.left)));

    return {
      left,
      top,
      width,
      maxHeight: Math.min(maxHeight, preferAbove ? spaceAbove - 10 : Math.max(320, spaceBelow))
    };
  }, [anchorRect, viewportSize]);

  const activeGoogleModel = useMemo(
    () =>
      models.find((m) => m.providerId === 'google-gemini' && m.isConfigured) ||
      models.find((m) => m.isConfigured),
    [models]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={popoverRef}
          initial={{ opacity: 0, scale: 0.97, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 6 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          style={{ ...popoverPosition, fontFamily: 'var(--font-main)' }}
          className={`fixed z-[220] flex flex-col rounded-3xl overflow-hidden border shadow-[0_24px_70px_rgba(0,0,0,0.62)] ${
            isGlass
              ? isDark
                ? 'bg-[#10131c]/95 border-white/[0.14] text-white backdrop-blur-2xl'
                : 'bg-white/95 border-slate-200 text-slate-900 backdrop-blur-2xl'
              : isDark
                ? 'bg-[#12151e] border-white/[0.12] text-white'
                : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {/* Compact Header */}
          <div className={`px-4 py-3 flex items-center justify-between gap-2 border-b ${isDark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isDark ? 'bg-blue-500/15 text-blue-400' : 'bg-blue-50 text-blue-600'}`}>
                <Film className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight truncate">Video Generation Models</div>
                <div className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Version-ranked presets • Active Google engine fallback if external key unset
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onRunLiveProbe && (
                <button
                  type="button"
                  onClick={onRunLiveProbe}
                  disabled={isProbing}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer ${
                    isDark
                      ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.10] text-slate-200'
                      : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                  }`}
                  title="Manually probe non-paid Gemini video availability (respects cooldowns; never probes paid models)"
                >
                  <RefreshCw className={`w-3 h-3 ${isProbing ? 'animate-spin' : ''}`} />
                  <span>{isProbing ? 'Probing...' : 'Verify Live'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                  isDark ? 'hover:bg-white/[0.10] text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                }`}
                aria-label="Close Models Popover"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search & Custom Filters */}
          <div className={`px-4 py-2.5 space-y-2 border-b ${isDark ? 'border-white/[0.08] bg-white/[0.02]' : 'border-slate-100 bg-slate-50/70'}`}>
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${
              isDark ? 'bg-black/35 border-white/[0.10] text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}>
              <Search className="w-3.5 h-3.5 opacity-55 shrink-0" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search models, versions (4.0, 2.0, 3.1), providers..."
                className="w-full bg-transparent text-xs outline-none"
              />
              {queryText && (
                <button
                  type="button"
                  onClick={() => setQueryText('')}
                  className="opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <VideoCustomDropdown<string>
                value={providerFilter}
                onChange={(val) => setProviderFilter(val)}
                size="xs"
                theme={theme}
                uiStyle={uiStyle}
                ariaLabel="Filter by Provider"
                options={[
                  { value: 'all', label: 'All Providers' },
                  ...providers.map(([pid, pname]) => ({ value: pid, label: pname }))
                ]}
              />

              <VideoCustomDropdown
                value={tierFilter}
                onChange={(val) => setTierFilter(val as 'all' | VideoModelQualityTier)}
                size="xs"
                theme={theme}
                uiStyle={uiStyle}
                ariaLabel="Filter by Quality Tier"
                options={[
                  { value: 'all', label: 'All Ranks' },
                  { value: 'TOP', label: 'TOP — Best' },
                  { value: 'MIDDLE', label: 'MIDDLE — Good' },
                  { value: 'BOTTOM', label: 'BOTTOM — Basic' }
                ]}
              />

              <VideoCustomDropdown
                value={capabilityFilter}
                onChange={(val) => setCapabilityFilter(val as typeof capabilityFilter)}
                size="xs"
                theme={theme}
                uiStyle={uiStyle}
                ariaLabel="Filter by Capability"
                options={[
                  { value: 'all', label: 'All Capabilities' },
                  { value: 'i2v', label: 'Image-to-Video' },
                  { value: 'ref', label: 'Reference Images' },
                  { value: 'motion', label: 'Motion Control' },
                  { value: 'audio', label: 'Native Audio' },
                  { value: 'extend', label: 'Clip Extension' }
                ]}
              />
            </div>
          </div>

          {/* Ranked Model Groups */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4 custom-scrollbar">
            {groupedByTier.length === 0 ? (
              <div className="py-10 text-center text-xs opacity-60">
                No models match the active search or filter criteria.
              </div>
            ) : (
              groupedByTier.map((group) => (
                <div key={group.tier} className="space-y-2">
                  <div className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 ${group.accentClass}`}>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide">
                      <Award className="w-3.5 h-3.5 shrink-0" />
                      <span>{group.heading}</span>
                    </div>
                    <span className="text-[10px] opacity-80 truncate hidden sm:inline">{group.sub}</span>
                  </div>

                  <div className="space-y-2">
                    {group.items.map((model) => {
                      const isSelected = model.id === selectedModelId;
                      const usesTempRouting = !model.isConfigured && Boolean(activeGoogleModel);
                      return (
                        <button
                          key={model.id}
                          type="button"
                          onClick={() => {
                            onSelectModel(model);
                            onClose();
                          }}
                          className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                            isSelected
                              ? 'border-blue-500/75 bg-blue-500/[0.12] ring-1 ring-blue-500/35'
                              : isDark
                                ? 'border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.06] hover:border-white/[0.18]'
                                : 'border-slate-200 bg-white hover:border-blue-300 hover:shadow-sm'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-xs sm:text-[13px]">{model.name}</span>
                              {model.version && (
                                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                                  isDark ? 'bg-blue-500/15 text-blue-300' : 'bg-blue-50 text-blue-700'
                                }`}>
                                  {model.version}
                                </span>
                              )}
                              <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-md ${
                                isDark ? 'bg-white/[0.07] text-slate-300' : 'bg-slate-100 text-slate-600'
                              }`}>
                                {model.providerName}
                              </span>
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border uppercase tracking-wider ${BADGE_STYLES[model.accessBadge]}`}>
                                {model.accessBadge}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                                isDark ? 'bg-white/[0.06] text-slate-300' : 'bg-slate-100 text-slate-600'
                              }`}>
                                Score {model.rankingScore}
                              </span>
                              {isSelected && (
                                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-400">
                                  <Check className="w-3.5 h-3.5" /> Selected
                                </span>
                              )}
                            </div>
                          </div>

                          <p className={`text-[11px] leading-relaxed mb-2 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                            {model.description}
                          </p>

                          <div className="flex flex-wrap items-center gap-1 text-[10px]">
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md ${isDark ? 'bg-white/[0.06] text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                              <Clock className="w-2.5 h-2.5 text-blue-400" />
                              {model.minDurationSec}s–{model.maxDurationSec}s clips
                            </span>
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md ${isDark ? 'bg-white/[0.06] text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                              <Layers className="w-2.5 h-2.5 text-indigo-400" />
                              {model.supportedAspectRatios.join(', ')}
                            </span>
                            {model.supportsReferenceImages && (
                              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md ${isDark ? 'bg-white/[0.06] text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                                <ImageIcon className="w-2.5 h-2.5 text-cyan-400" />
                                {model.maxReferenceImages} Refs
                              </span>
                            )}
                            {model.supportsMotionControl && (
                              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md ${isDark ? 'bg-white/[0.06] text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                                <Move3d className="w-2.5 h-2.5 text-purple-400" />
                                Motion Control
                              </span>
                            )}
                            {model.supportsAudio && (
                              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md ${isDark ? 'bg-white/[0.06] text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                                <Volume2 className="w-2.5 h-2.5 text-emerald-400" />
                                Audio
                              </span>
                            )}
                            {model.supportsMultiClipOrchestration && (
                              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md ${isDark ? 'bg-white/[0.06] text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                                <Sparkles className="w-2.5 h-2.5 text-blue-400" />
                                Multi-clip up to 10m
                              </span>
                            )}
                          </div>

                          {usesTempRouting && (
                            <div className="mt-2 px-2 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center gap-1.5 text-[10px] text-blue-300">
                              <ArrowRightLeft className="w-3 h-3 shrink-0" />
                              <span>
                                Preset saved as <strong>{model.name}</strong>; execution temporarily routes through{' '}
                                <strong>{activeGoogleModel?.name || 'Google Gemini Video Engine'}</strong> until provider key is configured.
                              </span>
                            </div>
                          )}

                          {model.availabilityReason && !usesTempRouting && (
                            <div className={`mt-1.5 flex items-center gap-1 text-[10px] ${
                              model.accessBadge === 'UNAVAILABLE' || model.accessBadge === 'PAID'
                                ? 'text-amber-400/90'
                                : 'text-emerald-400/90'
                            }`}>
                              {model.accessBadge === 'UNAVAILABLE' || model.accessBadge === 'PAID' ? (
                                <ShieldAlert className="w-3 h-3 shrink-0" />
                              ) : (
                                <Activity className="w-3 h-3 shrink-0" />
                              )}
                              <span className="truncate">{model.availabilityReason}</span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default VideoModelSelectorPopover;
