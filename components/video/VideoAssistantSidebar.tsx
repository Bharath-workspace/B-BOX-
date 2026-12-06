import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Sparkles,
  ArrowUp,
  Mic,
  GripHorizontal,
  Play,
  RefreshCw,
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  SlidersHorizontal,
  Wand2,
  Pencil,
  Check,
  Search
} from 'lucide-react';
import type {
  VideoAspectRatio,
  VideoAssistantMessage,
  VideoChatTab,
  VideoGenerationMode,
  VideoJobRecord,
  VideoModelDescriptor,
  VideoProjectAsset,
  VideoResolution,
  VideoSceneClipPlan,
  VideoWorkspaceAction
} from '../../types/video';
import { VIDEO_PRODUCTION_SKILLS } from '../../services/videoSkillsCatalog';
import { VideoUploadDropzone } from './VideoUploadDropzone';
import { VideoCustomDropdown } from './VideoCustomDropdown';
import { RichMarkdownRenderer } from '../chat/RichMarkdownRenderer';
import { MultiStageProgress } from '../chat/MultiStageProgress';

interface VideoAssistantSidebarProps {
  projectId: string;
  chatTabs: VideoChatTab[];
  activeChatTabId: string;
  onSelectChatTab: (tabId: string) => void;
  onCreateChatTab: () => void;
  onCloseChatTab: (tabId: string) => void;
  onRenameChatTab: (tabId: string, title: string) => void;
  assets: VideoProjectAsset[];
  onAssetsChange: (next: VideoProjectAsset[]) => void;
  onUseAssetOnCanvas?: (asset: VideoProjectAsset) => void;
  activeSkillIds: string[];
  onToggleSkillId: (skillId: string) => void;
  projectPrompt: string;
  selectedModel: VideoModelDescriptor;
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
  durationSec: number;
  mode: VideoGenerationMode;
  onModeChange: (m: VideoGenerationMode) => void;
  onAspectRatioChange: (ar: VideoAspectRatio) => void;
  onResolutionChange: (res: VideoResolution) => void;
  onDurationChange: (sec: number) => void;
  onOpenModelsModal: (anchorRect?: DOMRect) => void;
  onGenerateWithPrompt: (prompt: string, scenePlans?: VideoSceneClipPlan[]) => void;
  activeJobs: VideoJobRecord[];
  onCancelJob: (jobId: string) => void;
  onRetryClip: (jobId: string, clipId: string) => void;
  onAskAssistant: (userText: string) => Promise<void>;
  onConfirmWorkspaceAction?: (messageId: string, action: VideoWorkspaceAction) => void;
  onDismissWorkspaceAction?: (messageId: string) => void;
  isAskingAssistant: boolean;
  panelWidth?: number;
  panelHeight?: number;
  onPanelResize?: (width: number, height: number) => void;
  onCollapse?: () => void;
  theme: 'light' | 'dark';
  uiStyle: 'glass' | 'classic';
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
  isMobileLayout?: boolean;
}

const MODE_LABELS: Record<VideoGenerationMode, string> = {
  text_to_video: 'Create',
  image_to_video: 'Animate Frame',
  reference_to_video: 'References',
  first_last_frame: 'Start + End',
  video_edit: 'Edit Video',
  video_extend: 'Extend Clip',
  storyboard_multi_clip: 'Multi-Clip'
};

export const VideoAssistantSidebar: React.FC<VideoAssistantSidebarProps> = ({
  projectId,
  chatTabs,
  activeChatTabId,
  onSelectChatTab,
  onCreateChatTab,
  onCloseChatTab,
  onRenameChatTab,
  assets,
  onAssetsChange,
  onUseAssetOnCanvas,
  activeSkillIds,
  onToggleSkillId,
  projectPrompt,
  selectedModel,
  aspectRatio,
  resolution,
  durationSec,
  mode,
  onModeChange,
  onAspectRatioChange,
  onResolutionChange,
  onDurationChange,
  onOpenModelsModal,
  onGenerateWithPrompt,
  activeJobs,
  onCancelJob,
  onRetryClip,
  onAskAssistant,
  onConfirmWorkspaceAction,
  onDismissWorkspaceAction,
  isAskingAssistant,
  panelWidth = 365,
  panelHeight,
  onPanelResize,
  onCollapse,
  theme,
  uiStyle,
  dragHandleProps,
  isMobileLayout = false
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  const [activeTab, setActiveTab] = useState<'chat' | 'assets' | 'skills'>('chat');
  const [showRuns, setShowRuns] = useState(false);
  const [inputText, setInputText] = useState('');
  const [showSettingsPopover, setShowSettingsPopover] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [tabTitleDraft, setTabTitleDraft] = useState('');
  const [skillQuery, setSkillQuery] = useState('');
  const recognitionRef = useRef<any>(null);

  const activeChatTab = useMemo(
    () => chatTabs.find((t) => t.id === activeChatTabId) || chatTabs[0],
    [chatTabs, activeChatTabId]
  );
  const messages: VideoAssistantMessage[] = activeChatTab?.messages || [];

  const filteredSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    if (!q) return VIDEO_PRODUCTION_SKILLS;
    return VIDEO_PRODUCTION_SKILLS.filter((sk) =>
      `${sk.name} ${sk.badge} ${sk.summary} ${sk.category}`.toLowerCase().includes(q)
    );
  }, [skillQuery]);

  const runningCount = activeJobs.filter((j) =>
    ['Preparing', 'Queued', 'Generating', 'Processing'].includes(j.status)
  ).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isAskingAssistant) return;
    setInputText('');
    await onAskAssistant(trimmed);
  };

  const toggleVoice = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    if (isDictating) {
      setIsDictating(false);
      try {
        recognitionRef.current?.stop();
      } catch {}
      return;
    }
    try {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (ev: any) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript) setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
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

  const startEdgeResize = (edge: 'left' | 'bottom' | 'bottom-left', e: React.MouseEvent) => {
    if (isMobileLayout || !onPanelResize) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = panelWidth;
    const startH = panelHeight || Math.max(420, window.innerHeight - 96);

    const onMove = (ev: MouseEvent) => {
      const nextW =
        edge === 'left' || edge === 'bottom-left'
          ? Math.max(300, Math.min(window.innerWidth - 40, startW + (startX - ev.clientX)))
          : startW;
      const nextH =
        edge === 'bottom' || edge === 'bottom-left'
          ? Math.max(340, Math.min(window.innerHeight - 36, startH + (ev.clientY - startY)))
          : startH;
      onPanelResize(nextW, nextH);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      style={{ fontFamily: 'var(--font-main)' }}
      className={`relative flex flex-col h-full rounded-3xl border overflow-hidden ${
        isGlass
          ? 'glass-panel-elevated'
          : isDark
            ? 'bg-[#121316]/95 border-white/[0.12] text-white shadow-2xl'
            : 'bg-white/95 border-slate-200 text-slate-900 shadow-2xl'
      }`}
    >
      {/* Edge Resize Handles (Desktop) */}
      {!isMobileLayout && onPanelResize && (
        <>
          <div
            onMouseDown={(e) => startEdgeResize('left', e)}
            className="absolute left-0 top-10 bottom-10 w-1.5 cursor-ew-resize z-30 hover:bg-blue-500/30 transition-colors"
            title="Drag left edge to resize width"
          />
          <div
            onMouseDown={(e) => startEdgeResize('bottom', e)}
            className="absolute left-8 right-8 bottom-0 h-1.5 cursor-ns-resize z-30 hover:bg-blue-500/30 transition-colors"
            title="Drag bottom edge to resize height"
          />
          <div
            onMouseDown={(e) => startEdgeResize('bottom-left', e)}
            className="absolute left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize z-40"
            title="Drag corner to resize panel"
          />
        </>
      )}

      {/* Drag Handle + Top Tabs Row (Chat | Assets | Skills) */}
      <div className={`px-3 pt-2.5 pb-2 border-b ${isDark ? 'border-white/[0.10]' : 'border-slate-200/80'}`}>
        {!isMobileLayout && dragHandleProps && (
          <div
            {...dragHandleProps}
            data-drag-handle="true"
            className="flex items-center justify-center pb-1.5 cursor-grab active:cursor-grabbing opacity-45 hover:opacity-85 transition-opacity"
            title="Drag panel"
          >
            <GripHorizontal className="w-5 h-3.5" />
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {(['chat', 'assets', 'skills'] as const).map((tab) => {
              const active = activeTab === tab && !showRuns;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setShowRuns(false);
                    setActiveTab(tab);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer ${
                    active
                      ? isDark
                        ? 'bg-white/[0.12] text-white'
                        : 'bg-blue-600/[0.12] text-blue-600'
                      : isDark
                        ? 'text-slate-400 hover:text-white'
                        : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {tab}
                  {tab === 'assets' && assets.length > 0 ? ` (${assets.length})` : ''}
                  {tab === 'skills' && activeSkillIds.length > 0 ? ` (${activeSkillIds.length})` : ''}
                </button>
              );
            })}
          </div>

          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                isDark ? 'text-slate-400 hover:bg-white/[0.10] hover:text-white' : 'text-slate-500 hover:bg-slate-100'
              }`}
              title="Minimize assistant panel"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Sub-header: Scrollable Chrome-style Chat Tabs + Runs Pill */}
      <div className={`px-2.5 py-2 flex items-center justify-between gap-2 border-b text-xs ${isDark ? 'border-white/[0.08]' : 'border-slate-100'}`}>
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 min-w-0">
          {chatTabs.map((tab) => {
            const isTabActive = tab.id === activeChatTab?.id && activeTab === 'chat' && !showRuns;
            const isEditing = editingTabId === tab.id;
            return (
              <div
                key={tab.id}
                onClick={() => {
                  setShowRuns(false);
                  setActiveTab('chat');
                  onSelectChatTab(tab.id);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingTabId(tab.id);
                  setTabTitleDraft(tab.title);
                }}
                className={`group flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-t-xl rounded-b-lg border text-[11px] font-semibold shrink-0 max-w-[130px] cursor-pointer transition-all ${
                  isTabActive
                    ? isDark
                      ? 'bg-white/[0.11] border-white/[0.14] text-white'
                      : 'bg-blue-50 border-blue-200 text-blue-700'
                    : isDark
                      ? 'bg-white/[0.03] border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.07]'
                      : 'bg-slate-100/70 border-transparent text-slate-600 hover:text-slate-900'
                }`}
                title={tab.title}
              >
                {isEditing ? (
                  <input
                    type="text"
                    value={tabTitleDraft}
                    autoFocus
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setTabTitleDraft(e.target.value)}
                    onBlur={() => {
                      onRenameChatTab(tab.id, tabTitleDraft);
                      setEditingTabId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        onRenameChatTab(tab.id, tabTitleDraft);
                        setEditingTabId(null);
                      } else if (e.key === 'Escape') {
                        setEditingTabId(null);
                      }
                    }}
                    className="w-20 bg-black/30 px-1 rounded outline-none text-[11px]"
                  />
                ) : (
                  <span className="truncate">{tab.title}</span>
                )}

                {!isEditing && isTabActive && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingTabId(tab.id);
                      setTabTitleDraft(tab.title);
                    }}
                    className="opacity-0 group-hover:opacity-70 hover:!opacity-100 p-0.5 rounded cursor-pointer"
                    title="Rename tab"
                  >
                    <Pencil className="w-2.5 h-2.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseChatTab(tab.id);
                  }}
                  className="opacity-55 hover:opacity-100 hover:text-rose-400 p-0.5 rounded cursor-pointer"
                  title="Close tab"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setShowRuns(false);
              setActiveTab('chat');
              onCreateChatTab();
            }}
            className={`p-1.5 rounded-lg shrink-0 transition-colors cursor-pointer ${
              isDark ? 'text-slate-400 hover:text-white hover:bg-white/[0.08]' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
            title="New chat tab"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowRuns((prev) => !prev)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer shrink-0 ${
            showRuns
              ? 'bg-blue-600 text-white border-blue-500'
              : isDark
                ? 'border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.10] text-slate-200'
                : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
          }`}
        >
          {runningCount > 0 && <Loader2 className="w-3 h-3 animate-spin text-blue-400" />}
          <span>Runs{activeJobs.length > 0 ? ` (${activeJobs.length})` : ''}</span>
        </button>
      </div>

      {/* Body Area */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 custom-scrollbar space-y-3 min-h-0">
        {showRuns ? (
          <div className="space-y-2.5">
            {activeJobs.length === 0 ? (
              <div className="py-12 text-center text-xs opacity-60">
                No generation runs recorded yet in this project.
              </div>
            ) : (
              activeJobs.map((job) => (
                <div
                  key={job.id}
                  className={`p-3 rounded-2xl border space-y-2 ${
                    isDark ? 'border-white/[0.10] bg-white/[0.03]' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{job.prompt}</div>
                      <div className="text-[10px] opacity-65 mt-0.5">
                        {job.selectedModelId || job.modelId} • {job.aspectRatio} • {job.requestedDurationSec}s • {job.status}
                      </div>
                    </div>
                    {['Preparing', 'Queued', 'Generating', 'Processing'].includes(job.status) && (
                      <button
                        type="button"
                        onClick={() => onCancelJob(job.id)}
                        className="p-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 cursor-pointer"
                        title="Cancel job"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {job.statusNote && <div className="text-[11px] opacity-80">{job.statusNote}</div>}

                  {job.error && (
                    <div className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl p-2">
                      {job.error}
                    </div>
                  )}

                  <div className="space-y-1">
                    {job.clips.map((clip) => (
                      <div
                        key={clip.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-[11px] ${
                          isDark ? 'bg-black/30' : 'bg-white border border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {clip.status === 'Completed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : clip.status === 'Failed' ? (
                            <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          ) : ['Generating', 'Processing', 'Queued'].includes(clip.status) ? (
                            <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin shrink-0" />
                          ) : null}
                          <span className="truncate">
                            Clip {clip.sceneNumber}: {clip.status}
                          </span>
                        </div>

                        {clip.status === 'Failed' && (
                          <button
                            type="button"
                            onClick={() => onRetryClip(job.id, clip.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 font-semibold shrink-0 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" /> Retry
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : activeTab === 'assets' ? (
          <VideoUploadDropzone
            projectId={projectId}
            assets={assets}
            onAssetsChange={onAssetsChange}
            onUseAssetOnCanvas={onUseAssetOnCanvas}
            theme={theme}
            uiStyle={uiStyle}
            compact
          />
        ) : activeTab === 'skills' ? (
          <div className="space-y-2.5">
            <div
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border ${
                isDark ? 'bg-black/30 border-white/[0.10]' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <Search className="w-3.5 h-3.5 opacity-55 shrink-0" />
              <input
                type="text"
                value={skillQuery}
                onChange={(e) => setSkillQuery(e.target.value)}
                placeholder="Filter 20 video production skills..."
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>

            {filteredSkills.map((sk) => {
              const isActive = activeSkillIds.includes(sk.id);
              return (
                <div
                  key={sk.id}
                  className={`p-3 rounded-2xl border transition-all space-y-2 ${
                    isActive
                      ? 'border-blue-500/60 bg-blue-500/[0.10]'
                      : isDark
                        ? 'border-white/[0.10] bg-white/[0.03]'
                        : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-blue-400">
                      <Wand2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{sk.name}</span>
                    </div>
                    <span
                      className={`text-[9px] font-semibold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                        isDark ? 'bg-white/[0.08] text-slate-300' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {sk.badge}
                    </span>
                  </div>

                  <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {sk.summary}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onToggleSkillId(sk.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                        isActive
                          ? 'bg-blue-600 text-white border-blue-500'
                          : isDark
                            ? 'bg-white/[0.06] border-white/[0.10] text-slate-300 hover:bg-white/[0.12]'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isActive && <Check className="w-3 h-3" />}
                      <span>{isActive ? 'Active Skill' : 'Activate'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!isActive) onToggleSkillId(sk.id);
                        setActiveTab('chat');
                        void onAskAssistant(sk.starterPrompt);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 text-[10px] font-semibold cursor-pointer"
                    >
                      <Play className="w-2.5 h-2.5 fill-current" /> Run Skill
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full min-h-[210px] flex flex-col items-center justify-center text-center px-4">
            <div className="w-10 h-10 mb-3 rounded-2xl bg-blue-500/[0.12] border border-blue-500/25 flex items-center justify-center text-blue-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold tracking-tight">Start with an idea.</p>
            <p className={`text-[11px] mt-1 leading-relaxed max-w-[240px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Ask for camera direction, workspace edits, multi-scene storyboards, or prompt upgrades with{' '}
              {selectedModel.name}.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-2xl p-3 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? isDark
                      ? 'bg-blue-600/20 border border-blue-500/30 ml-4'
                      : 'bg-blue-50 border border-blue-200 ml-4'
                    : isDark
                      ? 'bg-white/[0.04] border border-white/[0.10] mr-1'
                      : 'bg-slate-50 border border-slate-200 mr-1'
                }`}
              >
                {msg.role === 'user' ? (
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                ) : (
                  <RichMarkdownRenderer
                    content={msg.content}
                    theme={theme}
                    compact
                  />
                )}

                {msg.appliedActionSummary && msg.appliedActionSummary.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {msg.appliedActionSummary.map((summary, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold"
                      >
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        {summary}
                      </span>
                    ))}
                  </div>
                )}

                {msg.pendingConfirmationAction && onConfirmWorkspaceAction && (
                  <div className="mt-2.5 p-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 space-y-2">
                    <div className="text-[11px] font-semibold text-amber-300">
                      {msg.pendingConfirmationAction.confirmationLabel || 'Confirm destructive workspace action?'}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onConfirmWorkspaceAction(msg.id, msg.pendingConfirmationAction!)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-semibold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => onDismissWorkspaceAction?.(msg.id)}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.10] hover:bg-white/[0.18] text-[10px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {msg.scenePlan && msg.scenePlan.scenes && msg.scenePlan.scenes.length > 0 && (
                  <div className={`mt-2.5 pt-2.5 border-t space-y-2 ${isDark ? 'border-white/[0.10]' : 'border-slate-200'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[11px] text-blue-400">
                        Storyboard ({msg.scenePlan.scenes.length} Clips • {msg.scenePlan.totalTargetDurationSec}s)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const improved =
                            typeof msg.scenePlan?.improvedPrompt === 'string'
                              ? msg.scenePlan.improvedPrompt.trim()
                              : '';
                          const firstScenePrompt =
                            msg.scenePlan?.scenes
                              ?.map((s) =>
                                typeof s?.visualPrompt === 'string' && s.visualPrompt.trim()
                                  ? s.visualPrompt.trim()
                                  : typeof s?.title === 'string' && s.title.trim()
                                    ? s.title.trim()
                                    : ''
                              )
                              .find(Boolean) || '';
                          const summaryStr =
                            typeof msg.scenePlan?.summary === 'string'
                              ? msg.scenePlan.summary.trim()
                              : '';
                          const fallbackProjectPrompt =
                            typeof projectPrompt === 'string' ? projectPrompt.trim() : '';
                          const planPrompt =
                            improved ||
                            firstScenePrompt ||
                            summaryStr ||
                            fallbackProjectPrompt ||
                            'Cinematic storyboard sequence';
                          onGenerateWithPrompt(planPrompt, msg.scenePlan?.scenes);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold cursor-pointer"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" /> Run Plan
                      </button>
                    </div>

                    {msg.scenePlan.constraintNotice && (
                      <p className="text-[10px] text-amber-400/90">{msg.scenePlan.constraintNotice}</p>
                    )}

                    <div className="space-y-1.5">
                      {msg.scenePlan.scenes.map((sc) => (
                        <div
                          key={sc.sceneNumber}
                          className={`p-2 rounded-xl border text-[11px] ${
                            isDark ? 'border-white/[0.08] bg-black/30' : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="font-semibold flex items-center justify-between">
                            <span>
                              {sc.sceneNumber}. {sc.title}
                            </span>
                            <span className="opacity-60 text-[10px]">{sc.durationSec}s</span>
                          </div>
                          <p className="opacity-75 mt-0.5 line-clamp-2">{sc.visualPrompt}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {isAskingAssistant && (
              <MultiStageProgress
                mode="video"
                theme={theme}
                uiStyle={uiStyle}
                stages={[
                  { id: 'ctx', label: 'Reading project canvas & active skills', status: 'completed' },
                  { id: 'plan', label: 'Directing scenes & workspace actions', status: 'active' },
                  { id: 'apply', label: 'Preparing storyboard & canvas updates', status: 'pending' }
                ]}
              />
            )}
          </div>
        )}
      </div>

      {/* Bottom Composer Card */}
      <div className="p-2.5 pt-1.5 relative">
        {showSettingsPopover && (
          <div
            className={`mb-2 p-3 rounded-2xl border text-xs space-y-2.5 ${
              isDark ? 'bg-[#1a1c22] border-white/[0.14]' : 'bg-white border-slate-200 shadow-lg'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold">Clip &amp; Format Controls</span>
              <button
                type="button"
                onClick={() => setShowSettingsPopover(false)}
                className="opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] opacity-60 block mb-1">Aspect</label>
                <VideoCustomDropdown<VideoAspectRatio>
                  value={aspectRatio}
                  onChange={onAspectRatioChange}
                  fullWidth
                  placement="up"
                  size="xs"
                  theme={theme}
                  uiStyle={uiStyle}
                  options={[
                    { value: '16:9', label: '16:9' },
                    { value: '9:16', label: '9:16' },
                    { value: '1:1', label: '1:1' },
                    { value: '4:3', label: '4:3' },
                    { value: '3:4', label: '3:4' }
                  ]}
                />
              </div>
              <div>
                <label className="text-[10px] opacity-60 block mb-1">Quality</label>
                <VideoCustomDropdown<VideoResolution>
                  value={resolution}
                  onChange={onResolutionChange}
                  fullWidth
                  placement="up"
                  size="xs"
                  theme={theme}
                  uiStyle={uiStyle}
                  options={[
                    { value: '120p', label: '120p' },
                    { value: '360p', label: '360p' },
                    { value: '420p', label: '420p' },
                    { value: '480p', label: '480p' },
                    { value: '720p', label: '720p' },
                    { value: '1080p', label: '1080p' },
                    { value: '4k', label: '4K' },
                    { value: '6k', label: '6K' },
                    { value: '8k', label: '8K' }
                  ]}
                />
              </div>
              <div>
                <label className="text-[10px] opacity-60 block mb-1">Duration</label>
                <VideoCustomDropdown<number>
                  value={durationSec}
                  onChange={onDurationChange}
                  fullWidth
                  placement="up"
                  align="right"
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
            </div>
            <button
              type="button"
              onClick={(e) => onOpenModelsModal(e.currentTarget.getBoundingClientRect())}
              className="w-full py-1.5 rounded-xl bg-blue-600/15 hover:bg-blue-600/25 text-blue-400 text-[11px] font-semibold cursor-pointer"
            >
              Model: {selectedModel.name} ({selectedModel.accessBadge})
            </button>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className={`rounded-2xl border p-2.5 transition-all ${
            isDark
              ? 'bg-white/[0.04] border-white/[0.12] focus-within:border-blue-500/50'
              : 'bg-slate-50 border-slate-200 focus-within:border-blue-500/60'
          }`}
        >
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
            rows={2}
            placeholder="What do you want to do?"
            className="w-full bg-transparent outline-none resize-none text-xs leading-relaxed placeholder:opacity-55"
          />

          <div className="flex items-center justify-between gap-1.5 pt-1 relative">
            <VideoCustomDropdown<VideoGenerationMode>
              value={mode}
              onChange={onModeChange}
              placement="up"
              size="xs"
              theme={theme}
              uiStyle={uiStyle}
              ariaLabel="Generation Mode"
              options={(Object.keys(MODE_LABELS) as VideoGenerationMode[]).map((mKey) => ({
                value: mKey,
                label: MODE_LABELS[mKey]
              }))}
            />

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowSettingsPopover((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                  isDark ? 'text-slate-300 hover:bg-white/[0.10]' : 'text-slate-700 hover:bg-slate-200'
                }`}
                title="Aspect ratio, quality, duration & model"
              >
                <SlidersHorizontal className="w-3 h-3 opacity-70" />
                <span>{resolution}</span>
              </button>

              <button
                type="button"
                onClick={toggleVoice}
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                  isDictating ? 'text-rose-400 animate-pulse' : 'opacity-65 hover:opacity-100'
                }`}
                title="Voice input"
              >
                <Mic className="w-3.5 h-3.5" />
              </button>

              <button
                type="submit"
                disabled={!inputText.trim() || isAskingAssistant}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                  inputText.trim() && !isAskingAssistant
                    ? 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                    : isDark
                      ? 'bg-white/[0.10] text-slate-500 cursor-not-allowed'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
                title="Send to Video Assistant"
              >
                <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
