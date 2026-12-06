import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Download,
  Film,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Sliders,
  ArrowUp,
  ArrowDown,
  Music,
  Loader2,
  Sparkles
} from 'lucide-react';
import type {
  VideoClipJob,
  VideoCompositionClipInput,
  VideoGridCard,
  VideoProjectAsset,
  VideoResolution
} from '../../types/video';
import { composeVideoClipsRequest } from '../../services/videoProjectService';
import { VideoCustomDropdown } from './VideoCustomDropdown';

interface VideoPreviewModalProps {
  card: VideoGridCard | null;
  projectAssets?: VideoProjectAsset[];
  onClose: () => void;
  onRetryClip?: (jobId: string, clipId: string) => void;
  onUpdateCard?: (updatedCard: VideoGridCard) => void;
  theme: 'light' | 'dark';
  uiStyle: 'glass' | 'classic';
}

interface EditableClipItem {
  id: string;
  sceneNumber: number;
  title: string;
  url: string;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  nativeResolution?: VideoResolution;
}

const QUALITY_OPTIONS: Array<{ value: VideoResolution; label: string; description: string }> = [
  { value: '120p', label: '120p', description: 'Ultra-light preview' },
  { value: '360p', label: '360p', description: 'Fast mobile preview' },
  { value: '420p', label: '420p', description: 'Compact draft' },
  { value: '480p', label: '480p', description: 'Standard SD' },
  { value: '720p', label: '720p HD', description: 'Crisp web HD' },
  { value: '1080p', label: '1080p FHD', description: 'Full HD master' },
  { value: '4k', label: '4K UHD', description: 'Lanczos-scaled 2160p' },
  { value: '6k', label: '6K', description: 'Lanczos-scaled 3456p' },
  { value: '8k', label: '8K UHD', description: 'Lanczos-scaled 4320p' }
];

export const VideoPreviewModal: React.FC<VideoPreviewModalProps> = ({
  card,
  projectAssets = [],
  onClose,
  onRetryClip,
  onUpdateCard,
  theme,
  uiStyle
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const [selectedClipUrl, setSelectedClipUrl] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);

  const [editableClips, setEditableClips] = useState<EditableClipItem[]>([]);
  const [transition, setTransition] = useState<'fade' | 'none'>('fade');
  const [targetResolution, setTargetResolution] = useState<VideoResolution>('1080p');
  const [audioMediaUrl, setAudioMediaUrl] = useState<string>('');
  const [isComposing, setIsComposing] = useState(false);
  const [composeMsg, setComposeMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!card) return;
    setSelectedClipUrl(null);
    setComposeMsg(null);
    setTargetResolution(card.targetResolution || card.resolution || '1080p');

    const completedClips: VideoClipJob[] = (card.clips || []).filter((c) => Boolean(c.outputVideoUrl));
    if (completedClips.length > 0) {
      setEditableClips(
        completedClips.map((c) => ({
          id: c.id,
          sceneNumber: c.sceneNumber,
          title: c.title,
          url: c.outputVideoUrl!,
          durationSec: c.durationSec || 5,
          trimStartSec: 0,
          trimEndSec: c.durationSec || 5,
          nativeResolution: c.nativeResolution
        }))
      );
    } else if (card.finalVideoUrl || card.videoUrl) {
      setEditableClips([
        {
          id: card.id,
          sceneNumber: 1,
          title: card.title || 'Main Clip',
          url: (card.finalVideoUrl || card.videoUrl)!,
          durationSec: card.durationSec || 5,
          trimStartSec: 0,
          trimEndSec: card.durationSec || 5,
          nativeResolution: card.nativeResolution
        }
      ]);
    } else {
      setEditableClips([]);
    }

    const defaultAudio = projectAssets.find((a) => a.kind === 'audio');
    setAudioMediaUrl(defaultAudio ? defaultAudio.mediaUrl : '');
  }, [card?.id]);

  const audioAssets = useMemo(
    () => projectAssets.filter((a) => a.kind === 'audio'),
    [projectAssets]
  );

  if (!card) return null;

  const activeVideoUrl = selectedClipUrl || card.finalVideoUrl || card.videoUrl;
  const clips = card.clips || [];

  const moveClip = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= editableClips.length) return;
    const copy = [...editableClips];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setEditableClips(copy);
  };

  const updateTrim = (id: string, field: 'trimStartSec' | 'trimEndSec', val: number) => {
    setEditableClips((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const safeVal = Math.max(0, Number.isFinite(val) ? val : 0);
        if (field === 'trimStartSec') {
          return {
            ...item,
            trimStartSec: Math.min(safeVal, Math.max(0, item.trimEndSec - 0.5))
          };
        }
        return {
          ...item,
          trimEndSec: Math.max(item.trimStartSec + 0.5, safeVal)
        };
      })
    );
  };

  const handleAssemble = async () => {
    if (editableClips.length === 0 || isComposing) return;
    setIsComposing(true);
    setComposeMsg(null);
    try {
      const clipInputs: VideoCompositionClipInput[] = editableClips.map((c) => ({
        url: c.url,
        trimStartSec: c.trimStartSec > 0 ? c.trimStartSec : undefined,
        trimEndSec: c.trimEndSec < c.durationSec ? c.trimEndSec : undefined
      }));
      const result = await composeVideoClipsRequest({
        clips: clipInputs,
        aspectRatio: card.aspectRatio,
        targetResolution,
        transition,
        audioMediaUrl: audioMediaUrl || undefined
      });
      setSelectedClipUrl(null);
      if (onUpdateCard) {
        onUpdateCard({
          ...card,
          finalVideoUrl: result.finalVideoUrl,
          videoUrl: result.finalVideoUrl,
          targetResolution,
          resolution: targetResolution,
          wasUpscaled: ['4k', '6k', '8k'].includes(targetResolution),
          updatedAt: Date.now()
        });
      }
      setComposeMsg({
        type: 'ok',
        text: `Assembled ${editableClips.length} clip(s) at ${result.width || ''}x${result.height || ''} (${result.totalDurationSec.toFixed(1)}s).`
      });
    } catch (err: any) {
      setComposeMsg({
        type: 'err',
        text: err?.message || 'FFmpeg composition failed.'
      });
    } finally {
      setIsComposing(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ fontFamily: 'var(--font-main)' }}
        className="fixed inset-0 z-[210] bg-black/85 backdrop-blur-lg flex items-center justify-center p-4"
      >
        <motion.div
          initial={{ scale: 0.96, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.96, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-4xl rounded-3xl overflow-hidden border ${
            isGlass
              ? 'glass-panel-elevated text-white'
              : isDark
                ? 'bg-[#0a0c12] border-white/[0.14] text-white shadow-2xl'
                : 'bg-white border-slate-200 text-slate-900 shadow-2xl'
          }`}
        >
          {/* Header */}
          <div className={`px-5 py-3.5 flex items-center justify-between gap-2 border-b ${isDark ? 'border-white/[0.10]' : 'border-slate-200'}`}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold truncate">{card.title || 'Video Output'}</h3>
                {card.wasUpscaled && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-300 border border-blue-500/25 shrink-0">
                    Lanczos Scaled ({card.targetResolution || card.resolution})
                  </span>
                )}
              </div>
              <p className="text-[11px] opacity-65 truncate">
                {card.selectedModelId || card.modelId}
                {card.usingTemporaryGoogleRouting && card.executionModelId
                  ? ` (via ${card.executionModelId})`
                  : ''}{' '}
                • {card.aspectRatio} • {card.targetResolution || card.resolution} • {card.durationSec}s • {card.status}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {editableClips.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowEditor((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    showEditor
                      ? 'bg-blue-600 text-white border-blue-500'
                      : isDark
                        ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.12] text-slate-200'
                        : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Clip Editor</span>
                </button>
              )}

              {activeVideoUrl && (
                <a
                  href={activeVideoUrl}
                  download={`bbox-video-${card.id}.mp4`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export MP4</span>
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl hover:bg-white/[0.10] cursor-pointer"
                aria-label="Close Video Preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-4 sm:p-6 space-y-4 max-h-[82vh] overflow-y-auto custom-scrollbar">
            {activeVideoUrl ? (
              <div className="w-full rounded-2xl overflow-hidden bg-black flex items-center justify-center max-h-[48vh]">
                <video
                  key={activeVideoUrl}
                  src={activeVideoUrl}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[48vh] w-auto max-w-full rounded-xl"
                />
              </div>
            ) : (
              <div className="py-14 rounded-2xl border border-dashed border-white/[0.15] flex flex-col items-center justify-center text-center gap-2">
                <Film className="w-8 h-8 opacity-45" />
                <p className="text-sm font-semibold">No playable video rendered yet</p>
                {card.error && <p className="text-xs text-rose-400 max-w-md">{card.error}</p>}
              </div>
            )}

            {/* Inbuilt Clip Assembly Editor */}
            {showEditor && editableClips.length > 0 && (
              <div
                className={`p-4 rounded-2xl border space-y-3.5 ${
                  isDark ? 'bg-white/[0.03] border-white/[0.12]' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                      <span>Inbuilt Clip Assembly Editor</span>
                    </div>
                    <p className="text-[11px] opacity-65">
                      Reorder clips, set trim ranges, mix an audio track, and assemble via FFmpeg.
                    </p>
                  </div>
                </div>

                {/* Sequence & Trims */}
                <div className="space-y-2">
                  {editableClips.map((item, idx) => (
                    <div
                      key={item.id}
                      className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                        isDark ? 'bg-black/30 border-white/[0.10]' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-blue-600/20 text-blue-400 flex items-center justify-center text-[10px] font-bold shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-semibold truncate max-w-[180px]">{item.title}</span>
                        <span className="text-[10px] opacity-55">({item.durationSec}s)</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1 text-[10px] opacity-80">
                          <span>Start</span>
                          <input
                            type="number"
                            min={0}
                            max={Math.max(0, item.durationSec - 0.5)}
                            step={0.5}
                            value={item.trimStartSec}
                            onChange={(e) => updateTrim(item.id, 'trimStartSec', Number(e.target.value))}
                            className={`w-14 px-1.5 py-0.5 rounded border text-[11px] outline-none ${
                              isDark ? 'bg-black/40 border-white/[0.12] text-white' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                        </label>
                        <label className="flex items-center gap-1 text-[10px] opacity-80">
                          <span>End</span>
                          <input
                            type="number"
                            min={0.5}
                            max={item.durationSec}
                            step={0.5}
                            value={item.trimEndSec}
                            onChange={(e) => updateTrim(item.id, 'trimEndSec', Number(e.target.value))}
                            className={`w-14 px-1.5 py-0.5 rounded border text-[11px] outline-none ${
                              isDark ? 'bg-black/40 border-white/[0.12] text-white' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                        </label>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveClip(idx, -1)}
                            className="p-1 rounded hover:bg-white/[0.10] disabled:opacity-30 cursor-pointer"
                            title="Move earlier"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === editableClips.length - 1}
                            onClick={() => moveClip(idx, 1)}
                            className="p-1 rounded hover:bg-white/[0.10] disabled:opacity-30 cursor-pointer"
                            title="Move later"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Assembly Controls Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div>
                    <label className="text-[10px] opacity-65 block mb-1">Transition</label>
                    <VideoCustomDropdown<'fade' | 'none'>
                      value={transition}
                      onChange={setTransition}
                      fullWidth
                      size="xs"
                      theme={theme}
                      uiStyle={uiStyle}
                      options={[
                        { value: 'fade', label: 'Smooth Crossfade' },
                        { value: 'none', label: 'Hard Cut' }
                      ]}
                    />
                  </div>

                  <div>
                    <label className="text-[10px] opacity-65 block mb-1">Target Output Quality</label>
                    <VideoCustomDropdown<VideoResolution>
                      value={targetResolution}
                      onChange={setTargetResolution}
                      fullWidth
                      size="xs"
                      theme={theme}
                      uiStyle={uiStyle}
                      options={QUALITY_OPTIONS}
                    />
                  </div>

                  <div>
                    <label className="text-[10px] opacity-65 flex items-center gap-1 mb-1">
                      <Music className="w-3 h-3 text-emerald-400" />
                      <span>Background Audio</span>
                    </label>
                    <VideoCustomDropdown<string>
                      value={audioMediaUrl}
                      onChange={setAudioMediaUrl}
                      fullWidth
                      size="xs"
                      theme={theme}
                      uiStyle={uiStyle}
                      options={[
                        { value: '', label: 'Original Clip Audio' },
                        ...audioAssets.map((a) => ({
                          value: a.mediaUrl,
                          label: a.name
                        }))
                      ]}
                    />
                  </div>
                </div>

                {composeMsg && (
                  <div
                    className={`p-2.5 rounded-xl text-xs border ${
                      composeMsg.type === 'ok'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                    }`}
                  >
                    {composeMsg.text}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[10px] opacity-60">
                    {['4k', '6k', '8k'].includes(targetResolution)
                      ? 'Note: 4K/6K/8K outputs use FFmpeg Lanczos upscaling above native synthesis.'
                      : 'Native FFmpeg render & stream verification.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleAssemble()}
                    disabled={isComposing}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    {isComposing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                    <span>{isComposing ? 'Assembling...' : 'Assemble & Export Final MP4'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Final vs Scene Clips Switcher */}
            {clips.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider opacity-70">
                    Scene Clips ({clips.length})
                  </span>
                  {card.finalVideoUrl && (
                    <button
                      type="button"
                      onClick={() => setSelectedClipUrl(null)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        !selectedClipUrl
                          ? 'bg-blue-600 text-white'
                          : isDark
                            ? 'bg-white/[0.08] hover:bg-white/[0.14]'
                            : 'bg-slate-100 hover:bg-slate-200'
                      }`}
                    >
                      Final Assembled Output
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {clips.map((clip) => (
                    <div
                      key={clip.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                        selectedClipUrl === clip.outputVideoUrl && clip.outputVideoUrl
                          ? 'border-blue-500/70 bg-blue-500/10'
                          : isDark
                            ? 'border-white/[0.10] bg-white/[0.03]'
                            : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          {clip.status === 'Completed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : clip.status === 'Failed' ? (
                            <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          ) : null}
                          <span className="truncate">
                            {clip.sceneNumber}. {clip.title}
                          </span>
                        </div>
                        <p className="text-[11px] opacity-65 truncate mt-0.5">
                          {clip.durationSec}s • {clip.status} {clip.error ? `— ${clip.error}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {clip.outputVideoUrl && (
                          <button
                            type="button"
                            onClick={() => setSelectedClipUrl(clip.outputVideoUrl!)}
                            className="px-2.5 py-1 rounded-lg bg-blue-600/80 hover:bg-blue-500 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Play
                          </button>
                        )}
                        {clip.status === 'Failed' && card.jobId && onRetryClip && (
                          <button
                            type="button"
                            onClick={() => onRetryClip(card.jobId!, clip.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[11px] font-semibold cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" /> Retry
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
