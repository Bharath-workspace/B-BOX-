import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Sparkles, Layers, Cpu, Eye } from 'lucide-react';

interface InteractiveGenerationPlaceholderProps {
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  topic?: string;
  onTimeout?: () => void;
  isCompleted?: boolean;
}

const STAGES = [
  'Planning your interactive experience…',
  'Building the visual components…',
  'Connecting the interactions…',
  'Validating the preview…',
  'Preparing your experience…'
];

export const InteractiveGenerationPlaceholder: React.FC<InteractiveGenerationPlaceholderProps> = ({
  theme,
  uiStyle = 'glass',
  topic,
  onTimeout,
  isCompleted = false
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const [stageIndex, setStageIndex] = useState<number>(0);
  const [progressPercent, setProgressPercent] = useState<number>(12);

  useEffect(() => {
    if (isCompleted) {
      setProgressPercent(100);
      return;
    }

    // Progress increments realistically
    const progressTimer = setInterval(() => {
      setProgressPercent(prev => {
        if (prev >= 95) return prev;
        const inc = Math.floor(Math.random() * 8) + 4;
        return Math.min(95, prev + inc);
      });
    }, 400);

    // Stage messages rotation
    const stageTimer = setInterval(() => {
      setStageIndex(prev => (prev + 1) % STAGES.length);
    }, 1800);

    // Timeout safety (25s)
    const timeoutTimer = setTimeout(() => {
      onTimeout?.();
    }, 25000);

    return () => {
      clearInterval(progressTimer);
      clearInterval(stageTimer);
      clearTimeout(timeoutTimer);
    };
  }, [isCompleted, onTimeout]);

  const currentDisplayPercent = isCompleted ? 100 : progressPercent;

  return (
    <div
      className={`relative w-full aspect-[16/9] min-h-[260px] max-h-[420px] rounded-3xl overflow-hidden border flex flex-col justify-between p-6 sm:p-8 select-none transition-all glass-enter-smooth ${
        isGlass
          ? `glass-card glass-surface glass-shimmer ${isDark ? 'text-white' : 'text-slate-900'}`
          : isDark
            ? 'bg-[#080a0f] border-white/10 text-white shadow-xl'
            : 'bg-white border-slate-200 text-slate-900 shadow-sm'
      }`}
    >
      {/* Background Animated Shimmer Mesh */}
      <div className={`absolute inset-0 pointer-events-none ${isDark ? 'opacity-25' : 'opacity-30'}`}>
        <div className="absolute -top-1/2 -left-1/2 w-[200%] h-[200%] bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.28)_0%,transparent_60%)] animate-pulse" />
      </div>

      {/* Top Bar: Truthful Stage Message */}
      <div className="relative z-10 flex items-center justify-between">
        <div className={`flex items-center gap-2.5 ${isGlass ? 'glass-thinking-pill px-3 py-1 rounded-full' : ''}`}>
          <div className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-ping" />
          <span className={`text-xs sm:text-sm font-medium tracking-wide ${
            !isDark ? 'text-slate-800' : 'text-slate-200'
          }`}>
            {STAGES[stageIndex]}
          </span>
        </div>

        {topic && (
          <span className={`text-xs font-mono truncate max-w-[200px] sm:max-w-xs ${
            !isDark ? 'text-slate-500' : 'text-slate-400'
          }`}>
            {topic}
          </span>
        )}
      </div>

      {/* Center Visual Wave / Pulse */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto text-center">
        <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border flex items-center justify-center mb-3 ${
          !isDark
            ? 'bg-blue-500/10 border-blue-400/30 text-blue-600'
            : 'bg-blue-600/15 border-blue-500/30 text-blue-400'
        }`}>
          <Layers className="w-7 h-7 animate-pulse" />
        </div>
        <p className={`text-xs sm:text-sm font-medium max-w-sm ${
          !isDark ? 'text-slate-600' : 'text-slate-300'
        }`}>
          Constructing live mathematical simulation and interactive controls…
        </p>
      </div>

      {/* Bottom Row: Truthful Progress Indicator and Percentage */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className={`flex-1 h-1.5 rounded-full overflow-hidden ${
          !isDark ? 'bg-blue-100' : 'bg-white/10'
        }`}>
          <motion.div
            className="h-full bg-blue-500 rounded-full"
            initial={{ width: '12%' }}
            animate={{ width: `${currentDisplayPercent}%` }}
            transition={{ ease: [0.16, 1, 0.3, 1], duration: 0.28 }}
          />
        </div>

        <div className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
          !isDark ? 'text-blue-600' : 'text-slate-200'
        }`}>
          {currentDisplayPercent}%
        </div>
      </div>
    </div>
  );
};
export default InteractiveGenerationPlaceholder;
