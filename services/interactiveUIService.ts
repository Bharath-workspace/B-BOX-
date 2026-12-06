import {
  Interactive3DCustomPrimitive,
  Interactive3DDomain,
  Interactive3DMoleculeAtom,
  Interactive3DMoleculeBond,
  Interactive3DMoleculeData,
  Interactive3DSpec,
  InteractiveUISpec,
  InteractiveUIType,
  SkillMode,
} from '../types';

export interface InteractiveIntentResult {
  intent: 'explicit' | 'opportunity' | 'none';
  type?: InteractiveUIType;
  domain?: Interactive3DDomain;
  topic?: string;
  reason?: string;
}

const VALID_3D_DOMAINS: Interactive3DDomain[] = [
  'force_motion',
  'solar_system',
  'human_heart',
  'molecule',
  'pulley_machine',
  'electric_motor',
  'circuit_3d',
  'geometry_3d',
  'cell_3d',
  'custom_primitives',
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeHexColor(input: any, fallback: string): string {
  return typeof input === 'string' && HEX_COLOR_RE.test(input.trim()) ? input.trim() : fallback;
}

function clampFinite(val: any, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeTuple3(
  raw: any,
  min: number,
  max: number,
  fallback: [number, number, number]
): [number, number, number] {
  if (!Array.isArray(raw) || raw.length < 3) return fallback;
  return [
    clampFinite(raw[0], min, max, fallback[0]),
    clampFinite(raw[1], min, max, fallback[1]),
    clampFinite(raw[2], min, max, fallback[2]),
  ];
}

/**
 * Strictly validate & sanitize AI-generated Interactive UI & 3D Simulation specs.
 * Prevents unbounded coordinates, huge geometry loops, or invalid primitives.
 */
export function sanitizeInteractiveSpec(
  raw: any,
  prompt: string,
  skillMode: SkillMode = SkillMode.GENERAL
): InteractiveUISpec {
  const isResearch = skillMode === SkillMode.RESEARCH;
  const fallbackPreset = PRESET_INTERACTIVE_SPECS.force_motion;

  if (!raw || typeof raw !== 'object') {
    return enrichSpecForMode(fallbackPreset, skillMode);
  }

  const rawType = String(raw.type || '').trim() as InteractiveUIType;
  const allowedTypes: InteractiveUIType[] = [
    '3d_simulation',
    'simulation',
    'calculator',
    'graph',
    'diagram',
    'algorithm',
    'quiz',
    'timeline',
    'component_preview',
  ];
  const type: InteractiveUIType = allowedTypes.includes(rawType) ? rawType : '3d_simulation';

  let scene3D: Interactive3DSpec | undefined;
  if (type === '3d_simulation' && raw.scene3D && typeof raw.scene3D === 'object') {
    const s = raw.scene3D;
    const rawDomain = String(s.domain || 'custom_primitives') as Interactive3DDomain;
    const domain: Interactive3DDomain = VALID_3D_DOMAINS.includes(rawDomain)
      ? rawDomain
      : 'custom_primitives';

    const controls = Array.isArray(s.controls)
      ? s.controls.slice(0, 10).map((c: any, idx: number) => ({
          id: String(c?.id || `param_${idx}`).slice(0, 48),
          label: String(c?.label || `Parameter ${idx + 1}`).slice(0, 64),
          kind: (['slider', 'toggle', 'button_group', 'action'].includes(c?.kind)
            ? c.kind
            : 'slider') as 'slider' | 'toggle' | 'button_group' | 'action',
          min: c?.min !== undefined ? clampFinite(c.min, -10000, 10000, 0) : 0,
          max: c?.max !== undefined ? clampFinite(c.max, -10000, 10000, 100) : 100,
          step: c?.step !== undefined ? clampFinite(c.step, 0.01, 1000, 1) : 1,
          defaultValue:
            typeof c?.defaultValue === 'boolean' ||
            typeof c?.defaultValue === 'number' ||
            typeof c?.defaultValue === 'string'
              ? c.defaultValue
              : 1,
          unit: c?.unit ? String(c.unit).slice(0, 16) : undefined,
          options: Array.isArray(c?.options)
            ? c.options.slice(0, 8).map((o: any) => ({
                label: String(o?.label || '').slice(0, 40),
                value: typeof o?.value === 'number' ? o.value : String(o?.value || ''),
              }))
            : undefined,
          action: c?.action,
        }))
      : [];

    const initialParams: Record<string, number | boolean | string> = {};
    if (s.initialParams && typeof s.initialParams === 'object') {
      Object.entries(s.initialParams)
        .slice(0, 16)
        .forEach(([k, v]) => {
          if (typeof v === 'number' && Number.isFinite(v)) initialParams[k] = v;
          else if (typeof v === 'boolean') initialParams[k] = v;
          else if (typeof v === 'string') initialParams[k] = v.slice(0, 64);
        });
    }
    controls.forEach((c) => {
      if (initialParams[c.id] === undefined && c.defaultValue !== undefined) {
        initialParams[c.id] = c.defaultValue;
      }
    });

    let customPrimitives: Interactive3DCustomPrimitive[] | undefined;
    if (Array.isArray(s.customPrimitives)) {
      const validShapes = ['box', 'sphere', 'cylinder', 'cone', 'torus', 'plane'] as const;
      customPrimitives = s.customPrimitives.slice(0, 48).map((p: any, idx: number) => ({
        id: String(p?.id || `prim_${idx}`).slice(0, 48),
        shape: validShapes.includes(p?.shape) ? p.shape : 'box',
        position: sanitizeTuple3(p?.position, -20, 20, [0, 1, 0]),
        rotation: sanitizeTuple3(p?.rotation, -Math.PI * 2, Math.PI * 2, [0, 0, 0]),
        scale: sanitizeTuple3(p?.scale, 0.05, 8, [1, 1, 1]),
        color: sanitizeHexColor(p?.color, '#3b82f6'),
        metalness: clampFinite(p?.metalness, 0, 1, 0.2),
        roughness: clampFinite(p?.roughness, 0.05, 1, 0.4),
        opacity: clampFinite(p?.opacity, 0.15, 1, 1),
        label: p?.label ? String(p.label).slice(0, 64) : undefined,
        orbitRadius: p?.orbitRadius ? clampFinite(p.orbitRadius, 0, 15, 0) : undefined,
        orbitSpeed: p?.orbitSpeed ? clampFinite(p.orbitSpeed, -10, 10, 0.8) : undefined,
        spinSpeed: p?.spinSpeed ? clampFinite(p.spinSpeed, -10, 10, 0) : undefined,
        bobAmplitude: p?.bobAmplitude ? clampFinite(p.bobAmplitude, 0, 3, 0) : undefined,
        bobSpeed: p?.bobSpeed ? clampFinite(p.bobSpeed, 0, 10, 2) : undefined,
        scaleParamId: p?.scaleParamId ? String(p.scaleParamId).slice(0, 48) : undefined,
        spinParamId: p?.spinParamId ? String(p.spinParamId).slice(0, 48) : undefined,
        moveXParamId: p?.moveXParamId ? String(p.moveXParamId).slice(0, 48) : undefined,
      }));
    }

    let molecule: Interactive3DMoleculeData | undefined;
    if (s.molecule && typeof s.molecule === 'object' && Array.isArray(s.molecule.atoms)) {
      const atoms: Interactive3DMoleculeAtom[] = s.molecule.atoms.slice(0, 64).map((a: any) => ({
        element: String(a?.element || 'C').slice(0, 4),
        color: sanitizeHexColor(a?.color, '#334155'),
        radius: clampFinite(a?.radius, 0.15, 1.4, 0.45),
        x: clampFinite(a?.x, -12, 12, 0),
        y: clampFinite(a?.y, -12, 12, 0),
        z: clampFinite(a?.z, -12, 12, 0),
        label: a?.label ? String(a.label).slice(0, 40) : undefined,
      }));
      const bonds: Interactive3DMoleculeBond[] = Array.isArray(s.molecule.bonds)
        ? s.molecule.bonds
            .slice(0, 128)
            .filter(
              (b: any) =>
                Number.isInteger(b?.from) &&
                Number.isInteger(b?.to) &&
                b.from >= 0 &&
                b.to >= 0 &&
                b.from < atoms.length &&
                b.to < atoms.length &&
                b.from !== b.to
            )
            .map((b: any) => ({
              from: b.from,
              to: b.to,
              order: b.order === 2 || b.order === 3 ? b.order : 1,
            }))
        : [];
      molecule = {
        id: s.molecule.id ? String(s.molecule.id).slice(0, 32) : 'custom',
        formula: String(s.molecule.formula || '').slice(0, 32),
        name: String(s.molecule.name || 'Molecule').slice(0, 64),
        geometry: String(s.molecule.geometry || '3D Molecular Structure').slice(0, 64),
        bondAngle: s.molecule.bondAngle ? String(s.molecule.bondAngle).slice(0, 32) : undefined,
        molarMass: s.molecule.molarMass ? String(s.molecule.molarMass).slice(0, 32) : undefined,
        atoms,
        bonds,
      };
    }

    scene3D = {
      domain,
      learningGoal: s.learningGoal ? String(s.learningGoal).slice(0, 180) : undefined,
      instructionHint: String(
        s.instructionHint || 'Drag to orbit in 3D, scroll to zoom, and adjust parameters below.'
      ).slice(0, 180),
      scientificNotice: s.scientificNotice ? String(s.scientificNotice).slice(0, 220) : undefined,
      depthMode: isResearch ? 'research' : 'general',
      controls,
      initialParams,
      camera: s.camera
        ? {
            position: sanitizeTuple3(s.camera.position, -45, 45, [6.5, 4.5, 8.5]),
            target: sanitizeTuple3(s.camera.target, -20, 20, [0, 1.2, 0]),
            minDistance: clampFinite(s.camera.minDistance, 1.2, 15, 2.2),
            maxDistance: clampFinite(s.camera.maxDistance, 8, 90, 38),
            presets: Array.isArray(s.camera.presets)
              ? s.camera.presets.slice(0, 4).map((pr: any, idx: number) => ({
                  id: String(pr?.id || `cam_${idx}`).slice(0, 32),
                  label: String(pr?.label || `View ${idx + 1}`).slice(0, 32),
                  position: sanitizeTuple3(pr?.position, -45, 45, [6.5, 4.5, 8.5]),
                  target: sanitizeTuple3(pr?.target, -20, 20, [0, 1.2, 0]),
                }))
              : undefined,
          }
        : undefined,
      parts: Array.isArray(s.parts)
        ? s.parts.slice(0, 12).map((pt: any, idx: number) => ({
            id: String(pt?.id || `part_${idx}`).slice(0, 48),
            name: String(pt?.name || `Part ${idx + 1}`).slice(0, 64),
            category: pt?.category ? String(pt.category).slice(0, 48) : undefined,
            summary: String(pt?.summary || '').slice(0, 280),
            details: pt?.details ? String(pt.details).slice(0, 400) : undefined,
          }))
        : undefined,
      molecule,
      customPrimitives,
    };
  }

  return {
    id: String(raw.id || `spec-${Date.now()}`).slice(0, 64),
    type: scene3D ? '3d_simulation' : type,
    title: String(raw.title || `Interactive 3D: ${prompt.slice(0, 48)}`).slice(0, 120),
    subtitle: raw.subtitle ? String(raw.subtitle).slice(0, 140) : '',
    description: String(raw.description || '').slice(0, 500),
    scene3D,
    initialData: raw.initialData || {},
    controls: Array.isArray(raw.controls) ? raw.controls : [],
    hotspots: Array.isArray(raw.hotspots) ? raw.hotspots : [],
    algorithmSteps: Array.isArray(raw.algorithmSteps) ? raw.algorithmSteps : undefined,
    algorithmPseudocode: Array.isArray(raw.algorithmPseudocode) ? raw.algorithmPseudocode : undefined,
    quizQuestions: Array.isArray(raw.quizQuestions) ? raw.quizQuestions : undefined,
    timelineEvents: Array.isArray(raw.timelineEvents) ? raw.timelineEvents : undefined,
    formulas: Array.isArray(raw.formulas) ? raw.formulas.slice(0, 6) : [],
    educationalTakeaways: Array.isArray(raw.educationalTakeaways)
      ? raw.educationalTakeaways.slice(0, 6).map((t: any) => String(t))
      : [],
    summaryExplanation: raw.summaryExplanation ? String(raw.summaryExplanation) : '',
  };
}

/**
 * Intelligent Intent & Opportunity Detection Engine
 * Mandatory Mode Availability:
 * - ENABLED in: General Assistant (SkillMode.GENERAL) & Research & Analysis (SkillMode.RESEARCH)
 * - STRICTLY DISABLED in: Creative Writing (SkillMode.CREATIVE) & Code Assistant (SkillMode.CODING)
 */
export function detectInteractiveIntent(
  userPrompt: string,
  skillMode: SkillMode = SkillMode.GENERAL
): InteractiveIntentResult {
  // Mandatory mode exclusions
  if (skillMode !== SkillMode.GENERAL && skillMode !== SkillMode.RESEARCH) {
    return { intent: 'none' };
  }

  const text = (userPrompt || '').trim().toLowerCase();
  if (!text || text.length < 3) return { intent: 'none' };

  // Never hijack explicit code / web development / file generation / image generation requests
  const excludedRequestPattern =
    /\b(html|css|javascript|js|typescript|ts|jsx|tsx|react|python|sql|java|cpp|c\+\+|php|rust|golang|source code|write code|generate code|script|webpage|web page|website|web app|frontend|backend|generate an image|draw a picture|create a photo|photorealistic)\b/i;
  if (excludedRequestPattern.test(text)) {
    return { intent: 'none' };
  }

  const detect3DDomain = (input: string): Interactive3DDomain | null => {
    if (/(force|newton|motion|push|friction|inertia|acceleration|f\s*=\s*ma|net force|mass and force)/i.test(input)) {
      return 'force_motion';
    }
    if (/(solar system|planet|orbit|kepler|planetary|saturn|mars|jupiter|venus|mercury|neptune|uranus)/i.test(input)) {
      return 'solar_system';
    }
    if (/(human heart|cardiac|ventricle|atrium|aorta|blood flow|cardiovascular|heartbeat)/i.test(input)) {
      return 'human_heart';
    }
    if (/(molecule|molecular|h2o|water molecule|co2|carbon dioxide|methane|ch4|ethanol|benzene|covalent bond|chemical bond|atom structure|3d atom)/i.test(input)) {
      return 'molecule';
    }
    if (/(pulley|block and tackle|simple machine|mechanical advantage|hoist|lever and pulley)/i.test(input)) {
      return 'pulley_machine';
    }
    if (/(electric motor|dc motor|armature|commutator|electromagnetic torque|stator|rotor)/i.test(input)) {
      return 'electric_motor';
    }
    if (/(ohm'?s law|electric circuit|voltage current resistance|resistor circuit|electron flow)/i.test(input)) {
      return 'circuit_3d';
    }
    if (/(cell structure|plant cell|animal cell|eukaryotic cell|organelle|mitochondria|chloroplast|nucleus of a cell)/i.test(input)) {
      return 'cell_3d';
    }
    if (/(3d geometry|volume of a sphere|volume of a cone|volume of a cylinder|surface area of a|polyhedron|solid geometry|mensuration)/i.test(input)) {
      return 'geometry_3d';
    }
    return null;
  };

  // Explicit interactive / 3D learning phrases
  const explicitKeywords = [
    'interactive 3d',
    '3d simulation',
    '3d model',
    'in 3d',
    '3d visualization',
    'visualize in 3d',
    'make this interactive',
    'make it interactive',
    'interactive simulation',
    'simulate this',
    'simulate',
    'interactive calculator',
    'interactive graph',
    'interactive diagram',
    'interactive quiz',
    'interactive timeline',
    'visualize this',
    'visualize the',
    'visualize sorting',
    'visualize algorithm',
    'interactive visualizer',
    'interactive experience',
    'interactive model',
    'build an interactive',
    'create an interactive',
    'make an interactive',
    'interactive physics',
    'interactive experiment',
  ];

  const hasExplicitIntent = explicitKeywords.some((kw) => text.includes(kw));
  const matched3DDomain = detect3DDomain(text);

  if (hasExplicitIntent) {
    if (matched3DDomain) {
      return {
        intent: 'explicit',
        type: '3d_simulation',
        domain: matched3DDomain,
        topic: text,
      };
    }
    if (/(interest|loan|mortgage|compound|savings|roi|bmi)/i.test(text)) {
      return { intent: 'explicit', type: 'calculator', topic: text };
    }
    if (/(graph|plot|sine|cosine|trig|wave)/i.test(text)) {
      return { intent: 'explicit', type: 'graph', topic: text };
    }
    if (/(sort|bubble|merge|binary search|algorithm)/i.test(text)) {
      return { intent: 'explicit', type: 'algorithm', topic: text };
    }
    if (/(quiz|trivia|mcq)/i.test(text)) {
      return { intent: 'explicit', type: 'quiz', topic: text };
    }
    if (/(timeline|chronology|milestones)/i.test(text)) {
      return { intent: 'explicit', type: 'timeline', topic: text };
    }
    if (/(projectile|pendulum)/i.test(text)) {
      return { intent: 'explicit', type: 'simulation', topic: text };
    }
    return {
      intent: 'explicit',
      type: '3d_simulation',
      domain: 'custom_primitives',
      topic: text,
    };
  }

  // Implicit Educational / Research Interactive 3D Opportunities
  const domainTopics: Array<{ domain: Interactive3DDomain; pattern: RegExp; topic: string }> = [
    {
      domain: 'force_motion',
      pattern: /(explain force and motion|force and motion|newton'?s (second |1st |2nd |3rd )?law|how force affects motion|net force and acceleration|push a box|sliding friction)/i,
      topic: 'Force, Mass & Newton\'s Laws (3D Physics)',
    },
    {
      domain: 'solar_system',
      pattern: /(explain the solar system|how do planets orbit|planetary orbits|kepler'?s law|solar system structure|orbital mechanics)/i,
      topic: 'Solar System & Planetary Orbits (3D)',
    },
    {
      domain: 'human_heart',
      pattern: /(human heart|how the heart pumps|chambers of the heart|cardiac blood flow|aorta and ventricles)/i,
      topic: 'Human Heart Anatomy & Blood Flow (3D)',
    },
    {
      domain: 'molecule',
      pattern: /(molecular structure|water molecule|h2o structure|methane molecule|benzene ring|ethanol molecule|carbon dioxide molecule|how atoms bond|covalent bonding in 3d)/i,
      topic: '3D Molecular Geometry & Bonding',
    },
    {
      domain: 'pulley_machine',
      pattern: /(how a pulley works|pulley system|block and tackle|mechanical advantage of pulley|simple machines pulley)/i,
      topic: 'Pulley & Mechanical Advantage (3D)',
    },
    {
      domain: 'electric_motor',
      pattern: /(how an electric motor works|dc electric motor|armature and commutator|electromagnetic motor)/i,
      topic: 'Electric Motor & Magnetic Torque (3D)',
    },
    {
      domain: 'circuit_3d',
      pattern: /(ohm'?s law|voltage current resistance|how an electrical circuit works)/i,
      topic: 'Ohm\'s Law & 3D Electron Flow Circuit',
    },
    {
      domain: 'cell_3d',
      pattern: /(structure of a cell|plant cell|animal cell|cell organelles|chloroplast and mitochondria)/i,
      topic: 'Eukaryotic Cell Organelles (3D Cutaway)',
    },
    {
      domain: 'geometry_3d',
      pattern: /(volume and surface area|3d geometric solids|volume of a sphere|volume of a cone|volume of a cylinder)/i,
      topic: '3D Solids Geometry & Mensuration',
    },
  ];

  for (const opp of domainTopics) {
    if (opp.pattern.test(text)) {
      return {
        intent: 'opportunity',
        type: '3d_simulation',
        domain: opp.domain,
        topic: opp.topic,
        reason: 'Explore this concept live in an interactive 3D environment.',
      };
    }
  }

  // Non-3D educational interactive opportunities (2D specialized visualizers)
  const classicOpportunities: Array<{ pattern: RegExp; type: InteractiveUIType; topic: string }> = [
    { pattern: /(projectile motion|trajectory of a ball|cannon launch|parabolic trajectory)/i, type: 'simulation', topic: 'Projectile Motion & Kinematics' },
    { pattern: /(compound interest|how does interest compound|loan amortization|mortgage calculation)/i, type: 'calculator', topic: 'Compound Interest & Capital Growth' },
    { pattern: /(bubble sort|how does bubble sort work|binary search|sorting algorithm visualization)/i, type: 'algorithm', topic: 'Algorithm Step Visualizer' },
    { pattern: /(sine wave|cosine wave|trigonometric functions|amplitude and frequency)/i, type: 'graph', topic: 'Wave Functions & Trigonometry' },
  ];

  for (const opp of classicOpportunities) {
    if (opp.pattern.test(text)) {
      return {
        intent: 'opportunity',
        type: opp.type,
        topic: opp.topic,
        reason: 'Visual interaction clarifies this concept faster than reading text alone.',
      };
    }
  }

  return { intent: 'none' };
}

/* ============================================================================
 * CURATED 3D INTERACTIVE LEARNING PRESETS + CLASSIC 2D SPECIALISTS
 * ========================================================================== */
export const PRESET_INTERACTIVE_SPECS: Record<string, InteractiveUISpec> = {
  force_motion: {
    id: 'force_motion_3d',
    type: '3d_simulation',
    title: 'Force, Mass & Newton’s Second Law (3D Lab)',
    subtitle: 'Interactive Newtonian Dynamics · F_net = m · a',
    description:
      'Apply pushing forces in either direction, vary object mass and surface friction, and observe real-time 3D motion, vector arrows, and kinematic telemetry.',
    scene3D: {
      domain: 'force_motion',
      learningGoal: 'Understand how net force, opposing friction/resistance, and mass determine acceleration and velocity.',
      instructionHint: 'Use Push Left / Push Right or sliders to test F_net = m · a in real time.',
      depthMode: 'general',
      camera: {
        position: [0, 5.2, 13.5],
        target: [0, 1.4, 0],
        minDistance: 5,
        maxDistance: 26,
        presets: [
          { id: 'front', label: 'Track View', position: [0, 5.2, 13.5], target: [0, 1.4, 0] },
          { id: 'iso', label: 'Isometric 3D', position: [8.5, 6.2, 10.5], target: [0, 1.3, 0] },
          { id: 'top', label: 'Overhead', position: [0, 14, 2.5], target: [0, 0.5, 0] },
        ],
      },
      initialParams: {
        appliedForceMag: 220,
        pushDirection: 1,
        mass: 30,
        opposingForce: 60,
        frictionEnabled: true,
      },
      controls: [
        { id: 'btn_push_left', label: 'Push Left', kind: 'action', action: 'push_left' },
        { id: 'btn_push_right', label: 'Push Right', kind: 'action', action: 'push_right' },
        { id: 'btn_stop_push', label: 'Stop Push', kind: 'action', action: 'stop_push' },
        { id: 'btn_inc_force', label: '+40 N Force', kind: 'action', action: 'increase_force' },
        { id: 'btn_dec_force', label: '-40 N Force', kind: 'action', action: 'decrease_force' },
        {
          id: 'appliedForceMag',
          label: 'Applied Force Magnitude',
          kind: 'slider',
          min: 0,
          max: 500,
          step: 10,
          defaultValue: 220,
          unit: 'N',
        },
        {
          id: 'mass',
          label: 'Crate Mass (m)',
          kind: 'slider',
          min: 5,
          max: 100,
          step: 5,
          defaultValue: 30,
          unit: 'kg',
        },
        {
          id: 'opposingForce',
          label: 'Opposing Friction / Drag Limit',
          kind: 'slider',
          min: 0,
          max: 300,
          step: 10,
          defaultValue: 60,
          unit: 'N',
        },
        {
          id: 'frictionEnabled',
          label: 'Surface Friction Active',
          kind: 'toggle',
          defaultValue: true,
        },
      ],
    },
    formulas: [
      {
        label: 'Newton’s Second Law',
        formula: 'F_net = F_applied - F_opposing = m · a',
        explanation: 'Acceleration is directly proportional to net force and inversely proportional to mass.',
      },
      {
        label: 'Velocity & Displacement Integration',
        formula: 'v(t + Δt) = v(t) + a·Δt   |   x(t + Δt) = x(t) + v·Δt',
        explanation: 'When net force drops to zero without friction, velocity remains constant (Newton’s First Law).',
      },
    ],
    educationalTakeaways: [
      'A blue arrow represents your applied push force; an amber arrow shows opposing friction; the green/red arrow above the crate shows net force.',
      'Increasing crate mass reduces acceleration for the exact same applied force (greater inertia).',
      'Toggle Surface Friction OFF and click Stop Push while moving to observe inertia in a frictionless environment.',
    ],
  },

  solar_system: {
    id: 'solar_system_3d',
    type: '3d_simulation',
    title: 'Solar System & Elliptical Planetary Orbits (3D)',
    subtitle: 'Keplerian Orbital Dynamics Across All 8 Planets',
    description:
      'Orbit freely around the Sun and eight planets. Adjust orbital time scale and eccentricity, toggle orbital path lines, and click any planet to inspect its orbital profile.',
    scene3D: {
      domain: 'solar_system',
      instructionHint: 'Click any planet in 3D space to inspect it, or tune orbital speed & eccentricity.',
      scientificNotice:
        'Educational scale notice: Planetary radii and orbital distances are compressed for simultaneous 3D visibility.',
      depthMode: 'general',
      camera: {
        position: [0, 17, 29],
        target: [0, 0, 0],
        minDistance: 6,
        maxDistance: 58,
        presets: [
          { id: 'overview', label: 'System Overview', position: [0, 17, 29], target: [0, 0, 0] },
          { id: 'ecliptic', label: 'Ecliptic Edge', position: [0, 2.2, 32], target: [0, 0, 0] },
          { id: 'inner', label: 'Inner Worlds', position: [0, 8, 12], target: [0, 0, 0] },
        ],
      },
      initialParams: {
        orbitalSpeed: 1.0,
        eccentricity: 0.12,
        showOrbits: true,
      },
      controls: [
        { id: 'orbitalSpeed', label: 'Orbital Time Scale', kind: 'slider', min: 0.1, max: 4.0, step: 0.1, defaultValue: 1.0, unit: 'x' },
        { id: 'eccentricity', label: 'Orbital Eccentricity (e)', kind: 'slider', min: 0, max: 0.45, step: 0.03, defaultValue: 0.12, unit: '' },
        { id: 'showOrbits', label: 'Show Orbital Ellipses', kind: 'toggle', defaultValue: true },
      ],
      parts: [
        { id: 'sun', name: 'Sun', category: 'G-Type Star', summary: 'Contains 99.86% of the Solar System’s mass, anchoring every planetary orbit.' },
        { id: 'mercury', name: 'Mercury', category: 'Terrestrial', summary: 'Innermost planet completing one fast revolution every 88 Earth days.' },
        { id: 'venus', name: 'Venus', category: 'Terrestrial', summary: 'Dense CO₂ atmosphere causing extreme greenhouse surface temperatures.' },
        { id: 'earth', name: 'Earth', category: 'Terrestrial', summary: 'Liquid water biosphere orbited by the Moon; 1.00 AU baseline distance.' },
        { id: 'mars', name: 'Mars', category: 'Terrestrial', summary: 'Iron-oxide surface with polar ice caps and 687-day orbital period.' },
        { id: 'jupiter', name: 'Jupiter', category: 'Gas Giant', summary: 'Largest planet; intense banded atmospheric storms and massive gravity well.' },
        { id: 'saturn', name: 'Saturn', category: 'Gas Giant', summary: 'Iconic icy ring system spanning hundreds of thousands of kilometers.' },
        { id: 'uranus', name: 'Uranus', category: 'Ice Giant', summary: 'Methane-tinted ice giant rotating on a steep ~98° axial tilt.' },
        { id: 'neptune', name: 'Neptune', category: 'Ice Giant', summary: 'Outermost major planet taking ~165 Earth years per solar orbit.' },
      ],
    },
    formulas: [
      { label: 'Kepler’s Third Law', formula: 'T² ∝ a³', explanation: 'Outer planets orbit much more slowly over vastly longer paths.' },
      { label: 'Newtonian Gravitation', formula: 'F = G · (M_sun · m_planet) / r²', explanation: 'Inward centripetal gravity bends inertial straight-line motion into closed orbits.' },
    ],
    educationalTakeaways: [
      'Inner planets like Mercury race around the Sun far faster than outer giants like Saturn and Neptune.',
      'Increasing eccentricity stretches circular orbits into ellipses with noticeable speed variation between perihelion and aphelion.',
    ],
  },

  human_heart: {
    id: 'human_heart_3d',
    type: '3d_simulation',
    title: 'Human Heart 3D Anatomy & Cardiac Cycle',
    subtitle: 'Four-Chamber Pumping Mechanics & Systemic/Pulmonary Blood Flow',
    description:
      'Inspect the oxygenated left heart (red) and deoxygenated right heart (blue), adjust heart rate (BPM), toggle X-ray cutaway view, and click chambers to inspect their physiological role.',
    scene3D: {
      domain: 'human_heart',
      instructionHint: 'Click heart chambers or vessels in 3D, adjust Heart Rate (BPM), or toggle X-Ray Cutaway.',
      scientificNotice:
        'Educational anatomy notice: Stylized 3D cardiac model showing simplified chamber geometry and circulatory flow paths.',
      depthMode: 'general',
      camera: {
        position: [0.6, 1.4, 6.2],
        target: [0, 0.2, 0],
        minDistance: 3,
        maxDistance: 14,
        presets: [
          { id: 'anterior', label: 'Anterior View', position: [0.6, 1.4, 6.2], target: [0, 0.2, 0] },
          { id: 'superior', label: 'Great Vessels', position: [0, 5.2, 3.2], target: [0, 0.8, 0] },
          { id: 'left_side', label: 'Left Ventricle', position: [-5.5, 1.2, 2.5], target: [0, 0.2, 0] },
        ],
      },
      initialParams: {
        bpm: 72,
        xrayMode: false,
        showBloodFlow: true,
      },
      controls: [
        { id: 'bpm', label: 'Heart Rate (BPM)', kind: 'slider', min: 40, max: 160, step: 2, defaultValue: 72, unit: 'BPM' },
        { id: 'xrayMode', label: 'X-Ray Chamber Cutaway', kind: 'toggle', defaultValue: false },
        { id: 'showBloodFlow', label: 'Circulatory Flow Particles', kind: 'toggle', defaultValue: true },
      ],
      parts: [
        { id: 'right_atrium', name: 'Right Atrium', category: 'Deoxygenated', summary: 'Receives oxygen-poor venous blood from the Superior & Inferior Vena Cava.' },
        { id: 'right_ventricle', name: 'Right Ventricle', category: 'Deoxygenated', summary: 'Pumps deoxygenated blood through the pulmonary trunk toward the lungs.' },
        { id: 'left_atrium', name: 'Left Atrium', category: 'Oxygenated', summary: 'Receives freshly oxygenated blood returning from the lungs via pulmonary veins.' },
        { id: 'left_ventricle', name: 'Left Ventricle', category: 'Oxygenated', summary: 'Thick-walled high-pressure pump propelling oxygenated blood into the Aorta.' },
        { id: 'aorta', name: 'Aortic Arch', category: 'Systemic Outflow', summary: 'Largest artery distributing oxygenated blood to the head, arms, and body.' },
        { id: 'pulmonary_artery', name: 'Pulmonary Trunk', category: 'Pulmonary Outflow', summary: 'Carries deoxygenated blood from the right ventricle to the lungs for gas exchange.' },
      ],
    },
    formulas: [
      { label: 'Cardiac Output', formula: 'CO = HR × SV', explanation: 'Cardiac Output (L/min) equals Heart Rate (BPM) multiplied by Stroke Volume (~70 mL/beat).' },
    ],
    educationalTakeaways: [
      'Atria contract slightly before ventricles during each cardiac cycle to top off ventricular filling.',
      'The left side (red) drives high-pressure systemic circulation to the entire body; the right side (blue) feeds low-pressure lung circulation.',
    ],
  },

  molecule: {
    id: 'molecule_3d',
    type: '3d_simulation',
    title: '3D Molecular Structure & Covalent Bonding',
    subtitle: 'Interactive VSEPR Bond Angles & Molecular Geometry',
    description:
      'Switch between real 3D molecules (H₂O, CO₂, CH₄, Ethanol, Benzene), toggle Ball-and-Stick vs Space-Filling atomic scale, and inspect individual atoms.',
    scene3D: {
      domain: 'molecule',
      instructionHint: 'Switch molecules below, adjust atomic scale, and click any atom in 3D to inspect.',
      depthMode: 'general',
      camera: {
        position: [0, 2.5, 7.2],
        target: [0, 0, 0],
        minDistance: 2.5,
        maxDistance: 16,
      },
      initialParams: {
        moleculeId: 'water',
        spaceFill: 1.0,
        autoRotate: true,
      },
      controls: [
        {
          id: 'moleculeId',
          label: 'Select Molecule',
          kind: 'button_group',
          defaultValue: 'water',
          options: [
            { label: 'Water (H₂O)', value: 'water' },
            { label: 'Carbon Dioxide (CO₂)', value: 'co2' },
            { label: 'Methane (CH₄)', value: 'methane' },
            { label: 'Ethanol (C₂H₅OH)', value: 'ethanol' },
            { label: 'Benzene (C₆H₆)', value: 'benzene' },
          ],
        },
        { id: 'spaceFill', label: 'Atomic Van der Waals Scale', kind: 'slider', min: 0.7, max: 1.9, step: 0.1, defaultValue: 1.0, unit: 'x' },
        { id: 'autoRotate', label: 'Auto Rotate Molecule', kind: 'toggle', defaultValue: true },
      ],
    },
    formulas: [
      { label: 'VSEPR Geometry Principle', formula: 'Lone Pairs + Bonded Atoms → 3D Angle', explanation: 'Electron pairs repel into minimum-energy 3D angles (e.g., 104.5° bent in H₂O, 109.5° tetrahedral in CH₄).' },
    ],
    educationalTakeaways: [
      'Double and triple bonds (such as C=O in CO₂ or conjugated rings in Benzene) restrict free bond rotation and tighten interatomic spacing.',
      'Water’s bent 104.5° VSEPR shape creates a permanent molecular dipole responsible for hydrogen bonding.',
    ],
  },

  pulley_machine: {
    id: 'pulley_machine_3d',
    type: '3d_simulation',
    title: 'Pulley System & Mechanical Advantage (3D Lab)',
    subtitle: 'Simple Machines · Block & Tackle Force Multiplication',
    description:
      'Compare a single fixed pulley (MA 1:1) with multi-sheave block-and-tackle rigs. Adjust load mass and pulling effort to test lifting equilibrium and acceleration.',
    scene3D: {
      domain: 'pulley_machine',
      instructionHint: 'Change Pulley Sheaves (1–4) to multiply lifting force with the same effort.',
      depthMode: 'general',
      camera: {
        position: [4.2, 4.4, 9.6],
        target: [0, 2.7, 0],
        minDistance: 4,
        maxDistance: 20,
      },
      initialParams: {
        pulleyCount: 2,
        loadMass: 40,
        effortForce: 220,
      },
      controls: [
        {
          id: 'pulleyCount',
          label: 'Pulley Configuration (Mechanical Advantage)',
          kind: 'button_group',
          defaultValue: 2,
          options: [
            { label: '1 Sheave (1:1)', value: 1 },
            { label: '2 Sheaves (2:1)', value: 2 },
            { label: '3 Sheaves (3:1)', value: 3 },
            { label: '4 Sheaves (4:1)', value: 4 },
          ],
        },
        { id: 'loadMass', label: 'Load Crate Mass', kind: 'slider', min: 10, max: 120, step: 5, defaultValue: 40, unit: 'kg' },
        { id: 'effortForce', label: 'Applied Pull Effort', kind: 'slider', min: 40, max: 600, step: 10, defaultValue: 220, unit: 'N' },
      ],
    },
    formulas: [
      { label: 'Ideal Mechanical Advantage', formula: 'F_lift ≈ MA · F_effort', explanation: 'Supporting rope strands share the load weight, dividing required effort force.' },
      { label: 'Conservation of Work', formula: 'W = F_effort · d_pull = F_load · h_lift', explanation: 'Cutting effort force in half requires pulling twice the length of rope.' },
    ],
    educationalTakeaways: [
      'A 1-sheave fixed pulley redirects pull direction (MA = 1) without reducing force magnitude.',
      'Adding movable lower sheaves multiplies upward lifting force by sharing weight across multiple vertical rope strands.',
    ],
  },

  electric_motor: {
    id: 'electric_motor_3d',
    type: '3d_simulation',
    title: 'DC Electric Motor & Magnetic Torque (3D)',
    subtitle: 'Lorentz Force, Split-Ring Commutator & Armature Rotation',
    description:
      'Vary supply voltage and circuit resistance, reverse battery polarity, and toggle magnetic field lines to watch how current drives continuous electromagnetic torque.',
    scene3D: {
      domain: 'electric_motor',
      instructionHint: 'Adjust Voltage / Resistance or Reverse Polarity to inspect armature spin direction.',
      depthMode: 'general',
      camera: {
        position: [4.8, 4.0, 7.6],
        target: [0, 1.5, 0],
        minDistance: 3.5,
        maxDistance: 18,
      },
      initialParams: {
        voltage: 12,
        resistance: 6,
        polarity: 1,
        showFieldLines: true,
      },
      controls: [
        { id: 'btn_polarity', label: 'Reverse Polarity', kind: 'action', action: 'reverse_polarity' },
        { id: 'voltage', label: 'Supply Voltage (V)', kind: 'slider', min: 1, max: 24, step: 1, defaultValue: 12, unit: 'V' },
        { id: 'resistance', label: 'Coil Resistance (R)', kind: 'slider', min: 2, max: 20, step: 1, defaultValue: 6, unit: 'Ω' },
        { id: 'showFieldLines', label: 'Show Magnetic Field Lines (B)', kind: 'toggle', defaultValue: true },
      ],
    },
    formulas: [
      { label: 'Lorentz Magnetic Force', formula: 'F = I · L × B', explanation: 'Current-carrying coil arms experience opposite vertical forces inside the N–S magnetic field.' },
      { label: 'Ohm’s Law & Electrical Power', formula: 'I = V / R   |   P = V · I', explanation: 'Higher voltage or lower resistance increases current, torque, and angular RPM.' },
    ],
    educationalTakeaways: [
      'The split-ring commutator reverses current direction in the armature every half-turn so torque stays unidirectional.',
      'Reversing battery polarity flips current direction and reverses motor rotation.',
    ],
  },

  circuit_3d: {
    id: 'circuit_3d',
    type: '3d_simulation',
    title: 'Ohm’s Law & 3D Electron Flow Circuit',
    subtitle: 'Voltage, Resistance, Current & Thermal Power Dissipation',
    description:
      'Tune battery voltage and load resistance to watch 3D charge carriers accelerate or slow down and observe real-time power glow on the load resistor.',
    scene3D: {
      domain: 'circuit_3d',
      instructionHint: 'Adjust Voltage & Resistance sliders or Reverse Polarity to observe current flow.',
      depthMode: 'general',
      camera: {
        position: [3.8, 4.2, 6.8],
        target: [0, 0.3, 0.2],
        minDistance: 3,
        maxDistance: 16,
      },
      initialParams: {
        voltage: 12,
        resistance: 6,
        polarity: 1,
      },
      controls: [
        { id: 'btn_polarity', label: 'Reverse Polarity', kind: 'action', action: 'reverse_polarity' },
        { id: 'voltage', label: 'Voltage (V)', kind: 'slider', min: 1, max: 24, step: 1, defaultValue: 12, unit: 'V' },
        { id: 'resistance', label: 'Load Resistance (R)', kind: 'slider', min: 1, max: 25, step: 1, defaultValue: 6, unit: 'Ω' },
      ],
    },
    formulas: [
      { label: 'Ohm’s Law', formula: 'I = V / R', explanation: 'Electric current increases linearly with voltage and decreases inversely with resistance.' },
      { label: 'Joule Heating Power', formula: 'P = V · I = V² / R', explanation: 'Dissipated electrical power warms the load resistor proportionally to V² / R.' },
    ],
    educationalTakeaways: [
      'Doubling voltage doubles circuit current and quadruples power dissipation across a fixed resistor.',
      'Increasing resistance impedes carrier velocity while reducing total current.',
    ],
  },

  geometry_3d: {
    id: 'geometry_3d',
    type: '3d_simulation',
    title: '3D Geometric Solids & Mensuration Explorer',
    subtitle: 'Interactive Volume & Surface Area Visualization',
    description:
      'Switch between Cylinder, Cone, Sphere, and Cube solids, vary dimensions smoothly, and inspect Wireframe edges alongside exact volume & surface area calculations.',
    scene3D: {
      domain: 'geometry_3d',
      instructionHint: 'Select a solid shape and adjust radius/height dimensions below.',
      depthMode: 'general',
      camera: {
        position: [4.8, 4.2, 6.4],
        target: [0, 1.5, 0],
        minDistance: 3,
        maxDistance: 18,
      },
      initialParams: {
        shape: 'cylinder',
        radius: 1.5,
        height: 3.0,
        wireframe: false,
        autoRotate: true,
      },
      controls: [
        {
          id: 'shape',
          label: '3D Solid Shape',
          kind: 'button_group',
          defaultValue: 'cylinder',
          options: [
            { label: 'Cylinder', value: 'cylinder' },
            { label: 'Cone', value: 'cone' },
            { label: 'Sphere', value: 'sphere' },
            { label: 'Cube', value: 'cube' },
          ],
        },
        { id: 'radius', label: 'Radius / Base Scale (r)', kind: 'slider', min: 0.6, max: 2.8, step: 0.1, defaultValue: 1.5, unit: 'u' },
        { id: 'height', label: 'Height (h)', kind: 'slider', min: 0.8, max: 4.0, step: 0.1, defaultValue: 3.0, unit: 'u' },
        { id: 'wireframe', label: 'Wireframe Mesh', kind: 'toggle', defaultValue: false },
        { id: 'autoRotate', label: 'Auto Rotate Solid', kind: 'toggle', defaultValue: true },
      ],
    },
    formulas: [
      { label: 'Cylinder Volume', formula: 'V = π · r² · h', explanation: 'Base circular area multiplied by perpendicular height.' },
      { label: 'Cone vs Cylinder Ratio', formula: 'V_cone = (1/3) · π · r² · h', explanation: 'A cone holds exactly one-third the volume of a cylinder with identical radius and height.' },
    ],
    educationalTakeaways: [
      'Scaling radius r affects volume quadratically/cubically, making radius changes far more impactful than height changes.',
      'A sphere minimizes surface area for a given enclosed volume.',
    ],
  },

  cell_3d: {
    id: 'cell_3d',
    type: '3d_simulation',
    title: 'Eukaryotic Cell 3D Cutaway Explorer',
    subtitle: 'Interactive Plant & Animal Organelle Architecture',
    description:
      'Rotate inside a 3D cutaway eukaryotic cell, toggle between Plant and Animal cell structures, and click organelles to examine their physiological functions.',
    scene3D: {
      domain: 'cell_3d',
      instructionHint: 'Click organelles directly in 3D or switch between Plant & Animal cells.',
      scientificNotice:
        'Educational biology notice: Organelle proportions are stylized for clear interactive 3D inspection.',
      depthMode: 'general',
      camera: {
        position: [4.6, 3.2, 6.2],
        target: [0, 0, 0],
        minDistance: 3,
        maxDistance: 15,
      },
      initialParams: {
        cellType: 'plant',
        cutaway: true,
      },
      controls: [
        {
          id: 'cellType',
          label: 'Cell Classification',
          kind: 'button_group',
          defaultValue: 'plant',
          options: [
            { label: 'Plant Cell', value: 'plant' },
            { label: 'Animal Cell', value: 'animal' },
          ],
        },
        { id: 'cutaway', label: 'Translucent Cutaway Shell', kind: 'toggle', defaultValue: true },
      ],
      parts: [
        { id: 'nucleus', name: 'Nucleus', category: 'Genetic Control', summary: 'Houses chromosomal DNA and coordinates transcription and cellular division.' },
        { id: 'mitochondria', name: 'Mitochondria', category: 'Cellular Respiration', summary: 'Generates cellular ATP through oxidative phosphorylation and the Krebs cycle.' },
        { id: 'chloroplast', name: 'Chloroplasts (Plant)', category: 'Photosynthesis', summary: 'Captures solar photons in thylakoids to synthesize glucose from CO₂ and H₂O.' },
        { id: 'vacuole', name: 'Central Vacuole', category: 'Osmotic Turgor', summary: 'Large fluid reservoir maintaining plant cell rigidity and storing metabolites.' },
        { id: 'golgi', name: 'Golgi Apparatus', category: 'Protein Sorting', summary: 'Modifies, sorts, and packages proteins and lipids into secretory vesicles.' },
        { id: 'cell_membrane', name: 'Plasma Membrane / Wall', category: 'Boundary', summary: 'Selectively permeable phospholipid bilayer (plus cellulose cell wall in plants).' },
      ],
    },
    formulas: [
      { label: 'Photosynthesis (Plant)', formula: '6CO₂ + 6H₂O + Light → C₆H₁₂O₆ + 6O₂', explanation: 'Occurs inside chloroplasts.' },
      { label: 'Aerobic Respiration', formula: 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + ~30–32 ATP', explanation: 'Occurs inside mitochondria across both plant and animal cells.' },
    ],
    educationalTakeaways: [
      'Switch to Animal Cell to see chloroplasts disappear and the central vacuole shrink dramatically.',
      'Mitochondria power both plant and animal cells using ATP energy.',
    ],
  },

  /* Classic 2D Interactive Presets kept cleanly for non-spatial topics */
  projectile_motion: {
    id: 'projectile_motion',
    type: 'simulation',
    title: 'Projectile Motion & Kinematics',
    subtitle: 'Two-Dimensional Classical Trajectory Physics',
    description: 'Adjust launch angle, initial velocity, and gravitational acceleration to observe projectile trajectory, flight time, and maximum range.',
    initialData: { simulationType: 'projectile', angle: 45, velocity: 42, gravity: 9.8, launchHeight: 0 },
    controls: [
      { id: 'angle', label: 'Launch Angle (θ)', min: 10, max: 85, step: 1, defaultValue: 45, unit: '°' },
      { id: 'velocity', label: 'Initial Velocity (v₀)', min: 15, max: 70, step: 1, defaultValue: 42, unit: 'm/s' },
      { id: 'gravity', label: 'Gravity Preset', min: 1.6, max: 24.8, step: 0.1, defaultValue: 9.8, unit: 'm/s²' },
      { id: 'launchHeight', label: 'Platform Height (h₀)', min: 0, max: 50, step: 5, defaultValue: 0, unit: 'm' },
    ],
    formulas: [
      { label: 'Max Range (Flat Ground)', formula: 'R = (v₀² · sin(2θ)) / g', explanation: 'Maximum horizontal distance is achieved at 45° in vacuum conditions.' },
      { label: 'Max Height', formula: 'H = (v₀² · sin²(θ)) / (2g)', explanation: 'Peak vertical displacement occurs when vertical velocity reaches zero.' },
    ],
    educationalTakeaways: [
      'Horizontal velocity remains constant in vacuum while gravity accelerates vertical motion.',
      'Complementary launch angles (30° & 60°) yield equal horizontal range on flat terrain.',
    ],
  },

  compound_interest: {
    id: 'compound_interest',
    type: 'calculator',
    title: 'Compound Interest & Capital Growth',
    subtitle: 'Exponential Accumulation & Time Value of Money',
    description: 'Calculate future wealth accumulation by tuning principal, annual interest rate, monthly deposits, and investment horizon.',
    initialData: { principal: 10000, annualRate: 7.5, years: 15, monthlyDeposit: 300, compoundFrequency: 12 },
    controls: [
      { id: 'principal', label: 'Initial Principal (P)', min: 1000, max: 100000, step: 1000, defaultValue: 10000, unit: '$' },
      { id: 'annualRate', label: 'Annual Interest Rate (r)', min: 1, max: 15, step: 0.25, defaultValue: 7.5, unit: '%' },
      { id: 'years', label: 'Time Horizon (t)', min: 1, max: 40, step: 1, defaultValue: 15, unit: 'Years' },
      { id: 'monthlyDeposit', label: 'Monthly Contribution (PMT)', min: 0, max: 2000, step: 50, defaultValue: 300, unit: '$' },
    ],
    formulas: [
      { label: 'Compound Formula', formula: 'A = P(1 + r/n)^(nt)', explanation: 'Accounts for compounding frequency over horizon t.' },
    ],
    educationalTakeaways: [
      'Longer compounding horizons amplify returns far more than short-term deposit increases.',
    ],
  },

  bubble_sort: {
    id: 'bubble_sort',
    type: 'algorithm',
    title: 'Bubble Sort Algorithm Visualizer',
    subtitle: 'Comparison-Based Array Sorting Step-by-Step',
    description: 'Step through adjacent element comparisons and swaps.',
    initialData: { algorithm: 'bubble_sort', originalArray: [48, 15, 62, 28, 91, 34, 75, 12] },
    algorithmPseudocode: [
      'procedure bubbleSort(A):',
      '  for i = 1 to n-1 do:',
      '    if A[i-1] > A[i] swap(A[i-1], A[i])',
    ],
    educationalTakeaways: [
      'Worst & Average Case: O(n²); Best Case (sorted): O(n).',
    ],
  },

  binary_search: {
    id: 'binary_search',
    type: 'algorithm',
    title: 'Binary Search Algorithm Visualizer',
    subtitle: 'Logarithmic Divide-and-Conquer Search',
    description: 'See how binary search halves the search space at every iteration.',
    initialData: { algorithm: 'binary_search', originalArray: [5, 12, 19, 27, 34, 45, 58, 67, 76, 89, 94], target: 67 },
    algorithmPseudocode: [
      'while low <= high:',
      '  mid = floor((low + high) / 2)',
      '  if A[mid] == target return mid',
    ],
    educationalTakeaways: [
      'Requires a strictly sorted array; runs in O(log n) time.',
    ],
  },

  trigonometry_waves: {
    id: 'trigonometry_waves',
    type: 'graph',
    title: 'Trigonometric Wave & Harmonic Motion',
    subtitle: 'Sine & Cosine Amplitude, Frequency, and Phase',
    description: 'Adjust amplitude, frequency, and phase shift to inspect sinusoidal wave behavior.',
    initialData: { graphType: 'trigonometric', amplitude: 1.5, frequency: 1.0, phase: 0.0, showCosine: true },
    controls: [
      { id: 'amplitude', label: 'Amplitude (A)', min: 0.2, max: 3.0, step: 0.1, defaultValue: 1.5, unit: '' },
      { id: 'frequency', label: 'Frequency (f)', min: 0.25, max: 4.0, step: 0.25, defaultValue: 1.0, unit: 'Hz' },
      { id: 'phase', label: 'Phase Shift (φ)', min: 0, max: 3.14, step: 0.1, defaultValue: 0.0, unit: 'rad' },
    ],
    formulas: [{ label: 'Sinusoidal Wave', formula: 'y(t) = A · sin(2πft + φ)' }],
    educationalTakeaways: ['Cosine leads sine by π/2 radians (90°).'],
  },
};

function enrichSpecForMode(base: InteractiveUISpec, skillMode: SkillMode): InteractiveUISpec {
  if (skillMode !== SkillMode.RESEARCH || !base.scene3D) {
    return base;
  }
  return {
    ...base,
    scene3D: {
      ...base.scene3D,
      depthMode: 'research',
    },
  };
}

/**
 * Generate Structured Interactive UI / 3D Simulation Spec
 * Guaranteed Free Tier only; zero paid API routing.
 */
export async function generateInteractiveSpec(
  prompt: string,
  mode: SkillMode = SkillMode.GENERAL,
  onProgress?: (stage: string, percent: number) => void
): Promise<InteractiveUISpec> {
  if (mode !== SkillMode.GENERAL && mode !== SkillMode.RESEARCH) {
    throw new Error('Interactive 3D Learning is only enabled in General Assistant and Research & Analysis.');
  }

  const lower = (prompt || '').toLowerCase();

  // Fast zero-API local routing for flagship curated 3D physics, space, bio, chem, electronics & geometry labs
  if (/(force|newton|motion|push|friction|inertia|f\s*=\s*ma)/i.test(lower)) {
    onProgress?.('Calibrating Newtonian 3D physics rig…', 65);
    await new Promise((r) => setTimeout(r, 250));
    return enrichSpecForMode(PRESET_INTERACTIVE_SPECS.force_motion, mode);
  }
  if (/(solar system|planet|orbit|kepler|saturn|jupiter|mars)/i.test(lower)) {
    onProgress?.('Initializing 3D gravitational orbits…', 65);
    await new Promise((r) => setTimeout(r, 250));
    return enrichSpecForMode(PRESET_INTERACTIVE_SPECS.solar_system, mode);
  }
  if (/(human heart|cardiac|ventricle|atrium|aorta|blood flow)/i.test(lower)) {
    onProgress?.('Constructing 4-chamber 3D cardiac assembly…', 65);
    await new Promise((r) => setTimeout(r, 250));
    return enrichSpecForMode(PRESET_INTERACTIVE_SPECS.human_heart, mode);
  }
  if (/(molecule|h2o|water molecule|co2|methane|ch4|ethanol|benzene|covalent)/i.test(lower)) {
    onProgress?.('Synthesizing VSEPR 3D molecular geometry…', 65);
    await new Promise((r) => setTimeout(r, 250));
    const base = PRESET_INTERACTIVE_SPECS.molecule;
    const defaultMol = /benzene/i.test(lower)
      ? 'benzene'
      : /ethanol/i.test(lower)
      ? 'ethanol'
      : /methane|ch4/i.test(lower)
      ? 'methane'
      : /co2|carbon dioxide/i.test(lower)
      ? 'co2'
      : 'water';
    return enrichSpecForMode(
      {
        ...base,
        scene3D: base.scene3D
          ? {
              ...base.scene3D,
              initialParams: { ...base.scene3D.initialParams, moleculeId: defaultMol },
            }
          : undefined,
      },
      mode
    );
  }
  if (/(pulley|block and tackle|simple machine|mechanical advantage)/i.test(lower)) {
    onProgress?.('Assembling 3D pulley & sheave gantry…', 65);
    await new Promise((r) => setTimeout(r, 250));
    return enrichSpecForMode(PRESET_INTERACTIVE_SPECS.pulley_machine, mode);
  }
  if (/(electric motor|dc motor|armature|commutator)/i.test(lower)) {
    onProgress?.('Building 3D electromagnetic motor & stator…', 65);
    await new Promise((r) => setTimeout(r, 250));
    return enrichSpecForMode(PRESET_INTERACTIVE_SPECS.electric_motor, mode);
  }
  if (/(ohm'?s law|circuit|voltage current resistance)/i.test(lower)) {
    onProgress?.('Charging 3D closed circuit electron flow…', 65);
    await new Promise((r) => setTimeout(r, 250));
    return enrichSpecForMode(PRESET_INTERACTIVE_SPECS.circuit_3d, mode);
  }
  if (/(cell|organelle|chloroplast|mitochondria|eukaryotic)/i.test(lower)) {
    onProgress?.('Rendering 3D eukaryotic cell cutaway…', 65);
    await new Promise((r) => setTimeout(r, 250));
    const base = PRESET_INTERACTIVE_SPECS.cell_3d;
    const isAnimal = /animal cell/i.test(lower);
    return enrichSpecForMode(
      {
        ...base,
        scene3D: base.scene3D
          ? {
              ...base.scene3D,
              initialParams: {
                ...base.scene3D.initialParams,
                cellType: isAnimal ? 'animal' : 'plant',
              },
            }
          : undefined,
      },
      mode
    );
  }
  if (/(geometry|sphere|cone|cylinder|cube|volume|surface area)/i.test(lower)) {
    onProgress?.('Generating parametric 3D solid mesh…', 65);
    await new Promise((r) => setTimeout(r, 250));
    return enrichSpecForMode(PRESET_INTERACTIVE_SPECS.geometry_3d, mode);
  }

  // Non-3D specialist visualizers
  if (/(projectile|cannon|trajectory|kinematic)/i.test(lower)) {
    return PRESET_INTERACTIVE_SPECS.projectile_motion;
  }
  if (/(compound|interest|mortgage|loan|savings)/i.test(lower)) {
    return PRESET_INTERACTIVE_SPECS.compound_interest;
  }
  if (lower.includes('bubble')) {
    return PRESET_INTERACTIVE_SPECS.bubble_sort;
  }
  if (lower.includes('binary search')) {
    return PRESET_INTERACTIVE_SPECS.binary_search;
  }
  if (/(wave|sine|cosine|trig|harmonic)/i.test(lower)) {
    return PRESET_INTERACTIVE_SPECS.trigonometry_waves;
  }

  // Dynamic Free-Tier Gemini 3D Specification Generation for custom conceptual topics
  onProgress?.('Designing custom 3D learning scene…', 35);
  try {
    const res = await fetch('/api/gemini/interactive-spec', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, skillMode: mode }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.spec) {
        onProgress?.('Validating 3D parameters & telemetry…', 85);
        return sanitizeInteractiveSpec(data.spec, prompt, mode);
      }
    }
  } catch (err) {
    console.warn('Dynamic 3D interactive generation fallback:', err);
  }

  // Resilient local fallback
  return enrichSpecForMode(PRESET_INTERACTIVE_SPECS.force_motion, mode);
}
