
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { 
  FileText, 
  Plus, 
  Code2, 
  Database, 
  Mic, 
  Send,
  X,
  Home,
  Menu,
  Image,
  Clipboard,
  Check,
  RefreshCw,
  User as UserIcon,
  Terminal,
  AlertTriangle
} from 'lucide-react';
import Logo from './components/Logo';
import Sidebar from './components/Sidebar';
import LiveInterface from './components/LiveInterface';
import CodingAssistant from './components/CodingAssistant';
import CodeAssistantHome from './components/CodeAssistantHome';
import ResearchAssistant from './components/ResearchAssistant';
import CreativeWritingAssistant from './components/CreativeWritingAssistant';
import LiveModeComingSoon from './components/LiveModeComingSoon';
import UploadScreen from './components/UploadScreen';
import VoiceWave from './components/VoiceWave';
import TypingEffect from './components/TypingEffect';
import FullImagePreview from './components/FullImagePreview';
import StreamRenderer, { injectBlinkingCursor } from './components/StreamRenderer';
import { GeneratedImage } from './components/GeneratedImage';
import ImageGenerationPlaceholder from './components/ImageGenerationPlaceholder';
import GalleryModal from './components/GalleryModal';
import { detectAspectRatio } from './services/imageAspectUtils';
import { imagePersistenceService } from './services/imagePersistenceService';
import { imagePrefetchService } from './services/imagePrefetchService';
import SmartThinkingPlaceholder from './components/SmartThinkingPlaceholder';
import LoginPage from './components/Login';
import { ResponseActionRow } from './components/ResponseActionRow';
import { SourcesPopup } from './components/SourcesPopup';
import { FeatureIntegritySentinel } from './components/FeatureIntegritySentinel';
import { DocumentCard } from './components/DocumentCard';
import { DocumentPreviewModal } from './components/DocumentPreviewModal';
import { ThinkingSelector } from './components/ThinkingSelector';
import { QuotaNotification } from './components/QuotaNotification';
import InteractiveGenerationPlaceholder from './components/InteractiveGenerationPlaceholder';
import InteractiveSuggestionCard from './components/InteractiveSuggestionCard';
import InteractiveUIContainer from './components/InteractiveUIContainer';
import { InteractiveLiveRenderer } from './components/InteractiveLiveRenderer';
import { CodeBlock } from './components/CodeBlock';
import { codeRunnerService, ExecutionLog, SqlResultTable } from './services/codeRunnerService';
import { GalleryScreen, StyleTemplate } from './components/GalleryScreen';
import { VideoStudio, VideoStudioSeed } from './components/video/VideoStudio';
import FluidBackground from './components/FluidBackground';
import SpatialStarOrb from './components/SpatialStarOrb';
import { useTypingGlow } from './utils/useTypingGlow';
import { detectInteractiveIntent, generateInteractiveSpec } from './services/interactiveUIService';
import { GeminiService, fileToGenerativePart, inferMimeType, extractPromptMetadata, classifyVisualRequest } from './services/geminiService';
import { fileExtractorService } from './services/fileExtractorService';
import { 
  User, 
  Message, 
  MessageRole, 
  ChatSession, 
  Attachment, 
  ProjectFile,
  SkillMode, 
  Language, 
  LANGUAGES,
  GeneratedDocumentData,
  ApiErrorClassification
} from './types';
import {
  parseCodeResponseToFiles,
  pickPrimaryEntryFile,
  attachmentsToProjectFiles,
  isCodeFilename,
  inferLanguageFromFilename
} from './utils/projectFiles';
import { quotaManager } from './services/quotaManager';
import { fallbackService } from './services/fallbackService';
import { BBOX_FEATURE_FLAGS } from './services/featureFlags';
import SettingsModal from './components/SettingsModal';
import TermsAndPolicies, { PolicySectionId } from './components/TermsAndPolicies';
import { sanitizeForFirestore } from './lib/utils';
import { auth, db, storage, handleFirestoreError, googleProvider } from './lib/firebase';
import { onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  deleteDoc, 
  updateDoc 
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL, uploadString } from 'firebase/storage';

const geminiService = new GeminiService();

const CURRENT_USER: User = {
  id: 'u1',
  name: 'Guest',
  email: 'guest@bbox.ai',
};

interface Suggestion {
  icon: string;
  label: string;
  prompt: string;
  mode: SkillMode;
  isImage?: boolean;
  isVideo?: boolean;
  description?: string;
}

const WELCOMING_QUOTES: string[] = [
  "Where should we start?",
  "What's on your mind today?",
  "What can we explore?",
  "What are we working on today?",
  "What would you like to create?",
  "Ready when you are.",
  "What shall we work on?",
  "What can I help you with today?",
  "Where should we begin?",
  "Got something in mind?",
  "What's your next idea?",
  "Have an idea? Let's build it.",
  "What should we tackle today?"
];

const getNextWelcomingQuote = (): string => {
  let recentIndices: number[] = [];
  try {
    const raw = sessionStorage.getItem('bbox_recent_quotes');
    if (raw) {
      recentIndices = JSON.parse(raw);
    }
  } catch (e) {}

  const availableIndices = WELCOMING_QUOTES
    .map((_, i) => i)
    .filter(i => !recentIndices.includes(i));

  const poolToPick = availableIndices.length > 0 ? availableIndices : WELCOMING_QUOTES.map((_, i) => i);
  const selectedIdx = poolToPick[Math.floor(Math.random() * poolToPick.length)];

  const updatedRecent = [selectedIdx, ...recentIndices.filter(i => i !== selectedIdx)].slice(0, 6);
  try {
    sessionStorage.setItem('bbox_recent_quotes', JSON.stringify(updatedRecent));
  } catch (e) {}

  return WELCOMING_QUOTES[selectedIdx];
};

const formatGreeting = (userObj: any): string => {
  let name = '';
  if (userObj) {
    if (userObj.displayName && typeof userObj.displayName === 'string' && userObj.displayName.trim()) {
      const parts = userObj.displayName.trim().split(' ');
      if (parts[0]) name = parts[0];
    } else if (userObj.email && typeof userObj.email === 'string') {
      const prefix = userObj.email.split('@')[0];
      if (prefix) name = prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }
  }

  if (!name || name.toLowerCase() === 'guest' || name.toLowerCase() === 'user') {
    return 'Hey there';
  }

  return `Hey, ${name}`;
};

const sanitizeSuggestionLabel = (label: string): string => {
  if (!label) return "Explore";
  const clean = label.replace(/[^\w\s\-&]/g, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return label.trim().slice(0, 15) || "Explore";
  if (words.length > 2) {
    return words.slice(0, 2).join(' ');
  }
  return words.join(' ');
};

interface SuggestionCandidate {
  icon: string;
  label: string;
  prompt: string;
  mode: SkillMode;
  isImage?: boolean;
  isVideo?: boolean;
  description?: string;
}

const getSuggestionSubtitle = (s: Suggestion): string => {
  if (s.description) return s.description;
  if (s.isVideo) return 'Create and orchestrate AI videos';
  const lower = s.label.toLowerCase();
  if (lower.includes('problem') || lower.includes('solve')) return 'Get clear answers to your questions';
  if (lower.includes('code') || lower.includes('debug')) return 'Find and fix errors in your code';
  if (lower.includes('writing') || lower.includes('story') || lower.includes('creative')) return 'Ideas, stories and better content';
  if (lower.includes('trip') || lower.includes('travel')) return 'Itinerary and travel highlights';
  if (lower.includes('email') || lower.includes('draft')) return 'Polite, clear communication';
  if (lower.includes('explain')) return 'Simple terms and analogies';
  if (lower.includes('meal') || lower.includes('prep')) return 'Nutritious pantry recipes';
  if (lower.includes('budget')) return 'Smart saving and investment';
  if (lower.includes('study')) return 'Active recall schedule';
  if (lower.includes('mindful')) return '5-minute reset exercise';
  if (lower.includes('summarize')) return 'Key arguments and conclusions';
  return s.prompt.slice(0, 36) + '...';
};

const getSmarterSuggestions = (): Suggestion[] => {
  const now = new Date();
  const month = now.getMonth(); // 0 = Jan, 1 = Feb, ..., 7 = Aug, 11 = Dec

  // Determine current season dynamically
  let season: 'winter' | 'spring' | 'summer' | 'autumn' = 'summer';
  if (month === 11 || month === 0 || month === 1) season = 'winter';
  else if (month >= 2 && month <= 4) season = 'spring';
  else if (month >= 5 && month <= 7) season = 'summer';
  else season = 'autumn';

  // Check click history for subtle prioritization
  let favoriteMode: SkillMode | null = null;
  try {
    const historyJson = localStorage.getItem('bbox_suggestion_clicks');
    if (historyJson) {
      const history = JSON.parse(historyJson);
      let maxClicks = 0;
      for (const m of Object.keys(history)) {
        if (history[m] > maxClicks) {
          maxClicks = history[m];
          favoriteMode = m as SkillMode;
        }
      }
    }
  } catch (e) {}

  // 1. Evergreen Pool — General Assistant (STRICT 1-2 WORDS)
  const generalPool: SuggestionCandidate[] = [
    {
      icon: "✈️",
      label: "Plan Trip",
      prompt: "Plan a budget-friendly, highly structured 4-day travel itinerary with daily highlights, local food recommendations, and efficient transport tips.",
      mode: SkillMode.GENERAL,
      isImage: false
    },
    {
      icon: "📧",
      label: "Draft Email",
      prompt: "Draft a polite, professional, and clear follow-up email after an important project meeting or discussion.",
      mode: SkillMode.GENERAL,
      isImage: false
    },
    {
      icon: "💡",
      label: "Explain This",
      prompt: "Explain complex concepts in simple, intuitive terms with real-world analogies and clear key takeaways.",
      mode: SkillMode.GENERAL,
      isImage: false
    },
    {
      icon: "🥗",
      label: "Meal Prep",
      prompt: "Create a balanced, nutritious 3-day meal prep guide using simple pantry ingredients with recipe steps.",
      mode: SkillMode.GENERAL,
      isImage: false
    },
    {
      icon: "🎯",
      label: "Study Smarter",
      prompt: "Design a high-yield study schedule using the Pomodoro technique and active recall strategies for maximum retention.",
      mode: SkillMode.GENERAL,
      isImage: false
    },
    {
      icon: "🧘",
      label: "Mindful Break",
      prompt: "Guide me through a refreshing 5-minute mindfulness and breathing exercise to reset focus during a busy day.",
      mode: SkillMode.GENERAL,
      isImage: false
    },
    {
      icon: "📊",
      label: "Budget Plan",
      prompt: "Create a practical monthly budget framework based on the 50/30/20 rule tailored for saving and investing.",
      mode: SkillMode.GENERAL,
      isImage: false
    },
    {
      icon: "📝",
      label: "Summarize Text",
      prompt: "Summarize the key arguments, evidence, and actionable conclusions from a long article or document.",
      mode: SkillMode.GENERAL,
      isImage: false
    },
    {
      icon: "🧩",
      label: "Solve Problem",
      prompt: "Help me break down a complex decision into pros, cons, risk factors, and clear step-by-step next actions.",
      mode: SkillMode.GENERAL,
      isImage: false
    },
    {
      icon: "⚡",
      label: "Daily Routine",
      prompt: "Design an energizing morning and evening routine to boost productivity and maintain work-life balance.",
      mode: SkillMode.GENERAL,
      isImage: false
    },
    {
      icon: "🌱",
      label: "Form Habits",
      prompt: "Share actionable atomic habit strategies to build consistency in daily learning, exercise, and focus.",
      mode: SkillMode.GENERAL,
      isImage: false
    }
  ];

  // 2. Evergreen Pool — Creative Writing (STRICT 1-2 WORDS)
  const creativePool: SuggestionCandidate[] = [
    {
      icon: "✉️",
      label: "Write Letter",
      prompt: "Write a warm, heartfelt, and memorable letter expressing sincere appreciation, personal reflections, and thoughtful wishes.",
      mode: SkillMode.CREATIVE,
      isImage: false
    },
    {
      icon: "📖",
      label: "Story Opening",
      prompt: "Write a captivating, cinematic opening scene for a mystery story set in an old automated lighthouse during a sudden storm.",
      mode: SkillMode.CREATIVE,
      isImage: false
    },
    {
      icon: "🎭",
      label: "Dramatic Scene",
      prompt: "Draft a tense, subtext-heavy dialogue scene between two characters who discover a long-buried secret.",
      mode: SkillMode.CREATIVE,
      isImage: false
    },
    {
      icon: "📜",
      label: "Write Poem",
      prompt: "Compose an evocative, lyrical poem exploring the passage of time, twilight reflections, and personal growth.",
      mode: SkillMode.CREATIVE,
      isImage: false
    },
    {
      icon: "🖋️",
      label: "Creative Letter",
      prompt: "Write a poetic, atmospheric letter from an explorer documenting a serene discovery in a hidden mountain valley.",
      mode: SkillMode.CREATIVE,
      isImage: false
    },
    {
      icon: "📚",
      label: "Novel Outline",
      prompt: "Create a compelling three-act plot outline for a science fiction novel exploring deep space exploration and human resilience.",
      mode: SkillMode.CREATIVE,
      isImage: false
    },
    {
      icon: "🎬",
      label: "Dialogue Script",
      prompt: "Write a sharp, witty screenplay scene between two ambitious innovators preparing to pitch an unconventional concept.",
      mode: SkillMode.CREATIVE,
      isImage: false
    },
    {
      icon: "👤",
      label: "Character Arc",
      prompt: "Develop a deep, multifaceted character profile with core motivations, inner flaws, relationships, and a transformative arc.",
      mode: SkillMode.CREATIVE,
      isImage: false
    },
    {
      icon: "🎵",
      label: "Song Lyrics",
      prompt: "Write rhythmic, emotional song lyrics with verses, a catchy chorus, and a reflective bridge about embarking on a new journey.",
      mode: SkillMode.CREATIVE,
      isImage: false
    }
  ];

  // 3. Evergreen Pool — Research & Analysis (STRICT 1-2 WORDS)
  const researchPool: SuggestionCandidate[] = [
    {
      icon: "🔬",
      label: "Research Topic",
      prompt: "Provide a comprehensive, objective overview of current scientific breakthroughs in quantum computing and silicon photonics.",
      mode: SkillMode.RESEARCH,
      isImage: false
    },
    {
      icon: "📊",
      label: "Analyze Data",
      prompt: "Explain how to effectively analyze quantitative datasets, identify key statistical trends, and interpret variance.",
      mode: SkillMode.RESEARCH,
      isImage: false
    },
    {
      icon: "🧠",
      label: "Cognitive Study",
      prompt: "Summarize recent neuroscience findings on how deep sleep and REM cycles optimize neuroplasticity and memory retention.",
      mode: SkillMode.RESEARCH,
      isImage: false
    },
    {
      icon: "⚡",
      label: "Clean Energy",
      prompt: "Analyze current efficiency breakthroughs, material challenges, and global market adoption of grid-scale solid-state batteries.",
      mode: SkillMode.RESEARCH,
      isImage: false
    },
    {
      icon: "🤖",
      label: "AI Ethics",
      prompt: "Provide a detailed analysis of ethical considerations, transparency standards, and safety guardrails in foundation models.",
      mode: SkillMode.RESEARCH,
      isImage: false
    },
    {
      icon: "📈",
      label: "Tech Trends",
      prompt: "Synthesize the top technological breakthroughs shaping autonomous edge computing, robotics, and generative AI this year.",
      mode: SkillMode.RESEARCH,
      isImage: false
    },
    {
      icon: "🏛️",
      label: "Explore History",
      prompt: "Analyze the socio-economic factors, urban engineering, and trade dynamics of ancient civilization crossroads.",
      mode: SkillMode.RESEARCH,
      isImage: false
    },
    {
      icon: "🌌",
      label: "Explore Space",
      prompt: "Summarize the latest discoveries from deep space observatories regarding exoplanetary atmospheres and early star formation.",
      mode: SkillMode.RESEARCH,
      isImage: false
    },
    {
      icon: "⚽",
      label: "FIFA Results",
      prompt: "Provide a detailed breakdown of recent international tournament results, standout tactical formations, and player performances.",
      mode: SkillMode.RESEARCH,
      isImage: false
    }
  ];

  // 4. Evergreen Pool — Code Assistant (STRICT 1-2 WORDS)
  const codingPool: SuggestionCandidate[] = [
    {
      icon: "🐛",
      label: "Debug Code",
      prompt: "Help me diagnose and fix a subtle state synchronization and re-render performance bug in a React component.",
      mode: SkillMode.CODING,
      isImage: false
    },
    {
      icon: "🐍",
      label: "Learn Python",
      prompt: "Provide a clean, practical guide with code examples for Python list comprehensions, generators, async IO, and decorators.",
      mode: SkillMode.CODING,
      isImage: false
    },
    {
      icon: "⚛️",
      label: "React Component",
      prompt: "Build an accessible, high-performance interactive modal component in React with smooth animations and keyboard traps.",
      mode: SkillMode.CODING,
      isImage: false
    },
    {
      icon: "🗄️",
      label: "Optimize SQL",
      prompt: "Demonstrate how to analyze an EXPLAIN query execution plan, design composite indexes, and optimize slow database queries.",
      mode: SkillMode.CODING,
      isImage: false
    },
    {
      icon: "🛠️",
      label: "Refactor Code",
      prompt: "Walk me through refactoring a complex monolithic module into clean, modular, and easily testable TypeScript functions.",
      mode: SkillMode.CODING,
      isImage: false
    },
    {
      icon: "🌐",
      label: "Design API",
      prompt: "Design a clean RESTful and GraphQL API schema for a modern web application with pagination, filtering, and error handling.",
      mode: SkillMode.CODING,
      isImage: false
    },
    {
      icon: "📦",
      label: "Vite Setup",
      prompt: "Share a modern Vite and TypeScript configuration with alias paths, bundle analyzers, and production build optimizations.",
      mode: SkillMode.CODING,
      isImage: false
    },
    {
      icon: "🔒",
      label: "Secure Auth",
      prompt: "Explain best security practices for JWT token handling, HTTP-only cookies, and CSRF protection in web applications.",
      mode: SkillMode.CODING,
      isImage: false
    }
  ];

  // 5. Evergreen Pool — Image Generation (STRICT 1-2 WORDS)
  const imagePool: SuggestionCandidate[] = [
    {
      icon: "🎨",
      label: "Create Image",
      prompt: "Create a breathtaking, cinematic photorealistic landscape of an ancient moss-covered stone temple in misty morning light, 8k resolution.",
      mode: SkillMode.GENERAL,
      isImage: true
    },
    {
      icon: "🏷️",
      label: "Design Logo",
      prompt: "Design a clean, minimalist vector logo concept for an eco-friendly tech startup with modern geometry on a clean background.",
      mode: SkillMode.GENERAL,
      isImage: true
    },
    {
      icon: "🖼️",
      label: "Make Poster",
      prompt: "Create a vibrant, retro-futuristic travel poster for a space voyage to the rings of Saturn, bold typography and rich colors.",
      mode: SkillMode.GENERAL,
      isImage: true
    },
    {
      icon: "🏙️",
      label: "Cyberpunk Art",
      prompt: "Generate a hyper-detailed cyberpunk city skyline at night with neon holographic advertisements reflecting on wet streets.",
      mode: SkillMode.GENERAL,
      isImage: true
    },
    {
      icon: "🌊",
      label: "Glowing Oceans",
      prompt: "Create a mesmerizing photorealistic photograph of bioluminescent blue waves crashing against dark coastal cliffs at twilight.",
      mode: SkillMode.GENERAL,
      isImage: true
    },
    {
      icon: "✨",
      label: "Stargazing Night",
      prompt: "Create a stunning wide-angle photograph of the Milky Way glowing brilliantly above a peaceful alpine campsite.",
      mode: SkillMode.GENERAL,
      isImage: true
    },
    {
      icon: "🏎️",
      label: "Studio Shot",
      prompt: "Create a dramatic studio product shot of a sleek matte-black sports car illuminated with soft edge lighting and reflective floor.",
      mode: SkillMode.GENERAL,
      isImage: true
    },
    {
      icon: "🐺",
      label: "Neon Animal",
      prompt: "Generate a high-detail digital artwork of a majestic wolf formed from vibrant neon geometric lines on a dark canvas.",
      mode: SkillMode.GENERAL,
      isImage: true
    }
  ];

  // 6. Evergreen Pool — Video Generation Studio (STRICT 1-2 WORDS)
  const videoPool: SuggestionCandidate[] = [
    {
      icon: "🎬",
      label: "Create Video",
      prompt: "Slow cinematic aerial reveal over a mist-covered coastal cliffside at golden sunrise, atmospheric waves breaking below.",
      mode: SkillMode.GENERAL,
      isVideo: true,
      description: "Launch B-Box Video Studio"
    },
    {
      icon: "🛸",
      label: "Cinema Drone",
      prompt: "Dynamic FPV orbital drone shot gliding around a neon-lit futuristic transit station in evening rain.",
      mode: SkillMode.GENERAL,
      isVideo: true,
      description: "Direct a multi-clip sequence"
    },
    {
      icon: "📽️",
      label: "Animate Scene",
      prompt: "Subtle atmospheric motion through an autumn bamboo forest with shafts of warm sunlight and drifting leaves.",
      mode: SkillMode.GENERAL,
      isVideo: true,
      description: "Generate AI motion & audio"
    },
    {
      icon: "🎥",
      label: "Product Reel",
      prompt: "Studio turntable shot of a brushed titanium timepiece under dramatic rim lighting with shallow depth of field.",
      mode: SkillMode.GENERAL,
      isVideo: true,
      description: "Produce high-contrast reel"
    }
  ];

  // Contextual, Monthly & Seasonal additions (STRICT 1-2 WORDS)
  const contextualPool: SuggestionCandidate[] = [];

  // August / Late Summer context
  if (month === 7) {
    contextualPool.push(
      {
        icon: "🇮🇳",
        label: "Independence Day",
        prompt: "Create an inspiring tribute celebrating India's Independence Day highlighting scientific achievements and cultural unity.",
        mode: SkillMode.GENERAL,
        isImage: false
      },
      {
        icon: "🎒",
        label: "Back School",
        prompt: "Create a comprehensive back-to-school preparation checklist and daily study planner for academic success.",
        mode: SkillMode.GENERAL,
        isImage: false
      },
      {
        icon: "🚀",
        label: "Space Mission",
        prompt: "Summarize recent lunar exploration missions and upcoming deep-space planetary probes.",
        mode: SkillMode.RESEARCH,
        isImage: false
      },
      {
        icon: "🌧️",
        label: "Monsoon Rain",
        prompt: "Create a cozy, photorealistic photograph of raindrops cascading down a warm café window overlooking a bustling city.",
        mode: SkillMode.GENERAL,
        isImage: true
      },
      {
        icon: "🌅",
        label: "Summer Sunset",
        prompt: "Create a gorgeous golden-hour sunset photograph over a tranquil lake with reflections of amber clouds.",
        mode: SkillMode.GENERAL,
        isImage: true
      }
    );
  }
  // Autumn context (Sep-Nov)
  else if (season === 'autumn') {
    contextualPool.push(
      {
        icon: "🍂",
        label: "Autumn Cabin",
        prompt: "Create a cozy autumn illustration of a rustic log cabin surrounded by golden maple trees and falling leaves.",
        mode: SkillMode.GENERAL,
        isImage: true
      },
      {
        icon: "🎃",
        label: "Halloween Art",
        prompt: "Create an atmospheric gothic-themed illustration of a mysterious castle under a full moon with glowing lanterns.",
        mode: SkillMode.GENERAL,
        isImage: true
      },
      {
        icon: "🕯️",
        label: "Gratitude Journal",
        prompt: "Suggest a 7-day reflective gratitude journaling guide designed for mindfulness and appreciation.",
        mode: SkillMode.GENERAL,
        isImage: false
      },
      {
        icon: "📚",
        label: "Study Season",
        prompt: "Design a deep work schedule for university exam preparation with focused study sprints.",
        mode: SkillMode.GENERAL,
        isImage: false
      }
    );
  }
  // Winter context (Dec-Feb)
  else if (season === 'winter') {
    contextualPool.push(
      {
        icon: "❄️",
        label: "Winter Cabin",
        prompt: "Create a serene winter photograph of a snow-blanketed cabin with warm glowing windows under the Northern Lights.",
        mode: SkillMode.GENERAL,
        isImage: true
      },
      {
        icon: "🎆",
        label: "New Year",
        prompt: "Create a celebratory photorealistic shot of vibrant fireworks bursting over a futuristic city skyline.",
        mode: SkillMode.GENERAL,
        isImage: true
      },
      {
        icon: "🎄",
        label: "Holiday Story",
        prompt: "Draft a heartwarming holiday story set in a snowy mountain town about community, warmth, and hope.",
        mode: SkillMode.CREATIVE,
        isImage: false
      },
      {
        icon: "💖",
        label: "Valentine Art",
        prompt: "Create a romantic, soft-focus illustration of a cozy park bench surrounded by warm fairy lights in winter.",
        mode: SkillMode.GENERAL,
        isImage: true
      }
    );
  }
  // Spring context (Mar-May)
  else if (season === 'spring') {
    contextualPool.push(
      {
        icon: "🌸",
        label: "Spring Bloom",
        prompt: "Create a breathtaking macro photograph of cherry blossoms covered in glistening morning dew drops.",
        mode: SkillMode.GENERAL,
        isImage: true
      },
      {
        icon: "🎨",
        label: "Holi Art",
        prompt: "Create an energetic photograph of colorful powder explosion in mid-air during a vibrant spring Holi festival.",
        mode: SkillMode.GENERAL,
        isImage: true
      },
      {
        icon: "🌍",
        label: "Earth Day",
        prompt: "Create a macro photograph of a dewy green sprout emerging from rich soil with sunlight filtering through.",
        mode: SkillMode.GENERAL,
        isImage: true
      },
      {
        icon: "🗺️",
        label: "Spring Travel",
        prompt: "Plan a scenic 4-day spring nature excursion exploring blooming botanical gardens and national parks.",
        mode: SkillMode.GENERAL,
        isImage: false
      }
    );
  }

  // Load recently shown labels to avoid immediate repetitions
  let recentLabels: string[] = [];
  try {
    const raw = sessionStorage.getItem('bbox_recent_suggestion_labels');
    if (raw) recentLabels = JSON.parse(raw);
  } catch (e) {}

  const pickCandidate = (pool: SuggestionCandidate[]): SuggestionCandidate => {
    const available = pool.filter(item => !recentLabels.includes(item.label));
    const finalPool = available.length > 0 ? available : pool;
    return finalPool[Math.floor(Math.random() * finalPool.length)];
  };

  // Merge contextual items into respective pools
  const combinedGeneral = [...generalPool, ...contextualPool.filter(c => c.mode === SkillMode.GENERAL && !c.isImage && !c.isVideo)];
  const combinedCreative = [...creativePool, ...contextualPool.filter(c => c.mode === SkillMode.CREATIVE)];
  const combinedResearch = [...researchPool, ...contextualPool.filter(c => c.mode === SkillMode.RESEARCH)];
  const combinedCoding = [...codingPool, ...contextualPool.filter(c => c.mode === SkillMode.CODING)];
  const combinedImage = [...imagePool, ...contextualPool.filter(c => c.isImage)];
  const combinedVideo = [...videoPool, ...contextualPool.filter(c => c.isVideo)];

  const card1 = pickCandidate(combinedGeneral);
  const card2 = pickCandidate(combinedCreative);
  const card3 = pickCandidate(combinedResearch);
  const r4 = Math.random();
  const card4 = r4 < 0.34 ? pickCandidate(combinedVideo) : r4 < 0.67 ? pickCandidate(combinedCoding) : pickCandidate(combinedImage);

  const selectedCards = [card1, card2, card3, card4].map(c => ({
    ...c,
    label: sanitizeSuggestionLabel(c.label)
  }));

  // Update recent labels in sessionStorage
  const updatedRecentLabels = [...selectedCards.map(c => c.label), ...recentLabels].slice(0, 16);
  try {
    sessionStorage.setItem('bbox_recent_suggestion_labels', JSON.stringify(updatedRecentLabels));
  } catch (e) {}

  // Personalization: if favoriteMode exists, place that mode's card first
  if (favoriteMode) {
    const favIdx = selectedCards.findIndex(c => c.mode === favoriteMode);
    if (favIdx !== -1) {
      const [fav] = selectedCards.splice(favIdx, 1);
      selectedCards.unshift(fav);
      return selectedCards;
    }
  }

  // Random shuffle
  return selectedCards.sort(() => 0.5 - Math.random());
};

const MessageCodeContext = React.createContext<{
  messageContent: string;
  isStreaming: boolean;
}>({ messageContent: '', isStreaming: false });

const CodeBlockComponent: React.FC<{
  node?: any;
  inline?: boolean;
  className?: string;
  children?: React.ReactNode;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  [key: string]: any;
}> = React.memo(({ node, inline, className, children, theme, uiStyle = 'glass', ...props }) => {
  const { messageContent, isStreaming } = React.useContext(MessageCodeContext);
  const rawText = String(children ?? '').replace(/\r\n/g, '\n');
  const match = /language-([^\s]+)/.exec(className || '');
  const isSingleLine = !rawText.includes('\n') && (!node?.position || node.position.start.line === node.position.end.line);
  const isInlineCode = inline === true || (!className && isSingleLine);

  const cleanCode = rawText.replace(/\n$/, '');
  const detectedLang = match ? match[1] : (
    cleanCode.trim().startsWith('<!DOCTYPE') || cleanCode.trim().startsWith('<html') ? 'html' :
    cleanCode.trim().startsWith('<svg') ? 'svg' : 'text'
  );

  const [showInlinePreview, setShowInlinePreview] = useState(false);
  const [inlinePreviewData, setInlinePreviewData] = useState<{ htmlCode: string; projectFiles: ProjectFile[] } | null>(null);
  const [inlineConsoleLogs, setInlineConsoleLogs] = useState<ExecutionLog[] | null>(null);
  const [inlineSqlTables, setInlineSqlTables] = useState<SqlResultTable[]>([]);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [isRunningBlock, setIsRunningBlock] = useState(false);

  const handleRunBlock = useCallback(async (codeToExecute: string) => {
    const trimmed = codeToExecute.trim();
    if (!trimmed) return;

    const siblingFiles = messageContent ? parseCodeResponseToFiles(messageContent) : [];
    const extMap: Record<string, string> = {
      html: 'index.html',
      htm: 'index.html',
      svg: 'graphic.svg',
      css: 'styles.css',
      javascript: 'script.js',
      js: 'script.js',
      typescript: 'index.ts',
      ts: 'index.ts',
      jsx: 'App.jsx',
      tsx: 'App.tsx',
      react: 'App.tsx',
      python: 'main.py',
      py: 'main.py',
      sql: 'query.sql',
      json: 'data.json'
    };
    const fallbackName = extMap[detectedLang.toLowerCase()] || undefined;
    const resolved = codeRunnerService.resolveProjectExecutionTarget(trimmed, fallbackName, siblingFiles);
    const detected = resolved.detected;

    // Web preview (HTML / React / SVG / CSS-in-bundle / HTML+CSS+JS multi-file bundle)
    if (detected.isWebPreview) {
      setInlineConsoleLogs(null);
      setInlineSqlTables([]);
      setInlineError(null);
      setInlinePreviewData({
        htmlCode: resolved.code,
        projectFiles: resolved.files
      });
      setShowInlinePreview(true);
      return;
    }

    // Non-web code runs safely in isolated console runner inside chat
    setShowInlinePreview(false);
    setInlinePreviewData(null);
    setIsRunningBlock(true);
    setInlineError(null);
    setInlineSqlTables([]);

    try {
      const staticErr = codeRunnerService.detectStaticSyntaxErrors(resolved.code, detected.type);
      if (staticErr) {
        setInlineError(staticErr);
        setInlineConsoleLogs([{ type: 'error', message: staticErr, timestamp: Date.now() }]);
        return;
      }

      if (detected.type === 'javascript' || detected.type === 'typescript') {
        const res = await codeRunnerService.executeJavaScript(resolved.code);
        setInlineConsoleLogs(res.logs);
        if (!res.success && res.error) setInlineError(res.error);
      } else if (detected.type === 'python') {
        const res = await codeRunnerService.executePython(resolved.code);
        setInlineConsoleLogs(res.logs);
        if (!res.success && res.error) setInlineError(res.error);
      } else if (detected.type === 'sql') {
        const res = codeRunnerService.executeSql(resolved.code);
        setInlineConsoleLogs(res.logs);
        if (res.sqlTables) setInlineSqlTables(res.sqlTables);
        if (!res.success && res.error) setInlineError(res.error);
      } else if (detected.type === 'json') {
        const res = codeRunnerService.executeJsonValidation(resolved.code);
        setInlineConsoleLogs(res.logs);
        if (!res.success && res.error) setInlineError(res.error);
      } else {
        const res = codeRunnerService.validateNativeRuntime(resolved.code, detected);
        setInlineConsoleLogs(res.logs);
      }
    } catch (err: any) {
      const msg = err?.message || String(err);
      setInlineError(msg);
      setInlineConsoleLogs([{ type: 'error', message: msg, timestamp: Date.now() }]);
    } finally {
      setIsRunningBlock(false);
    }
  }, [messageContent, detectedLang]);

  if (isInlineCode) {
    return (
      <code
        className={`px-1.5 py-0.5 rounded-md font-mono text-[0.9em] ${
          theme === 'dark' ? 'bg-slate-800 text-blue-300' : 'bg-slate-100 text-blue-700'
        }`}
        {...props}
      >
        {injectBlinkingCursor(children, theme)}
      </code>
    );
  }

  return (
    <div className="my-3">
      <CodeBlock
        code={cleanCode}
        language={detectedLang}
        theme={theme}
        showLineNumbers={true}
        allowRun={!isStreaming}
        onRun={handleRunBlock}
      />

      {showInlinePreview && inlinePreviewData && (
        <div className="mt-2">
          <InteractiveLiveRenderer
            htmlCode={inlinePreviewData.htmlCode}
            projectFiles={inlinePreviewData.projectFiles}
            theme={theme}
            uiStyle={uiStyle}
            onClose={() => setShowInlinePreview(false)}
          />
        </div>
      )}

      {(isRunningBlock || inlineConsoleLogs !== null || inlineSqlTables.length > 0) && (
        <div
          className={`mt-2 rounded-2xl border overflow-hidden font-mono text-xs ${
            theme === 'dark'
              ? 'border-white/10 bg-[#06080d] text-slate-200'
              : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          <div
            className={`px-3.5 py-2 border-b flex items-center justify-between ${
              theme === 'dark' ? 'border-white/10 bg-[#0b0e14]' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-blue-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider">
                {isRunningBlock ? 'Running in sandbox...' : `Output (${detectedLang})`}
              </span>
              {inlineError && (
                <span className="flex items-center gap-1 text-[10px] text-rose-400 font-semibold">
                  <AlertTriangle className="w-3 h-3" /> Error
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setInlineConsoleLogs(null);
                setInlineSqlTables([]);
                setInlineError(null);
              }}
              className={`p-1 rounded-lg text-xs cursor-pointer ${
                theme === 'dark' ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/70'
              }`}
              title="Close Console Output"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3.5 space-y-2.5 max-h-72 overflow-y-auto custom-scrollbar">
            {inlineSqlTables.map((tbl, tIdx) => (
              <div
                key={`chat-sql-${tIdx}`}
                className={`rounded-xl border overflow-hidden ${
                  theme === 'dark' ? 'border-white/10 bg-[#0b0f17]' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="px-3 py-1.5 border-b border-white/10 text-[10px] font-semibold flex justify-between">
                  <span className="truncate">{tbl.statement}</span>
                  <span>{tbl.rowCount} row(s)</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className={theme === 'dark' ? 'bg-white/[0.04]' : 'bg-slate-100'}>
                        {tbl.columns.map(col => (
                          <th key={col} className="px-3 py-1.5 font-bold border-b border-white/10">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tbl.rows.map((r, rIdx) => (
                        <tr key={rIdx} className="border-t border-white/5">
                          {tbl.columns.map(col => (
                            <td key={col} className="px-3 py-1.5">
                              {r[col] === null || r[col] === undefined ? 'NULL' : String(r[col])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            {inlineConsoleLogs && inlineConsoleLogs.map((l, idx) => (
              <div
                key={`chat-log-${idx}`}
                className={`px-2.5 py-1.5 rounded-lg border whitespace-pre-wrap break-words ${
                  l.type === 'error'
                    ? (theme === 'dark' ? 'bg-red-950/40 border-red-900/50 text-red-300' : 'bg-red-50 border-red-200 text-red-700')
                    : l.type === 'warn'
                    ? (theme === 'dark' ? 'bg-amber-950/40 border-amber-900/50 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800')
                    : l.type === 'system'
                    ? (theme === 'dark' ? 'bg-blue-950/35 border-blue-900/45 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-700')
                    : (theme === 'dark' ? 'bg-white/[0.03] border-white/10 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-700')
                }`}
              >
                <span className="opacity-50 mr-2">&gt;</span>
                {l.message}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

interface NavigationButtonProps {
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  className?: string;
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  children: React.ReactNode;
}

const NavigationButton: React.FC<NavigationButtonProps> = React.memo(({
  onClick,
  className = '',
  title,
  ariaLabel,
  disabled,
  type = 'button',
  children
}) => (
  <button
    type={type}
    onClick={onClick}
    className={className}
    title={title}
    aria-label={ariaLabel || title}
    disabled={disabled}
  >
    {children}
  </button>
));

interface ChatHeaderNavProps {
  uiStyle: 'glass' | 'classic';
  theme: 'light' | 'dark';
  isSidebarOpen: boolean;
  sessionTitle?: string;
  hasMessages: boolean;
  onOpenMenu: () => void;
  onNewChat: () => void;
}

const ChatHeaderNav: React.FC<ChatHeaderNavProps> = React.memo(({
  uiStyle,
  theme,
  isSidebarOpen,
  sessionTitle,
  hasMessages,
  onOpenMenu,
  onNewChat
}) => {
  const btnClass = `p-2.5 rounded-xl transition-all cursor-pointer ${
    uiStyle === 'glass'
      ? 'glass-btn-grey'
      : (theme === 'dark' ? 'p-2 border border-slate-800 rounded-xl text-slate-300' : 'p-2 border border-slate-200 rounded-xl text-slate-700')
  }`;

  return (
    <div className={`p-4 flex justify-between items-center transition-colors ${
      uiStyle === 'glass'
        ? (theme === 'dark' ? 'border-b border-white/10 bg-transparent' : 'border-b border-white/60 bg-transparent')
        : ''
    } ${isSidebarOpen ? 'opacity-0' : 'opacity-100'}`}>
      <NavigationButton
        onClick={onOpenMenu}
        className={btnClass}
        title="Open Menu"
      >
        <Menu className="w-5 h-5" />
      </NavigationButton>
      <div className="flex flex-col items-center max-w-[60%] sm:max-w-[70%] text-center">
        {hasMessages && sessionTitle ? (
          <span className="text-sm sm:text-base font-semibold truncate text-slate-800 dark:text-slate-100 tracking-tight">
            {sessionTitle}
          </span>
        ) : (
          <Logo className="text-xl font-medium" />
        )}
      </div>
      <NavigationButton
        onClick={onNewChat}
        className={btnClass}
        title="New Chat"
      >
        <Home className="w-5 h-5" />
      </NavigationButton>
    </div>
  );
});

interface ChatSuggestionCardProps {
  suggestion: Suggestion;
  index: number;
  theme: 'light' | 'dark';
  uiStyle: 'glass' | 'classic';
  onSelect: (suggestion: Suggestion) => void;
}

const ChatSuggestionCard: React.FC<ChatSuggestionCardProps> = React.memo(({
  suggestion,
  index,
  theme,
  uiStyle,
  onSelect
}) => {
  const handleClick = useCallback(() => {
    onSelect(suggestion);
  }, [onSelect, suggestion]);

  return (
    <motion.button
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.25 + (index * 0.08) }}
      onClick={handleClick}
      className={`py-3.5 px-4 sm:py-4 sm:px-5 rounded-2xl text-left transition-all duration-200 flex items-center justify-between gap-4 active:scale-[0.98] group cursor-pointer border ${
        uiStyle === 'glass'
          ? 'glass-card glass-surface text-slate-800 dark:text-slate-100'
          : (theme === 'dark'
              ? 'bg-[#0A0A0A] border-slate-800/90 text-slate-200 hover:border-blue-500/50 hover:bg-slate-900 shadow-slate-900/40'
              : 'bg-white border-slate-200/80 text-slate-800 hover:border-blue-300 hover:bg-blue-50/30 shadow-slate-200/50')
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-blue-500/15 text-blue-400 group-hover:scale-105 group-hover:bg-blue-500/25 transition-all text-xl">
          {suggestion.icon}
        </div>
        <div className="flex flex-col min-w-0">
          <span className="truncate font-semibold text-[15px] sm:text-[16px] leading-snug tracking-tight">
            {suggestion.label}
          </span>
          <span className={`text-xs truncate font-normal leading-tight mt-0.5 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
            {getSuggestionSubtitle(suggestion)}
          </span>
        </div>
      </div>
      <div className="text-slate-400 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all shrink-0">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
      </div>
    </motion.button>
  );
});

interface MessageBubbleProps {
  message: Message;
  index: number;
  prevUserContent: string;
  theme: 'light' | 'dark';
  uiStyle: 'glass' | 'classic';
  activeSpeechId: string | null;
  activeSessionId: string | null;
  userId: string | null;
  onLogin: () => void;
  onPreviewImage: (url: string) => void;
  onPreviewDocument: (doc: GeneratedDocumentData) => void;
  onReadAloud: (msg: Message) => void;
  onRegenerate: (idx: number) => void;
  onOpenSources: (msg: Message) => void;
  onAcceptInteractiveSuggestion: (topic?: string, userPrompt?: string, messageId?: string) => void;
  onDeclineInteractiveSuggestion: (msgId: string) => void;
  onImageTransitionComplete: (msgId: string) => void;
  onImageTimeout: (msgId: string) => void;
  renderContent: (content: string, messageId: string, isStreaming?: boolean) => React.ReactNode;
}

const MessageBubble: React.FC<MessageBubbleProps> = React.memo(({
  message: m,
  index: i,
  prevUserContent,
  theme,
  uiStyle,
  activeSpeechId,
  activeSessionId,
  userId,
  onLogin,
  onPreviewImage,
  onPreviewDocument,
  onReadAloud,
  onRegenerate,
  onOpenSources,
  onAcceptInteractiveSuggestion,
  onDeclineInteractiveSuggestion,
  onImageTransitionComplete,
  onImageTimeout,
  renderContent
}) => {
  const [showAutoPreview, setShowAutoPreview] = useState(true);

  const preparedCode = useMemo(() => {
    if (m.role !== MessageRole.MODEL || m.isStreaming || m.interactiveUI || !m.content) {
      return null;
    }
    const prep = codeRunnerService.prepareMessageExecution(m.content);
    return prep.hasRunnableWeb && prep.primaryTarget ? prep : null;
  }, [m.role, m.isStreaming, m.interactiveUI, m.content]);

  const codeContextValue = useMemo(() => ({
    messageContent: m.content || '',
    isStreaming: Boolean(m.isStreaming)
  }), [m.content, m.isStreaming]);

  const handleImageTransitionComplete = useCallback(() => {
    onImageTransitionComplete(m.id);
  }, [onImageTransitionComplete, m.id]);

  const handleImageTimeout = useCallback(() => {
    onImageTimeout(m.id);
  }, [onImageTimeout, m.id]);

  const handleAcceptInteractive = useCallback(() => {
    onAcceptInteractiveSuggestion(m.interactiveOpportunityTopic, prevUserContent, m.id);
  }, [onAcceptInteractiveSuggestion, m.interactiveOpportunityTopic, prevUserContent, m.id]);

  const handleDeclineInteractive = useCallback(() => {
    onDeclineInteractiveSuggestion(m.id);
  }, [onDeclineInteractiveSuggestion, m.id]);

  return (
    <div className={`flex glass-enter-smooth ${m.role === MessageRole.USER ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[90%] p-6 sm:p-7 rounded-[28px] transition-all duration-300 ${
        m.role === MessageRole.USER
          ? (uiStyle === 'glass'
              ? 'glass-surface text-slate-800 dark:text-slate-100'
              : (theme === 'dark' ? 'bg-[#0d0f15] text-white border border-slate-800' : 'bg-slate-100 text-slate-800'))
          : (uiStyle === 'glass'
              ? `glass-surface ${theme === 'dark' ? 'text-slate-100' : 'text-slate-800'} ${m.isStreaming ? 'glass-responding-glow' : ''}`
              : '')
      }`}>
        {m.isLocked ? (
          <div className="flex flex-col items-center text-center gap-6 py-4 px-2 max-w-md mx-auto">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${theme === 'dark' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' : 'bg-amber-50 text-amber-600 border border-amber-100'}`}>
              <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
              </svg>
            </div>
            <div className="space-y-2">
              <p className={`text-[17px] font-semibold leading-relaxed ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                {m.content.split('\n\n')[0]}
              </p>
              {m.content.split('\n\n')[1] && (
                <p className={`text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'} font-medium`}>
                  {m.content.split('\n\n')[1]}
                </p>
              )}
            </div>
            <button
              onClick={onLogin}
              className="px-8 py-3.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-2xl shadow-lg shadow-blue-500/20 transition-all duration-300 hover:scale-[1.03] active:scale-95 uppercase tracking-wider"
            >
              Sign In
            </button>
          </div>
        ) : (
          m.role === MessageRole.USER ? (
            <div className="flex flex-col gap-3">
              {m.attachments && m.attachments.length > 0 && (
                <div className="flex flex-wrap gap-3 mb-2">
                  {m.attachments.filter(a => a.type === 'image').map((img) => (
                    <div
                      key={`msg-img-${m.id}-${img.id}`}
                      className="relative rounded-2xl overflow-hidden border border-slate-200/70 dark:border-white/15 bg-white/75 dark:bg-black/45 group shadow-md hover:shadow-lg transition-all cursor-pointer max-w-[280px]"
                      onClick={() => {
                        if (img.previewUrl) onPreviewImage(img.previewUrl);
                      }}
                      title="Click to view full screen"
                    >
                      <img
                        src={img.previewUrl}
                        alt={img.name || "Sent Image"}
                        className="max-h-60 max-w-full rounded-2xl object-contain hover:scale-[1.01] transition-transform duration-300"
                      />
                    </div>
                  ))}
                  {m.attachments.filter(a => a.type !== 'image').map((file, fileIdx) => (
                    <div key={`msg-file-${m.id}-${file.id || fileIdx}-${fileIdx}`} className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold shadow-sm max-w-[220px] ${
                      uiStyle === 'glass'
                        ? 'glass-subtle text-slate-700 dark:text-slate-200'
                        : (theme === 'dark' ? 'bg-[#0d0f15] border border-slate-800 text-slate-300' : 'bg-white/80 border border-slate-200 text-slate-700')
                    }`}>
                      <FileText className="w-5 h-5 text-blue-500 shrink-0" />
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="truncate block font-bold leading-tight">{file.name || 'document'}</span>
                        <span className="text-[9px] font-mono opacity-50 uppercase font-bold leading-none">{file.mimeType?.split('/')[1]?.toUpperCase() || 'FILE'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="whitespace-pre-wrap leading-relaxed break-words">{m.content}</p>
            </div>
          ) : (
            m.isGeneratingImage ? (
              <ImageGenerationPlaceholder
                aspectRatio={m.imageAspectRatio || '16:9'}
                theme={theme}
                uiStyle={uiStyle}
                prompt={m.imagePrompt || prevUserContent}
                isCompleted={!!m.generatedImage}
                onTransitionComplete={handleImageTransitionComplete}
                onTimeout={handleImageTimeout}
              />
            ) : m.isThinking ? (
              <SmartThinkingPlaceholder
                mode="general"
                userPrompt={prevUserContent}
                theme={theme}
                uiStyle={uiStyle}
              />
            ) : (
              <>
                {m.interactiveUIState === 'generating' ? (
                  <div className="space-y-4 w-full">
                    <InteractiveGenerationPlaceholder
                      theme={theme}
                      uiStyle={uiStyle}
                      topic={m.interactiveOpportunityTopic}
                    />
                    <MessageCodeContext.Provider value={codeContextValue}>
                      {m.content ? renderContent(m.content, m.id, m.isStreaming) : null}
                    </MessageCodeContext.Provider>
                  </div>
                ) : (m.interactiveUIState === 'ready' || m.interactiveUI) ? (
                  <div className="space-y-4 w-full">
                    <InteractiveLiveRenderer spec={m.interactiveUI} theme={theme} uiStyle={uiStyle} />
                    <MessageCodeContext.Provider value={codeContextValue}>
                      {m.content ? renderContent(m.content, m.id, m.isStreaming) : null}
                    </MessageCodeContext.Provider>
                  </div>
                ) : (preparedCode && preparedCode.primaryTarget && showAutoPreview) ? (
                  <div className="space-y-4 w-full">
                    <InteractiveLiveRenderer
                      htmlCode={preparedCode.primaryTarget.code}
                      projectFiles={preparedCode.files}
                      theme={theme}
                      uiStyle={uiStyle}
                      onClose={() => setShowAutoPreview(false)}
                    />
                    <MessageCodeContext.Provider value={codeContextValue}>
                      {renderContent(m.content, m.id, m.isStreaming)}
                    </MessageCodeContext.Provider>
                  </div>
                ) : (
                  <div className="space-y-4 w-full">
                    <MessageCodeContext.Provider value={codeContextValue}>
                      {m.content ? renderContent(m.content, m.id, m.isStreaming) : null}
                    </MessageCodeContext.Provider>
                    {m.interactiveUIState === 'suggestion' && !m.isStreaming && (
                      <InteractiveSuggestionCard
                        theme={theme}
                        uiStyle={uiStyle}
                        topic={m.interactiveOpportunityTopic}
                        onAccept={handleAcceptInteractive}
                        onDecline={handleDeclineInteractive}
                      />
                    )}
                  </div>
                )}
                {!m.isStreaming && (
                  <ResponseActionRow
                    msg={m}
                    idx={i}
                    theme={theme}
                    uiStyle={uiStyle}
                    activeSpeechId={activeSpeechId}
                    onReadAloud={onReadAloud}
                    onRegenerate={onRegenerate}
                    onOpenSources={onOpenSources}
                  />
                )}
              </>
            )
          )
        )}
        {!m.isLocked && m.generatedImage && !m.isGeneratingImage && (
          <GeneratedImage
            imageId={m.id}
            chatId={activeSessionId || "guest"}
            userId={userId}
            prompt={prevUserContent || "Generated Image"}
            fallbackBase64={!m.generatedImage.startsWith('http') ? m.generatedImage : undefined}
            initialImageUrl={m.generatedImage.startsWith('http') ? m.generatedImage : undefined}
            onClick={onPreviewImage}
          />
        )}
        {!m.isLocked && m.generatedDocument && (
          <div className="mt-4">
            <DocumentCard
              doc={m.generatedDocument}
              theme={theme}
              uiStyle={uiStyle}
              onPreview={onPreviewDocument}
            />
          </div>
        )}
      </div>
    </div>
  );
});

const App: React.FC = () => {
  const [skillMode, setSkillMode] = useState<SkillMode>(SkillMode.GENERAL);
  const [language, setLanguage] = useState<Language>(Language.ENGLISH);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('bbox_theme') === 'dark' ? 'dark' : 'light';
    } catch (e) {
      return 'light';
    }
  });
  const [uiStyle, setUiStyle] = useState<'glass' | 'classic'>(() => {
    try {
      return (localStorage.getItem('bbox_ui_style') as 'glass' | 'classic') || 'glass';
    } catch (e) {
      return 'glass';
    }
  });

  const composerGlow = useTypingGlow();

  const handleThemeChange = useCallback((newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
    try {
      localStorage.setItem('bbox_theme', newTheme);
    } catch (e) {}
  }, []);

  const handleUiStyleChange = useCallback((newStyle: 'glass' | 'classic') => {
    setUiStyle(newStyle);
    try {
      localStorage.setItem('bbox_ui_style', newStyle);
    } catch (e) {}
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.remove('light', 'dark', 'ui-glass', 'ui-classic');
    root.classList.add(theme, uiStyle === 'classic' ? 'ui-classic' : 'ui-glass');
    root.setAttribute('data-theme', theme);
  }, [theme, uiStyle]);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [currentPage, setCurrentPage] = useState<'home' | 'plans' | 'login' | 'gallery' | 'video'>('home');
  const [pendingVideoSeed, setPendingVideoSeed] = useState<VideoStudioSeed | null>(null);
  const [user] = useState<User>(CURRENT_USER);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [sessionMessagesMap, setSessionMessagesMap] = useState<{ [key: string]: Message[] }>({});
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [liveMode, setLiveMode] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isCodeMode, setIsCodeMode] = useState(false);
  const [aiStatus, setAiStatus] = useState<string>('');
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [activeSpeechId, setActiveSpeechId] = useState<string | null>(null);
  const [showShareMenu, setShowShareMenu] = useState<string | null>(null);
  const [fullScreenImage, setFullScreenImage] = useState<string | null>(null);
  const [previewDocument, setPreviewDocument] = useState<GeneratedDocumentData | null>(null);
  const [isPreviewLight, setIsPreviewLight] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<any>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [guestPopup, setGuestPopup] = useState<'chat' | 'upload' | 'memory' | 'personalization' | null>(null);
  const [showPolicies, setShowPolicies] = useState(false);
  const [policyInitialSection, setPolicyInitialSection] = useState<PolicySectionId>('terms');

  const handleOpenPolicies = useCallback((section: PolicySectionId = 'terms') => {
    setPolicyInitialSection(section);
    setShowPolicies(true);
  }, []);
  const [clipboardNotification, setClipboardNotification] = useState<{ id: string; message: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Latest-state refs so useCallback handlers maintain constant identity across high-frequency updates (typing/streaming)
  const inputValueRef = useRef(inputValue);
  inputValueRef.current = inputValue;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  const activeSessionIdRef = useRef(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const skillModeRef = useRef(skillMode);
  skillModeRef.current = skillMode;
  const firebaseUserRef = useRef(firebaseUser);
  firebaseUserRef.current = firebaseUser;
  const isGeneratingRef = useRef(isGenerating);
  isGeneratingRef.current = isGenerating;
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const sessionMessagesMapRef = useRef(sessionMessagesMap);
  sessionMessagesMapRef.current = sessionMessagesMap;
  const isListeningRef = useRef(isListening);
  isListeningRef.current = isListening;
  const isLoggingInRef = useRef(isLoggingIn);
  isLoggingInRef.current = isLoggingIn;

  useEffect(() => {
    if (!clipboardNotification) return;
    const timer = setTimeout(() => {
      setClipboardNotification(null);
    }, 2800);
    return () => clearTimeout(timer);
  }, [clipboardNotification]);

  const isMobileDevice = () => {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
  };

  const isImageRequest = (text: string, hasImageAttachments: boolean = false): boolean => {
    const { cleanText } = extractPromptMetadata(text);
    const visualIntent = classifyVisualRequest(
      cleanText,
      hasImageAttachments ? [{ type: 'image' } as Attachment] : []
    );
    return visualIntent === 'generate' || visualIntent === 'edit';
  };

  const detectAdvancedRequestType = (text: string, hasImageAttachments: boolean = false): 'image' | 'coding' | 'creative' | 'research' | null => {
    if (isImageRequest(text, hasImageAttachments)) {
      return 'image';
    }

    const { cleanText } = extractPromptMetadata(text);
    const normalized = cleanText.toLowerCase();

    // 1. Coding intent check
    const codingIdentifiers = [
      'code for', 'write code', 'program a', 'develop an app', 'write a python', 'javascript function', 
      'react component', 'debug this', 'fix this error', 'syntax error', 'html page', 'css style', 
      'sql query', 'create a calculator', 'coding a'
    ];
    if (codingIdentifiers.some(id => normalized.includes(id))) {
      return 'coding';
    }

    // 2. Creative Writing check
    const creativeIdentifiers = [
      'write me a story', 'write a short story', 'write a script', 'write a poem', 
      'write a lyrics', 'creative essay on', 'draft an email regarding', 'creative dialogue'
    ];
    if (creativeIdentifiers.some(id => normalized.includes(id))) {
      return 'creative';
    }

    // 3. Research check
    const researchIdentifiers = [
      'research about', 'research on', 'deep research', 'research electric', 'analyze the market', 
      'detailed analysis of', 'compare the details of'
    ];
    if (researchIdentifiers.some(id => normalized.includes(id))) {
      return 'research';
    }

    return null;
  };

  const getChatCollection = (mode: SkillMode) => {
    if (mode === SkillMode.CODING) return 'code_assistant_chats';
    if (mode === SkillMode.RESEARCH) return 'research_assistant_chats';
    if (mode === SkillMode.CREATIVE) return 'creative_writer_chats';
    return 'general_assistant_chats';
  };

  useEffect(() => {
    const config = LANGUAGES[language];
    document.body.style.fontFamily = config.fontFamily;
    document.documentElement.dir = config.rtl ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    document.body.setAttribute('data-font', 'google');
  }, [language]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setIsInitializing(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const handleGlobalPaste = async (e: ClipboardEvent) => {
      // Avoid intercepting clipboard events when user is in generic login view or has active popup
      if (document.activeElement?.tagName === 'INPUT' && (document.activeElement as HTMLInputElement).type === 'password') {
        return;
      }

      const clipboardData = e.clipboardData;
      if (!clipboardData) return;

      const items = Array.from(clipboardData.items);
      const imageItems = items.filter(item => item.kind === 'file' && item.type.startsWith('image/'));
      const textItem = items.find(item => item.kind === 'string' && item.type === 'text/plain');

      if (imageItems.length > 0) {
        e.preventDefault();

        setClipboardNotification({
          id: Math.random().toString(),
          message: "📋 Processing clipboard image...",
          type: 'info'
        });

        for (let i = 0; i < imageItems.length; i++) {
          const item = imageItems[i];
          const file = item.getAsFile();
          if (!file) continue;

          const resolvedMime = inferMimeType(file);

          // Limit size to 20MB
          const MAX_SIZE = 20 * 1024 * 1024;
          if (file.size > MAX_SIZE) {
            setClipboardNotification({
              id: Math.random().toString(),
              message: "❌ Image exceeds size limit (Max 20MB)",
              type: 'error'
            });
            continue;
          }

          // Validation of types
          const supportedFormats = [
            'image/png', 'image/jpeg', 'image/jpg', 'image/webp',
            'image/gif', 'image/bmp', 'image/svg+xml', 'image/heic', 'image/avif'
          ];
          const fileExtension = file.name ? file.name.split('.').pop()?.toLowerCase() : '';
          const isSupported = supportedFormats.includes(resolvedMime) || 
                              resolvedMime.startsWith('image/heic') || 
                              resolvedMime.startsWith('image/avif') ||
                              ['heic', 'avif', 'svg', 'bmp'].includes(fileExtension || '');

          if (!isSupported) {
            setClipboardNotification({
              id: Math.random().toString(),
              message: "❌ Unsupported clipboard content format",
              type: 'error'
            });
            continue;
          }

          const id = `${Date.now()}-${i}-paste`;
          const name = file.name || `pasted-image-${Date.now()}.${resolvedMime.split('/')[1] || 'png'}`;
          const previewUrl = URL.createObjectURL(file);

          setAttachments(prev => [...prev, {
            id,
            file,
            previewUrl,
            type: 'image',
            mimeType: resolvedMime,
            name
          }]);

          setClipboardNotification({
            id: Math.random().toString(),
            message: "🖼 Ready to send (Image pasted)",
            type: 'success'
          });

          // Process file to generative format
          try {
            const part = await fileToGenerativePart(file);
            setAttachments(prev => prev.map(a => a.id === id ? { ...a, base64: part.inlineData.data } : a));
          } catch (err) {
            console.error("Clipboard file transition failed:", err);
          }
        }

        if (textItem) {
          textItem.getAsString((text) => {
            setInputValue(prev => {
              if (!prev) return text;
              return prev + (prev.endsWith('\n') || prev.endsWith(' ') ? '' : ' ') + text;
            });
          });
        }
      }
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => {
      window.removeEventListener('paste', handleGlobalPaste);
    };
  }, [firebaseUser]);

  const detectCodingIntent = (text: string): boolean => {
    const codeKeywords = [
      'create', 'write', 'program', 'code', 'function', 'class', 'loop', 'variable',
      'array', 'object', 'fix', 'error', 'bug', 'debug', 'optimize', 'performance',
      'algorithm', 'script', 'react', 'javascript', 'typescript', 'python', 'html',
      'css', 'sql', 'database', 'api', 'regex', 'json', 'syntax'
    ];
    const normalizedText = text.toLowerCase();
    return codeKeywords.some(keyword => normalizedText.includes(keyword)) || /[\{\}\[\]\(\)=\+\-\*\/<>]/.test(text);
  };

  const [activeCodeSnippet, setActiveCodeSnippet] = useState<string | null>(null);
  const [codingIntent, setCodingIntent] = useState<boolean>(false);
  const [sessionCodeFilesMap, setSessionCodeFilesMap] = useState<{ [sessionId: string]: ProjectFile[] }>({});
  const [activeProjectFiles, setActiveProjectFiles] = useState<ProjectFile[]>([]);
  const [activeCodeFilePath, setActiveCodeFilePath] = useState<string | null>(null);
  const [keepCodeWorkspaceOpen, setKeepCodeWorkspaceOpen] = useState<boolean>(false);

  const activeCodeFilePathRef = useRef(activeCodeFilePath);
  activeCodeFilePathRef.current = activeCodeFilePath;
  const activeProjectFilesRef = useRef(activeProjectFiles);
  activeProjectFilesRef.current = activeProjectFiles;
  const sessionCodeFilesMapRef = useRef(sessionCodeFilesMap);
  sessionCodeFilesMapRef.current = sessionCodeFilesMap;

  const filteredSessions = useMemo(() => {
    return sessions.filter(s => {
      if (skillMode === SkillMode.CODING) return s.skillMode === SkillMode.CODING;
      if (skillMode === SkillMode.RESEARCH) return s.skillMode === SkillMode.RESEARCH;
      if (skillMode === SkillMode.CREATIVE) return s.skillMode === SkillMode.CREATIVE;
      return !s.skillMode || s.skillMode === SkillMode.GENERAL;
    });
  }, [sessions, skillMode]);

  const handleGoogleLogin = useCallback(async () => {
    if (isLoggingInRef.current) return;
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      if (err.code === 'auth/popup-blocked') setAuthError("Popup blocked. Please allow popups for this site and try again.");
      else if (err.code === 'auth/cancelled-popup-request') setAuthError("Login request was cancelled. Please try again.");
      else if (err.code === 'auth/popup-closed-by-user') setAuthError("Login window was closed before completion.");
      else setAuthError(err.message || "An unexpected error occurred during login.");
    } finally {
      setIsLoggingIn(false);
    }
  }, []);

  useEffect(() => {
    if (fullScreenImage) {
      const img = new window.Image();
      img.crossOrigin = "anonymous";
      img.src = fullScreenImage;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const sw = 200, sh = 100;
        canvas.width = sw; canvas.height = sh;
        ctx.drawImage(img, 0, img.height - sh, sw, sh, 0, 0, sw, sh);
        try {
          const data = ctx.getImageData(0, 0, sw, sh).data;
          let r = 0, g = 0, b = 0;
          for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i+1]; b += data[i+2]; }
          const avg = (r + g + b) / (data.length / 4 * 3);
          setIsPreviewLight(avg > 180);
        } catch (e) { setIsPreviewLight(false); }
      };
    } else setIsPreviewLight(false);
  }, [fullScreenImage]);

  const getAttachmentSource = (att: Attachment) => att.base64 && att.mimeType ? `data:${att.mimeType};base64,${att.base64}` : att.previewUrl;
  const handleImageError = useCallback((e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const img = e.currentTarget;
    if (img.dataset.retry !== 'true') { img.dataset.retry = 'true'; const src = img.src; img.src = ''; img.src = src; }
  }, []);

  const [currentWelcomingQuote, setCurrentWelcomingQuote] = useState<string>(() => getNextWelcomingQuote());
  const [activeSuggestions, setActiveSuggestions] = useState<Suggestion[]>(() => getSmarterSuggestions());
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [initialScrolled, setInitialScrolled] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => { if (messagesEndRef.current) messagesEndRef.current.scrollIntoView({ behavior }); };
  const handleScroll = useCallback(() => {
    if (scrollContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
      const distance = scrollHeight - scrollTop - clientHeight;
      setIsAtBottom(distance <= 150);
      const threshold = isMobileDevice() ? 200 : 450;
      setShowScrollButton(distance > threshold);
    }
  }, []);

  const forceScrollToBottom = (behavior: ScrollBehavior = 'auto') => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
      if (messagesEndRef.current) messagesEndRef.current.scrollIntoView({ behavior, block: 'end' });
    }
  };

  useEffect(() => { if (isAtBottom && messagesEndRef.current) scrollToBottom(isGenerating ? 'auto' : 'smooth'); }, [messages.length, isAtBottom]);
  useEffect(() => {
    if (!isInitializing && messages.length > 0) {
      forceScrollToBottom('auto');
      const timers = [setTimeout(() => forceScrollToBottom('auto'), 50), setTimeout(() => forceScrollToBottom('auto'), 150), setTimeout(() => { forceScrollToBottom('auto'); setInitialScrolled(true); }, 300)];
      return () => timers.forEach(t => clearTimeout(t));
    }
  }, [isInitializing, activeSessionId]);

  const TypeableHeading = ({ level, children }: { level: number, children: React.ReactNode }) => {
    const text = typeof children === 'string' ? children : '';
    const className = `text-${level === 1 ? '2xl' : level === 2 ? 'xl' : 'lg'} font-medium mt-${level === 1 ? '8' : level === 2 ? '6' : '4'} mb-${level === 1 ? '4' : level === 2 ? '3' : '2'} flex items-center gap-2 tracking-tight`;
    if (!text) return React.createElement(`h${level}` as any, { className }, children);
    return React.createElement(`h${level}` as any, { className }, <TypingEffect text={text} speed={30} />);
  };

  const markdownComponents = useMemo(() => ({
    p: ({ children }: any) => <div className="mb-4 last:mb-0 leading-relaxed text-opacity-90">{injectBlinkingCursor(children, theme)}</div>,
    h1: ({ children }: any) => <h1 className="text-2xl font-bold mt-8 mb-4 flex items-center gap-2 tracking-tight">{injectBlinkingCursor(children, theme)}</h1>,
    h2: ({ children }: any) => <h2 className="text-xl font-bold mt-6 mb-3 flex items-center gap-2 tracking-tight">{injectBlinkingCursor(children, theme)}</h2>,
    h3: ({ children }: any) => <h3 className="text-lg font-bold mt-4 mb-2 flex items-center gap-2 tracking-tight">{injectBlinkingCursor(children, theme)}</h3>,
    ul: ({ children }: any) => <ul className="list-none space-y-2 mb-4 ml-2">{children}</ul>,
    ol: ({ children }: any) => <ol className="list-decimal space-y-2 mb-4 ml-6">{children}</ol>,
    li: ({ children }: any) => (
      <li className="flex gap-4 leading-relaxed items-start group">
        <span className={`font-bold mt-2 w-1.5 h-1.5 rounded-full shrink-0 ${theme === 'dark' ? 'bg-blue-500/40' : 'bg-blue-400'}`} />
        <span className="flex-1 -mt-0.5">{injectBlinkingCursor(children, theme)}</span>
      </li>
    ),
    blockquote: ({ children }: any) => (
      <blockquote className={`border-l-4 pl-4 py-2 my-4 rounded-r-lg ${theme === 'dark' ? 'border-slate-700 bg-slate-800/30' : 'border-slate-200 bg-slate-50'}`}>{injectBlinkingCursor(children, theme)}</blockquote>
    ),
    pre: ({ children }: any) => <>{children}</>,
    code: (props: any) => <CodeBlockComponent {...props} theme={theme} uiStyle={uiStyle} />,
    hr: () => <hr className={`my-8 border-t-[1.5px] ${theme === 'dark' ? 'border-slate-800' : 'border-slate-200'}`} />,
    strong: ({ children }: any) => <strong className={`font-bold ${theme === 'dark' ? 'text-blue-400' : 'text-blue-600'}`}>{injectBlinkingCursor(children, theme)}</strong>,
    em: ({ children }: any) => <em className="italic">{injectBlinkingCursor(children, theme)}</em>,
    a: ({ href, children }: any) => (
      <a href={href} target="_blank" rel="noopener noreferrer" className={`underline underline-offset-2 font-medium ${theme === 'dark' ? 'text-blue-400 hover:text-blue-300' : 'text-blue-600 hover:text-blue-700'}`}>
        {children}
      </a>
    ),
    table: ({ children }: any) => (
      <div className={`my-4 overflow-x-auto rounded-2xl border ${theme === 'dark' ? 'border-white/[0.1]' : 'border-slate-200'}`}>
        <table className="w-full text-left border-collapse text-sm">{children}</table>
      </div>
    ),
    thead: ({ children }: any) => (
      <thead className={theme === 'dark' ? 'bg-white/[0.05] text-slate-100' : 'bg-slate-100 text-slate-900'}>
        {children}
      </thead>
    ),
    th: ({ children }: any) => (
      <th className={`px-3.5 py-2.5 font-semibold border-b ${theme === 'dark' ? 'border-white/[0.1]' : 'border-slate-200'}`}>{children}</th>
    ),
    td: ({ children }: any) => (
      <td className={`px-3.5 py-2.5 border-b ${theme === 'dark' ? 'border-white/[0.06] text-slate-200' : 'border-slate-100 text-slate-700'}`}>{children}</td>
    ),
  }), [theme, uiStyle]);

  const renderContent = useCallback((content: string, _messageId: string, isStreaming: boolean = false) => {
    if (!content && !isStreaming) return null;
    return (
      <StreamRenderer text={content} isStreaming={isStreaming}>
        {(displayedText) => (
          <div className="markdown-body relative">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={markdownComponents}>{displayedText}</ReactMarkdown>
          </div>
        )}
      </StreamRenderer>
    );
  }, [markdownComponents]);

  const [showPlansPage, setShowPlansPage] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [isUploadScreenOpen, setIsUploadScreenOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showApiKeyWarning, setShowApiKeyWarning] = useState(false);
  const [sourcesPopupMessage, setSourcesPopupMessage] = useState<Message | null>(null);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);

  const conversationImages = useMemo(() => {
    const list: { url: string; id?: string; prompt?: string; aspectRatio?: string }[] = [];
    messages.forEach((msg, idx) => {
      if (msg.generatedImage) {
        const promptText = (idx > 0 && messages[idx - 1]?.role === MessageRole.USER) 
          ? messages[idx - 1].content 
          : msg.content || 'Generated Image';
        list.push({
          url: msg.generatedImage,
          id: msg.id,
          prompt: promptText,
          aspectRatio: msg.imageAspectRatio || '16:9'
        });
      }
      if (msg.attachments) {
        msg.attachments.forEach(att => {
          if (att.previewUrl && att.type === 'image') {
            list.push({
              url: att.previewUrl,
              id: att.id,
              prompt: att.name || 'Uploaded image',
              aspectRatio: '16:9'
            });
          }
        });
      }
    });
    return list;
  }, [messages]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const codeTextareaRef = useRef<HTMLTextAreaElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const currentAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const activeSpeechIdRef = useRef<string | null>(null);
  const touchStartX = useRef<number>(0);
  const isRecognitionActive = useRef(false);
  const shouldBeListening = useRef(false);

  // Local storage helpers for seamless session persistence across reloads
  const getGuestSessions = (): ChatSession[] => {
    try {
      const raw = localStorage.getItem('bbox_guest_sessions');
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  };

  const getGuestMessagesMap = (): { [key: string]: Message[] } => {
    try {
      const raw = localStorage.getItem('bbox_guest_messages_map');
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  };

  const saveGuestData = (
    sessionsList: ChatSession[], 
    messagesMap: { [key: string]: Message[] }, 
    activeId?: string | null
  ) => {
    try {
      localStorage.setItem('bbox_guest_sessions', JSON.stringify(sessionsList));
      localStorage.setItem('bbox_guest_messages_map', JSON.stringify(messagesMap));
      if (activeId !== undefined) {
        if (activeId) {
          localStorage.setItem('bbox_guest_active_session_id', activeId);
        } else {
          localStorage.removeItem('bbox_guest_active_session_id');
        }
      }
    } catch (e) {}
  };

  const getCachedAuthSessions = (uid: string): ChatSession[] => {
    try {
      const raw = localStorage.getItem(`bbox_cached_sessions_${uid}`);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  };

  const saveCachedAuthSessions = (uid: string, sessionsList: ChatSession[]) => {
    try {
      localStorage.setItem(`bbox_cached_sessions_${uid}`, JSON.stringify(sessionsList));
    } catch (e) {}
  };

  useEffect(() => {
    let isMounted = true;

    if (firebaseUser) {
      const uid = firebaseUser.uid;
      // 1. Instant hydration from cached sessions so user sees chat history with 0ms delay
      const cached = getCachedAuthSessions(uid);
      if (cached.length > 0) {
        setSessions(cached);
      }

      const savedActiveId = localStorage.getItem(`bbox_active_session_id_${uid}`);

      const loadHistory = async () => {
        try {
          const collections = [
            'general_assistant_chats', 
            'code_assistant_chats', 
            'research_assistant_chats', 
            'creative_writer_chats'
          ];
          
          // Query all collections concurrently without composite 'where' + 'orderBy' to avoid missing index errors
          const results = await Promise.allSettled(
            collections.map(colName => getDocs(collection(db, 'users', uid, colName)))
          );

          let loadedSessions: ChatSession[] = [];
          results.forEach(res => {
            if (res.status === 'fulfilled') {
              loadedSessions.push(...res.value.docs.map(d => ({ ...d.data(), id: d.id } as ChatSession)));
            }
          });

          // Deduplicate and sort descending by updatedAt in JavaScript
          const unique = Array.from(new Map(loadedSessions.map(s => [s.id, s])).values())
            .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));

          if (!isMounted) return;

          setSessions(unique);
          saveCachedAuthSessions(uid, unique);

          // Restore last active session if saved and present in sessions
          if (savedActiveId && unique.some(s => s.id === savedActiveId)) {
            handleSelectSession(savedActiveId);
          }
        } catch (err) {
          console.warn("Firestore history load issue, kept local cache:", err);
        } finally {
          if (isMounted) setIsInitializing(false);
        }
      };

      loadHistory();
    } else {
      // Guest mode: restore sessions and last active session from localStorage
      const guestSessions = getGuestSessions();
      const guestMap = getGuestMessagesMap();
      const savedGuestActiveId = localStorage.getItem('bbox_guest_active_session_id');

      setSessions(guestSessions);
      setSessionMessagesMap(guestMap);

      if (savedGuestActiveId && guestSessions.some(s => s.id === savedGuestActiveId)) {
        setActiveSessionId(savedGuestActiveId);
        const activeMsgs = guestMap[savedGuestActiveId] || [];
        setMessages(activeMsgs);
        imagePrefetchService.prefetchMessagesImages(activeMsgs);
        const s = guestSessions.find(x => x.id === savedGuestActiveId);
        if (s?.skillMode) setSkillMode(s.skillMode);
      } else {
        setActiveSessionId(null);
        setMessages([]);
      }
      setIsInitializing(false);
    }

    return () => {
      isMounted = false;
    };
  }, [firebaseUser]);

  useEffect(() => {
    const loadStart = Date.now(), minLoad = 2000;
    const finish = () => { const elapsed = Date.now() - loadStart; setTimeout(() => { setIsLoading(false); setTimeout(() => setIsInitializing(false), 300); }, Math.max(0, minLoad - elapsed)); };
    if (document.readyState === 'complete') finish(); else { window.addEventListener('load', finish); return () => window.removeEventListener('load', finish); }
  }, []);

  useEffect(() => {
    const adjustHeight = (ref: React.RefObject<HTMLTextAreaElement>) => { if (ref.current) { ref.current.style.height = 'auto'; ref.current.style.height = `${Math.min(ref.current.scrollHeight, 300)}px`; } };
    if (isCodeMode) adjustHeight(codeTextareaRef); else adjustHeight(textareaRef);
  }, [inputValue, isCodeMode]);

  const loadBackgroundSuggestions = useCallback(async () => {
    try {
      const now = new Date();
      const hour = now.getHours();
      const month = now.getMonth();
      const day = now.getDate();

      // Time of Day
      let timeOfDay = 'morning';
      if (hour >= 5 && hour < 12) timeOfDay = 'morning';
      else if (hour >= 12 && hour < 18) timeOfDay = 'afternoon';
      else if (hour >= 18 && hour < 22) timeOfDay = 'evening';
      else timeOfDay = 'night';

      // Season
      let season = 'summer';
      if (month === 11 || month === 0 || month === 1) season = 'winter';
      else if (month >= 2 && month <= 4) season = 'spring';
      else if (month >= 5 && month <= 7) season = 'summer';
      else season = 'autumn';

      // Active festival
      let currentFestival = '';
      if ((month === 11 && day >= 31) || (month === 0 && day <= 5)) currentFestival = 'New Year';
      else if (month === 1 && day >= 10 && day <= 15) currentFestival = "Valentine's Day";
      else if (month === 2 || (month === 3 && day <= 15)) currentFestival = "Holi / Spring Festival";
      else if (month === 3 && day >= 18 && day <= 24) currentFestival = "Earth Day";
      else if (month === 7 && day >= 10 && day <= 20) currentFestival = "Independence Day & Monsoon";
      else if (month === 9 && day >= 24) currentFestival = "Halloween";
      else if (month === 10 && day >= 20 && day <= 28) currentFestival = "Thanksgiving";
      else if (month === 11 && day >= 15 && day <= 30) currentFestival = "Christmas and Winter Holidays";

      const cacheKey = `bbox_bg_suggestions_v1:${timeOfDay}:${season}:${currentFestival}`;
      try {
        const cachedRaw = sessionStorage.getItem(cacheKey);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (parsed && Array.isArray(parsed.items) && parsed.items.length === 4 && (Date.now() - (parsed.ts || 0)) < 6 * 60 * 60 * 1000) {
            setActiveSuggestions(parsed.items);
            return;
          }
        }
      } catch (e) {}

      const bgSuggestions = await geminiService.generateBackgroundSuggestions(timeOfDay, season, currentFestival);
      if (bgSuggestions && bgSuggestions.length === 4) {
        const normalized = bgSuggestions.map(s => ({
          ...s,
          label: sanitizeSuggestionLabel(s.label)
        }));
        setActiveSuggestions(normalized);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), items: normalized }));
        } catch (e) {}
      }
    } catch (error) {
      console.warn("Background suggestion generation skipped or failed:", error);
    }
  }, []);

  useEffect(() => {
    if (messages.length === 0) {
      setCurrentWelcomingQuote(getNextWelcomingQuote());
      setActiveSuggestions(getSmarterSuggestions());
      loadBackgroundSuggestions();
    }
  }, [messages.length, loadBackgroundSuggestions]);

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition(); recognition.continuous = true; recognition.interimResults = true;
    recognition.onresult = (event: any) => {
      let full = ''; for (let i = event.resultIndex; i < event.results.length; ++i) full += event.results[i][0].transcript;
      setInputValue(full.trim());
    };
    recognition.onend = () => { if (shouldBeListening.current) setTimeout(() => { if (shouldBeListening.current && !isRecognitionActive.current) try { recognition.start(); } catch(e) {} }, 10); };
    recognitionRef.current = recognition;
  }, []);

  const toggleVoiceTyping = useCallback(() => {
    if (!firebaseUserRef.current) { setGuestPopup('chat'); return; }
    if (!recognitionRef.current) return;
    if (isListeningRef.current) { setIsListening(false); shouldBeListening.current = false; try { recognitionRef.current.stop(); } catch(e) {} }
    else { setIsListening(true); shouldBeListening.current = true; try { recognitionRef.current.start(); } catch(e) {} }
  }, []);

  const handleCameraClick = useCallback(() => {
    if (!/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)) { setCameraError(true); setTimeout(() => setCameraError(false), 3000); } else cameraInputRef.current?.click();
  }, []);

  const extractProjectFilesFromMessages = useCallback((msgs: Message[]): ProjectFile[] => {
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m.role === MessageRole.MODEL && m.content) {
        const parsed = parseCodeResponseToFiles(m.content);
        if (parsed.length > 0) return parsed;
      }
      if (m.role === MessageRole.USER && m.attachments && m.attachments.length > 0) {
        const attFiles = attachmentsToProjectFiles(m.attachments);
        if (attFiles.length > 0) return attFiles;
      }
    }
    return [];
  }, []);

  const handleSelectCodeFile = useCallback((path: string) => {
    setActiveCodeFilePath(path);
    const target = activeProjectFilesRef.current.find(f => f.path === path);
    if (target) {
      setActiveCodeSnippet(target.content);
    }
  }, []);

  const handleUpdateCodeFile = useCallback((path: string | null, newContent: string) => {
    setActiveCodeSnippet(newContent);
    if (!path) return;
    setActiveProjectFiles(prev => {
      const exists = prev.some(f => f.path === path);
      const next = exists
        ? prev.map(f => (f.path === path ? { ...f, content: newContent } : f))
        : [
            ...prev,
            {
              path,
              name: path.split('/').pop() || path,
              language: inferLanguageFromFilename(path),
              content: newContent,
            },
          ];
      const sid = activeSessionIdRef.current;
      if (sid) {
        setSessionCodeFilesMap(map => ({ ...map, [sid]: next }));
      }
      return next;
    });
  }, []);

  const handleNewChat = useCallback(() => {
    geminiService.abortActiveRequest();
    setIsGenerating(false);
    setActiveSessionId(null);
    if (firebaseUserRef.current) {
      localStorage.removeItem(`bbox_active_session_id_${firebaseUserRef.current.uid}`);
    } else {
      localStorage.removeItem('bbox_guest_active_session_id');
    }
    setMessages([]);
    setAttachments([]);
    setInputValue('');
    setIsCodeMode(false);
    setActiveCodeSnippet(null);
    setActiveProjectFiles([]);
    setActiveCodeFilePath(null);
    setKeepCodeWorkspaceOpen(false);
    setCodingIntent(false);
    setCurrentWelcomingQuote(getNextWelcomingQuote());
    setActiveSuggestions(getSmarterSuggestions());
    setCurrentPage('home');
  }, []);

  const handleNewCodeProject = useCallback(() => {
    geminiService.abortActiveRequest();
    setIsGenerating(false);
    setActiveSessionId(null);
    if (firebaseUserRef.current) {
      localStorage.removeItem(`bbox_active_session_id_${firebaseUserRef.current.uid}`);
    } else {
      localStorage.removeItem('bbox_guest_active_session_id');
    }
    setMessages([]);
    setAttachments([]);
    setInputValue('');
    setActiveCodeSnippet(null);
    setActiveProjectFiles([]);
    setActiveCodeFilePath(null);
    setKeepCodeWorkspaceOpen(true);
    setCodingIntent(false);
    setSkillMode(SkillMode.CODING);
    setCurrentPage('home');
  }, []);

  const handleExitCodeWorkspaceToHome = useCallback(() => {
    geminiService.abortActiveRequest();
    setIsGenerating(false);
    setKeepCodeWorkspaceOpen(false);
    setActiveSessionId(null);
    setMessages([]);
    setAttachments([]);
    setInputValue('');
    setActiveCodeSnippet(null);
    setActiveProjectFiles([]);
    setActiveCodeFilePath(null);
  }, []);

  const syncProjectFilesForMessages = useCallback((sid: string, msgs: Message[]) => {
    const cached = sessionCodeFilesMapRef.current[sid];
    const files = cached && cached.length > 0 ? cached : extractProjectFilesFromMessages(msgs);
    setActiveProjectFiles(files);
    if (files.length > 0) {
      const entry = pickPrimaryEntryFile(files);
      setActiveCodeFilePath(entry);
      const entryObj = files.find(f => f.path === entry) || files[0];
      setActiveCodeSnippet(entryObj.content);
    } else {
      setActiveCodeFilePath(null);
      setActiveCodeSnippet(null);
    }
  }, [extractProjectFilesFromMessages]);

  const handleSelectSession = useCallback(async (id: string) => {
    geminiService.abortActiveRequest();
    setIsGenerating(false);
    setActiveSessionId(id);
    setCurrentPage('home');
    const session = sessionsRef.current.find(s => s.id === id);
    if (session?.skillMode) {
      setSkillMode(session.skillMode);
      if (session.skillMode === SkillMode.CODING) {
        setKeepCodeWorkspaceOpen(true);
      }
    }

    const userObj = firebaseUserRef.current;
    if (!userObj) {
      localStorage.setItem('bbox_guest_active_session_id', id);
      const guestMsgs = sessionMessagesMapRef.current[id] || getGuestMessagesMap()[id] || [];
      setSessionMessagesMap(prev => ({ ...prev, [id]: guestMsgs }));
      setMessages(guestMsgs);
      imagePrefetchService.prefetchMessagesImages(guestMsgs);
      if ((session?.skillMode || skillModeRef.current) === SkillMode.CODING) {
        syncProjectFilesForMessages(id, guestMsgs);
      }
      setAttachments([]);
      setInputValue('');
      return;
    }

    localStorage.setItem(`bbox_active_session_id_${userObj.uid}`, id);

    if (sessionMessagesMapRef.current[id]) {
      const cachedMsgs = sessionMessagesMapRef.current[id];
      setMessages(cachedMsgs);
      imagePrefetchService.prefetchMessagesImages(cachedMsgs);
      if ((session?.skillMode || skillModeRef.current) === SkillMode.CODING) {
        syncProjectFilesForMessages(id, cachedMsgs);
      }
      setAttachments([]);
      setInputValue('');
      return;
    }

    const colName = getChatCollection(session?.skillMode || skillModeRef.current);
    try {
      const snap = await getDocs(collection(db, 'users', userObj.uid, colName, id, 'messages'));
      const msgs = snap.docs.map(d => d.data() as Message);
      msgs.sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0));
      setSessionMessagesMap(prev => ({ ...prev, [id]: msgs }));
      setMessages(msgs);
      imagePrefetchService.prefetchMessagesImages(msgs);
      if ((session?.skillMode || skillModeRef.current) === SkillMode.CODING) {
        syncProjectFilesForMessages(id, msgs);
      }
    } catch (err) {
      console.warn("Could not load session messages from Firestore:", err);
    }
    setAttachments([]);
    setInputValue('');
  }, [syncProjectFilesForMessages]);

  const handleDeleteSession = useCallback(async (id: string) => {
    const session = sessionsRef.current.find(s => s.id === id);
    const col = getChatCollection(session?.skillMode || skillModeRef.current);
    const userObj = firebaseUserRef.current;

    setSessions(prev => {
      const updated = prev.filter(s => s.id !== id);
      if (userObj) {
        saveCachedAuthSessions(userObj.uid, updated);
      }
      return updated;
    });

    setSessionMessagesMap(prev => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });

    setSessionCodeFilesMap(prev => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });

    if (activeSessionIdRef.current === id) {
      if ((session?.skillMode || skillModeRef.current) === SkillMode.CODING) {
        handleNewCodeProject();
      } else {
        handleNewChat();
      }
      if (!userObj) {
        localStorage.removeItem('bbox_guest_active_session_id');
      } else {
        localStorage.removeItem(`bbox_active_session_id_${userObj.uid}`);
      }
    }

    if (!userObj) {
      const updatedGuestSessions = getGuestSessions().filter(s => s.id !== id);
      const updatedGuestMap = getGuestMessagesMap();
      delete updatedGuestMap[id];
      saveGuestData(updatedGuestSessions, updatedGuestMap);
      return;
    }

    try {
      const snap = await getDocs(collection(db, 'users', userObj.uid, col, id, 'messages'));
      for (const d of snap.docs) {
        await deleteDoc(doc(db, 'users', userObj.uid, col, id, 'messages', d.id));
      }
      await deleteDoc(doc(db, 'users', userObj.uid, col, id));
    } catch (err) {
      console.warn("Firestore session deletion warning:", err);
    }
  }, [handleNewChat, handleNewCodeProject]);

  const titledSessionsRef = useRef<Set<string>>(new Set());

  const deriveLocalChatTitle = useCallback((rawText: string, isImg: boolean = false): string => {
    const cleaned = (rawText || '')
      .replace(/^(please|can you|could you|help me|generate|create|make|build|write|draw|paint|render|design|show me)\s+(an?\s+)?/i, '')
      .replace(/[^\w\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const words = cleaned.split(' ').filter(Boolean).slice(0, 5);
    if (words.length === 0) return isImg ? 'Image Creation' : 'New Chat';
    return words.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }, []);

  const autoUpdateSessionTitle = useCallback(async (
    sessionId: string,
    historyMessages: Message[],
    mode: SkillMode,
    force: boolean = false
  ) => {
    if (!sessionId || !historyMessages || historyMessages.length === 0) return;

    const currentSession = sessionsRef.current.find(s => s.id === sessionId);
    const currentTitle = currentSession?.title || '';

    const isGenericTitle = !currentTitle || 
      /^(new chat|guest chat|chat|hello|hi|hey|greeting|new conversation)/i.test(currentTitle.trim());

    const validMessages = historyMessages.filter(m => m.role === MessageRole.USER || m.role === MessageRole.MODEL);
    const messageCount = validMessages.length;

    // Only call the AI title endpoint once per session (after first reply) unless user explicitly refreshes
    if (!force && titledSessionsRef.current.has(sessionId) && !isGenericTitle) return;
    const shouldUpdate = force || (messageCount >= 2 && !titledSessionsRef.current.has(sessionId)) || isGenericTitle;

    if (!shouldUpdate) return;
    titledSessionsRef.current.add(sessionId);

    try {
      const generatedTitle = await geminiService.generateConversationalTitle(
        validMessages.map(m => ({
          role: m.role,
          content: m.content,
          imagePrompt: m.imagePrompt,
          generatedImage: m.generatedImage,
          generatedDocument: m.generatedDocument
        })),
        currentTitle
      );

      const userObj = firebaseUserRef.current;
      if (generatedTitle && generatedTitle !== currentTitle && generatedTitle !== 'New Chat' && generatedTitle !== 'Guest Chat') {
        setSessions(prev => {
          const updated = prev.map(s => s.id === sessionId ? { ...s, title: generatedTitle, updatedAt: Date.now() } : s);
          if (userObj) {
            saveCachedAuthSessions(userObj.uid, updated);
          } else {
            saveGuestData(updated, sessionMessagesMapRef.current, sessionId);
          }
          return updated;
        });

        if (userObj) {
          if (BBOX_FEATURE_FLAGS.NON_BLOCKING_FIRESTORE) {
            updateDoc(doc(db, 'users', userObj.uid, getChatCollection(mode), sessionId), { 
              title: generatedTitle,
              updatedAt: Date.now() 
            }).catch(err => console.warn("Firestore title auto-update warning (background):", err));
          } else {
            await updateDoc(doc(db, 'users', userObj.uid, getChatCollection(mode), sessionId), { 
              title: generatedTitle,
              updatedAt: Date.now() 
            });
          }
        }
      }
    } catch (err) {
      console.warn("Auto-update session title warning:", err);
    }
  }, []);

  const handleRegenerateTitle = useCallback(async (sessionId: string) => {
    const sessionMsgs = sessionMessagesMapRef.current[sessionId] || (sessionId === activeSessionIdRef.current ? messagesRef.current : []);
    const targetSession = sessionsRef.current.find(s => s.id === sessionId);
    if (!targetSession) return;

    const userObj = firebaseUserRef.current;
    const activeMode = targetSession.skillMode || skillModeRef.current;
    let msgsToUse = sessionMsgs;
    if ((!msgsToUse || msgsToUse.length === 0) && userObj) {
      try {
        const col = getChatCollection(activeMode);
        const snap = await getDocs(query(collection(db, 'users', userObj.uid, col, sessionId, 'messages'), orderBy('timestamp', 'asc')));
        msgsToUse = snap.docs.map(d => d.data() as Message);
      } catch (err) {
        console.warn("Could not load messages for title refresh:", err);
      }
    }

    if (msgsToUse && msgsToUse.length > 0) {
      await autoUpdateSessionTitle(sessionId, msgsToUse, activeMode, true);
    }
  }, [autoUpdateSessionTitle]);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const uploadedCodeFilesBatch: ProjectFile[] = [];

    for (let i = 0; i < files.length; i++) {
        const f = files[i], id = `${Date.now()}-${i}`;
        const resolvedMime = inferMimeType(f);
        const ext = f.name.split('.').pop()?.toLowerCase() || '';
        const isImage = resolvedMime.startsWith('image/');
        const isVideo = resolvedMime.startsWith('video/');
        const isAudio = resolvedMime.startsWith('audio/');
        const isPdf = resolvedMime === 'application/pdf';
        
        let type: 'image' | 'video' | 'audio' | 'pdf' | 'text' = 'text';
        if (isImage) type = 'image';
        else if (isVideo) type = 'video';
        else if (isAudio) type = 'audio';
        else if (isPdf) type = 'pdf';

        const name = f.name || `attachment-${id}`;
        const previewUrl = isImage ? URL.createObjectURL(f) : '';
        setAttachments(prev => [...prev, { id, file: f, previewUrl, type, mimeType: resolvedMime, name }]);

        if (isImage || isVideo || isAudio || isPdf) {
            fileToGenerativePart(f).then(part => setAttachments(prev => prev.map(a => a.id === id ? { ...a, base64: part.inlineData.data } : a)));
        } else if (ext === 'zip') {
            try {
                const [extracted, zipFiles] = await Promise.all([
                    fileExtractorService.extractText(f),
                    fileExtractorService.extractZipProjectFiles(f)
                ]);
                const b64 = btoa(unescape(encodeURIComponent(extracted.text)));
                setAttachments(prev => prev.map(a => a.id === id ? {
                    ...a,
                    base64: b64,
                    rawText: extracted.text,
                    mimeType: 'text/plain',
                    name: extracted.name
                } : a));

                if (zipFiles.length > 0 && skillModeRef.current === SkillMode.CODING) {
                    const projectItems: ProjectFile[] = zipFiles.map(zf => ({
                        path: zf.path,
                        name: zf.name,
                        language: inferLanguageFromFilename(zf.name),
                        content: zf.content,
                        isUploaded: true
                    }));
                    uploadedCodeFilesBatch.push(...projectItems);
                }
            } catch (zipErr) {
                console.warn("ZIP inspection warning:", zipErr);
            }
        } else {
            fileExtractorService.extractText(f).then(extracted => {
                const b64 = btoa(unescape(encodeURIComponent(extracted.text)));
                setAttachments(prev => prev.map(a => a.id === id ? { 
                    ...a, 
                    base64: b64,
                    rawText: extracted.text,
                    mimeType: extracted.mimeType || 'text/plain',
                    name: extracted.name
                } : a));

                if (skillModeRef.current === SkillMode.CODING && isCodeFilename(extracted.name)) {
                    const newFile: ProjectFile = {
                        path: extracted.name,
                        name: extracted.name.split('/').pop() || extracted.name,
                        language: inferLanguageFromFilename(extracted.name),
                        content: extracted.text,
                        isUploaded: true
                    };
                    setActiveProjectFiles(prev => {
                        const filtered = prev.filter(pf => pf.path !== newFile.path);
                        return [...filtered, newFile];
                    });
                    setActiveCodeFilePath(newFile.path);
                    setActiveCodeSnippet(newFile.content);
                    setKeepCodeWorkspaceOpen(true);
                }
            }).catch(extErr => {
                console.warn("File extraction warning: ", extErr);
                fileToGenerativePart(f).then(part => setAttachments(prev => prev.map(a => a.id === id ? { ...a, base64: part.inlineData.data } : a)));
            });
        }
    }

    if (uploadedCodeFilesBatch.length > 0 && skillModeRef.current === SkillMode.CODING) {
        setActiveProjectFiles(uploadedCodeFilesBatch);
        const primary = pickPrimaryEntryFile(uploadedCodeFilesBatch);
        setActiveCodeFilePath(primary);
        const primaryObj = uploadedCodeFilesBatch.find(pf => pf.path === primary) || uploadedCodeFilesBatch[0];
        setActiveCodeSnippet(primaryObj.content);
        setKeepCodeWorkspaceOpen(true);
    }

    e.target.value = '';
  }, []);

  const formatChatErrorResponse = (e: any, isImgRequest: boolean = false): string => {
    const classification = quotaManager.classifyError(e);
    const quotaSubType = quotaManager.getQuotaSubType(e);
    const status = e?.status || e?.code || (e?.error && e.error.code);
    const errorCode = String(e?.errorCode || e?.code || '').toUpperCase();
    const retryAfter = Number(e?.retryAfterSeconds) || 0;
    const failedModel = e?.model || (isImgRequest ? 'gemini-3.1-flash-lite-image' : 'Gemini Free Tier');
    const rawMsg = String(e?.userMessage || e?.message || e || '');
    const sanitizedMsg = rawMsg.replace(/AIza[0-9A-Za-z-_]{35}/g, '[API_KEY_PROTECTED]');

    if (errorCode === 'FREE_ONLY_PAID_MODEL_BLOCKED' || errorCode === 'FREE_ONLY_VIDEO_UNAVAILABLE') {
      return `🛡️ **B BOX Engine — Blocked by Free-Only Policy**\n\n${sanitizedMsg || `Model \`${failedModel}\` requires a billed API tier and cannot execute in Free-Only mode.`}\n\n*   **What continues working**: Free-Tier Text Chat, Code Assistant, Creative Writing, Research, and uploaded image analysis.\n*   **Model Diagnostics**: Open **Settings → Studio Status** for verified model availability.`;
    }

    if (classification === ApiErrorClassification.QUOTA_EXHAUSTED) {
      if (isImgRequest || quotaSubType === 'zero_limit' || errorCode === 'QUOTA_ZERO_LIMIT') {
        return `⚠️ **B BOX Engine — ${isImgRequest ? 'Image Generation Unavailable on Free Tier' : 'Free Tier Quota Limit Reached'}**\n\n${isImgRequest ? `Image generation couldn't complete because Google's active Free-Tier API key allocates **\`limit: 0\`** quota for Gemini image models (\`${failedModel}\`).` : `Google's Gemini API reported **Free Tier quota \`limit: 0\`** for \`${failedModel}\`.`}\n\n*   **What continues working normally**: Text chat, Code Assistant, Creative Writing, Research, and uploaded image analysis.\n*   **Diagnostics**: Full per-model probe status is available in **Settings → Studio Status**.`;
      }
      if (quotaSubType === 'daily_rpd') {
        return `⚠️ **B BOX Engine — Daily Free Tier Quota Reached (RPD)**\n\nGoogle's Gemini API reported daily Free Tier quota exhaustion across the requested model and backup candidates.\n\n*   **Reset Window**: ${retryAfter > 0 ? `Approximately ${Math.ceil(retryAfter / 60)} minutes` : 'Resets at the next Google Free Tier daily window'}\n*   **Action**: Wait for the daily reset window or view cooldown details in **Settings → Studio Status**.`;
      }
      return `⚠️ **B BOX Engine — Temporary Free-Tier Rate Limit (${quotaSubType === 'tpm' ? 'TPM' : 'RPM'})**\n\nThe Gemini API free-tier request rate limit was temporarily reached.\n\n*   **Status**: 429 Too Many Requests\n*   **Action**: Please wait ${retryAfter > 0 ? `${retryAfter} seconds` : '20–60 seconds'} and click **Regenerate**.`;
    }

    if (classification === ApiErrorClassification.AUTH_FAILURE) {
      return `🔒 **B BOX Engine — Authentication Issue**\n\nThe Gemini API key could not be authenticated.\n\n*   **Status**: ${status || 401} Authentication Failure\n*   **Detail**: ${sanitizedMsg.slice(0, 160)}\n*   **Action**: Please verify that your Gemini API Key is active and has Gemini API access enabled.`;
    }

    if (classification === ApiErrorClassification.INVALID_REQUEST) {
      return `⚠️ **B BOX Engine — Invalid Request Configuration (400)**\n\nThe request payload or model parameter configuration was rejected by the upstream API.\n\n*   **Detail**: ${sanitizedMsg.slice(0, 180)}\n*   **Action**: Click **Regenerate** or adjust your prompt/attachment.`;
    }

    if (classification === ApiErrorClassification.TIMEOUT) {
      return `⏱️ **B BOX Engine — Request Timeout**\n\nThe AI endpoint did not complete within the allowed response window even after Free Tier fallback routing.\n\n*   **Cause**: Upstream stream or generation timed out (NOT a quota block).\n*   **Action**: Click **Regenerate** to retry.`;
    }

    if (classification === ApiErrorClassification.RESPONSE_PARSE_ERROR) {
      return `🧩 **B BOX Engine — Incomplete Stream or Parse Error**\n\nThe upstream response stream ended early or returned unreadable output.\n\n*   **Detail**: ${sanitizedMsg.slice(0, 160)}\n*   **Action**: Click **Regenerate** to re-run this prompt cleanly.`;
    }

    if (classification === ApiErrorClassification.MODEL_UNAVAILABLE) {
      return `⏳ **B BOX Engine — Temporary Upstream Service Unavailable (503)**\n\nGoogle's Gemini endpoint returned **503 SERVICE_UNAVAILABLE** across the primary model and Free Tier fallback models.\n\n*   **Action**: Wait a few seconds and click **Regenerate**. This is a temporary upstream demand spike, not a permanent quota block.`;
    }

    if (classification === ApiErrorClassification.NETWORK_FAILURE) {
      return `📡 **B BOX Engine — Network Connectivity Issue**\n\nUnable to reach the B-Box backend or Gemini API endpoint. Please verify your connection and click **Regenerate**.`;
    }

    return `⚠️ **B BOX Engine — Service Notice (${classification})**\n\nUnable to generate response: ${sanitizedMsg.slice(0, 180)}\n\n*Click **Regenerate** to retry your message.*`;
  };

  const getChatFallbackResponse = (userPrompt: string, mode: SkillMode, err?: any): string => {
    const lower = (userPrompt || '').toLowerCase();
    const isExplicitDebug = lower.includes('debug error') || lower.includes('stack trace');
    
    if (isExplicitDebug && err) {
      const sanitizedMsg = String(err?.message || err || '').replace(/AIza[0-9A-Za-z-_]{35}/g, '[API_KEY_PROTECTED]');
      return `⚠️ **B BOX Debug Trace**\n\n${sanitizedMsg}`;
    }

    const userName = formatGreeting(firebaseUser);
    return fallbackService.generateFallbackResponse({
      userInput: userPrompt,
      userName,
      skillMode: mode,
      isGuest: !firebaseUser
    });
  };

  const handleAcceptInteractive = useCallback(async (msgId: string) => {
    const targetMsg = messagesRef.current.find(m => m.id === msgId);
    if (!targetMsg) return;

    const topic = targetMsg.interactiveOpportunityTopic || targetMsg.content || 'Interactive Experience';
    const currentMode = skillModeRef.current;
    const currentSessId = activeSessionIdRef.current;
    const currentUser = firebaseUserRef.current;

    // Transition message state to 'generating'
    setMessages(prev => prev.map(m => m.id === msgId ? {
      ...m,
      interactiveUIState: 'generating' as const,
      isStreaming: false,
      isThinking: false
    } : m));

    try {
      const spec = await generateInteractiveSpec(topic, currentMode);
      setMessages(prev => {
        const updated: Message[] = prev.map(m => m.id === msgId ? {
          ...m,
          interactiveUIState: 'ready' as const,
          interactiveUI: spec,
          content: spec.summaryExplanation || ''
        } : m);

        if (currentSessId) {
          if (!currentUser) {
            setSessionMessagesMap(map => {
              const upMap: { [key: string]: Message[] } = { ...map, [currentSessId]: updated };
              saveGuestData(sessionsRef.current, upMap, currentSessId);
              return upMap;
            });
          } else {
            const aim = updated.find(m => m.id === msgId);
            if (aim) {
              setDoc(doc(db, 'users', currentUser.uid, getChatCollection(currentMode), currentSessId, 'messages', msgId), sanitizeForFirestore({ ...aim, sessionId: currentSessId, userId: currentUser.uid }))
                .catch(err => console.warn("Firestore interactive save warning:", err));
            }
          }
        }

        return updated;
      });
    } catch (err) {
      console.error("Error generating interactive spec:", err);
      setMessages(prev => prev.map(m => m.id === msgId ? {
        ...m,
        interactiveUIState: 'declined' as const,
        content: targetMsg.pendingNormalAnswer || targetMsg.content || "Here is the explanation for this topic."
      } : m));
    }
  }, []);

  const handleDeclineInteractive = useCallback((msgId: string) => {
    const currentMode = skillModeRef.current;
    const currentSessId = activeSessionIdRef.current;
    const currentUser = firebaseUserRef.current;

    setMessages(prev => {
      const updated: Message[] = prev.map(m => m.id === msgId ? {
        ...m,
        interactiveUIState: 'declined' as const,
        content: m.pendingNormalAnswer || m.content || "Here is the explanation for this topic."
      } : m);

      if (currentSessId) {
        if (!currentUser) {
          setSessionMessagesMap(map => {
            const upMap: { [key: string]: Message[] } = { ...map, [currentSessId]: updated };
            saveGuestData(sessionsRef.current, upMap, currentSessId);
            return upMap;
          });
        } else {
          const aim = updated.find(m => m.id === msgId);
          if (aim) {
            setDoc(doc(db, 'users', currentUser.uid, getChatCollection(currentMode), currentSessId, 'messages', msgId), sanitizeForFirestore({ ...aim, sessionId: currentSessId, userId: currentUser.uid }))
              .catch(err => console.warn("Firestore decline save warning:", err));
          }
        }
      }

      return updated;
    });
  }, []);

  const handleSendMessage = useCallback(async (customInput?: string, customAttachments?: Attachment[]) => {
    const input = customInput ?? inputValueRef.current, atts = customAttachments ?? attachmentsRef.current;
    if ((!input.trim() && atts.length === 0) || isGeneratingRef.current) return;

    const currentUser = firebaseUserRef.current;
    const prevSessionId = activeSessionIdRef.current;
    const prevMessages = messagesRef.current;

    const { cleanText } = extractPromptMetadata(input);
    const displayContent = cleanText || (atts.length > 0 ? 'Analyze attached file' : input);
    const hasImageAtts = atts.some(a => a.type === 'image');

    // Backup current input & attachments to restore in case of failure
    const backupInput = input;
    const backupAttachments = [...atts];

    let mode = skillModeRef.current; const lower = displayContent.toLowerCase();
    if (lower.includes('switch to coding assistant')) mode = SkillMode.CODING;
    else if (lower.includes('switch to creative writing')) mode = SkillMode.CREATIVE;
    else if (lower.includes('switch to research')) mode = SkillMode.RESEARCH;
    else if (lower.includes('switch to general assistant')) mode = SkillMode.GENERAL;
    setSkillMode(mode); if (mode === SkillMode.CODING) setCodingIntent(detectCodingIntent(displayContent));
    
    if (isListeningRef.current) toggleVoiceTyping(); 
    
    // Clear input & attachments immediately so user receives instant feedback and can't double-submit
    setInputValue(''); 
    setAttachments([]);
    
    try {
      let sid = prevSessionId;
      if (currentUser && !sid) {
          sid = `sess-${crypto.randomUUID()}`;
      } else if (!currentUser && !sid) {
          sid = `guest-sess-${crypto.randomUUID()}`;
      }

      // Create a local-only user message immediately to render in UI instantly
      const userMsg: Message = { 
        id: `u-${crypto.randomUUID()}`, 
        role: MessageRole.USER, 
        content: displayContent, 
        attachments: atts.map(a => ({ ...a, file: undefined })), 
        timestamp: Date.now(), 
        userId: currentUser ? currentUser.uid : 'guest' 
      };

      // Add user message to UI state immediately
      setMessages(prev => [...prev, userMsg]);
      setIsAtBottom(true);
      setIsGenerating(true);

      // Prepare local base64 attachments immediately (~15ms) and upload to Storage in background (non-blocking)
      let finalAttachments: Attachment[] = [];
      try {
        finalAttachments = await Promise.all(atts.map(async (a) => {
          let base64 = a.base64;
          if (!base64 && a.file) {
            try {
              const part = await fileToGenerativePart(a.file);
              base64 = part.inlineData.data;
            } catch (err) {
              console.warn("On-the-fly base64 conversion warning:", err);
            }
          }

          if (currentUser && a.file && sid) {
            const pathName = `users/${currentUser.uid}/chats/${sid}/attachments/${a.id}_${a.name}`;
            const storageRef = ref(storage, pathName);
            const fileToUpload = a.file;
            (async () => {
              try {
                await uploadBytesResumable(storageRef, fileToUpload);
                const downloadUrl: string = await getDownloadURL(storageRef);
                setMessages(p => p.map(m => m.id === userMsg.id ? {
                  ...m,
                  attachments: (m.attachments || []).map(att => att.id === a.id ? { ...att, previewUrl: downloadUrl, storagePath: pathName } : att)
                } : m));
              } catch (err) {
                console.warn("Background attachment upload skipped:", err);
              }
            })();
          }

          return {
            id: a.id,
            type: a.type,
            mimeType: a.mimeType,
            name: a.name,
            previewUrl: a.previewUrl,
            base64: base64,
            rawText: a.rawText
          };
        }));
      } catch (attachErr) {
        console.warn("Asynchronous attachment processing warning, using local backup:", attachErr);
        finalAttachments = atts.map(a => ({ ...a, file: undefined }));
      }

      // Update the user message in the list with the final fully-prepared attachments
      setMessages(p => p.map(m => m.id === userMsg.id ? { ...m, attachments: finalAttachments } : m));

      const updatedUserMsg = { ...userMsg, attachments: finalAttachments };
      const apiUserMsg = { ...updatedUserMsg, content: input || displayContent };

      if (!currentUser) {
        const isImg = isImageRequest(input, hasImageAtts);
        const advType = detectAdvancedRequestType(input, hasImageAtts);
        const isBlocked = BBOX_FEATURE_FLAGS.ALLOW_GUEST_AI_CHAT 
          ? (BBOX_FEATURE_FLAGS.ALLOW_GUEST_IMAGE_GENERATION ? false : isImg)
          : (mode !== SkillMode.GENERAL || isImg || advType !== null);

        if (isBlocked) {
          const targetType = mode !== SkillMode.GENERAL ? (
            mode === SkillMode.CODING ? 'coding' : mode === SkillMode.CREATIVE ? 'creative' : 'research'
          ) : (isImg ? 'image' : advType || 'image');

          let lockContent = '';
          if (targetType === 'image') {
            lockContent = "Image generation is available after signing in.\n\nSign in to unlock image creation and additional B BOX AI features.";
          } else if (targetType === 'coding') {
            lockContent = "Sign in to unlock Code Assistant.";
          } else if (targetType === 'creative') {
            lockContent = "Sign in to unlock Creative Writing.";
          } else if (targetType === 'research') {
            lockContent = "Sign in to unlock Research & Analysis.";
          }

          const lockMsg: Message = {
            id: `lock-${crypto.randomUUID()}`,
            role: MessageRole.MODEL,
            content: lockContent,
            timestamp: Date.now(),
            isLocked: true,
            lockedType: targetType
          };

          setMessages(prev => {
            const filtered = prev.map(m => m.id === userMsg.id ? updatedUserMsg : m);
            const newMsgs = [...filtered, lockMsg];
            if (sid) {
              setSessionMessagesMap(map => ({ ...map, [sid!]: newMsgs }));
            }
            return newMsgs;
          });
          setIsAtBottom(true);
          setIsGenerating(false);
          return;
        }

        if (!prevSessionId) {
          const initialTitle = deriveLocalChatTitle(displayContent, isImg);
          const ns: ChatSession = { id: sid, title: initialTitle, updatedAt: Date.now(), preview: displayContent, userId: 'guest', skillMode: mode };
          setSessions(prev => {
            const updated = [ns, ...prev];
            saveGuestData(updated, sessionMessagesMapRef.current, sid);
            return updated;
          });
          setActiveSessionId(sid);
        } else {
          setSessions(p => {
            const updated = p.map(s => s.id === sid ? { ...s, updatedAt: Date.now(), preview: displayContent } : s);
            saveGuestData(updated, sessionMessagesMapRef.current, sid);
            return updated;
          });
        }

        const history = [...prevMessages, apiUserMsg]; 
        setIsAtBottom(true);
        
        const interactiveIntent = (mode === SkillMode.GENERAL || mode === SkillMode.RESEARCH)
          ? detectInteractiveIntent(displayContent, mode)
          : { intent: 'none' as const };

        if (interactiveIntent.intent === 'explicit') {
          const aiId = `ai-${crypto.randomUUID()}`;
          const initialAiMsg: Message = {
            id: aiId,
            role: MessageRole.MODEL,
            content: "",
            timestamp: Date.now(),
            isStreaming: false,
            isThinking: false,
            interactiveUIState: 'generating',
            interactiveOpportunityTopic: interactiveIntent.topic
          };
          setMessages(p => {
            const filtered = p.map(m => m.id === userMsg.id ? updatedUserMsg : m);
            return [...filtered, initialAiMsg];
          });

          try {
            const spec = await generateInteractiveSpec(displayContent, mode);
            setMessages(p => {
              const final: Message[] = p.map(m => m.id === aiId ? {
                ...m,
                interactiveUIState: 'ready' as const,
                interactiveUI: spec,
                content: ''
              } : m);
              setSessionMessagesMap(prev => {
                const updated = { ...prev, [sid!]: final };
                saveGuestData(sessionsRef.current, updated, sid);
                return updated;
              });
              autoUpdateSessionTitle(sid!, final, mode);
              return final;
            });
          } catch (err) {
            console.error("Guest mode interactive generation error:", err);
            const errMsg = formatChatErrorResponse(err, false);
            setMessages(p => {
              const final: Message[] = p.map(m => m.id === aiId ? {
                ...m,
                interactiveUIState: 'declined' as const,
                content: errMsg,
                isStreaming: false
              } : m);
              setSessionMessagesMap(prev => {
                const updated = { ...prev, [sid!]: final };
                saveGuestData(sessionsRef.current, updated, sid);
                return updated;
              });
              return final;
            });
          } finally {
            setIsGenerating(false);
          }
          return;
        }

        const isOpportunity = interactiveIntent.intent === 'opportunity';
        const detectedRatio = isImg ? detectAspectRatio(input).ratio : undefined;
        const aiId = `ai-${crypto.randomUUID()}`, initialAiMsg: Message = { 
          id: aiId, 
          role: MessageRole.MODEL, 
          content: "", 
          timestamp: Date.now(), 
          isStreaming: true, 
          isThinking: true,
          isGeneratingImage: isImg,
          imageAspectRatio: detectedRatio,
          imagePrompt: isImg ? input : undefined,
          interactiveUIState: isOpportunity ? 'suggestion' : undefined,
          interactiveOpportunityTopic: isOpportunity ? interactiveIntent.topic : undefined,
          pendingNormalAnswer: ""
        };
        setMessages(p => {
          const filtered = p.map(m => m.id === userMsg.id ? updatedUserMsg : m);
          return [...filtered, initialAiMsg];
        });

        try {
          let latestParsedFiles: ProjectFile[] = [];
          await geminiService.generateResponse(
            history, 
            (chunk) => {
              setMessages(p => p.map(m => m.id === aiId ? { 
                ...m, 
                content: chunk,
                pendingNormalAnswer: isOpportunity ? chunk : m.pendingNormalAnswer,
                isThinking: false 
              } : m));
              if (mode === SkillMode.CODING) {
                const parsed = parseCodeResponseToFiles(chunk);
                if (parsed.length > 0) {
                  latestParsedFiles = parsed;
                  setActiveProjectFiles(parsed);
                  const currentPath = activeCodeFilePathRef.current;
                  const chosenPath = (currentPath && parsed.some(f => f.path === currentPath))
                    ? currentPath
                    : pickPrimaryEntryFile(parsed);
                  if (chosenPath) {
                    setActiveCodeFilePath(chosenPath);
                    const chosen = parsed.find(f => f.path === chosenPath) || parsed[0];
                    setActiveCodeSnippet(chosen.content);
                  }
                }
              }
            }, 
            (img) => {
              void imagePrefetchService.prefetch(img, 'high');
              setMessages(p => p.map(m => m.id === aiId ? { ...m, generatedImage: img } : m));
            }, 
            (links) => {
              setMessages(p => p.map(m => m.id === aiId ? { ...m, groundingLinks: links } : m));
            }, 
            mode,
            (doc) => {
              setMessages(p => p.map(m => m.id === aiId ? { ...m, generatedDocument: doc } : m));
            },
            (meta) => {
              setMessages(p => p.map(m => m.id === aiId ? { ...m, servedModel: meta.servedModel, fallbackUsed: meta.fallbackUsed } : m));
            }
          );
          
          if (mode === SkillMode.CODING && latestParsedFiles.length > 0 && sid) {
            setSessionCodeFilesMap(prev => ({ ...prev, [sid!]: latestParsedFiles }));
          }

          setMessages(p => {
            const final = p.map(m => m.id === aiId ? { ...m, isStreaming: false } : m);
            setSessionMessagesMap(prev => {
              const updated = { ...prev, [sid!]: final };
              saveGuestData(sessionsRef.current, updated, sid);
              return updated;
            });
            if (!isImg) {
              autoUpdateSessionTitle(sid!, final, mode);
            }
            return final;
          });
        } catch (e: any) {
          if (e?.name === 'AbortError') return;
          const errClass = quotaManager.classifyError(e);
          if (errClass === ApiErrorClassification.QUOTA_EXHAUSTED || errClass === ApiErrorClassification.NETWORK_FAILURE || errClass === ApiErrorClassification.TIMEOUT) {
            console.warn("Guest mode generation notice:", e?.message || e);
          } else {
            console.error("Guest mode generation error:", e);
          }
          const errMsg = formatChatErrorResponse(e, isImg);
          setMessages(p => {
            const final = p.map(m => m.id === aiId ? { 
              ...m, 
              content: errMsg, 
              isStreaming: false, 
              isThinking: false,
              isGeneratingImage: false,
              isError: true,
              errorClassification: errClass
            } : m);
            if (sid) {
              setSessionMessagesMap(prev => {
                const updated = { ...prev, [sid!]: final };
                saveGuestData(sessionsRef.current, updated, sid);
                return updated;
              });
            }
            return final;
          });
        } finally {
          setIsGenerating(false);
        }
        return;
      }

      const isImg = isImageRequest(input, hasImageAtts);
      // If user is logged in, register session and message in Firestore
      if (!prevSessionId) {
          const initialTitle = deriveLocalChatTitle(displayContent, isImg);
          const ns: ChatSession = { id: sid, title: initialTitle, updatedAt: Date.now(), preview: displayContent, userId: currentUser.uid, skillMode: mode };
          setSessions(prev => {
            const updated = [ns, ...prev];
            saveCachedAuthSessions(currentUser.uid, updated);
            return updated;
          });
          setActiveSessionId(sid);
          localStorage.setItem(`bbox_active_session_id_${currentUser.uid}`, sid);
          if (BBOX_FEATURE_FLAGS.NON_BLOCKING_FIRESTORE) {
            setDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid), sanitizeForFirestore(ns))
              .catch(err => console.warn("Firestore session init warning (background):", err));
          } else {
            await setDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid), sanitizeForFirestore(ns));
          }
      } else {
          setSessions(p => {
            const updated = p.map(s => s.id === sid ? { ...s, updatedAt: Date.now(), preview: displayContent } : s);
            saveCachedAuthSessions(currentUser.uid, updated);
            return updated;
          });
          if (BBOX_FEATURE_FLAGS.NON_BLOCKING_FIRESTORE) {
            updateDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid), { updatedAt: Date.now(), preview: displayContent })
              .catch(err => console.warn("Firestore session update warning (background):", err));
          } else {
            await updateDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid), { updatedAt: Date.now(), preview: displayContent });
          }
      }

      if (BBOX_FEATURE_FLAGS.NON_BLOCKING_FIRESTORE) {
        setDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid, 'messages', userMsg.id), sanitizeForFirestore({ ...updatedUserMsg, sessionId: sid, userId: currentUser.uid }))
          .catch(err => console.warn("Firestore message save warning (background):", err));
      } else {
        await setDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid, 'messages', userMsg.id), sanitizeForFirestore({ ...updatedUserMsg, sessionId: sid, userId: currentUser.uid }));
      }
      
      const history = [...prevMessages, apiUserMsg]; 
      setIsAtBottom(true);
      
      const interactiveIntent = (mode === SkillMode.GENERAL || mode === SkillMode.RESEARCH)
        ? detectInteractiveIntent(displayContent, mode)
        : { intent: 'none' as const };

      if (interactiveIntent.intent === 'explicit') {
        const aiId = `ai-${crypto.randomUUID()}`;
        const initialAiMsg: Message = {
          id: aiId,
          role: MessageRole.MODEL,
          content: "",
          timestamp: Date.now(),
          isStreaming: false,
          isThinking: false,
          interactiveUIState: 'generating',
          interactiveOpportunityTopic: interactiveIntent.topic
        };
        setMessages(p => {
          const filtered = p.map(m => m.id === userMsg.id ? updatedUserMsg : m);
          return [...filtered, initialAiMsg];
        });

          try {
            const spec = await generateInteractiveSpec(displayContent, mode);
            setMessages(p => {
              const final: Message[] = p.map(m => m.id === aiId ? {
                ...m,
                interactiveUIState: 'ready' as const,
                interactiveUI: spec,
                content: ''
              } : m);
              if (sid) {
                setSessionMessagesMap(prev => ({ ...prev, [sid!]: final }));
              }
              const aim = final.find(m => m.id === aiId);
              if (aim && currentUser) {
                setDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid!, 'messages', aiId), sanitizeForFirestore({ ...aim, sessionId: sid, userId: currentUser.uid }))
                  .catch(err => console.warn("Firestore interactive save warning (background):", err));
              }
              autoUpdateSessionTitle(sid!, final, mode);
              return final;
            });
          } catch (err) {
            console.error("Auth mode interactive generation error:", err);
            const errMsg = formatChatErrorResponse(err, false);
            setMessages(p => {
              const final: Message[] = p.map(m => m.id === aiId ? {
                ...m,
                interactiveUIState: 'declined' as const,
                content: errMsg,
                isStreaming: false
              } : m);
              if (sid) {
                setSessionMessagesMap(prev => ({ ...prev, [sid!]: final }));
              }
              return final;
            });
          } finally {
            setIsGenerating(false);
          }
          return;
        }

      const isOpportunity = interactiveIntent.intent === 'opportunity';
      const detectedRatio = isImg ? detectAspectRatio(input).ratio : undefined;
      const aiId = `ai-${crypto.randomUUID()}`, initialAiMsg: Message = { 
        id: aiId, 
        role: MessageRole.MODEL, 
        content: "", 
        timestamp: Date.now(), 
        isStreaming: true, 
        isThinking: true,
        isGeneratingImage: isImg,
        imageAspectRatio: detectedRatio,
        imagePrompt: isImg ? input : undefined,
        interactiveUIState: isOpportunity ? 'suggestion' : undefined,
        interactiveOpportunityTopic: isOpportunity ? interactiveIntent.topic : undefined,
        pendingNormalAnswer: ""
      };
      setMessages(p => {
        const filtered = p.map(m => m.id === userMsg.id ? updatedUserMsg : m);
        return [...filtered, initialAiMsg];
      });
      
      const executeGeneration = async () => {
        try {
            let latestParsedFiles: ProjectFile[] = [];
            await geminiService.generateResponse(history, (chunk) => {
              setMessages(p => p.map(m => m.id === aiId ? { 
                ...m, 
                content: chunk,
                pendingNormalAnswer: isOpportunity ? chunk : m.pendingNormalAnswer,
                isThinking: false 
              } : m));
              if (mode === SkillMode.CODING) {
                const parsed = parseCodeResponseToFiles(chunk);
                if (parsed.length > 0) {
                  latestParsedFiles = parsed;
                  setActiveProjectFiles(parsed);
                  const currentPath = activeCodeFilePathRef.current;
                  const chosenPath = (currentPath && parsed.some(f => f.path === currentPath))
                    ? currentPath
                    : pickPrimaryEntryFile(parsed);
                  if (chosenPath) {
                    setActiveCodeFilePath(chosenPath);
                    const chosen = parsed.find(f => f.path === chosenPath) || parsed[0];
                    setActiveCodeSnippet(chosen.content);
                  }
                }
              }
            }, async (img) => {
              void imagePrefetchService.prefetch(img, 'high');
              setMessages(p => p.map(m => m.id === aiId ? { ...m, generatedImage: img } : m));
              if (currentUser) {
                try {
                  const lastUserMsg = history[history.length - 1];
                  const promptText = lastUserMsg ? lastUserMsg.content : "AI Generated Image";
                  const meta = await imagePersistenceService.uploadAndRegisterImage(
                    currentUser.uid,
                    sid!,
                    aiId,
                    img,
                    promptText,
                    mode
                  );
                  if (meta.storageUrl) void imagePrefetchService.prefetch(meta.storageUrl, 'high');
                  setMessages(p => {
                    const updated = p.map(m => m.id === aiId ? { ...m, generatedImage: meta.storageUrl } : m);
                    const aim = updated.find(m => m.id === aiId);
                    if (aim) {
                      setDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid!, 'messages', aiId), sanitizeForFirestore({ ...aim, sessionId: sid, userId: currentUser.uid }))
                        .catch(err => console.warn("Firestore image message save warning (background):", err));
                    }
                    return updated;
                  });
                } catch (err) {
                  console.error("Delayed image upload error inside execute:", err);
                }
              }
            }, 
            (links) => setMessages(p => p.map(m => m.id === aiId ? { ...m, groundingLinks: links } : m)), 
            mode,
            (docData) => {
              setMessages(p => {
                const updated = p.map(m => m.id === aiId ? { ...m, generatedDocument: docData } : m);
                const aim = updated.find(m => m.id === aiId);
                if (aim && currentUser) {
                  setDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid!, 'messages', aiId), sanitizeForFirestore({ ...aim, sessionId: sid, userId: currentUser.uid }))
                    .catch(err => console.warn("Firestore doc save warning (background):", err));
                }
                return updated;
              });
            },
            (meta) => {
              setMessages(p => p.map(m => m.id === aiId ? { ...m, servedModel: meta.servedModel, fallbackUsed: meta.fallbackUsed } : m));
            }
          );
            
            if (mode === SkillMode.CODING && latestParsedFiles.length > 0 && sid) {
              setSessionCodeFilesMap(prev => ({ ...prev, [sid!]: latestParsedFiles }));
            }

            setMessages(p => {
              const final = p.map(m => m.id === aiId ? { ...m, isStreaming: false } : m);
              if (sid) {
                setSessionMessagesMap(prev => ({ ...prev, [sid!]: final }));
              }
              const aim = final.find(m => m.id === aiId);
              if (aim && currentUser) {
                setDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid!, 'messages', aiId), sanitizeForFirestore({ ...aim, sessionId: sid, userId: currentUser.uid }))
                  .catch(err => console.warn("Firestore response save warning (background):", err));
              }
              if (!isImg) {
                autoUpdateSessionTitle(sid!, final, mode);
              }
              return final;
            });
        } catch (e: any) {
            if (e?.name === 'AbortError') return;
            const errClass = quotaManager.classifyError(e);
            if (errClass === ApiErrorClassification.QUOTA_EXHAUSTED || errClass === ApiErrorClassification.NETWORK_FAILURE || errClass === ApiErrorClassification.TIMEOUT) {
              console.warn("Auth mode generation notice:", e?.message || e);
            } else {
              console.error("Auth mode generation error:", e);
            }
            const errMsg = formatChatErrorResponse(e, isImg);
            setMessages(p => {
              const final = p.map(m => m.id === aiId ? { 
                ...m, 
                content: errMsg, 
                isStreaming: false, 
                isThinking: false,
                isGeneratingImage: false,
                isError: true,
                errorClassification: errClass
              } : m);
              if (sid) {
                setSessionMessagesMap(prev => ({ ...prev, [sid!]: final }));
              }
              const aim = final.find(m => m.id === aiId);
              if (aim && currentUser && sid) {
                setDoc(doc(db, 'users', currentUser.uid, getChatCollection(mode), sid, 'messages', aiId), sanitizeForFirestore({ ...aim, sessionId: sid, userId: currentUser.uid }))
                  .catch(err => console.warn("Firestore fallback save warning (background):", err));
              }
              return final;
            });
        }
      };

      await executeGeneration();
    } catch (err: any) {
      console.error("Critical error in handleSendMessage:", err);
      setInputValue(backupInput);
      setAttachments(backupAttachments);
      
      setClipboardNotification({
        id: Math.random().toString(),
        message: `❌ Failed to submit prompt: ${err.message || err || 'Unknown Error'}. Please try again.`,
        type: 'error'
      });
    } finally {
      setIsGenerating(false);
    }
  }, [toggleVoiceTyping, autoUpdateSessionTitle]);

  const handleSelectSuggestion = useCallback((s: Suggestion) => {
    try {
      const clicks = JSON.parse(localStorage.getItem('bbox_suggestion_clicks') || '{}');
      clicks[s.mode] = (clicks[s.mode] || 0) + 1;
      localStorage.setItem('bbox_suggestion_clicks', JSON.stringify(clicks));
    } catch (e) {}

    if (s.isVideo) {
      setPendingVideoSeed({ prompt: s.prompt, seedKey: Date.now() });
      setCurrentPage('video');
      return;
    }

    setSkillMode(s.mode);
    handleSendMessage(s.prompt);
  }, [handleSendMessage]);

  const handleAcceptInteractiveSuggestion = useCallback(async (topic?: string, userPrompt?: string, messageId?: string) => {
    const targetMsg =
      (messageId ? messagesRef.current.find(m => m.id === messageId) : undefined) ||
      messagesRef.current.find(m => m.interactiveUIState === 'suggestion');
    if (!targetMsg) return;

    const promptToUse = userPrompt || topic || targetMsg.interactiveOpportunityTopic || 'interactive visual simulation';
    const preservedExplanation = targetMsg.pendingNormalAnswer || targetMsg.content || '';
    const currentMode = skillModeRef.current;
    const currentSessId = activeSessionIdRef.current;
    const currentUser = firebaseUserRef.current;

    setMessages(prev => prev.map(m => m.id === targetMsg.id ? {
      ...m,
      interactiveUIState: 'generating' as const,
      isStreaming: false,
      isThinking: false
    } : m));

    try {
      const spec = await generateInteractiveSpec(promptToUse, currentMode);
      const specForRender = preservedExplanation && spec.summaryExplanation
        ? { ...spec, summaryExplanation: '' }
        : spec;
      setMessages(prev => {
        const final: Message[] = prev.map(m => m.id === targetMsg.id ? {
          ...m,
          interactiveUIState: 'ready' as const,
          interactiveUI: specForRender,
          content: preservedExplanation || spec.summaryExplanation || '',
          isStreaming: false,
          isThinking: false
        } : m);
        if (currentSessId) {
          setSessionMessagesMap(map => {
            const updated: { [key: string]: Message[] } = { ...map, [currentSessId]: final };
            if (!currentUser) saveGuestData(sessionsRef.current, updated, currentSessId);
            return updated;
          });
          const aim = final.find(m => m.id === targetMsg.id);
          if (aim && currentUser) {
            setDoc(doc(db, 'users', currentUser.uid, getChatCollection(currentMode), currentSessId, 'messages', targetMsg.id), sanitizeForFirestore({ ...aim, sessionId: currentSessId, userId: currentUser.uid }))
              .catch(err => console.warn("Firestore interactive update warning:", err));
          }
          autoUpdateSessionTitle(currentSessId, final, currentMode);
        }
        return final;
      });
    } catch (err) {
      console.error("Interactive generation error on accept:", err);
      setMessages(prev => prev.map(m => m.id === targetMsg.id ? {
        ...m,
        interactiveUIState: 'declined' as const,
        content: preservedExplanation || "Here is the explanation for this topic."
      } : m));
    }
  }, [autoUpdateSessionTitle]);

  const handleDeclineInteractiveSuggestion = useCallback((messageId: string) => {
    const currentMode = skillModeRef.current;
    const currentSessId = activeSessionIdRef.current;
    const currentUser = firebaseUserRef.current;

    setMessages(prev => {
      const final: Message[] = prev.map(m => m.id === messageId ? {
        ...m,
        interactiveUIState: 'declined' as const,
        content: m.pendingNormalAnswer || m.content || "Here is the response to your question.",
        isStreaming: false,
        isThinking: false
      } : m);
      if (currentSessId) {
        setSessionMessagesMap(map => {
          const updated: { [key: string]: Message[] } = { ...map, [currentSessId]: final };
          if (!currentUser) saveGuestData(sessionsRef.current, updated, currentSessId);
          return updated;
        });
        const aim = final.find(m => m.id === messageId);
        if (aim && currentUser) {
          setDoc(doc(db, 'users', currentUser.uid, getChatCollection(currentMode), currentSessId, 'messages', messageId), sanitizeForFirestore({ ...aim, sessionId: currentSessId, userId: currentUser.uid }))
            .catch(err => console.warn("Firestore interactive decline warning:", err));
        }
      }
      return final;
    });
  }, []);

  const handleClearAll = useCallback(async () => {
    const currentUser = firebaseUserRef.current;
    setSessions([]);
    setMessages([]);
    setActiveSessionId(null);
    setSessionMessagesMap({});

    if (!currentUser) {
      localStorage.removeItem('bbox_guest_sessions');
      localStorage.removeItem('bbox_guest_messages_map');
      localStorage.removeItem('bbox_guest_active_session_id');
      return;
    }

    localStorage.removeItem(`bbox_cached_sessions_${currentUser.uid}`);
    localStorage.removeItem(`bbox_active_session_id_${currentUser.uid}`);

    try {
      const collections = [
        'general_assistant_chats', 
        'code_assistant_chats', 
        'research_assistant_chats', 
        'creative_writer_chats'
      ];
      for (const c of collections) {
        const snap = await getDocs(collection(db, 'users', currentUser.uid, c));
        for (const s of snap.docs) {
          const mSnap = await getDocs(collection(db, 'users', currentUser.uid, c, s.id, 'messages'));
          for (const m of mSnap.docs) {
            await deleteDoc(doc(db, 'users', currentUser.uid, c, s.id, 'messages', m.id));
          }
          await deleteDoc(doc(db, 'users', currentUser.uid, c, s.id));
        }
      }
    } catch (err) {
      console.warn("Firestore clear all warning:", err);
    }
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); }
  }, [handleSendMessage]);

  const stopAudio = useCallback(() => {
    if (currentAudioSourceRef.current) {
      try {
        currentAudioSourceRef.current.stop();
      } catch (e) {
        // Safely ignore if already stopped
      }
      currentAudioSourceRef.current = null;
    }
    activeSpeechIdRef.current = null;
    setActiveSpeechId(null);
  }, []);

  const readAloud = useCallback(async (message: Message) => {
    if (activeSpeechIdRef.current === message.id) {
      stopAudio();
      return;
    }
    
    stopAudio();
    activeSpeechIdRef.current = message.id;
    setActiveSpeechId(message.id);
    
    try {
      const b64 = await geminiService.textToSpeech(message.content);
      
      if (activeSpeechIdRef.current !== message.id) {
        console.log("TTS stream cancelled during network request.");
        return;
      }
      
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext({ sampleRate: 24000 });
      }
      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      
      const i16 = new Int16Array(bytes.buffer);
      const buffer = ctx.createBuffer(1, i16.length, 24000);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < i16.length; i++) {
        channel[i] = i16[i] / 32768.0;
      }
      
      if (activeSpeechIdRef.current !== message.id) {
        return;
      }
      
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.connect(ctx.destination);
      s.onended = () => {
        if (activeSpeechIdRef.current === message.id) {
          activeSpeechIdRef.current = null;
          setActiveSpeechId(null);
        }
      };
      s.start();
      currentAudioSourceRef.current = s;
    } catch (err) {
      console.error("TTS playback error:", err);
      if (activeSpeechIdRef.current === message.id) {
        activeSpeechIdRef.current = null;
        setActiveSpeechId(null);
      }
    }
  }, [stopAudio]);

  const regenerateResponse = useCallback(async (index: number) => {
    if (isGeneratingRef.current) return; 
    const currentMsgs = messagesRef.current;
    const history = currentMsgs.slice(0, index); 
    if (history.length === 0) return; 
    const currentUser = firebaseUserRef.current;
    const currentSessId = activeSessionIdRef.current;
    const currentMode = skillModeRef.current;
    setIsGenerating(true);
    const lastUserMsg = history[history.length - 1];
    const hasImgAtts = Boolean(lastUserMsg?.attachments?.some(a => a.type === 'image'));
    const isImg = lastUserMsg ? isImageRequest(lastUserMsg.content, hasImgAtts) : false;
    const detectedRatio = isImg && lastUserMsg ? detectAspectRatio(lastUserMsg.content).ratio : undefined;
    const aiId = currentMsgs[index].id; 
    setMessages(p => p.map((m, i) => i === index ? { 
      ...m, 
      content: "", 
      isStreaming: true, 
      isThinking: true, 
      isGeneratingImage: isImg,
      isError: false,
      errorClassification: undefined,
      imageAspectRatio: detectedRatio,
      imagePrompt: isImg ? lastUserMsg?.content : undefined,
      groundingLinks: [], 
      generatedImage: undefined 
    } : m));
    try {
      let latestParsedFiles: ProjectFile[] = [];
      await geminiService.generateResponse(
        history,
        (t) => {
          setMessages(p => p.map(m => m.id === aiId ? { ...m, content: t, isThinking: false } : m));
          if (currentMode === SkillMode.CODING) {
            const parsed = parseCodeResponseToFiles(t);
            if (parsed.length > 0) {
              latestParsedFiles = parsed;
              setActiveProjectFiles(parsed);
              const currentPath = activeCodeFilePathRef.current;
              const chosenPath = (currentPath && parsed.some(f => f.path === currentPath))
                ? currentPath
                : pickPrimaryEntryFile(parsed);
              if (chosenPath) {
                setActiveCodeFilePath(chosenPath);
                const chosen = parsed.find(f => f.path === chosenPath) || parsed[0];
                setActiveCodeSnippet(chosen.content);
              }
            }
          }
        },
        async (img) => {
          void imagePrefetchService.prefetch(img, 'high');
          setMessages(p => p.map(m => m.id === aiId ? { ...m, generatedImage: img } : m));
          if (currentUser && currentSessId) {
            try {
              const lastMsg = history[history.length - 1];
              const promptText = lastMsg ? lastMsg.content : "AI Generated Image";
              const meta = await imagePersistenceService.uploadAndRegisterImage(
                currentUser.uid,
                currentSessId,
                aiId,
                img,
                promptText,
                currentMode
              );
              if (meta.storageUrl) void imagePrefetchService.prefetch(meta.storageUrl, 'high');
              setMessages(p => {
                const updated = p.map(m => m.id === aiId ? { ...m, generatedImage: meta.storageUrl } : m);
                const aim = updated.find(m => m.id === aiId);
                if (aim) {
                  setDoc(doc(db, 'users', currentUser.uid, getChatCollection(currentMode), currentSessId, 'messages', aiId), sanitizeForFirestore({ ...aim, sessionId: currentSessId, userId: currentUser.uid }));
                }
                return updated;
              });
            } catch (err) {
              console.error("Delayed image upload in regenerate error:", err);
            }
          }
        },
        (l) => setMessages(p => p.map(m => m.id === aiId ? { ...m, groundingLinks: l } : m)),
        currentMode,
        (docData) => {
          setMessages(p => {
            const updated = p.map(m => m.id === aiId ? { ...m, generatedDocument: docData } : m);
            const aim = updated.find(m => m.id === aiId);
            if (aim && currentUser && currentSessId) {
              setDoc(doc(db, 'users', currentUser.uid, getChatCollection(currentMode), currentSessId, 'messages', aiId), sanitizeForFirestore({ ...aim, sessionId: currentSessId, userId: currentUser.uid }))
                .catch(err => console.warn("Firestore regenerate doc save warning (background):", err));
            }
            return updated;
          });
        },
        (meta) => {
          setMessages(p => p.map(m => m.id === aiId ? { ...m, servedModel: meta.servedModel, fallbackUsed: meta.fallbackUsed } : m));
        }
      );

      if (currentMode === SkillMode.CODING && latestParsedFiles.length > 0 && currentSessId) {
        setSessionCodeFilesMap(prev => ({ ...prev, [currentSessId]: latestParsedFiles }));
      }

      setMessages(p => {
        const final = p.map(m => m.id === aiId ? { ...m, isStreaming: false } : m);
        const aim = final.find(m => m.id === aiId);
        if (aim && currentUser && currentSessId) {
          setDoc(doc(db, 'users', currentUser.uid, getChatCollection(currentMode), currentSessId, 'messages', aiId), sanitizeForFirestore({ ...aim, sessionId: currentSessId, userId: currentUser.uid }))
            .catch(err => console.warn("Firestore regenerate save warning (background):", err));
        } else if (!currentUser && currentSessId) {
          setSessionMessagesMap(prev => {
            const updated = { ...prev, [currentSessId]: final };
            saveGuestData(sessionsRef.current, updated, currentSessId);
            return updated;
          });
        }
        if (currentSessId && !isImg) {
          autoUpdateSessionTitle(currentSessId, final, currentMode);
        }
        return final;
      });
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      const errClass = quotaManager.classifyError(e);
      if (errClass === ApiErrorClassification.QUOTA_EXHAUSTED || errClass === ApiErrorClassification.NETWORK_FAILURE || errClass === ApiErrorClassification.TIMEOUT) {
        console.warn("Regenerate response notice:", e?.message || e);
      } else {
        console.error("Regenerate response error:", e);
      }
      const errMsg = formatChatErrorResponse(e, isImg);
      setMessages(p => {
        const final = p.map(m => m.id === aiId ? { 
          ...m, 
          content: errMsg, 
          isStreaming: false, 
          isThinking: false,
          isGeneratingImage: false,
          isError: true,
          errorClassification: errClass
        } : m);
        const aim = final.find(m => m.id === aiId);
        if (aim && currentUser && currentSessId) {
          setDoc(doc(db, 'users', currentUser.uid, getChatCollection(currentMode), currentSessId, 'messages', aiId), sanitizeForFirestore({ ...aim, sessionId: currentSessId, userId: currentUser.uid }))
            .catch(err => console.warn("Firestore regenerate fallback save warning (background):", err));
        } else if (!currentUser && currentSessId) {
          setSessionMessagesMap(prev => {
            const updated = { ...prev, [currentSessId]: final };
            saveGuestData(sessionsRef.current, updated, currentSessId);
            return updated;
          });
        }
        return final;
      });
    } finally {
      setIsGenerating(false);
    }
  }, [autoUpdateSessionTitle]);

  // Stable UI callbacks and derived memos so memoized children never churn during typing or high-frequency updates
  const activeSessionTitle = useMemo(() => {
    return sessions.find(s => s.id === activeSessionId)?.title;
  }, [sessions, activeSessionId]);

  const fullScreenConversationImages = useMemo(() => {
    return messages.flatMap(m => {
      const items: { url: string; prompt?: string; id?: string }[] = [];
      if (m.generatedImage) {
        const url = m.generatedImage.startsWith('http') || m.generatedImage.startsWith('data:')
          ? m.generatedImage
          : `data:image/png;base64,${m.generatedImage}`;
        items.push({ url, prompt: m.imagePrompt || m.content, id: m.id });
      }
      if (m.attachments) {
        m.attachments.filter(a => a.mimeType?.startsWith('image/')).forEach(a => {
          const url = a.previewUrl || (a.base64 ? `data:${a.mimeType};base64,${a.base64}` : '');
          if (url) items.push({ url, prompt: a.name || 'Attached Image', id: a.id });
        });
      }
      return items;
    });
  }, [messages]);

  const handleOpenMenu = useCallback(() => setSidebarOpen(true), []);
  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const handleOpenSettings = useCallback(() => setShowSettings(true), []);
  const handleCloseSettings = useCallback(() => setShowSettings(false), []);
  const handleOpenGallery = useCallback(() => { setCurrentPage('gallery'); setSidebarOpen(false); }, []);
  const handleOpenVideo = useCallback(() => { setCurrentPage('video'); setSidebarOpen(false); }, []);
  const handleBackToHome = useCallback(() => setCurrentPage('home'), []);
  const handleUseImageAsVideoReference = useCallback((imageUrl: string, prompt?: string) => {
    setFullScreenImage(null);
    setPendingVideoSeed({
      prompt: prompt || 'Animate this reference frame with subtle atmospheric motion',
      referenceImageUrl: imageUrl,
      seedKey: Date.now()
    });
    setCurrentPage('video');
  }, []);
  const handleConsumeVideoSeed = useCallback(() => setPendingVideoSeed(null), []);
  const handleOpenLogin = useCallback(() => setCurrentPage('login'), []);
  const handleOpenUpload = useCallback(() => setIsUploadScreenOpen(true), []);
  const handleCloseUpload = useCallback(() => setIsUploadScreenOpen(false), []);
  const handleOpenLiveMode = useCallback(() => setLiveMode(true), []);
  const handleCloseLiveMode = useCallback(() => setLiveMode(false), []);
  const handleClosePlansPage = useCallback(() => setShowPlansPage(false), []);
  const handleLogout = useCallback(() => auth.signOut(), []);
  const handleSkillModeChange = useCallback((m: SkillMode) => { setSkillMode(m); handleNewChat(); }, [handleNewChat]);
  const handleRemoveAttachment = useCallback((id: string) => setAttachments(prev => prev.filter(x => x.id !== id)), []);
  const handlePreviewImage = useCallback((url: string) => setFullScreenImage(url), []);
  const handleCloseFullScreenImage = useCallback(() => setFullScreenImage(null), []);
  const handlePreviewDocument = useCallback((docData: GeneratedDocumentData) => setPreviewDocument(docData), []);
  const handleClosePreviewDocument = useCallback(() => setPreviewDocument(null), []);
  const handleCloseSourcesPopup = useCallback(() => setSourcesPopupMessage(null), []);
  const handleCloseGuestPopup = useCallback(() => setGuestPopup(null), []);
  const handleSignInFromPopup = useCallback(() => { setCurrentPage('login'); setGuestPopup(null); }, []);
  const handleGuestRestriction = useCallback((t: 'chat' | 'upload' | 'memory' | 'personalization') => setGuestPopup(t), []);
  const handleGuestUploadRequired = useCallback(() => setGuestPopup('upload'), []);
  const handleSelectGalleryTemplate = useCallback((tmpl: any) => {
    setCurrentPage('home');
    setSkillMode(SkillMode.GENERAL);
    setInputValue(tmpl.prompt);
  }, []);
  const handleGenerateImageFromGallery = useCallback((promptText: string, attachedImages?: Attachment[]) => {
    setCurrentPage('home');
    setSkillMode(SkillMode.GENERAL);
    if (attachedImages && attachedImages.length > 0) {
      setAttachments(attachedImages);
    }
    handleSendMessage(promptText, attachedImages);
  }, [handleSendMessage]);
  const handleImageTransitionComplete = useCallback((msgId: string) => {
    setMessages(p => p.map(msg => msg.id === msgId ? { ...msg, isGeneratingImage: false, isThinking: false } : msg));
  }, []);
  const handleImageTimeout = useCallback((msgId: string) => {
    setMessages(p => p.map(msg => msg.id === msgId ? {
      ...msg,
      content: msg.content || "⏳ **Generation Notice**: This visual concept is taking longer than expected. You can retry with a more detailed description or request a different design.",
      isStreaming: false,
      isThinking: false
    } : msg));
  }, []);
  const handleComposerChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value);
    composerGlow.triggerTypingGlow(e.currentTarget, e.target.value.length);
  }, [composerGlow]);
  const handleSendButtonClick = useCallback(() => { handleSendMessage(); }, [handleSendMessage]);
  const handleOpenPoliciesFromModal = useCallback((sec?: string) => handleOpenPolicies((sec as PolicySectionId) || 'terms'), [handleOpenPolicies]);
  const handleClosePolicies = useCallback(() => setShowPolicies(false), []);
  const handleUploadCamera = useCallback(() => { cameraInputRef.current?.click(); setIsUploadScreenOpen(false); }, []);
  const handleUploadGallery = useCallback(() => { galleryInputRef.current?.click(); setIsUploadScreenOpen(false); }, []);
  const handleUploadFiles = useCallback(() => { filesInputRef.current?.click(); setIsUploadScreenOpen(false); }, []);

  return (
    <>
      <AnimatePresence mode="wait">
      {isInitializing && (
        <motion.div key="init-screen" initial={{ opacity: 1 }} exit={{ opacity: 0 }} className={`fixed inset-0 z-[100] flex items-center justify-center ${theme === 'dark' ? 'bg-black' : 'bg-white'}`}>
          <div className="flex flex-col items-center gap-8">
            <Logo className="text-4xl md:text-5xl" />
            <div className="w-48 h-1 bg-blue-500/10 rounded-full overflow-hidden relative"><motion.div initial={{ left: "-100%" }} animate={{ left: "100%" }} transition={{ repeat: Infinity, duration: 1.5 }} className="absolute inset-y-0 w-1/2 bg-blue-600" /></div>
          </div>
        </motion.div>
      )}
      {showPlansPage && (
        <motion.div
          key="plans-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={`fixed inset-0 z-[120] flex flex-col items-center justify-center relative overflow-hidden ${
            theme === 'dark' ? 'bg-black text-white' : 'bg-slate-50 text-slate-900'
          }`}
        >
          <NavigationButton
            onClick={handleClosePlansPage}
            className={`absolute top-8 left-8 z-10 px-4 py-2.5 rounded-2xl text-sm font-semibold cursor-pointer transition-all ${
              uiStyle === 'glass'
                ? 'glass-btn-grey'
                : (theme === 'dark' ? 'bg-[#0c0e14] border border-slate-800 text-slate-200 hover:bg-slate-900' : 'bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200')
            }`}
          >
            Back
          </NavigationButton>
          <div className={`relative z-10 px-10 py-8 rounded-[32px] text-center glass-enter-smooth ${
            uiStyle === 'glass' ? 'glass-panel-elevated' : ''
          }`}>
            <h1 className={`text-4xl sm:text-5xl font-semibold tracking-tight ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>Coming soon</h1>
          </div>
        </motion.div>
      )}
      {!isInitializing && !showPlansPage && (
        <motion.div key="main-app" className={`flex h-screen ${
          uiStyle === 'glass'
            ? (theme === 'dark' ? 'bg-transparent text-slate-100' : 'bg-transparent text-slate-900')
            : (theme === 'dark' ? 'bg-black text-white' : 'bg-white text-slate-900')
        } overflow-hidden font-sans relative`}>
          <FluidBackground
            theme={theme}
            isGlassStyle={
              uiStyle === 'glass' &&
              currentPage === 'home' &&
              !showPlansPage &&
              !showSettings &&
              !showPolicies &&
              !isUploadScreenOpen &&
              !liveMode &&
              !fullScreenImage &&
              !previewDocument &&
              !sourcesPopupMessage &&
              !guestPopup &&
              !isSidebarOpen &&
              (skillMode === SkillMode.GENERAL ||
                skillMode === SkillMode.CODING ||
                skillMode === SkillMode.CREATIVE ||
                skillMode === SkillMode.RESEARCH)
            }
          />
          <Sidebar 
            firebaseUser={firebaseUser} 
            onLogin={handleOpenLogin} 
            isLoggingIn={isLoggingIn} 
            sessions={filteredSessions} 
            isOpen={isSidebarOpen} 
            onClose={handleCloseSidebar} 
            onNewChat={handleNewChat} 
            activeSessionId={activeSessionId} 
            onSelectSession={handleSelectSession} 
            onDeleteSession={handleDeleteSession} 
            onClearAllChats={handleClearAll} 
            onLogout={handleLogout} 
            skillMode={skillMode} 
            onSkillModeChange={handleSkillModeChange} 
            onOpenSettings={handleOpenSettings} 
            onOpenGallery={handleOpenGallery} 
            onOpenVideo={handleOpenVideo}
            onRegenerateTitle={handleRegenerateTitle}
            theme={theme}
            uiStyle={uiStyle}
          />
          {currentPage === 'video' ? (
            <VideoStudio
              userId={firebaseUser?.uid}
              onOpenMenu={handleOpenMenu}
              onSwitchToImages={handleOpenGallery}
              pendingSeed={pendingVideoSeed}
              onConsumeSeed={handleConsumeVideoSeed}
              theme={theme}
              uiStyle={uiStyle}
            />
          ) : currentPage === 'gallery' ? (
            <GalleryScreen
              theme={theme}
              uiStyle={uiStyle}
              userId={firebaseUser?.uid}
              onOpenMenu={handleOpenMenu}
              onSelectTemplate={handleSelectGalleryTemplate}
              onGenerateImageFromGallery={handleGenerateImageFromGallery}
              onPreviewImage={handlePreviewImage}
              onSwitchToVideoStudio={handleOpenVideo}
              onUseAsVideoReference={handleUseImageAsVideoReference}
              onBackToHome={handleBackToHome}
            />
          ) : skillMode === SkillMode.CODING ? (
            <CodingAssistant 
              onAction={setInputValue} 
              onInputChange={setInputValue} 
              inputValue={inputValue} 
              sessions={filteredSessions}
              activeSessionId={activeSessionId}
              onSelectSession={handleSelectSession}
              onDeleteSession={handleDeleteSession}
              onSendMessage={handleSendMessage} 
              onVoiceInput={toggleVoiceTyping} 
              onLiveChat={handleOpenLiveMode} 
              onAttach={handleOpenUpload} 
              isListening={isListening} 
              messages={messages} 
              activeCodeSnippet={activeCodeSnippet}
              projectFiles={activeProjectFiles}
              activeFilePath={activeCodeFilePath}
              onSelectFile={handleSelectCodeFile}
              onUpdateFileContent={handleUpdateCodeFile}
              onCodeChange={(code) => handleUpdateCodeFile(activeCodeFilePath, code)}
              onCodeFixed={(code) => handleUpdateCodeFile(activeCodeFilePath, code)}
              onNewChat={handleNewChat}
              onNewCodeProject={handleNewCodeProject}
              onExitWorkspaceToHome={handleExitCodeWorkspaceToHome}
              keepWorkspaceOpen={keepCodeWorkspaceOpen}
              theme={theme}
              uiStyle={uiStyle}
              onOpenMenu={handleOpenMenu} 
              firebaseUser={firebaseUser} 
              aiStatus={aiStatus} 
              onLogin={handleOpenLogin} 
              attachments={attachments} 
              onRemoveAttachment={handleRemoveAttachment} 
              onPreviewImage={handlePreviewImage} 
              onAcceptInteractiveSuggestion={handleAcceptInteractiveSuggestion}
              onDeclineInteractiveSuggestion={handleDeclineInteractiveSuggestion}
              onRegenerate={regenerateResponse}
            />
          ) : skillMode === SkillMode.RESEARCH ? (
            <ResearchAssistant theme={theme} uiStyle={uiStyle} inputValue={inputValue} onInputChange={setInputValue} onSendMessage={handleSendMessage} onVoiceInput={toggleVoiceTyping} isListening={isListening} sessions={filteredSessions} onSelectSession={handleSelectSession} messages={messages} onOpenMenu={handleOpenMenu} onNewChat={handleNewChat} isGenerating={isGenerating} firebaseUser={firebaseUser} aiStatus={aiStatus} onLogin={handleOpenLogin} onReadAloud={readAloud} activeSpeechId={activeSpeechId} onRegenerate={regenerateResponse} onOpenSources={setSourcesPopupMessage} onAttach={handleOpenUpload} attachments={attachments} onRemoveAttachment={handleRemoveAttachment} onPreviewImage={handlePreviewImage} onAcceptInteractiveSuggestion={handleAcceptInteractiveSuggestion} onDeclineInteractiveSuggestion={handleDeclineInteractiveSuggestion} />
          ) : skillMode === SkillMode.CREATIVE ? (
            <CreativeWritingAssistant theme={theme} uiStyle={uiStyle} inputValue={inputValue} onInputChange={setInputValue} onSendMessage={handleSendMessage} onVoiceInput={toggleVoiceTyping} isListening={isListening} sessions={filteredSessions} onSelectSession={handleSelectSession} messages={messages} onOpenMenu={handleOpenMenu} onNewChat={handleNewChat} isGenerating={isGenerating} firebaseUser={firebaseUser} aiStatus={aiStatus} onLogin={handleOpenLogin} onReadAloud={readAloud} activeSpeechId={activeSpeechId} onRegenerate={regenerateResponse} onOpenSources={setSourcesPopupMessage} onAttach={handleOpenUpload} attachments={attachments} onRemoveAttachment={handleRemoveAttachment} onPreviewImage={handlePreviewImage} />
          ) : (
            <div className="flex-1 flex flex-col h-full relative z-10">
              <ChatHeaderNav
                theme={theme}
                uiStyle={uiStyle}
                isSidebarOpen={isSidebarOpen}
                sessionTitle={activeSessionTitle}
                hasMessages={messages.length > 0}
                onOpenMenu={handleOpenMenu}
                onNewChat={handleNewChat}
              />
              <div ref={scrollContainerRef} onScroll={handleScroll} className="flex-1 overflow-y-auto flex flex-col items-center">
                  {messages.length === 0 ? (
                    <div className="w-full max-w-5xl px-4 sm:px-8 flex flex-col md:flex-row md:items-center md:justify-between gap-5 sm:gap-6 mt-auto mb-6 text-left">
                      <motion.div 
                        initial={{ opacity: 0, y: 12 }} 
                        animate={{ opacity: 1, y: 0 }} 
                        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }} 
                        className="flex flex-col gap-2 sm:gap-2.5 text-left max-w-xl"
                      >
                        {uiStyle === 'glass' && (
                          <div className="flex md:hidden mb-2">
                            <SpatialStarOrb size={64} theme={theme} />
                          </div>
                        )}
                        <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-blue-600 dark:text-blue-400">
                          {formatGreeting(firebaseUser)}
                        </h1>
                        <p className={`text-2xl sm:text-3xl md:text-4xl font-normal tracking-tight leading-snug ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>
                          {currentWelcomingQuote}
                        </p>
                      </motion.div>
                      {uiStyle === 'glass' && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.94 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                          className="hidden md:flex shrink-0 items-center justify-center pr-2"
                        >
                          <SpatialStarOrb size={92} theme={theme} />
                        </motion.div>
                      )}
                    </div>
                  ) : (
                    <div className="w-full max-w-5xl p-6 space-y-10">{messages.map((m, i) => (
                      <MessageBubble
                        key={`msg-${m.id}-${i}`}
                        message={m}
                        index={i}
                        prevUserContent={i > 0 ? messages[i - 1]?.content || '' : ''}
                        theme={theme}
                        uiStyle={uiStyle}
                        activeSpeechId={activeSpeechId === m.id ? m.id : null}
                        activeSessionId={activeSessionId}
                        userId={firebaseUser ? firebaseUser.uid : null}
                        onLogin={handleOpenLogin}
                        onPreviewImage={handlePreviewImage}
                        onPreviewDocument={handlePreviewDocument}
                        onReadAloud={readAloud}
                        onRegenerate={regenerateResponse}
                        onOpenSources={setSourcesPopupMessage}
                        onAcceptInteractiveSuggestion={handleAcceptInteractiveSuggestion}
                        onDeclineInteractiveSuggestion={handleDeclineInteractiveSuggestion}
                        onImageTransitionComplete={handleImageTransitionComplete}
                        onImageTimeout={handleImageTimeout}
                        renderContent={renderContent}
                      />
                    ))}<div ref={messagesEndRef} /></div>
                  )}
              </div>
              <div className="w-full p-4 flex flex-col items-center pb-8 pt-4">
                <QuotaNotification theme={theme} uiStyle={uiStyle} />
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  {...(uiStyle === 'glass' ? composerGlow.wrapperProps : {})}
                  className="w-full max-w-5xl relative group/input p-[1px] rounded-3xl overflow-visible search-glow-wrapper"
                >
                  {uiStyle === 'glass' && <div className="search-glow-backdrop" />}
                  <div className={`relative z-10 w-full search-glow-surface ${
                    uiStyle === 'glass'
                      ? 'glass-surface'
                      : (theme === 'dark' ? 'bg-[#080a0f] border border-slate-800 focus-within:border-blue-500/60 shadow-lg' : 'bg-slate-100 border border-slate-200/90 focus-within:border-blue-500/60 shadow-sm')
                  } rounded-3xl p-2.5 flex flex-col`}>
                    {attachments.length > 0 && (
                      <div className={`flex flex-wrap gap-3 px-4 py-3 border-b ${theme === 'dark' ? 'border-white/10' : 'border-slate-200/60'} mb-3 animate-in fade-in slide-in-from-bottom-2 duration-300`}>
                        <AnimatePresence>
                          {attachments.map((att, attIdx) => {
                            if (att.type === 'image') {
                              return (
                                <motion.div
                                  key={`att-img-${att.id || attIdx}-${attIdx}`}
                                  initial={{ opacity: 0, scale: 0.9, y: 10 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.9, y: 5 }}
                                  transition={{ type: "spring", stiffness: 350, damping: 25 }}
                                  className={`relative group w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border shadow-md hover:shadow-lg overflow-hidden shrink-0 ${
                                    uiStyle === 'glass'
                                      ? (theme === 'dark' ? 'border-white/15 bg-black/50' : 'border-white bg-white/80')
                                      : (theme === 'dark' ? 'border-slate-800 bg-[#0c0e14]' : 'border-slate-200 bg-slate-50')
                                  }`}
                                >
                                  <img
                                    src={att.previewUrl}
                                    alt="Upload preview"
                                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                  />
                                  <div className="absolute inset-0 bg-black/15 group-hover:bg-black/30 transition-colors pointer-events-none" />
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setAttachments(prev => prev.filter(x => x.id !== att.id));
                                    }}
                                    className="absolute top-1.5 right-1.5 p-1.5 bg-black/60 hover:bg-rose-600 hover:scale-110 text-white rounded-full transition-all shadow-md cursor-pointer z-20"
                                    title="Remove image"
                                  >
                                    <X className="w-3 h-3 stroke-[2.5]" />
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setAttachments(prev => prev.filter(x => x.id !== att.id));
                                      setIsUploadScreenOpen(true);
                                    }}
                                    className="absolute bottom-1.5 right-1.5 p-1.5 bg-black/60 hover:bg-blue-600 hover:scale-110 text-white rounded-full transition-all shadow-md opacity-0 group-hover:opacity-100 cursor-pointer z-20"
                                    title="Replace image"
                                  >
                                    <RefreshCw className="w-2.5 h-2.5" />
                                  </button>
                                </motion.div>
                              );
                            } else {
                              return (
                                <motion.div
                                  key={`att-file-${att.id || attIdx}-${attIdx}`}
                                  initial={{ opacity: 0, scale: 0.9, y: 10 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.9, y: 5 }}
                                  className={`flex items-center gap-2.5 px-4 py-2 rounded-2xl shadow-sm transition-all duration-200 ${
                                    uiStyle === 'glass'
                                      ? 'glass-btn-grey'
                                      : (theme === 'dark' ? 'bg-[#0d0f15] border border-slate-800' : 'bg-white/90 border border-slate-200')
                                  }`}
                                >
                                  <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500 dark:text-orange-400">
                                    <FileText className="w-5 h-5" />
                                  </div>
                                  <div className="flex flex-col gap-0.5">
                                    <span className="text-[13px] font-sans font-bold text-slate-700 dark:text-slate-200 max-w-[130px] truncate leading-tight">
                                      {att.name || 'document'}
                                    </span>
                                    <span className="text-[10px] font-mono tracking-wider uppercase opacity-55 font-bold leading-none">
                                      {att.mimeType?.split('/')[1]?.toUpperCase() || 'FILE'}
                                    </span>
                                  </div>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setAttachments(prev => prev.filter(x => x.id !== att.id));
                                    }}
                                    className="text-slate-400 hover:text-red-500 transition-colors p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg shrink-0 cursor-pointer"
                                  >
                                    <X className="w-4 h-4 stroke-[2]" />
                                  </button>
                                </motion.div>
                              );
                            }
                          })}
                        </AnimatePresence>
                      </div>
                    )}
                    <textarea
                      ref={textareaRef}
                      value={inputValue}
                      onChange={handleComposerChange}
                      onFocus={composerGlow.inputProps.onFocus}
                      onBlur={composerGlow.inputProps.onBlur}
                      onKeyUp={composerGlow.inputProps.onKeyUp}
                      onClick={composerGlow.inputProps.onClick}
                      onKeyDown={handleKeyDown}
                      placeholder="Message B-Box..."
                      className={`w-full bg-transparent border-0 focus:ring-0 outline-none resize-none px-4 py-3 ${theme === 'dark' ? 'text-slate-100 placeholder-slate-400' : 'text-slate-800 placeholder-slate-500'} text-[17px] leading-relaxed tracking-wide`}
                      rows={1}
                    />
                    <div className="flex items-center justify-between px-2 pb-1">
                      <div className="flex items-center gap-1.5">
                        <NavigationButton onClick={handleOpenUpload} className={`p-2 rounded-full transition-all cursor-pointer ${uiStyle === 'glass' ? 'glass-btn-grey' : (theme === 'dark' ? 'text-slate-300 hover:bg-white/10 hover:text-white' : 'text-slate-600 hover:bg-black/5')}`} title="Attach file or image"><Plus className="w-5 h-5" /></NavigationButton>
                      </div>
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <NavigationButton onClick={toggleVoiceTyping} className={`p-2 rounded-full transition-all cursor-pointer ${isListening ? 'text-red-500 bg-red-500/15 border border-red-500/30' : uiStyle === 'glass' ? 'glass-btn-grey' : (theme === 'dark' ? 'text-slate-300 hover:bg-white/10 hover:text-white' : 'text-slate-600 hover:bg-black/5')}`} title="Voice input"><Mic className="w-5 h-5" /></NavigationButton>
                        <ThinkingSelector theme={theme} uiStyle={uiStyle} userId={firebaseUser?.uid} />
                        <NavigationButton onClick={handleOpenLiveMode} className={`p-2 rounded-full transition-all cursor-pointer ${uiStyle === 'glass' ? 'glass-btn-grey' : (theme === 'dark' ? 'text-slate-300 hover:bg-white/10 hover:text-white' : 'text-slate-600 hover:bg-black/5')}`} title="Live Voice"><div className="flex items-center gap-[3px] h-4"><div className="w-[3px] h-[60%] bg-current rounded-full" /><div className="w-[3px] h-[100%] bg-current rounded-full" /><div className="w-[3px] h-[100%] bg-current rounded-full" /><div className="w-[3px] h-[60%] bg-current rounded-full" /></div></NavigationButton>
                        {(inputValue.trim() || attachments.length > 0) && <NavigationButton onClick={handleSendButtonClick} disabled={isGenerating} className={`p-2.5 rounded-full transition-all active:scale-90 cursor-pointer ${uiStyle === 'glass' ? 'glass-btn-primary' : 'bg-blue-600 text-white hover:bg-blue-500 shadow-xl'}`} title="Send"><Send className="w-4 h-4" /></NavigationButton>}
                      </div>
                    </div>
                  </div>
                </motion.div>
                {messages.length === 0 && (
                   <motion.div 
                     initial={{ opacity: 0, y: 10 }} 
                     animate={{ opacity: 1, y: 0 }} 
                     transition={{ duration: 0.22, delay: 0.04 }} 
                     className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-6 w-full max-w-5xl px-2"
                   >
                     {activeSuggestions.map((s, i) => (
                       <ChatSuggestionCard
                         key={`suggestion-card-${i}-${s.label ? encodeURIComponent(s.label) : 'item'}`}
                         suggestion={s}
                         index={i}
                         theme={theme}
                         uiStyle={uiStyle}
                         onSelect={handleSelectSuggestion}
                       />
                     ))}
                   </motion.div>
                )}
              </div>
            </div>
          )}
        </motion.div>
      )}
      </AnimatePresence>
      <SettingsModal 
        isOpen={showSettings} 
        onClose={handleCloseSettings} 
        theme={theme} 
        onThemeChange={handleThemeChange} 
        language={language} 
        onLanguageChange={setLanguage} 
        firebaseUser={firebaseUser} 
        onGuestRestriction={handleGuestRestriction} 
        onLogin={handleGoogleLogin} 
        onLogout={handleLogout} 
        isLoggingIn={isLoggingIn} 
        onOpenPolicies={handleOpenPoliciesFromModal} 
        uiStyle={uiStyle}
        onUiStyleChange={handleUiStyleChange}
      />
      {guestPopup && (
        <div
          className={`fixed inset-0 z-[200] backdrop-blur-md flex items-center justify-center p-4 ${theme === 'dark' ? 'bg-black/75' : 'bg-slate-900/25'}`}
          onClick={handleCloseGuestPopup}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm p-7 rounded-3xl text-center border ${
              uiStyle === 'glass'
                ? 'glass-panel-elevated text-slate-900 dark:text-white'
                : (theme === 'dark' ? 'bg-[#0A0A0A] border-slate-800 text-white shadow-2xl' : 'bg-white border-slate-200 text-slate-900 shadow-2xl')
            }`}
          >
            <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <UserIcon className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold mb-2">Please sign in</h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
              Sign in with Google to unlock personalisation, cloud uploads, memory sync, and full workspace history.
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={handleCloseGuestPopup}
                className={`flex-1 py-3 rounded-xl text-xs font-semibold cursor-pointer ${
                  uiStyle === 'glass' ? 'glass-btn-grey' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                Cancel
              </button>
              <button
                onClick={handleSignInFromPopup}
                className={`flex-1 py-3 rounded-xl text-xs font-semibold cursor-pointer ${
                  uiStyle === 'glass' ? 'glass-btn-primary' : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
              >
                Sign in
              </button>
            </div>
          </div>
        </div>
      )}
      {fullScreenImage && (
        <FullImagePreview 
          imageUrl={fullScreenImage} 
          onClose={handleCloseFullScreenImage} 
          conversationImages={fullScreenConversationImages}
          userId={firebaseUser?.uid}
          onRequireAuth={handleGuestUploadRequired}
          onUseAsVideoReference={handleUseImageAsVideoReference}
          theme={theme}
          uiStyle={uiStyle}
        />
      )}
      {currentPage === 'login' && <LoginPage onClose={handleBackToHome} theme={theme} uiStyle={uiStyle} onOpenPolicies={handleOpenPoliciesFromModal} />}
      <TermsAndPolicies isOpen={showPolicies} onClose={handleClosePolicies} theme={theme} uiStyle={uiStyle} initialSection={policyInitialSection} />
      <DocumentPreviewModal doc={previewDocument} isOpen={!!previewDocument} onClose={handleClosePreviewDocument} theme={theme} uiStyle={uiStyle} />
      {sourcesPopupMessage && <SourcesPopup message={sourcesPopupMessage} onClose={handleCloseSourcesPopup} theme={theme} uiStyle={uiStyle} />}
      <UploadScreen 
        isOpen={isUploadScreenOpen} 
        onClose={handleCloseUpload} 
        onCameraClick={handleUploadCamera} 
        onGalleryClick={handleUploadGallery} 
        onFileClick={handleUploadFiles} 
        theme={theme}
        uiStyle={uiStyle}
        mode={skillMode} 
      />
      
      {/* Hidden native input elements always managed in the core DOM */}
      <input type="file" ref={galleryInputRef} className="hidden" accept="image/*,video/*" multiple onChange={handleFileSelect} />
      <input type="file" ref={cameraInputRef} className="hidden" accept="image/*" capture="environment" onChange={handleFileSelect} />
      <input type="file" ref={filesInputRef} className="hidden" multiple onChange={handleFileSelect} />
      
      <FeatureIntegritySentinel theme={theme} isUploadOpen={isUploadScreenOpen} onRestoreUpload={handleCloseUpload} isLiveModeActive={liveMode} onRestoreLiveMode={handleCloseLiveMode} messagesCount={messages.length} />

      <AnimatePresence>
        {clipboardNotification && (
          <motion.div
            key={clipboardNotification.id}
            initial={{ opacity: 0, y: 30, scale: 0.9, filter: "blur(10px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 15, scale: 0.95, filter: "blur(5px)" }}
            transition={{ type: "spring", stiffness: 350, damping: 25 }}
            className={`fixed bottom-24 md:bottom-28 left-1/2 -translate-x-1/2 z-[250] flex items-center gap-4 px-5 py-3.5 rounded-[22px] shadow-2xl ${
              uiStyle === 'glass'
                ? `glass-panel-elevated ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`
                : (theme === 'dark' 
                    ? 'bg-[#080a0f] border border-slate-800 text-white' 
                    : 'bg-white border border-slate-200 text-slate-800')
            } max-w-sm w-[90%] pointer-events-none`}
          >
            <div className={`p-2 rounded-xl shrink-0 ${
              clipboardNotification.type === 'success' 
                ? 'bg-emerald-500/15 text-emerald-400' 
                : clipboardNotification.type === 'error' 
                ? 'bg-rose-500/15 text-rose-400' 
                : 'bg-blue-500/15 text-blue-400'
            }`}>
              {clipboardNotification.type === 'success' && <Check className="w-5 h-5" />}
              {clipboardNotification.type === 'error' && <X className="w-4 h-4" />}
              {clipboardNotification.type === 'info' && <Clipboard className="w-5 h-5" />}
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-mono tracking-wider uppercase opacity-60 font-bold">
                {clipboardNotification.type === 'success' ? 'Ready to send' : clipboardNotification.type === 'error' ? 'Clipboard error' : 'Clipboard detected'}
              </span>
              <span className="text-[14px] font-bold font-sans tracking-wide leading-tight">
                {clipboardNotification.message}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
export default App;
