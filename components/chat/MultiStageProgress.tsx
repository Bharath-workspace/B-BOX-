import React, { useEffect, useMemo, useState } from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  FileText,
  Film,
  Layers,
  Loader2,
  Search,
  Sliders,
  Sparkles,
  Wand2,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export interface ProgressStageItem {
  id: string;
  label: string;
  detail?: string;
  status: 'pending' | 'active' | 'completed' | 'failed';
  icon?: 'brain' | 'search' | 'sparkles' | 'code' | 'film' | 'sliders' | 'wand' | 'layers' | 'check' | 'file';
}

interface MultiStageProgressProps {
  mode: 'general' | 'coding' | 'creative' | 'research' | 'image' | 'video';
  userPrompt?: string;
  theme?: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  stages?: ProgressStageItem[];
  compact?: boolean;
  title?: string;
  elapsedSec?: number;
}

function renderStageIcon(icon?: ProgressStageItem['icon'], status?: ProgressStageItem['status']) {
  if (status === 'completed') {
    return <Check className="w-3.5 h-3.5 text-emerald-400" />;
  }
  if (status === 'failed') {
    return <AlertCircle className="w-3.5 h-3.5 text-rose-400" />;
  }
  if (status === 'active') {
    return <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin" />;
  }
  const cls = 'w-3.5 h-3.5 opacity-60';
  switch (icon) {
    case 'search': return <Search className={cls} />;
    case 'sparkles': return <Sparkles className={cls} />;
    case 'code': return <Code2 className={cls} />;
    case 'film': return <Film className={cls} />;
    case 'sliders': return <Sliders className={cls} />;
    case 'wand': return <Wand2 className={cls} />;
    case 'layers': return <Layers className={cls} />;
    case 'file': return <FileText className={cls} />;
    case 'check': return <Check className={cls} />;
    case 'brain':
    default:
      return <Brain className={cls} />;
  }
}

function detectComplexity(mode: MultiStageProgressProps['mode'], prompt?: string): boolean {
  if (mode === 'research' || mode === 'video' || mode === 'image') return true;
  if (!prompt) return false;
  const p = prompt.trim();
  if (p.length > 90) return true;
  return /\b(build|create|architecture|analyze|compare|study|report|research|simulate|3d|game|app|dashboard|multi|storyboard|scene|video|document|pdf|docx|explain in detail)\b/i.test(p);
}

function buildAutoStages(mode: MultiStageProgressProps['mode'], prompt?: string): Array<{
  id: string;
  label: string;
  icon: ProgressStageItem['icon'];
}> {
  const lower = (prompt || '').toLowerCase();
  if (mode === 'research' || lower.includes('research') || lower.includes('compare')) {
    return [
      { id: 'r1', label: 'Decomposing research question & scope', icon: 'brain' },
      { id: 'r2', label: 'Gathering verified references & evidence', icon: 'search' },
      { id: 'r3', label: 'Synthesizing structured findings & tables', icon: 'layers' },
      { id: 'r4', label: 'Formatting citations & takeaways', icon: 'sparkles' }
    ];
  }
  if (mode === 'coding' || lower.includes('code') || lower.includes('app') || lower.includes('game')) {
    return [
      { id: 'c1', label: 'Analyzing architecture & dependencies', icon: 'brain' },
      { id: 'c2', label: 'Structuring modules & state flow', icon: 'layers' },
      { id: 'c3', label: 'Generating complete runnable source files', icon: 'code' },
      { id: 'c4', label: 'Validating preview compatibility', icon: 'check' }
    ];
  }
  if (mode === 'creative') {
    return [
      { id: 'cr1', label: 'Interpreting tone, setting & voice', icon: 'brain' },
      { id: 'cr2', label: 'Shaping narrative arc & pacing', icon: 'wand' },
      { id: 'cr3', label: 'Refining prose & expressive formatting', icon: 'sparkles' }
    ];
  }
  if (mode === 'image') {
    return [
      { id: 'im1', label: 'Interpreting visual subject & framing', icon: 'brain' },
      { id: 'im2', label: 'Checking reference assets & aspect ratio', icon: 'sliders' },
      { id: 'im3', label: 'Dispatching synthesis to image engine', icon: 'sparkles' }
    ];
  }
  if (mode === 'video') {
    return [
      { id: 'v1', label: 'Inspecting prompt, aspect ratio & keyframe cues', icon: 'sliders' },
      { id: 'v2', label: 'Mapping motion choreography & model route', icon: 'wand' },
      { id: 'v3', label: 'Synthesizing video frames & encoding clip', icon: 'film' },
      { id: 'v4', label: 'Verifying playable MP4 output', icon: 'check' }
    ];
  }
  if (/\b(pdf|docx|document|spreadsheet|xlsx|report)\b/i.test(lower)) {
    return [
      { id: 'd1', label: 'Reading attached files & context', icon: 'file' },
      { id: 'd2', label: 'Extracting key data & tables', icon: 'search' },
      { id: 'd3', label: 'Composing structured report', icon: 'sparkles' }
    ];
  }
  return [
    { id: 'g1', label: 'Understanding your request', icon: 'brain' },
    { id: 'g2', label: 'Organizing clear structured answer', icon: 'layers' },
    { id: 'g3', label: 'Polishing final response', icon: 'sparkles' }
  ];
}

export const MultiStageProgress: React.FC<MultiStageProgressProps> = ({
  mode,
  userPrompt,
  theme = 'dark',
  uiStyle = 'glass',
  stages: explicitStages,
  compact,
  title,
  elapsedSec
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const isComplex = useMemo(
    () => (explicitStages ? explicitStages.length > 1 && !compact : (!compact && detectComplexity(mode, userPrompt))),
    [explicitStages, compact, mode, userPrompt]
  );

  const autoTemplate = useMemo(() => buildAutoStages(mode, userPrompt), [mode, userPrompt]);
  const [autoActiveIdx, setAutoActiveIdx] = useState(0);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (explicitStages && explicitStages.length > 0) return;
    setAutoActiveIdx(0);
    const timer = setInterval(() => {
      setAutoActiveIdx(prev => (prev + 1 < autoTemplate.length ? prev + 1 : prev));
    }, 1250);
    return () => clearInterval(timer);
  }, [explicitStages, autoTemplate.length, mode, userPrompt]);

  const resolvedStages: ProgressStageItem[] = useMemo(() => {
    if (explicitStages && explicitStages.length > 0) return explicitStages;
    return autoTemplate.map((st, idx) => ({
      id: st.id,
      label: st.label,
      icon: st.icon,
      status: idx < autoActiveIdx ? 'completed' : idx === autoActiveIdx ? 'active' : 'pending'
    }));
  }, [explicitStages, autoTemplate, autoActiveIdx]);

  const activeStage =
    resolvedStages.find(s => s.status === 'active') ||
    resolvedStages.find(s => s.status === 'failed') ||
    resolvedStages[resolvedStages.length - 1];

  const completedCount = resolvedStages.filter(s => s.status === 'completed').length;

  // Compact 1-line bar for simple tasks or explicitly compact slots
  if (!isComplex) {
    return (
      <div
        className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl select-none transition-all ${
          isGlass
            ? isDark
              ? 'bg-white/[0.04] border border-white/[0.1] backdrop-blur-md text-slate-200'
              : 'bg-white/75 border border-slate-200/80 backdrop-blur-md text-slate-700'
            : isDark
              ? 'bg-[#0b0f17] border border-white/[0.1] text-slate-200'
              : 'bg-slate-50 border border-slate-200 text-slate-700'
        }`}
        style={{ fontFamily: 'var(--font-main)' }}
      >
        <span className="shrink-0 flex items-center justify-center">
          {renderStageIcon(activeStage?.icon, activeStage?.status || 'active')}
        </span>
        <span className={`text-[13px] font-medium ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
          {title || activeStage?.label || 'Working on your request...'}
        </span>
        {typeof elapsedSec === 'number' && elapsedSec > 0 && (
          <span className="text-[11px] opacity-55 tabular-nums">{elapsedSec}s</span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`w-full max-w-lg rounded-2xl border overflow-hidden transition-all ${
        isGlass
          ? isDark
            ? 'bg-white/[0.035] border-white/[0.1] backdrop-blur-xl'
            : 'bg-white/80 border-slate-200/90 backdrop-blur-xl shadow-sm'
          : isDark
            ? 'bg-[#0b0e15] border-white/[0.1]'
            : 'bg-slate-50/90 border-slate-200'
      }`}
      style={{ fontFamily: 'var(--font-main)' }}
    >
      <button
        type="button"
        onClick={() => setExpanded(e => !e)}
        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
          isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-100/70'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="shrink-0">
            {renderStageIcon(activeStage?.icon, activeStage?.status || 'active')}
          </span>
          <span className={`text-[13px] font-semibold truncate ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
            {title || activeStage?.label || 'Processing...'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`text-[11px] font-medium tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {completedCount}/{resolvedStages.length}
          </span>
          {typeof elapsedSec === 'number' && elapsedSec > 0 && (
            <span className={`text-[11px] tabular-nums ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
              {elapsedSec}s
            </span>
          )}
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 opacity-60" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
          )}
        </div>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className={`border-t px-3.5 py-2.5 space-y-2 ${
              isDark ? 'border-white/[0.07]' : 'border-slate-200/70'
            }`}
          >
            {resolvedStages.map((stage) => {
              const isActive = stage.status === 'active';
              const isDone = stage.status === 'completed';
              const isFailed = stage.status === 'failed';
              return (
                <div
                  key={stage.id}
                  className={`flex items-start gap-2.5 text-[12px] transition-opacity ${
                    stage.status === 'pending' ? 'opacity-45' : 'opacity-100'
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    {renderStageIcon(stage.icon, stage.status)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`leading-snug ${
                        isActive
                          ? isDark ? 'text-blue-300 font-semibold' : 'text-blue-700 font-semibold'
                          : isDone
                            ? isDark ? 'text-slate-300 font-medium' : 'text-slate-700 font-medium'
                            : isFailed
                              ? 'text-rose-400 font-medium'
                              : isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      {stage.label}
                    </div>
                    {stage.detail && (
                      <div className={`text-[11px] mt-0.5 leading-snug ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {stage.detail}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MultiStageProgress;
