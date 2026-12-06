export interface VideoProductionSkill {
  id: string;
  name: string;
  category: 'directing' | 'camera' | 'story' | 'technical' | 'style';
  summary: string;
  directorGuidance: string;
  starterPrompt: string;
  badge: string;
}

export const VIDEO_PRODUCTION_SKILLS: VideoProductionSkill[] = [
  {
    id: 'cinematic-director',
    name: 'Cinematic Director',
    category: 'directing',
    badge: 'Directing',
    summary: 'Elevates raw ideas into theatrical 35mm compositions with motivation, blocking, and lens choice.',
    directorGuidance: 'Rewrite prompts using 35mm anamorphic cinematography terminology, blocking, depth of field, motivated key/rim lighting, and atmospheric realism.',
    starterPrompt: 'Upgrade my current scene concept into a theatrical 35mm cinematic shot with motivated lighting and lens direction.'
  },
  {
    id: 'prompt-enhancer',
    name: 'Prompt Enhancer',
    category: 'directing',
    badge: 'Prompts',
    summary: 'Transforms brief prompts into structured subject + motion + camera + lighting + texture directives.',
    directorGuidance: 'Structure every improved prompt with crisp Subject, Action Motion, Camera Rig, Lighting Atmosphere, and Material Texture clauses.',
    starterPrompt: 'Enhance my project prompt for sharper visual coherence, physical realism, and zero ambiguity.'
  },
  {
    id: 'multi-scene-storyboarder',
    name: 'Multi-Scene Storyboarder',
    category: 'story',
    badge: 'Storyboard',
    summary: 'Splits 30s to 10m narratives into coherent sequential clip beats for FFmpeg stitching.',
    directorGuidance: 'Break the narrative into sequential 5s-10s scenes with establishing, action, reaction, and climax shots ready for multi-clip orchestration.',
    starterPrompt: 'Break my target duration into a complete scene-by-scene storyboard with camera notes and continuity cues.'
  },
  {
    id: 'camera-motion-choreographer',
    name: 'Camera Motion Choreographer',
    category: 'camera',
    badge: 'Camera',
    summary: 'Designs smooth dollies, orbits, push-ins, whip pans, crane lifts, and gimbal tracks.',
    directorGuidance: 'Specify exact camera rig trajectory (dolly in, parallax orbit, Steadicam follow, jib rise) and synchronized speed curve.',
    starterPrompt: 'Add precision camera choreography and a Motion Control card to my workspace.'
  },
  {
    id: 'keyframe-architect',
    name: 'Keyframe Architect',
    category: 'technical',
    badge: 'Keyframes',
    summary: 'Plans Start-to-End frame interpolation bridges so transformations stay anchored.',
    directorGuidance: 'Define exact start-frame pose/lighting, mid-shot transition physics, and end-frame destination composition.',
    starterPrompt: 'Design a Start Frame -> End Frame transition blueprint and add a Keyframe card to the canvas.'
  },
  {
    id: 'continuity-supervisor',
    name: 'Continuity Supervisor',
    category: 'story',
    badge: 'Continuity',
    summary: 'Maintains wardrobe, palette, prop placement, and lighting consistency across clips.',
    directorGuidance: 'Enforce strict color temperature, wardrobe, prop geometry, and eyeline direction continuity across every scene.',
    starterPrompt: 'Audit my scenes for wardrobe, color palette, and lighting continuity.'
  },
  {
    id: 'audio-sfx-sync',
    name: 'Audio & SFX Sync',
    category: 'technical',
    badge: 'Audio',
    summary: 'Designs rhythmic edit beats, ambient soundscapes, foley cues, and soundtrack pacing.',
    directorGuidance: 'Map visual cuts and camera swells to foley accents, ambient room tone, and score crescendo timestamps.',
    starterPrompt: 'Plan synchronized sound effects, ambience, and soundtrack pacing for this video.'
  },
  {
    id: 'commercial-ad-hook',
    name: 'Commercial Ad Hook',
    category: 'style',
    badge: 'Commercial',
    summary: 'Engineers scroll-stopping 0–3s visual hooks, hero product reveals, and crisp pacing.',
    directorGuidance: 'Open with a kinetic 2-second hook, accelerate mid-sequence rhythm, and land on an uncluttered hero brand frame.',
    starterPrompt: 'Reframe this project as a high-converting 15s-30s commercial ad with a strong opening hook.'
  },
  {
    id: 'anime-stylized-look',
    name: 'Anime & Stylized Look',
    category: 'style',
    badge: 'Stylized',
    summary: 'Crafts cel-shaded anime sakuga, painterly brushwork, or kinetic graphic-novel framing.',
    directorGuidance: 'Use hand-drawn sakuga impact frames, painterly cel shading, expressive speed lines, and stylized rim glows.',
    starterPrompt: 'Adapt this concept into an expressive anime / stylized animated sequence.'
  },
  {
    id: 'documentary-narrative',
    name: 'Documentary Narrative',
    category: 'story',
    badge: 'Documentary',
    summary: 'Balances observational handheld B-roll, golden-hour portraits, and informative voiceover pacing.',
    directorGuidance: 'Combine authentic handheld observational realism, natural window light, and steady B-roll rhythm.',
    starterPrompt: 'Build a documentary-style shot list and voiceover pacing script for this topic.'
  },
  {
    id: 'product-macro-showcase',
    name: 'Product Macro Showcase',
    category: 'camera',
    badge: 'Macro',
    summary: 'Creates studio tabletop 100mm macro sweeps, water droplets, brushed metal glint, and specular sweeps.',
    directorGuidance: 'Use probe/macro lens perspective, controlled softbox sweeps, condensation droplets, and tactile surface reflections.',
    starterPrompt: 'Turn this into a luxury studio macro product showcase with sweep lighting.'
  },
  {
    id: 'lighting-color-grader',
    name: 'Lighting & Color Grader',
    category: 'style',
    badge: 'Color',
    summary: 'Applies cohesive LUT moods: teal-amber cinema, neon cyberpunk, Nordic overcast, or Kodachrome.',
    directorGuidance: 'Define explicit Kelvin color temperature contrast, shadow roll-off, volumetric haze, and filmic color palette.',
    starterPrompt: 'Define a cohesive lighting setup and film color palette across all scenes.'
  },
  {
    id: 'script-to-shot-breakdown',
    name: 'Script-to-Shot Breakdown',
    category: 'story',
    badge: 'Script',
    summary: 'Converts scripts, dialogue, or uploaded briefs into timed visual shots and script cards.',
    directorGuidance: 'Translate narrative dialogue or script paragraphs into concrete visual shots paired with on-canvas Script cards.',
    starterPrompt: 'Convert my script/notes into a timed shot list and add a Script card to the canvas.'
  },
  {
    id: 'character-consistency-lock',
    name: 'Character Consistency Lock',
    category: 'story',
    badge: 'Character',
    summary: 'Locks age, silhouette, hairstyle, clothing texture, and reference traits across angles.',
    directorGuidance: 'Repeat canonical character appearance anchors (hair, outfit silhouette, palette, facial landmarks) verbatim in each clip prompt.',
    starterPrompt: 'Create a repeatable character anchor description so my subject stays consistent across clips.'
  },
  {
    id: 'social-vertical-reels',
    name: 'Social Vertical Reels (9:16)',
    category: 'technical',
    badge: 'Vertical',
    summary: 'Optimizes framing for 9:16 vertical mobile viewing with centered safe zones and punchy cuts.',
    directorGuidance: 'Frame subjects cleanly inside the central vertical 9:16 safe zone, avoiding top/bottom UI clutter, with crisp 2s-4s beats.',
    starterPrompt: 'Switch workspace to 9:16 vertical composition and adapt framing for mobile reels.'
  },
  {
    id: 'slow-motion-speed-ramp',
    name: 'Slow-Motion & Speed Ramp',
    category: 'camera',
    badge: 'Speed',
    summary: 'Choreographs high-frame-rate 120fps slow-motion peaks and fluid acceleration ramps.',
    directorGuidance: 'Specify high-shutter kinetic detail, fluid particles suspended in 120fps slow motion, and dynamic speed ramps.',
    starterPrompt: 'Design a dramatic slow-motion speed-ramp moment for the main clip.'
  },
  {
    id: 'fpv-drone-trajectory',
    name: 'FPV Drone Trajectory',
    category: 'camera',
    badge: 'Aerial',
    summary: 'Plots sweeping aerial dives, canyon/city flythroughs, and seamless indoor-to-outdoor flight.',
    directorGuidance: 'Describe continuous forward momentum, banked horizon rolls, obstacle-weaving flight lines, and atmospheric depth.',
    starterPrompt: 'Plot a continuous high-speed FPV drone flythrough shot with dynamic horizon tilt.'
  },
  {
    id: 'vfx-environment-compositor',
    name: 'VFX & Environment Compositor',
    category: 'style',
    badge: 'VFX',
    summary: 'Blends volumetric weather, embers, bioluminescence, sci-fi holograms, and realistic shadows.',
    directorGuidance: 'Ground atmospheric VFX particles, reflections, and interactive bounce lighting realistically onto surfaces.',
    starterPrompt: 'Enrich the environment with grounded volumetric weather, particle physics, and reflections.'
  },
  {
    id: 'pacing-edit-assembler',
    name: 'Pacing & Edit Assembler',
    category: 'technical',
    badge: 'Assembly',
    summary: 'Plans trim points, crossfade transitions, and climax ordering for the Inbuilt Clip Editor.',
    directorGuidance: 'Recommend clip ordering, trim durations, crossfade beats, and emotional pacing curve for final MP4 assembly.',
    starterPrompt: 'Recommend clip order, trim points, and transition pacing for assembling the final video.'
  },
  {
    id: 'resolution-framing-optimizer',
    name: 'Resolution & Framing Optimizer',
    category: 'technical',
    badge: 'Framing',
    summary: 'Advises honestly on native generation resolution vs FFmpeg Lanczos scaling (120p–8K).',
    directorGuidance: 'Optimize framing sharpness for the active quality tier (120p–8K) and clarify native synthesis vs FFmpeg Lanczos scaling honestly.',
    starterPrompt: 'Set optimal aspect ratio and quality scaling for crisp detail without wasted artifacts.'
  }
];
