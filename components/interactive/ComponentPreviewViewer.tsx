import React, { useState } from 'react';
import { Plus, Minus, RotateCcw, ChevronDown, Check, ToggleLeft, ToggleRight, Code, Eye } from 'lucide-react';
import { InteractiveUISpec } from '../../types';

interface ComponentPreviewViewerProps {
  spec: InteractiveUISpec;
  theme: 'light' | 'dark';
}

export const ComponentPreviewViewer: React.FC<ComponentPreviewViewerProps> = ({ spec, theme }) => {
  const isDark = theme === 'dark';

  // Live Component State
  const [count, setCount] = useState<number>(0);
  const [step, setStep] = useState<number>(1);
  const [isToggled, setIsToggled] = useState<boolean>(true);
  const [activeAccordion, setActiveAccordion] = useState<number | null>(0);
  const [history, setHistory] = useState<number[]>([0]);

  const handleIncrement = () => {
    const next = count + step;
    setCount(next);
    setHistory(prev => [next, ...prev].slice(0, 6));
  };

  const handleDecrement = () => {
    const next = count - step;
    setCount(next);
    setHistory(prev => [next, ...prev].slice(0, 6));
  };

  const handleReset = () => {
    setCount(0);
    setHistory([0]);
  };

  const accordionItems = [
    { title: 'Deterministic React State Hooks', content: 'State is localized to the component instance via useState, triggering virtual DOM reconciliation on each dispatch.' },
    { title: 'Zero-Pill Accessibility Contract', content: 'Clean typographic hierarchy without nested pill borders, adhering to WCAG AA contrast and visible focus rings.' },
    { title: 'Responsive 60fps Micro-interactions', content: 'Hardware-accelerated CSS transitions for hover, active presses, and state toggles with latency ≤ 150ms.' }
  ];

  return (
    <div className="flex flex-col lg:flex-row w-full h-full gap-5">
      {/* Live Component Sandbox */}
      <div className={`flex-1 p-6 rounded-2xl border flex flex-col justify-between ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-6">
            <span>Live Interactive Preview</span>
            <span className="flex items-center gap-1.5 font-mono text-[11px] text-emerald-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Active Sandbox</span>
            </span>
          </div>

          {/* Widget 1: State Counter */}
          <div className={`p-5 rounded-xl border mb-5 ${isDark ? 'bg-[#06080d] border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-semibold text-slate-500 uppercase">Stateful Counter Widget</span>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Step:</span>
                {[1, 5, 10].map(s => (
                  <button
                    key={`step-${s}`}
                    onClick={() => setStep(s)}
                    className={`px-2 py-0.5 rounded text-xs font-mono font-medium transition-colors ${step === s ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                  >
                    ±{s}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-center gap-6 my-2">
              <button
                onClick={handleDecrement}
                className="w-10 h-10 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-all active:scale-95 shadow-sm"
              >
                <Minus className="w-4 h-4" />
              </button>

              <div className="text-4xl sm:text-5xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {count}
              </div>

              <button
                onClick={handleIncrement}
                className="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center transition-all active:scale-95 shadow-md shadow-blue-500/20"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-200/60 dark:border-slate-800/60 text-xs text-slate-500">
              <div className="flex items-center gap-1 font-mono">
                <span>Recent:</span>
                <span className="text-slate-400">{history.join(' → ')}</span>
              </div>
              <button
                onClick={handleReset}
                className="flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Widget 2: Animated Accordion */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-500 uppercase block mb-1">Collapsible Accordion</span>
            {accordionItems.map((item, idx) => {
              const isOpen = activeAccordion === idx;
              return (
                <div
                  key={`acc-${idx}`}
                  className={`rounded-xl border overflow-hidden transition-all ${isDark ? 'bg-[#06080d] border-white/10' : 'bg-white border-slate-200'}`}
                >
                  <button
                    onClick={() => setActiveAccordion(isOpen ? null : idx)}
                    className="w-full p-3.5 text-left flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-500 transition-colors"
                  >
                    <span>{item.title}</span>
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180 text-blue-500' : 'text-slate-400'}`} />
                  </button>
                  {isOpen && (
                    <div className="px-3.5 pb-3.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800/60 pt-2.5">
                      {item.content}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live State Tree Inspector (Right Side) */}
      <div className={`w-full lg:w-72 p-5 rounded-2xl border flex flex-col justify-between font-mono text-xs ${isDark ? 'bg-[#06080d] border-white/10 text-slate-300' : 'bg-white border-slate-200 text-slate-800'}`}>
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-sans font-semibold text-slate-400 uppercase tracking-wider mb-3">
            <Code className="w-3.5 h-3.5 text-blue-500" />
            <span>Live State Tree</span>
          </div>

          <pre className={`p-3 rounded-xl border text-[11px] overflow-x-auto leading-relaxed ${isDark ? 'bg-[#0d0f15] border-white/10 text-sky-400' : 'bg-slate-50 border-slate-200 text-slate-800'}`}>
{JSON.stringify({
  count,
  step,
  isToggled,
  activeAccordionIndex: activeAccordion,
  historyLength: history.length
}, null, 2)}
          </pre>

          <div className="mt-4 space-y-2 text-[11px] font-sans text-slate-500">
            <div className="flex justify-between">
              <span>Reconciliation:</span>
              <strong className="text-slate-800 dark:text-slate-200 font-mono">React v19 Fiber</strong>
            </div>
            <div className="flex justify-between">
              <span>Component Mount:</span>
              <strong className="text-emerald-500 font-mono">Hermetic</strong>
            </div>
            <div className="flex justify-between">
              <span>Execution Sandbox:</span>
              <strong className="text-slate-800 dark:text-slate-200 font-mono">Schema Isolated</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
