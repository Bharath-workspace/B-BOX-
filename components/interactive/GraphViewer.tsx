import React, { useState, useRef } from 'react';
import { Activity, Crosshair } from 'lucide-react';
import { InteractiveUISpec } from '../../types';

interface GraphViewerProps {
  spec: InteractiveUISpec;
  theme: 'light' | 'dark';
}

export const GraphViewer: React.FC<GraphViewerProps> = ({ spec, theme }) => {
  const isDark = theme === 'dark';

  const [amplitude, setAmplitude] = useState<number>(spec.initialData?.amplitude || 1.5);
  const [frequency, setFrequency] = useState<number>(spec.initialData?.frequency || 1.0);
  const [phase, setPhase] = useState<number>(spec.initialData?.phase || 0.0);
  const [showCosine, setShowCosine] = useState<boolean>(true);
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  // Math mapping: x from -2π to +2π (approx -6.28 to +6.28)
  // SVG box: 600x300, center at (300, 150)
  const scaleX = 42; // pixels per unit x
  const scaleY = 40; // pixels per unit y
  const cx = 300;
  const cy = 150;

  // Handle pointer tracking
  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    const svgX = (clientX / rect.width) * 600;
    const mathX = (svgX - cx) / scaleX;
    const mathY = amplitude * Math.sin(frequency * mathX + phase);

    setHoverCoords({
      x: Math.round(mathX * 100) / 100,
      y: Math.round(mathY * 100) / 100
    });
  };

  const handlePointerLeave = () => {
    setHoverCoords(null);
  };

  // Generate sine path
  const sinePath = Array.from({ length: 120 }).map((_, i) => {
    const xPixel = (i / 119) * 600;
    const mathX = (xPixel - cx) / scaleX;
    const mathY = amplitude * Math.sin(frequency * mathX + phase);
    const yPixel = cy - mathY * scaleY;
    return `${i === 0 ? 'M' : 'L'} ${xPixel.toFixed(1)} ${yPixel.toFixed(1)}`;
  }).join(' ');

  // Generate cosine path
  const cosinePath = Array.from({ length: 120 }).map((_, i) => {
    const xPixel = (i / 119) * 600;
    const mathX = (xPixel - cx) / scaleX;
    const mathY = amplitude * Math.cos(frequency * mathX + phase);
    const yPixel = cy - mathY * scaleY;
    return `${i === 0 ? 'M' : 'L'} ${xPixel.toFixed(1)} ${yPixel.toFixed(1)}`;
  }).join(' ');

  return (
    <div className="flex flex-col w-full h-full gap-4">
      {/* Coordinate Canvas */}
      <div className={`relative w-full h-[320px] rounded-2xl overflow-hidden border ${isDark ? 'bg-[#06080d] border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
        <svg
          ref={svgRef}
          viewBox="0 0 600 300"
          className="w-full h-full cursor-crosshair"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          {/* Grid lines */}
          {[-6, -4, -2, 2, 4, 6].map(v => (
            <line
              key={`grid-x-${v}`}
              x1={cx + v * scaleX}
              y1="0"
              x2={cx + v * scaleX}
              y2="300"
              stroke={isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)"}
              strokeWidth="1"
            />
          ))}
          {[-3, -2, -1, 1, 2, 3].map(v => (
            <line
              key={`grid-y-${v}`}
              x1="0"
              y1={cy - v * scaleY}
              x2="600"
              y2={cy - v * scaleY}
              stroke={isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)"}
              strokeWidth="1"
            />
          ))}

          {/* Axes */}
          <line x1="0" y1={cy} x2="600" y2={cy} stroke={isDark ? "#475569" : "#cbd5e1"} strokeWidth="1.5" />
          <line x1={cx} y1="0" x2={cx} y2="300" stroke={isDark ? "#475569" : "#cbd5e1"} strokeWidth="1.5" />

          {/* Ticks and Labels */}
          <text x={cx + 10} y={15} fill={isDark ? "#94a3b8" : "#64748b"} fontSize="10" fontFamily="monospace">y</text>
          <text x={585} y={cy - 8} fill={isDark ? "#94a3b8" : "#64748b"} fontSize="10" fontFamily="monospace">x</text>

          {/* Sine Wave */}
          <path d={sinePath} fill="none" stroke="#3b82f6" strokeWidth="2.5" />

          {/* Cosine Wave */}
          {showCosine && (
            <path d={cosinePath} fill="none" stroke="#10b981" strokeWidth="2" strokeDasharray="4 3" opacity="0.8" />
          )}

          {/* Cursor Crosshair Tracker */}
          {hoverCoords && (
            <>
              <line
                x1={cx + hoverCoords.x * scaleX}
                y1="0"
                x2={cx + hoverCoords.x * scaleX}
                y2="300"
                stroke="rgba(59, 130, 246, 0.4)"
                strokeDasharray="2 2"
              />
              <line
                x1="0"
                y1={cy - hoverCoords.y * scaleY}
                x2="600"
                y2={cy - hoverCoords.y * scaleY}
                stroke="rgba(59, 130, 246, 0.4)"
                strokeDasharray="2 2"
              />
              <circle
                cx={cx + hoverCoords.x * scaleX}
                cy={cy - hoverCoords.y * scaleY}
                r="5"
                fill="#3b82f6"
              />
            </>
          )}
        </svg>

        {/* Telemetry Indicator */}
        <div className={`absolute top-3 left-3 flex items-center gap-2 text-xs font-mono tabular-nums backdrop-blur-md px-3 py-1.5 rounded-lg border ${
          isDark
            ? 'text-slate-300 bg-[#080a0f]/85 border-white/15'
            : 'text-slate-700 bg-white/85 border-slate-200/90 shadow-xs'
        }`}>
          <Crosshair className="w-3.5 h-3.5 text-blue-500" />
          {hoverCoords ? (
            <span>x: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{hoverCoords.x}</strong>, y: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{hoverCoords.y}</strong></span>
          ) : (
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Hover crosshair over plot to inspect coordinates</span>
          )}
        </div>

        {/* Legend */}
        <div className={`absolute top-3 right-3 flex items-center gap-3 backdrop-blur-md px-3 py-1.5 rounded-lg border text-xs ${
          isDark
            ? 'bg-[#080a0f]/85 border-white/15 text-slate-300'
            : 'bg-white/85 border-slate-200/90 text-slate-700 shadow-xs'
        }`}>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-1 bg-blue-500 rounded-sm" />
            <span>y = A·sin(ωx + φ)</span>
          </span>
          <button
            onClick={() => setShowCosine(!showCosine)}
            className={`flex items-center gap-1.5 transition-opacity cursor-pointer ${showCosine ? 'opacity-100' : 'opacity-40'}`}
          >
            <span className="w-2.5 h-1 bg-emerald-500 rounded-sm" />
            <span>cos(x)</span>
          </button>
        </div>
      </div>

      {/* Sliders */}
      <div className={`grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl border ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
        <div>
          <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
            <span>Amplitude (A)</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{amplitude.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min="0.2"
            max="3.0"
            step="0.1"
            value={amplitude}
            onChange={e => setAmplitude(Number(e.target.value))}
            className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
            <span>Frequency (ω)</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{frequency.toFixed(2)} rad/s</span>
          </div>
          <input
            type="range"
            min="0.25"
            max="4.0"
            step="0.25"
            value={frequency}
            onChange={e => setFrequency(Number(e.target.value))}
            className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
            <span>Phase Shift (φ)</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{phase.toFixed(2)} rad</span>
          </div>
          <input
            type="range"
            min="0"
            max="3.14"
            step="0.1"
            value={phase}
            onChange={e => setPhase(Number(e.target.value))}
            className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};
