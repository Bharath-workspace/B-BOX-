import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Code2,
  Play,
  Plus,
  X,
  Send,
  Mic,
  AudioLines,
  Terminal,
  ChevronDown,
  Menu,
  Paperclip,
  RefreshCw,
  FileText,
  Download,
  FolderArchive,
  Check,
  Copy,
  FileCode2,
  Home
} from 'lucide-react';
import CodeAssistantHome from './CodeAssistantHome';
import SmartThinkingPlaceholder from './SmartThinkingPlaceholder';
import RichMarkdownRenderer from './chat/RichMarkdownRenderer';
import RenderUI from './RenderUI';
import { codeRunnerService } from '../services/codeRunnerService';
import { InteractiveSuggestionCard } from './InteractiveSuggestionCard';
import { InteractiveGenerationPlaceholder } from './InteractiveGenerationPlaceholder';
import { useTypingGlow } from '../utils/useTypingGlow';
import { ProjectFile } from '../types';

interface CodingAssistantProps {
  onAction: (action: string) => void;
  onInputChange: (value: string) => void;
  inputValue: string;
  sessions: any[];
  activeSessionId?: string | null;
  onSelectSession: (id: string) => void;
  onDeleteSession?: (id: string) => void;
  onSendMessage: (text?: string) => void;
  onVoiceInput: () => void;
  onLiveChat: () => void;
  isListening: boolean;
  messages: any[];
  activeCodeSnippet?: string | null;
  projectFiles?: ProjectFile[];
  activeFilePath?: string | null;
  onSelectFile?: (path: string) => void;
  onUpdateFileContent?: (path: string | null, content: string) => void;
  onCodeChange?: (newCode: string) => void;
  onCodeFixed?: (newCode: string, explanation: string) => void;
  onNewChat: () => void;
  onNewCodeProject?: () => void;
  onExitWorkspaceToHome?: () => void;
  keepWorkspaceOpen?: boolean;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  onAttach: () => void;
  onOpenMenu: () => void;
  firebaseUser: any;
  aiStatus: string;
  onLogin?: () => void;
  attachments?: any[];
  onRemoveAttachment?: (id: string) => void;
  onPreviewImage?: (url: string) => void;
  onAcceptInteractiveSuggestion?: (topic?: string) => void;
  onDeclineInteractiveSuggestion?: (messageId: string) => void;
  onRegenerate?: (idx: number) => void;
}

const EMPTY_PROJECT_FILES: ProjectFile[] = [];
const EMPTY_ATTACHMENTS: any[] = [];

const CodingAssistant: React.FC<CodingAssistantProps> = React.memo(({
  onInputChange,
  inputValue,
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  onSendMessage,
  onVoiceInput,
  onLiveChat,
  isListening,
  messages,
  activeCodeSnippet,
  projectFiles = EMPTY_PROJECT_FILES,
  activeFilePath = null,
  onSelectFile,
  onUpdateFileContent,
  onCodeChange,
  onCodeFixed,
  onNewChat,
  onNewCodeProject,
  onExitWorkspaceToHome,
  keepWorkspaceOpen = false,
  theme,
  uiStyle = 'glass',
  onAttach,
  onOpenMenu,
  firebaseUser,
  attachments = EMPTY_ATTACHMENTS,
  onRemoveAttachment,
  onPreviewImage,
  onAcceptInteractiveSuggestion,
  onDeclineInteractiveSuggestion,
  onRegenerate
}) => {
  const [showRenderUI, setShowRenderUI] = React.useState(false);
  const [showExportMenu, setShowExportMenu] = React.useState(false);
  const [exportFeedback, setExportFeedback] = React.useState<string | null>(null);
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [pendingDeleteSessionId, setPendingDeleteSessionId] = React.useState<string | null>(null);

  const chatEndRef = React.useRef<HTMLDivElement>(null);
  const lineGutterRef = React.useRef<HTMLDivElement>(null);
  const editorTextareaRef = React.useRef<HTMLTextAreaElement>(null);
  const composerInputRef = React.useRef<HTMLTextAreaElement>(null);
  const composerGlow = useTypingGlow();

  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  const activeFileObj = React.useMemo(() => {
    if (projectFiles.length === 0) return null;
    return projectFiles.find(f => f.path === activeFilePath) || projectFiles[0];
  }, [projectFiles, activeFilePath]);

  const effectiveCode = activeFileObj ? activeFileObj.content : (activeCodeSnippet || '');

  const resolvedExecutionTarget = React.useMemo(() => {
    return codeRunnerService.resolveProjectExecutionTarget(
      effectiveCode,
      activeFileObj?.path || activeFilePath,
      projectFiles
    );
  }, [effectiveCode, activeFileObj?.path, activeFilePath, projectFiles]);

  const detectedCodeType = resolvedExecutionTarget.detected;
  const hasExecutableCode = Boolean(resolvedExecutionTarget.code.trim() || effectiveCode.trim());

  const lineCount = React.useMemo(() => {
    if (!effectiveCode) return 24;
    return Math.max(24, effectiveCode.split('\n').length);
  }, [effectiveCode]);

  const hasSubmittableInput = inputValue.trim().length > 0 || attachments.length > 0;

  React.useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, messages[messages.length - 1]?.content]);

  // Auto-resize unified horizontal composer textarea up to 4 lines cleanly
  React.useEffect(() => {
    const el = composerInputRef.current;
    if (!el) return;
    el.style.height = '24px';
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  }, [inputValue]);

  const handleEditorScroll = React.useCallback(() => {
    if (editorTextareaRef.current && lineGutterRef.current) {
      lineGutterRef.current.scrollTop = editorTextareaRef.current.scrollTop;
    }
  }, []);

  const handleFixApplied = React.useCallback((newCode: string, explanation: string) => {
    const targetPath = resolvedExecutionTarget.isBundledWebProject
      ? (resolvedExecutionTarget.filePath || activeFileObj?.path || activeFilePath)
      : (activeFileObj?.path || activeFilePath);
    if (onUpdateFileContent) {
      onUpdateFileContent(targetPath, newCode);
    } else if (onCodeChange) {
      onCodeChange(newCode);
    }
    if (onCodeFixed) {
      onCodeFixed(newCode, explanation);
    }
  }, [onUpdateFileContent, resolvedExecutionTarget.isBundledWebProject, resolvedExecutionTarget.filePath, activeFileObj?.path, activeFilePath, onCodeChange, onCodeFixed]);

  const handleOpenRenderUI = React.useCallback(() => {
    if (!hasExecutableCode) return;
    setShowRenderUI(true);
  }, [hasExecutableCode]);
  const handleCloseRenderUI = React.useCallback(() => setShowRenderUI(false), []);

  const handleCreateFreshProject = React.useCallback(() => {
    setShowRenderUI(false);
    setShowExportMenu(false);
    setPendingDeleteSessionId(null);
    if (onNewCodeProject) {
      onNewCodeProject();
    } else {
      onNewChat();
    }
  }, [onNewCodeProject, onNewChat]);

  const handleCopyActiveCode = React.useCallback(() => {
    if (!effectiveCode) return;
    navigator.clipboard.writeText(effectiveCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }, [effectiveCode]);

  const handleExportSingleFile = React.useCallback(() => {
    if (!effectiveCode.trim()) return;
    const fname = activeFileObj?.name || `main.${detectedCodeType.defaultExtension || 'txt'}`;
    codeRunnerService.exportSingleFile(effectiveCode, fname);
    setExportFeedback('file');
    setTimeout(() => {
      setExportFeedback(null);
      setShowExportMenu(false);
    }, 1100);
  }, [effectiveCode, activeFileObj?.name, detectedCodeType.defaultExtension]);

  const handleExportZipArchive = React.useCallback(async () => {
    const filesToZip: ProjectFile[] = projectFiles.length > 0
      ? projectFiles
      : (effectiveCode.trim()
          ? [{
              path: activeFileObj?.name || `main.${detectedCodeType.defaultExtension || 'txt'}`,
              name: activeFileObj?.name || `main.${detectedCodeType.defaultExtension || 'txt'}`,
              language: detectedCodeType.language,
              content: effectiveCode
            }]
          : []);
    if (filesToZip.length === 0) return;

    const activeSess = sessions.find(s => s.id === activeSessionId);
    const projectName = activeSess?.title || 'bbox-code-project';
    await codeRunnerService.exportProjectArchive(filesToZip, projectName);
    setExportFeedback('zip');
    setTimeout(() => {
      setExportFeedback(null);
      setShowExportMenu(false);
    }, 1100);
  }, [projectFiles, effectiveCode, activeFileObj?.name, detectedCodeType, sessions, activeSessionId]);

  const renderModelChatMessage = React.useCallback((content: string, isStreaming: boolean) => {
    const hasCodeBlock = /```(?:[a-zA-Z0-9_+\-#.]*)?(?:[:\s]+[^\n`]+)?\r?\n[\s\S]*?(?:```|$)/.test(content);
    const conversationalText = content
      .replace(/```(?:[a-zA-Z0-9_+\-#.]*)?(?:[:\s]+[^\n`]+)?\r?\n[\s\S]*?(?:\r?\n```|$)/g, '')
      .trim();

    const textToShow = conversationalText || (
      hasCodeBlock
        ? `Generated ${projectFiles.length > 1 ? `${projectFiles.length} project files` : 'source code'}. Inspect or edit in the workspace panel, then click Run Code when ready.`
        : content
    );

    return (
      <div className="max-w-none">
        <RichMarkdownRenderer
          content={textToShow}
          theme={theme}
          isStreaming={isStreaming}
          compact
        />

        {hasCodeBlock && (
          <div className={`mt-3 p-3 rounded-2xl flex items-center justify-between gap-3 transition-all ${
            isGlass
              ? 'glass-subtle'
              : (isDark ? 'bg-[#0c0e14] border border-blue-500/20 shadow-md' : 'bg-slate-50 border border-slate-200 shadow-sm')
          }`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-2 rounded-xl shrink-0 ${isDark ? 'bg-blue-500/15 text-blue-400' : 'bg-blue-50 text-blue-600'}`}>
                <Code2 className="w-4 h-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className={`text-xs font-bold font-sans truncate ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                  {projectFiles.length > 1
                    ? `${projectFiles.length} Files Bundled • ${detectedCodeType.language}`
                    : `${detectedCodeType.language} Ready`}
                </span>
                <span className={`text-[10px] font-mono truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {resolvedExecutionTarget.isBundledWebProject
                    ? `Entry: ${resolvedExecutionTarget.filePath || 'index.html'}`
                    : (activeFileObj?.name || 'Loaded in workspace')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleOpenRenderUI}
              disabled={!hasExecutableCode}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all active:scale-95 shrink-0 cursor-pointer disabled:opacity-40 ${
                isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md'
              }`}
            >
              <Play className="w-3 h-3 fill-white" />
              Run Code
            </button>
          </div>
        )}
      </div>
    );
  }, [isDark, isGlass, detectedCodeType.language, theme, handleOpenRenderUI, hasExecutableCode, projectFiles.length, activeFileObj?.name, resolvedExecutionTarget.isBundledWebProject, resolvedExecutionTarget.filePath]);

  // Entry Landing Screen when user hasn't opened secondary workspace or generated/uploaded code yet
  const showHomeScreen = !keepWorkspaceOpen && messages.length === 0 && projectFiles.length === 0 && !activeCodeSnippet;
  if (showHomeScreen) {
    return (
      <div className={`flex-1 flex flex-col items-center w-full px-4 sm:px-8 pt-8 pb-24 overflow-y-auto custom-scrollbar relative ${
        isGlass ? 'bg-transparent' : (isDark ? 'bg-black' : 'bg-slate-50')
      }`}>
        <div className="absolute top-6 left-6 z-[30]">
          <button
            onClick={onOpenMenu}
            className={`p-3 rounded-xl transition-all active:scale-95 cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : (isDark ? 'bg-[#0e1118] border border-slate-800 text-blue-400 hover:text-white shadow-xl' : 'bg-white border border-slate-200 text-slate-700 hover:text-blue-600 shadow-sm')
            }`}
            title="Open Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
        <CodeAssistantHome
          inputValue={inputValue}
          setInputValue={onInputChange}
          onSendMessage={onSendMessage}
          onAttach={onAttach}
          onLive={onLiveChat}
          onVoice={onVoiceInput}
          isListening={isListening}
          recentSessions={sessions}
          onSelectSession={onSelectSession}
          firebaseUser={firebaseUser}
          theme={theme}
          uiStyle={uiStyle}
          attachments={attachments}
        />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`flex-1 flex flex-col h-screen overflow-hidden p-2 sm:p-3 gap-2.5 ${
        isGlass
          ? (isDark ? 'bg-transparent text-white' : 'bg-transparent text-slate-900')
          : (isDark ? 'bg-black text-white' : 'bg-slate-50 text-slate-900')
      }`}
    >
      {/* Top Workspace Header */}
      <header className={`h-13 px-3.5 sm:px-4 py-2 rounded-2xl flex items-center justify-between shrink-0 select-none z-[40] ${
        isGlass
          ? 'glass-surface'
          : (isDark ? 'bg-[#080a0f] border border-slate-800' : 'bg-white border border-slate-200 shadow-sm')
      }`}>
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMenu}
            className={`p-2 rounded-xl transition-all active:scale-95 cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : (isDark ? 'bg-[#0e1118] border border-slate-800 text-blue-400 hover:text-white' : 'bg-slate-100 border border-slate-200 text-slate-700 hover:text-blue-600')
            }`}
            title="Open Menu"
          >
            <Menu className="w-4 h-4" />
          </button>
          {onExitWorkspaceToHome && (
            <button
              onClick={onExitWorkspaceToHome}
              className={`p-2 rounded-xl transition-all active:scale-95 cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : (isDark ? 'bg-[#0e1118] border border-slate-800 text-slate-300 hover:text-white' : 'bg-slate-100 border border-slate-200 text-slate-600 hover:text-blue-600')
              }`}
              title="Code Assistant Home"
            >
              <Home className="w-4 h-4" />
            </button>
          )}
          <div className="flex items-center gap-2">
            <h1 className={`text-xs sm:text-sm font-semibold uppercase tracking-[0.22em] ${
              isDark ? 'text-blue-400' : 'text-blue-700'
            }`}>
              Code Assistant
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleCreateFreshProject}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all group cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : (isDark ? 'bg-[#0e1118] hover:bg-blue-600/20 text-blue-400 hover:text-white border border-slate-800' : 'bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200')
            }`}
            title="Start Fresh Project"
          >
            <Plus className="w-3.5 h-3.5 group-hover:rotate-90 transition-transform duration-200" />
            <span className="hidden sm:inline">New Project</span>
          </button>
        </div>
      </header>

      {/* Split Workspace: Floating Left Chat Panel + Floating Right Code Panel */}
      <div className="flex-1 flex flex-col lg:flex-row gap-2.5 sm:gap-3 min-h-0 overflow-hidden">
        {/* LEFT PANEL: Chat Conversation (Clean Floating Glass, No Unwanted "Chat +" Header) */}
        <section
          aria-label="Coding Conversation"
          className={`w-full lg:w-[430px] xl:w-[460px] h-[44%] lg:h-full rounded-[26px] flex flex-col shrink-0 min-h-0 overflow-hidden ${
            isGlass
              ? 'glass-surface'
              : (isDark ? 'bg-[#080a0f] border border-slate-800' : 'bg-white border border-slate-200 shadow-sm')
          }`}
        >
          {/* Scrollable Message Thread (last message never clipped) */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 pt-4 pb-3 space-y-5 custom-scrollbar">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 select-none">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center mb-3 ${
                  isDark ? 'bg-blue-500/15 text-blue-400 border border-blue-500/25' : 'bg-blue-50 text-blue-600 border border-blue-200'
                }`}>
                  <Code2 className="w-5 h-5" />
                </div>
                <p className={`text-sm font-semibold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                  Fresh project workspace ready
                </p>
                <p className={`text-xs mt-1 max-w-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Describe an app, multi-file script, or SQL schema, or attach source files or a ZIP archive.
                </p>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={`coding-msg-${msg.id}-${idx}`}
                  className={`flex flex-col gap-2 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-xl flex items-center justify-center shadow-sm ${
                      msg.role === 'user'
                        ? 'bg-blue-600 overflow-hidden'
                        : (isDark ? 'bg-blue-500/20 border border-blue-400/30' : 'bg-blue-100 border border-blue-200')
                    }`}>
                      {msg.role === 'user' ? (
                        firebaseUser?.photoURL ? (
                          <img src={firebaseUser.photoURL} alt="User" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-[10px] font-bold text-white">{firebaseUser?.displayName?.charAt(0) || 'G'}</span>
                        )
                      ) : (
                        <div className="w-4 h-4 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-[9px]">
                          B
                        </div>
                      )}
                    </div>
                    <span className={`text-[10px] font-bold uppercase tracking-widest ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}>
                      {msg.role === 'user' ? (firebaseUser?.displayName || 'You') : 'B-Box AI'}
                    </span>
                  </div>

                  <div className={`max-w-full text-[13.5px] leading-relaxed rounded-2xl chat-bubble ${
                    msg.role === 'user'
                      ? (isGlass ? 'glass-btn-primary px-4 py-3 text-white' : 'bg-blue-600 px-4 py-3 text-white shadow-md')
                      : (isGlass
                          ? `glass-subtle px-4 py-3 ${isDark ? 'text-slate-100' : 'text-slate-800'} ${msg.isStreaming ? 'glass-responding-glow' : ''}`
                          : (isDark ? 'text-slate-200 px-1' : 'text-slate-800 px-1'))
                  }`}>
                    {msg.role === 'user' ? (
                      <div className="flex flex-col gap-2">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2 mb-1">
                            {msg.attachments.filter((a: any) => a.type === 'image').map((img: any, imgIdx: number) => (
                              <div
                                key={`coding-img-${msg.id}-${img.id || imgIdx}-${imgIdx}`}
                                className="relative rounded-xl overflow-hidden border border-white/20 bg-black/20 cursor-pointer max-w-[200px]"
                                onClick={() => img.previewUrl && onPreviewImage?.(img.previewUrl)}
                              >
                                <img
                                  src={img.previewUrl}
                                  alt={img.name || 'Sent Image'}
                                  className="max-h-40 max-w-full rounded-xl object-contain"
                                />
                              </div>
                            ))}
                            {msg.attachments.filter((a: any) => a.type !== 'image').map((file: any, fileIdx: number) => (
                              <div key={`coding-file-${msg.id}-${file.id || fileIdx}-${fileIdx}`} className="flex items-center gap-2 bg-white/15 border border-white/25 px-3 py-1.5 rounded-xl text-xs font-semibold text-white max-w-[200px]">
                                <FileText className="w-4 h-4 text-sky-200 shrink-0" />
                                <span className="truncate">{file.name || 'file'}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed break-words">{msg.content}</p>
                      </div>
                    ) : (
                      msg.interactiveUIState === 'suggestion' ? (
                        <InteractiveSuggestionCard
                          theme={theme}
                          uiStyle={uiStyle}
                          topic={msg.interactiveOpportunityTopic}
                          onAccept={() => onAcceptInteractiveSuggestion?.(msg.interactiveOpportunityTopic || (idx > 0 ? messages[idx - 1]?.content : ''))}
                          onDecline={() => onDeclineInteractiveSuggestion?.(msg.id)}
                        />
                      ) : msg.interactiveUIState === 'generating' ? (
                        <InteractiveGenerationPlaceholder
                          theme={theme}
                          uiStyle={uiStyle}
                          topic={msg.interactiveOpportunityTopic}
                        />
                      ) : msg.isThinking ? (
                        <SmartThinkingPlaceholder
                          mode="coding"
                          userPrompt={idx > 0 ? messages[idx - 1]?.content : ''}
                          theme={theme}
                          uiStyle={uiStyle}
                        />
                      ) : (
                        <>
                          {renderModelChatMessage(msg.content, msg.isStreaming || false)}
                          {!msg.isStreaming && onRegenerate && (msg.isError || (msg.content && msg.content.length > 0)) && (
                            <div className="mt-2.5 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onRegenerate(idx)}
                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                                  msg.isError
                                    ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25'
                                    : (isGlass ? 'glass-btn-grey' : (isDark ? 'bg-slate-800/80 text-slate-300 border border-slate-700 hover:bg-slate-700' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'))
                                }`}
                                title={msg.isError ? 'Retry failed request' : 'Regenerate response'}
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>{msg.isError ? 'Retry' : 'Regenerate'}</span>
                              </button>
                            </div>
                          )}
                        </>
                      )
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Unified Compact Horizontal Liquid Glass Composer */}
          <div className="px-3 pb-3 pt-1.5 shrink-0">
            {attachments && attachments.length > 0 && (
              <div className={`flex flex-wrap gap-2 px-2 py-2 mb-2 rounded-2xl ${
                isGlass ? 'glass-subtle' : (isDark ? 'bg-[#0d1017] border border-slate-800' : 'bg-slate-100 border border-slate-200')
              }`}>
                <AnimatePresence>
                  {attachments.map((att, attIdx) => (
                    <motion.div
                      key={`coding-att-${att.id || attIdx}`}
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.16 }}
                      className={`flex items-center gap-2 px-2.5 py-1 rounded-xl text-xs ${
                        isGlass ? 'glass-btn-grey' : (isDark ? 'bg-slate-800 text-slate-200' : 'bg-white border border-slate-200 text-slate-800')
                      }`}
                    >
                      {att.type === 'image' && att.previewUrl ? (
                        <img src={att.previewUrl} alt="Upload" className="w-5 h-5 rounded object-cover" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      )}
                      <span className="max-w-[110px] truncate font-medium">{att.name || 'file'}</span>
                      <button
                        type="button"
                        onClick={() => onRemoveAttachment?.(att.id)}
                        className="p-0.5 hover:text-rose-500 cursor-pointer"
                        title="Remove attachment"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}

            <div
              {...(isGlass ? composerGlow.wrapperProps : {})}
              className="relative group search-glow-wrapper rounded-2xl"
            >
              {isGlass && <div className="search-glow-backdrop rounded-2xl" />}
              <div
                className={`relative z-10 flex items-center gap-1.5 px-2.5 py-2 rounded-2xl transition-all ${
                  isGlass
                    ? 'glass-input search-glow-surface'
                    : (isDark
                        ? 'bg-[#0d1017] border border-slate-800 focus-within:border-blue-500/60 shadow-lg'
                        : 'bg-slate-100 border border-slate-200 focus-within:border-blue-500/60 shadow-sm')
                }`}
              >
                <button
                  type="button"
                  onClick={onAttach}
                  className={`p-2 rounded-xl shrink-0 transition-all cursor-pointer ${
                    isGlass
                      ? 'glass-btn-grey'
                      : (isDark ? 'text-slate-300 hover:text-white hover:bg-slate-800' : 'text-slate-600 hover:text-slate-900 hover:bg-white')
                  }`}
                  title="Attach Code / File / ZIP"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onVoiceInput}
                  className={`p-2 rounded-xl shrink-0 transition-all cursor-pointer ${
                    isListening
                      ? 'text-red-500 bg-red-500/15'
                      : isGlass
                      ? 'glass-btn-grey'
                      : (isDark ? 'text-slate-300 hover:text-white hover:bg-slate-800' : 'text-slate-600 hover:text-slate-900 hover:bg-white')
                  }`}
                  title="Voice Input"
                >
                  <Mic className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onLiveChat}
                  className={`p-2 rounded-xl shrink-0 transition-all cursor-pointer ${
                    isGlass
                      ? 'glass-btn-grey'
                      : (isDark ? 'text-slate-300 hover:text-white hover:bg-slate-800' : 'text-slate-600 hover:text-slate-900 hover:bg-white')
                  }`}
                  title="Live Voice Mode"
                >
                  <AudioLines className="w-4 h-4" />
                </button>

                <textarea
                  ref={composerInputRef}
                  value={inputValue}
                  onChange={(e) => {
                    onInputChange(e.target.value);
                    if (isGlass) composerGlow.triggerTypingGlow(e.currentTarget, e.target.value.length);
                  }}
                  onFocus={isGlass ? composerGlow.inputProps.onFocus : undefined}
                  onBlur={isGlass ? composerGlow.inputProps.onBlur : undefined}
                  onKeyUp={isGlass ? composerGlow.inputProps.onKeyUp : undefined}
                  onClick={isGlass ? composerGlow.inputProps.onClick : undefined}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (hasSubmittableInput) onSendMessage();
                    }
                  }}
                  placeholder="Ask B-Box AI about code..."
                  rows={1}
                  className={`flex-1 min-w-0 bg-transparent text-sm leading-6 outline-none resize-none px-1.5 py-0.5 max-h-24 custom-scrollbar ${
                    isDark ? 'text-slate-100 placeholder-slate-400' : 'text-slate-900 placeholder-slate-500'
                  }`}
                />

                {hasSubmittableInput && (
                  <button
                    type="button"
                    onClick={() => onSendMessage()}
                    className={`p-2 rounded-xl shrink-0 transition-all active:scale-95 cursor-pointer ${
                      isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md'
                    }`}
                    title="Send Message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="w-full text-center mt-1.5">
              <span className={`text-[10px] font-medium ${isDark ? 'text-slate-400/75' : 'text-slate-500'}`}>
                B-Box AI can make mistakes. Double-check important code.
              </span>
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: Floating Code Workspace & Multi-File Editor */}
        <section
          aria-label="Code Workspace"
          className={`flex-1 min-w-0 min-h-0 rounded-[26px] flex flex-col overflow-hidden ${
            isGlass
              ? 'glass-surface'
              : (isDark ? 'bg-[#080a0f] border border-slate-800' : 'bg-white border border-slate-200 shadow-sm')
          }`}
        >
          {/* Rounded Liquid Glass Project / Session Tab Bar + Run Code + Export */}
          <div className={`px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0 ${
            isDark ? 'border-white/10' : 'border-slate-200/80'
          }`}>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1 pr-2">
              {(!activeSessionId || !sessions.some(s => s.id === activeSessionId)) && (
                <div
                  className={`h-8 flex items-center px-3 gap-2 rounded-xl shrink-0 select-none ${
                    isGlass
                      ? (isDark ? 'glass-btn-primary text-white' : 'glass-btn-primary text-white')
                      : 'bg-blue-600 text-white shadow-sm'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[11px] font-semibold truncate max-w-[130px]">
                    New Project
                  </span>
                </div>
              )}

              {sessions.map((sess) => {
                const isSelected = activeSessionId === sess.id;
                const isConfirmDelete = pendingDeleteSessionId === sess.id;
                return (
                  <div
                    key={sess.id}
                    onClick={() => {
                      setPendingDeleteSessionId(null);
                      onSelectSession(sess.id);
                    }}
                    className={`h-8 flex items-center px-3 gap-2 rounded-xl cursor-pointer transition-all shrink-0 group ${
                      isSelected
                        ? (isGlass
                            ? 'glass-btn-primary text-white'
                            : 'bg-blue-600 text-white shadow-sm')
                        : (isGlass
                            ? 'glass-btn-grey'
                            : (isDark ? 'bg-[#111520] text-slate-300 hover:bg-slate-800 border border-slate-800' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'))
                    }`}
                  >
                    <span className="text-[11px] font-semibold truncate max-w-[130px]">
                      {sess.title || 'Code Project'}
                    </span>
                    {onDeleteSession && (
                      isConfirmDelete ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteSessionId(null);
                            onDeleteSession(sess.id);
                          }}
                          className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold uppercase cursor-pointer"
                          title="Confirm remove project"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteSessionId(sess.id);
                            setTimeout(() => {
                              setPendingDeleteSessionId(cur => (cur === sess.id ? null : cur));
                            }, 3000);
                          }}
                          className="p-0.5 rounded-md opacity-70 hover:opacity-100 hover:bg-black/15 transition-all cursor-pointer"
                          title="Remove project"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={handleCreateFreshProject}
                className={`h-8 w-8 flex items-center justify-center rounded-xl shrink-0 transition-all cursor-pointer ${
                  isGlass
                    ? 'glass-btn-grey'
                    : (isDark ? 'bg-[#111520] border border-slate-800 text-slate-300 hover:text-white' : 'bg-slate-100 border border-slate-200 text-slate-600 hover:text-blue-700')
                }`}
                title="Create Fresh Project"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Right Action Cluster: Export + Single Primary Run Code */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowExportMenu(v => !v)}
                  disabled={!effectiveCode.trim() && projectFiles.length === 0}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all disabled:opacity-40 cursor-pointer ${
                    isGlass
                      ? 'glass-btn-grey'
                      : (isDark ? 'bg-[#111520] border border-slate-800 text-slate-200 hover:bg-slate-800' : 'bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200')
                  }`}
                  title="Export file or project ZIP"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Export</span>
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>

                <AnimatePresence>
                  {showExportMenu && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.15 }}
                      className={`absolute right-0 mt-2 w-52 rounded-2xl p-2 z-50 ${
                        isGlass
                          ? 'glass-panel-elevated'
                          : (isDark ? 'bg-[#0b0e15] border border-slate-800 shadow-2xl' : 'bg-white border border-slate-200 shadow-xl')
                      }`}
                    >
                      <button
                        type="button"
                        onClick={handleExportSingleFile}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                          isDark ? 'text-slate-200 hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <FileCode2 className="w-3.5 h-3.5 text-blue-400" />
                          Download Active File
                        </span>
                        {exportFeedback === 'file' && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                      </button>
                      <button
                        type="button"
                        onClick={handleExportZipArchive}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer mt-0.5 ${
                          isDark ? 'text-slate-200 hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <FolderArchive className="w-3.5 h-3.5 text-cyan-400" />
                          Download Project (.zip)
                        </span>
                        {exportFeedback === 'zip' && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                id="code-assistant-render-button"
                type="button"
                onClick={handleOpenRenderUI}
                disabled={!hasExecutableCode}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all active:scale-95 cursor-pointer disabled:opacity-40 ${
                  isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Run Code
              </button>
            </div>
          </div>

          {/* Multi-File Switcher Strip (displays exact uploaded or generated files) */}
          {projectFiles.length > 0 && (
            <div className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 shrink-0 ${
              isDark ? 'border-white/10 bg-black/25' : 'border-slate-200/70 bg-slate-50/70'
            }`}>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {projectFiles.map((file) => {
                  const isCurrent = activeFileObj?.path === file.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => onSelectFile?.(file.path)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono transition-all shrink-0 cursor-pointer ${
                        isCurrent
                          ? (isDark
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-400/40'
                              : 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold')
                          : (isDark
                              ? 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white')
                      }`}
                    >
                      <span>{file.path}</span>
                      {file.isUploaded && (
                        <span className="text-[9px] uppercase px-1 rounded bg-emerald-500/15 text-emerald-400">
                          File
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {effectiveCode && (
                <button
                  type="button"
                  onClick={handleCopyActiveCode}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold shrink-0 cursor-pointer ${
                    isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                  }`}
                  title="Copy active file"
                >
                  {copiedCode ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>
          )}

          {/* Code Editor Surface (NO duplicate floating play button inside editor, NO guest lock overlay) */}
          <div className="flex-1 flex min-h-0 overflow-hidden relative">
            <div
              ref={lineGutterRef}
              className={`w-12 border-r flex flex-col items-end pr-2.5 py-5 text-[11px] font-mono select-none shrink-0 overflow-hidden ${
                isDark ? 'bg-black/25 border-white/10 text-slate-500' : 'bg-slate-50/80 border-slate-200/80 text-slate-400'
              }`}
            >
              {Array.from({ length: lineCount }, (_, i) => (
                <div key={`editor-line-${i}`} className="h-6 leading-6 shrink-0">
                  {i + 1}
                </div>
              ))}
            </div>

            <div className="flex-1 min-w-0 min-h-0 relative">
              {!effectiveCode ? (
                <div className="w-full h-full flex flex-col items-center justify-center select-none p-8 text-center">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-3 shadow-md ${
                    isDark ? 'bg-blue-500/15 border border-blue-500/25 text-blue-400' : 'bg-blue-50 border border-blue-200 text-blue-600'
                  }`}>
                    <Code2 className="w-7 h-7 stroke-[1.75]" />
                  </div>
                  <h3 className={`text-sm font-semibold tracking-wide ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                    Your code will appear here.
                  </h3>
                  <p className={`text-xs mt-1 max-w-sm font-sans leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Ask B-Box AI to build a single-file or multi-file project, or attach files / ZIP archives to inspect and run.
                  </p>
                </div>
              ) : (
                <textarea
                  ref={editorTextareaRef}
                  onScroll={handleEditorScroll}
                  className={`w-full h-full px-5 py-5 bg-transparent text-[13px] leading-6 font-mono outline-none resize-none custom-scrollbar whitespace-pre ${
                    isDark ? 'text-slate-100' : 'text-slate-800'
                  }`}
                  spellCheck={false}
                  value={effectiveCode}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (onUpdateFileContent) {
                      onUpdateFileContent(activeFileObj?.path || activeFilePath, nextVal);
                    } else if (onCodeChange) {
                      onCodeChange(nextVal);
                    }
                  }}
                />
              )}
            </div>
          </div>

          {/* Bottom Status Bar */}
          <div className={`h-9 border-t flex items-center justify-between px-4 shrink-0 select-none ${
            isDark ? 'border-white/10 bg-black/25' : 'border-slate-200/80 bg-slate-50/70'
          }`}>
            <div className="flex items-center gap-4 min-w-0">
              <div className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider truncate ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                <Terminal className="w-3.5 h-3.5 shrink-0 text-blue-400" />
                <span>
                  {effectiveCode ? `${detectedCodeType.language} • ${detectedCodeType.runnerLabel}` : 'Environment: Ready'}
                </span>
              </div>
              {projectFiles.length > 0 && (
                <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {projectFiles.length} {projectFiles.length === 1 ? 'file' : 'files'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {effectiveCode ? `${effectiveCode.split('\n').length} lines` : 'Empty Buffer'}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Sandboxed Code Runner, Adaptive Preview & Export Modal */}
      {showRenderUI && (
        <RenderUI
          onBack={handleCloseRenderUI}
          editorContent={effectiveCode}
          projectFiles={projectFiles}
          activeFilePath={activeFileObj?.path || activeFilePath}
          projectTitle={sessions.find(s => s.id === activeSessionId)?.title || 'bbox-project'}
          onCodeFixed={handleFixApplied}
          theme={theme}
          uiStyle={uiStyle}
        />
      )}
    </motion.div>
  );
});

export default CodingAssistant;
