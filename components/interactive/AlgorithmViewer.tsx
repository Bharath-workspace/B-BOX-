import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Play, Pause, SkipBack, SkipForward, RotateCcw, FastForward, CheckCircle2 } from 'lucide-react';
import { InteractiveUISpec, InteractiveUIAlgorithmStep } from '../../types';

interface AlgorithmViewerProps {
  spec: InteractiveUISpec;
  theme: 'light' | 'dark';
}

export const AlgorithmViewer: React.FC<AlgorithmViewerProps> = ({ spec, theme }) => {
  const isDark = theme === 'dark';
  const isBinarySearch = (spec.initialData?.algorithm || '') === 'binary_search';

  // Generate deterministic steps if not provided in spec
  const steps: InteractiveUIAlgorithmStep[] = useMemo(() => {
    if (spec.algorithmSteps && spec.algorithmSteps.length > 0) {
      return spec.algorithmSteps;
    }

    if (isBinarySearch) {
      const arr = spec.initialData?.originalArray || [5, 12, 19, 27, 34, 45, 58, 67, 76, 89, 94];
      const target = spec.initialData?.target || 67;
      const genSteps: InteractiveUIAlgorithmStep[] = [];

      let low = 0;
      let high = arr.length - 1;

      genSteps.push({
        array: [...arr],
        comparingIndices: [low, high],
        description: `Initialize search for target value ${target}. Low = ${low}, High = ${high}.`,
        highlightLine: 1
      });

      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        genSteps.push({
          array: [...arr],
          comparingIndices: [mid],
          sortedIndices: [low, high],
          description: `Compare target ${target} with middle element A[${mid}] = ${arr[mid]}.`,
          highlightLine: 3
        });

        if (arr[mid] === target) {
          genSteps.push({
            array: [...arr],
            sortedIndices: [mid],
            description: `Target ${target} located successfully at index ${mid}!`,
            highlightLine: 4
          });
          break;
        } else if (arr[mid] < target) {
          genSteps.push({
            array: [...arr],
            comparingIndices: [mid],
            description: `${arr[mid]} < ${target}. Target must be in right half. Discarding indices ${low} to ${mid}.`,
            highlightLine: 5
          });
          low = mid + 1;
        } else {
          genSteps.push({
            array: [...arr],
            comparingIndices: [mid],
            description: `${arr[mid]} > ${target}. Target must be in left half. Discarding indices ${mid} to ${high}.`,
            highlightLine: 6
          });
          high = mid - 1;
        }
      }

      return genSteps;
    }

    // Default Bubble Sort steps generator
    const original = spec.initialData?.originalArray || [48, 15, 62, 28, 91, 34, 75, 12];
    const arr = [...original];
    const genSteps: InteractiveUIAlgorithmStep[] = [];

    genSteps.push({
      array: [...arr],
      comparingIndices: [],
      swappedIndices: [],
      sortedIndices: [],
      description: `Original unsorted array with ${arr.length} elements.`,
      highlightLine: 0
    });

    const n = arr.length;
    const sortedIndicesSet = new Set<number>();

    for (let i = 0; i < n - 1; i++) {
      let swappedInPass = false;
      for (let j = 0; j < n - i - 1; j++) {
        genSteps.push({
          array: [...arr],
          comparingIndices: [j, j + 1],
          swappedIndices: [],
          sortedIndices: Array.from(sortedIndicesSet),
          description: `Comparing adjacent elements: A[${j}] = ${arr[j]} vs A[${j + 1}] = ${arr[j + 1]}.`,
          highlightLine: 4
        });

        if (arr[j] > arr[j + 1]) {
          const temp = arr[j];
          arr[j] = arr[j + 1];
          arr[j + 1] = temp;
          swappedInPass = true;

          genSteps.push({
            array: [...arr],
            comparingIndices: [j, j + 1],
            swappedIndices: [j, j + 1],
            sortedIndices: Array.from(sortedIndicesSet),
            description: `${temp} > ${arr[j]}, swapping elements at indices ${j} and ${j + 1}.`,
            highlightLine: 5
          });
        }
      }
      sortedIndicesSet.add(n - i - 1);
      genSteps.push({
        array: [...arr],
        comparingIndices: [],
        swappedIndices: [],
        sortedIndices: Array.from(sortedIndicesSet),
        description: `Pass complete. Element ${arr[n - i - 1]} has settled in final position.`,
        highlightLine: 7
      });
      if (!swappedInPass) break;
    }

    // Final settled step
    genSteps.push({
      array: [...arr],
      comparingIndices: [],
      swappedIndices: [],
      sortedIndices: arr.map((_, idx) => idx),
      description: 'Array is completely sorted!',
      highlightLine: 8
    });

    return genSteps;
  }, [spec, isBinarySearch]);

  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedMs, setSpeedMs] = useState<number>(800);

  const activeStep = steps[currentStepIndex] || steps[0];
  const maxVal = Math.max(...(activeStep?.array || [100]), 10);

  // Auto-play timer
  useEffect(() => {
    if (!isPlaying) return;

    const timer = setInterval(() => {
      setCurrentStepIndex(prev => {
        if (prev >= steps.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);

    return () => clearInterval(timer);
  }, [isPlaying, steps.length, speedMs]);

  const handleNext = () => {
    if (currentStepIndex < steps.length - 1) {
      setCurrentStepIndex(currentStepIndex + 1);
    }
  };

  const handlePrev = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(currentStepIndex - 1);
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentStepIndex(0);
  };

  const pseudocodeLines = spec.algorithmPseudocode || [
    'for i from 0 to n - 1 do:',
    '  for j from 0 to n - i - 2 do:',
    '    if A[j] > A[j+1] then:',
    '      swap(A[j], A[j+1])'
  ];

  return (
    <div className="flex flex-col w-full h-full gap-5">
      {/* Visual Bar Stage */}
      <div className={`relative w-full h-[260px] sm:h-[300px] p-6 rounded-2xl border flex flex-col justify-end ${
        isDark ? 'bg-[#06080d] border-white/10' : 'bg-white/80 border-slate-200/90 shadow-sm'
      }`}>
        <div className="flex items-end justify-center gap-2 sm:gap-3 w-full h-[190px]">
          {activeStep.array.map((value, idx) => {
            const isComparing = activeStep.comparingIndices?.includes(idx);
            const isSwapped = activeStep.swappedIndices?.includes(idx);
            const isSorted = activeStep.sortedIndices?.includes(idx);

            let barColor = 'bg-blue-500';
            if (isSwapped) barColor = 'bg-amber-400';
            else if (isComparing) barColor = isDark ? 'bg-sky-400 ring-2 ring-white' : 'bg-sky-500 ring-2 ring-blue-600/40';
            else if (isSorted) barColor = 'bg-emerald-500';

            const heightPct = Math.max(12, (value / maxVal) * 100);

            return (
              <div key={`bar-${idx}`} className="flex flex-col items-center flex-1 max-w-[48px] h-full justify-end">
                <span className={`text-[11px] font-mono tabular-nums font-bold mb-1.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {value}
                </span>
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-t-lg transition-all duration-300 ${barColor}`}
                />
                <span className={`text-[10px] font-mono mt-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  [{idx}]
                </span>
              </div>
            );
          })}
        </div>

        {/* Live HUD Status */}
        <div className={`absolute top-3 left-4 flex items-center gap-2 text-xs font-mono tabular-nums backdrop-blur-md px-3 py-1.5 rounded-lg border ${
          isDark
            ? 'text-slate-300 bg-[#080a0f]/85 border-white/15'
            : 'text-slate-700 bg-white/85 border-slate-200/90 shadow-xs'
        }`}>
          <span>Step <strong className={isDark ? 'text-white' : 'text-slate-900'}>{currentStepIndex + 1}</strong> of {steps.length}</span>
          <span>·</span>
          <span className="truncate max-w-[280px] sm:max-w-md">{activeStep.description}</span>
        </div>
      </div>

      {/* Playback Controls & Pseudocode Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Playback Bar */}
        <div className={`p-4 rounded-xl border flex flex-col justify-between ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Playback Controls</span>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400">Speed:</span>
              <button
                onClick={() => setSpeedMs(1200)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${speedMs === 1200 ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'}`}
              >
                0.5x
              </button>
              <button
                onClick={() => setSpeedMs(700)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${speedMs === 700 ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'}`}
              >
                1x
              </button>
              <button
                onClick={() => setSpeedMs(350)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${speedMs === 350 ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'}`}
              >
                2x
              </button>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              onClick={handleReset}
              className="p-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              title="Reset to beginning"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
            <button
              onClick={handlePrev}
              disabled={currentStepIndex === 0}
              className="p-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              title="Previous Step"
            >
              <SkipBack className="w-5 h-5" />
            </button>
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl flex items-center gap-2 shadow-md transition-all active:scale-95"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? 'Pause' : 'Auto Play'}</span>
            </button>
            <button
              onClick={handleNext}
              disabled={currentStepIndex === steps.length - 1}
              className="p-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              title="Next Step"
            >
              <SkipForward className="w-5 h-5" />
            </button>
          </div>

          {/* Scrubber Progress Slider */}
          <div className="mt-4">
            <input
              type="range"
              min="0"
              max={steps.length - 1}
              value={currentStepIndex}
              onChange={e => {
                setIsPlaying(false);
                setCurrentStepIndex(Number(e.target.value));
              }}
              className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
            />
          </div>
        </div>

        {/* Pseudocode Tracer */}
        <div className={`p-4 rounded-xl border font-mono text-xs overflow-x-auto ${isDark ? 'bg-[#06080d] border-white/10 text-slate-300' : 'bg-white border-slate-200 text-slate-800'}`}>
          <div className="text-[11px] font-sans font-semibold text-slate-400 mb-2 uppercase tracking-wider">
            Algorithm Pseudocode
          </div>
          <div className="space-y-1">
            {pseudocodeLines.map((line, idx) => {
              const isCurrent = activeStep.highlightLine === idx;
              return (
                <div
                  key={`pseudo-${idx}`}
                  className={`px-2.5 py-1 rounded transition-colors ${isCurrent ? 'bg-blue-600/20 text-blue-500 font-semibold border-l-2 border-blue-600' : 'text-slate-500'}`}
                >
                  <span className="text-[10px] opacity-40 select-none mr-3">{idx + 1}</span>
                  {line}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
