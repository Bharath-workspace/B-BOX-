import React, { useState } from 'react';
import { Info, Sparkles, CheckCircle2, X } from 'lucide-react';
import { InteractiveUISpec, InteractiveUIHotspot } from '../../types';

interface DiagramViewerProps {
  spec: InteractiveUISpec;
  theme: 'light' | 'dark';
}

export const DiagramViewer: React.FC<DiagramViewerProps> = ({ spec, theme }) => {
  const isDark = theme === 'dark';
  const hotspots: InteractiveUIHotspot[] = spec.hotspots || [];

  const [activeHotspot, setActiveHotspot] = useState<InteractiveUIHotspot | null>(
    hotspots[0] || null
  );

  return (
    <div className="flex flex-col lg:flex-row w-full h-full gap-5">
      {/* Diagram Canvas with Interactive Hotspots */}
      <div className={`relative flex-1 h-[320px] sm:h-[380px] rounded-2xl overflow-hidden border ${isDark ? 'bg-[#06080d] border-white/10' : 'bg-[#052e23]/95 border-slate-200/80 shadow-sm'}`}>
        <svg viewBox="0 0 600 380" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
          <defs>
            <radialGradient id="cytoplasmGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#064e3b" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#022c22" stopOpacity="0.95" />
            </radialGradient>
            <radialGradient id="nucleusGrad" cx="40%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#818cf8" />
              <stop offset="70%" stopColor="#4f46e5" />
              <stop offset="100%" stopColor="#312e81" />
            </radialGradient>
            <radialGradient id="chloroplastGrad" cx="30%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#4ade80" />
              <stop offset="60%" stopColor="#16a34a" />
              <stop offset="100%" stopColor="#14532d" />
            </radialGradient>
            <radialGradient id="vacuoleGrad" cx="45%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
              <stop offset="70%" stopColor="#0284c7" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#0369a1" stopOpacity="0.6" />
            </radialGradient>
            <filter id="softGlow">
              <feGaussianBlur stdDeviation="2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Plant Cell Outer Rigid Wall (Hexagonal / Rounded polygon) */}
          <rect x="40" y="25" width="520" height="330" rx="36" fill="#14532d" stroke="#22c55e" strokeWidth="8" opacity="0.85" />
          <rect x="52" y="37" width="496" height="306" rx="28" fill="url(#cytoplasmGrad)" stroke="#15803d" strokeWidth="3" />

          {/* Large Central Vacuole */}
          <ellipse cx="320" cy="245" rx="145" ry="75" fill="url(#vacuoleGrad)" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 3" />
          <text x="320" y="248" fill="#bae6fd" fontSize="12" textAnchor="middle" fontWeight="500" opacity="0.8">
            Central Vacuole (Hydraulic Turgor)
          </text>

          {/* Nucleus & Nucleolus */}
          <g transform="translate(285, 155)">
            <circle cx="0" cy="0" r="46" fill="url(#nucleusGrad)" stroke="#a5b4fc" strokeWidth="2" filter="url(#softGlow)" />
            {/* Nuclear pores dots */}
            {Array.from({ length: 8 }).map((_, i) => (
              <circle
                key={`pore-${i}`}
                cx={Math.cos((i * Math.PI) / 4) * 46}
                cy={Math.sin((i * Math.PI) / 4) * 46}
                r="2"
                fill="#e0e7ff"
              />
            ))}
            <circle cx="-6" cy="-6" r="18" fill="#1e1b4b" opacity="0.8" />
            <text x="0" y="3" fill="#e0e7ff" fontSize="11" textAnchor="middle" fontWeight="600">
              Nucleus
            </text>
          </g>

          {/* Chloroplasts with Thylakoid Stacks */}
          <g transform="translate(160, 115) rotate(-15)">
            <ellipse cx="0" cy="0" rx="36" ry="20" fill="url(#chloroplastGrad)" stroke="#86efac" strokeWidth="1.5" />
            <line x1="-20" y1="-5" x2="20" y2="-5" stroke="#14532d" strokeWidth="2" />
            <line x1="-22" y1="2" x2="22" y2="2" stroke="#14532d" strokeWidth="2" />
            <line x1="-18" y1="8" x2="18" y2="8" stroke="#14532d" strokeWidth="2" />
          </g>

          <g transform="translate(130, 260) rotate(25)">
            <ellipse cx="0" cy="0" rx="34" ry="18" fill="url(#chloroplastGrad)" stroke="#86efac" strokeWidth="1.5" />
            <line x1="-18" y1="-4" x2="18" y2="-4" stroke="#14532d" strokeWidth="2" />
            <line x1="-20" y1="2" x2="20" y2="2" stroke="#14532d" strokeWidth="2" />
          </g>

          {/* Mitochondria with Cristae Foldings */}
          <g transform="translate(440, 220) rotate(-30)">
            <ellipse cx="0" cy="0" rx="32" ry="16" fill="#b45309" stroke="#fcd34d" strokeWidth="1.5" />
            <path d="M -22 0 Q -10 -8 0 0 Q 10 8 22 0" fill="none" stroke="#fef3c7" strokeWidth="2" />
          </g>

          {/* Golgi Apparatus Cisternae */}
          <g transform="translate(435, 115)">
            <path d="M -30 -12 Q 0 -22 30 -12" fill="none" stroke="#f472b6" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M -26 -4 Q 0 -14 26 -4" fill="none" stroke="#ec4899" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M -28 4 Q 0 -6 28 4" fill="none" stroke="#db2777" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="36" cy="-8" r="3" fill="#fbcfe8" />
            <circle cx="-34" cy="2" r="3.5" fill="#fbcfe8" />
          </g>

          {/* Interactive Hotspot Pins */}
          {hotspots.map((spot) => {
            const isSelected = activeHotspot?.id === spot.id;
            const px = (spot.x / 100) * 600;
            const py = (spot.y / 100) * 380;

            return (
              <g
                key={`hotspot-${spot.id}`}
                className="cursor-pointer transition-transform hover:scale-110"
                onClick={() => setActiveHotspot(spot)}
              >
                {/* Outer pulsing ring */}
                <circle
                  cx={px}
                  cy={py}
                  r={isSelected ? "16" : "12"}
                  fill={isSelected ? "rgba(59, 130, 246, 0.4)" : "rgba(255, 255, 255, 0.2)"}
                  className={isSelected ? "animate-pulse" : ""}
                />
                <circle
                  cx={px}
                  cy={py}
                  r="7"
                  fill={isSelected ? "#3b82f6" : "#ffffff"}
                  stroke="#1e293b"
                  strokeWidth="2"
                />
                <circle cx={px} cy={py} r="2.5" fill={isSelected ? "#ffffff" : "#0f172a"} />
              </g>
            );
          })}
        </svg>

        {/* Tip prompt at bottom */}
        <div className="absolute bottom-3 left-3 flex items-center gap-1.5 text-xs text-slate-200 bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/15">
          <Info className="w-3.5 h-3.5 text-sky-400" />
          <span>Click any hotspot pin to inspect physiological organelle functions</span>
        </div>
      </div>

      {/* Inspector Detail Panel (Right Side) */}
      <div className={`w-full lg:w-72 p-5 rounded-2xl border flex flex-col justify-between ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
        {activeHotspot ? (
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-blue-600 dark:text-blue-400 mb-1 tracking-wide uppercase">
              <span>{activeHotspot.category || 'Cellular Organelle'}</span>
            </div>
            <h3 className={`text-lg font-bold mb-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {activeHotspot.title}
            </h3>
            <p className={`text-sm leading-relaxed mb-4 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {activeHotspot.description}
            </p>
            {activeHotspot.details && (
              <div className={`p-3 rounded-xl border text-xs leading-relaxed ${isDark ? 'bg-[#06080d] border-white/10 text-slate-400' : 'bg-white border-slate-200 text-slate-600'}`}>
                <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Ultrastructure & Biochemical Role
                </div>
                {activeHotspot.details}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center h-full text-slate-500 py-8">
            <Info className="w-8 h-8 mb-2 opacity-50" />
            <p className="text-sm">Select an organelle pin to view details</p>
          </div>
        )}

        {/* Hotspot quick list */}
        <div className={`mt-4 pt-4 border-t ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
          <div className="text-[11px] font-medium text-slate-400 mb-2">Organelles List</div>
          <div className="flex flex-wrap gap-1.5">
            {hotspots.map(h => (
              <button
                key={`btn-${h.id}`}
                onClick={() => setActiveHotspot(h)}
                className={`px-2.5 py-1 text-xs rounded-lg transition-colors cursor-pointer ${
                  activeHotspot?.id === h.id
                    ? 'bg-blue-600 text-white font-medium shadow-sm'
                    : isDark
                      ? 'bg-[#0d0f15] text-slate-400 hover:text-white border border-white/10'
                      : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
                }`}
              >
                {h.title.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
