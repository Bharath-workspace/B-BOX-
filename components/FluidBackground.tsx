import React from 'react';

interface FluidBackgroundProps {
  theme: 'light' | 'dark';
  isGlassStyle?: boolean;
}

/**
 * Lightweight, GPU-composited orbital background strictly scoped to the 4 primary assistant views.
 * Zero heavy CSS blur() filters on giant layers — pure translate3d radial glows for 60/120fps stability.
 * Dark mode balance: ~35% pure AMOLED base (#020409), ~65% deep midnight blue / navy / restrained electric blue / subtle cyan.
 */
export const FluidBackground: React.FC<FluidBackgroundProps> = React.memo(({ theme, isGlassStyle = true }) => {
  const isDark = theme === 'dark';

  if (!isGlassStyle) {
    return (
      <div
        aria-hidden="true"
        className={`fixed inset-0 pointer-events-none transition-colors duration-200 z-0 ${
          isDark ? 'bg-black' : 'bg-slate-50'
        }`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0 select-none"
      style={{
        backgroundColor: isDark ? '#020409' : '#F6FAFF',
        backgroundImage: isDark
          ? 'radial-gradient(ellipse 90% 70% at 50% 0%, rgba(11, 25, 56, 0.72) 0%, rgba(2, 4, 9, 0.96) 76%)'
          : 'linear-gradient(145deg, #F6FAFF 0%, #EAF3FF 52%, #EFF5FF 100%)',
        transition: 'background-color 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* Layer 1: Primary Deep Midnight & Electric Blue GPU Orbit (Zero blur() filter bottleneck) */}
      <div
        className="absolute w-[780px] h-[780px] sm:w-[1040px] sm:h-[1040px] rounded-full animate-ambient-1"
        style={{
          top: '-24%',
          right: '-14%',
          background: isDark
            ? 'radial-gradient(circle, rgba(37, 99, 235, 0.24) 0%, rgba(15, 39, 92, 0.34) 38%, transparent 72%)'
            : 'radial-gradient(circle, rgba(96, 165, 250, 0.38) 0%, rgba(191, 219, 254, 0.20) 44%, transparent 74%)',
        }}
      />

      {/* Layer 2: Secondary Navy & Restrained Cyan Drift */}
      <div
        className="absolute w-[700px] h-[700px] sm:w-[960px] sm:h-[960px] rounded-full animate-ambient-2"
        style={{
          top: '22%',
          left: '-18%',
          background: isDark
            ? 'radial-gradient(circle, rgba(6, 182, 212, 0.14) 0%, rgba(11, 25, 56, 0.42) 42%, transparent 72%)'
            : 'radial-gradient(circle, rgba(103, 232, 249, 0.32) 0%, rgba(186, 230, 253, 0.20) 46%, transparent 74%)',
        }}
      />

      {/* Layer 3: Subtle Bottom Electric Blue Anchor */}
      <div
        className="absolute w-[740px] h-[740px] sm:w-[980px] sm:h-[980px] rounded-full animate-ambient-3"
        style={{
          bottom: '-24%',
          right: '4%',
          background: isDark
            ? 'radial-gradient(circle, rgba(29, 78, 216, 0.20) 0%, rgba(11, 25, 56, 0.36) 44%, transparent 74%)'
            : 'radial-gradient(circle, rgba(147, 197, 253, 0.34) 0%, rgba(219, 234, 254, 0.18) 46%, transparent 74%)',
        }}
      />
    </div>
  );
});

export default FluidBackground;
