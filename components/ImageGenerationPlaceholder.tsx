import React, { useState, useEffect, useMemo, useRef } from 'react';
import { SupportedAspectRatio, ASPECT_RATIO_CONFIGS } from '../services/imageAspectUtils';

interface ImageGenerationPlaceholderProps {
  aspectRatio?: SupportedAspectRatio;
  theme?: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  prompt?: string;
  isCompleted?: boolean;
  onTransitionComplete?: () => void;
  onTimeout?: () => void;
}

interface GridSegment {
  id: string;
  type: 'H' | 'V';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  threshold: number;
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

/**
 * Pixel-perfect dual 4-pointed sparkle icon matching the B-BOX reference image.
 * Primary 4-pointed star on the left, smaller companion 4-pointed star on the upper right.
 */
const DualSparkleIcon: React.FC<{ className?: string }> = ({ 
  className = "w-6 h-6 text-blue-600 dark:text-blue-400" 
}) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    {/* Large primary 4-pointed star */}
    <path d="M8.5 1C8.5 5.142 5.142 8.5 1 8.5C5.142 8.5 8.5 11.858 8.5 16C8.5 11.858 11.858 8.5 16 8.5C11.858 8.5 8.5 5.142 8.5 1Z" />
    {/* Smaller secondary 4-pointed star */}
    <path d="M18.5 2C18.5 4.485 16.485 6.5 14 6.5C16.485 6.5 18.5 8.515 18.5 11C18.5 8.515 20.515 6.5 23 6.5C20.515 6.5 18.5 4.485 18.5 2Z" />
  </svg>
);

export const ImageGenerationPlaceholder: React.FC<ImageGenerationPlaceholderProps> = ({
  aspectRatio = '16:9',
  theme = 'light',
  uiStyle = 'glass',
  prompt = '',
  isCompleted = false,
  onTransitionComplete,
  onTimeout
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const ratioConfig = ASPECT_RATIO_CONFIGS[aspectRatio] || ASPECT_RATIO_CONFIGS['16:9'];

  // Current progress percentage: begins strictly from 0% on initialization
  const [progress, setProgress] = useState<number>(0);
  const [isTimedOut, setIsTimedOut] = useState<boolean>(false);

  // Grid dimensions mathematically tuned so (cols - 1) / (rows - 1) matches aspect ratio
  // ensuring square grid cells (dx == dy) for uniform rectangular grid assembly
  const { rows, cols, svgWidth, svgHeight } = useMemo(() => {
    switch (aspectRatio) {
      case '9:16':
        return { rows: 17, cols: 10, svgWidth: 900, svgHeight: 1600 };
      case '1:1':
        return { rows: 11, cols: 11, svgWidth: 1200, svgHeight: 1200 };
      case '4:3':
        return { rows: 10, cols: 13, svgWidth: 1300, svgHeight: 975 };
      case '3:4':
        return { rows: 13, cols: 10, svgWidth: 975, svgHeight: 1300 };
      case '16:9':
      default:
        // 16 cells wide by 9 cells high = exact 16:9
        return { rows: 10, cols: 17, svgWidth: 1600, svgHeight: 900 };
    }
  }, [aspectRatio]);

  // Coordinate geometry calculation with balanced padding
  const paddingX = Math.round(svgWidth * 0.055);
  const paddingY = Math.round(svgHeight * 0.065);
  const usableWidth = svgWidth - 2 * paddingX;
  const usableHeight = svgHeight - 2 * paddingY;

  const getDotCoord = (r: number, c: number) => ({
    x: paddingX + (c / (cols - 1)) * usableWidth,
    y: paddingY + (r / (rows - 1)) * usableHeight
  });

  // Precompute deterministic dot positions and strictly orthogonal (H/V) connection segments
  const { dots, segments } = useMemo(() => {
    // 1. Generate all dots at row/column intersections
    const allDots: { r: number; c: number; x: number; y: number; key: string }[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const { x, y } = getDotCoord(r, c);
        allDots.push({ r, c, x, y, key: `d-${r}-${c}` });
      }
    }

    // 2. Growth seeds across the grid to organically form structured clusters
    const seeds = [
      { r: rows * 0.35, c: cols * 0.30 },
      { r: rows * 0.35, c: cols * 0.70 },
      { r: rows * 0.65, c: cols * 0.30 },
      { r: rows * 0.65, c: cols * 0.70 },
      { r: rows * 0.50, c: cols * 0.50 }
    ];

    const rawSegments: {
      type: 'H' | 'V';
      r1: number;
      c1: number;
      r2: number;
      c2: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      weight: number;
    }[] = [];

    // Horizontal segments between adjacent dots (strictly horizontal)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const p1 = getDotCoord(r, c);
        const p2 = getDotCoord(r, c + 1);
        const midR = r;
        const midC = c + 0.5;
        const minDist = Math.min(...seeds.map(s => Math.hypot(midR - s.r, midC - s.c)));
        // Subtle deterministic jitter so lines grow in organic clusters
        const jitter = ((r * 19 + c * 31 + 7) % 17) / 17.0 * 1.8;
        rawSegments.push({
          type: 'H',
          r1: r, c1: c, r2: r, c2: c + 1,
          x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
          weight: minDist + jitter
        });
      }
    }

    // Vertical segments between adjacent dots (strictly vertical)
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols; c++) {
        const p1 = getDotCoord(r, c);
        const p2 = getDotCoord(r + 1, c);
        const midR = r + 0.5;
        const midC = c;
        const minDist = Math.min(...seeds.map(s => Math.hypot(midR - s.r, midC - s.c)));
        const jitter = ((r * 29 + c * 23 + 11) % 17) / 17.0 * 1.8;
        rawSegments.push({
          type: 'V',
          r1: r, c1: c, r2: r + 1, c2: c,
          x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
          weight: minDist + jitter
        });
      }
    }

    // Sort by weight so lines grow outward systematically from seeds into structured grid sections
    rawSegments.sort((a, b) => a.weight - b.weight);

    const total = rawSegments.length;
    const finalSegments: GridSegment[] = rawSegments.map((seg, idx) => ({
      id: `seg-${seg.type}-${seg.r1}-${seg.c1}-${seg.r2}-${seg.c2}`,
      type: seg.type,
      x1: seg.x1,
      y1: seg.y1,
      x2: seg.x2,
      y2: seg.y2,
      r1: seg.r1,
      c1: seg.c1,
      r2: seg.r2,
      c2: seg.c2,
      // Distribute activation thresholds smoothly from 1% to 98%
      threshold: Math.max(1, Math.min(98, Math.round(1 + (idx / total) * 97)))
    }));

    return { dots: allDots, segments: finalSegments };
  }, [rows, cols, svgWidth, svgHeight, paddingX, paddingY, usableWidth, usableHeight]);

  // Monotonic, smooth progress timeline
  const startTimeRef = useRef<number>(Date.now());
  const transitionFiredRef = useRef<boolean>(false);

  useEffect(() => {
    startTimeRef.current = Date.now();
    transitionFiredRef.current = false;
  }, []);

  useEffect(() => {
    // If real image generation finishes successfully:
    if (isCompleted) {
      // Smoothly fast-forward progress to 100%
      const completeTimer = setInterval(() => {
        setProgress(prev => {
          if (prev >= 100) {
            clearInterval(completeTimer);
            return 100;
          }
          return Math.min(100, prev + 10);
        });
      }, 25);

      // Once at 100%, hold briefly so user sees the complete grid (State C / Right panel),
      // then seamlessly transition to display the generated image (State D)
      const transitionDelay = setTimeout(() => {
        if (!transitionFiredRef.current) {
          transitionFiredRef.current = true;
          onTransitionComplete?.();
        }
      }, 180);

      return () => {
        clearInterval(completeTimer);
        clearTimeout(transitionDelay);
      };
    }

    // Ongoing generation progress curve (~12-16 seconds anticipated duration)
    // Progress starts at 0% and climbs smoothly, never jumping or oscillating backwards
    const interval = setInterval(() => {
      const elapsed = (Date.now() - startTimeRef.current) / 1000;

      // Safety check: if 40 seconds elapsed without completion, trigger timeout state
      if (elapsed >= 40 && !isCompleted) {
        setIsTimedOut(true);
        onTimeout?.();
      }

      // Realistic smooth asymptotic curve:
      // 0-2s: 0% -> 26%
      // 2-5s: 26% -> 56%
      // 5-8s: 56% -> 74%
      // 8-12s: 74% -> 88%
      // 12s+: gently creeps towards 94% until isCompleted triggers 100%
      let targetProgress = 0;
      if (elapsed < 2) {
        targetProgress = (elapsed / 2) * 26;
      } else if (elapsed < 5) {
        targetProgress = 26 + ((elapsed - 2) / 3) * 30;
      } else if (elapsed < 8) {
        targetProgress = 56 + ((elapsed - 5) / 3) * 18;
      } else if (elapsed < 12) {
        targetProgress = 74 + ((elapsed - 8) / 4) * 14;
      } else {
        targetProgress = Math.min(94, 88 + (elapsed - 12) * 0.4);
      }

      setProgress(prev => {
        const nextVal = Math.round(targetProgress);
        return nextVal > prev ? nextVal : prev; // Strictly monotonic
      });
    }, 50);

    return () => clearInterval(interval);
  }, [isCompleted, onTransitionComplete, onTimeout]);

  // Active segments at current progress
  const activeSegments = useMemo(() => {
    if (progress >= 100) {
      // In 100% completed state (Right panel): all horizontal and vertical segments active
      return segments;
    }
    return segments.filter(s => progress >= s.threshold);
  }, [segments, progress]);

  // Active dot nodes (connected to at least one active segment)
  const activeDotKeys = useMemo(() => {
    if (progress >= 100) {
      return new Set(dots.map(d => d.key));
    }
    const set = new Set<string>();
    activeSegments.forEach(s => {
      set.add(`d-${s.r1}-${s.c1}`);
      set.add(`d-${s.r2}-${s.c2}`);
    });
    return set;
  }, [dots, activeSegments, progress]);

  const isCompleteState = progress >= 100;

  return (
    <div
      className={`w-full max-w-2xl my-4 rounded-3xl sm:rounded-[28px] border p-5 sm:p-6 transition-all duration-300 select-none glass-enter-smooth ${
        isGlass
          ? 'glass-card glass-surface'
          : isDark
            ? 'bg-[#080a0f] border-white/10 shadow-[0_10px_35px_rgba(0,0,0,0.5)]'
            : 'bg-white border-blue-100/80 shadow-[0_10px_35px_rgba(37,99,235,0.05)]'
      }`}
      role="status"
      aria-live="polite"
    >
      {/* 1. Header (Top-Left): "Creating image" with dual sparkle icon */}
      <div className="flex items-center gap-2.5">
        <DualSparkleIcon className="w-5 h-5 sm:w-6 sm:h-6 text-blue-600 dark:text-blue-400 shrink-0" />
        <h3 className="text-lg sm:text-xl font-bold tracking-tight text-blue-600 dark:text-blue-400 font-sans leading-none">
          Creating image
        </h3>
      </div>

      {/* 2. Center Rectangular Grid Canvas: strictly follows aspect ratio */}
      <div 
        className={`relative w-full rounded-2xl border overflow-hidden my-4 flex items-center justify-center shadow-inner ${
          isGlass && !isCompleteState ? 'glass-shimmer ' : ''
        }${
          isGlass
            ? isDark
              ? 'border-blue-400/20 bg-black/65'
              : 'border-blue-200/75 bg-white/65'
            : isDark
              ? 'border-white/10 bg-[#06080d]'
              : 'border-blue-100/90 bg-[#f8faff]'
        }`}
        style={ratioConfig.containerStyle}
      >
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-full block"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            {/* Subtle soft glow for connected intersection nodes */}
            <filter id="bbox-node-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3.0" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Active Grid Lines (Strictly Horizontal and Vertical) */}
          {activeSegments.map(seg => (
            <line
              key={seg.id}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke={isDark ? '#38bdf8' : '#3b82f6'}
              strokeWidth={1.6}
              strokeLinecap="round"
              opacity={isCompleteState ? 0.95 : 0.85}
              className="transition-opacity duration-200"
            />
          ))}

          {/* Grid Dots */}
          {dots.map(dot => {
            const isActive = activeDotKeys.has(dot.key);

            return (
              <g key={dot.key}>
                {isActive ? (
                  <>
                    {/* Glowing outer halo ring for active intersection nodes */}
                    <circle
                      cx={dot.x}
                      cy={dot.y}
                      r={isCompleteState ? 7.0 : 6.5}
                      fill="none"
                      stroke={isDark ? '#38bdf8' : '#60a5fa'}
                      strokeWidth={1.2}
                      opacity={isCompleteState ? 0.5 : 0.4}
                      filter="url(#bbox-node-glow)"
                    />
                    {/* Solid center intersection node point */}
                    <circle
                      cx={dot.x}
                      cy={dot.y}
                      r={isCompleteState ? 3.0 : 2.8}
                      fill={isDark ? '#38bdf8' : '#2563eb'}
                    />
                  </>
                ) : (
                  /* Soft resting blue dot before connecting lines reach it */
                  <circle
                    cx={dot.x}
                    cy={dot.y}
                    r={2.0}
                    fill={isDark ? '#64748b' : '#60a5fa'}
                    opacity={isDark ? 0.35 : 0.5}
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* 3. Bottom Row: Status on left, Progress Percentage & Progress Bar in Bottom-Right */}
      <div className="flex items-center justify-between pt-1">
        {/* Bottom-Left: Clean, minimal status */}
        <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
          <span 
            className={`w-2 h-2 rounded-full ${
              isCompleteState 
                ? 'bg-blue-600 dark:bg-blue-400' 
                : isTimedOut
                  ? 'bg-amber-500'
                  : 'bg-blue-500 animate-pulse'
            }`} 
          />
          <span>
            {isCompleteState 
              ? 'Image complete' 
              : isTimedOut 
                ? 'Complex concept — final touches...' 
                : 'Creating...'}
          </span>
        </div>

        {/* Bottom-Right: Progress Bar and Progress Percentage */}
        <div className="flex items-center gap-3">
          {/* Rounded Progress Bar */}
          <div 
            className={`w-28 sm:w-40 h-2 sm:h-2.5 rounded-full overflow-hidden ${
              isDark ? 'bg-white/10' : 'bg-blue-100'
            }`}
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Percentage text */}
          <div className="text-base sm:text-lg font-bold font-sans text-blue-600 dark:text-blue-400 min-w-[3ch] text-right tabular-nums">
            {progress}%
          </div>
        </div>
      </div>
    </div>
  );
};

export default ImageGenerationPlaceholder;
