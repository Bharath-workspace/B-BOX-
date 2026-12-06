import React from 'react';

/**
 * High-fidelity vector illustrations matching the 8 Style Templates in the reference design.
 * Scalable, lightweight, instant-loading, and completely self-contained.
 */
export const StyleTemplateThumbnails: Record<string, React.FC<{ className?: string }>> = {
  'paper-style': ({ className = 'w-full h-full' }) => (
    <svg viewBox="0 0 320 200" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <defs>
        <linearGradient id="paperSky" x1="0" y1="0" x2="0" y2="200" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE68A" />
          <stop offset="0.5" stopColor="#FCA5A5" />
          <stop offset="1" stopColor="#93C5FD" />
        </linearGradient>
        <filter id="paperShadow" x="-10%" y="-10%" width="120%" height="130%" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodOpacity="0.18" />
        </filter>
        <filter id="paperDeepShadow" x="-10%" y="-10%" width="120%" height="130%" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodOpacity="0.25" />
        </filter>
      </defs>
      {/* Sky Base */}
      <rect width="320" height="200" fill="url(#paperSky)" />
      {/* Sun Circle cut-out */}
      <circle cx="230" cy="65" r="32" fill="#FEF08A" filter="url(#paperShadow)" />
      {/* Layer 1: Distant Paper Mountains */}
      <path d="M0 130L70 70L160 140L230 85L320 150V200H0V130Z" fill="#7DD3FC" filter="url(#paperShadow)" />
      {/* Layer 2: Midground Mountain Ridge */}
      <path d="M0 145L100 95L190 160L270 115L320 165V200H0V145Z" fill="#38BDF8" filter="url(#paperDeepShadow)" />
      {/* Layer 3: Foreground Pine Trees Papercut */}
      <path d="M-20 170L40 125L90 175L150 135L220 185L290 145L340 185V200H-20V170Z" fill="#0284C7" filter="url(#paperDeepShadow)" />
      {/* Water Cutout */}
      <path d="M0 180C60 175 120 185 180 180C240 175 280 182 320 180V200H0V180Z" fill="#0369A1" />
      {/* Paper cut ripple highlights */}
      <path d="M40 188C80 186 120 189 160 188" stroke="#E0F2FE" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
      <path d="M200 192C230 191 260 193 290 192" stroke="#E0F2FE" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
    </svg>
  ),

  'ghibli-style': ({ className = 'w-full h-full' }) => (
    <svg viewBox="0 0 320 200" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <defs>
        <linearGradient id="ghibliSky" x1="0" y1="0" x2="0" y2="150" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="0.6" stopColor="#60A5FA" />
          <stop offset="1" stopColor="#BAE6FD" />
        </linearGradient>
        <linearGradient id="hillGreen1" x1="0" y1="100" x2="0" y2="200" gradientUnits="userSpaceOnUse">
          <stop stopColor="#86EFAC" />
          <stop offset="1" stopColor="#22C55E" />
        </linearGradient>
        <linearGradient id="hillGreen2" x1="0" y1="130" x2="0" y2="200" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4ADE80" />
          <stop offset="1" stopColor="#15803D" />
        </linearGradient>
      </defs>
      {/* Sky */}
      <rect width="320" height="200" fill="url(#ghibliSky)" />
      {/* Fluffy Painted Clouds */}
      <circle cx="80" cy="50" r="35" fill="white" opacity="0.9" />
      <circle cx="120" cy="45" r="45" fill="white" opacity="0.95" />
      <circle cx="160" cy="55" r="30" fill="white" opacity="0.9" />
      <circle cx="250" cy="40" r="38" fill="white" opacity="0.85" />
      <circle cx="280" cy="50" r="28" fill="white" opacity="0.9" />
      <rect x="50" y="55" width="130" height="30" fill="white" opacity="0.95" rx="15" />
      <rect x="220" y="45" width="80" height="25" fill="white" opacity="0.88" rx="12" />
      {/* Rolling Hills */}
      <path d="M-20 140C60 110 140 150 220 130C280 115 320 135 340 140V200H-20V140Z" fill="url(#hillGreen1)" />
      <path d="M0 160C80 135 180 170 260 145C290 140 320 155 340 160V200H0V160Z" fill="url(#hillGreen2)" />
      {/* Nostalgic Character with Backpack Silhouette */}
      <circle cx="115" cy="120" r="7" fill="#B45309" />
      <path d="M112 127C110 135 110 145 110 155H120C120 145 120 135 118 127Z" fill="#D97706" />
      {/* Backpack */}
      <rect x="106" y="130" width="6" height="12" rx="3" fill="#92400E" />
      {/* Meadow flower specks */}
      <circle cx="50" cy="175" r="2" fill="#FEF08A" />
      <circle cx="85" cy="185" r="2" fill="#F472B6" />
      <circle cx="150" cy="178" r="2.5" fill="#FEF08A" />
      <circle cx="210" cy="182" r="2" fill="#FFFFFF" />
      <circle cx="270" cy="175" r="2.5" fill="#F472B6" />
    </svg>
  ),

  'sketch-style': ({ className = 'w-full h-full' }) => (
    <svg viewBox="0 0 320 200" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Paper texture base */}
      <rect width="320" height="200" fill="#F4F4F5" />
      {/* Subtle blueprint draft grid */}
      <defs>
        <pattern id="sketchGrid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#E4E4E7" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width="320" height="200" fill="url(#sketchGrid)" />
      {/* SUV Pencil Contour Lines */}
      <g stroke="#3F3F46" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.85">
        {/* Car Roof & Pillars */}
        <path d="M90 75H195L230 105H270C276 105 280 110 280 116V135H50V118C50 110 56 105 65 105H110L90 75Z" />
        {/* Windows */}
        <path d="M96 82H135V105H85L96 82Z" />
        <path d="M142 82H190L218 105H142V82Z" />
        {/* Wheel Arches */}
        <path d="M70 135C70 120 95 120 95 135" />
        <path d="M215 135C215 120 240 120 240 135" />
        {/* Wheels */}
        <circle cx="82" cy="135" r="16" stroke="#27272A" strokeWidth="2.2" />
        <circle cx="82" cy="135" r="9" stroke="#71717A" strokeWidth="1.2" />
        <circle cx="228" cy="135" r="16" stroke="#27272A" strokeWidth="2.2" />
        <circle cx="228" cy="135" r="9" stroke="#71717A" strokeWidth="1.2" />
        {/* Front Grille & Headlight */}
        <path d="M265 112H278V125H265Z" />
        <line x1="268" y1="116" x2="275" y2="116" />
        <line x1="268" y1="120" x2="275" y2="120" />
      </g>
      {/* Expressive Crosshatching */}
      <g stroke="#71717A" strokeWidth="0.9" opacity="0.6">
        <line x1="55" y1="122" x2="75" y2="135" />
        <line x1="60" y1="120" x2="80" y2="133" />
        <line x1="65" y1="118" x2="85" y2="131" />
        <line x1="145" y1="115" x2="175" y2="135" />
        <line x1="150" y1="113" x2="180" y2="133" />
        <line x1="155" y1="111" x2="185" y2="131" />
        {/* Ground shadow hatch */}
        <line x1="40" y1="153" x2="290" y2="153" strokeWidth="1.4" stroke="#52525B" />
        <line x1="60" y1="156" x2="270" y2="156" />
      </g>
    </svg>
  ),

  'cartoon-style': ({ className = 'w-full h-full' }) => (
    <svg viewBox="0 0 320 200" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <defs>
        <radialGradient id="cartoonBg" cx="50%" cy="50%" r="50%">
          <stop stopColor="#FEF08A" />
          <stop offset="1" stopColor="#F59E0B" />
        </radialGradient>
      </defs>
      {/* Warm cheerful background */}
      <rect width="320" height="200" fill="url(#cartoonBg)" />
      {/* Decorative Autumn Leaves */}
      <circle cx="50" cy="40" r="12" fill="#F97316" opacity="0.7" />
      <circle cx="270" cy="50" r="14" fill="#EA580C" opacity="0.75" />
      <circle cx="290" cy="110" r="10" fill="#EF4444" opacity="0.65" />
      <circle cx="35" cy="130" r="11" fill="#F59E0B" opacity="0.7" />
      {/* Corgi Character */}
      {/* Body */}
      <ellipse cx="160" cy="140" rx="60" ry="45" fill="#EA580C" stroke="#7C2D12" strokeWidth="3.5" />
      <ellipse cx="160" cy="145" rx="36" ry="28" fill="#FFFFFF" />
      {/* Head */}
      <circle cx="160" cy="95" r="42" fill="#EA580C" stroke="#7C2D12" strokeWidth="3.5" />
      {/* White blaze on face */}
      <path d="M148 65C148 65 155 85 160 85C165 85 172 65 172 65L176 115C170 125 150 125 144 115L148 65Z" fill="#FFFFFF" />
      {/* Corgi Ears */}
      <path d="M125 70L100 25C95 15 115 15 125 35L138 65Z" fill="#EA580C" stroke="#7C2D12" strokeWidth="3" />
      <path d="M110 35C108 30 115 28 120 38L132 60H122L110 35Z" fill="#FCA5A5" />
      <path d="M195 70L220 25C225 15 205 15 195 35L182 65Z" fill="#EA580C" stroke="#7C2D12" strokeWidth="3" />
      <path d="M210 35C212 30 205 28 200 38L188 60H198L210 35Z" fill="#FCA5A5" />
      {/* Eyes */}
      <ellipse cx="142" cy="92" rx="6" ry="8" fill="#1C1917" />
      <circle cx="140" cy="89" r="2.5" fill="#FFFFFF" />
      <ellipse cx="178" cy="92" rx="6" ry="8" fill="#1C1917" />
      <circle cx="176" cy="89" r="2.5" fill="#FFFFFF" />
      {/* Snout & Smile */}
      <ellipse cx="160" cy="104" rx="7" ry="5" fill="#1C1917" />
      <path d="M153 108C156 113 164 113 167 108" stroke="#1C1917" strokeWidth="2.5" strokeLinecap="round" />
      {/* Green Collar with Medal */}
      <path d="M132 128C145 136 175 136 188 128" stroke="#16A34A" strokeWidth="7" strokeLinecap="round" />
      <circle cx="160" cy="138" r="6" fill="#FBBF24" stroke="#B45309" strokeWidth="1.5" />
    </svg>
  ),

  'realistic-style': ({ className = 'w-full h-full' }) => (
    <svg viewBox="0 0 320 200" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <defs>
        <linearGradient id="photoSky" x1="0" y1="0" x2="0" y2="110" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1E3A8A" />
          <stop offset="0.6" stopColor="#3B82F6" />
          <stop offset="1" stopColor="#93C5FD" />
        </linearGradient>
        <linearGradient id="waterReflect" x1="0" y1="120" x2="0" y2="200" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0284C7" />
          <stop offset="0.5" stopColor="#0369A1" />
          <stop offset="1" stopColor="#082F49" />
        </linearGradient>
      </defs>
      {/* Sky */}
      <rect width="320" height="120" fill="url(#photoSky)" />
      {/* Distant Snow-capped Mountain Peaks */}
      <polygon points="40,110 95,35 155,110" fill="#334155" />
      <polygon points="95,35 110,65 95,70 80,65" fill="#FFFFFF" />
      <polygon points="120,110 180,20 245,110" fill="#1E293B" />
      <polygon points="180,20 200,55 180,65 160,55" fill="#FFFFFF" />
      <polygon points="210,110 265,45 320,110" fill="#334155" />
      <polygon points="265,45 280,70 265,75 250,70" fill="#FFFFFF" />
      {/* Pine Tree Forest Ridge */}
      <path d="M0 115C30 112 60 116 90 113C130 115 170 111 210 114C250 112 290 116 320 113V125H0V115Z" fill="#064E3B" />
      {/* Crystal Clear Alpine Lake */}
      <rect y="120" width="320" height="80" fill="url(#waterReflect)" />
      {/* Realistic Mountain Water Inverted Reflection */}
      <g opacity="0.35" transform="scale(1, -1) translate(0, -240)">
        <polygon points="120,110 180,20 245,110" fill="#075985" />
        <polygon points="180,20 200,55 180,65 160,55" fill="#E0F2FE" />
      </g>
      {/* Subtle Horizontal Water Ripples */}
      <line x1="20" y1="135" x2="100" y2="135" stroke="#BAE6FD" strokeWidth="1.2" opacity="0.6" />
      <line x1="140" y1="142" x2="260" y2="142" stroke="#BAE6FD" strokeWidth="1.2" opacity="0.7" />
      <line x1="60" y1="158" x2="190" y2="158" stroke="#E0F2FE" strokeWidth="1.5" opacity="0.5" />
      <line x1="210" y1="168" x2="295" y2="168" stroke="#BAE6FD" strokeWidth="1.2" opacity="0.6" />
      <line x1="30" y1="180" x2="160" y2="180" stroke="#E0F2FE" strokeWidth="1.5" opacity="0.4" />
    </svg>
  ),

  'cyberpunk-style': ({ className = 'w-full h-full' }) => (
    <svg viewBox="0 0 320 200" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <defs>
        <linearGradient id="cyberSky" x1="0" y1="0" x2="0" y2="200" gradientUnits="userSpaceOnUse">
          <stop stopColor="#090514" />
          <stop offset="0.5" stopColor="#1E0B36" />
          <stop offset="1" stopColor="#0B132B" />
        </linearGradient>
      </defs>
      {/* Deep Cyber Night Sky */}
      <rect width="320" height="200" fill="url(#cyberSky)" />
      {/* Distant Neon Glow Fog */}
      <circle cx="160" cy="90" r="80" fill="#D946EF" opacity="0.25" filter="blur(20px)" />
      <circle cx="230" cy="110" r="60" fill="#06B6D4" opacity="0.3" filter="blur(20px)" />
      {/* Futuristic Skyscraper Silhouettes */}
      <rect x="20" y="40" width="45" height="130" fill="#0F172A" stroke="#C026D3" strokeWidth="1.5" />
      <rect x="75" y="65" width="38" height="105" fill="#0B0F19" stroke="#06B6D4" strokeWidth="1.2" />
      <rect x="125" y="25" width="55" height="145" fill="#0F172A" stroke="#EC4899" strokeWidth="1.8" />
      <rect x="190" y="50" width="48" height="120" fill="#0B0F19" stroke="#3B82F6" strokeWidth="1.2" />
      <rect x="250" y="35" width="50" height="135" fill="#0F172A" stroke="#06B6D4" strokeWidth="1.5" />
      {/* Neon Holographic Window Grids */}
      <g fill="#06B6D4" opacity="0.85">
        <rect x="135" y="35" width="4" height="6" />
        <rect x="145" y="35" width="4" height="6" />
        <rect x="155" y="35" width="4" height="6" />
        <rect x="135" y="48" width="4" height="6" fill="#F43F5E" />
        <rect x="145" y="48" width="4" height="6" fill="#F43F5E" />
        <rect x="155" y="48" width="4" height="6" />
        <rect x="135" y="62" width="4" height="6" />
        <rect x="155" y="62" width="4" height="6" fill="#A855F7" />
        <rect x="260" y="45" width="30" height="3" fill="#E11D48" />
        <rect x="260" y="55" width="30" height="3" fill="#06B6D4" />
        <rect x="30" y="60" width="25" height="4" fill="#A855F7" />
      </g>
      {/* Wet Cyberpunk Asphalt Highway with Neon Reflections */}
      <polygon points="0,170 320,170 320,200 0,200" fill="#050811" />
      <line x1="0" y1="170" x2="320" y2="170" stroke="#D946EF" strokeWidth="2.5" />
      {/* Neon Street Road Grid Lines */}
      <line x1="160" y1="170" x2="120" y2="200" stroke="#06B6D4" strokeWidth="2" opacity="0.9" />
      <line x1="160" y1="170" x2="200" y2="200" stroke="#EC4899" strokeWidth="2" opacity="0.9" />
      <line x1="160" y1="170" x2="160" y2="200" stroke="#FBBF24" strokeWidth="2" strokeDasharray="6 6" />
    </svg>
  ),

  'watercolor-style': ({ className = 'w-full h-full' }) => (
    <svg viewBox="0 0 320 200" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <defs>
        <linearGradient id="waterWash" x1="0" y1="0" x2="320" y2="200" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FEF3C7" />
          <stop offset="0.4" stopColor="#E0F2FE" />
          <stop offset="0.8" stopColor="#DCFCE7" />
          <stop offset="1" stopColor="#F3E8FF" />
        </linearGradient>
      </defs>
      {/* Paper Base with Soft Pigment Wash */}
      <rect width="320" height="200" fill="url(#waterWash)" />
      {/* Organic Watercolor Clouds/Blobs */}
      <path d="M40 30C70 15 110 35 130 20C150 40 180 25 210 35C240 20 270 45 250 65C230 85 190 70 160 80C120 70 80 85 50 65C30 45 30 35 40 30Z" fill="#93C5FD" opacity="0.45" />
      <path d="M180 50C220 30 270 45 285 70C300 95 260 115 230 110C200 120 170 100 160 85C150 70 160 55 180 50Z" fill="#FBCFE8" opacity="0.4" />
      {/* Countryside Cottage Silhouette */}
      <path d="M190 125L215 100L240 125V150H190V125Z" fill="#78350F" opacity="0.75" />
      <polygon points="185,125 215,95 245,125" fill="#DC2626" opacity="0.8" />
      {/* Chimney with soft smoke */}
      <rect x="228" y="90" width="6" height="15" fill="#78350F" opacity="0.8" />
      <circle cx="232" cy="80" r="5" fill="#CBD5E1" opacity="0.5" />
      <circle cx="236" cy="72" r="7" fill="#CBD5E1" opacity="0.4" />
      {/* Soft Wet Watercolor Greenery */}
      <path d="M0 145C40 130 90 155 140 140C190 150 250 135 320 148V200H0V145Z" fill="#4ADE80" opacity="0.6" />
      <path d="M0 165C60 155 130 175 190 160C250 170 290 160 320 165V200H0V165Z" fill="#059669" opacity="0.5" />
      {/* Flowing Water Pigment Bleed */}
      <path d="M0 175C50 170 100 185 150 178C200 185 260 175 320 180V200H0V175Z" fill="#38BDF8" opacity="0.65" />
    </svg>
  ),

  'minimal-style': ({ className = 'w-full h-full' }) => (
    <svg viewBox="0 0 320 200" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Clean warm neutral wall */}
      <rect width="320" height="200" fill="#F8FAFC" />
      {/* Architectural Light Beam */}
      <polygon points="120,0 220,0 300,200 170,200" fill="#F1F5F9" />
      {/* Wooden floor line */}
      <line x1="0" y1="165" x2="320" y2="165" stroke="#CBD5E1" strokeWidth="1.5" />
      <rect y="165" width="320" height="35" fill="#F1F5F9" opacity="0.6" />
      {/* Minimal Ceramic Planter Pot */}
      <path d="M75 125L80 165H110L115 125H75Z" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
      {/* Architectural Potted Plant Stems & Leaves */}
      <path d="M95 125V80C95 80 80 70 70 82C65 92 85 96 95 90" fill="#15803D" stroke="#166534" strokeWidth="1.2" />
      <path d="M95 105C95 105 110 90 125 100C130 110 110 118 95 110" fill="#22C55E" stroke="#166534" strokeWidth="1.2" />
      <path d="M95 85C95 85 100 55 112 60C120 70 105 82 95 80" fill="#16A34A" stroke="#166534" strokeWidth="1.2" />
      <path d="M95 95C95 95 75 88 65 100C60 110 80 115 95 102" fill="#4ADE80" stroke="#166534" strokeWidth="1.2" />
      {/* Minimal Modernist Bench */}
      <line x1="165" y1="135" x2="270" y2="135" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="180" y1="135" x2="180" y2="165" stroke="#64748B" strokeWidth="2.5" />
      <line x1="255" y1="135" x2="255" y2="165" stroke="#64748B" strokeWidth="2.5" />
      {/* Single minimal round cushion on bench */}
      <ellipse cx="205" cy="130" rx="14" ry="5" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.2" />
    </svg>
  )
};
