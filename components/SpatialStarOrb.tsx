import React from 'react';

interface SpatialStarOrbProps {
  className?: string;
  size?: number;
  theme?: 'light' | 'dark';
}

export const SpatialStarOrb: React.FC<SpatialStarOrbProps> = React.memo(({
  className = '',
  size = 88,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Balanced Outer Ambient Cyan/Blue Halo */}
      <div
        className="absolute inset-0 rounded-full blur-xl transition-opacity duration-300"
        style={{
          opacity: isDark ? 0.72 : 0.62,
          background: isDark
            ? 'radial-gradient(circle, rgba(59, 130, 246, 0.48) 0%, rgba(6, 182, 212, 0.24) 48%, transparent 74%)'
            : 'radial-gradient(circle, rgba(59, 130, 246, 0.34) 0%, rgba(56, 189, 248, 0.20) 50%, transparent 76%)',
          transform: 'scale(1.14)',
        }}
      />

      {/* Liquid Glass Orb Sphere */}
      <div
        className="relative w-full h-full rounded-full overflow-hidden transition-transform duration-500 hover:scale-[1.04]"
        style={{
          background: isDark
            ? 'radial-gradient(circle at var(--ambient-x, 32%) var(--ambient-y, 28%), rgba(255, 255, 255, 0.42) 0%, rgba(125, 211, 252, 0.22) 30%, rgba(29, 78, 216, 0.42) 72%, rgba(8, 10, 16, 0.92) 100%)'
            : 'radial-gradient(circle at var(--ambient-x, 32%) var(--ambient-y, 28%), rgba(255, 255, 255, 0.96) 0%, rgba(219, 234, 254, 0.80) 38%, rgba(147, 197, 253, 0.56) 75%, rgba(59, 130, 246, 0.36) 100%)',
          border: isDark
            ? '1.5px solid rgba(255, 255, 255, 0.30)'
            : '1.5px solid rgba(255, 255, 255, 0.94)',
          boxShadow: isDark
            ? 'inset 0 2px 6px rgba(255, 255, 255, 0.50), inset 0 -6px 12px rgba(30, 58, 138, 0.50), 0 12px 28px -8px rgba(37, 99, 235, 0.42)'
            : 'inset 0 3px 8px rgba(255, 255, 255, 0.98), inset 0 -6px 14px rgba(59, 130, 246, 0.26), 0 12px 28px -8px rgba(37, 99, 235, 0.24)',
          backdropFilter: 'blur(16px)',
        }}
      >
        {/* Specular Liquid Reflection Crescent */}
        <div
          className="absolute top-1 left-2.5 w-3/4 h-2/5 rounded-full pointer-events-none"
          style={{
            opacity: isDark ? 0.65 : 0.85,
            background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.82) 0%, rgba(255, 255, 255, 0) 100%)',
            filter: 'blur(1px)',
            transform: 'rotate(-16deg)',
          }}
        />

        {/* 4-Point Blue Star Centered */}
        <div className="absolute inset-0 flex items-center justify-center">
          <svg
            viewBox="0 0 24 24"
            className="w-[48%] h-[48%]"
            style={{
              filter: isDark
                ? 'drop-shadow(0 0 8px rgba(96, 165, 250, 0.95))'
                : 'drop-shadow(0 2px 8px rgba(37, 99, 235, 0.45))',
            }}
          >
            <defs>
              <linearGradient id={isDark ? 'starGradDark' : 'starGradLight'} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={isDark ? '#e0f2fe' : '#60a5fa'} />
                <stop offset="55%" stopColor={isDark ? '#60a5fa' : '#2563eb'} />
                <stop offset="100%" stopColor={isDark ? '#38bdf8' : '#1d4ed8'} />
              </linearGradient>
            </defs>
            <path
              fill={`url(#${isDark ? 'starGradDark' : 'starGradLight'})`}
              d="M12 0C12 6.627 6.627 12 0 12C6.627 12 12 17.373 12 24C12 17.373 17.373 12 24 12C17.373 12 12 6.627 12 0Z"
            />
          </svg>
        </div>
      </div>
    </div>
  );
});

export default SpatialStarOrb;
