import React from 'react';
import { Sparkles, Play, ArrowRight, BookOpen } from 'lucide-react';

interface InteractiveSuggestionCardProps {
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  topic?: string;
  onAccept: () => void;
  onDecline: () => void;
}

export const InteractiveSuggestionCard: React.FC<InteractiveSuggestionCardProps> = ({
  theme,
  uiStyle = 'glass',
  topic,
  onAccept,
  onDecline
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  return (
    <div
      className={`glass-enter-smooth w-full max-w-xl p-5 sm:p-6 rounded-2xl border transition-all my-2 ${
        isGlass
          ? 'glass-card glass-surface'
          : isDark
            ? 'bg-[#080a0f] border-white/10 text-white shadow-xl'
            : 'bg-slate-50 border-slate-200/90 text-slate-900 shadow-sm'
      }`}
    >
      <div className="flex items-start gap-3.5 mb-4">
        <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/25 flex items-center justify-center text-blue-500 shrink-0 mt-0.5">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className={`text-base font-semibold tracking-tight leading-snug mb-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Make this interactive?
          </h4>
          <p className={`text-xs sm:text-sm leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            Explore this topic with a visual, interactive experience instead of only reading about it.
            {topic ? ` (${topic})` : ''}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          onClick={onAccept}
          className={`px-5 py-2.5 text-white text-xs sm:text-sm font-medium rounded-xl flex items-center gap-2 transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer ${
            isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-500/20'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-white" />
          <span>Yes, make it interactive</span>
        </button>

        <button
          onClick={onDecline}
          className={`px-4 py-2.5 text-xs sm:text-sm font-medium rounded-xl transition-all whitespace-nowrap shrink-0 border cursor-pointer ${
            isGlass
              ? 'glass-btn-grey'
              : isDark
                ? 'bg-transparent hover:bg-white/10 text-slate-400 hover:text-white border-white/10'
                : 'bg-transparent hover:bg-slate-200/60 text-slate-600 hover:text-slate-900 border-slate-200'
          }`}
        >
          <span>No, show the normal answer</span>
        </button>
      </div>
    </div>
  );
};
export default InteractiveSuggestionCard;
