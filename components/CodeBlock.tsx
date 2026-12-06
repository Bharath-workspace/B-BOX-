import React, { useState, useEffect, useMemo, useRef } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-jsx';
import 'prismjs/components/prism-tsx';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-css';
import { Check, Clipboard, Play, FastForward, Code2 } from 'lucide-react';

interface CodeBlockProps {
  code: string;
  language?: string;
  theme?: 'light' | 'dark';
  showLineNumbers?: boolean;
  allowRun?: boolean;
  onRun?: (code: string) => void;
  animateReveal?: boolean;
  maxInitialLines?: number;
}

// Normalize language alias for Prism
export function normalizeLanguage(lang?: string): string {
  if (!lang) return 'javascript';
  const l = lang.toLowerCase().trim();
  if (l === 'js') return 'javascript';
  if (l === 'ts') return 'typescript';
  if (l === 'py') return 'python';
  if (l === 'sh' || l === 'shell' || l === 'zsh') return 'bash';
  if (l === 'yml') return 'yaml';
  if (l === 'htm') return 'html';
  if (l === 'c++') return 'cpp';
  return l;
}

export const CodeBlock: React.FC<CodeBlockProps> = ({
  code,
  language = 'javascript',
  theme = 'dark',
  showLineNumbers = true,
  allowRun = true,
  onRun,
  animateReveal = false,
}) => {
  const [copied, setCopied] = useState(false);
  const normalizedLang = useMemo(() => normalizeLanguage(language), [language]);
  
  // Animation state for smooth top-to-bottom line reveal
  const [revealedLineCount, setRevealedLineCount] = useState<number>(() => {
    return animateReveal ? 1 : 999999;
  });
  const [isAnimating, setIsAnimating] = useState<boolean>(animateReveal);
  const animationTimerRef = useRef<any>(null);

  const cleanCode = useMemo(() => {
    return (code || '').replace(/\r\n/g, '\n').replace(/\n$/, '');
  }, [code]);

  const allLines = useMemo(() => {
    return cleanCode.split('\n');
  }, [cleanCode]);

  // Handle progressive top-to-bottom reveal animation
  useEffect(() => {
    if (!animateReveal || allLines.length <= 1) {
      setRevealedLineCount(allLines.length);
      setIsAnimating(false);
      return;
    }

    // Check prefers-reduced-motion
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setRevealedLineCount(allLines.length);
      setIsAnimating(false);
      return;
    }

    setRevealedLineCount(1);
    setIsAnimating(true);

    const totalLines = allLines.length;
    const totalDuration = Math.min(320, Math.max(120, totalLines * 6));
    const startTime = performance.now();

    const stepFrame = (now: number) => {
      const progress = Math.min(1, (now - startTime) / totalDuration);
      const target = Math.max(1, Math.min(totalLines, Math.ceil(progress * totalLines)));
      setRevealedLineCount(target);
      if (progress < 1) {
        animationTimerRef.current = requestAnimationFrame(stepFrame);
      } else {
        setRevealedLineCount(totalLines);
        setIsAnimating(false);
        animationTimerRef.current = null;
      }
    };

    animationTimerRef.current = requestAnimationFrame(stepFrame);

    return () => {
      if (animationTimerRef.current !== null) cancelAnimationFrame(animationTimerRef.current);
    };
  }, [cleanCode, animateReveal]);

  const handleSkipAnimation = () => {
    if (animationTimerRef.current !== null) cancelAnimationFrame(animationTimerRef.current);
    animationTimerRef.current = null;
    setRevealedLineCount(allLines.length);
    setIsAnimating(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(cleanCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Determine if code is runnable/previewable
  const isRunnable = useMemo(() => {
    const l = normalizedLang;
    return [
      'html', 'markup', 'svg', 'xml', 'css',
      'react', 'jsx', 'tsx',
      'javascript', 'typescript',
      'python', 'sql', 'json'
    ].includes(l) ||
      cleanCode.includes('<html') || cleanCode.includes('<!DOCTYPE') || cleanCode.includes('import React');
  }, [normalizedLang, cleanCode]);

  // Perform Prism syntax highlighting
  const highlightedHtml = useMemo(() => {
    try {
      const grammar = Prism.languages[normalizedLang] || Prism.languages.javascript || Prism.languages.markup;
      return Prism.highlight(cleanCode, grammar, normalizedLang);
    } catch {
      return cleanCode.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
  }, [cleanCode, normalizedLang]);

  // Split highlighted HTML into lines for line-by-line display
  const highlightedLines = useMemo(() => {
    return highlightedHtml.split('\n');
  }, [highlightedHtml]);

  const visibleLines = isAnimating ? highlightedLines.slice(0, revealedLineCount) : highlightedLines;

  const isDark = theme === 'dark';

  return (
    <div
      className={`glass-enter-smooth relative my-4 rounded-2xl overflow-hidden border transition-all duration-200 shadow-md ${
        isDark 
          ? 'bg-[#06080d]/95 border-white/10 text-slate-100 shadow-black/45' 
          : 'bg-white/85 backdrop-blur-md border-slate-200/85 text-slate-800 shadow-slate-200/50'
      }`}
    >
      {/* Code Header Bar */}
      <div
        className={`flex items-center justify-between px-4 py-2 border-b select-none ${
          isDark 
            ? 'bg-[#0b0e14] border-white/10 text-slate-400' 
            : 'bg-slate-50/90 border-slate-200/80 text-slate-600'
        }`}
      >
        <div className="flex items-center gap-2">
          <Code2 className="w-3.5 h-3.5 text-blue-500" />
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-blue-500 dark:text-blue-400">
            {normalizedLang}
          </span>
          <span className="text-[10px] font-mono opacity-55">
            • {allLines.length} {allLines.length === 1 ? 'line' : 'lines'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Skip animation button if currently revealing */}
          {isAnimating && (
            <button
              onClick={handleSkipAnimation}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                isDark 
                  ? 'bg-white/10 hover:bg-white/15 text-slate-200' 
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
              title="Show all code immediately"
            >
              <FastForward className="w-3 h-3" />
              <span>Skip</span>
            </button>
          )}

          {/* Run/Preview Button */}
          {allowRun && isRunnable && onRun && (
            <button
              onClick={() => onRun(cleanCode)}
              className="flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all shadow-sm active:scale-95 cursor-pointer"
              title="Run or preview this code"
            >
              <Play className="w-3 h-3 fill-white" />
              <span>Run</span>
            </button>
          )}

          {/* Copy Button */}
          <button
            onClick={handleCopy}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
              isDark 
                ? 'hover:bg-white/10 text-slate-400 hover:text-white' 
                : 'hover:bg-slate-200/70 text-slate-600 hover:text-slate-900'
            }`}
            title="Copy code to clipboard"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-green-500 stroke-[2.5]" />
                <span className="text-green-500 font-bold">Copied</span>
              </>
            ) : (
              <>
                <Clipboard className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Code Body with Synchronous Prism Syntax Highlighting and Aligned Line Numbers */}
      <div 
        className="relative overflow-x-auto p-4 font-mono text-[13px] leading-relaxed select-text custom-scrollbar"
        onClick={() => {
          if (isAnimating) handleSkipAnimation();
        }}
      >
        <div className="flex min-w-full">
          {/* Line Numbers */}
          {showLineNumbers && (
            <div 
              className={`select-none pr-4 text-right shrink-0 border-r ${
                isDark 
                  ? 'text-slate-600 border-white/10' 
                  : 'text-slate-400 border-slate-200'
              }`}
              style={{ width: `${Math.max(2.5, String(allLines.length).length * 0.7 + 1.2)}rem` }}
            >
              {visibleLines.map((_, i) => (
                <div key={`line-num-${i}`} className="h-6 leading-6 text-[11px] font-mono">
                  {i + 1}
                </div>
              ))}
            </div>
          )}

          {/* Highlighted Code Content */}
          <div className="pl-4 flex-1 overflow-x-auto whitespace-pre font-mono">
            {visibleLines.map((lineHtml, i) => (
              <div 
                key={`code-line-${i}`} 
                className="h-6 leading-6 transition-opacity duration-150"
                dangerouslySetInnerHTML={{ __html: lineHtml || '&nbsp;' }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CodeBlock;
