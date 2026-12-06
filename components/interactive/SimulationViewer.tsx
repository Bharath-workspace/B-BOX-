import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Compass, Activity, Eye, EyeOff } from 'lucide-react';
import { InteractiveUISpec } from '../../types';

interface SimulationViewerProps {
  spec: InteractiveUISpec;
  theme: 'light' | 'dark';
}

export const SimulationViewer: React.FC<SimulationViewerProps> = ({ spec, theme }) => {
  const isDark = theme === 'dark';
  const isOrbit = (spec.initialData?.simulationType || 'orbit') === 'orbit';
  const isProjectile = spec.initialData?.simulationType === 'projectile';

  // Orbit parameters
  const [semiMajorAxis, setSemiMajorAxis] = useState<number>(spec.initialData?.semiMajorAxis || 180);
  const [eccentricity, setEccentricity] = useState<number>(spec.initialData?.eccentricity ?? 0.35);
  const [starMass, setStarMass] = useState<number>(spec.initialData?.starMass || 1.0);
  const [simSpeed, setSimSpeed] = useState<number>(1.0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [showTrail, setShowTrail] = useState<boolean>(true);
  const [showSweptArea, setShowSweptArea] = useState<boolean>(true);

  // Projectile parameters
  const [angle, setAngle] = useState<number>(spec.initialData?.angle || 45);
  const [velocity, setVelocity] = useState<number>(spec.initialData?.velocity || 42);
  const [gravity, setGravity] = useState<number>(spec.initialData?.gravity || 9.8);
  const [launchHeight, setLaunchHeight] = useState<number>(spec.initialData?.launchHeight || 0);

  // Animation states
  const [orbitAngle, setOrbitAngle] = useState<number>(0);
  const [projectileTime, setProjectileTime] = useState<number>(0);
  const animFrameRef = useRef<number | null>(null);
  const trailRef = useRef<Array<{ x: number; y: number }>>([]);

  // Compute orbital parameters
  const semiMinorAxis = semiMajorAxis * Math.sqrt(Math.max(0.01, 1 - eccentricity * eccentricity));
  const focalDistance = semiMajorAxis * eccentricity; // Center to star focus distance
  const orbitalPeriod = Math.round(2 * Math.PI * Math.sqrt(Math.pow(semiMajorAxis / 100, 3) / starMass) * 10) / 10;

  // Orbit animation loop
  useEffect(() => {
    if (!isOrbit || !isPlaying) return;

    let lastTime = performance.now();
    const animate = (time: number) => {
      const dt = (time - lastTime) / 1000;
      lastTime = time;

      setOrbitAngle(prevAngle => {
        // True anomaly approximation with Keplerian speedup at perihelion
        const rNorm = 1 - eccentricity * Math.cos(prevAngle);
        const angularVelocity = (1.2 * simSpeed * Math.sqrt(starMass)) / (rNorm * rNorm);
        const next = (prevAngle + angularVelocity * dt) % (2 * Math.PI);

        // Update trail
        const cx = 300, cy = 200;
        const px = cx - focalDistance + semiMajorAxis * Math.cos(next);
        const py = cy + semiMinorAxis * Math.sin(next);

        trailRef.current.push({ x: px, y: py });
        if (trailRef.current.length > 80) trailRef.current.shift();

        return next;
      });

      animFrameRef.current = requestAnimationFrame(animate);
    };

    animFrameRef.current = requestAnimationFrame(animate);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isOrbit, isPlaying, semiMajorAxis, eccentricity, starMass, simSpeed, semiMinorAxis, focalDistance]);

  // Projectile animation loop
  useEffect(() => {
    if (!isProjectile || !isPlaying) return;

    const angleRad = (angle * Math.PI) / 180;
    const vx = velocity * Math.cos(angleRad);
    const vy = velocity * Math.sin(angleRad);
    const totalFlightTime = (vy + Math.sqrt(vy * vy + 2 * gravity * launchHeight)) / gravity;

    let lastTime = performance.now();
    const animate = (time: number) => {
      const dt = (time - lastTime) / 1000;
      lastTime = time;

      setProjectileTime(prevT => {
        const nextT = prevT + dt * simSpeed * 1.5;
        if (nextT >= totalFlightTime) {
          return 0; // Loop flight
        }
        return nextT;
      });

      animFrameRef.current = requestAnimationFrame(animate);
    };

    animFrameRef.current = requestAnimationFrame(animate);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isProjectile, isPlaying, angle, velocity, gravity, launchHeight, simSpeed]);

  const handleReset = () => {
    setOrbitAngle(0);
    setProjectileTime(0);
    trailRef.current = [];
  };

  // Orbit position math
  const orbitCenterX = 300;
  const orbitCenterY = 200;
  const starX = orbitCenterX - focalDistance;
  const starY = orbitCenterY;
  const planetX = orbitCenterX - focalDistance + semiMajorAxis * Math.cos(orbitAngle);
  const planetY = orbitCenterY + semiMinorAxis * Math.sin(orbitAngle);
  const currentDistanceAU = Math.round(Math.hypot(planetX - starX, planetY - starY) / 10) / 10;
  const currentVelocityKmS = Math.round((29.8 * Math.sqrt(starMass * (2 / Math.max(0.2, currentDistanceAU) - 1 / (semiMajorAxis / 100)))) * 10) / 10;

  // Projectile math
  const projAngleRad = (angle * Math.PI) / 180;
  const pVx = velocity * Math.cos(projAngleRad);
  const pVy = velocity * Math.sin(projAngleRad);
  const pTotalTime = (pVy + Math.sqrt(pVy * pVy + 2 * gravity * launchHeight)) / gravity;
  const pMaxRange = pVx * pTotalTime;
  const pMaxHeight = launchHeight + (pVy * pVy) / (2 * gravity);

  // Scaled coordinates for 600x380 SVG
  const projScaleX = Math.min(500 / Math.max(10, pMaxRange), 4.5);
  const projScaleY = Math.min(260 / Math.max(10, pMaxHeight), 4.5);
  const groundY = 320;
  const startX = 60;
  const startY = groundY - launchHeight * projScaleY;

  const currentPx = startX + pVx * projectileTime * projScaleX;
  const currentPy = groundY - (launchHeight + pVy * projectileTime - 0.5 * gravity * projectileTime * projectileTime) * projScaleY;

  return (
    <div className="flex flex-col w-full h-full">
      {/* Simulation Stage / Viewport */}
      <div className={`relative w-full h-[340px] sm:h-[400px] rounded-2xl overflow-hidden border ${isDark ? 'bg-[#06080d] border-white/10' : 'bg-[#090d16] border-slate-200/80 shadow-sm'}`}>
        <svg viewBox="0 0 600 380" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
          <defs>
            <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="1" />
              <stop offset="40%" stopColor="#f59e0b" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#d97706" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="groundGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Grid Background */}
          <pattern id="simGrid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
          </pattern>
          <rect width="600" height="380" fill="url(#simGrid)" />

          {isOrbit ? (
            <>
              {/* Elliptical Orbit Path */}
              <ellipse
                cx={orbitCenterX}
                cy={orbitCenterY}
                rx={semiMajorAxis}
                ry={semiMinorAxis}
                fill="none"
                stroke="rgba(56, 189, 248, 0.35)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />

              {/* Major Axis Line */}
              <line
                x1={orbitCenterX - semiMajorAxis}
                y1={orbitCenterY}
                x2={orbitCenterX + semiMajorAxis}
                y2={orbitCenterY}
                stroke="rgba(255, 255, 255, 0.1)"
                strokeWidth="1"
              />

              {/* Kepler Swept Wedge */}
              {showSweptArea && (
                <path
                  d={`M ${starX} ${starY} L ${starX + Math.cos(orbitAngle - 0.25) * semiMajorAxis} ${starY + Math.sin(orbitAngle - 0.25) * semiMinorAxis} A ${semiMajorAxis} ${semiMinorAxis} 0 0 1 ${planetX} ${planetY} Z`}
                  fill="rgba(56, 189, 248, 0.15)"
                  stroke="rgba(56, 189, 248, 0.4)"
                  strokeWidth="1"
                />
              )}

              {/* Orbit Trail */}
              {showTrail && trailRef.current.map((pt, i) => (
                <circle
                  key={`trail-${i}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={Math.max(1, (i / trailRef.current.length) * 2.5)}
                  fill="rgba(56, 189, 248, 0.4)"
                  opacity={(i / trailRef.current.length) * 0.7}
                />
              ))}

              {/* Gravitational Center (Sun / Star) */}
              <circle cx={starX} cy={starY} r="32" fill="url(#starGlow)" />
              <circle cx={starX} cy={starY} r="14" fill="#fbbf24" filter="url(#glow)" />
              <text x={starX} y={starY - 22} textAnchor="middle" fill="#fde68a" fontSize="11" fontWeight="600" letterSpacing="0.5">
                Central Star (Focus)
              </text>

              {/* Vector line connecting Star and Planet */}
              <line
                x1={starX}
                y1={starY}
                x2={planetX}
                y2={planetY}
                stroke="rgba(251, 191, 36, 0.4)"
                strokeWidth="1"
              />

              {/* Orbiting Planet */}
              <circle cx={planetX} cy={planetY} r="9" fill="#38bdf8" filter="url(#glow)" />
              <circle cx={planetX} cy={planetY} r="4" fill="#ffffff" />
              <text x={planetX} y={planetY + 22} textAnchor="middle" fill="#e0f2fe" fontSize="11" fontWeight="600">
                Planet
              </text>
            </>
          ) : (
            <>
              {/* Projectile Ground */}
              <rect x="0" y={groundY} width="600" height="60" fill="url(#groundGrad)" />
              <line x1="0" y1={groundY} x2="600" y2={groundY} stroke="#475569" strokeWidth="2" />

              {/* Platform if launchHeight > 0 */}
              {launchHeight > 0 && (
                <rect
                  x={startX - 20}
                  y={startY}
                  width="30"
                  height={groundY - startY}
                  fill="#334155"
                  stroke="#64748b"
                  strokeWidth="1.5"
                />
              )}

              {/* Trajectory Parabola Arc */}
              <path
                d={Array.from({ length: 45 }).map((_, i) => {
                  const t = (i / 44) * pTotalTime;
                  const x = startX + pVx * t * projScaleX;
                  const y = groundY - (launchHeight + pVy * t - 0.5 * gravity * t * t) * projScaleY;
                  return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                }).join(' ')}
                fill="none"
                stroke="rgba(56, 189, 248, 0.45)"
                strokeWidth="2"
                strokeDasharray="5 4"
              />

              {/* Peak Height Indicator */}
              <circle
                cx={startX + pVx * (pVy / gravity) * projScaleX}
                cy={groundY - pMaxHeight * projScaleY}
                r="4"
                fill="#f59e0b"
              />
              <text
                x={startX + pVx * (pVy / gravity) * projScaleX}
                y={groundY - pMaxHeight * projScaleY - 10}
                textAnchor="middle"
                fill="#fbbf24"
                fontSize="10"
                fontFamily="monospace"
              >
                Apex: {Math.round(pMaxHeight)}m
              </text>

              {/* Cannon / Launcher base */}
              <circle cx={startX} cy={startY} r="8" fill="#64748b" />
              <line
                x1={startX}
                y1={startY}
                x2={startX + 24 * Math.cos(projAngleRad)}
                y2={startY - 24 * Math.sin(projAngleRad)}
                stroke="#94a3b8"
                strokeWidth="6"
                strokeLinecap="round"
              />

              {/* Projectile Body */}
              <circle cx={currentPx} cy={currentPy} r="7" fill="#38bdf8" filter="url(#glow)" />
              <circle cx={currentPx} cy={currentPy} r="3" fill="#ffffff" />
            </>
          )}
        </svg>

        {/* Live Telemetry Overlay in HUD */}
        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-200 bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/15">
          <Activity className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          {isOrbit ? (
            <>
              <span>r: <strong className="text-white">{currentDistanceAU}</strong> AU</span>
              <span>·</span>
              <span>v: <strong className="text-white">{currentVelocityKmS}</strong> km/s</span>
              <span>·</span>
              <span>Period: <strong className="text-white">{orbitalPeriod}</strong> yrs</span>
            </>
          ) : (
            <>
              <span>t: <strong className="text-white">{projectileTime.toFixed(1)}</strong> s</span>
              <span>·</span>
              <span>Range: <strong className="text-white">{Math.round(pMaxRange)}</strong> m</span>
              <span>·</span>
              <span>Max H: <strong className="text-white">{Math.round(pMaxHeight)}</strong> m</span>
            </>
          )}
        </div>

        {/* Controls Overlay Top-Right */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-black/75 backdrop-blur-md p-1 rounded-lg border border-white/15">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="p-1.5 text-slate-200 hover:text-white hover:bg-white/10 rounded-md transition-colors cursor-pointer"
            title={isPlaying ? "Pause Simulation" : "Play Simulation"}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            onClick={handleReset}
            className="p-1.5 text-slate-200 hover:text-white hover:bg-white/10 rounded-md transition-colors cursor-pointer"
            title="Reset Simulation"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          {isOrbit && (
            <button
              onClick={() => setShowSweptArea(!showSweptArea)}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${showSweptArea ? 'text-sky-400 bg-sky-500/20' : 'text-slate-400 hover:bg-white/10'}`}
              title="Toggle Kepler Swept Area"
            >
              <Compass className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Sliders Panel */}
      <div className={`mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-xl border ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
        {isOrbit ? (
          <>
            <div>
              <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
                <span>Semi-Major Axis (a)</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{semiMajorAxis} AU</span>
              </div>
              <input
                type="range"
                min="100"
                max="240"
                step="5"
                value={semiMajorAxis}
                onChange={e => setSemiMajorAxis(Number(e.target.value))}
                className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
                <span>Eccentricity (e)</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{eccentricity.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0"
                max="0.75"
                step="0.05"
                value={eccentricity}
                onChange={e => setEccentricity(Number(e.target.value))}
                className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
                <span>Star Mass (M☉)</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{starMass.toFixed(1)} M☉</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.5"
                step="0.1"
                value={starMass}
                onChange={e => setStarMass(Number(e.target.value))}
                className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
                <span>Speed Factor</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{simSpeed.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="2.5"
                step="0.1"
                value={simSpeed}
                onChange={e => setSimSpeed(Number(e.target.value))}
                className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
                <span>Launch Angle (θ)</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{angle}°</span>
              </div>
              <input
                type="range"
                min="10"
                max="85"
                step="1"
                value={angle}
                onChange={e => setAngle(Number(e.target.value))}
                className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
                <span>Initial Velocity (v₀)</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{velocity} m/s</span>
              </div>
              <input
                type="range"
                min="15"
                max="70"
                step="1"
                value={velocity}
                onChange={e => setVelocity(Number(e.target.value))}
                className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
                <span>Gravity (g)</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{gravity} m/s²</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setGravity(9.8)}
                  className={`flex-1 py-1 text-xs rounded border transition-colors ${gravity === 9.8 ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'}`}
                >
                  Earth
                </button>
                <button
                  type="button"
                  onClick={() => setGravity(1.6)}
                  className={`flex-1 py-1 text-xs rounded border transition-colors ${gravity === 1.6 ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'}`}
                >
                  Moon
                </button>
                <button
                  type="button"
                  onClick={() => setGravity(3.7)}
                  className={`flex-1 py-1 text-xs rounded border transition-colors ${gravity === 3.7 ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'}`}
                >
                  Mars
                </button>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
                <span>Platform Height</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{launchHeight} m</span>
              </div>
              <input
                type="range"
                min="0"
                max="50"
                step="5"
                value={launchHeight}
                onChange={e => setLaunchHeight(Number(e.target.value))}
                className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
