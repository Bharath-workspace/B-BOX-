import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Maximize2,
  Minimize2,
  MousePointer2,
  Image as ImageIcon,
  Video,
  AudioLines,
  Frame,
  PenTool,
  Type,
  StickyNote,
  Plus,
  Minus,
  List,
  MapPin,
  MessageSquare,
  FolderOpen,
  Puzzle,
  GripVertical,
  Play,
  RefreshCw,
  Download,
  Trash2,
  RotateCcw,
  Copy,
  Save,
  X,
  AlertCircle,
  MoreVertical,
  Scan,
  ArrowRightLeft,
  Move3d,
  FileCode2,
  Sparkles,
  Check
} from 'lucide-react';
import type {
  VideoAspectRatio,
  VideoAssistantMessage,
  VideoChatTab,
  VideoGenerationMode,
  VideoGridCard,
  VideoJobRecord,
  VideoKeyframeConfig,
  VideoModelDescriptor,
  VideoMotionConfig,
  VideoProject,
  VideoProjectAsset,
  VideoResolution,
  VideoSceneClipPlan,
  VideoWorkspaceAction
} from '../../types/video';
import {
  askVideoAssistant,
  cancelVideoJobRequest,
  createDefaultChatTab,
  createVideoJobRequest,
  fetchVideoJobStatus,
  retryVideoClipRequest,
  saveWorkspaceLayout,
  uploadVideoStudioFile
} from '../../services/videoProjectService';
import { VideoAssistantSidebar } from './VideoAssistantSidebar';
import { VideoPreviewModal } from './VideoPreviewModal';
import { VideoCustomDropdown } from './VideoCustomDropdown';
import { MultiStageProgress } from '../chat/MultiStageProgress';

interface VideoProjectWorkspaceProps {
  project: VideoProject;
  onUpdateProject: (updated: VideoProject) => void;
  onDuplicateProject: (project: VideoProject) => void;
  onDeleteProject: (projectId: string) => void;
  onBackHome: () => void;
  models: VideoModelDescriptor[];
  onOpenModelsModal: (anchorRect?: DOMRect) => void;
  autoGenerateInitial?: boolean;
  onConsumedAutoGenerate?: () => void;
  theme: 'light' | 'dark';
  uiStyle: 'glass' | 'classic';
}

function getDefaultCardSize(
  kind: VideoGridCard['kind'],
  ar: VideoAspectRatio
): { width: number; height: number } {
  if (kind === 'note' || kind === 'text' || kind === 'script') {
    return { width: 300, height: 215 };
  }
  if (kind === 'motion' || kind === 'sketch') {
    return { width: 330, height: 270 };
  }
  if (kind === 'keyframe' || kind === 'frame') {
    return { width: 340, height: 270 };
  }
  if (kind === 'audio') {
    return { width: 310, height: 165 };
  }
  switch (ar) {
    case '9:16':
      return { width: 256, height: 430 };
    case '1:1':
      return { width: 316, height: 330 };
    case '4:3':
      return { width: 344, height: 280 };
    case '3:4':
      return { width: 278, height: 374 };
    case '16:9':
    default:
      return { width: 386, height: 252 };
  }
}

function getAspectCss(ar: VideoAspectRatio): string {
  switch (ar) {
    case '9:16':
      return '9 / 16';
    case '1:1':
      return '1 / 1';
    case '4:3':
      return '4 / 3';
    case '3:4':
      return '3 / 4';
    case '16:9':
    default:
      return '16 / 9';
  }
}

function findNonOverlappingPosition(
  cards: VideoGridCard[],
  width: number,
  height: number
): { x: number; y: number } {
  const gap = 28;
  const startX = 64;
  const startY = 82;
  const cols = 3;

  for (let slot = 0; slot < 48; slot++) {
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const cx = startX + col * (Math.max(width, 360) + gap);
    const cy = startY + row * (Math.max(height, 260) + gap);

    const overlaps = cards.some((card) => {
      const cw = card.width || getDefaultCardSize(card.kind, card.aspectRatio).width;
      const ch = card.height || getDefaultCardSize(card.kind, card.aspectRatio).height;
      return !(
        cx + width + 18 <= card.x ||
        cx >= card.x + cw + 18 ||
        cy + height + 18 <= card.y ||
        cy >= card.y + ch + 18
      );
    });
    if (!overlaps) {
      return { x: cx, y: cy };
    }
  }

  return {
    x: startX + (cards.length % 3) * 410,
    y: startY + Math.floor(cards.length / 3) * 320
  };
}

export const VideoProjectWorkspace: React.FC<VideoProjectWorkspaceProps> = ({
  project,
  onUpdateProject,
  onDuplicateProject,
  onDeleteProject,
  onBackHome,
  models,
  onOpenModelsModal,
  autoGenerateInitial = false,
  onConsumedAutoGenerate,
  theme,
  uiStyle
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  const containerRef = useRef<HTMLDivElement>(null);
  const projectRef = useRef<VideoProject>(project);
  projectRef.current = project;

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [activeTool, setActiveTool] = useState<
    'select' | 'image' | 'video' | 'audio' | 'frame' | 'draw' | 'text' | 'note'
  >('select');
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);
  const [showProjectMenu, setShowProjectMenu] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(project.title);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false);
  const [showOutline, setShowOutline] = useState(false);
  const [sidebarMinimized, setSidebarMinimized] = useState(false);
  const [previewCard, setPreviewCard] = useState<VideoGridCard | null>(null);
  const [jobsById, setJobsById] = useState<Record<string, VideoJobRecord>>({});
  const [isAskingAssistant, setIsAskingAssistant] = useState(false);
  const [showDockPlusMenu, setShowDockPlusMenu] = useState(false);
  const [showDockAudioMenu, setShowDockAudioMenu] = useState(false);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);

  // Canvas Pan & Zoom
  const [zoom, setZoom] = useState<number>(project.canvasViewport?.zoom || 100);
  const [pan, setPan] = useState<{ x: number; y: number }>({
    x: project.canvasViewport?.panX || 0,
    y: project.canvasViewport?.panY || 0
  });
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  // Movable & Resizable Floating Panels
  const [sidebarPos, setSidebarPos] = useState<{ x: number; y: number } | null>(
    project.workspaceLayout?.sidebarPos
      ? { x: project.workspaceLayout.sidebarPos.x, y: project.workspaceLayout.sidebarPos.y }
      : null
  );
  const [sidebarSize, setSidebarSize] = useState<{ width: number; height?: number }>({
    width: project.workspaceLayout?.sidebarPos?.width || 365,
    height: project.workspaceLayout?.sidebarPos?.height
  });
  const [dockPos, setDockPos] = useState<{ x: number; y: number } | null>(
    project.workspaceLayout?.dockPos
      ? { x: project.workspaceLayout.dockPos.x, y: project.workspaceLayout.dockPos.y }
      : null
  );
  const sidebarPosRef = useRef<{ x: number; y: number } | null>(sidebarPos);
  sidebarPosRef.current = sidebarPos;
  const dockPosRef = useRef<{ x: number; y: number } | null>(dockPos);
  dockPosRef.current = dockPos;

  const selectedModel = useMemoFallbackModel(models, project.modelId);
  const dockUploadRef = useRef<HTMLInputElement>(null);
  const dockAudioUploadRef = useRef<HTMLInputElement>(null);

  // Normalize Chrome chat tabs cleanly
  const chatTabs: VideoChatTab[] = useMemo(() => {
    if (Array.isArray(project.chatTabs) && project.chatTabs.length > 0) {
      return project.chatTabs;
    }
    const fallback = createDefaultChatTab(1);
    fallback.messages = project.assistantMessages || [];
    return [fallback];
  }, [project.chatTabs, project.assistantMessages]);

  const activeChatTabId = useMemo(() => {
    if (project.activeChatTabId && chatTabs.some((t) => t.id === project.activeChatTabId)) {
      return project.activeChatTabId;
    }
    return chatTabs[0].id;
  }, [project.activeChatTabId, chatTabs]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest('[data-card-menu]')) setOpenCardMenuId(null);
      if (!t.closest('[data-dock-popover]')) {
        setShowDockPlusMenu(false);
        setShowDockAudioMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  // Poll active jobs for this project
  useEffect(() => {
    const runningIds = project.cards
      .filter((c) => c.jobId && ['Preparing', 'Queued', 'Generating', 'Processing'].includes(c.status))
      .map((c) => c.jobId!);

    if (runningIds.length === 0) return;

    const interval = setInterval(async () => {
      for (const jobId of runningIds) {
        try {
          const job = await fetchVideoJobStatus(jobId);
          setJobsById((prev) => ({ ...prev, [job.id]: job }));
          const cur = projectRef.current;
          const cardIdx = cur.cards.findIndex((c) => c.jobId === job.id);
          if (cardIdx !== -1) {
            const target = cur.cards[cardIdx];
            if (
              target.status !== job.status ||
              target.finalVideoUrl !== job.finalVideoUrl ||
              target.error !== job.error ||
              target.statusNote !== job.statusNote
            ) {
              const nextCards = [...cur.cards];
              nextCards[cardIdx] = {
                ...target,
                status: job.status,
                clips: job.clips,
                finalVideoUrl: job.finalVideoUrl,
                videoUrl: job.finalVideoUrl || job.clips.find((cl) => cl.outputVideoUrl)?.outputVideoUrl,
                selectedModelId: job.selectedModelId || target.selectedModelId,
                executionModelId: job.executionModelId || target.executionModelId,
                executionProviderId: job.executionProviderId || target.executionProviderId,
                usingTemporaryGoogleRouting:
                  job.usingTemporaryGoogleRouting ?? target.usingTemporaryGoogleRouting,
                nativeResolution: job.nativeResolution || target.nativeResolution,
                targetResolution: job.targetResolution || target.targetResolution,
                wasUpscaled: job.wasUpscaled ?? target.wasUpscaled,
                error: job.error,
                errorCode: job.errorCode,
                statusNote: job.statusNote,
                updatedAt: Date.now()
              };
              onUpdateProject({
                ...cur,
                status: job.status,
                finalVideoUrl: job.finalVideoUrl || cur.finalVideoUrl,
                cards: nextCards,
                updatedAt: Date.now()
              });
            }
          }
        } catch {}
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [project.cards, onUpdateProject]);

  // Helper to collect active motion cues & selected audio track for generation
  const getCanvasDirectorHints = useCallback((cur: VideoProject) => {
    const motionCards = cur.cards.filter((c) => c.kind === 'motion' || c.kind === 'sketch');
    const motionCue = motionCards
      .map((mc) => {
        if (mc.motionConfig) {
          return `${mc.motionConfig.cameraMovement} | ${mc.motionConfig.subjectMovement} | ${mc.motionConfig.direction} (${mc.motionConfig.speed}) — ${mc.motionConfig.description}`;
        }
        return mc.noteText || '';
      })
      .filter(Boolean)
      .join('; ');

    const keyframeCard = cur.cards.find((c) => c.kind === 'keyframe' || c.kind === 'frame');
    const audioCard = cur.cards.find((c) => c.kind === 'audio' && c.audioUrl && c.audioMeta?.selectedForExport !== false);
    const audioAsset = cur.assets.find((a) => a.kind === 'audio');

    return {
      motionCue: motionCue || undefined,
      keyframeConfig: keyframeCard?.keyframeConfig,
      audioMediaUrl: audioCard?.audioUrl || audioAsset?.mediaUrl
    };
  }, []);

  // Spawn a real Video Generation Card + Backend Job
  const launchVideoGeneration = useCallback(
    async (
      promptText: string,
      scenePlans?: VideoSceneClipPlan[],
      overrideMode?: VideoGenerationMode,
      extras?: {
        motionCue?: string;
        keyframeConfig?: Partial<VideoKeyframeConfig>;
      }
    ) => {
      const cur = projectRef.current;
      const safePrompt =
        (typeof promptText === 'string' ? promptText : '').trim() ||
        (Array.isArray(scenePlans)
          ? scenePlans
              .map((s) => s?.visualPrompt || s?.title || '')
              .find((v) => v.trim().length > 0) || ''
          : '').trim() ||
        (cur.prompt || '').trim() ||
        'Cinematic animated scene';

      const cardId = `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const hints = getCanvasDirectorHints(cur);
      const effectiveKeyframe = extras?.keyframeConfig || hints.keyframeConfig;
      const modeToUse: VideoGenerationMode =
        overrideMode ||
        (scenePlans && scenePlans.length > 1
          ? 'storyboard_multi_clip'
          : (cur.assets.some((a) => a.role === 'start_frame') &&
              cur.assets.some((a) => a.role === 'end_frame')) ||
              (effectiveKeyframe?.startAssetId && effectiveKeyframe?.endAssetId)
            ? 'first_last_frame'
            : cur.assets.some((a) => a.kind === 'image')
              ? 'image_to_video'
              : cur.mode || 'text_to_video');

      const dims = getDefaultCardSize('video', cur.aspectRatio);
      const pos = findNonOverlappingPosition(cur.cards, dims.width, dims.height);

      const newCard: VideoGridCard = {
        id: cardId,
        title: safePrompt.split(/\s+/).slice(0, 5).join(' ') || 'Video Generation',
        prompt: safePrompt,
        modelId: cur.modelId,
        providerId: cur.providerId,
        selectedModelId: cur.modelId,
        usingTemporaryGoogleRouting: !selectedModel.isConfigured,
        mode: modeToUse,
        aspectRatio: cur.aspectRatio,
        resolution: cur.resolution,
        targetResolution: cur.resolution,
        durationSec: cur.durationSec,
        x: pos.x,
        y: pos.y,
        width: dims.width,
        height: dims.height,
        zIndex: cur.cards.length + 1,
        kind: 'video',
        status: 'Preparing',
        statusNote: 'Submitting job to studio queue...',
        createdAt: Date.now(),
        updatedAt: Date.now()
      };

      const withCard: VideoProject = {
        ...cur,
        prompt: safePrompt,
        status: 'Preparing',
        cards: [...cur.cards, newCard],
        updatedAt: Date.now()
      };
      onUpdateProject(withCard);

      try {
        const job = await createVideoJobRequest({
          projectId: cur.id,
          cardId,
          prompt: safePrompt,
          mode: modeToUse,
          modelId: cur.modelId,
          providerId: cur.providerId,
          selectedModelId: cur.modelId,
          selectedProviderId: cur.providerId,
          aspectRatio: cur.aspectRatio,
          resolution: cur.resolution,
          targetResolution: cur.resolution,
          requestedDurationSec: cur.durationSec,
          assets: cur.assets,
          scenePlans,
          motionCue: extras?.motionCue || hints.motionCue,
          keyframeConfig: effectiveKeyframe,
          audioMediaUrl: hints.audioMediaUrl
        });

        setJobsById((prev) => ({ ...prev, [job.id]: job }));
        const latest = projectRef.current;
        onUpdateProject({
          ...latest,
          status: job.status,
          activeJobIds: Array.from(new Set([...latest.activeJobIds, job.id])),
          cards: latest.cards.map((c) =>
            c.id === cardId
              ? {
                  ...c,
                  jobId: job.id,
                  status: job.status,
                  clips: job.clips,
                  selectedModelId: job.selectedModelId,
                  executionModelId: job.executionModelId,
                  executionProviderId: job.executionProviderId,
                  usingTemporaryGoogleRouting: job.usingTemporaryGoogleRouting,
                  nativeResolution: job.nativeResolution,
                  targetResolution: job.targetResolution,
                  wasUpscaled: job.wasUpscaled,
                  statusNote: job.statusNote,
                  error: job.error,
                  errorCode: job.errorCode,
                  updatedAt: Date.now()
                }
              : c
          ),
          updatedAt: Date.now()
        });
      } catch (err: any) {
        const conciseMsg =
          err?.userMessage || err?.message || 'Failed to enqueue video generation job.';
        setWorkspaceNotice(conciseMsg);
        const latest = projectRef.current;
        onUpdateProject({
          ...latest,
          status: 'Failed',
          cards: latest.cards.map((c) =>
            c.id === cardId
              ? {
                  ...c,
                  status: 'Failed',
                  error: conciseMsg,
                  errorCode: err?.errorCode,
                  updatedAt: Date.now()
                }
              : c
          ),
          updatedAt: Date.now()
        });
      }
    },
    [getCanvasDirectorHints, onUpdateProject, selectedModel.isConfigured]
  );

  // Auto-generate when launched from Video Studio Home prompt
  const autoGenFiredRef = useRef(false);
  useEffect(() => {
    if (
      autoGenerateInitial &&
      !autoGenFiredRef.current &&
      project.prompt &&
      project.cards.length === 0
    ) {
      autoGenFiredRef.current = true;
      onConsumedAutoGenerate?.();
      void launchVideoGeneration(project.prompt);
    }
  }, [autoGenerateInitial, project.prompt, project.cards.length, launchVideoGeneration, onConsumedAutoGenerate]);

  const addUtilityCard = useCallback(
    (kind: VideoGridCard['kind'], extras?: Partial<VideoGridCard>): VideoGridCard => {
      const cur = projectRef.current;
      const dims = getDefaultCardSize(kind, cur.aspectRatio);
      const pos =
        typeof extras?.x === 'number' && typeof extras?.y === 'number'
          ? { x: extras.x, y: extras.y }
          : findNonOverlappingPosition(cur.cards, dims.width, dims.height);

      const defaultTitle =
        kind === 'note'
          ? 'Production Note'
          : kind === 'script' || kind === 'text'
            ? 'Scene Script'
            : kind === 'keyframe' || kind === 'frame'
              ? 'Keyframe Interpolator'
              : kind === 'motion' || kind === 'sketch'
                ? 'Motion Control'
                : kind === 'audio'
                  ? 'Audio Track'
                  : 'Canvas Item';

      const card: VideoGridCard = {
        id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: extras?.title || defaultTitle,
        prompt: extras?.prompt || '',
        modelId: cur.modelId,
        providerId: cur.providerId,
        mode: cur.mode,
        aspectRatio: cur.aspectRatio,
        resolution: cur.resolution,
        durationSec: cur.durationSec,
        x: pos.x,
        y: pos.y,
        width: extras?.width || dims.width,
        height: extras?.height || dims.height,
        zIndex: cur.cards.length + 1,
        kind,
        status: 'Completed',
        noteText:
          extras?.noteText ??
          (kind === 'note'
            ? 'Director cue: emphasize atmosphere, lens flare, and natural motion...'
            : kind === 'script' || kind === 'text'
              ? 'SCENE 1 - EXT. GOLDEN HOUR COAST\nCamera slowly dollies in on subject...'
              : ''),
        motionConfig:
          extras?.motionConfig ||
          (kind === 'motion' || kind === 'sketch'
            ? {
                cameraMovement: 'Slow Dolly Push-In',
                subjectMovement: 'Natural fluid motion',
                direction: 'Forward / Slight Left',
                speed: 'medium',
                description: 'Maintain steady horizon and crisp foreground parallax.'
              }
            : undefined),
        keyframeConfig:
          extras?.keyframeConfig ||
          (kind === 'keyframe' || kind === 'frame'
            ? {
                timestampSec: 0,
                framePosition: 'start',
                motionState: 'Smooth interpolated ease-in-out transition'
              }
            : undefined),
        audioMeta: extras?.audioMeta,
        imageUrl: extras?.imageUrl,
        audioUrl: extras?.audioUrl,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };

      onUpdateProject({
        ...cur,
        cards: [...cur.cards, card],
        updatedAt: Date.now()
      });
      return card;
    },
    [onUpdateProject]
  );

  const handleDockUpload = async (files: FileList | null, forcedKind?: 'audio') => {
    if (!files || files.length === 0) return;
    const addedAssets: VideoProjectAsset[] = [];
    for (const f of Array.from(files)) {
      try {
        const asset = await uploadVideoStudioFile(
          f,
          forcedKind === 'audio' ? 'audio_track' : undefined,
          projectRef.current.id
        );
        addedAssets.push(asset);
        if (asset.kind === 'image') {
          addUtilityCard('image', { title: asset.name, imageUrl: asset.previewUrl });
        } else if (asset.kind === 'audio') {
          addUtilityCard('audio', {
            title: asset.name,
            audioUrl: asset.previewUrl || asset.mediaUrl,
            audioMeta: {
              assetId: asset.id,
              name: asset.name,
              sizeBytes: asset.sizeBytes,
              selectedForExport: true
            }
          });
        } else {
          addUtilityCard('script', {
            title: asset.name,
            noteText: asset.extractedText || `${asset.name} (${asset.kind})`
          });
        }
      } catch {}
    }
    if (addedAssets.length > 0) {
      const cur = projectRef.current;
      onUpdateProject({
        ...cur,
        assets: [...cur.assets, ...addedAssets],
        updatedAt: Date.now()
      });
    }
  };

  // Safe workspace action executor (returns label if applied or pending action if confirmation required)
  const executeWorkspaceAction = useCallback(
    (action: VideoWorkspaceAction): { appliedLabel?: string; pendingConfirmation?: VideoWorkspaceAction } => {
      const cur = projectRef.current;
      const p = action.params || {};

      if (action.type === 'delete_card') {
        const targetId = p.cardId || selectedCardIds[0] || cur.cards[cur.cards.length - 1]?.id;
        if (!targetId) return {};
        return {
          pendingConfirmation: {
            ...action,
            requiresConfirmation: true,
            params: { ...p, cardId: targetId },
            confirmationLabel: action.confirmationLabel || 'Confirm removing this card from the canvas?'
          }
        };
      }

      switch (action.type) {
        case 'set_aspect_ratio': {
          const ar = p.aspectRatio as VideoAspectRatio;
          if (['16:9', '9:16', '1:1', '4:3', '3:4'].includes(ar)) {
            onUpdateProject({ ...cur, aspectRatio: ar, updatedAt: Date.now() });
            return { appliedLabel: `Aspect -> ${ar}` };
          }
          break;
        }
        case 'set_quality': {
          const res = (p.resolution || p.quality) as VideoResolution;
          if (['120p', '360p', '420p', '480p', '720p', '1080p', '4k', '6k', '8k'].includes(res)) {
            onUpdateProject({ ...cur, resolution: res, updatedAt: Date.now() });
            return { appliedLabel: `Quality -> ${res}` };
          }
          break;
        }
        case 'set_duration': {
          const sec = Number(p.durationSec || p.duration || 60);
          if (Number.isFinite(sec) && sec > 0) {
            onUpdateProject({ ...cur, durationSec: sec, updatedAt: Date.now() });
            return { appliedLabel: `Duration -> ${sec}s` };
          }
          break;
        }
        case 'select_model': {
          const matched = models.find(
            (m) =>
              m.id === p.modelId ||
              m.name.toLowerCase().includes(String(p.modelId || p.modelName || '').toLowerCase())
          );
          if (matched) {
            onUpdateProject({
              ...cur,
              modelId: matched.id,
              providerId: matched.providerId,
              updatedAt: Date.now()
            });
            return { appliedLabel: `Model -> ${matched.name}` };
          }
          break;
        }
        case 'zoom_canvas': {
          const nextZoom = Math.max(40, Math.min(200, Number(p.zoom || 100)));
          setZoom(nextZoom);
          return { appliedLabel: `Zoom -> ${nextZoom}%` };
        }
        case 'pan_canvas': {
          setPan({ x: Number(p.panX || 0), y: Number(p.panY || 0) });
          return { appliedLabel: 'Canvas panned' };
        }
        case 'resize_panel': {
          const nextW = Math.max(300, Math.min(window.innerWidth - 40, Number(p.width || sidebarSize.width)));
          const nextH = p.height ? Math.max(340, Math.min(window.innerHeight - 36, Number(p.height))) : sidebarSize.height;
          setSidebarSize({ width: nextW, height: nextH });
          return { appliedLabel: `Panel resized (${nextW}px)` };
        }
        case 'move_panel': {
          if (typeof p.x === 'number' && typeof p.y === 'number') {
            setSidebarPos({ x: Math.max(12, p.x), y: Math.max(48, p.y) });
            return { appliedLabel: 'Panel repositioned' };
          }
          break;
        }
        case 'move_card': {
          const targetId = p.cardId || selectedCardIds[0] || cur.cards[cur.cards.length - 1]?.id;
          if (targetId && typeof p.x === 'number' && typeof p.y === 'number') {
            onUpdateProject({
              ...cur,
              cards: cur.cards.map((c) => (c.id === targetId ? { ...c, x: p.x, y: p.y } : c)),
              updatedAt: Date.now()
            });
            return { appliedLabel: 'Moved card' };
          }
          break;
        }
        case 'resize_card': {
          const targetId = p.cardId || selectedCardIds[0] || cur.cards[cur.cards.length - 1]?.id;
          if (targetId && (p.width || p.height)) {
            onUpdateProject({
              ...cur,
              cards: cur.cards.map((c) =>
                c.id === targetId
                  ? {
                      ...c,
                      width: p.width ? Math.max(220, Number(p.width)) : c.width,
                      height: p.height ? Math.max(150, Number(p.height)) : c.height
                    }
                  : c
              ),
              updatedAt: Date.now()
            });
            return { appliedLabel: 'Resized card' };
          }
          break;
        }
        case 'create_scene': {
          const scenePrompt = String(p.prompt || cur.prompt || 'Cinematic animated scene');
          void launchVideoGeneration(scenePrompt);
          return { appliedLabel: 'Created Scene Card' };
        }
        case 'add_keyframe': {
          addUtilityCard('keyframe', {
            title: p.title || 'Keyframe Interpolator',
            keyframeConfig: {
              timestampSec: Number(p.timestampSec || 0),
              framePosition: p.framePosition || 'start',
              motionState: p.motionState || 'Smooth keyframe interpolation'
            }
          });
          return { appliedLabel: 'Added Keyframe Card' };
        }
        case 'add_motion': {
          addUtilityCard('motion', {
            title: p.title || 'Motion Control',
            motionConfig: {
              cameraMovement: p.cameraMovement || 'Smooth Orbital Dolly',
              subjectMovement: p.subjectMovement || 'Fluid realistic motion',
              direction: p.direction || 'Left to Right',
              speed: p.speed || 'medium',
              description: p.description || 'Cinematic gimbal track with steady parallax.'
            }
          });
          return { appliedLabel: 'Added Motion Control Card' };
        }
        case 'add_script': {
          addUtilityCard('script', {
            title: p.title || 'Scene Script',
            noteText: p.noteText || p.text || p.script || 'SCENE 1\nCamera slowly pushes in...'
          });
          return { appliedLabel: 'Added Script Card' };
        }
        case 'add_production_note': {
          addUtilityCard('note', {
            title: p.title || 'Production Note',
            noteText: p.noteText || p.text || 'Keep lighting consistent across scene cuts.'
          });
          return { appliedLabel: 'Added Production Note' };
        }
        case 'regenerate_clip': {
          const target = cur.cards.find((c) => c.id === (p.cardId || selectedCardIds[0])) ||
            [...cur.cards].reverse().find((c) => c.kind === 'video');
          if (target) {
            void launchVideoGeneration(target.prompt || cur.prompt, undefined, target.mode);
            return { appliedLabel: `Regenerating "${target.title}"` };
          }
          break;
        }
        case 'open_fullscreen': {
          const target = cur.cards.find((c) => c.id === (p.cardId || selectedCardIds[0])) ||
            [...cur.cards].reverse().find((c) => c.kind === 'video');
          if (target) {
            setPreviewCard(target);
            return { appliedLabel: 'Opened Preview Modal' };
          }
          break;
        }
      }
      return {};
    },
    [addUtilityCard, launchVideoGeneration, models, onUpdateProject, selectedCardIds, sidebarSize.height, sidebarSize.width]
  );

  // Chrome Tab Handlers
  const updateActiveTabMessages = useCallback(
    (tabId: string, updater: (prev: VideoAssistantMessage[]) => VideoAssistantMessage[], newTitle?: { title: string; isAutoTitled?: boolean }) => {
      const cur = projectRef.current;
      const baseTabs =
        Array.isArray(cur.chatTabs) && cur.chatTabs.length > 0
          ? cur.chatTabs
          : [
              {
                ...createDefaultChatTab(1),
                id: tabId,
                messages: cur.assistantMessages || []
              }
            ];

      const nextTabs = baseTabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              ...(newTitle ? { title: newTitle.title, isAutoTitled: newTitle.isAutoTitled } : {}),
              messages: updater(t.messages || []),
              updatedAt: Date.now()
            }
          : t
      );
      const activeMsgs = nextTabs.find((t) => t.id === tabId)?.messages || [];
      onUpdateProject({
        ...cur,
        chatTabs: nextTabs,
        activeChatTabId: tabId,
        assistantMessages: activeMsgs,
        updatedAt: Date.now()
      });
    },
    [onUpdateProject]
  );

  const handleCreateChatTab = () => {
    const cur = projectRef.current;
    const nextTab = createDefaultChatTab(chatTabs.length + 1);
    onUpdateProject({
      ...cur,
      chatTabs: [...chatTabs, nextTab],
      activeChatTabId: nextTab.id,
      assistantMessages: [],
      updatedAt: Date.now()
    });
  };

  const handleSelectChatTab = (tabId: string) => {
    const cur = projectRef.current;
    const target = chatTabs.find((t) => t.id === tabId);
    onUpdateProject({
      ...cur,
      chatTabs,
      activeChatTabId: tabId,
      assistantMessages: target?.messages || [],
      updatedAt: Date.now()
    });
  };

  const handleCloseChatTab = (tabId: string) => {
    const cur = projectRef.current;
    if (chatTabs.length <= 1) {
      const fresh = createDefaultChatTab(1);
      onUpdateProject({
        ...cur,
        chatTabs: [fresh],
        activeChatTabId: fresh.id,
        assistantMessages: [],
        updatedAt: Date.now()
      });
      return;
    }
    const remaining = chatTabs.filter((t) => t.id !== tabId);
    const nextActive = tabId === activeChatTabId ? remaining[remaining.length - 1] : remaining.find((t) => t.id === activeChatTabId) || remaining[0];
    onUpdateProject({
      ...cur,
      chatTabs: remaining,
      activeChatTabId: nextActive.id,
      assistantMessages: nextActive.messages || [],
      updatedAt: Date.now()
    });
  };

  const handleRenameChatTab = (tabId: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    const cur = projectRef.current;
    onUpdateProject({
      ...cur,
      chatTabs: chatTabs.map((t) =>
        t.id === tabId ? { ...t, title: clean.slice(0, 48), isAutoTitled: true, updatedAt: Date.now() } : t
      ),
      updatedAt: Date.now()
    });
  };

  const handleAskAssistant = async (userText: string) => {
    const cur = projectRef.current;
    const targetTab = chatTabs.find((t) => t.id === activeChatTabId) || chatTabs[0];
    const targetTabId = targetTab.id;
    const isFirstTurn = !targetTab.isAutoTitled && (targetTab.messages || []).length === 0;

    const userMsg: VideoAssistantMessage = {
      id: `vmsg-${Date.now()}`,
      role: 'user',
      content: userText,
      timestamp: Date.now()
    };

    const nextHistory = [...(targetTab.messages || []), userMsg];
    updateActiveTabMessages(targetTabId, () => nextHistory);
    setIsAskingAssistant(true);

    // Fire AI chat tab auto-title asynchronously if first message
    if (isFirstTurn) {
      fetch('/api/gemini/title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: userText, language: 'English' })
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const generatedTitle = String(data?.title || '').trim();
          if (generatedTitle) {
            updateActiveTabMessages(targetTabId, (msgs) => msgs, {
              title: generatedTitle.slice(0, 44),
              isAutoTitled: true
            });
          }
        })
        .catch(() => {});
    }

    try {
      const res = await askVideoAssistant({
        message: userText,
        projectPrompt: cur.prompt,
        modelId: cur.modelId,
        aspectRatio: cur.aspectRatio,
        targetDurationSec: cur.durationSec,
        resolution: cur.resolution,
        maxClipDurationSec: selectedModel.maxDurationSec,
        assets: cur.assets,
        activeSkillIds: cur.activeSkillIds || [],
        tabTitle: targetTab.title,
        canvasCardsSummary: cur.cards.map((c) => ({
          id: c.id,
          kind: c.kind,
          title: c.title,
          status: c.status,
          x: Math.round(c.x),
          y: Math.round(c.y)
        })),
        conversationHistory: nextHistory.map((m) => ({ role: m.role, content: m.content }))
      });

      const appliedLabels: string[] = [];
      let pendingConfirmation: VideoWorkspaceAction | undefined;
      for (const act of res.workspaceActions || []) {
        const outcome = executeWorkspaceAction(act);
        if (outcome.appliedLabel) appliedLabels.push(outcome.appliedLabel);
        if (outcome.pendingConfirmation && !pendingConfirmation) {
          pendingConfirmation = outcome.pendingConfirmation;
        }
      }

      const assistantMsg: VideoAssistantMessage = {
        id: `vmsg-${Date.now() + 1}`,
        role: 'assistant',
        content: res.reply,
        scenePlan: res.scenePlan,
        workspaceActions: res.workspaceActions,
        appliedActionSummary: appliedLabels.length > 0 ? appliedLabels : undefined,
        pendingConfirmationAction: pendingConfirmation,
        activeSkillsUsed: cur.activeSkillIds,
        timestamp: Date.now()
      };

      const latest = projectRef.current;
      if (res.improvedPrompt && res.improvedPrompt !== latest.prompt) {
        onUpdateProject({ ...latest, prompt: res.improvedPrompt, updatedAt: Date.now() });
      }
      updateActiveTabMessages(targetTabId, (msgs) => [...msgs, assistantMsg]);
    } catch (err: any) {
      updateActiveTabMessages(targetTabId, (msgs) => [
        ...msgs,
        {
          id: `vmsg-${Date.now() + 1}`,
          role: 'assistant',
          content: `Notice: ${err?.message || 'Could not reach the Video Director AI.'}`,
          timestamp: Date.now()
        }
      ]);
    } finally {
      setIsAskingAssistant(false);
    }
  };

  const handleConfirmWorkspaceAction = (messageId: string, action: VideoWorkspaceAction) => {
    const cur = projectRef.current;
    if (action.type === 'delete_card' && action.params?.cardId) {
      const targetId = action.params.cardId;
      onUpdateProject({
        ...cur,
        cards: cur.cards.filter((c) => c.id !== targetId),
        updatedAt: Date.now()
      });
    }
    updateActiveTabMessages(activeChatTabId, (msgs) =>
      msgs.map((m) =>
        m.id === messageId
          ? {
              ...m,
              pendingConfirmationAction: undefined,
              appliedActionSummary: [...(m.appliedActionSummary || []), 'Confirmed Card Deletion']
            }
          : m
      )
    );
  };

  const handleDismissWorkspaceAction = (messageId: string) => {
    updateActiveTabMessages(activeChatTabId, (msgs) =>
      msgs.map((m) => (m.id === messageId ? { ...m, pendingConfirmationAction: undefined } : m))
    );
  };

  // Drag handler for Movable Floating Panels
  const startFloatingPanelDrag = (
    panel: 'sidebar' | 'dock',
    e: React.MouseEvent<HTMLDivElement>
  ) => {
    if (isMobile) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea, select, a')) return;

    const container = containerRef.current;
    const panelEl = e.currentTarget.closest('[data-floating-panel]') as HTMLElement | null;
    if (!container || !panelEl) return;

    const cRect = container.getBoundingClientRect();
    const pRect = panelEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = pRect.left - cRect.left;
    const origY = pRect.top - cRect.top;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const clampedX = Math.max(12, Math.min(cRect.width - pRect.width - 12, origX + dx));
      const clampedY = Math.max(54, Math.min(cRect.height - pRect.height - 12, origY + dy));
      const next = { x: clampedX, y: clampedY };
      if (panel === 'sidebar') {
        sidebarPosRef.current = next;
        setSidebarPos(next);
      } else {
        dockPosRef.current = next;
        setDockPos(next);
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      const nextLayout = {
        ...projectRef.current.workspaceLayout,
        sidebarPos: sidebarPosRef.current
          ? { ...sidebarPosRef.current, width: sidebarSize.width, height: sidebarSize.height }
          : projectRef.current.workspaceLayout?.sidebarPos,
        dockPos: dockPosRef.current || projectRef.current.workspaceLayout?.dockPos
      };
      saveWorkspaceLayout(nextLayout);
      onUpdateProject({
        ...projectRef.current,
        workspaceLayout: nextLayout,
        updatedAt: Date.now()
      });
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Drag individual Grid Cards (scale-aware)
  const startCardDrag = (cardId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const scale = zoomRef.current / 100;
    const curCard = projectRef.current.cards.find((c) => c.id === cardId);
    if (!curCard) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = curCard.x;
    const origY = curCard.y;

    const onMove = (ev: MouseEvent) => {
      const nx = origX + (ev.clientX - startX) / scale;
      const ny = origY + (ev.clientY - startY) / scale;
      onUpdateProject({
        ...projectRef.current,
        cards: projectRef.current.cards.map((c) => (c.id === cardId ? { ...c, x: nx, y: ny } : c))
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Edge Resize individual Grid Cards (scale-aware)
  const startCardResize = (
    cardId: string,
    edge: 'right' | 'bottom' | 'corner',
    e: React.MouseEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const scale = zoomRef.current / 100;
    const curCard = projectRef.current.cards.find((c) => c.id === cardId);
    if (!curCard) return;
    const defaults = getDefaultCardSize(curCard.kind, curCard.aspectRatio);
    const startW = curCard.width || defaults.width;
    const startH = curCard.height || defaults.height;
    const startX = e.clientX;
    const startY = e.clientY;

    const onMove = (ev: MouseEvent) => {
      const dx = (ev.clientX - startX) / scale;
      const dy = (ev.clientY - startY) / scale;
      const nextW = edge === 'bottom' ? startW : Math.max(220, Math.min(920, Math.round(startW + dx)));
      const nextH = edge === 'right' ? startH : Math.max(150, Math.min(820, Math.round(startH + dy)));
      onUpdateProject({
        ...projectRef.current,
        cards: projectRef.current.cards.map((c) =>
          c.id === cardId ? { ...c, width: nextW, height: nextH } : c
        )
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const fitCanvasToCards = () => {
    const cards = projectRef.current.cards;
    const el = containerRef.current;
    if (!el || cards.length === 0) {
      setZoom(100);
      setPan({ x: 0, y: 0 });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of cards) {
      const dims = getDefaultCardSize(c.kind, c.aspectRatio);
      const cw = c.width || dims.width;
      const ch = c.height || dims.height;
      minX = Math.min(minX, c.x);
      minY = Math.min(minY, c.y);
      maxX = Math.max(maxX, c.x + cw);
      maxY = Math.max(maxY, c.y + ch);
    }
    const contentW = Math.max(200, maxX - minX + 120);
    const contentH = Math.max(200, maxY - minY + 140);
    const viewW = Math.max(320, el.clientWidth - (sidebarMinimized ? 40 : sidebarSize.width + 60));
    const viewH = Math.max(320, el.clientHeight - 100);
    const fitScale = Math.max(0.4, Math.min(1.2, Math.min(viewW / contentW, viewH / contentH)));
    const nextZoom = Math.round(fitScale * 100);
    setZoom(nextZoom);
    setPan({
      x: Math.round(48 - minX * fitScale),
      y: Math.round(64 - minY * fitScale)
    });
  };

  const resetLayout = () => {
    setSidebarPos(null);
    setSidebarSize({ width: 365, height: undefined });
    setDockPos(null);
    setZoom(100);
    setPan({ x: 0, y: 0 });
    saveWorkspaceLayout({});
    onUpdateProject({
      ...projectRef.current,
      canvasViewport: { panX: 0, panY: 0, zoom: 100 },
      workspaceLayout: {},
      updatedAt: Date.now()
    });
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const handleCardFieldUpdate = (cardId: string, patch: Partial<VideoGridCard>) => {
    onUpdateProject({
      ...projectRef.current,
      cards: projectRef.current.cards.map((c) =>
        c.id === cardId ? { ...c, ...patch, updatedAt: Date.now() } : c
      ),
      updatedAt: Date.now()
    });
  };

  const handleUseAssetOnCanvas = (asset: VideoProjectAsset) => {
    if (asset.kind === 'image') {
      addUtilityCard('image', { title: asset.name, imageUrl: asset.previewUrl });
    } else if (asset.kind === 'audio') {
      addUtilityCard('audio', {
        title: asset.name,
        audioUrl: asset.previewUrl || asset.mediaUrl,
        audioMeta: { assetId: asset.id, name: asset.name, sizeBytes: asset.sizeBytes, selectedForExport: true }
      });
    } else {
      addUtilityCard('script', {
        title: asset.name,
        noteText: asset.extractedText || asset.name
      });
    }
  };

  const imageAssets = useMemo(() => project.assets.filter((a) => a.kind === 'image'), [project.assets]);
  const audioAssets = useMemo(() => project.assets.filter((a) => a.kind === 'audio'), [project.assets]);
  const activeJobsList = Object.values(jobsById);

  return (
    <div
      ref={containerRef}
      style={{ fontFamily: 'var(--font-main)' }}
      className={`flex-1 relative h-screen w-full overflow-hidden select-none ${
        isDark ? 'bg-[#111214] text-white' : 'bg-[#f1f5fb] text-slate-900'
      }`}
    >
      <input
        ref={dockUploadRef}
        type="file"
        multiple
        accept=".png,.jpg,.jpeg,.webp,.gif,.svg,.mp4,.webm,.mov,.mp3,.wav,.pdf,.txt,.html,.htm"
        className="hidden"
        onChange={(e) => {
          void handleDockUpload(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={dockAudioUploadRef}
        type="file"
        multiple
        accept=".mp3,.wav,.ogg,.m4a,.aac"
        className="hidden"
        onChange={(e) => {
          void handleDockUpload(e.target.files, 'audio');
          e.target.value = '';
        }}
      />

      {/* Concise Inline Video Studio Error Notice */}
      {workspaceNotice && (
        <div
          role="alert"
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-[150] max-w-xl w-[calc(100%-2rem)] px-4 py-2.5 rounded-2xl border shadow-xl flex items-start gap-2.5 text-xs ${
            isDark
              ? 'bg-[#1a1216]/95 border-rose-500/35 text-rose-200 backdrop-blur-md'
              : 'bg-rose-50/95 border-rose-200 text-rose-900 backdrop-blur-md'
          }`}
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">
            <span>{workspaceNotice}</span>
            <span className="block text-[11px] opacity-80 mt-0.5">
              Open Settings → Studio Status for full per-model diagnostics.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setWorkspaceNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer shrink-0 p-0.5"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Dotted Architectural Pan / Direct Wheel-Zoom Canvas */}
      <div
        onMouseDown={(e) => {
          if (e.target !== e.currentTarget) return;
          setSelectedCardIds([]);
          isPanningRef.current = true;
          panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
        }}
        onMouseMove={(e) => {
          if (!isPanningRef.current) return;
          setPan({
            x: panStartRef.current.panX + (e.clientX - panStartRef.current.x),
            y: panStartRef.current.panY + (e.clientY - panStartRef.current.y)
          });
        }}
        onMouseUp={() => {
          isPanningRef.current = false;
        }}
        onWheel={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest('.custom-scrollbar, textarea, [data-floating-panel]')) {
            return;
          }
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const cursorX = e.clientX - rect.left;
          const cursorY = e.clientY - rect.top;

          const oldZoom = zoomRef.current;
          const step = e.deltaY < 0 ? 8 : -8;
          const nextZoom = Math.max(40, Math.min(200, oldZoom + step));
          if (nextZoom === oldZoom) return;

          const oldScale = oldZoom / 100;
          const newScale = nextZoom / 100;
          const curPan = panRef.current;
          const worldX = (cursorX - curPan.x) / oldScale;
          const worldY = (cursorY - curPan.y) / oldScale;

          setZoom(nextZoom);
          setPan({
            x: cursorX - worldX * newScale,
            y: cursorY - worldY * newScale
          });
        }}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        style={{
          backgroundImage: isDark
            ? 'radial-gradient(rgba(255,255,255,0.14) 1px, transparent 1px)'
            : 'radial-gradient(rgba(15,23,42,0.16) 1px, transparent 1px)',
          backgroundSize: `${Math.max(12, 24 * (zoom / 100))}px ${Math.max(12, 24 * (zoom / 100))}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`
        }}
      >
        {/* Transformed Canvas Stage */}
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom / 100})`,
            transformOrigin: '0 0'
          }}
          className="absolute inset-0 pointer-events-none"
        >
          {project.cards.map((card) => {
            const defaults = getDefaultCardSize(card.kind, card.aspectRatio);
            const cardW = card.width || defaults.width;
            const cardH = card.height || defaults.height;
            const activeJob = card.jobId ? jobsById[card.jobId] : undefined;
            const completedCount = (card.clips || []).filter((c) => c.status === 'Completed').length;
            const totalClips = (card.clips || []).length;
            const isSelected = selectedCardIds.includes(card.id);

            return (
              <div
                key={card.id}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  if (e.shiftKey) {
                    setSelectedCardIds((prev) =>
                      prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id]
                    );
                  } else {
                    setSelectedCardIds([card.id]);
                  }
                }}
                style={{
                  left: card.x,
                  top: card.y,
                  width: cardW,
                  minHeight: cardH,
                  zIndex: isSelected ? card.zIndex + 20 : card.zIndex
                }}
                className={`group pointer-events-auto absolute rounded-2xl border transition-all flex flex-col ${
                  isSelected
                    ? 'border-blue-500/80 ring-1 ring-blue-500/45 shadow-[0_0_28px_rgba(59,130,246,0.28)]'
                    : card.status === 'Generating' || card.status === 'Processing'
                      ? 'border-blue-500/50 shadow-[0_0_26px_rgba(59,130,246,0.22)]'
                      : isDark
                        ? 'border-blue-500/20 hover:border-blue-400/40 shadow-xl'
                        : 'border-blue-500/20 hover:border-blue-400/50 shadow-lg'
                } ${
                  isGlass
                    ? isDark
                      ? 'bg-[#171920]/90 backdrop-blur-xl text-white'
                      : 'bg-white/90 backdrop-blur-xl text-slate-900'
                    : isDark
                      ? 'bg-[#171920] text-white'
                      : 'bg-white text-slate-900'
                }`}
              >
                {/* Card Resize Handles (Right, Bottom, Bottom-Right Corner) */}
                <div
                  onMouseDown={(e) => startCardResize(card.id, 'right', e)}
                  className="absolute right-0 top-8 bottom-4 w-1.5 cursor-ew-resize z-20"
                  title="Resize card width"
                />
                <div
                  onMouseDown={(e) => startCardResize(card.id, 'bottom', e)}
                  className="absolute left-4 right-4 bottom-0 h-1.5 cursor-ns-resize z-20"
                  title="Resize card height"
                />
                <div
                  onMouseDown={(e) => startCardResize(card.id, 'corner', e)}
                  className="absolute right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-30"
                  title="Resize card"
                />

                {/* Card Header (Drag Grip hidden until hover; 3-dot Menu) */}
                <div
                  onMouseDown={(e) => startCardDrag(card.id, e)}
                  className={`px-3 py-2 flex items-center justify-between gap-2 border-b rounded-t-2xl cursor-grab active:cursor-grabbing ${
                    isDark ? 'border-white/[0.08] bg-white/[0.02]' : 'border-slate-100 bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GripVertical className="w-3.5 h-3.5 opacity-0 group-hover:opacity-65 transition-opacity shrink-0" />
                    <span className="text-[11px] font-bold truncate">{card.title}</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 relative" data-card-menu>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                        card.status === 'Completed'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : card.status === 'Failed'
                            ? 'bg-rose-500/15 text-rose-400'
                            : card.status === 'Cancelled'
                              ? 'bg-slate-500/15 text-slate-400'
                              : 'bg-blue-500/15 text-blue-400'
                      }`}
                    >
                      {card.status}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenCardMenuId((prev) => (prev === card.id ? null : card.id));
                      }}
                      className="p-1 rounded-lg opacity-65 hover:opacity-100 hover:bg-white/[0.10] cursor-pointer"
                      title="Card actions"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>

                    {openCardMenuId === card.id && (
                      <div
                        className={`absolute right-0 top-7 w-44 p-1.5 rounded-2xl border shadow-2xl z-40 ${
                          isDark ? 'bg-[#171a24] border-white/[0.14] text-white' : 'bg-white border-slate-200 text-slate-900'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpenCardMenuId(null);
                            setPreviewCard(card);
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] font-medium cursor-pointer ${
                            isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                          }`}
                        >
                          <Maximize2 className="w-3.5 h-3.5 text-blue-400" />
                          <span>Full Screen / Editor</span>
                        </button>
                        {card.kind === 'video' && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenCardMenuId(null);
                              void launchVideoGeneration(card.prompt || project.prompt, undefined, card.mode);
                            }}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] font-medium cursor-pointer ${
                              isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                            }`}
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Regenerate / Reframe</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setOpenCardMenuId(null);
                            addUtilityCard(card.kind, {
                              ...card,
                              title: `${card.title} Copy`,
                              x: card.x + 32,
                              y: card.y + 32
                            });
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] font-medium cursor-pointer ${
                            isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                          }`}
                        >
                          <Copy className="w-3.5 h-3.5 text-indigo-400" />
                          <span>Duplicate Card</span>
                        </button>
                        <div className="my-1 border-t border-white/[0.08]" />
                        <button
                          type="button"
                          onClick={() => {
                            setOpenCardMenuId(null);
                            onUpdateProject({
                              ...projectRef.current,
                              cards: projectRef.current.cards.filter((c) => c.id !== card.id),
                              updatedAt: Date.now()
                            });
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] font-medium text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Card</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Body */}
                <div className="flex-1 flex flex-col justify-between p-2.5 gap-2">
                  {card.kind === 'video' ? (
                    <>
                      {card.usingTemporaryGoogleRouting && (
                        <div className="px-2 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center gap-1.5 text-[10px] text-blue-300">
                          <ArrowRightLeft className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            Preset: {card.selectedModelId || card.modelId} • Temp Engine:{' '}
                            {card.executionModelId || 'Gemini Omni'}
                          </span>
                        </div>
                      )}

                      {card.finalVideoUrl || card.videoUrl ? (
                        <div
                          onClick={() => setPreviewCard(card)}
                          style={{ aspectRatio: getAspectCss(card.aspectRatio) }}
                          className="relative w-full rounded-xl overflow-hidden bg-black cursor-pointer flex items-center justify-center"
                        >
                          <video
                            src={card.finalVideoUrl || card.videoUrl}
                            controls
                            playsInline
                            className="w-full h-full object-contain"
                          />
                        </div>
                      ) : card.status === 'Failed' || card.status === 'Cancelled' ? (
                        <div className="flex-1 rounded-xl bg-rose-500/[0.08] border border-rose-500/20 p-3 flex flex-col justify-center items-center text-center gap-1.5 overflow-hidden">
                          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                          <p className="text-[11px] text-rose-300 leading-relaxed max-h-24 overflow-y-auto px-1">
                            {(card.error || 'Video generation did not complete.').replace(/\bSteps:\s*\d+\.?\s*/gi, '').trim()}
                          </p>
                          {(card.errorCode === 'QUOTA_ZERO_LIMIT' ||
                            card.errorCode === 'FREE_ONLY_PAID_MODEL_BLOCKED' ||
                            card.errorCode === 'FREE_ONLY_VIDEO_UNAVAILABLE') && (
                            <p className="text-[10px] text-amber-300/90 leading-snug px-2">
                              Free-Only mode is active. View verified model availability in Settings → Studio Status.
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col justify-center gap-2">
                          <MultiStageProgress
                            mode="video"
                            theme={theme}
                            uiStyle={uiStyle}
                            stages={[
                              {
                                id: 'prep',
                                label: 'Validating assets, motion & aspect frame',
                                status: card.status === 'Preparing' ? 'active' : 'completed'
                              },
                              {
                                id: 'synth',
                                label:
                                  totalClips > 1
                                    ? `Synthesizing clips (${completedCount}/${totalClips})`
                                    : card.statusNote || activeJob?.statusNote || 'Synthesizing video sequence',
                                status:
                                  card.status === 'Generating' || card.status === 'Queued'
                                    ? 'active'
                                    : card.status === 'Processing'
                                      ? 'completed'
                                      : 'pending'
                              },
                              {
                                id: 'scale',
                                label: `Composition & ${card.targetResolution || card.resolution} render`,
                                status: card.status === 'Processing' ? 'active' : 'pending'
                              }
                            ]}
                          />
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 text-[10px] opacity-75">
                        <span className="truncate font-medium">
                          {card.selectedModelId || card.modelId} • {card.aspectRatio} •{' '}
                          {card.targetResolution || card.resolution} • {card.durationSec}s
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {card.jobId &&
                            ['Preparing', 'Queued', 'Generating', 'Processing'].includes(card.status) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const cancelled = await cancelVideoJobRequest(card.jobId!);
                                  setJobsById((prev) => ({ ...prev, [cancelled.id]: cancelled }));
                                }}
                                className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                          {card.status === 'Failed' && (
                            <button
                              type="button"
                              onClick={() => void launchVideoGeneration(card.prompt, undefined, card.mode)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 font-semibold cursor-pointer"
                            >
                              <RefreshCw className="w-2.5 h-2.5" /> Retry
                            </button>
                          )}
                          {(card.finalVideoUrl || card.videoUrl) && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPreviewCard(card)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" /> Inspect
                              </button>
                              <a
                                href={card.finalVideoUrl || card.videoUrl}
                                download={`bbox-${card.id}.mp4`}
                                className="p-1 rounded bg-white/[0.10] hover:bg-white/[0.20]"
                                title="Download MP4"
                              >
                                <Download className="w-3 h-3" />
                              </a>
                            </>
                          )}
                        </div>
                      </div>
                    </>
                  ) : card.kind === 'image' && card.imageUrl ? (
                    <div
                      style={{ aspectRatio: getAspectCss(card.aspectRatio) }}
                      className="w-full rounded-xl overflow-hidden bg-black/30 flex items-center justify-center"
                    >
                      <img src={card.imageUrl} alt={card.title} className="w-full h-full object-contain" />
                    </div>
                  ) : card.kind === 'audio' && card.audioUrl ? (
                    <div className="p-2 flex flex-col justify-between gap-2.5 flex-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                        <AudioLines className="w-4 h-4 shrink-0" />
                        <span className="truncate">{card.audioMeta?.name || card.title}</span>
                      </div>
                      <audio controls src={card.audioUrl} className="w-full h-8" />
                      <label className="flex items-center gap-2 text-[11px] opacity-85 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={card.audioMeta?.selectedForExport !== false}
                          onChange={(e) =>
                            handleCardFieldUpdate(card.id, {
                              audioMeta: { ...card.audioMeta, selectedForExport: e.target.checked }
                            })
                          }
                          className="rounded accent-blue-600"
                        />
                        <span>Include in Final Clip Assembly</span>
                      </label>
                    </div>
                  ) : card.kind === 'keyframe' || card.kind === 'frame' ? (
                    <div className="space-y-2 text-xs flex-1 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <label className="text-[10px] opacity-60 block mb-1">Position</label>
                            <VideoCustomDropdown<'start' | 'middle' | 'end'>
                              value={card.keyframeConfig?.framePosition || 'start'}
                              onChange={(val) =>
                                handleCardFieldUpdate(card.id, {
                                  keyframeConfig: {
                                    timestampSec: card.keyframeConfig?.timestampSec || 0,
                                    ...card.keyframeConfig,
                                    framePosition: val
                                  }
                                })
                              }
                              fullWidth
                              size="xs"
                              theme={theme}
                              uiStyle={uiStyle}
                              options={[
                                { value: 'start', label: 'Start Frame' },
                                { value: 'middle', label: 'Mid Transition' },
                                { value: 'end', label: 'End Frame' }
                              ]}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] opacity-60 block mb-1">Timestamp (s)</label>
                            <input
                              type="number"
                              min={0}
                              value={card.keyframeConfig?.timestampSec || 0}
                              onChange={(e) =>
                                handleCardFieldUpdate(card.id, {
                                  keyframeConfig: {
                                    framePosition: card.keyframeConfig?.framePosition || 'start',
                                    ...card.keyframeConfig,
                                    timestampSec: Math.max(0, Number(e.target.value || 0))
                                  }
                                })
                              }
                              className={`w-full px-2 py-1 rounded-xl border text-[11px] outline-none ${
                                isDark ? 'bg-black/35 border-white/[0.10]' : 'bg-slate-50 border-slate-200'
                              }`}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <label className="text-[10px] opacity-60 block mb-1">Start Image</label>
                            <VideoCustomDropdown<string>
                              value={card.keyframeConfig?.startAssetId || ''}
                              onChange={(val) =>
                                handleCardFieldUpdate(card.id, {
                                  keyframeConfig: {
                                    timestampSec: 0,
                                    framePosition: 'start',
                                    ...card.keyframeConfig,
                                    startAssetId: val || undefined
                                  }
                                })
                              }
                              fullWidth
                              size="xs"
                              theme={theme}
                              uiStyle={uiStyle}
                              options={[
                                { value: '', label: 'Auto / None' },
                                ...imageAssets.map((a) => ({ value: a.id, label: a.name }))
                              ]}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] opacity-60 block mb-1">End Image</label>
                            <VideoCustomDropdown<string>
                              value={card.keyframeConfig?.endAssetId || ''}
                              onChange={(val) =>
                                handleCardFieldUpdate(card.id, {
                                  keyframeConfig: {
                                    timestampSec: 0,
                                    framePosition: 'start',
                                    ...card.keyframeConfig,
                                    endAssetId: val || undefined
                                  }
                                })
                              }
                              fullWidth
                              size="xs"
                              theme={theme}
                              uiStyle={uiStyle}
                              options={[
                                { value: '', label: 'Auto / None' },
                                ...imageAssets.map((a) => ({ value: a.id, label: a.name }))
                              ]}
                            />
                          </div>
                        </div>

                        <input
                          type="text"
                          value={card.keyframeConfig?.motionState || ''}
                          onChange={(e) =>
                            handleCardFieldUpdate(card.id, {
                              keyframeConfig: {
                                timestampSec: card.keyframeConfig?.timestampSec || 0,
                                framePosition: card.keyframeConfig?.framePosition || 'start',
                                ...card.keyframeConfig,
                                motionState: e.target.value
                              }
                            })
                          }
                          placeholder="Interpolation motion curve / transition note..."
                          className={`w-full px-2.5 py-1.5 rounded-xl border text-[11px] outline-none ${
                            isDark ? 'bg-black/35 border-white/[0.10]' : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          void launchVideoGeneration(
                            project.prompt || `Keyframe interpolation: ${card.keyframeConfig?.motionState || 'smooth motion'}`,
                            undefined,
                            card.keyframeConfig?.startAssetId && card.keyframeConfig?.endAssetId
                              ? 'first_last_frame'
                              : undefined,
                            { keyframeConfig: card.keyframeConfig }
                          )
                        }
                        className="w-full py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Generate Clip with Keyframe</span>
                      </button>
                    </div>
                  ) : card.kind === 'motion' || card.kind === 'sketch' ? (
                    <div className="space-y-2 text-xs flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={card.motionConfig?.cameraMovement || ''}
                            onChange={(e) =>
                              handleCardFieldUpdate(card.id, {
                                motionConfig: {
                                  subjectMovement: '',
                                  direction: '',
                                  speed: 'medium',
                                  description: '',
                                  ...card.motionConfig,
                                  cameraMovement: e.target.value
                                }
                              })
                            }
                            placeholder="Camera move (e.g. Dolly)"
                            className={`px-2 py-1 rounded-xl border text-[11px] outline-none ${
                              isDark ? 'bg-black/35 border-white/[0.10]' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                          <VideoCustomDropdown<'slow' | 'medium' | 'fast'>
                            value={card.motionConfig?.speed || 'medium'}
                            onChange={(val) =>
                              handleCardFieldUpdate(card.id, {
                                motionConfig: {
                                  cameraMovement: '',
                                  subjectMovement: '',
                                  direction: '',
                                  description: '',
                                  ...card.motionConfig,
                                  speed: val
                                }
                              })
                            }
                            fullWidth
                            size="xs"
                            theme={theme}
                            uiStyle={uiStyle}
                            options={[
                              { value: 'slow', label: 'Slow Speed' },
                              { value: 'medium', label: 'Medium Speed' },
                              { value: 'fast', label: 'Fast Speed' }
                            ]}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={card.motionConfig?.subjectMovement || ''}
                            onChange={(e) =>
                              handleCardFieldUpdate(card.id, {
                                motionConfig: {
                                  cameraMovement: '',
                                  direction: '',
                                  speed: 'medium',
                                  description: '',
                                  ...card.motionConfig,
                                  subjectMovement: e.target.value
                                }
                              })
                            }
                            placeholder="Subject motion"
                            className={`px-2 py-1 rounded-xl border text-[11px] outline-none ${
                              isDark ? 'bg-black/35 border-white/[0.10]' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                          <input
                            type="text"
                            value={card.motionConfig?.direction || ''}
                            onChange={(e) =>
                              handleCardFieldUpdate(card.id, {
                                motionConfig: {
                                  cameraMovement: '',
                                  subjectMovement: '',
                                  speed: 'medium',
                                  description: '',
                                  ...card.motionConfig,
                                  direction: e.target.value
                                }
                              })
                            }
                            placeholder="Direction vector"
                            className={`px-2 py-1 rounded-xl border text-[11px] outline-none ${
                              isDark ? 'bg-black/35 border-white/[0.10]' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                        </div>

                        <textarea
                          value={card.motionConfig?.description || ''}
                          onChange={(e) =>
                            handleCardFieldUpdate(card.id, {
                              motionConfig: {
                                cameraMovement: '',
                                subjectMovement: '',
                                direction: '',
                                speed: 'medium',
                                ...card.motionConfig,
                                description: e.target.value
                              }
                            })
                          }
                          rows={2}
                          placeholder="Motion choreography details injected into generation..."
                          className={`w-full px-2 py-1 rounded-xl border text-[11px] resize-none outline-none ${
                            isDark ? 'bg-black/35 border-white/[0.10]' : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const mc = card.motionConfig;
                          const cue = mc
                            ? `${mc.cameraMovement}, ${mc.subjectMovement}, ${mc.direction} (${mc.speed}): ${mc.description}`
                            : card.noteText || '';
                          void launchVideoGeneration(
                            project.prompt || `Cinematic scene with motion: ${cue}`,
                            undefined,
                            undefined,
                            { motionCue: cue }
                          );
                        }}
                        className="w-full py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Move3d className="w-3.5 h-3.5" />
                        <span>Generate with Motion Cue</span>
                      </button>
                    </div>
                  ) : card.kind === 'script' || card.kind === 'text' ? (
                    <div className="flex-1 flex flex-col justify-between gap-2">
                      <textarea
                        value={card.noteText || ''}
                        onChange={(e) => handleCardFieldUpdate(card.id, { noteText: e.target.value })}
                        className="w-full flex-1 bg-transparent resize-none outline-none text-xs leading-relaxed p-1 custom-scrollbar"
                        placeholder="Write dialogue, shot list, or visual script..."
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void launchVideoGeneration(
                            card.noteText?.trim() || project.prompt || 'Cinematic scene from script'
                          )
                        }
                        className="w-full py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5" />
                        <span>Generate Scene from Script</span>
                      </button>
                    </div>
                  ) : (
                    <textarea
                      value={card.noteText || ''}
                      onChange={(e) => handleCardFieldUpdate(card.id, { noteText: e.target.value })}
                      className="w-full flex-1 bg-transparent resize-none outline-none text-xs leading-relaxed p-1 custom-scrollbar"
                      placeholder="Production note..."
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Top-Left Breadcrumb Header */}
      <div className="absolute top-3.5 left-4 z-30 flex items-center gap-2">
        <div
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-2xl border backdrop-blur-md ${
            isGlass
              ? 'glass-surface'
              : isDark
                ? 'bg-[#17191f]/90 border-white/[0.10] text-white'
                : 'bg-white/95 border-slate-200 text-slate-900 shadow-sm'
          }`}
        >
          <button
            type="button"
            onClick={onBackHome}
            className="p-1 rounded-lg hover:bg-white/[0.10] transition-colors cursor-pointer"
            title="Back to Video Studio Home"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {isRenaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdateProject({
                  ...project,
                  title: renameDraft.trim() || 'UNTITLED',
                  updatedAt: Date.now()
                });
                setIsRenaming(false);
              }}
              className="flex items-center gap-1"
            >
              <input
                type="text"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                autoFocus
                onBlur={() => {
                  onUpdateProject({
                    ...project,
                    title: renameDraft.trim() || 'UNTITLED',
                    updatedAt: Date.now()
                  });
                  setIsRenaming(false);
                }}
                className="bg-black/30 px-2 py-0.5 rounded text-xs font-bold outline-none w-32"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowProjectMenu((prev) => !prev)}
              className="flex items-center gap-1.5 text-xs font-bold tracking-wide px-1 py-0.5 rounded hover:bg-white/[0.08] cursor-pointer"
            >
              <span className="truncate max-w-[140px]">{project.title || 'UNTITLED'}</span>
              <span className="opacity-45 font-normal">/ {project.pageTitle || 'PAGE 1'}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60" />
            </button>
          )}
        </div>

        {showProjectMenu && (
          <div
            className={`absolute left-0 top-11 w-52 p-1.5 rounded-2xl border z-40 ${
              isDark
                ? 'bg-[#181a20] border-white/[0.14] shadow-2xl'
                : 'bg-white border-slate-200 shadow-xl'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setRenameDraft(project.title);
                setIsRenaming(true);
                setShowProjectMenu(false);
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
              }`}
            >
              <Type className="w-3.5 h-3.5 text-blue-400" /> Rename Project
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateProject({ ...project, updatedAt: Date.now() });
                setShowProjectMenu(false);
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
              }`}
            >
              <Save className="w-3.5 h-3.5 text-emerald-400" /> Save Draft
            </button>
            <button
              type="button"
              onClick={() => {
                onDuplicateProject(project);
                setShowProjectMenu(false);
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
              }`}
            >
              <Copy className="w-3.5 h-3.5 text-indigo-400" /> Duplicate Project
            </button>
            <button
              type="button"
              onClick={() => {
                resetLayout();
                setShowProjectMenu(false);
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5 text-cyan-400" /> Reset Layout
            </button>
            <button
              type="button"
              onClick={() => {
                toggleFullscreen();
                setShowProjectMenu(false);
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
            <div className="my-1 border-t border-white/[0.10]" />
            <button
              type="button"
              onClick={() => {
                setShowProjectMenu(false);
                onDeleteProject(project.id);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-rose-400 hover:bg-rose-500/15 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Project
            </button>
          </div>
        )}
      </div>

      {/* Bottom-Left Outline/Map & Zoom Stepper (- 100% + Fit) */}
      <div className="absolute bottom-3.5 left-4 z-30 flex flex-col gap-2">
        {(showOutline || showMinimap) && (
          <div
            className={`w-56 p-3 rounded-2xl border text-xs space-y-2 ${
              isDark
                ? 'bg-[#17191f]/95 border-white/[0.12]'
                : 'bg-white/95 border-slate-200 shadow-lg'
            }`}
          >
            <div className="flex items-center justify-between font-bold">
              <span>{showOutline ? 'Canvas Outline' : 'Mini Map'}</span>
              <button
                type="button"
                onClick={() => {
                  setShowOutline(false);
                  setShowMinimap(false);
                }}
                className="opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {project.cards.length === 0 ? (
              <p className="text-[11px] opacity-60">
                Canvas is empty. Use the dock or AI chat to create cards.
              </p>
            ) : (
              <div className="space-y-1 max-h-36 overflow-y-auto custom-scrollbar">
                {project.cards.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setPan({ x: -c.x * (zoom / 100) + 120, y: -c.y * (zoom / 100) + 100 });
                      setSelectedCardIds([c.id]);
                    }}
                    className="w-full text-left px-2 py-1 rounded-lg hover:bg-blue-500/15 text-[11px] flex items-center justify-between cursor-pointer"
                  >
                    <span className="truncate">{c.title}</span>
                    <span className="opacity-55 text-[9px] uppercase">{c.kind}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1.5 items-start">
          <div
            className={`flex items-center gap-1 px-2 py-1.5 rounded-full border ${
              isDark ? 'bg-[#1b1d22]/90 border-white/[0.10]' : 'bg-white border-slate-200 shadow-sm'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setShowMinimap(false);
                setShowOutline((prev) => !prev);
              }}
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                showOutline ? 'bg-blue-600/20 text-blue-400' : 'opacity-70 hover:opacity-100'
              }`}
              title="Toggle Canvas Outline"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowOutline(false);
                setShowMinimap((prev) => !prev);
              }}
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                showMinimap ? 'bg-blue-600/20 text-blue-400' : 'opacity-70 hover:opacity-100'
              }`}
              title="Toggle Mini-Map Overview"
            >
              <MapPin className="w-3.5 h-3.5" />
            </button>
          </div>

          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${
              isDark
                ? 'bg-[#1b1d22]/90 border-white/[0.10] text-slate-300'
                : 'bg-white border-slate-200 text-slate-700 shadow-sm'
            }`}
          >
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(40, z - 10))}
              className="p-0.5 hover:text-blue-400 cursor-pointer"
              title="Zoom out"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(100);
                setPan({ x: 0, y: 0 });
              }}
              className="min-w-[38px] text-center hover:text-blue-400 cursor-pointer"
              title="Reset zoom to 100%"
            >
              {zoom}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(200, z + 10))}
              className="p-0.5 hover:text-blue-400 cursor-pointer"
              title="Zoom in"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-3.5 bg-white/[0.12] mx-0.5" />
            <button
              type="button"
              onClick={fitCanvasToCards}
              className="p-0.5 hover:text-blue-400 cursor-pointer"
              title="Fit all cards into view"
            >
              <Scan className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom-Center Repaired Floating Tool Dock */}
      <div
        data-floating-panel="dock"
        data-dock-popover
        onMouseDown={(e) => startFloatingPanelDrag('dock', e)}
        style={
          !isMobile && dockPos ? { left: dockPos.x, top: dockPos.y, transform: 'none' } : undefined
        }
        className={`z-30 ${
          !isMobile && dockPos ? 'fixed' : 'fixed bottom-3.5 left-1/2 -translate-x-1/2'
        }`}
      >
        {/* Dock Audio Track Picker Popover */}
        {showDockAudioMenu && (
          <div
            className={`absolute bottom-14 left-12 w-64 p-2.5 rounded-2xl border shadow-2xl space-y-2 ${
              isDark ? 'bg-[#161922] border-white/[0.14] text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Audio Reference Track</span>
              <button
                type="button"
                onClick={() => setShowDockAudioMenu(false)}
                className="opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {audioAssets.length > 0 && (
              <div className="space-y-1 max-h-36 overflow-y-auto custom-scrollbar">
                {audioAssets.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      addUtilityCard('audio', {
                        title: a.name,
                        audioUrl: a.previewUrl || a.mediaUrl,
                        audioMeta: { assetId: a.id, name: a.name, sizeBytes: a.sizeBytes, selectedForExport: true }
                      });
                      setShowDockAudioMenu(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between gap-2 cursor-pointer ${
                      isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{a.name}</span>
                    <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setShowDockAudioMenu(false);
                dockAudioUploadRef.current?.click();
              }}
              className="w-full py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
            >
              Upload New Audio File
            </button>
          </div>
        )}

        {/* Dock '+' Add-to-Canvas Popover Menu */}
        {showDockPlusMenu && (
          <div
            className={`absolute bottom-14 right-0 w-56 p-1.5 rounded-2xl border shadow-2xl space-y-0.5 ${
              isDark ? 'bg-[#161922] border-white/[0.14] text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setShowDockPlusMenu(false);
                void launchVideoGeneration(
                  project.prompt || 'Atmospheric cinematic visual scene with gentle camera movement'
                );
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
              <span>New Scene Card (Generate)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDockPlusMenu(false);
                addUtilityCard('keyframe');
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
              }`}
            >
              <Frame className="w-3.5 h-3.5 text-cyan-400" />
              <span>Add Keyframe Interpolator</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDockPlusMenu(false);
                addUtilityCard('motion');
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
              }`}
            >
              <PenTool className="w-3.5 h-3.5 text-purple-400" />
              <span>Add Motion Control Card</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDockPlusMenu(false);
                addUtilityCard('script');
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
              }`}
            >
              <Type className="w-3.5 h-3.5 text-indigo-400" />
              <span>Add Scene Script Card</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDockPlusMenu(false);
                addUtilityCard('note');
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5 text-amber-400" />
              <span>Add Production Note</span>
            </button>
            {project.cards.some((c) => c.kind === 'video') && (
              <>
                <div className="my-1 border-t border-white/[0.08]" />
                <button
                  type="button"
                  onClick={() => {
                    setShowDockPlusMenu(false);
                    const target =
                      project.cards.find((c) => selectedCardIds.includes(c.id) && c.kind === 'video') ||
                      [...project.cards].reverse().find((c) => c.kind === 'video');
                    if (target) setPreviewCard(target);
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                    isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                  }`}
                >
                  <Video className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Open Inbuilt Clip Editor</span>
                </button>
              </>
            )}
          </div>
        )}

        <div
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full border backdrop-blur-xl shadow-2xl ${
            isGlass
              ? 'glass-panel-elevated'
              : isDark
                ? 'bg-[#1b1d22]/95 border-white/[0.12]'
                : 'bg-white/95 border-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              activeTool === 'select'
                ? 'bg-white text-slate-900 shadow'
                : 'opacity-70 hover:opacity-100 hover:bg-white/[0.10]'
            }`}
            title="Select & Move Cards"
          >
            <MousePointer2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTool('image');
              dockUploadRef.current?.click();
            }}
            className="relative w-9 h-9 rounded-full flex items-center justify-center opacity-80 hover:opacity-100 hover:bg-white/[0.10] transition-all cursor-pointer"
            title="Upload / Add Image Frame"
          >
            <ImageIcon className="w-4 h-4" />
            <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-blue-500" />
          </button>

          {/* Camera icon: opens ranked Model Selector Popover (NO auto-generation!) */}
          <button
            type="button"
            onClick={(e) => {
              setActiveTool('video');
              onOpenModelsModal(e.currentTarget.getBoundingClientRect());
            }}
            className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              activeTool === 'video'
                ? 'bg-blue-600/20 text-blue-400'
                : 'opacity-80 hover:opacity-100 hover:bg-white/[0.10]'
            }`}
            title="Switch Video Model"
          >
            <Video className="w-4 h-4" />
            <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-blue-500" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTool('audio');
              setShowDockPlusMenu(false);
              setShowDockAudioMenu((prev) => !prev);
            }}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              showDockAudioMenu ? 'bg-blue-600/20 text-blue-400' : 'opacity-75 hover:opacity-100 hover:bg-white/[0.10]'
            }`}
            title="Add Audio Reference Track"
          >
            <AudioLines className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-white/[0.12] mx-0.5" />

          <button
            type="button"
            onClick={() => {
              setActiveTool('frame');
              addUtilityCard('keyframe');
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-white/[0.10] transition-all cursor-pointer"
            title="Add Keyframe Interpolator Card"
          >
            <Frame className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTool('draw');
              addUtilityCard('motion');
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-white/[0.10] transition-all cursor-pointer"
            title="Add Motion Control Card"
          >
            <PenTool className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTool('text');
              addUtilityCard('script');
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-white/[0.10] transition-all cursor-pointer"
            title="Add Scene Script Card"
          >
            <Type className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTool('note');
              addUtilityCard('note');
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-white/[0.10] transition-all cursor-pointer"
            title="Add Production Note"
          >
            <StickyNote className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowDockAudioMenu(false);
              setShowDockPlusMenu((prev) => !prev);
            }}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              showDockPlusMenu ? 'bg-blue-600 text-white' : 'opacity-80 hover:opacity-100 hover:bg-white/[0.10]'
            }`}
            title="Add to Canvas Menu"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Right Floating AI Assistant Panel */}
      {!sidebarMinimized && (
        <div
          data-floating-panel="sidebar"
          style={
            !isMobile && sidebarPos
              ? {
                  left: sidebarPos.x,
                  top: sidebarPos.y,
                  width: sidebarSize.width,
                  height: sidebarSize.height || 'calc(100vh - 96px)'
                }
              : isMobile
                ? { left: 12, right: 12, bottom: 72, height: '50vh' }
                : {
                    right: 16,
                    top: 14,
                    width: sidebarSize.width,
                    height: sidebarSize.height || 'calc(100vh - 84px)'
                  }
          }
          className="fixed z-30"
        >
          <VideoAssistantSidebar
            projectId={project.id}
            chatTabs={chatTabs}
            activeChatTabId={activeChatTabId}
            onSelectChatTab={handleSelectChatTab}
            onCreateChatTab={handleCreateChatTab}
            onCloseChatTab={handleCloseChatTab}
            onRenameChatTab={handleRenameChatTab}
            assets={project.assets}
            onAssetsChange={(nextAssets) =>
              onUpdateProject({ ...project, assets: nextAssets, updatedAt: Date.now() })
            }
            onUseAssetOnCanvas={handleUseAssetOnCanvas}
            activeSkillIds={project.activeSkillIds || []}
            onToggleSkillId={(skillId) => {
              const current = project.activeSkillIds || [];
              const next = current.includes(skillId)
                ? current.filter((id) => id !== skillId)
                : [...current, skillId];
              onUpdateProject({ ...project, activeSkillIds: next, updatedAt: Date.now() });
            }}
            projectPrompt={project.prompt}
            selectedModel={selectedModel}
            aspectRatio={project.aspectRatio}
            resolution={project.resolution}
            durationSec={project.durationSec}
            mode={project.mode}
            onModeChange={(m) => onUpdateProject({ ...project, mode: m, updatedAt: Date.now() })}
            onAspectRatioChange={(ar: VideoAspectRatio) =>
              onUpdateProject({ ...project, aspectRatio: ar, updatedAt: Date.now() })
            }
            onResolutionChange={(res: VideoResolution) =>
              onUpdateProject({ ...project, resolution: res, updatedAt: Date.now() })
            }
            onDurationChange={(sec: number) =>
              onUpdateProject({ ...project, durationSec: sec, updatedAt: Date.now() })
            }
            onOpenModelsModal={onOpenModelsModal}
            onGenerateWithPrompt={(promptText, plans) => void launchVideoGeneration(promptText, plans)}
            activeJobs={activeJobsList}
            onCancelJob={(jid) => void cancelVideoJobRequest(jid)}
            onRetryClip={(jid, cid) => void retryVideoClipRequest(jid, cid)}
            onAskAssistant={handleAskAssistant}
            onConfirmWorkspaceAction={handleConfirmWorkspaceAction}
            onDismissWorkspaceAction={handleDismissWorkspaceAction}
            isAskingAssistant={isAskingAssistant}
            panelWidth={sidebarSize.width}
            panelHeight={sidebarSize.height}
            onPanelResize={(width, height) => {
              setSidebarSize({ width, height });
            }}
            onCollapse={() => setSidebarMinimized(true)}
            theme={theme}
            uiStyle={uiStyle}
            dragHandleProps={{ onMouseDown: (e) => startFloatingPanelDrag('sidebar', e) }}
            isMobileLayout={isMobile}
          />
        </div>
      )}

      {/* Bottom-Right Quick Dock */}
      <div
        className={`fixed bottom-3.5 right-4 z-30 flex items-center gap-1 px-2.5 py-1.5 rounded-full border ${
          isDark ? 'bg-[#1b1d22]/90 border-white/[0.10]' : 'bg-white border-slate-200 shadow-sm'
        }`}
      >
        <button
          type="button"
          onClick={() => setSidebarMinimized((prev) => !prev)}
          className={`p-1.5 rounded-full transition-colors cursor-pointer ${
            !sidebarMinimized ? 'bg-blue-600/20 text-blue-400' : 'opacity-70 hover:opacity-100'
          }`}
          title="Toggle AI Assistant Sidebar"
        >
          <MessageSquare className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => dockUploadRef.current?.click()}
          className="p-1.5 rounded-full opacity-70 hover:opacity-100 transition-colors cursor-pointer"
          title="Upload Project Assets"
        >
          <FolderOpen className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={(e) => onOpenModelsModal(e.currentTarget.getBoundingClientRect())}
          className="p-1.5 rounded-full opacity-70 hover:opacity-100 transition-colors cursor-pointer"
          title="Models & Capabilities"
        >
          <Puzzle className="w-4 h-4" />
        </button>
      </div>

      {/* Video Player, Clip Switcher & Inbuilt Clip Assembly Editor Modal */}
      <VideoPreviewModal
        card={previewCard}
        projectAssets={project.assets}
        onClose={() => setPreviewCard(null)}
        onRetryClip={(jid, cid) => void retryVideoClipRequest(jid, cid)}
        onUpdateCard={(updatedCard) => {
          setPreviewCard(updatedCard);
          onUpdateProject({
            ...projectRef.current,
            finalVideoUrl: updatedCard.finalVideoUrl || projectRef.current.finalVideoUrl,
            cards: projectRef.current.cards.map((c) => (c.id === updatedCard.id ? updatedCard : c)),
            updatedAt: Date.now()
          });
        }}
        theme={theme}
        uiStyle={uiStyle}
      />
    </div>
  );
};

function useMemoFallbackModel(
  models: VideoModelDescriptor[],
  modelId: string
): VideoModelDescriptor {
  return (
    models.find((m) => m.id === modelId) ||
    models[0] || {
      id: 'gemini-omni-flash-preview',
      name: 'Gemini Omni Flash Preview',
      version: 'Omni Preview',
      providerId: 'google-gemini',
      providerName: 'Google Gemini',
      rankingScore: 95,
      qualityTier: 'TOP',
      accessBadge: 'PAID',
      isConfigured: true,
      isVerifiedRunnable: false,
      supportedModes: ['text_to_video', 'image_to_video', 'storyboard_multi_clip'],
      supportedAspectRatios: ['16:9', '9:16'],
      supportedResolutions: ['120p', '360p', '420p', '480p', '720p', '1080p', '4k', '6k', '8k'],
      maxNativeResolution: '1080p',
      minDurationSec: 3,
      maxDurationSec: 15,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 6,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: true,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Gemini Omni Interactions video model.',
      endpointSummary: 'ai.interactions.create',
      category: 'omni'
    }
  );
}
