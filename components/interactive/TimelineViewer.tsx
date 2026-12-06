import React, { useState } from 'react';
import { Calendar, ChevronRight, Milestone } from 'lucide-react';
import { InteractiveUISpec } from '../../types';

interface TimelineViewerProps {
  spec: InteractiveUISpec;
  theme: 'light' | 'dark';
}

export const TimelineViewer: React.FC<TimelineViewerProps> = ({ spec, theme }) => {
  const isDark = theme === 'dark';
  const events = spec.timelineEvents || [
    { id: 'e1', yearOrStage: '1609', title: 'Kepler\'s First & Second Laws Published', description: 'Johannes Kepler publishes Astronomia Nova, establishing elliptical orbits and the law of equal areas.', tag: 'Astrophysics' },
    { id: 'e2', yearOrStage: '1619', title: 'Harmonices Mundi (Third Law)', description: 'Kepler reveals the mathematical relationship connecting orbital period and semi-major axis (T² ∝ a³).', tag: 'Astrophysics' },
    { id: 'e3', yearOrStage: '1687', title: 'Newton\'s Principia & Universal Gravitation', description: 'Isaac Newton derives Kepler\'s laws from first principles of universal gravitation (F = G·m₁m₂/r²).', tag: 'Classical Mechanics' },
    { id: 'e4', yearOrStage: '1915', title: 'Einstein\'s General Relativity', description: 'Albert Einstein explains the perihelion precession of Mercury as curved spacetime curvature around the Sun.', tag: 'Relativity' }
  ];

  const [activeEventId, setActiveEventId] = useState<string>(events[0]?.id || '');

  return (
    <div className={`p-6 rounded-2xl border ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
      <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-6">
        <Milestone className="w-4 h-4" />
        <span>Interactive Milestone Timeline</span>
      </div>

      <div className="relative border-l-2 border-blue-500/30 ml-4 pl-6 space-y-6">
        {events.map((evt) => {
          const isSelected = activeEventId === evt.id;

          return (
            <div
              key={`evt-${evt.id}`}
              className="relative cursor-pointer group"
              onClick={() => setActiveEventId(evt.id)}
            >
              {/* Timeline Node Pin */}
              <div
                className={`absolute -left-[31px] top-1.5 w-4 h-4 rounded-full border-2 transition-all ${
                  isSelected
                    ? 'bg-blue-600 border-white scale-125 shadow-md shadow-blue-500/50'
                    : isDark
                      ? 'bg-[#0d0f15] border-blue-500 group-hover:scale-110'
                      : 'bg-white border-blue-500 group-hover:scale-110'
                }`}
              />

              <div className={`p-4 rounded-xl border transition-all ${
                isSelected
                  ? isDark ? 'bg-[#0d0f15] border-blue-500 shadow-md' : 'bg-white border-blue-500 shadow-md'
                  : isDark ? 'bg-[#06080d] border-white/10 hover:border-white/20' : 'bg-white/60 border-slate-200 hover:border-slate-300'
              }`}>
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{evt.yearOrStage}</span>
                  {evt.tag && (
                    <>
                      <span>·</span>
                      <span>{evt.tag}</span>
                    </>
                  )}
                </div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white mb-1">
                  {evt.title}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {evt.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
