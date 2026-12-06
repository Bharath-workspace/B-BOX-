import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Zap, 
  Sparkles, 
  Cpu, 
  Check, 
  ShieldCheck, 
  BrainCircuit 
} from 'lucide-react';
import { ThinkingCapacity } from '../types';
import { quotaManager } from '../services/quotaManager';

interface ThinkingSelectorProps {
  theme?: string;
  uiStyle?: 'glass' | 'classic';
  userId?: string | null;
  className?: string;
  onCapacityChange?: (capacity: ThinkingCapacity) => void;
}

interface CapacityOption {
  id: ThinkingCapacity;
  name: string;
  description: string;
  icon: React.ElementType;
  colorClass: string;
  badgeBg: string;
}

const CAPACITY_OPTIONS: CapacityOption[] = [
  {
    id: ThinkingCapacity.LOW,
    name: 'Low',
    description: 'Quick and efficient. Uses minimal reasoning.',
    icon: Zap,
    colorClass: 'text-amber-500',
    badgeBg: 'bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400'
  },
  {
    id: ThinkingCapacity.MEDIUM,
    name: 'Medium',
    description: 'Balanced reasoning for everyday tasks.',
    icon: Sparkles,
    colorClass: 'text-blue-500',
    badgeBg: 'bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400'
  },
  {
    id: ThinkingCapacity.HIGH,
    name: 'High',
    description: 'Deeper reasoning for complex tasks.',
    icon: Cpu,
    colorClass: 'text-purple-500',
    badgeBg: 'bg-purple-500/10 border-purple-500/20 text-purple-600 dark:text-purple-400'
  }
];

export const ThinkingSelector: React.FC<ThinkingSelectorProps> = React.memo(({
  theme = 'dark',
  uiStyle = 'glass',
  userId,
  className = '',
  onCapacityChange
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedCapacity, setSelectedCapacity] = useState<ThinkingCapacity>(
    quotaManager.getThinkingCapacity(userId)
  );
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popoverCoords, setPopoverCoords] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
    isAbove: boolean;
  } | null>(null);

  const isDark = theme === 'dark';

  useEffect(() => {
    const unsub = quotaManager.subscribeCapacity((cap) => {
      setSelectedCapacity(cap);
    });
    return unsub;
  }, []);

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Responsive width:
    // On small mobile screens (<360px), clamp to viewportWidth - 20px
    // Otherwise use 310px width
    const popoverWidth = Math.min(310, viewportWidth - 20);

    // Responsive horizontal positioning:
    // Align right edge of popover with right edge of button
    let left = rect.right - popoverWidth;

    // Viewport horizontal boundary clamp (ensures never clipped on left or right)
    const margin = 10;
    if (left < margin) {
      left = margin;
    } else if (left + popoverWidth > viewportWidth - margin) {
      left = viewportWidth - popoverWidth - margin;
    }

    // Responsive vertical positioning:
    // Check available space above vs below the button
    const estimatedMenuHeight = 255;
    const spaceAbove = rect.top;
    const spaceBelow = viewportHeight - rect.bottom;

    const isAbove = spaceAbove >= estimatedMenuHeight + 12 || spaceAbove >= spaceBelow;
    let top: number | undefined;
    let bottom: number | undefined;

    if (isAbove) {
      // Place above the search bar button
      bottom = viewportHeight - rect.top + 8;
    } else {
      // Place below the button
      top = rect.bottom + 8;
    }

    setPopoverCoords({
      left,
      top,
      bottom,
      width: popoverWidth,
      isAbove
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();

    const handleResizeOrScroll = () => {
      updatePosition();
    };

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (buttonRef.current && buttonRef.current.contains(target)) return;
      if (popoverRef.current && popoverRef.current.contains(target)) return;
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
    };
  }, [isOpen, updatePosition]);

  const handleSelect = useCallback((capacity: ThinkingCapacity) => {
    setSelectedCapacity(capacity);
    quotaManager.setThinkingCapacity(capacity, userId);
    if (onCapacityChange) onCapacityChange(capacity);
    setIsOpen(false);
  }, [userId, onCapacityChange]);

  const handleToggleOpen = useCallback(() => {
    setIsOpen(prev => !prev);
  }, []);

  const currentOption = CAPACITY_OPTIONS.find(o => o.id === selectedCapacity) || CAPACITY_OPTIONS[1];

  const indicatorDotClass = 
    selectedCapacity === ThinkingCapacity.LOW
      ? 'bg-amber-500'
      : selectedCapacity === ThinkingCapacity.HIGH
        ? 'bg-purple-500'
        : 'bg-blue-500';

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      {/* Anchor Trigger Button inside Search Bar - Styled identically to Mic & Live Mode action buttons */}
      <button
        ref={buttonRef}
        id="btn-thinking-capacity-toggle"
        type="button"
        onClick={handleToggleOpen}
        className={`p-2 rounded-full transition-all relative flex items-center justify-center cursor-pointer select-none ${
          uiStyle === 'glass'
            ? `glass-btn-grey ${isOpen ? 'ring-2 ring-blue-500/45 text-blue-600 dark:text-blue-400' : ''}`
            : isOpen
              ? isDark
                ? 'bg-slate-800 text-blue-400 ring-2 ring-blue-500/40'
                : 'bg-slate-200 text-blue-600 ring-2 ring-blue-400/40'
              : isDark
                ? 'text-slate-400 hover:bg-slate-800 hover:text-blue-400'
                : 'text-slate-500 hover:bg-slate-200 hover:text-slate-800'
        }`}
        title={`Thinking Capacity: ${currentOption.name} • Click to adjust`}
        aria-label={`Thinking Capacity: ${currentOption.name}`}
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <BrainCircuit className="w-5 h-5" />

        {/* Capacity status dot indicator */}
        <span 
          className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ${
            isDark ? 'ring-[#080a0f]' : 'ring-white'
          } ${indicatorDotClass}`} 
        />
      </button>

      {/* Top-Level Floating Portal: Completely escapes search bar overflow clipping context */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isOpen && popoverCoords && (
            <motion.div
              ref={popoverRef}
              id="popup-thinking-capacity-menu"
              initial={{ opacity: 0, y: popoverCoords.isAbove ? 10 : -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: popoverCoords.isAbove ? 8 : -8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              style={{
                position: 'fixed',
                left: popoverCoords.left,
                ...(popoverCoords.bottom !== undefined ? { bottom: popoverCoords.bottom } : { top: popoverCoords.top }),
                width: popoverCoords.width,
                zIndex: 99999
              }}
              className={`rounded-2xl p-3 border ${
                uiStyle === 'glass'
                  ? 'glass-panel-elevated text-slate-900 dark:text-slate-100'
                  : isDark
                    ? 'bg-[#080a0f] border-white/10 text-slate-100 shadow-2xl'
                    : 'bg-white border-slate-200 text-slate-900 shadow-2xl'
              }`}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-2 pt-1 pb-2 border-b border-slate-200/50 dark:border-white/10 mb-2">
                <div className="flex items-center gap-1.5">
                  <BrainCircuit className="w-4 h-4 text-blue-500" />
                  <span className="text-xs font-bold tracking-tight">Thinking Capacity</span>
                </div>
                <span className="text-[10px] uppercase font-mono tracking-wider font-semibold px-2 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20">
                  Resource Safe
                </span>
              </div>

              {/* Options List */}
              <div className="space-y-1.5">
                {CAPACITY_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const isSelected = selectedCapacity === option.id;

                  return (
                    <button
                      key={`thinking-opt-${option.id}`}
                      id={`btn-thinking-option-${option.id}`}
                      onClick={() => handleSelect(option.id)}
                      className={`w-full text-left p-2.5 rounded-xl transition-all flex items-start gap-3 cursor-pointer border ${
                        isSelected
                          ? isDark
                            ? 'bg-blue-600/18 border-blue-500/45 text-white shadow-sm'
                            : 'bg-blue-50/90 border-blue-200 text-blue-950 shadow-sm'
                          : isDark
                            ? (uiStyle === 'glass' ? 'bg-white/[0.04] hover:bg-white/[0.08] border-white/5 text-slate-300' : 'bg-[#0d0f15] hover:bg-[#141821] border-transparent text-slate-300')
                            : (uiStyle === 'glass' ? 'bg-white/45 hover:bg-white/80 border-white/70 text-slate-700' : 'bg-slate-50/80 hover:bg-slate-100 border-transparent text-slate-700')
                      }`}
                    >
                      <div className={`p-2 rounded-lg mt-0.5 shrink-0 ${
                        isSelected 
                          ? 'bg-blue-500 text-white shadow-md' 
                          : isDark ? 'bg-white/[0.06] text-slate-400' : 'bg-white text-slate-600 shadow-xs border border-slate-200'
                      }`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold leading-tight flex items-center gap-1.5">
                            {option.name}
                            {option.id === ThinkingCapacity.MEDIUM && (
                              <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                                Default
                              </span>
                            )}
                          </span>
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-blue-500 shrink-0 stroke-[2.5]" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5 line-clamp-2">
                          {option.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Bottom Status / Quota Integrity Note */}
              <div className="mt-2.5 pt-2 px-2 border-t border-slate-200/50 dark:border-white/10 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500">
                <div className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Minimum reasoning optimization</span>
                </div>
                <span className="font-mono text-[9px] text-slate-400">100% Accuracy</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
});
