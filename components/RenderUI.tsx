import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Upload,
  Smartphone,
  Tablet as TabletIcon,
  Monitor,
  RotateCw,
  Maximize2,
  Minimize2,
  Play,
  Square,
  ChevronDown,
  Sparkles,
  Code2,
  Terminal,
  Check,
  AlertTriangle,
  Copy,
  CheckCheck,
  Trash2,
  FolderArchive,
  FileCode2,
  Database,
  ZoomIn,
  ZoomOut,
  Volume2,
  Pause
} from 'lucide-react';
import {
  codeRunnerService,
  CodeTypeInfo,
  ExecutionLog,
  ExecutionResult,
  SqlResultTable
} from '../services/codeRunnerService';
import { geminiService } from '../services/geminiService';
import { ProjectFile } from '../types';

interface RenderUIProps {
  onBack: () => void;
  editorContent: string;
  projectFiles?: ProjectFile[];
  activeFilePath?: string | null;
  projectTitle?: string;
  onCodeFixed?: (newCode: string, explanation: string) => void;
  theme?: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
}

type DeviceMode = 'mobile' | 'tablet' | 'desktop';
type ViewTab = 'preview' | 'terminal';

const EMPTY_PROJECT_FILES: ProjectFile[] = [];

export const RenderUI: React.FC<RenderUIProps> = ({
  onBack,
  editorContent,
  projectFiles = EMPTY_PROJECT_FILES,
  activeFilePath = null,
  projectTitle = 'bbox-project',
  onCodeFixed,
  theme = 'dark',
  uiStyle = 'glass'
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  const [currentCode, setCurrentCode] = useState(editorContent);
  const [runNonce, setRunNonce] = useState(0);
  const executionRunIdRef = useRef(0);
  const fallbackReadyTimerRef = useRef<number | null>(null);

  const initialTarget = codeRunnerService.resolveProjectExecutionTarget(
    editorContent,
    activeFilePath,
    projectFiles
  );

  const [codeType, setCodeType] = useState<CodeTypeInfo>(initialTarget.detected);
  const [activeTab, setActiveTab] = useState<ViewTab>(() => {
    return initialTarget.detected.isWebPreview || initialTarget.detected.previewFormat !== 'terminal'
      ? 'preview'
      : 'terminal';
  });

  const [deviceMode, setDeviceMode] = useState<DeviceMode>('desktop');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [isFixing, setIsFixing] = useState(false);
  const [copiedLog, setCopiedLog] = useState(false);

  // Execution & Diagnostics States
  const [logs, setLogs] = useState<ExecutionLog[]>([]);
  const [sqlTables, setSqlTables] = useState<SqlResultTable[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [, setExecutionResult] = useState<ExecutionResult | null>(null);
  const [previewSrcDoc, setPreviewSrcDoc] = useState<string>('');

  // Media Player / Image Viewer States
  const [imageZoom, setImageZoom] = useState(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioVolume, setAudioVolume] = useState(0.85);

  // Export dropdown state
  const [showExport, setShowExport] = useState(false);
  const [exportedFormat, setExportedFormat] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setCurrentCode(prev => (prev === editorContent ? prev : editorContent));
    const resolved = codeRunnerService.resolveProjectExecutionTarget(
      editorContent,
      activeFilePath,
      projectFiles
    );
    const nextDetected = resolved.detected;
    setCodeType(prev => {
      if (
        prev.type === nextDetected.type &&
        prev.language === nextDetected.language &&
        prev.runnerLabel === nextDetected.runnerLabel &&
        prev.isWebPreview === nextDetected.isWebPreview &&
        prev.previewFormat === nextDetected.previewFormat &&
        prev.defaultExtension === nextDetected.defaultExtension
      ) {
        return prev;
      }
      return nextDetected;
    });
    const nextTab: ViewTab = (nextDetected.isWebPreview || nextDetected.previewFormat !== 'terminal')
      ? 'preview'
      : 'terminal';
    setActiveTab(prev => (prev === nextTab ? prev : nextTab));
  }, [editorContent, activeFilePath, projectFiles]);

  // Console Bridge from sandboxed iframe (strictly scoped to our iframe instance)
  useEffect(() => {
    const handleWindowMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'object') return;
      if (iframeRef.current?.contentWindow && event.source && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      if (event.data.type === 'BBOX_RUNNER_LOG') {
        setLogs(prev => [
          ...prev,
          { type: event.data.logType || 'log', message: event.data.message || '', timestamp: Date.now() }
        ]);
      } else if (event.data.type === 'BBOX_RUNNER_ERROR') {
        const errMsg = event.data.message || 'Runtime error in sandbox preview';
        setErrorMessage(errMsg);
        setLogs(prev => [
          ...prev,
          {
            type: 'error',
            message: `Uncaught Exception: ${errMsg} (line: ${event.data.lineno || 'N/A'})`,
            timestamp: Date.now()
          }
        ]);
        setIsRunning(false);
      } else if (event.data.type === 'BBOX_RUNNER_READY') {
        if (fallbackReadyTimerRef.current !== null) {
          window.clearTimeout(fallbackReadyTimerRef.current);
          fallbackReadyTimerRef.current = null;
        }
        setIsRunning(false);
      }
    };
    window.addEventListener('message', handleWindowMessage);
    return () => window.removeEventListener('message', handleWindowMessage);
  }, []);

  const handleStopExecution = () => {
    executionRunIdRef.current += 1;
    if (fallbackReadyTimerRef.current !== null) {
      window.clearTimeout(fallbackReadyTimerRef.current);
      fallbackReadyTimerRef.current = null;
    }
    codeRunnerService.abortExecution();
    setIsRunning(false);
    setLogs(prev => [
      ...prev,
      { type: 'warn', message: 'Execution stopped by user.', timestamp: Date.now() }
    ]);
  };

  // Explicit Execution Handler (single-click reliable, bundles multi-file workspaces automatically)
  const runCodeExecution = async (codeOverride?: string) => {
    const codeToRun = codeOverride !== undefined ? codeOverride : currentCode;
    const runId = ++executionRunIdRef.current;

    if (fallbackReadyTimerRef.current !== null) {
      window.clearTimeout(fallbackReadyTimerRef.current);
      fallbackReadyTimerRef.current = null;
    }
    codeRunnerService.abortExecution();

    const resolved = codeRunnerService.resolveProjectExecutionTarget(
      codeToRun,
      activeFilePath,
      projectFiles
    );

    if (!resolved.code || !resolved.code.trim()) {
      setLogs([{ type: 'error', message: 'No source code available to execute.', timestamp: Date.now() }]);
      setIsRunning(false);
      return;
    }

    setIsRunning(true);
    setHasRun(true);
    setErrorMessage(null);
    setLogs([]);
    setSqlTables([]);
    setExecutionResult(null);
    setCodeType(resolved.detected);

    const detected = resolved.detected;

    if (detected.previewFormat === 'image' || detected.previewFormat === 'video' || detected.previewFormat === 'audio') {
      setActiveTab('preview');
      setLogs([
        { type: 'system', message: `Loaded ${detected.language} preview.`, timestamp: Date.now() }
      ]);
      setIsRunning(false);
      return;
    }

    const staticError = codeRunnerService.detectStaticSyntaxErrors(resolved.code, detected.type);
    if (staticError) {
      setErrorMessage(staticError);
      setLogs([{ type: 'error', message: staticError, timestamp: Date.now() }]);
      setIsRunning(false);
      return;
    }

    try {
      if (detected.isWebPreview) {
        const htmlDoc = codeRunnerService.generateWebPreviewDocument(
          resolved.code,
          detected.type,
          resolved.files
        );
        if (executionRunIdRef.current !== runId) return;
        setRunNonce(n => n + 1);
        setPreviewSrcDoc(htmlDoc);
        setActiveTab('preview');
        setLogs([
          {
            type: 'system',
            message: `Sandbox initialized: ${detected.language}${
              resolved.files.length > 1
                ? ` (${resolved.files.length} project files bundled via ${resolved.filePath || 'entry'})`
                : ''
            }`,
            timestamp: Date.now()
          },
          { type: 'system', message: 'Sandboxed DOM mounted cleanly.', timestamp: Date.now() }
        ]);
        // Safety timeout in case iframe onload or BBOX_RUNNER_READY is delayed by external CDN scripts
        fallbackReadyTimerRef.current = window.setTimeout(() => {
          if (executionRunIdRef.current === runId) {
            setIsRunning(false);
          }
        }, 2500);
      } else if (detected.type === 'javascript' || detected.type === 'typescript') {
        setActiveTab('terminal');
        const result = await codeRunnerService.executeJavaScript(resolved.code);
        if (executionRunIdRef.current !== runId) return;
        setExecutionResult(result);
        setLogs(result.logs);
        if (!result.success && result.error) {
          setErrorMessage(result.error);
        }
        setIsRunning(false);
      } else if (detected.type === 'python') {
        setActiveTab('terminal');
        const result = await codeRunnerService.executePython(resolved.code);
        if (executionRunIdRef.current !== runId) return;
        setExecutionResult(result);
        setLogs(result.logs);
        if (!result.success && result.error) {
          setErrorMessage(result.error);
        }
        setIsRunning(false);
      } else if (detected.type === 'sql') {
        setActiveTab('terminal');
        const result = codeRunnerService.executeSql(resolved.code);
        if (executionRunIdRef.current !== runId) return;
        setExecutionResult(result);
        setLogs(result.logs);
        if (result.sqlTables && result.sqlTables.length > 0) {
          setSqlTables(result.sqlTables);
        }
        if (!result.success && result.error) {
          setErrorMessage(result.error);
        }
        setIsRunning(false);
      } else if (detected.type === 'json') {
        setActiveTab('terminal');
        const result = codeRunnerService.executeJsonValidation(resolved.code);
        if (executionRunIdRef.current !== runId) return;
        setExecutionResult(result);
        setLogs(result.logs);
        if (!result.success && result.error) {
          setErrorMessage(result.error);
        }
        setIsRunning(false);
      } else {
        setActiveTab('terminal');
        const result = codeRunnerService.validateNativeRuntime(resolved.code, detected);
        if (executionRunIdRef.current !== runId) return;
        setExecutionResult(result);
        setLogs(result.logs);
        setIsRunning(false);
      }
    } catch (err: any) {
      if (executionRunIdRef.current !== runId) return;
      const msg = err?.message || String(err);
      setErrorMessage(msg);
      setLogs(prev => [...prev, { type: 'error', message: `Execution Error: ${msg}`, timestamp: Date.now() }]);
      setIsRunning(false);
    }
  };

  // Run immediately on first mount when opened via user clicking Run Code
  useEffect(() => {
    if (!hasRun && ((editorContent && editorContent.trim()) || projectFiles.length > 0)) {
      void runCodeExecution(editorContent);
    }
    return () => {
      if (fallbackReadyTimerRef.current !== null) {
        window.clearTimeout(fallbackReadyTimerRef.current);
      }
      codeRunnerService.abortExecution();
    };
  }, []);

  const handleFixCode = async () => {
    if (!errorMessage || isFixing) return;
    setIsFixing(true);
    try {
      setLogs(prev => [
        ...prev,
        { type: 'system', message: 'Analyzing issue with B-Box code repair...', timestamp: Date.now() }
      ]);
      const fixResult = await geminiService.fixCode(currentCode, errorMessage, codeType.language);
      if (fixResult.fixedCode) {
        setCurrentCode(fixResult.fixedCode);
        setErrorMessage(null);
        onCodeFixed?.(fixResult.fixedCode, fixResult.explanation);
        setLogs(prev => [
          ...prev,
          { type: 'system', message: `Fix applied: ${fixResult.explanation}`, timestamp: Date.now() }
        ]);
        await runCodeExecution(fixResult.fixedCode);
      }
    } catch (fixErr: any) {
      setLogs(prev => [
        ...prev,
        { type: 'error', message: `Failed to auto-fix code: ${fixErr?.message || fixErr}`, timestamp: Date.now() }
      ]);
    } finally {
      setIsFixing(false);
    }
  };

  const handleDownload = async (mode: 'SOURCE' | 'ZIP' | 'LOGS') => {
    setExportError(null);
    try {
      if (mode === 'ZIP') {
        const filesToArchive: ProjectFile[] = projectFiles.length > 0
          ? projectFiles
          : [{
              path: activeFilePath || `main.${codeType.defaultExtension || 'txt'}`,
              name: activeFilePath?.split('/').pop() || `main.${codeType.defaultExtension || 'txt'}`,
              language: codeType.language,
              content: currentCode
            }];
        if (filesToArchive.length === 0 || !filesToArchive.some(f => f.content.trim())) {
          setExportError('Nothing available to package into ZIP.');
          return;
        }
        setExportedFormat('ZIP');
        await codeRunnerService.exportProjectArchive(filesToArchive, projectTitle);
      } else if (mode === 'LOGS') {
        const logText = logs
          .map(l => `[${new Date(l.timestamp).toLocaleTimeString()}] [${l.type.toUpperCase()}] ${l.message}`)
          .join('\n');
        setExportedFormat('LOGS');
        codeRunnerService.exportSingleFile(logText || 'No execution logs recorded.', 'execution_logs.txt', 'text/plain');
      } else {
        if (!currentCode.trim()) {
          setExportError('No source file content to export.');
          return;
        }
        const filename = activeFilePath?.split('/').pop() || `main.${codeType.defaultExtension || 'txt'}`;
        setExportedFormat('SOURCE');
        codeRunnerService.exportSingleFile(currentCode, filename);
      }
      setTimeout(() => {
        setExportedFormat(null);
        setShowExport(false);
      }, 1100);
    } catch (err: any) {
      setExportError(err?.message || 'Export failed.');
    }
  };

  const copyLogsToClipboard = () => {
    const text = logs.map(l => `[${l.type.toUpperCase()}] ${l.message}`).join('\n');
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedLog(true);
    setTimeout(() => setCopiedLog(false), 1800);
  };

  const toggleAudioPlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().then(() => setIsAudioPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setIsAudioPlaying(false);
    }
  };

  const showPreviewTab = codeType.isWebPreview || codeType.previewFormat === 'image' || codeType.previewFormat === 'video' || codeType.previewFormat === 'audio';

  return (
      <motion.div
        key="bbox-render-ui-root"
        initial={{ opacity: 0, scale: 0.985 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.985 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        id="bbox-render-ui-container"
        className={`fixed inset-0 z-50 flex flex-col p-3 sm:p-4 overflow-hidden select-none backdrop-blur-lg ${
          isGlass
            ? (isDark ? 'bg-black/84 text-white' : 'bg-[#eef4ff]/90 text-slate-900')
            : (isDark ? 'bg-black text-white' : 'bg-slate-50 text-slate-900')
        }`}
      >
        {/* Top Bar (Hidden cleanly during Fullscreen to maximize preview space) */}
        {!isFullscreen && (
          <>
            <div className={`flex items-center justify-between pb-3 border-b shrink-0 ${
              isDark ? 'border-white/10' : 'border-slate-200/80'
            }`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  isDark ? 'bg-blue-500/20 border border-blue-400/30 text-blue-400' : 'bg-blue-50 border border-blue-200 text-blue-700'
                }`}>
                  <Code2 className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`text-xs sm:text-sm font-semibold uppercase tracking-[0.18em] truncate ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                    Execution &amp; Preview
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                    isDark ? 'bg-blue-500/15 border border-blue-500/30 text-blue-300' : 'bg-blue-50 border border-blue-200 text-blue-700'
                  }`}>
                    {codeType.language}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                {isRunning && (
                  <button
                    type="button"
                    onClick={handleStopExecution}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold uppercase tracking-wider transition-all active:scale-95 cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-white" />
                    <span>Stop</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => runCodeExecution()}
                  disabled={isFixing}
                  className={`flex items-center gap-2 px-4 sm:px-5 py-2 font-sans text-xs font-bold rounded-xl transition-all active:scale-95 uppercase tracking-wider disabled:opacity-50 cursor-pointer ${
                    isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md'
                  }`}
                >
                  <Play className={`w-3.5 h-3.5 fill-white ${isRunning ? 'animate-pulse' : ''}`} />
                  <span>{isRunning ? 'Re-Run' : 'Run Code'}</span>
                </button>

                {/* Export Dropdown */}
                <div className="relative">
                  <button
                    id="render-export-trigger"
                    type="button"
                    onClick={() => setShowExport(v => !v)}
                    className={`flex items-center gap-1.5 px-3.5 py-2 font-sans text-xs font-bold rounded-xl transition-all active:scale-95 uppercase tracking-wider cursor-pointer ${
                      isGlass ? 'glass-btn-grey' : (isDark ? 'bg-[#0d0f15] hover:bg-white/10 text-slate-200 border border-white/10' : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200')
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 opacity-80" />
                    <span className="hidden sm:inline">Export</span>
                    <ChevronDown className={`w-3.5 h-3.5 opacity-80 transition-transform ${showExport ? 'rotate-180' : ''}`} />
                  </button>

                  <AnimatePresence>
                    {showExport && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.96 }}
                        transition={{ duration: 0.15 }}
                        className={`absolute right-0 mt-2 w-56 rounded-2xl p-2 z-50 ${
                          isGlass
                            ? 'glass-panel-elevated'
                            : (isDark ? 'bg-[#080a0f] border border-white/10 shadow-2xl' : 'bg-white border border-slate-200 shadow-xl')
                        }`}
                      >
                        <p className={`text-[9px] font-bold uppercase tracking-widest px-2.5 pb-1.5 border-b ${
                          isDark ? 'text-slate-400 border-white/10' : 'text-slate-500 border-slate-200'
                        }`}>
                          Export Workspace
                        </p>
                        <div className="mt-1.5 space-y-1">
                          <button
                            type="button"
                            onClick={() => handleDownload('SOURCE')}
                            className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl cursor-pointer ${
                              isDark ? 'text-slate-200 hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <FileCode2 className="w-3.5 h-3.5 text-blue-400" />
                              Active File
                            </span>
                            {exportedFormat === 'SOURCE' && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownload('ZIP')}
                            className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl cursor-pointer ${
                              isDark ? 'text-slate-200 hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <FolderArchive className="w-3.5 h-3.5 text-cyan-400" />
                              Project Archive (.zip)
                            </span>
                            {exportedFormat === 'ZIP' && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownload('LOGS')}
                            className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl cursor-pointer ${
                              isDark ? 'text-slate-200 hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <Terminal className="w-3.5 h-3.5 text-slate-400" />
                              Execution Logs
                            </span>
                            {exportedFormat === 'LOGS' && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                          </button>
                        </div>
                        {exportError && (
                          <p className="text-[10px] text-rose-500 px-2.5 pt-1.5">{exportError}</p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Sub-bar: Back + Adaptive View Tabs + Status Pill */}
            <div className="flex items-center justify-between pt-2.5 pb-2.5 shrink-0 gap-2">
              <button
                id="render-back-button"
                type="button"
                onClick={onBack}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl transition-all active:scale-95 uppercase tracking-wider cursor-pointer ${
                  isGlass ? 'glass-btn-grey' : (isDark ? 'bg-[#0d0f15] hover:bg-white/10 border border-white/10 text-slate-300' : 'bg-white hover:bg-slate-100 border border-slate-200 text-slate-700')
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <div className={`flex items-center gap-1 p-1 rounded-2xl ${
                isGlass ? 'glass-surface' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-white border border-slate-200')
              }`}>
                {showPreviewTab && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('preview')}
                    className={`px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer ${
                      activeTab === 'preview'
                        ? (isGlass ? 'glass-btn-primary' : (isDark ? 'bg-white/10 text-blue-400' : 'bg-blue-50 text-blue-700'))
                        : (isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900')
                    }`}
                  >
                    Live Preview
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('terminal')}
                  className={`px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'terminal'
                      ? (isGlass ? 'glass-btn-primary' : (isDark ? 'bg-white/10 text-blue-400' : 'bg-blue-50 text-blue-700'))
                      : (isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900')
                  }`}
                >
                  {codeType.type === 'sql' ? <Database className="w-3.5 h-3.5" /> : <Terminal className="w-3.5 h-3.5" />}
                  <span>{codeType.type === 'sql' ? 'SQL Output' : 'Console'}</span>
                  {logs.some(l => l.type === 'error') && (
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  )}
                </button>
              </div>

              <div className="hidden sm:block text-right">
                <span className={`text-[10px] px-3 py-1 rounded-full font-bold uppercase tracking-wider ${
                  errorMessage
                    ? 'bg-red-500/15 border border-red-500/30 text-red-500'
                    : 'bg-emerald-500/15 border border-emerald-500/25 text-emerald-500'
                }`}>
                  {errorMessage ? 'ERROR DETECTED' : 'SANDBOX READY'}
                </span>
              </div>
            </div>
          </>
        )}

        {/* Error Diagnostic & Fix Banner */}
        <AnimatePresence>
          {errorMessage && !isFullscreen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className={`mb-2.5 p-3.5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shrink-0 ${
                isDark ? 'bg-red-950/60 border border-red-500/40' : 'bg-red-50 border border-red-200'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <div className="flex flex-col min-w-0">
                  <span className={`text-xs font-bold ${isDark ? 'text-red-300' : 'text-red-700'}`}>
                    Execution issue detected
                  </span>
                  <span className={`text-[11px] font-mono truncate max-w-2xl ${isDark ? 'text-red-300/90' : 'text-red-600'}`}>
                    {errorMessage}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleFixCode}
                disabled={isFixing}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isFixing ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{isFixing ? 'Fixing...' : 'Fix Code'}</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Viewport Stage */}
        <div className="flex-1 flex flex-col justify-center items-center overflow-hidden relative min-h-0">
          <div
            className={`transition-all duration-200 ease-out flex flex-col overflow-hidden relative ${
              isFullscreen ? 'w-full h-full rounded-2xl' : 'rounded-[26px] max-h-full max-w-full'
            } ${
              isGlass
                ? 'glass-panel-elevated'
                : (isDark ? 'border border-white/10 bg-[#080a0f] shadow-2xl' : 'border border-slate-200 bg-white shadow-xl')
            } ${activeTab === 'preview' && deviceMode === 'desktop' && !isFullscreen ? 'w-full h-full' : ''}
              ${activeTab === 'preview' && deviceMode === 'tablet' && !isFullscreen ? 'w-[768px] h-[94%] border-[6px] rounded-[32px]' : ''}
              ${activeTab === 'preview' && deviceMode === 'mobile' && !isFullscreen ? 'w-[385px] h-[94%] border-[10px] rounded-[40px]' : ''}
              ${activeTab !== 'preview' && !isFullscreen ? 'w-full h-full' : ''}
            `}
          >
            <div className="flex-1 relative w-full h-full overflow-hidden flex flex-col">
              {/* Loading Overlay */}
              <AnimatePresence>
                {isRunning && (
                  <motion.div
                    initial={{ opacity: 0.9 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className={`absolute inset-0 backdrop-blur-md flex flex-col items-center justify-center z-40 ${
                      isDark ? 'bg-black/80' : 'bg-white/85'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full border-3 border-blue-500/25 border-t-blue-500 animate-spin" />
                    <p className={`mt-3 text-xs font-bold tracking-widest uppercase ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      Running inside sandbox...
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* 1. Image Viewer */}
              {activeTab === 'preview' && codeType.previewFormat === 'image' && (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 overflow-auto relative">
                  <img
                    src={currentCode.trim()}
                    alt="Preview"
                    style={{ transform: `scale(${imageZoom})` }}
                    className="max-w-full max-h-full object-contain rounded-2xl transition-transform duration-150"
                  />
                  <div className="absolute top-4 right-4 flex items-center gap-1.5 glass-panel-elevated px-2.5 py-1.5 rounded-xl">
                    <button type="button" onClick={() => setImageZoom(z => Math.max(0.5, z - 0.25))} className="p-1 cursor-pointer"><ZoomOut className="w-4 h-4" /></button>
                    <span className="text-xs font-mono px-1">{Math.round(imageZoom * 100)}%</span>
                    <button type="button" onClick={() => setImageZoom(z => Math.min(3, z + 0.25))} className="p-1 cursor-pointer"><ZoomIn className="w-4 h-4" /></button>
                  </div>
                </div>
              )}

              {/* 2. Video Player */}
              {activeTab === 'preview' && codeType.previewFormat === 'video' && (
                <div className="w-full h-full flex items-center justify-center bg-black p-4">
                  <video
                    src={currentCode.trim()}
                    controls
                    className="max-w-full max-h-full rounded-2xl"
                  />
                </div>
              )}

              {/* 3. Audio Player */}
              {activeTab === 'preview' && codeType.previewFormat === 'audio' && (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 gap-5">
                  <audio
                    ref={audioRef}
                    src={currentCode.trim()}
                    onTimeUpdate={() => audioRef.current && setAudioProgress(audioRef.current.currentTime)}
                    onLoadedMetadata={() => audioRef.current && setAudioDuration(audioRef.current.duration || 0)}
                    onEnded={() => setIsAudioPlaying(false)}
                  />
                  <div className={`w-full max-w-md p-6 rounded-3xl space-y-4 ${isGlass ? 'glass-surface' : 'bg-slate-900 border border-slate-800'}`}>
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={toggleAudioPlay}
                        className="w-12 h-12 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer"
                      >
                        {isAudioPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-white" />}
                      </button>
                      <div className="flex items-center gap-2">
                        <Volume2 className="w-4 h-4 text-slate-400" />
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={audioVolume}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setAudioVolume(v);
                            if (audioRef.current) audioRef.current.volume = v;
                          }}
                          className="w-24 accent-blue-500"
                        />
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={audioDuration || 100}
                      value={audioProgress}
                      onChange={(e) => {
                        const t = Number(e.target.value);
                        setAudioProgress(t);
                        if (audioRef.current) audioRef.current.currentTime = t;
                      }}
                      className="w-full accent-blue-500"
                    />
                  </div>
                </div>
              )}

              {/* 4. Sandboxed Web / HTML / CSS / React / SVG Preview */}
              {activeTab === 'preview' && codeType.isWebPreview && previewSrcDoc && (
                <iframe
                  key={`sandbox-${codeType.type}-${runNonce}`}
                  ref={iframeRef}
                  title="B-Box Code Sandbox"
                  srcDoc={previewSrcDoc}
                  onLoad={() => {
                    if (fallbackReadyTimerRef.current !== null) {
                      window.clearTimeout(fallbackReadyTimerRef.current);
                      fallbackReadyTimerRef.current = null;
                    }
                    setIsRunning(false);
                  }}
                  sandbox="allow-scripts allow-modals allow-forms"
                  className={`w-full h-full border-none ${isDark ? 'bg-[#06080d]' : 'bg-white'}`}
                />
              )}

              {/* 5. Terminal Console & Real Relational SQL Table Renderer */}
              {(activeTab === 'terminal' || (!showPreviewTab && activeTab === 'preview')) && (
                <div className={`w-full h-full flex flex-col overflow-hidden font-mono text-xs ${
                  isDark ? 'bg-[#06080d] text-slate-200' : 'bg-white text-slate-800'
                }`}>
                  <div className={`px-4 py-2.5 border-b flex items-center justify-between shrink-0 ${
                    isDark ? 'border-white/10 bg-[#0b0e14]' : 'border-slate-200 bg-slate-100/80'
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
                        <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/80" />
                        <span className="w-2.5 h-2.5 rounded-full bg-green-500/80" />
                      </div>
                      <span className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                        {codeType.runnerLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={copyLogsToClipboard}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-black/5'
                        }`}
                        title="Copy Terminal Logs"
                      >
                        {copiedLog ? <CheckCheck className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLogs([]);
                          setSqlTables([]);
                        }}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          isDark ? 'text-slate-400 hover:text-red-400 hover:bg-white/10' : 'text-slate-500 hover:text-red-600 hover:bg-black/5'
                        }`}
                        title="Clear Output"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 p-5 overflow-y-auto space-y-4 custom-scrollbar">
                    {/* SQL Result Tables */}
                    {sqlTables.length > 0 && (
                      <div className="space-y-4">
                        {sqlTables.map((tbl, tIdx) => (
                          <div
                            key={`sql-table-${tIdx}`}
                            className={`rounded-2xl border overflow-hidden ${
                              isDark ? 'border-white/10 bg-[#0b0f17]' : 'border-slate-200 bg-slate-50'
                            }`}
                          >
                            <div className={`px-4 py-2 border-b flex items-center justify-between text-[11px] font-semibold ${
                              isDark ? 'border-white/10 text-blue-300 bg-white/[0.03]' : 'border-slate-200 text-blue-700 bg-white'
                            }`}>
                              <span className="truncate max-w-xl">{tbl.statement}</span>
                              <span className="shrink-0 opacity-75">{tbl.rowCount} row(s)</span>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className={isDark ? 'bg-white/[0.04] text-slate-300' : 'bg-slate-100 text-slate-700'}>
                                    {tbl.columns.map(col => (
                                      <th key={col} className="px-4 py-2 font-bold border-b border-white/10">
                                        {col}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {tbl.rows.length === 0 ? (
                                    <tr>
                                      <td colSpan={Math.max(1, tbl.columns.length)} className="px-4 py-3 opacity-60 italic">
                                        0 rows returned
                                      </td>
                                    </tr>
                                  ) : (
                                    tbl.rows.map((r, rIdx) => (
                                      <tr key={rIdx} className={isDark ? 'border-t border-white/5 hover:bg-white/[0.02]' : 'border-t border-slate-200 hover:bg-white'}>
                                        {tbl.columns.map(col => (
                                          <td key={col} className="px-4 py-2">
                                            {r[col] === null || r[col] === undefined ? 'NULL' : String(r[col])}
                                          </td>
                                        ))}
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Standard Log Stream */}
                    <div className="space-y-2">
                      {logs.length === 0 && sqlTables.length === 0 ? (
                        <div className={isDark ? 'text-slate-500 italic' : 'text-slate-400 italic'}>No output logged yet.</div>
                      ) : (
                        logs.map((log, idx) => {
                          const isErr = log.type === 'error';
                          const isWarn = log.type === 'warn';
                          const isSys = log.type === 'system';
                          const logStyle = isDark
                            ? (isErr ? 'bg-red-950/35 border-red-900/45 text-red-300' :
                               isWarn ? 'bg-amber-950/35 border-amber-900/45 text-amber-300' :
                               isSys ? 'bg-blue-950/35 border-blue-900/45 text-blue-300 font-semibold' :
                               'bg-[#0b0e14] border-white/10 text-slate-200')
                            : (isErr ? 'bg-red-50 border-red-200 text-red-700' :
                               isWarn ? 'bg-amber-50 border-amber-200 text-amber-800' :
                               isSys ? 'bg-blue-50 border-blue-200 text-blue-700 font-semibold' :
                               'bg-slate-50 border-slate-200 text-slate-700');
                          return (
                            <div
                              key={`runner-log-${idx}-${log.timestamp}`}
                              className={`p-2.5 rounded-xl border flex items-start gap-2.5 leading-relaxed whitespace-pre-wrap font-mono ${logStyle}`}
                            >
                              <span className="opacity-45 select-none text-[10px] shrink-0 pt-0.5">
                                {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                              </span>
                              <span className="text-blue-500 select-none">&gt;</span>
                              <span className="flex-1 break-words">{log.message}</span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Lower-Right Floating Viewport + Full-Screen Controls */}
              <div
                id="render-viewport-floating-controlbar"
                className={`absolute bottom-4 right-4 flex items-center p-1.5 rounded-2xl gap-1 z-30 ${
                  isGlass
                    ? 'glass-panel-elevated'
                    : (isDark ? 'bg-[#0b0e16]/95 border border-white/10 shadow-2xl' : 'bg-white/95 border border-slate-200 shadow-xl')
                }`}
              >
                {activeTab === 'preview' && codeType.isWebPreview && (
                  <>
                    <button
                      type="button"
                      onClick={() => setDeviceMode('mobile')}
                      className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                        deviceMode === 'mobile'
                          ? (isGlass ? 'glass-btn-primary' : 'bg-blue-600 text-white')
                          : (isDark ? 'text-slate-300 hover:text-white hover:bg-white/10' : 'text-slate-600 hover:text-slate-900 hover:bg-black/5')
                      }`}
                      title="Mobile Viewport"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span className="text-[9px] font-bold uppercase tracking-wider">Mobile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeviceMode('tablet')}
                      className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                        deviceMode === 'tablet'
                          ? (isGlass ? 'glass-btn-primary' : 'bg-blue-600 text-white')
                          : (isDark ? 'text-slate-300 hover:text-white hover:bg-white/10' : 'text-slate-600 hover:text-slate-900 hover:bg-black/5')
                      }`}
                      title="Tablet Viewport"
                    >
                      <TabletIcon className="w-3.5 h-3.5" />
                      <span className="text-[9px] font-bold uppercase tracking-wider">Tablet</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeviceMode('desktop')}
                      className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                        deviceMode === 'desktop'
                          ? (isGlass ? 'glass-btn-primary' : 'bg-blue-600 text-white')
                          : (isDark ? 'text-slate-300 hover:text-white hover:bg-white/10' : 'text-slate-600 hover:text-slate-900 hover:bg-black/5')
                      }`}
                      title="Desktop Viewport"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span className="text-[9px] font-bold uppercase tracking-wider">Desktop</span>
                    </button>

                    <div className={`w-px h-6 mx-0.5 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
                  </>
                )}

                <button
                  type="button"
                  onClick={() => runCodeExecution()}
                  className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                    isDark ? 'text-slate-300 hover:text-white hover:bg-white/10' : 'text-slate-600 hover:text-slate-900 hover:bg-black/5'
                  }`}
                  title="Reload Execution"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin text-blue-400' : ''}`} />
                  <span className="text-[9px] font-bold uppercase tracking-wider">Reload</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsFullscreen(v => !v)}
                  className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                    isFullscreen
                      ? (isGlass ? 'glass-btn-primary' : 'bg-blue-600 text-white')
                      : (isDark ? 'text-slate-300 hover:text-white hover:bg-white/10' : 'text-slate-600 hover:text-slate-900 hover:bg-black/5')
                  }`}
                  title={isFullscreen ? 'Exit Full Screen' : 'Full Screen Preview'}
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  <span className="text-[9px] font-bold uppercase tracking-wider">
                    {isFullscreen ? 'Exit Full' : 'Full Screen'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
  );
};

export default RenderUI;
