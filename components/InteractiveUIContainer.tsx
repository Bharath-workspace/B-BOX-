import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { 
  Maximize2, 
  Minimize2, 
  RotateCcw, 
  Layers, 
  Sparkles, 
  Smartphone, 
  Monitor, 
  BookOpen, 
  Info,
  CheckCircle2
} from 'lucide-react';
import { InteractiveUISpec } from '../types';
import { SimulationViewer } from './interactive/SimulationViewer';
import { CalculatorViewer } from './interactive/CalculatorViewer';
import { GraphViewer } from './interactive/GraphViewer';
import { DiagramViewer } from './interactive/DiagramViewer';
import { AlgorithmViewer } from './interactive/AlgorithmViewer';
import { QuizViewer } from './interactive/QuizViewer';
import { TimelineViewer } from './interactive/TimelineViewer';
import { ComponentPreviewViewer } from './interactive/ComponentPreviewViewer';
import { Interactive3DCard } from './interactive/Interactive3DCard';

interface InteractiveUIContainerProps {
  spec: InteractiveUISpec;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  onReset?: () => void;
}

export const InteractiveUIContainer: React.FC<InteractiveUIContainerProps> = ({
  spec,
  theme,
  uiStyle = 'glass',
  onReset
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const [aspectRatioMode, setAspectRatioMode] = useState<'16:9' | '9:16' | 'auto'>('16:9');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [resetKey, setResetKey] = useState<number>(0);

  // Interactive 3D Learning uses its own unified WebGL stage, live telemetry & fullscreen controls
  if (spec.type === '3d_simulation' && spec.scene3D) {
    return <Interactive3DCard spec={spec} theme={theme} uiStyle={uiStyle} />;
  }

  const handleContainerReset = () => {
    setResetKey(prev => prev + 1);
    onReset?.();
  };

  const renderEngine = () => {
    switch (spec.type) {
      case 'simulation':
        return <SimulationViewer key={resetKey} spec={spec} theme={theme} />;
      case 'calculator':
        return <CalculatorViewer key={resetKey} spec={spec} theme={theme} />;
      case 'graph':
        return <GraphViewer key={resetKey} spec={spec} theme={theme} />;
      case 'diagram':
        return <DiagramViewer key={resetKey} spec={spec} theme={theme} />;
      case 'algorithm':
        return <AlgorithmViewer key={resetKey} spec={spec} theme={theme} />;
      case 'quiz':
        return <QuizViewer key={resetKey} spec={spec} theme={theme} />;
      case 'timeline':
        return <TimelineViewer key={resetKey} spec={spec} theme={theme} />;
      case 'component_preview':
        return <ComponentPreviewViewer key={resetKey} spec={spec} theme={theme} />;
      default:
        return <SimulationViewer key={resetKey} spec={spec} theme={theme} />;
    }
  };

  return (
    <div className={`glass-enter-smooth w-full flex flex-col gap-6 my-4 ${
      isFullscreen
        ? `fixed inset-0 z-[150] p-6 overflow-y-auto backdrop-blur-lg ${
            isGlass
              ? isDark ? 'bg-black/85 text-white' : 'bg-[#eef4ff]/90 text-slate-900'
              : isDark ? 'bg-black text-white' : 'bg-[#f8fafc] text-slate-900'
          }`
        : ''
    }`}>
      {/* Interactive Main Box */}
      <div
        className={`w-full rounded-3xl border transition-all p-5 sm:p-7 flex flex-col ${
          isGlass
            ? `glass-card glass-surface ${isDark ? 'text-white' : 'text-slate-900'}`
            : isDark
              ? 'bg-[#080a0f] border-white/10 text-white shadow-xl'
              : 'bg-white border-slate-200 text-slate-900 shadow-md'
        }`}
      >
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 mb-5 border-b border-slate-200/60 dark:border-white/10">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-1">
              <Layers className="w-3.5 h-3.5" />
              <span>Interactive {spec.type.replace('_', ' ')}</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {spec.title}
            </h3>
            {spec.subtitle && (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {spec.subtitle}
              </p>
            )}
          </div>

          {/* Affordance Action Buttons */}
          <div className="flex items-center gap-1.5 self-start sm:self-center">
            {/* Aspect Ratio Switcher */}
            <div className={`flex items-center p-1 rounded-xl text-xs ${
              isGlass ? 'glass-surface' : 'bg-slate-100 dark:bg-slate-800'
            }`}>
              <button
                onClick={() => setAspectRatioMode('16:9')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${aspectRatioMode === '16:9' ? (isGlass ? 'glass-btn-primary' : 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm') : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                title="16:9 Landscape (Desktop Default)"
              >
                <Monitor className="w-4 h-4" />
              </button>
              <button
                onClick={() => setAspectRatioMode('9:16')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${aspectRatioMode === '9:16' ? (isGlass ? 'glass-btn-primary' : 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm') : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                title="9:16 Portrait (Mobile View)"
              >
                <Smartphone className="w-4 h-4" />
              </button>
            </div>

            {/* Reset Button */}
            <button
              onClick={handleContainerReset}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Reset Experience"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {/* Fullscreen Toggle */}
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={isFullscreen ? "Exit Fullscreen" : "Fullscreen View"}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Engine Render Target */}
        <div className={`w-full transition-all ${aspectRatioMode === '9:16' ? 'max-w-md mx-auto' : ''}`}>
          {renderEngine()}
        </div>

        {/* Formulas Strip (if present) */}
        {spec.formulas && spec.formulas.length > 0 && (
          <div className="mt-6 pt-5 border-t border-slate-200/60 dark:border-white/10">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-3">
              Key Equations & Mathematical Foundations
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {spec.formulas.map((f, i) => (
                <div
                  key={`formula-${i}`}
                  className={`p-3.5 rounded-xl border text-xs ${isGlass ? 'glass-surface' : isDark ? 'bg-[#06080d] border-white/10' : 'bg-slate-50 border-slate-200'}`}
                >
                  <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">{f.label}</div>
                  <div className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400 mb-1">{f.formula}</div>
                  {f.explanation && <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal">{f.explanation}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Educational Takeaways (if present) */}
        {spec.educationalTakeaways && spec.educationalTakeaways.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-200/60 dark:border-white/10">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2.5">
              Core Scientific & Algorithmic Takeaways
            </span>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {spec.educationalTakeaways.map((takeaway, idx) => (
                <li key={`takeaway-${idx}`} className="flex items-start gap-2.5 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{takeaway}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Post-Experience Tailored Text Explanation */}
      {spec.summaryExplanation && (
        <div className={`p-6 sm:p-7 rounded-3xl border ${
          isGlass
            ? `glass-card glass-surface ${isDark ? 'text-slate-200' : 'text-slate-800'}`
            : isDark ? 'bg-[#080a0f] border-white/10 text-slate-200' : 'bg-slate-50/80 border-slate-200/80 text-slate-800'
        }`}>
          <div className="prose prose-slate dark:prose-invert max-w-none text-sm sm:text-base leading-relaxed">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {spec.summaryExplanation}
            </ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
};
export default InteractiveUIContainer;
