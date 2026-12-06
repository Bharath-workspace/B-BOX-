import React, { useCallback, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Box,
  CheckCircle2,
  Compass,
  Info,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
  ArrowLeft,
  ArrowRight,
  Square,
  Plus,
  Minus,
  RefreshCw,
} from 'lucide-react';
import { Interactive3DControl, Interactive3DReadout, InteractiveUISpec } from '../../types';
import { ThreeDLearningEngine, ThreeDLearningEngineHandle } from './ThreeDLearningEngine';

interface Interactive3DCardProps {
  spec: InteractiveUISpec;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
}

const ACCENT_VALUE_CLASS: Record<string, string> = {
  blue: 'text-blue-600 dark:text-blue-400',
  cyan: 'text-cyan-600 dark:text-cyan-400',
  emerald: 'text-emerald-600 dark:text-emerald-400',
  amber: 'text-amber-600 dark:text-amber-400',
  rose: 'text-rose-600 dark:text-rose-400',
  neutral: 'text-slate-900 dark:text-slate-100',
};

export const Interactive3DCard: React.FC<Interactive3DCardProps> = ({
  spec,
  theme,
  uiStyle = 'glass',
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const sceneSpec = spec.scene3D;

  const engineRef = useRef<ThreeDLearningEngineHandle | null>(null);
  const [params, setParams] = useState<Record<string, number | boolean | string>>(
    () => ({ ...(sceneSpec?.initialParams || {}) })
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [readouts, setReadouts] = useState<Interactive3DReadout[]>([]);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(
    sceneSpec?.parts?.[0]?.id || null
  );

  const selectedPart = useMemo(() => {
    if (!sceneSpec?.parts || sceneSpec.parts.length === 0) return null;
    return sceneSpec.parts.find((p) => p.id === selectedPartId) || sceneSpec.parts[0];
  }, [sceneSpec?.parts, selectedPartId]);

  const handleResetAll = useCallback(() => {
    setParams({ ...(sceneSpec?.initialParams || {}) });
    setIsPlaying(true);
    engineRef.current?.resetScene();
  }, [sceneSpec?.initialParams]);

  const handleControlAction = useCallback(
    (ctrl: Interactive3DControl) => {
      if (ctrl.action === 'push_right') {
        setIsPlaying(true);
        setParams((prev) => ({
          ...prev,
          pushDirection: 1,
          appliedForceMag: Math.max(40, Number(prev.appliedForceMag ?? 180)),
        }));
      } else if (ctrl.action === 'push_left') {
        setIsPlaying(true);
        setParams((prev) => ({
          ...prev,
          pushDirection: -1,
          appliedForceMag: Math.max(40, Number(prev.appliedForceMag ?? 180)),
        }));
      } else if (ctrl.action === 'stop_push') {
        setParams((prev) => ({ ...prev, pushDirection: 0 }));
      } else if (ctrl.action === 'increase_force') {
        setParams((prev) => ({
          ...prev,
          appliedForceMag: Math.min(500, Number(prev.appliedForceMag ?? 180) + 40),
        }));
      } else if (ctrl.action === 'decrease_force') {
        setParams((prev) => ({
          ...prev,
          appliedForceMag: Math.max(0, Number(prev.appliedForceMag ?? 180) - 40),
        }));
      } else if (ctrl.action === 'reverse_polarity') {
        setParams((prev) => ({
          ...prev,
          polarity: Number(prev.polarity ?? 1) >= 0 ? -1 : 1,
        }));
      } else if (ctrl.action === 'reset_sim') {
        handleResetAll();
      } else if (ctrl.action === 'toggle_play') {
        setIsPlaying((p) => !p);
      }
    },
    [handleResetAll]
  );

  if (!sceneSpec) return null;

  const actionControls = sceneSpec.controls.filter((c) => c.kind === 'action');
  const tuningControls = sceneSpec.controls.filter((c) => c.kind !== 'action');

  return (
    <div
      className={`glass-enter-smooth w-full flex flex-col gap-5 my-3 ${
        isFullscreen
          ? `fixed inset-0 z-[180] p-4 sm:p-6 overflow-y-auto ${
              isDark ? 'bg-[#060911] text-white' : 'bg-[#eef4ff] text-slate-900'
            }`
          : ''
      }`}
    >
      <div
        className={`w-full rounded-3xl border transition-all p-5 sm:p-6 flex flex-col gap-5 ${
          isGlass
            ? `glass-card glass-surface ${isDark ? 'text-white' : 'text-slate-900'}`
            : isDark
              ? 'bg-[#080b12] border-white/10 text-white shadow-xl'
              : 'bg-white border-slate-200 text-slate-900 shadow-md'
        }`}
      >
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200/60 dark:border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-1">
              <Box className="w-3.5 h-3.5 shrink-0" />
              <span>
                B-Box Interactive 3D · {sceneSpec.domain.replace(/_/g, ' ')}
              </span>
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

          <div className="flex items-center gap-1.5 shrink-0 self-start">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                isPlaying
                  ? isGlass
                    ? 'glass-btn-primary'
                    : 'bg-blue-600 text-white hover:bg-blue-700'
                  : isGlass
                    ? 'glass-btn-grey'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
              }`}
              title={isPlaying ? 'Pause simulation' : 'Play simulation'}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Reset Simulation & Parameters"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen 3D Workspace'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Concise Description + Optional Scientific Simplification Notice */}
        {(spec.description || sceneSpec.scientificNotice) && (
          <div className="space-y-2.5">
            {spec.description && (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {spec.description}
              </p>
            )}
            {sceneSpec.scientificNotice && (
              <div
                className={`flex items-start gap-2 px-3.5 py-2.5 rounded-xl text-[11px] sm:text-xs border ${
                  isDark
                    ? 'bg-sky-950/30 border-sky-500/20 text-sky-200'
                    : 'bg-sky-50/90 border-sky-200/80 text-sky-900'
                }`}
              >
                <Info className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                <span>{sceneSpec.scientificNotice}</span>
              </div>
            )}
          </div>
        )}

        {/* 3D WebGL Canvas Stage (solid/rgba HUD over WebGL — zero backdrop-filter over canvas) */}
        <div
          className={`relative w-full rounded-2xl overflow-hidden border ${
            isFullscreen ? 'h-[52vh] min-h-[340px]' : 'h-[340px] sm:h-[430px]'
          } ${isDark ? 'border-white/10 bg-[#070a12]' : 'border-slate-200/80 bg-[#e9eff6]'}`}
        >
          <ThreeDLearningEngine
            ref={engineRef}
            spec={sceneSpec}
            params={params}
            isPlaying={isPlaying}
            theme={theme}
            onReadoutsUpdate={setReadouts}
            onPartSelected={(partId) => setSelectedPartId(partId)}
            fallbackTitle={spec.title}
            fallbackDescription={spec.description}
          />

          {/* Top-Left Camera Preset Pills / Buttons inside Canvas (solid rgba, no backdrop-filter) */}
          {sceneSpec.camera?.presets && sceneSpec.camera.presets.length > 0 && (
            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 z-10 pointer-events-auto">
              {sceneSpec.camera.presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => engineRef.current?.applyPreset(preset.position, preset.target)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                    isDark
                      ? 'bg-[#0b1120]/90 hover:bg-[#172138] text-slate-200 border-white/15'
                      : 'bg-white/95 hover:bg-slate-100 text-slate-800 border-slate-300 shadow-xs'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          {/* Top-Right Camera Orbit Controls inside Canvas */}
          <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10 pointer-events-auto">
            <button
              type="button"
              onClick={() => engineRef.current?.zoomIn()}
              className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                isDark
                  ? 'bg-[#0b1120]/90 hover:bg-[#172138] text-slate-200 border-white/15'
                  : 'bg-white/95 hover:bg-slate-100 text-slate-800 border-slate-300 shadow-xs'
              }`}
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.zoomOut()}
              className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                isDark
                  ? 'bg-[#0b1120]/90 hover:bg-[#172138] text-slate-200 border-white/15'
                  : 'bg-white/95 hover:bg-slate-100 text-slate-800 border-slate-300 shadow-xs'
              }`}
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.resetCamera()}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                isDark
                  ? 'bg-[#0b1120]/90 hover:bg-[#172138] text-slate-200 border-white/15'
                  : 'bg-white/95 hover:bg-slate-100 text-slate-800 border-slate-300 shadow-xs'
              }`}
              title="Reset Camera View"
            >
              <Compass className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset View</span>
            </button>
          </div>

          {/* Bottom 1-line Interaction Instruction Strip */}
          <div
            className={`absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-[11px] pointer-events-none ${
              isDark
                ? 'bg-[#0b1120]/88 border-white/10 text-slate-300'
                : 'bg-white/92 border-slate-300/80 text-slate-700'
            }`}
          >
            <span className="truncate">{sceneSpec.instructionHint}</span>
            <span className="hidden md:inline font-mono text-[10px] opacity-70 shrink-0">
              Drag: Rotate · Scroll/Pinch: Zoom · Right-Drag: Pan
            </span>
          </div>
        </div>

        {/* Synchronized Live Physics / Scientific Readout Cards */}
        {readouts.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {readouts.map((item) => (
              <div
                key={item.id}
                className={`p-3 rounded-2xl border ${
                  isGlass
                    ? 'glass-surface'
                    : isDark
                      ? 'bg-[#0b101b] border-white/10'
                      : 'bg-slate-50 border-slate-200/90'
                }`}
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate mb-0.5">
                  {item.label}
                </div>
                <div className={`text-sm sm:text-base font-bold font-mono truncate ${ACCENT_VALUE_CLASS[item.accent || 'neutral']}`}>
                  {item.value}
                  {item.unit ? (
                    <span className="text-[11px] font-sans font-medium opacity-75 ml-1">
                      {item.unit}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Interactive Action Buttons Row (e.g. Push Left / Push Right / Stop Push / Increase Force / Reset) */}
        {actionControls.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {actionControls.map((ctrl) => {
              const isPushLeftActive = ctrl.action === 'push_left' && Number(params.pushDirection) < 0;
              const isPushRightActive = ctrl.action === 'push_right' && Number(params.pushDirection) > 0;
              const isStopActive = ctrl.action === 'stop_push' && Number(params.pushDirection) === 0;
              const isActive = isPushLeftActive || isPushRightActive || isStopActive;

              const icon =
                ctrl.action === 'push_left' ? (
                  <ArrowLeft className="w-3.5 h-3.5" />
                ) : ctrl.action === 'push_right' ? (
                  <ArrowRight className="w-3.5 h-3.5" />
                ) : ctrl.action === 'stop_push' ? (
                  <Square className="w-3 h-3" />
                ) : ctrl.action === 'increase_force' ? (
                  <Plus className="w-3.5 h-3.5" />
                ) : ctrl.action === 'decrease_force' ? (
                  <Minus className="w-3.5 h-3.5" />
                ) : ctrl.action === 'reverse_polarity' ? (
                  <RefreshCw className="w-3.5 h-3.5" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                );

              return (
                <button
                  key={ctrl.id}
                  type="button"
                  onClick={() => handleControlAction(ctrl)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-all active:scale-95 ${
                    isActive
                      ? isGlass
                        ? 'glass-btn-primary border-transparent'
                        : 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : isGlass
                        ? 'glass-btn-grey'
                        : isDark
                          ? 'bg-[#0e1422] hover:bg-white/10 text-slate-200 border-white/10'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                  }`}
                >
                  {icon}
                  <span>{ctrl.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Sliders, Toggles, & Mode Selector Controls */}
        {tuningControls.length > 0 && (
          <div
            className={`p-4 rounded-2xl border space-y-4 ${
              isGlass
                ? 'glass-surface'
                : isDark
                  ? 'bg-[#0b101b] border-white/10'
                  : 'bg-slate-50/90 border-slate-200/80'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-500" />
              <span>Live Interactive Parameters (Zero-Latency Local Simulation)</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {tuningControls.map((ctrl) => {
                const currentVal = params[ctrl.id] ?? ctrl.defaultValue;

                if (ctrl.kind === 'toggle') {
                  const checked = Boolean(currentVal);
                  return (
                    <div
                      key={ctrl.id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${
                        isDark ? 'bg-black/25 border-white/10' : 'bg-white border-slate-200/80'
                      }`}
                    >
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {ctrl.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setParams((p) => ({ ...p, [ctrl.id]: !checked }))}
                        className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          checked
                            ? 'bg-emerald-600 text-white'
                            : isDark
                              ? 'bg-white/10 text-slate-300'
                              : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {checked ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  );
                }

                if (ctrl.kind === 'button_group' && ctrl.options && ctrl.options.length > 0) {
                  return (
                    <div key={ctrl.id} className="md:col-span-2 flex flex-col gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {ctrl.label}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {ctrl.options.map((opt) => {
                          const active = String(currentVal) === String(opt.value);
                          return (
                            <button
                              key={`${ctrl.id}-${opt.value}`}
                              type="button"
                              onClick={() => setParams((p) => ({ ...p, [ctrl.id]: opt.value }))}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-all ${
                                active
                                  ? isGlass
                                    ? 'glass-btn-primary border-transparent'
                                    : 'bg-blue-600 text-white border-blue-600'
                                  : isGlass
                                    ? 'glass-btn-grey'
                                    : isDark
                                      ? 'bg-[#101626] text-slate-300 border-white/10 hover:bg-white/10'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                // Default: numeric slider
                const numVal = Number(currentVal ?? ctrl.min ?? 0);
                return (
                  <div key={ctrl.id} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {ctrl.label}
                      </span>
                      <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                        {numVal}
                        {ctrl.unit ? ` ${ctrl.unit}` : ''}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min ?? 0}
                      max={ctrl.max ?? 100}
                      step={ctrl.step ?? 1}
                      value={numVal}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setParams((prev) => ({ ...prev, [ctrl.id]: val }));
                      }}
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Clickable 3D Part Inspector (when domain defines anatomical/planetary/organelle parts) */}
        {sceneSpec.parts && sceneSpec.parts.length > 0 && (
          <div
            className={`p-4 rounded-2xl border space-y-3 ${
              isGlass
                ? 'glass-surface'
                : isDark
                  ? 'bg-[#0b101b] border-white/10'
                  : 'bg-slate-50/90 border-slate-200/80'
            }`}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {sceneSpec.parts.map((part) => {
                const active = selectedPart?.id === part.id;
                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => setSelectedPartId(part.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-all ${
                      active
                        ? isGlass
                          ? 'glass-btn-primary border-transparent'
                          : 'bg-blue-600 text-white border-blue-600'
                        : isGlass
                          ? 'glass-btn-grey'
                          : isDark
                            ? 'bg-[#101626] text-slate-300 border-white/10 hover:bg-white/10'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {part.name}
                  </button>
                );
              })}
            </div>
            {selectedPart && (
              <div
                className={`p-3.5 rounded-xl border ${
                  isDark ? 'bg-black/30 border-white/10' : 'bg-white border-slate-200/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {selectedPart.name}
                  </span>
                  {selectedPart.category && (
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      {selectedPart.category}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedPart.summary}
                </p>
                {selectedPart.details && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    {selectedPart.details}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Formulas & Scientific Equations */}
        {spec.formulas && spec.formulas.length > 0 && (
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/10">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2.5">
              Key Equations & Governing Principles
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {spec.formulas.map((f, i) => (
                <div
                  key={`3d-formula-${i}`}
                  className={`p-3.5 rounded-xl border text-xs ${
                    isGlass
                      ? 'glass-surface'
                      : isDark
                        ? 'bg-[#0b101b] border-white/10'
                        : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {f.label}
                  </div>
                  <div className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400 mb-1">
                    {f.formula}
                  </div>
                  {f.explanation && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal">
                      {f.explanation}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Scientific Takeaways */}
        {spec.educationalTakeaways && spec.educationalTakeaways.length > 0 && (
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/10">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
              Core Scientific & Conceptual Takeaways
            </span>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {spec.educationalTakeaways.map((takeaway, idx) => (
                <li key={`3d-takeaway-${idx}`} className="flex items-start gap-2.5 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{takeaway}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Concise Companion Explanation */}
      {spec.summaryExplanation && (
        <div
          className={`p-5 sm:p-6 rounded-3xl border ${
            isGlass
              ? `glass-card glass-surface ${isDark ? 'text-slate-200' : 'text-slate-800'}`
              : isDark
                ? 'bg-[#080b12] border-white/10 text-slate-200'
                : 'bg-slate-50/85 border-slate-200/80 text-slate-800'
          }`}
        >
          <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{spec.summaryExplanation}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
};

export default Interactive3DCard;
