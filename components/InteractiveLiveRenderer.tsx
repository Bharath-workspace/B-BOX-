import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Monitor,
  Smartphone,
  Tablet as TabletIcon,
  RotateCw,
  Maximize2,
  Minimize2,
  Code2,
  Check,
  Copy,
  AlertCircle,
  Terminal,
  Eye,
  X
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { InteractiveUISpec, ProjectFile } from '../types';
import { InteractiveUIContainer } from './InteractiveUIContainer';
import { codeRunnerService, ExecutionLog } from '../services/codeRunnerService';

interface InteractiveLiveRendererProps {
  spec?: InteractiveUISpec;
  htmlCode?: string;
  projectFiles?: ProjectFile[];
  activeFilePath?: string | null;
  explanation?: string;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  initialShowSource?: boolean;
  onClose?: () => void;
  titleLabel?: string;
}

/**
 * Universal Interactive UI Live Renderer (Shared Sandboxed Preview Host)
 * Renders both schema-driven interactive engines and sandboxed HTML/CSS/JS/React/SVG applications
 * (including multi-file projects) directly inside conversations without leaving General Assistant.
 */
export const InteractiveLiveRenderer: React.FC<InteractiveLiveRendererProps> = (props) => {
  if (props.spec) {
    return <InteractiveUIContainer spec={props.spec} theme={props.theme} uiStyle={props.uiStyle} />;
  }
  return <SandboxedWebPreviewHost {...props} />;
};

const SandboxedWebPreviewHost: React.FC<InteractiveLiveRendererProps> = ({
  htmlCode,
  projectFiles,
  activeFilePath = null,
  explanation,
  theme,
  uiStyle = 'glass',
  initialShowSource = false,
  onClose,
  titleLabel = 'Live Preview'
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  const [deviceMode, setDeviceMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [viewMode, setViewMode] = useState<'preview' | 'code' | 'console'>(
    initialShowSource ? 'code' : 'preview'
  );
  const [selectedCodePath, setSelectedCodePath] = useState<string | null>(activeFilePath);
  const [copiedCode, setCopiedCode] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [consoleLogs, setConsoleLogs] = useState<ExecutionLog[]>([]);
  const [isFrameLoaded, setIsFrameLoaded] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Resolve single-file or multi-file target cleanly via shared codeRunnerService
  const executionBundle = useMemo(() => {
    if (projectFiles && projectFiles.length > 0) {
      const fallbackRaw = htmlCode || projectFiles[0]?.content || '';
      const target = codeRunnerService.resolveProjectExecutionTarget(
        fallbackRaw,
        activeFilePath || projectFiles[0]?.path,
        projectFiles
      );
      return {
        files: target.files,
        primaryCode: target.code,
        detected: target.detected
      };
    }

    if (!htmlCode) {
      return {
        files: [] as ProjectFile[],
        primaryCode: '',
        detected: codeRunnerService.detectCodeType('', 'index.html')
      };
    }

    const prepared = codeRunnerService.prepareMessageExecution(htmlCode);
    if (prepared.primaryTarget && prepared.files.length > 0) {
      return {
        files: prepared.files,
        primaryCode: prepared.primaryTarget.code,
        detected: prepared.primaryTarget.detected
      };
    }

    const trimmed = htmlCode.trim();
    const detected = codeRunnerService.detectCodeType(trimmed, activeFilePath || 'index.html');
    return {
      files: [
        {
          path: activeFilePath || `index.${detected.defaultExtension || 'html'}`,
          name: activeFilePath?.split('/').pop() || `index.${detected.defaultExtension || 'html'}`,
          language: detected.type,
          content: trimmed
        }
      ],
      primaryCode: trimmed,
      detected
    };
  }, [htmlCode, projectFiles, activeFilePath]);

  useEffect(() => {
    if (executionBundle.files.length > 0) {
      if (!selectedCodePath || !executionBundle.files.some(f => f.path === selectedCodePath)) {
        setSelectedCodePath(executionBundle.files[0].path);
      }
    }
  }, [executionBundle.files, selectedCodePath]);

  const activeSourceFile = useMemo(() => {
    if (executionBundle.files.length === 0) return null;
    return executionBundle.files.find(f => f.path === selectedCodePath) || executionBundle.files[0];
  }, [executionBundle.files, selectedCodePath]);

  const previewSrcDoc = useMemo(() => {
    if (!executionBundle.primaryCode) return '';
    return codeRunnerService.generateWebPreviewDocument(
      executionBundle.primaryCode,
      executionBundle.detected.type,
      executionBundle.files
    );
  }, [executionBundle]);

  useEffect(() => {
    setIsFrameLoaded(false);
    setRuntimeError(null);
    setConsoleLogs([]);
  }, [previewSrcDoc, reloadKey]);

  // Listen for postMessage events belonging strictly to this iframe window
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (iframeRef.current && e.source && e.source !== iframeRef.current.contentWindow) {
        return;
      }
      if (!e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'BBOX_RUNNER_READY') {
        setIsFrameLoaded(true);
      } else if (e.data.type === 'BBOX_RUNNER_LOG') {
        setConsoleLogs(prev => [
          ...prev.slice(-150),
          { type: e.data.logType || 'log', message: String(e.data.message || ''), timestamp: Date.now() }
        ]);
      } else if (e.data.type === 'BBOX_RUNNER_ERROR') {
        const msg = String(e.data.message || 'Interactive script error');
        setRuntimeError(msg);
        setConsoleLogs(prev => [
          ...prev.slice(-150),
          { type: 'error', message: msg, timestamp: Date.now() }
        ]);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleCopyCode = () => {
    const textToCopy = activeSourceFile?.content || executionBundle.primaryCode;
    navigator.clipboard.writeText(textToCopy).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleReload = () => {
    setReloadKey(k => k + 1);
    setRuntimeError(null);
    setConsoleLogs([]);
    setIsFrameLoaded(false);
  };

  const getContainerWidth = () => {
    if (deviceMode === 'mobile') return 'max-w-[375px]';
    if (deviceMode === 'tablet') return 'max-w-[768px]';
    return 'w-full';
  };

  return (
    <div
      className={`glass-enter-smooth w-full flex flex-col gap-3 my-3 ${
        isFullscreen
          ? `fixed inset-0 z-[200] p-3 sm:p-6 overflow-y-auto backdrop-blur-lg ${
              isGlass
                ? isDark ? 'bg-black/88' : 'bg-[#eef4ff]/94'
                : isDark ? 'bg-black' : 'bg-[#f8fafc]'
            }`
          : ''
      }`}
    >
      <div
        className={`w-full rounded-2xl border transition-all overflow-hidden flex flex-col ${
          isGlass
            ? `glass-card glass-surface ${isDark ? 'text-white' : 'text-slate-900'}`
            : isDark ? 'bg-[#080a0f] border-white/10 text-white shadow-lg' : 'bg-white border-slate-200 text-slate-900 shadow-lg'
        }`}
      >
        {/* Top Header Bar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b ${
            isGlass
              ? isDark ? 'border-white/10 bg-black/25 backdrop-blur-sm' : 'border-slate-200/60 bg-white/40 backdrop-blur-sm'
              : isDark ? 'border-white/10 bg-[#0d0f15]' : 'border-slate-200/70 bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-2 h-2 rounded-full ${isFrameLoaded ? 'bg-emerald-500' : 'bg-blue-500 animate-pulse'}`} />
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 truncate">
              {titleLabel}
            </span>
            {executionBundle.files.length > 1 && (
              <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                · {executionBundle.files.length} files
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Code / Preview / Console Switcher */}
            <div
              className={`flex items-center p-0.5 rounded-lg text-[11px] font-semibold ${
                isGlass ? 'glass-surface' : 'bg-slate-200/60 dark:bg-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'preview'
                    ? (isGlass ? 'glass-btn-primary' : 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm')
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('code')}
                className={`flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'code'
                    ? (isGlass ? 'glass-btn-primary' : 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm')
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Code2 className="w-3 h-3" />
                <span>Code</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('console')}
                className={`flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'console'
                    ? (isGlass ? 'glass-btn-primary' : 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm')
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Terminal className="w-3 h-3" />
                <span className="hidden sm:inline">Console</span>
                {runtimeError && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
              </button>
            </div>

            {/* Device Mode Switcher */}
            {viewMode === 'preview' && (
              <div
                className={`hidden sm:flex items-center p-0.5 rounded-lg text-xs ${
                  isGlass ? 'glass-surface' : 'bg-slate-200/60 dark:bg-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setDeviceMode('desktop')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${deviceMode === 'desktop' ? (isGlass ? 'glass-btn-primary' : 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm') : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                  title="Desktop View"
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeviceMode('tablet')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${deviceMode === 'tablet' ? (isGlass ? 'glass-btn-primary' : 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm') : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                  title="Tablet View"
                >
                  <TabletIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeviceMode('mobile')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${deviceMode === 'mobile' ? (isGlass ? 'glass-btn-primary' : 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm') : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                  title="Mobile View"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Reload / Reset */}
            <button
              type="button"
              onClick={handleReload}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Reload Sandbox"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            {/* Fullscreen Toggle */}
            <button
              type="button"
              onClick={() => setIsFullscreen(f => !f)}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Preview'}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isGlass
                    ? 'glass-btn-grey'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Close Preview"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Sandboxed Preview Area (strictly no allow-same-origin for host isolation) */}
        {viewMode === 'preview' && (
          <div className={`w-full flex justify-center p-2 sm:p-4 ${isDark ? 'bg-black/35' : 'bg-slate-950/5'}`}>
            <div
              className={`${getContainerWidth()} w-full ${
                isFullscreen ? 'h-[78vh]' : 'h-[340px] sm:h-[460px]'
              } rounded-xl overflow-hidden shadow-inner border ${
                isDark ? 'border-white/10' : 'border-slate-200/60'
              } bg-white transition-all`}
            >
              {previewSrcDoc ? (
                <iframe
                  key={`live-iframe-${reloadKey}`}
                  ref={iframeRef}
                  srcDoc={previewSrcDoc}
                  title="B-Box Sandboxed Preview"
                  className="w-full h-full border-none"
                  sandbox="allow-scripts allow-forms allow-modals"
                  onLoad={() => setIsFrameLoaded(true)}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-400">
                  <AlertCircle className="w-8 h-8 mb-2 opacity-50" />
                  <p className="text-sm">Preparing sandboxed preview…</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Multi-file Source Code Inspector */}
        {viewMode === 'code' && (
          <div
            className={`p-4 font-mono text-xs ${
              isDark
                ? 'bg-[#06080d] text-slate-200'
                : 'bg-slate-50/90 text-slate-800'
            }`}
          >
            {executionBundle.files.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-3 border-b border-slate-200/60 dark:border-white/10">
                {executionBundle.files.map(file => {
                  const isActive = activeSourceFile?.path === file.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedCodePath(file.path)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono shrink-0 cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-blue-600 text-white font-semibold'
                          : isDark
                            ? 'bg-white/5 text-slate-400 hover:text-white'
                            : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900'
                      }`}
                    >
                      {file.path}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[11px] font-sans font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {activeSourceFile?.path || 'Source Code'}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-[#0d0f15] hover:bg-white/10 text-slate-200 border border-white/10'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-xs'
                }`}
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre
              className={`p-3 rounded-lg overflow-x-auto max-h-72 leading-relaxed border ${
                isDark ? 'bg-black/75 border-white/10 text-slate-200' : 'bg-white border-slate-200/80 text-slate-800'
              }`}
            >
              <code>{activeSourceFile?.content || executionBundle.primaryCode}</code>
            </pre>
          </div>
        )}

        {/* Sandbox Console View */}
        {viewMode === 'console' && (
          <div
            className={`p-4 font-mono text-xs max-h-72 overflow-y-auto space-y-1.5 ${
              isDark ? 'bg-[#06080d] text-slate-200' : 'bg-slate-50 text-slate-800'
            }`}
          >
            {consoleLogs.length === 0 ? (
              <div className="text-slate-500 py-4 text-center">
                No console output or runtime errors captured yet.
              </div>
            ) : (
              consoleLogs.map((entry, idx) => (
                <div
                  key={`console-entry-${idx}-${entry.timestamp}`}
                  className={`px-2.5 py-1.5 rounded-lg whitespace-pre-wrap break-words ${
                    entry.type === 'error'
                      ? 'bg-rose-500/15 text-rose-400'
                      : entry.type === 'warn'
                        ? 'bg-amber-500/15 text-amber-400'
                        : isDark
                          ? 'bg-white/5 text-slate-200'
                          : 'bg-white text-slate-700 border border-slate-200/70'
                  }`}
                >
                  [{entry.type.toUpperCase()}] {entry.message}
                </div>
              ))
            )}
          </div>
        )}

        {/* Runtime Error Notice */}
        {runtimeError && (
          <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/30 border-t border-rose-200 dark:border-rose-800/50 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span className="truncate flex-1 font-mono">{runtimeError}</span>
            <button
              type="button"
              onClick={handleReload}
              className="px-2.5 py-1 bg-rose-600 text-white rounded-lg font-medium hover:bg-rose-700 transition-colors shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {explanation && explanation.trim().length > 0 && (
        <div
          className={`p-5 rounded-2xl border text-sm leading-relaxed ${
            isGlass
              ? `glass-card glass-surface ${isDark ? 'text-slate-200' : 'text-slate-800'}`
              : isDark ? 'bg-[#080a0f] border-white/10 text-slate-200' : 'bg-slate-50/80 border-slate-200/80 text-slate-800'
          }`}
        >
          <div className="prose prose-slate dark:prose-invert max-w-none text-sm">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{explanation}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
};

export default InteractiveLiveRenderer;
